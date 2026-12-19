import test from 'node:test'
import assert from 'node:assert/strict'
import {facePosition, offset} from './src/pose.js'

const center = facePosition({originX:240,originY:160,width:160,height:160},640,480)
test('centering holds the current view',()=>{
  assert.deepEqual(center,{x:0.5,y:0.5,size:0.25})
  assert.deepEqual(offset(center,center),[0,0,0])
})
test('moving right, up and closer inverts the angles and reduces distance',()=>{
  const [az,el,zoom] = offset(center,{x:0.4,y:0.4,size:0.3})
  assert.ok(az<0 && el<0 && zoom<0)
})
test('large movements stay bounded',()=>{
  assert.deepEqual(offset(center,{x:1,y:1,size:0.05}),[120,68,0.65])
})
test('a small head movement gives an obvious change in perspective',()=>{
  const [az,el,zoom] = offset(center,{x:0.45,y:0.45,size:0.275})
  assert.ok(Math.abs(az+28.8)<1e-6)
  assert.ok(Math.abs(el+19.2)<1e-6)
  assert.ok(Math.exp(zoom)<0.85)
})

import {handPosition, handOffset} from './src/pose.js'
function palm(gap, x=0.5, y=0.5, scale=0.1) {
  const points = Array.from({length:21},()=>({x,y}))
  points[5].x -= scale/2
  points[17].x += scale/2
  points[8].x += gap*scale
  return handPosition(points,640,480)
}
test('pinch and spread change zoom independently of rotation',()=>{
  const base = palm(0.8)
  const close = handOffset(base,palm(0.1))
  const far = handOffset(base,palm(1.5))
  assert.deepEqual(close.slice(0,2),[0,0])
  assert.ok(close[2]<-0.55 && far[2]>0.55)
})
test('moving the palm or changing hand size preserves relative zoom',()=>{
  const [az,el,z] = handOffset(palm(0.8),palm(0.8,0.35,0.4,0.2))
  assert.ok(az>40 && el>16 && Math.abs(z)<1e-6)
})
test('inverted palm steering preserves sensitivity on both axes',()=>{
  const [az,el] = handOffset(palm(0.8),palm(0.8,0.45,0.45))
  const [reverseX,reverseY] = handOffset(palm(0.8),palm(0.8,0.55,0.55))
  assert.ok(Math.abs(reverseX+21.6)<1e-6 && Math.abs(reverseY+13.2)<1e-6)
  assert.ok(Math.abs(az-21.6)<1e-6 && Math.abs(el-13.2)<1e-6)
})
test('hand rotation and pinch zoom stay bounded',()=>{
  assert.deepEqual(handOffset(palm(1.5),palm(0,0.1,0.1)),[135,68,-0.65])
})

import {bloomGesture} from './src/pose.js'
test('only matching, sustained two-hand gestures change the flower',()=>{
  const state = {}, closed = palm(0.1), open = palm(1.1)
  assert.equal(bloomGesture(state,[closed,closed],0),null)
  assert.equal(bloomGesture(state,[closed,closed],160),'bud')
  assert.equal(bloomGesture(state,[closed,open],400),null)
  assert.equal(bloomGesture(state,[open],600),null)
  assert.equal(bloomGesture(state,[open,open],800),null)
  assert.equal(bloomGesture(state,[open,open],1000),'bloom')
})

import {trackHands} from './src/pose.js'
test('stable palm and pinch reject jitter and one bad frame but follow deliberate movement',()=>{
  const state={}
  let p
  for(let i=0;i<30;i++){
    const noise=i===12?1:Math.sin(i)*.02
    ;[p]=trackHands(state,[palm(.8+noise,.5+noise*.16)],i*33)
    assert.ok(Math.abs(p.x-.5)<.002&&Math.abs(p.gap-.8)<.015)
  }
  for(let i=30;i<34;i++)[p]=trackHands(state,[palm(.15,.35,.62)],i*33)
  assert.ok(p.x<.36&&p.y>.61&&p.gap<.18)
})
test('brief second-hand detections and dropouts do not switch modes',()=>{
  const state={},a=palm(.7,.3),b=palm(.4,.8)
  trackHands(state,[a],0)
  assert.equal(trackHands(state,[b,a],35)[0].x,a.x)
  assert.equal(trackHands(state,[a,b],70).length,1)
  assert.equal(trackHands(state,[b,a],135).length,2)
  assert.equal(trackHands(state,[a],180).length,0)
  assert.equal(trackHands(state,[a],400).length,1)
})
test('loss of tracking clears the old steering origin and interrupted two-hand holds',()=>{
  const state={},a=palm(.2)
  trackHands(state,[a],0)
  state.center=a
  trackHands(state,[palm(.8,.8)],800)
  assert.equal(state.center,null)
  assert.equal(bloomGesture(state,[a,a],1000),null)
  assert.equal(bloomGesture(state,[a,a],1900),null)
})
