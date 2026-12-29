import {test} from 'node:test'
import assert from 'node:assert/strict'
import {routeRings} from './src/branchPath.js'

test('path starts at the root and stops each parent at the selected fork',()=>{
  const root={first:0,sides:4,count:10}
  const limb={first:60,sides:3,count:5,parent:root,fork:.36}
  const tip={first:105,sides:4,count:5,parent:limb,fork:.8}
  assert.deepEqual(routeRings(tip),[[0,4,3],[60,3,4],[105,4,5]])
})
test('a new selection leaves no sibling in the route',()=>{
  const root={first:0,sides:4,count:10}
  routeRings({first:44,sides:3,count:4,parent:root,fork:.5})
  assert.deepEqual(routeRings({first:59,sides:3,count:4,parent:root,fork:.9}),[[0,4,9],[59,3,4]])
})

import * as T from 'three'
import {createPath} from './src/branchPath.js'
test('glow follows the common fork, switches strength and clears unrelated limbs',()=>{
  const tree=new T.Group(),wood=new T.BufferGeometry()
  const points=[]
  function limb(x,y,dx,dy,parent,fork){
    const node={first:points.length/3,count:4,sides:1,parent,fork}
    if(parent)(parent.children??=[]).push(node)
    for(let i=0;i<=4;i++)points.push(x+i*dx,y+i*dy,0)
    return node
  }
  const base=limb(0,0,0,1)
  const a=limb(0,1,1,0,base,.25),b=limb(0,3,-1,0,base,.75)
  const one=limb(1,1,0,1,a,.25),two=limb(3,1,0,1,a,.75)
  const other=limb(-2,3,0,1,b,.5)
  wood.setAttribute('axis',new T.Float32BufferAttribute(points,3))
  const path=createPath(tree,wood,{value:0},'',{value:1})
  const mask=wood.getAttribute('pathMask')
  // Earth-72223: the final two peers share a limb and the last forks earlier.
  // Stopping the mask walk at that fork must not move the ribbon origin.
  path.select(other,[],[],[two,one])
  const ribbon=tree.children[0].geometry.attributes
  const at=(i,x,y)=>ribbon.position.getX(i)===x&&ribbon.position.getY(i)===y
  assert.ok(at(0,0,0),'the glow starts at the trunk')
  for(const [x,y,strength] of [[-2,7,1],[1,5,.6],[3,5,.6]]){
    assert.ok(ribbon.strength.array.some((s,i)=>at(i,x,y)&&s===Math.fround(strength)))
  }
  path.select(one,[two])
  assert.equal(mask.getX(one.first+4),1)
  assert.equal(mask.getX(two.first+4),.6)
  assert.equal(mask.getX(a.first+3),.6)
  assert.equal(mask.getX(a.first+4),0)
  assert.equal(mask.getX(other.first),0)
  const geo=tree.children[0].geometry
  assert.ok(geo.attributes.along.array.every(Number.isFinite))
  assert.ok(geo.getAttribute('strength').array.some(k=>Math.abs(k-.6)<1e-6))
  for(const i of geo.index.array)assert.ok(i<geo.attributes.position.count)
  path.select(one,[other,two],[two])
  assert.ok(Math.abs(mask.getX(two.first+4)-.7)<.003)
  assert.equal(mask.getX(one.first+4),1)
  assert.equal(mask.getX(other.first+4),.6)
  const levels=tree.children[0].geometry.attributes.strength.array
  for(const value of [1,.7,.6])assert.ok(levels.includes(Math.fround(value)))
  path.select(one,[two,other],[],[two])
  assert.equal(mask.getX(two.first+4),.6)
  assert.equal(mask.getX(one.first+4),1)
  assert.equal(wood.attributes.comicMask.getX(two.first+4),1)
  assert.equal(wood.attributes.comicMask.getX(other.first+4),0)
  assert.equal(wood.attributes.comicMask.getX(one.first+4),0)
  const attrs=tree.children[0].geometry.attributes
  assert.ok(attrs.comicMask.array.includes(1))
  attrs.comicMask.array.forEach((flag,i)=>{
    if(flag)assert.equal(attrs.strength.getX(i),Math.fround(.6))
  })
  path.select(one,[two,other],[],[other],[two])
  assert.equal(mask.getX(two.first+4),.6)
  assert.equal(wood.attributes.comicMask.getX(two.first+4),-1)
  assert.equal(wood.attributes.comicMask.getX(other.first+4),1)
  assert.equal(wood.attributes.comicMask.getX(one.first+4),0)
  const mixed=tree.children[0].geometry.attributes
  assert.ok(mixed.comicMask.array.includes(-1))
  mixed.comicMask.array.forEach((flag,i)=>{
    if(flag)assert.equal(mixed.strength.getX(i),Math.fround(.6))
  })
  path.select(two,[one])
  assert.ok(wood.attributes.comicMask.array.every(v=>v===0))
  assert.equal(mask.getX(one.first),.6)
  assert.equal(mask.getX(two.first),1)
  path.select(other)
  assert.equal(mask.getX(a.first),0)
  assert.equal(mask.getX(one.first),0)
  assert.equal(mask.getX(two.first),0)
})
test('connections use separate major limbs and share the trunk without double drawing it',()=>{
  const tree=new T.Group(),wood=new T.BufferGeometry()
  const coords=[]
  function node(parent,fork,x,y,dx,dy){
    const first=coords.length/3
    for(let i=0;i<=4;i++)coords.push(x+dx*i,y+dy*i,0)
    return {parent,fork,first,sides:1,count:4}
  }
  const trunk=node(null,0,0,0,0,1)
  const a=node(trunk,.25,0,1,1,0),b=node(trunk,.75,0,3,-1,0)
  const one=node(a,.5,2,1,0,1),two=node(b,.5,-2,3,0,1)
  wood.setAttribute('axis',new T.Float32BufferAttribute(coords,3))
  const path=createPath(tree,wood,{value:0},'',{value:1})
  path.select(one,[two])
  const mask=wood.attributes.pathMask
  assert.equal(mask.getX(one.first+4),1)
  assert.equal(mask.getX(two.first+4),.6)
  assert.equal(mask.getX(b.first+3),0)
  assert.equal(mask.getX(trunk.first+2),.6)
  const {position,along}=tree.children[0].geometry.attributes
  assert.equal(position.count,2*(8+3+7))
  assert.ok(along.array.every(Number.isFinite))
})

test('a side shoot very close to a bark ring still shares its exact junction',()=>{
  const wood=new T.BufferGeometry(),tree=new T.Group()
  const root={first:0,sides:1,count:2}
  const leader={first:3,sides:1,count:1,parent:root,fork:1}
  const side={first:5,sides:1,count:1,parent:root,fork:.500005}
  wood.setAttribute('axis',new T.Float32BufferAttribute([
    0,0,0, 0,1,0, 0,2,0, 0,2,0, 0,3,0, 0,1.00001,0, 1,2,0
  ],3))
  const path=createPath(tree,wood,{value:0},'',{value:1})
  path.select(leader,[side])
  const {position}=tree.children[0].geometry.attributes
  const y=wood.attributes.axis.getY(side.first)
  // Two ribbon edges in both the leader and the side strip.
  assert.equal(Array.from({length:position.count},(_,i)=>position.getY(i)).filter(v=>v===y).length,4)
})
