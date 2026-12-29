import {readFileSync} from 'node:fs'
import {joinRingNormals} from './src/materials.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {forestTexture,bakeSky,foliage} from './src/forest.js'
import {finishPass} from './src/atmosphere.js'

test('procedural bark repeats deterministically and includes crevices',()=>{
  const map=forestTexture(64)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.deepEqual(map.image.data,forestTexture(64).image.data)
  const heights=map.image.data.filter((_,i)=>i%4===0)
  assert.ok(Math.max(...heights)-Math.min(...heights)>120)
})

test('an overhead canopy occludes the ground while exposed foliage sees open sky',()=>{
  const buds=[]
  for(let x=-6;x<=6;x++)for(let z=-6;z<=6;z++)buds.push({p:new T.Vector3(x/3,1,z/3)})
  const sky=bakeSky(buds)
  assert.ok(sky(new T.Vector3())<sky(new T.Vector3(0,2,0)))
})

test('sprouting and shrinking displays the same leaf instances at the same time',()=>{
  const tree=new T.Group(),wood=new T.BufferGeometry()
  const xyz=[]
  for(let i=0;i<49;i++)xyz.push(0,i/6,0)
  for(const name of ['position','axis','color'])wood.setAttribute(name,new T.Float32BufferAttribute(xyz,3))
  const grow=foliage(tree,[],wood,{first:0,count:48,sides:1},()=>1,{},'')
  const mesh=tree.children[0]
  grow(0)
  assert.equal(mesh.count,0)
  grow(2)
  const young=mesh.count
  grow(16)
  assert.ok(young>0&&mesh.count>young)
  grow(2)
  assert.equal(mesh.count,young)
})

test('shutter is bounded and disabled for gaze, reduced motion and idle views',()=>{
  let pass
  const update=finishPass({addPass(p){pass=p}})
  const motion=pass.uniforms.shutter.value
  update(.1,0,33,false)
  assert.equal(motion.length(),0)
  update(2,1,.3,false)
  assert.ok(motion.length()>0&&motion.length()<=.004001)
  update(2,1,.3,false)
  assert.equal(motion.length(),0)
  update(0,0,1,true)
  assert.equal(motion.length(),0)
  pass.dispose()
})

test('sunlit leaves bounce light toward a shaded bud',()=>{
  const origin=new T.Vector3()
  const canopy=[{p:origin}]
  for(let x=-6;x<=6;x++)for(let z=-16;z<=6;z++)canopy.push({p:new T.Vector3(x/3,1,z/3)})
  const sky=bakeSky(canopy)
  assert.ok(sky.direct(origin)<1)
  assert.ok(sky.bounce(origin)>0&&sky.bounce(origin)<1)
  assert.equal(bakeSky([{p:origin}]).bounce(origin),0)
})

test('bark UV seams keep distinct vertices and share a unit normal',()=>{
  const normals=new T.Float32BufferAttribute([0,1,0, 0,0,1, 1,0,0],3)
  joinRingNormals(normals,[0,2])
  const n=i=>new T.Vector3().fromBufferAttribute(normals,i)
  assert.deepEqual(n(0),n(2))
  assert.ok(Math.abs(n(0).length()-1)<1e-6)
  assert.equal(n(1).z,1)
})

test('local surface sets include WebP color, relief and packed scalar data',()=>{
  for(const set of ['bark','leaf','rock','moss']){
    for(const layer of set==='leaf'?['color','normal']:['color','normal','surface']){
      const data=readFileSync(new URL(`./src/pbr/${set}-${layer}.webp`,import.meta.url))
      assert.equal(data.toString('ascii',8,12),'WEBP')
      assert.equal(data.readUInt32LE(4)+8,data.length)
    }
  }
})
