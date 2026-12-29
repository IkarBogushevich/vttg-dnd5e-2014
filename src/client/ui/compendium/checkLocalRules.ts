/** Локальные прогоны на независимых копиях. Не используют хранилища мира, сеть и чат. */
import {
  DEFAULT_ACTOR, getEffectiveSpellDamageParts, getSpellProjectileCount, getTargetSpellEffects,
  getSpellEffectTargetCount, needsSpellEffectTargets, runEffectActiveAction, computeEntityLight,
  resolveBackgroundKit, normalizeBackgroundDefinition, pickCombatState, dnd5eSystemInstance,
  suggestKitChoices, missingKitItems, isDnDGameItem,
  readDeathSaves, resolveEntityCurrentHp, resolveSpellCastPlan,
} from '@vtt/shared/system/dnd.js';
import type { Spell, DnDActor, DnDGameItem } from '@vtt/shared/system/dnd.js';
import { buildEquipmentItems } from '../../composables/useStartingEquipment';

export function checkLocalRules(records: {id:string; key?:string;type?:string}[], bundled = false): string[] {
  const data = JSON.parse(JSON.stringify(records));
  const checked: string[] = [];
  const verify = (ok: boolean, reason: string) => { if (!ok) throw Error(reason); };
  const spells = new Map<string, Spell>();
  for (const rec of data) if (rec.type === 'spell' && rec.level === 0) spells.set(rec.id, rec);
  verify(spells.size === 27,'Количество заговоров');
  const get = (name:string) => spells.get(name+'-phb')!;
  function actor(): DnDActor {
    const copy = JSON.parse(JSON.stringify(DEFAULT_ACTOR));
    copy.id='local-test-only';
    copy.name='Проверка';
    copy.activeEffects=[];
    copy.system.hitPoints={current:0,max:20,temp:0};
    return copy;
  }
  let plans = 0;
  for (const s of spells.values()) {
    if (!s.damageParts?.length) continue;
    for (let level=1;level<=20;level++) {
      const n = 1+Number(level>=5)+Number(level>=11)+Number(level>=17);
      const parts=getEffectiveSpellDamageParts(s,level);
      const plan=resolveSpellCastPlan({spell:s,damageParts:parts,
        hasProjectiles:getSpellProjectileCount(s,{casterLevel:level})>1,
        hasBonusDamage:false,isInnate:false,hasTemplate:false});
      const beam = s.id==='misticheskiy-zaryad-phb';
      verify((!!plan.attackType || plan.needsSave) && parts[0].formula.startsWith((beam?1:n)+'к'),s.name);
      if (beam) verify(getSpellProjectileCount(s,{casterLevel:level})===n,s.name);
      plans++;
    }
  }
  const acid=get('bryzgi-kisloty');
  verify(plans===220 && getSpellEffectTargetCount(acid,0)===2 && needsSpellEffectTargets(acid),'Выбор целей');
  checked.push('27 заговоров, 220 планов по уровням');
  for (const id of ['ukazanie','soprotivlenie']) {
    const a=actor();
    a.system.hitPoints.current=10;
    const [fx]=getTargetSpellEffects(get(id));
    a.activeEffects=[fx];
    const report={notes:[] as string[],results:[]};
    const after=runEffectActiveAction(a,fx.id,1,{report});
    runEffectActiveAction(after,fx.id,1,{report});
    verify(after.activeEffects?.length===0 && report.notes.length===1 && /1[кd]4: [1-4]\)/i.test(report.notes[0]),id);
  }
  checked.push('2 разовых к4');
  const a=actor();
  a.activeEffects=getTargetSpellEffects(get('svet'));
  const light=computeEntityLight(a);
  verify(light?.brightRadius===20 && light.dimRadius===40,'Свет');
  checked.push('свет 20/40');
  for(const kind of ['humanoid','undead','construct'] as const) {
    const test=actor();
    test.system.creatureType=kind;
    test.system.deathSaves={successes:1,failures:2};
    const state=pickCombatState(test);
    state.activeEffects=getTargetSpellEffects(get('ukhod-za-umirayushchim')).map(e=>({...e,sourceActorId:'qa-caster'}));
    const result=dnd5eSystemInstance.settleCombatState(test,state);
    verify(result.accepted && !!readDeathSaves(test).stable===(kind==='humanoid') &&
      resolveEntityCurrentHp(test)===0 && !test.activeEffects?.length,'Стабилизация '+kind);
  }
  checked.push('стабилизация 3/3');
  const bg=normalizeBackgroundDefinition(data.find((r:{key:string})=>r.key==='entertainer'));
  if (!bg) throw Error('Нет предыстории Артист');
  const kit=resolveBackgroundKit(bg.equipmentOptions,0,{0:4,1:0});
  verify(kit?.coins===15 && kit.items.map(i=>i.name).join('|')==='Лютня|Любовное письмо|Костюм|Поясной кошель','Комплект Артиста');
  checked.push('Артист 4 предмета и 15 зм');
  if (bundled) {
    const gear = new Map<string, DnDGameItem>();
    for (const rec of data) if (isDnDGameItem(rec)) gear.set(rec.id, rec);
    const items = bg?.equipmentOptions[0].items ?? [];
    for (const [pos, tool] of (bg?.toolGrant.choices?.from ?? []).entries()) {
      const suggestion = suggestKitChoices(items, [tool]);
      verify(suggestion[0] === pos, 'Владение и инструмент — ' + tool);
      for (let gift = 0; gift < 3; gift++) {
        const choices = { ...suggestion, 1: gift };
        const choice = resolveBackgroundKit(bg.equipmentOptions, 0, choices);
        const actual = buildEquipmentItems(gear, choice?.items ?? []);
        verify(actual.length === 4 && actual[0].baseToolType === tool
          && actual.every(i => !!i.description && !i.isReadOnly)
          && missingKitItems(items, choices, actual)?.length === 0,
          'Выдача и повторная проверка — ' + tool);
      }
    }
    verify(bg?.toolGrant.choices?.from?.length === 10, 'Варианты инструмента Артиста');
    checked.push('30 комплектов Артиста из встроенных карточек');
  }
  return checked;
}
