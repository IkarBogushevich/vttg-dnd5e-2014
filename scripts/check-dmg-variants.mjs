// Сверка свойств вариантов с базовым оружием PHB и контрольными строками DMG.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] || 'src/engine/srd';
const entries = dir => readdirSync(join(root, dir)).filter(f => f !== 'section.json')
  .map(f => JSON.parse(readFileSync(join(root, dir, f), 'utf8')));
const data = ['dmg-armor','dmg-magic-rules','dmg-potions','dmg-variants-weapons','dmg-weapons','dmg-wonders'].flatMap(entries);
const find = name => {
  const item = data.find(e => e.name === name);
  assert(item, name);
  return item;
};
const contains = (item, ...words) => {
  for (const word of words) assert(item.description.includes(word),item.name + ' / ' + word);
};
const weapons = new Map(entries('phb-weapons').map(w => [w.baseType,w]));
for (const [prefix, count] of [['oruzhie-preduprezhdeniya-',37],['zashchitnik-',5],
  ['mech-otveta-',9],['mech-mesti-',5],['tantsuyushchiy-mech-',5]]) {
  const variants = data.filter(x => x.id.startsWith(prefix));
  assert.equal(variants.length,count,prefix);
  assert.equal(new Set(variants.map(x => x.baseType)).size, prefix === 'mech-otveta-' ? 1 : count);
  for (const item of variants) {
    const source = weapons.get(item.baseType);
    assert(source,item.name);
    assert.equal(item.magicAttunement,'required');
    for (const key of ['weight','rangeType','weaponCategory','weaponProperties','range','ammunitionType','damageParts']) {
      assert.deepEqual(item[key],source[key],item.name + ' / ' + key);
    }
    if (prefix === 'oruzhie-preduprezhdeniya-') {
      assert.equal(item.activeWhenCarried,true);
      assert.deepEqual(item.activeEffects[0].flags,['initiative.advantage']);
      contains(item,'30 футов','немагического сна',source.description);
    }
    if (prefix === 'mech-mesti-') {
      assert.equal(item.magicBonus,1);
      contains(item,'Мудрости Сл 15','0 хитов','не достаёшь','Изгнание');
    }
    if (prefix === 'tantsuyushchiy-mech-') {
      contains(item,'до 30 футов','5 футов','четвёртой атаки','обе руки заняты','путь перекрыт');
    }
  }
}
const alignments = [
  ['1–2','хаотично-злое','Дерзитель','агат'],
  ['3–4','хаотично-нейтральное','Язвитель','турмалин'],
  ['5–7','хаотично-доброе','Ответчик','изумруд'],
  ['8–9','нейтрально-злое','Подавитель','шпинель'],
  ['10–11','нейтральное','Рассказчик','перидот'],
  ['12–13','нейтрально-доброе','Опровергатель','топаз'],
  ['14–15','законно-злое','Грубитель','гранат'],
  ['16–17','законно-нейтральное','Решатель','аметист'],
  ['18–20','законно-доброе','Возразитель','аквамарин'],
];
for (const [range, alignment, name, gem] of alignments) {
  const sword = find('Меч ответа — ' + name);
  assert.equal(sword.magicBonus,3);
  assert.equal(sword.baseType,'longsword');
  contains(sword,'— ' + alignment + '.', '— ' + gem + '.','реакцией','с преимуществом','сопротивления и иммунитеты');
  const candle = find('Свеча мольбы — ' + alignment);
  assert.equal(candle.uses.max,240);
  assert.equal(candle.uses.recovery,'manual');
  contains(candle,alignment + ' (к20, результат ' + range + ')','30 футов','1-го уровня','первом зажигании новой','«Врата»');
  contains(find('Магические предметы А–Я'),'| ' + range + ' | ' + alignment[0].toUpperCase() + alignment.slice(1) + ' |');
}
const figure = name => find('Статуэтка чудесной силы — ' + name);
for (const [name, hours, wait, special] of [
  ['Бронзовый грифон','6 часов','5 дней','грифоном'],
  ['Мраморный слон','24 часа','7 дней','4 дюйма'],
  ['Золотые львы','1 час','7 дней','две фигурки'],
  ['Ониксовая собака','6 часов','7 дней','невидимых'],
  ['Серебряный ворон','12 часов','2 дня','Почтовое животное'],
  ['Обсидиановый скакун','24 часа','5 дней','10%'],
  ['Эбеновая муха','12 часов','2 дня','19 хитов (3к10 + 3)'],
  ['Серпентиновая сова','8 часов','2 дня','одном плане'],
  ['Костяные козлы','3 часа','30 дней','15 дней'],
]) {
  const item = figure(name);
  contains(item,hours,wait,special,'60 футов','0 хитов','досрочного возвращения','устные приказы');
  assert.equal(item.rarity, name === 'Обсидиановый скакун' ? 'very-rare' : name === 'Серебряный ворон' ? 'uncommon' : 'rare');
}
contains(figure('Костяные козлы'),'24 заряд','7 дней','копьём +1','мечом +2','30 футов','Мудрости Сл 15','24 часа');
for (const [name,charges,type,enemy] of [
  ['абсолютного зла',6,'некротического урона','доброе'],['чистого добра',7,'урона излучением','злое'],
]) {
  const item = find('Талисман ' + name);
  assert.equal(item.uses.max,charges);
  assert.equal(item.uses.recovery,'manual');
  contains(item,'+2 к броскам атаки заклинаниями','6к6 ' + type,'8к6 ' + type,'конце каждого хода',
    '120 футов','у цели ' + enemy,'Ловкости Сл 20','без останков');
}
contains(find('Щит притягивания снарядов'),'держишь щит','10 футов','перенаправление атак сохранится','Снятие проклятья');
contains(find('Масло скольжения'),'10 минут','сверх Среднего','10 × 10 футов','на 8 часов');
contains(find('Мгновенная крепость Даэрна'),'пустую крепость','10к10','половину','100 хитов','осадного','50 хитов');
const javelin = find('Метательное копьё молнии');
assert.equal(javelin.uses.recovery,'dawn');
assert.deepEqual(javelin.damageParts,weapons.get('javelin').damageParts);
contains(javelin,'кроме тебя и конечной цели','Ловкости Сл 13','при успехе половину','при попадании добавь 4к6');
console.log('DMG — 61 вариант оружия, 9 свечей, 9 статуэток, 2 талисмана, щит, масло, крепость и копьё');
