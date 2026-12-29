// DMG 199–200. Match the fixed spell statistics and protection type to each item.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.argv[2] || 'src/engine/srd', 'dmg-scrolls');
const items = new Map(readdirSync(dir).filter(f => f.startsWith('svitok-')).map(f => {
  const item = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  assert.equal(item.sourcePage, 199, f);
  assert(item.isMagical && item.consumable && item.magicAttunement === 'none', f);
  assert.equal(item.automationStatus, 'manual', f);
  return [item.name, item];
}));
assert.equal(items.size, 18);
const levels = [
  ['common', 13, 5], ['common', 13, 5], ['uncommon', 13, 5], ['uncommon', 15, 7],
  ['rare', 15, 7], ['rare', 17, 9], ['very-rare', 17, 9], ['very-rare', 18, 10],
  ['very-rare', 18, 10], ['legendary', 19, 11],
];
for (const [level, [rarity, save, attack]] of levels.entries()) {
  const name = 'Свиток заклинания — ' + (level ? level + ' уровень' : 'заговор');
  const { description: text, rarity: actual } = items.get(name);
  assert.equal(actual, rarity, name);
  for (const term of ['уже записано одно', 'список твоего класса', 'время накладывания обычное',
    'материальные компоненты не нужны', 'Сл спасброска ' + save, 'Атака заклинанием +' + attack,
    'прервали, свиток остаётся целым']) assert(text.toLowerCase().includes(term.toLowerCase()), name + ' / ' + term);
  assert.deepEqual([...text.matchAll(/со Сл (\d+)/g)].map(m => +m[1]), level ? [10 + level, 10 + level] : [], name);
  if (level) {
    for (const term of ['базовой характеристики', 'без эффекта', 'списка волшебника',
      'Интеллекта (Магия)', 'уничтожается при любом результате']) assert(text.includes(term), name + ' / ' + term);
  }
}
let next = 1;
for (const [type, end] of Object.entries({
  аберрации: 10, звери: 20, исчадия: 45, небожители: 55, нежить: 75, растения: 80, феи: 90, элементали: 100,
})) {
  const { description: text, rarity } = items.get('Свиток защиты — ' + type);
  assert.equal(rarity, 'rare', type);
  const number = n => String(n % 100).padStart(2, '0');
  for (const term of ['Тип существ — ' + type, number(next) + '–' + number(end) + ' на к100',
    'действием', '5 минут', 'радиусом 5 футов', 'высотой 10 футов', 'действие на проверку Харизмы со Сл 15',
    'только на это существо', 'из-за твоего движения', 'прекращается для всех']) assert(text.includes(term), type + ' / ' + term);
  next = end + 1;
}
assert.equal(next, 101);
console.log('DMG 199–200 · 10 уровней свитков заклинаний и 8 видов защиты проверены');
