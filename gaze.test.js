import {test} from 'node:test'
import assert from 'node:assert/strict'
import {eyeSignal,fitGaze,targets,createDwell,createCalibration} from './src/gaze.js'

function face(dx=0,dy=0,open=.02) {
  const p=[]
  for(const [x,a,b,u,d,i] of [[.3,33,133,159,145,468],[.7,362,263,386,374,473]]){
    p[a]={x:x-.05,y:.45};p[b]={x:x+.05,y:.45}
    p[u]={x,y:.45-open};p[d]={x,y:.45+open}
    p[i]={x:x+dx,y:.45+dy}
  }
  return p
}
test('both iris centers steer and blinks or missing faces pause',()=>{
  const a=eyeSignal(face(),640,480),b=eyeSignal(face(.006,-.005),640,480)
  assert.ok(b.x>a.x&&b.y<a.y)
  assert.equal(eyeSignal(face(0,0,.001),640,480),null)
  assert.equal(eyeSignal(null,640,480),null)
})
const signal=({x,y})=>({x:.5-.12*x+.015*y,y:.01+.078*y+.009*x})
test('calibration learns mirrored axes and rejects a fixed stare',()=>{
  assert.equal(fitGaze(targets.map(()=>({x:0,y:0}))),null)
  const fit=fitGaze(targets.map(signal))
  const p=fit(signal({x:.27,y:.84}))
  assert.ok(Math.abs(p.x-.27)<.001&&Math.abs(p.y-.84)<.001)
})
test('automatic calibration ignores gaps and isolated outliers',()=>{
  const sample=createCalibration()
  let result
  for(let t=0;t<12000;t+=80){
    const i=result?.index??0
    result=sample(t%800===0?{x:1,y:1}:signal(targets[i]),t)
    if(result.fit)break
  }
  assert.ok(result.fit)
})
test('dwell requires consistent recent observations and fires once until reset',()=>{
  const hold=createDwell()
  for(let t=0;t<=600;t+=100)assert.ok(!hold('a',t).activate)
  assert.equal(hold('b',650).progress,0)
  assert.equal(hold('b',1400).progress,0)
  let fires=0
  for(let t=1500;t<4000;t+=100)if(hold('b',t).activate)fires++
  assert.equal(fires,1)
  hold(null,4000)
  assert.equal(hold('b',4050).progress,0)
})

import {createFixation,gazeTarget} from './src/gaze.js'
test('fixations reject spikes, track deliberate shifts and require fresh frames',()=>{
  const track=createFixation()
  let p
  for(let i=0;i<24;i++){
    p=track({x:i===13?.91:.4+.025*Math.sin(i),y:.6+.02*Math.cos(i)},i*50)
    if(i>9)assert.ok(p.steady&&Math.abs(p.x-.4)<.014)
  }
  for(let i=24;i<33;i++)p=track({x:.75,y:.25},i*50)
  assert.ok(p.steady&&Math.abs(p.x-.75)<.01)
  assert.ok(!track({x:.75,y:.25},2400).steady)
})
test('an unsteady scan does not count as a fixation',()=>{
  const track=createFixation()
  for(let i=0;i<20;i++)assert.ok(!track({x:i*.05,y:.4},i*50).steady)
})
test('direct gaze picks a single visible star, tolerates jitter and releases on exit',()=>{
  const a={visible:true,x:10,y:0},b={visible:true,x:35,y:0}
  const tips=[a,b,{visible:false,x:20,y:0}]
  assert.equal(gazeTarget(tips,20,0,30),a)
  assert.equal(gazeTarget(tips,24,0,30,a),a)
  assert.equal(gazeTarget(tips,34,0,30,a),b)
  assert.equal(gazeTarget(tips,90,0,30,b),null)
})
test('calibration tolerates a single missed dot and checks center drift',()=>{
  const samples=targets.map(signal)
  samples[2]=signal({x:.12,y:.9})
  const fit=fitGaze(samples)
  const p=fit(signal({x:.25,y:.68}))
  assert.ok(Math.abs(p.x-.25)<.01&&Math.abs(p.y-.68)<.01)
  samples[samples.length-1]=signal({x:.05,y:.98})
  assert.equal(fitGaze(samples),null)
})

import {createEyeCalibration,checkDots} from './src/gaze.js'
const frontal=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
test('3D eye rays compensate for head rotation and reject unusable pose',()=>{
  const a=eyeSignal(face(),640,480,frontal)
  const tilted=[...frontal]
  tilted[8]=.1
  tilted[10]=Math.sqrt(.99)
  const b=eyeSignal(face(-.0042),640,480,tilted)
  assert.ok(Math.abs(a.ray.x-b.ray.x)<.001)
  assert.ok(Math.abs(a.x-b.x)>.04)
  assert.equal(eyeSignal(face(),640,480,[]).ray,null)
})
test('independent checks choose the more accurate mapping and measure pixel error',()=>{
  for(const useRay of [true,false]){
    const sample=createEyeCalibration(1000,700)
    let result
    for(let t=0;t<22000;t+=50){
      const i=result?.index??0
      const dot=[...targets,...checkDots][i]
      const good=signal(dot),bad=signal({...dot,x:dot.x+(i>=targets.length?.1:0)})
      result=sample({...useRay?bad:good,ray:useRay?good:bad},t)
      if(result.fit)break
    }
    assert.equal(result.mode,useRay?'3D':'Iris')
    assert.ok(result.error<1)
  }
})

import {indexGazeTargets} from './src/gaze.js'
test('spatial index preserves direct gaze selection across cell boundaries',()=>{
  const tips=Array.from({length:4093},(_,i)=>({x:i*103%1171,y:i*67%773,visible:i%7!==0}))
  const nearby=indexGazeTargets(tips)
  let current=null
  for(let x=0;x<1200;x+=17){
    const y=x*37%760
    const candidates=nearby(x,y)
    assert.ok(candidates.length<500)
    const expected=gazeTarget(tips,x,y,48,current)
    assert.equal(gazeTarget(candidates,x,y,48,current),expected)
    current=expected
  }
})
