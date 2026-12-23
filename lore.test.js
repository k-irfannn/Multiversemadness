import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildLore} from './src/lore.js'

const records=readFileSync('src/universes.txt','utf8').trim().split(/^-{20,}\s*$/m).map(s=>{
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
