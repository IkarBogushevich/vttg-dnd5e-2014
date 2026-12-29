// Проверка с настоящим движком и карточками из копии пакета.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const dir = process.argv[2] || 'src/engine/srd';
const read = folder => readdirSync(join(dir, folder)).filter(f => f !== 'section.json')
  .map(f => JSON.parse(readFileSync(join(dir, folder, f), 'utf8')));
const data = ['dmg-armor','dmg-weapons','dmg-wonders'].flatMap(read);
const byName = name => data.find(i => i.name === name);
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
