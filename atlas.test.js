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

import {indexProductions} from './src/atlasIndex.js'
test('production branches include every card entry, preserving leading zeros',()=>{
 const show={source:'film'}
 const tips=['005','215','0304','400','506','762','800','809'].map(id=>({record:{name:'Earth-'+id,first:'Encore',show}}))
 const other={record:{first:'Encore',show:{source:'unrelated'}}}
 const peers=indexProductions([other,...tips])
 assert.deepEqual(peers(tips[6]),[...tips.slice(0,6),tips[7]])
 assert.deepEqual(peers(tips[7]),tips.slice(0,7))
 assert.deepEqual(peers({record:{first:'Encore'}}),[])
})

import {readFileSync} from 'node:fs'
test('every production card includes all its other universes in both directions',()=>{
 const read=file=>readFileSync(new URL('./src/'+file,import.meta.url),'utf8')
 const shows=new Map()
 for(const show of JSON.parse(read('screen.json'))){
   for(const id of Object.keys(show.scenes))shows.set('Earth-'+id,show)
 }
 const tips=Array.from(read('universes.txt').matchAll(/^Universe: (.*)\r?\nFirst Appearance: (.*)$/gm),([,name,first])=>{
   const show=shows.get(name)
   return {record:{name,first,show:show?.first===first?show:null}}
 })
 const peers=indexProductions(tips)
 let linked=0,total=0
 for(const tip of tips){
   const {show,first}=tip.record
   const expected=show?tips.filter(t=>t!==tip&&t.record.show?.source===show.source&&t.record.first===first):[]
   assert.deepEqual(peers(tip),expected)
   if(expected.length)linked++
   total+=expected.length
 }
 console.log({linked,total})
 assert.ok(linked>0)
 assert.equal(peers(tips.find(t=>t.record.name==='Earth-800')).length,32)
})

import {indexSeries} from './src/atlasIndex.js'
test('series paths match every other issue in each series, including long lists',()=>{
 const data=readFileSync(new URL('./src/universes.txt',import.meta.url),'utf8')
 const tips=Array.from(data.matchAll(/^Universe: (.*)\r?\nFirst Appearance: (.*)$/gm),([,name,first])=>({
   record:{name,first,series:first.match(/^(.+?) #(\d+[A-Za-z]?)$/)?.[1]}
 }))
 const peers=indexSeries(tips)
 let linked=0
 for(const tip of tips){
   const {series,first}=tip.record
   const expected=series?tips.filter(t=>t.record.series===series&&t.record.first!==first):[]
   assert.deepEqual(peers(tip),expected)
   if(expected.length)linked++
 }
 assert.ok(linked>=2221)
})

import {indexIssues} from './src/atlasIndex.js'
test('issue links include every other universe in the exact comic issue',()=>{
 const data=readFileSync(new URL('./src/universes.txt',import.meta.url),'utf8')
 const tips=Array.from(data.matchAll(/^Universe: (.*)\r?\nFirst Appearance: (.*)$/gm),([,name,first])=>({
   record:{name,first,series:first.match(/^(.+?) #(\d+[A-Za-z]?)$/)?.[1]}
 }))
 const peers=indexIssues(tips)
 let linked=0
 for(const tip of tips){
   const expected=tip.record.series?tips.filter(t=>t!==tip&&t.record.first===tip.record.first):[]
   assert.deepEqual(peers(tip),expected)
   if(expected.length)linked++
 }
 assert.equal(linked,1905)
 assert.equal(peers(tips.find(t=>t.record.name==='Earth-8234')).length,82)
})

import {markConnections} from './src/atlasIndex.js'
test('marker buffer resets stale links and respects overlapping connection types',()=>{
 const data=new Uint8Array(5).fill(4)
 const tips=Array.from(data,(_,slot)=>({slot}))
 markConnections(data,tips.slice(0,4),tips.slice(1,4),[tips[2]],[tips[3]])
 assert.deepEqual([...data],[1,2,3,4,0])
 markConnections(data,[],[],[],[])
 assert.ok(data.every(x=>!x))
})

import {universeIdentity} from './src/atlasIndex.js'
test('Earth-616 search distinguishes comics and MCU while retaining both catalog IDs',()=>{
 const tips=['Earth-6160Ultimate Universe','Earth-616Prime Marvel Universe','Earth-199999'].map(name=>({
   record:{...universeIdentity(name),fields:[name.toLowerCase()]}
 }))
 const [,comic,mcu]=tips
 assert.equal(mcu.record.label,'Earth-616 (MCU) / Earth-199999')
 assert.equal(comic.record.label,'Earth-616 (Comics) · Prime Marvel Universe')
 assert.deepEqual(searchTips(tips,'earth-616').slice(0,2),[comic,mcu])
 for(const term of ['earth-199999','earth-616 (mcu)','mcu',mcu.record.label.toLowerCase()]){
   assert.deepEqual(searchTips(tips,term),[mcu])
 }
 assert.deepEqual(searchTips(tips,'earth-616prime'),[comic])
})
