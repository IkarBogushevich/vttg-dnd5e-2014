// Проверка структуры и упаковки. Правильность перевода и баланса проверяется отдельно.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { join, relative, resolve } from 'node:path';

const load = path => JSON.parse(readFileSync(path, 'utf8'));
const root = resolve(process.argv[2] || 'src/engine/srd');
const pack = load(join(root, 'manifest.json'));
const system = load('system.json');
const project = load('PROJECT.json');
assert.equal(system.compendiumSystemId, system.id);
assert.equal(project.systemId, system.id);
assert.equal(system.version, load('package.json').version);
assert.equal(pack.id, 'ikarushka-2014');
assert.equal(pack.readOnly, true);
const counts = { phb: 573, dmg: 1068 };
const entries = [];
const files = new Set(['manifest.json']);
const ids = new Set();
const sections = new Set();
let tables = 0;
let ranges = 0;
let rarityFilters = 0;

function checkTables(text, name) {
  let total = 0;
  for (const match of text.matchAll(/(?:^\|.*\|[ \t]*\r?\n){1,}^\|.*\|[ \t]*$/gm)) {
    const rows = match[0].trim().split(/\r?\n/).map(line => line.trim().slice(1,-1).split('|').map(s => s.trim()));
    assert(rows.length >= 3 && rows.every(row => row.length === rows[0].length), name + ' / ширина таблицы');
    assert(rows[1].every(s => /^:?-{3,}:?$/.test(s)), name + ' / заголовок');
    total++;
    const index = rows[0].findIndex(x => /^к(4|6|8|10|12|20|100)$/.test(x));
    if (index < 0) continue;
    ranges++;
    const sides = Number(rows[0][index].slice(1));
    let next = 1;
    for (const row of rows.slice(2)) {
      const vals = row[index].split(/[–—-]/).map(s => s === '00' ? 100 : Number(s));
      assert.equal(vals[0], next, name + ' / пропуск или повтор в таблице');
      assert(vals.at(-1) >= next && vals.at(-1) <= sides, name + ' / неверный интервал');
      next = vals.at(-1) + 1;
    }
    assert.equal(next, sides + 1, name + ' / конец таблицы');
  }
  assert.equal(total, (text.match(/^\|\s*:?-{3}/gm) || []).length, name + ' / разметка таблиц');
  tables += total;
  return total;
}
for (const part of pack.sections) {
  for (const folder of part.children) {
    assert(!sections.has(folder) && folder.startsWith(part.id + '-'));
    sections.add(folder);
    const dir = join(root, folder);
    const section = load(join(dir, 'section.json'));
    assert.equal(section.id, folder);
    for (const filter of section.view?.filters ?? []) {
      if (filter.path === 'rarity') {
        assert.equal(filter.format, 'itemRarity', folder + ' / локализация редкости');
        rarityFilters++;
      }
    }
    files.add(folder + '/section.json');
    let itemCount = 0;
    for (const name of readdirSync(dir)) {
      if (name === 'section.json') continue;
      assert(/^[a-z0-9_-]+\.json$/.test(name), name);
      const entry = load(join(dir, name));
      assert.equal(name, entry.id + '.json');
      assert.equal(entry.sourceKey, part.id);
      assert.equal(entry.type, section.dataKind);
      assert(!ids.has(entry.id), name + ' / дубль');
      ids.add(entry.id);
      files.add(folder + '/' + name);
      assert(entry.name?.trim() && entry.description?.trim(), name);
      assert(!/Механическая карточка|ДРИЗЗТ ДО|изменено Эрратой|undefined|\[object Object\]|<script|https?:\/\/|[a-z]:\\\\|\.pdf\b|\|url:\//i.test(JSON.stringify(entry)), name);
      const n = checkTables(entry.description, name);
      if (entry.type === 'background') {
        assert(entry.featGrant?.featureDescription && entry.equipmentOptions.length > 0, name);
        assert.equal(n,4,name);
      }
      if (entry.type === 'spell' && entry.components.material) {
        assert(/[а-яё]/i.test(entry.components.materialDescription || ''), name);
      }
      for (const object of [entry, ...entry.subclasses || []]) {
        assert(object.description?.trim(), name);
        for (const f of object.features || []) {
          assert(f.description?.trim() && !f.description.includes(' ур. · '), name);
          checkTables(f.description, name + ' / ' + f.name);
        }
      }
      entries.push(entry);
      itemCount++;
    }
    assert(itemCount > 0, folder);
  }
  assert.equal(entries.filter(x => x.sourceKey === part.id).length, counts[part.id]);
}
const allFiles = readdirSync(root, {recursive:true}).map(f => join(root, f)).filter(p => statSync(p).isFile());
for (const file of allFiles) {
  const name = relative(root,file).replaceAll('\\','/');
  assert(files.has(name), name);
  if (process.argv[2]) assert.deepEqual(load(file), load(join('src/engine/srd',name)),name);
}
assert.equal(files.size, allFiles.length);
assert.equal(sections.size,32);
const gear = new Map(entries.filter(e => ['weapon','tool','equipment'].includes(e.type) && e.sourceKey === 'phb').map(e => [e.id,e]));
const linked = new Set();
for (const bg of entries.filter(e => e.type === 'background')) {
  for (const option of bg.equipmentOptions) {
    for (const item of option.items.flatMap(i => i.alternatives ?? [i])) {
      const actual = gear.get(item.url);
      assert(actual?.description && !actual.isMagical, bg.key + ' / ' + item.name);
      const alias = { 'club-phb': 'Дубинка', 'clothes-common-phb': 'Обычная одежда' };
      assert.equal(actual.name, alias[item.url] ?? item.name);
      if (actual.type === 'tool') assert.equal(actual.baseToolType + '-phb', item.url);
      linked.add(item.url);
    }
  }
}
assert.equal(linked.size,78);
assert.equal(gear.get('lute-phb').cost,'35 зм');
assert.equal(gear.get('lute-phb').weight,2);
assert.equal(entries.length,project.bundledEntries);
const spells = entries.filter(e => e.type === 'spell');
assert.equal(spells.length,361);
assert.equal(spells.filter(e => e.level === 0).length,27);
assert.equal(entries.flatMap(e => e.subclasses || []).length,40);
assert.equal(entries.filter(e => e.type === 'glossary').length,175);
assert(ranges > 30 && tables >= 127);
assert.equal(rarityFilters, 14);
await import('./check-background-kits.mjs');
await import('./check-review-geometry.mjs');
await import('./check-dmg-chases-siege.mjs');
await import('./check-dmg-diseases-poisons.mjs');
await import('./check-dmg-madness-xp.mjs');
await import('./check-dmg-scrolls.mjs');
await import('./check-dmg-items.mjs');
await import('./check-dmg-variants.mjs');
console.log({entries:entries.length,sections:sections.size,tables,ranges,files:files.size});
