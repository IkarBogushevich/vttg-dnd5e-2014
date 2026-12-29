// Проверка движка на поставляемых карточках. Не подключается к игровому миру.
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/engine/startingEquipment.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const engine = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const dir = process.argv[2] || 'src/engine/srd';
const entries = folder => readdirSync(join(dir,folder)).filter(f => f !== 'section.json')
  .map(f => JSON.parse(readFileSync(join(dir,folder,f),'utf8')));
const gear = new Map(['phb-gear','phb-tools','phb-weapons'].flatMap(entries).map(i => [i.id,i]));
const expected = {
  acolyte:[6,15], charlatan:[4,15], criminal:[3,15], entertainer:[4,15],
  'folk-hero':[5,10], 'guild-artisan':[4,15], hermit:[4,5], noble:[4,25],
  outlander:[5,10], sage:[6,10], sailor:[5,10], soldier:[5,10], urchin:[6,10],
};
let paths = 0;
const backgrounds = entries('phb-backgrounds');
assert.equal(backgrounds.length,13);
for (const bg of backgrounds) {
  const options = bg.equipmentOptions;
  const items = options[0].items;
  const [count,coins] = expected[bg.key];
  assert.equal(engine.initialBackgroundKit(options,false),0);
  assert.equal(engine.initialBackgroundKit(options,true),-1);
  assert.equal(engine.resolveBackgroundKit(options,null,{}),null);
  assert.deepEqual(engine.resolveBackgroundKit(options,-1,{}),{items:[],coins:0});
  let cases = [{}];
  for (const [pos, item] of items.entries()) {
    if (!item.alternatives) continue;
    assert.equal(engine.resolveBackgroundKit(options,0,cases[0]),null);
    cases = cases.flatMap(c => item.alternatives.map((_,n) => ({...c,[pos]:n})));
  }
  if (bg.key === 'entertainer') {
    assert.equal(cases.length,30);
    assert.deepEqual(bg.toolGrant.items,['disguise-kit']);
    assert.deepEqual(bg.skillGrant.skills,['acrobatics','performance']);
    assert.deepEqual(engine.suggestKitChoices(items,['lute']),{0:4});
    assert.deepEqual(engine.suggestKitChoices(items,['viol','disguise-kit']),{0:9});
    assert.deepEqual(engine.suggestKitChoices(items,['lute','viol']),{});
    assert.equal(engine.resolveBackgroundKit(options,0,{0:4}),null);
    assert.equal(engine.resolveBackgroundKit(options,0,{1:0}),null);
  }
  for (const choices of cases) {
    const kit = engine.resolveBackgroundKit(options,0,choices);
    assert.equal(kit.items.length,count);
    assert.equal(kit.coins,coins);
    const wallet = {cp:7,sp:5,ep:2,gp:100,pp:3};
    assert.deepEqual(engine.addStartingCoins(wallet,coins),{...wallet,gp:100+coins});
    assert.equal(wallet.gp,100);
    const given = kit.items.map((item,n) => {
      const row = gear.get(item.url);
      assert(row?.description && !row.isMagical,item.name);
      return {...row,id:'qa-'+n,name:item.name,quantity:item.quantity,isReadOnly:false,
        grantedBy:{kind:'background',key:bg.key}};
    });
    if (bg.key === 'entertainer') {
      assert.equal(given[0].type,'tool');
      assert.equal(given[0].baseToolType,bg.toolGrant.choices.from[choices[0]]);
      assert.equal(given.reduce((n,item) => n + item.weight,0),given[0].weight + 5);
    }
    assert.deepEqual(engine.missingKitItems(items,choices,given),[]);
    assert.deepEqual(engine.missingKitItems(items,choices,[]),kit.items);
    for (const [pos,held] of given.entries()) {
      const partial = given.filter((_,i) => i !== pos);
      const missing = engine.missingKitItems(items,choices,partial);
      assert.deepEqual(missing,[kit.items[pos]]);
      if (held.quantity > 1) {
        partial.push({...held,quantity:held.quantity-1});
        assert.equal(engine.missingKitItems(items,choices,partial)[0].quantity,1);
      }
    }
    const empty = given.map(({name,id,quantity,grantedBy}) => ({
      name,id,quantity,grantedBy,description:'',type:'equipment',rarity:'none',cost:'',weight:0,isReadOnly:false,
    }));
    const fixed = engine.restoreKitDetails(empty,bg.key,items,gear);
    assert.deepEqual(fixed,given);
    assert.deepEqual(engine.restoreKitDetails(fixed,bg.key,items,gear),fixed);
    const own = empty.map(i => ({...i,description:'Моя заметка'}));
    assert.deepEqual(engine.restoreKitDetails(own,bg.key,items,gear),own);
    assert.deepEqual(engine.restoreKitDetails(empty,'other',items,gear),empty);
    paths++;
  }
}
console.log('Backgrounds 13, kit paths '+paths+', Entertainer 30, recovery and no duplicates OK');
