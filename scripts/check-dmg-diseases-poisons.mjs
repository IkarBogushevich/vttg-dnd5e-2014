// Сверка главных чисел DMG 2014, глава 8, стр. 256–258.
// Вход — те же данные, которые попадут в пользовательский компендиум.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const book = resolve(process.argv[2] || 'src/engine/srd');
const load = (section, file) => JSON.parse(readFileSync(join(book, section, file), 'utf8'));
function guide(key, page) {
  const item = load('dmg-running-game', key + '-dmg.json');
  assert.equal(item.sourcePage, page, key);
  assert.equal(item.type, 'glossary', key);
  return item.description;
}
function table(text, headings) {
  const rows = text.split(/\r?\n/).filter(s => s.startsWith('|'))
    .map(row => row.slice(1, -1).split('|').map(s => s.trim()));
  assert.deepEqual(rows[0], headings);
  const data = rows.slice(2);
  assert(data.every(row => row.length === headings.length && row.every(Boolean)));
  return data;
}
function contains(description, checks, label) {
  for (const check of checks) assert(description.includes(check), label + ' / ' + check);
}

// Порядок цен и способы воздействия со стр. 257, Сл и урон со стр. 258.
// Кости без дополнительного урона не отмечаем как урон.
const poisons = [
  ['Бледная настойка', 'Поглощаемый', 250, 16, '3 (1к6)', false, ['24 часа', 'семи успехов', 'нельзя вылечить']],
  ['Дым жжённого отура', 'Вдыхаемый', 500, 13, '10 (3к6)', false, ['В начале каждого своего хода', '3 (1к6)', 'три']],
  ['Злоба', 'Вдыхаемый', 250, 15, '', false, ['1 час', 'ослеплена']],
  ['Змеиный яд', 'Оружейный', 200, 11, '10 (3к6)', true, ['гигантская ядовитая змея']],
  ['Кровь ассасина', 'Поглощаемый', 150, 10, '6 (1к12)', true, ['24 часа', 'не становится отравленной']],
  ['Масло таггита', 'Контактный', 400, 13, '', false, ['24 часа', 'лишена сознания', 'Получив урон']],
  ['Полуночные слёзы', 'Поглощаемый', 1500, 17, '31 (9к6)', true, ['до ближайшей полуночи', 'В полночь']],
  ['Слизь ползающего падальщика', 'Контактный', 200, 13, '', false, ['1 минуту', 'парализована', 'В конце каждого своего хода']],
  ['Ступор', 'Поглощаемый', 600, 15, '', false, ['4к6', 'часов', 'недееспособна']],
  ['Сыворотка правды', 'Поглощаемый', 150, 11, '', false, ['1 час', 'лгать', 'Область истины']],
  ['Эссенция эфира', 'Вдыхаемый', 300, 15, '', false, ['8 часов', 'лишена сознания', 'урон', 'действием']],
  ['Яд виверны', 'Оружейный', 1200, 15, '24 (7к6)', true, ['виверна']],
  ['Яд дроу', 'Оружейный', 200, 13, '', false, ['1 час', '8 или меньше', 'на 5', 'лишена сознания', 'действием']],
  ['Яд лилового червя', 'Оружейный', 2000, 19, '42 (12к6)', true, ['лиловый червь']],
];
const doses = guide('yady-i-tseny-za-dozu', 257);
contains(doses, ['5 футов', 'Задержка дыхания', 'открытой кожей', 'колющий или рубящий', 'неполной дозы'], 'Пути воздействия');
const prices = table(doses, ['Предмет', 'Вид', 'Цена за дозу']);
const saves = table(guide('primery-yadov', 258), ['Яд', 'Сл', 'При провале', 'При успехе']);
const records = readdirSync(join(book,'dmg-poisons')).filter(file => file !== 'section.json')
  .map(file => load('dmg-poisons', file));
const byName = new Map(records.map(row => [row.name, row]));
for (const size of [prices.length,saves.length,records.length,byName.size]) assert.equal(size,poisons.length);
for (const [pos, [name,kind,gp,dc,damage,half,details]] of poisons.entries()) {
  const card = byName.get(name);
  assert(card && card.consumable && card.quantity === 1 && !card.isMagical, name);
  assert.equal(card.sourcePage,258,name);
  assert.deepEqual(card.cost,{value:gp,currency:'gp'},name);
  assert.deepEqual(prices[pos],[name,kind,String(gp).replace(/(\d)(\d{3})$/, '$1 $2') + ' зм'],name);
  assert.equal(saves[pos][0],name);
  assert.equal(saves[pos][1],String(dc),name);
  assert.equal(saves[pos][3],half ? 'Половина урона' : '—',name);
  assert.equal(card.description.includes('половину'),half,name);
  assert.equal(card.description.match(/Телосложения Сл (\d+)\./)?.[1],String(dc),name);
  contains(card.description,[kind + ' яд.',...details],name);
  for (const text of [card.description,saves[pos][2]]) {
    assert.equal(text.match(/\d+ \(\d+к\d+\)/)?.[0] ?? '',damage,name);
  }
  for (const [_,shown,dice,sides] of card.description.matchAll(/(\d+) \((\d+)к(\d+)\)/g)) {
    assert.equal(Number(shown),Math.floor(Number(dice)*(Number(sides)+1)/2),name);
  }
}
const harvest = guide('priobretenie-sozdanie-i-sbor-yadov',258);
contains(harvest,['1к6 минут','Интеллекта (Природа) Сл 20','владение набором отравителя'], 'Сбор');
assert.deepEqual(table(harvest,['Итог проверки','Результат']).map(r => r[0]),['20 и выше','16–19','15 и ниже']);
contains(guide('bolezni',256),['круг восприимчивых','Сл','способы лечения'],'Болезни');
contains(guide('glaznaya-gnil',257),['выпивший','Сл 15','следующий день','−1','−5','1 час','трёх доз'],'Глазная гниль');
const plague = guide('stochnaya-chuma',257);
contains(plague,['1к4 дня','половину обычного числа хитов','не восстанавливает хиты','до нуля'],'Сточная чума');
assert.equal((plague.match(/Сл 11/g) ?? []).length,2);
contains(guide('khokhochushchaya-likhoradka',257),['кроме гномов','1к4 часа','Сл 13','5 (1к10)','1 минуту','10 футов','Сл 10','24 часа','1к6','трёх провалов','бессрочного безумия'],'Хохочущая лихорадка');
console.log('DMG 256–258: 4 disease notes, 14 poison cards and 3 references OK');
