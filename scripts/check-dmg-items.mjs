// Проверка с настоящим движком и карточками из копии пакета.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const dir = process.argv[2] || 'src/engine/srd';
const read = folder => readdirSync(join(dir, folder)).filter(f => f !== 'section.json')
  .map(f => JSON.parse(readFileSync(join(dir, folder, f), 'utf8')));
const pack = JSON.parse(readFileSync(join(dir,'manifest.json'), 'utf8'));
const data = pack.sections.find(s => s.id === 'dmg').children.flatMap(read);
const byName = name => data.find(i => i.name === name);
const boons = read('dmg-boons');
assert.equal(boons.length,26);
assert.equal(boons.filter(b => b.featData.counters?.length).length,10);
assert.equal(boons.filter(b => b.description.includes('после короткого отдыха')).length,8);
assert.equal(boons.filter(b => b.description.includes('после продолжительного отдыха')).length,2);
assert.match(byName('Дар судьбы').description, /другое.*60 футов.*к10.*бонус.*штраф/);
assert.match(byName('Дар неуязвимости').description, /любого источника.*до 0/);
assert.match(byName('Чудовища и критические попадания').description, /5 \+ 1к6.*2к6 \+ 2/);
assert.match(byName('Булава кары').description, /конструкта.*\+3.*\n\n.*7 дробящего.*14.*25 хитов/);
const defenders = data.filter(x => x.id.startsWith('zashchitnik-'));
assert.equal(defenders.length, 5);
for (const sword of defenders) {
  assert.equal(sword.magicBonus,3);
  assert.match(sword.description,/первой атаке.*часть бонуса.*все 3 единицы.*следующего хода.*держишь меч/);
}
const tableRows = (entry, heading) => {
  const block = entry.description.split('\n\n').find(s => s.startsWith('| ') && s.split('\n')[0].includes(heading));
  assert(block, entry.name + ' / ' + heading);
  return block.split('\n').slice(2).map(row => row.slice(1,-1).split('|').map(s => s.trim()));
};
const artifacts = byName('Артефакты');
const resistanceTypes = ['Звук','Излучение','Кислота','Некротическая энергия','Огонь',
  'Психическая энергия','Силовое поле','Холод','Электричество','Яд'];
assert.deepEqual(tableRows(byName('Магические предметы А–Я'), 'Вид урона'),
  resistanceTypes.map((name,i) => [String(i+1),name]));
