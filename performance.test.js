import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createBranchPicker} from './src/branchPicker.js'
import {foliage} from './src/forest.js'

test('zoom depth agrees with Three.js across detail levels, clipping and tree scale',()=>{
  const pick=createBranchPicker()
  const high=new T.BufferGeometry()
  high.setAttribute('position',new T.Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 0,1,0, -1,-1,1, 1,-1,1, 0,1,1
  ],3))
  high.setIndex([0,1,2,5,4,3])
  high.computeBoundingBox()
  const low=high.clone()
  low.setIndex([0,1,2])
  const mesh=new T.Mesh(high,new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.scale.set(.3,2,3)
  mesh.position.set(1,1,-2)
  mesh.updateMatrixWorld()
  const bounds=high.boundingBox
  const cells=[{mesh,high,bounds,limbs:[
    {bounds,fineStart:0,fineEnd:3,coarseStart:0,coarseEnd:3},
    {bounds,fineStart:3,fineEnd:6,coarseStart:3,coarseEnd:3}
  ]}]
  for(const geometry of [high,low]){
    mesh.geometry=geometry
    for(const [x,near,far] of [[1,0,10],[1,5,10],[1,0,3],[2,0,10]]){
      const cast=new T.Raycaster(new T.Vector3(x,1,5),new T.Vector3(0,0,-1),near,far)
      const ray=cast.ray.clone().applyMatrix4(mesh.matrixWorld.clone().invert())
      assert.equal(pick(cells,ray,cast.ray,mesh.matrixWorld,near,far),
        cast.intersectObject(mesh)[0]?.distance??Infinity)
    }
  }
})

test('close-up patches preserve every living leaf, transform and light sample',()=>{
  const tree=new T.Group(),wood=new T.BufferGeometry()
  const coords=Array.from({length:49},(_,i)=>[0,i/6,0]).flat()
  for(const key of ['position','axis','color'])wood.setAttribute(key,new T.Float32BufferAttribute(coords,3))
  wood.setAttribute('dates',new T.Float32BufferAttribute(new Float32Array(98),2))
  const trunk={first:0,count:20,sides:1}
  const route={first:30,sides:1,count:4,parent:{parent:{parent:trunk}}}
  const buds=Array.from({length:20},()=>({p:new T.Vector3(0,6,0),birth:14,route}))
  const sky=Object.assign(()=>1,{direct:()=>.9,bounce:()=>.1})
  const grow=foliage(tree,buds,wood,trunk,sky,{},'')
  const [whole,patches]=tree.children
  function samples(mesh){
    const {life,irradiance}=mesh.geometry.attributes
    const result=[]
    for(let i=0;i<mesh.count;i++){
      if(life.getY(i)>=2)continue
      result.push([life,irradiance,mesh.instanceMatrix].map(a=>
        a.array.slice(i*a.itemSize,(i+1)*a.itemSize).join(',')).join('|'))
    }
    return result
  }
  for(const t of [14,16]){
    grow(t,false)
    const expected=samples(whole)
    assert.ok(expected.length)
    grow(t,true)
    assert.ok(patches.visible&&!whole.visible)
    assert.deepEqual(patches.children.flatMap(samples).sort(),expected.sort())
  }
  grow(3,true)
  assert.ok(whole.visible&&!patches.visible)
})

import {createPath} from './src/branchPath.js'
test('dense selections bound GPU writes and preserve pending clears across rapid switches',()=>{
  const wood=new T.BufferGeometry(),points=[]
  const root={first:0,sides:1,count:2}
  points.push(0,0,0,0,1,0,0,2,0)
  const tips=Array.from({length:100},(_,i)=>{
    const first=points.length/3
    points.push(0,1,0,1,1,i,2,1,i,0,0,0,0,0,0)
    return {first,count:2,sides:1,parent:root,fork:.5}
  })
  wood.setAttribute('axis',new T.Float32BufferAttribute(points,3))
  const path=createPath(new T.Group(),wood,{value:0},'',{value:1})
  const {pathMask,comicMask}=wood.attributes
  path.select(tips[0],[],[],tips.slice(1))
  for(const attr of [pathMask,comicMask]){
    assert.ok(attr.updateRanges.length<=32)
    attr.clearUpdateRanges()
  }
  path.select(tips[1],[])
  path.select(tips[2],[])
  for(const attr of [pathMask,comicMask]){
    assert.ok(attr.updateRanges.length<=32)
    const old=tips[99].first
    assert.equal(attr.array[old],0)
    assert.ok(attr.updateRanges.some(r=>r.start<=old&&r.start+r.count>old))
  }
  assert.equal(pathMask.array[tips[2].first],255)
  assert.equal(pathMask.array[tips[1].first],0)
})

test('warming the glow shader leaves the tree unlit and the first selection functional',()=>{
  const tree=new T.Group(),wood=new T.BufferGeometry(),highlight={value:0}
  wood.setAttribute('axis',new T.Float32BufferAttribute([0,0,0,0,1,0,0,2,0],3))
  const path=createPath(tree,wood,{value:0},'',highlight)
  const trunk={first:0,count:2,sides:1}
  const ribbon=tree.children[0]
  path.prime(trunk,()=>{
    path.draw(390,844)
    assert.ok(ribbon.visible)
    assert.ok(ribbon.geometry.index.count)
    assert.equal(wood.attributes.pathMask.array[2],255)
  })
  assert.equal(highlight.value,0)
  assert.ok(!ribbon.visible)
  assert.ok(wood.attributes.pathMask.array.every(x=>x===0))
  assert.ok(wood.attributes.comicMask.array.every(x=>x===0))
  highlight.value=1
  path.select(trunk)
  path.draw(390,844)
  assert.ok(ribbon.visible)
  assert.equal(wood.attributes.pathMask.array[2],255)
})
