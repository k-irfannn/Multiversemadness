import {test} from 'node:test'
import assert from 'node:assert/strict'
import {searchTips,layoutKey} from './src/atlasIndex.js'
test('search preserves exact, field and stable tie ordering',()=>{
 const tips=[['earth-42','miles','loki'],['earth-4','loki','miles'],['earth-400','loki','miles']].map(fields=>({record:{fields}}))
 assert.deepEqual(searchTips(tips,'earth-4'),[tips[1],tips[0],tips[2]])
 assert.deepEqual(searchTips(tips,'loki'),[tips[1],tips[2],tips[0]])
 assert.deepEqual(searchTips(tips,''),tips)
 assert.deepEqual(searchTips(tips,'zzz'),[])
})
test('reordered or changed geometry invalidates the layout',()=>{
 const a={p:{x:2,y:1,z:4}},b={p:{x:2,y:1,z:4.001}}
 assert.notEqual(layoutKey([a,b]),layoutKey([b,a]))
 assert.notEqual(layoutKey([a,b]),layoutKey([a,a]))
})