for (const kind of resistanceTypes) {
  const variants = data.filter(x => x.id.startsWith('dospekh-soprotivleniya-')
    && x.name.endsWith(', ' + kind.toLowerCase()));
  assert.equal(variants.length,12,kind);
  for (const entry of variants) {
    assert.equal(entry.magicAttunement, 'required');
    assert.equal(entry.rarity, 'rare');
    assert(entry.description.includes('(' + kind.toLowerCase() + ')'));
  }
}
for (const [heading, expected] of [
  ['Малое положительное',9], ['Основное положительное',9],
  ['Малое отрицательное',18], ['Основное отрицательное',19],
]) {
  assert.equal(tableRows(artifacts, heading).length, expected, heading);
}
const major = Object.fromEntries(tableRows(artifacts, 'Основное отрицательное'));
const minor = Object.fromEntries(tableRows(artifacts, 'Малое отрицательное'));
assert.match(minor['36–40'], /проверки и спасброски Силы и Телосложения/);
assert.match(minor['71–80'], /300 футов.*короткого.*продолжительного/);
assert.match(minor['81–85'], /1к6 некротического.*растениям.*не являются существами/);
assert.match(major['61–65'], /4к10 психического/);
assert.match(major['66–70'], /8к10 психического/);
assert.match(major['81–85'], /3к10.*Телосложения Сл 10.*умертвие/);
const wand = byName('Палочка Оркуса');
assert.equal(wand.magicAttunement, 'required');
assert.equal(wand.magicBonus, 3);
assert.deepEqual(wand.uses, { max:7, current:7, recovery:'dawn', cost:1, formula:'1к4+3' });
assert.match(wand.description, /Телосложения Сл 17.*10к6 некротического.*умирает.*зомби/);
assert.match(wand.description, /Сл спасброска 18/);
assert.match(wand.description, /300 футов.*500 хитов/);
const costs = tableRows(wand, 'Заклинание');
const spells = new Map(read('phb-spells').map(s => [s.name, s]));
const mirror = byName('Зеркало похищения жизни');
assert.equal(mirror.weight, 50);
assert.match(mirror.description,/КД 11, 10 хитов.*дробящему/);
assert.match(mirror.description,/30 футов.*Харизмы Сл 15.*преимуществом.*Конструкт преуспевает автоматически.*12 ячеек/);
const instruments = [
  ['Арфа Анструт','very-rare','Власть над погодой, лечение ран (5-й уровень), терновая стена'],
  ['Арфа Оллава','legendary','Власть над погодой, смятение, огненная буря'],
  ['Бандура Фоклучан','uncommon','Дубинка, огонь фей, опутывание, разговор с животными'],
  ['Лира Кли','rare','Изменение формы камня, огненная стена, стена ветров'],
  ['Цитра Мак-Фуирмид','uncommon','Дубовая кора, лечение ран, туманное облако'],
  ['Лютня Досс','uncommon','Дружба с животными, защита от яда и защита от энергии (только огонь)'],
  ['Мандолина Канаит','rare','Лечение ран (3-й уровень), рассеивание магии, защита от энергии (только электричество)'],
];
const common = 'Защита от добра и зла, левитация, невидимость, полёт';
const spellNames = new Set([...spells.keys()].map(n => n.toLowerCase()));
for (const [name,rarity,extra] of instruments) {
  const instrument = byName('Инструмент бардов — ' + name);
  assert.equal(instrument.rarity,rarity,name);
  assert.equal(instrument.magicAttunement,'required',name);
  assert.match(instrument.description,/настройка бардом.*Мудрости Сл 15.*2к4 психического/);
  assert.match(instrument.description,/помехой.*фокусировки/);
  assert(instrument.description.includes(extra) && instrument.description.includes(common), name);
  for (const spell of (common + ', ' + extra).replace(/ \([^)]+\)/g,'').split(/, | и (?=защита от энергии)/)) {
    assert(spellNames.has(spell.toLowerCase()), name + ' / ' + spell);
  }
}
const stones = data.filter(x => x.id.startsWith('kamen-youn-'));
assert.equal(stones.length,14);
for (const item of stones) {
  assert.equal(item.magicAttunement,'required');
  assert.match(item.description,/1к3 футах/);
  assert.match(item.description,/КД 24, 10 хитов.*всем видам урона.*Акробатика.*Сл 24/);
}
for (const [type, level, max] of [['Поглощение',4,20],['Большое поглощение',8,50]]) {
  const item = byName('Камень Йоун — ' + type);
  assert(item.description.includes('не выше ' + level + '-го уровня'));
  assert.deepEqual(item.uses,{max,current:max,recovery:'manual',cost:1});
}
const ram = byName('Кольцо тарана');
assert.match(ram.description,/бонусом \+7/);
assert.deepEqual(tableRows(ram, 'Толчок'), [
  ['1','2к10','5 футов','+5'],['2','4к10','10 футов','+10'],['3','6к10','15 футов','+15'],
]);
assert.equal(ram.uses.formula,'1к3');
const boots = byName('Крылатые сапоги');
assert.equal(boots.uses.max,240);
assert.match(boots.description,/12 часов.*2 часа.*120 минут/);
assert.deepEqual(costs.map(row => row[0]), [
  'Восставший труп', 'Круг смерти', 'Перст смерти', 'Разговор с мёртвыми', 'Слово силы: смерть', 'Усыхание',
]);
assert.deepEqual(costs.map(row => Number(row[1])), [1,3,3,1,4,2]);
for (const [name, cost, discounted] of costs) {
  assert(spells.has(name), name);
  assert.equal(discounted, String(Math.max(0, Number(cost) - 2)), name);
}
for (const [material, range, n, rarity, proficiency] of [
  ['серебряный','01–40',2,'rare','Владение не требуется'],
  ['латунный','41–75',3,'rare','всем простым оружием'],
  ['бронзовый','76–90',4,'very-rare','всеми средними доспехами'],
  ['железный','91–00',5,'legendary','всем воинским оружием'],
]) {
  const item = byName('Рог Валгаллы — ' + material);
  assert.equal(item.rarity, rarity);
  assert.equal(item.sourcePage, 197);
  for (const word of [range, n+'к4 + '+n, proficiency, '60 футов', 'команды', '0 хитов', '1 час', '7 дней']) {
    assert(item.description.includes(word), item.name + ' / ' + word);
  }
  assert.equal(item.description.includes('нападают'), n > 2);
}
const boat = byName('Складная лодка');
assert.equal(boat.weight, 4);
for (const dim of ['12 × 6 × 6', '10 × 4 × 2', '24 × 8 × 6', '4 существ', '15 существ', 'на борту нет существ']) {
  assert(boat.description.includes(dim),dim);
}
const pipes = byName('Свирель ужаса');
assert.equal(pipes.uses.max,3);
assert.equal(pipes.uses.recovery,'dawn');
assert.equal(pipes.uses.formula,'1к3');
assert(pipes.description.includes('24 часа') && pipes.description.includes('Сл 15'));
assert.equal(byName('Скимитар скорости').magicBonus,2);
assert(byName('Седло кавалериста').description.includes('сознании'));
const scarab = byName('Скарабей защиты');
assert.equal(scarab.uses.max,12);
assert(scarab.description.includes('реакцию') && scarab.description.includes('1 заряд'));
for (const i of data.filter(i=>i.id.startsWith('svyatoy-mstitel-'))) {
  assert.equal(i.magicBonus,3);
  assert(i.description.includes('17 уровней паладина') && i.description.includes('30 футов'));
}
async function checkEngine(shared) {
  const {outputFiles} = await build({
    entryPoints: ['src/client/ui/compendium/checkDmgItems.ts'],
    alias: { '@vtt/shared/system/dnd.js': resolve('src/engine/index.ts') },
    // Вне клиента нет сокета и генератора ID оболочки. Выдачу/откат выполняет сам featApply.
    plugins: [{
      name: 'offline-feat-host',
      setup(b) {
        b.onResolve({filter:/^(?:@\/core\/entityUtils|.*\/grantedSpellPacks)$/},
          ({path}) => ({path, namespace:'offline-host'}));
        b.onLoad({filter:/.*/, namespace:'offline-host'}, ({path}) => ({
          contents: path.endsWith('entityUtils')
            ? 'export { generateId as generateEntityId } from "@vtt/shared"'
            : 'export function resolveSpellGrantsForActor() { throw Error("Unexpected spell lookup") }',
        }));
      },
    }],
    external: ['@vtt/shared'], bundle: true, platform: 'node', format: 'esm', write: false,
  });
  const source = outputFiles[0].text.replaceAll('from "@vtt/shared"', 'from "' + pathToFileURL(resolve(shared)).href + '"');
  const {checkDmgItems} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
  const original = JSON.stringify(data);
  console.log(checkDmgItems(data));
  assert.equal(JSON.stringify(data),original);
}
if (process.env.VTTG_SHARED_ENTRY) await checkEngine(process.env.VTTG_SHARED_ENTRY);
else console.log('DMG — проверены данные. Для запуска механик задай VTTG_SHARED_ENTRY или открой диагностику внутри игры.');
