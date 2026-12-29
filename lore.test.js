import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildLore} from './src/lore.js'

const records=readFileSync('src/universes.txt','utf8').trim().split(/^-{20,}\s*$/m).filter(s=>s.trim()).map(s=>{
 const [name,first,details]=s.trim().split('\n').map(line=>line.slice(line.indexOf(': ')+2))
 return {record:{name,first,details}}
})
const graph=buildLore(records)
function links(id){
 const tip=records.find(t=>t.record.name==='Earth-'+id)
 return graph.get(tip).map(edge=>edge.tip.record.name)
}
test('the MCU, comics and animated universes have distinct identities',()=>{
 assert.ok(links('199999').includes('Earth-838'))
 assert.ok(links('838').includes('Earth-199999'))
 assert.ok(!links('616Prime Marvel Universe').includes('Earth-838'))
 assert.ok(links('616Prime Marvel Universe').includes('Earth-1610Ultimate Marvel'))
 assert.ok(!links('616B').includes('Earth-616Prime Marvel Universe'))
 assert.ok(links('8').includes('Earth-65'))
 assert.equal(links('65564').length,0)
})
test('all links have evidence, real endpoints and one reverse link',()=>{
 for(const [a,edges] of graph){
   assert.equal(new Set(edges.map(e=>e.tip)).size,edges.length)
   for(const e of edges){
     assert.notEqual(a,e.tip)
     assert.ok(e.source&&e.reason&&e.type)
     assert.ok(graph.get(e.tip).some(r=>r.tip===a&&r.reason===e.reason))
   }
 }
})
test('catalog title suffixes and leading zeros retain their identities',()=>{
 assert.ok(links('61112 Age of Ultron').includes('Earth-45162'))
 assert.ok(links('3111602').includes('Earth-460'))
 assert.ok(links('001').includes('Earth-65'))
 assert.ok(!links('1').includes('Earth-65'))
 assert.ok(!links('616 Beta').includes('Earth-1610Ultimate Marvel'))
 console.log('Linked worlds', [...graph.values()].filter(rows=>rows.length).length,'relationships',[...graph.values()].flat().length/2)
})

test('screen crossovers use the right version of each world',()=>{
 assert.ok(links('10005').includes('Earth-1127'))
 assert.ok(links('96283').includes('Earth-120703'))
 assert.ok(links('1130').includes('Earth-62171'))
 assert.ok(links('29929').includes('Earth-51825'))
 assert.ok(!links('29929').includes('Earth-2149Marvel Zombies'))
 assert.ok(!links('42').includes('Earth-1610Ultimate Marvel'))
 assert.ok(!links('005').includes('Earth-800'))
})
test('alternate timelines and named realms retain source-specific connections',()=>{
 assert.ok(links('10943').includes('Earth-10071'))
 assert.ok(links('616Prime Marvel Universe').includes('Mojoverse'))
 assert.ok(links('616Prime Marvel Universe').includes('DC Universe'))
 assert.ok(links('15513').includes('Earth-18119'))
 assert.ok(!links('15513').includes('Earth-12313'))
 assert.ok(links('001').includes('Earth-3145'))
 assert.ok(links('2149Marvel Zombies').includes('Earth-91126Earth-Z'))
 assert.ok(!links('11429').includes('Earth-8351'))
})

test('alternate outcomes stay distinct from travel and team-ups',()=>{
 const mcu=records.find(t=>t.record.name==='Earth-199999')
 assert.equal(graph.get(mcu).find(e=>e.tip.record.name==='Earth-82111').type,'Alternate outcome')
 assert.ok(links('616B').includes('Earth-23693'))
 assert.ok(!links('616Prime Marvel Universe').includes('Earth-23693'))
 assert.ok(links('12041').includes('Earth-24233'))
 assert.ok(!links('12041').includes('Earth-1610Ultimate Marvel'))
 assert.ok(links('71986').includes('Earth-15176'))
 assert.ok(!links('12101').includes('Earth-15176'))
})

test('every reviewed event resolves in the full catalog',async()=>{
 const {events}=await import('./src/loreEvents.js')
 const reasons=new Set([...graph.values()].flat().map(edge=>edge.reason))
 for(const [from,to,,reason] of events)assert.ok(reasons.has(reason),from+' to '+to)
 assert.equal(records.length,4093)
})
