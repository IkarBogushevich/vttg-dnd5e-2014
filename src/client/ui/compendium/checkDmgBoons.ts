import {
  DEFAULT_ACTOR, applyActorRest, applyDamagePartsToCopy, getEntityActiveFlags,
  getEntityConditionImmunities, refreshFeatCounters, resolveActorStats, resolveSavingThrowRollMode,
} from '@vtt/shared/system/dnd.js';
import type { DnDActor } from '@vtt/shared/system/dnd.js';
import { applyFeatToActor, removeFeatFromActor } from '../actor/feat/featApply';
import type { AppliedFeatFeature, FeatApplyResult } from '../actor/feat/featApply';

// Проверяем выдачу с листа на копиях. Сохранение и отправка в чат не вызываются.
export function checkDmgBoons(entries: { id: string }[]) {
  const expect = (ok: boolean, reason: string) => { if (!ok) throw Error(reason); };
  const lookup = (key: string): AppliedFeatFeature => {
    const source = entries.find(entry => entry.id === 'dar-' + key + '-dmg');
    if (!source) throw Error('Нет дара ' + key);
    return JSON.parse(JSON.stringify(source));
  };
  const actor: DnDActor = JSON.parse(JSON.stringify(DEFAULT_ACTOR));
  actor.id = 'dmg-boons-test-only';
  actor.features = [];
  actor.activeEffects = [];
  actor.equipment = [];
  actor.system.classCounters = [];
  actor.system.hitPoints = { current: 20, max: 20, temp: 0 };
  const updated = (base: DnDActor, result: FeatApplyResult): DnDActor => ({
    ...base, features: result.features, activeEffects: result.activeEffects, spells: result.spells,
    system: { ...base.system, classCounters: result.classCounters, proficiencies: result.proficiencies },
  });
  const granted = (key: string, base = actor) =>
    updated(base, applyFeatToActor(base, lookup(key), []));
  const short = [
    'boevoy-udali', 'mezhprostranstvennogo-peremeshcheniya', 'nesravnennogo-pritsela',
    'neuyazvimosti', 'puteshestviya-po-planam', 'skorosti', 'sudby', 'udachi',
  ];
  const long = ['vosstanovleniya', 'vosstanovleniya-zaklinaniy'];
  let owner = actor;
  for (const key of [...short, ...long]) owner = granted(key, owner);
  const counters = owner.system.classCounters;
  expect(counters.length === 10 && counters.every(c => c.current === 1 && c.max === 1)
    && new Set(counters.map(c => c.counterKey)).size === 10, 'Дары / 10 независимых применений');
  const spent: DnDActor = JSON.parse(JSON.stringify(owner));
  for (const counter of spent.system.classCounters) counter.current = 0;
  const refreshed = refreshFeatCounters(spent, spent.system.classCounters);
  expect(refreshed.length === 10 && refreshed.every(c => c.current === 0), 'Дары / сохранение расхода');
  for (const rest of ['short', 'long'] as const) {
    const result = applyActorRest(spent, rest).system?.classCounters ?? [];
    const expected = rest === 'short' ? short : long;
    expect(result.length === 10 && result.filter(c => c.current === 1).length === expected.length
      && expected.every(key => result.some(c => c.counterKey === 'dar-' + key && c.current === 1)),
    'Дары / отдых ' + rest);
  }
  const speed = owner.features.find(f => f.name === lookup('skorosti').name);
  if (!speed) throw Error('Нет Дара скорости');
  const removed = updated(owner, removeFeatFromActor(owner, speed));
  const base = resolveActorStats(actor);
  expect(resolveActorStats(owner).movement.walk === base.movement.walk + 30
    && resolveActorStats(removed).movement.walk === base.movement.walk
    && removed.system.classCounters.length === 9
    && !removed.system.classCounters.some(c => c.counterKey === 'dar-skorosti'), 'Дары / скорость и откат');
  expect(resolveActorStats(granted('stoykosti')).hitPointsMax === base.hitPointsMax + 40, 'Дар стойкости');
  expect(resolveActorStats(granted('istinnogo-zreniya')).senses.truesight === 60, 'Дар истинного зрения');
  expect(resolveActorStats(granted('neobnaruzheniya')).skills.stealth === base.skills.stealth + 10, 'Дар необнаружения');
  const healthy = granted('idealnogo-zdorovya');
  const flags = getEntityActiveFlags(healthy);
  expect(getEntityConditionImmunities(healthy).includes('poisoned')
    && resolveSavingThrowRollMode({ flags, ability: 'constitution' }) === 'advantage'
    && resolveSavingThrowRollMode({ flags, ability: 'wisdom' }) === 'normal', 'Дар идеального здоровья');
  const without = updated(healthy, removeFeatFromActor(healthy, healthy.features[0]));
  expect(!getEntityConditionImmunities(without).includes('poisoned')
    && !getEntityActiveFlags(without).has('save.advantage.constitution'), 'Дар идеального здоровья / снятие');
  for (const [key, type] of [
    ['idealnogo-zdorovya', 'poison'], ['ognennoy-dushi', 'fire'], ['buri', 'lightning'], ['buri', 'thunder'],
  ] as const) {
    const target = granted(key);
    const damage = [{ formula: '11', type }];
    expect(applyDamagePartsToCopy(target, damage).dealt === 0 && applyDamagePartsToCopy(actor, damage).dealt === 11
      && applyDamagePartsToCopy(target, [{ formula: '11', type: 'cold' }]).dealt === 11, 'Дары / иммунитет ' + type);
  }
  const magic = getEntityActiveFlags(granted('soprotivleniya-magii'));
  expect(resolveSavingThrowRollMode({ flags: magic, ability: 'strength', againstMagic: true }) === 'advantage'
    && resolveSavingThrowRollMode({ flags: magic, ability: 'strength' }) === 'normal', 'Дар сопротивления магии');
  return 'Дары — 10 счётчиков, отдых, снятие и постоянные эффекты';
}
