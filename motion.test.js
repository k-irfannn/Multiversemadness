import test from 'node:test'
import assert from 'node:assert/strict'
import {damp,wheelStep,zoomBy} from './src/motion.js'
test('same response at 30, 60 and 120 frames per second',()=>{
 for(const fps of [30,60,120]){
  let x=0
  for(let i=0;i<fps/5;i++)x=damp(x,1,1/fps,15)
  assert.ok(Math.abs(x-(1-Math.exp(-3)))<1e-6)
 }
})
test('bounded, reversible, normalized zoom',()=>{
 assert.equal(wheelStep(3,1),wheelStep(48,0))
 assert.ok(wheelStep(1,2)>0&&wheelStep(1,2)<.35)
 assert.ok(Math.abs(zoomBy(zoomBy(1,.2),-.2)-1)<1e-6)
 assert.equal(zoomBy(1,100),2)
 assert.equal(zoomBy(1,-100),.022)
})
test('off-center zoom follows the projection ray, including view offsets',async()=>{
  const {cursorTravel}=await import('./src/motion.js')
  const {PerspectiveCamera,Vector2,Vector3}=await import('three')
  const camera=new PerspectiveCamera(39,1.5,.05,180)
  camera.setViewOffset(1200,800,100,-50,1200,800)
  camera.position.set(5,8,19)
  camera.lookAt(0,4,0)
  camera.updateMatrixWorld()
  const mouse=new Vector2(-.52,.41)
  const anchor=new Vector3(mouse.x,mouse.y,.99).unproject(camera)
  const original=camera.position.clone()
  for(const distance of [1,.5,-1.5]){
    const lateral=cursorTravel(new Vector3(),camera,mouse,distance)
    camera.position.add(lateral)
    camera.translateZ(-distance)
    camera.updateMatrixWorld()
    const p=anchor.clone().project(camera)
    assert.ok(Math.hypot(p.x-mouse.x,p.y-mouse.y)<1e-9)
  }
  assert.ok(camera.position.distanceTo(original)<1e-9)
})

test('a drag cannot become a tap when it returns to its starting point',async()=>{
 const {createTap}=await import('./src/motion.js')
 const tap=createTap()
 const e={pointerId:7,isPrimary:true,button:0,clientX:1,clientY:2}
 tap.start(e)
 tap.move({...e,clientX:20})
 assert.equal(tap.finish(e),false)
 tap.start(e)
 tap.cancel(e)
 assert.equal(tap.active,false)
 assert.equal(tap.finish(e),false)
 tap.start(e)
 tap.start({...e,pointerId:8,isPrimary:false})
 assert.equal(tap.finish(e),false)
 tap.start(e)
 assert.equal(tap.finish({...e,clientX:3}),true)
 assert.equal(tap.finish(e),false)
})
