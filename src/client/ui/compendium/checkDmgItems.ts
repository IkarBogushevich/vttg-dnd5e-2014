/** Проверки на копиях из встроенного пакета. Мир, чат и пользовательские предметы не изменяются. */
import {
  DEFAULT_ACTOR, getEntityActiveFlags, getWeaponDamageParts, applyTargetTypeConditionals,
  resolveSavingThrowRollMode, applyDamagePartsToCopy,
  calculateWeaponAttackModifier, calculateWeaponDamageModifier, getEntityArmorClass,
  resolveActorStats, setItemUsesCurrent, applyActorRest, resolveInitiativeRollMode,
} from '@vtt/shared/system/dnd.js';
import type { DnDActor, DnDGameItem } from '@vtt/shared/system/dnd.js';
import { checkDmgBoons } from './checkDmgBoons';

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
  const warning = entries.filter(entry => entry.id.startsWith('oruzhie-preduprezhdeniya-'));
  expect(warning.length === 37, 'Оружие предупреждения / число вариантов');
  for (const source of warning) {
    const weapon = lookup(source.id.slice(0, -4));
    for (const equipped of [true, false]) {
      expect(resolveInitiativeRollMode(flags(weapon, equipped, true)) === 'advantage'
        && resolveInitiativeRollMode(flags(weapon, equipped, false)) === 'normal', weapon.name + ' / инициатива');
    }
  }
  const save = (set: ReadonlySet<string>, magic: boolean, spell: boolean) =>
    resolveSavingThrowRollMode({ flags: set, ability: 'wisdom', againstMagic: magic, againstSpell: spell });
  const resistances = {
    zvuk: 'thunder', izluchenie: 'radiant', kislota: 'acid', 'nekroticheskaya-energiya': 'necrotic',
    ogon: 'fire', 'psikhicheskaya-energiya': 'psychic', 'silovoe-pole': 'force', kholod: 'cold',
    elektrichestvo: 'lightning', yad: 'poison',
  } as const;
  for (const [suffix, type] of Object.entries(resistances)) {
    const armor = entries.filter(e => e.id.startsWith('dospekh-soprotivleniya-') && e.id.endsWith('-' + suffix + '-dmg'));
    const bases = new Set<string>();
    for (const source of armor) {
      const item = lookup(source.id.slice(0, -4));
      bases.add(item.baseType ?? '');
      const active = [...flags(item, true, true)].filter(key => key.startsWith('resistance.'));
      const flag = 'resistance.' + type;
      expect(active.length === 1 && active[0] === flag && !flags(item, true, false).has(flag)
        && !flags(item, false, true).has(flag), item.name + ' / настройка и сопротивление');
      const target = bearer(item, true, true);
      const control = type === 'fire' ? 'cold' : 'fire';
      expect(applyDamagePartsToCopy(target, [{ formula: '11', type }]).dealt === 5
        && applyDamagePartsToCopy(target, [{ formula: '11', type: control }]).dealt === 11, item.name + ' / урон');
    }
    expect(armor.length === 12 && bases.size === 12 && !bases.has(''), 'Доспехи сопротивления / ' + type);
  }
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
  const wand = lookup('palochka-orkusa');
  const stones = {
    sila: 'strength', provorstvo: 'dexterity', stoykost: 'constitution',
    rassudok: 'intelligence', pronitsatelnost: 'wisdom', liderstvo: 'charisma',
  } as const;
  for (const [name, ability] of Object.entries(stones)) {
    const stone = lookup('kamen-youn-' + name);
    for (const base of [10, 18, 19, 20, 22]) {
      const owner = bearer(stone, true, true);
      owner.system.abilities[ability] = base;
      const actual = resolveActorStats(owner).abilities[ability];
      expect(actual === Math.max(base, Math.min(20, base + 2)), stone.name + ' / ' + base + ' → ' + actual);
      owner.equipment[0].equipped = false;
      expect(resolveActorStats(owner).abilities[ability] === base, stone.name + ' / снятие');
      owner.equipment[0].equipped = true;
      owner.equipment[0].isAttuned = false;
      expect(resolveActorStats(owner).abilities[ability] === base, stone.name + ' / без настройки');
    }
  }
  const mastery = lookup('kamen-youn-masterstvo');
  const defense = lookup('kamen-youn-zashchita');
  expect(resolveActorStats(bearer(mastery, true, true)).proficiencyBonus
    === resolveActorStats(bearer(mastery, false, true)).proficiencyBonus + 1, mastery.name);
  expect(getEntityArmorClass(bearer(defense, true, true)) === getEntityArmorClass(bearer(defense, true, false)) + 1,
    defense.name);
  for (const [type, max] of [['pogloshchenie', 20], ['bolshoe-pogloshchenie', 50]] as const) {
    const stone = lookup('kamen-youn-' + type);
    const used = setItemUsesCurrent(stone, max - 3);
    const owner = bearer(used, true, true);
    for (const rest of ['short', 'long'] as const) {
      const equipped = applyActorRest(owner, rest).equipment ?? owner.equipment;
      expect(equipped[0].uses?.current === max - 3 && stone.uses?.current === max,
        stone.name + ' / невозобновляемый запас');
    }
  }
  const inactive = bearer(wand, true, false);
  const heldWand = bearer(wand, true, true);
  const baseAC = getEntityArmorClass(inactive);
  expect(getEntityArmorClass(heldWand) === baseAC + 3
    && getEntityArmorClass(bearer(wand, false, true)) === baseAC
    && getEntityArmorClass(bearer(wand, false, false)) === baseAC, wand.name + ' / КД');
  for (const modifier of [calculateWeaponAttackModifier, calculateWeaponDamageModifier]) {
    expect(modifier(heldWand, heldWand.equipment[0]) === modifier(inactive, inactive.equipment[0]) + 3,
      wand.name + ' / бонус к атаке и урону');
  }
  const damage = (actor: DnDActor) => getWeaponDamageParts(actor.equipment[0]).map(part => part.formula).join('/');
  expect(damage(inactive) === '1к6@dmg.bludgeoning'
    && damage(heldWand) === '1к6@dmg.bludgeoning/2к12@dmg.necrotic', wand.name + ' / урон при настройке');
  return 'DMG — 120 доспехов сопротивления, 10 драконьих доспехов, 37 вариантов оружия предупреждения, '
    + '5 мечей, скарабей, 10 камней Йоун, Палочка Оркуса. ' + checkDmgBoons(entries);
}
