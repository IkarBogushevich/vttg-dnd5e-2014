/** Проверки на копиях из встроенного пакета. Мир, чат и пользовательские предметы не изменяются. */
import {
  DEFAULT_ACTOR, getEntityActiveFlags, getWeaponDamageParts, applyTargetTypeConditionals,
  resolveSavingThrowRollMode, applyDamagePartsToCopy,
} from '@vtt/shared/system/dnd.js';
import type { DnDActor, DnDGameItem } from '@vtt/shared/system/dnd.js';

export function checkDmgItems(entries: { id: string }[]): string {
  const expect = (ok: boolean, reason: string) => { if (!ok) throw Error(reason); };
  const lookup = (id: string): DnDGameItem => {
    const source = entries.find(entry => entry.id === id + '-dmg');
    if (!source) throw Error('Нет предмета ' + id);
    return JSON.parse(JSON.stringify(source));
  };
  function bearer(item: DnDGameItem, equipped: boolean, isAttuned: boolean) {
    const actor: DnDActor = JSON.parse(JSON.stringify(DEFAULT_ACTOR));
    actor.id = 'dmg-test-only';
    actor.activeEffects = [];
    actor.system.hitPoints = { current: 20, max: 20, temp: 0 };
    actor.equipment = [{ ...item, equipped, isAttuned }];
    return actor;
  }
  const flags = (item: DnDGameItem, equipped: boolean, attuned: boolean) =>
    getEntityActiveFlags(bearer(item, equipped, attuned));
  const save = (set: ReadonlySet<string>, magic: boolean, spell: boolean) =>
    resolveSavingThrowRollMode({ flags: set, ability: 'wisdom', againstMagic: magic, againstSpell: spell });
  const dragons = {
    belyy: 'cold', serebryanyy: 'cold', bronzovyy: 'lightning', siniy: 'lightning',
    zelyonyy: 'poison', zolotoy: 'fire', krasnyy: 'fire', latunnyy: 'fire',
    mednyy: 'acid', chyornyy: 'acid',
  } as const;
  for (const [dragon, kind] of Object.entries(dragons)) {
    const item = lookup('dospekh-iz-drakoney-cheshui-' + dragon + '-drakon');
    const resistance = 'resistance.' + kind;
    const active = [...flags(item, true, true)].filter(key => key.startsWith('resistance.'));
    expect(active.length === 1 && active[0] === resistance, item.name + ' / сопротивление');
    expect(!flags(item, true, false).has(resistance) && !flags(item, false, true).has(resistance),
      item.name + ' / снятие или отсутствие настройки');
    const wearer = bearer(item, true, true);
    const hurt = applyDamagePartsToCopy(wearer, [{ formula: '11', type: kind }]);
    const other = applyDamagePartsToCopy(wearer, [{ formula: '11', type: 'radiant' }]);
    expect(hurt.dealt === 5 && other.dealt === 11 && wearer.system.hitPoints.current === 20,
      item.name + ' / урон ' + hurt.dealt + ', контроль ' + other.dealt);
  }
  for (const sword of ['dlinnyy-mech', 'dvuruchnyy-mech', 'korotkiy-mech', 'rapira', 'skimitar']) {
    const item = lookup('svyatoy-mstitel-' + sword);
    const active = flags(item, true, true);
    expect(save(active, true, false) === 'advantage' && save(active, true, true) === 'advantage'
      && save(active, false, false) === 'normal', item.name + ' / спасбросок владельца');
    expect(save(flags(item, true, false), true, true) === 'normal'
      && save(flags(item, false, true), true, true) === 'normal', item.name + ' / неактивен');
    for (const type of ['fiend', 'undead', 'humanoid', undefined] as const) {
      for (const isAttuned of [false, true]) {
        const parts = getWeaponDamageParts({ ...item, isAttuned, equipped: true })
          .map(part => applyTargetTypeConditionals(part.formula, type)).filter(Boolean);
        const bonus = isAttuned && (type === 'undead' || type === 'fiend');
        expect(parts.length === (bonus ? 2 : 1) && (!bonus || parts[1] === '2к10@dmg.radiant'),
          item.name + ' / урон ' + String(type));
      }
    }
  }
  const scarab = lookup('skarabey-zashchity');
  const held = flags(scarab, false, true);
  expect(save(held, true, true) === 'advantage' && save(held, true, false) === 'normal'
    && save(flags(scarab, false, false), true, true) === 'normal', scarab.name + ' / спасбросок');
  return 'DMG — 10 сопротивлений, 5 мечей, скарабей';
}
