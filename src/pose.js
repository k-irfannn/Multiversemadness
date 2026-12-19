const limit = (value, range) => Math.max(-range, Math.min(range, value))
export function facePosition(box, width, height) {
  return {
    x: (box.originX + box.width / 2) / width,
    y: (box.originY + box.height / 2) / height,
    size: box.width / width
  }
}
export function offset(center, current) {
  // A front camera's raw image is reversed relative to the viewer.
  return [
    limit((current.x - center.x) * 576, 120),
    limit((current.y - center.y) * 384, 68),
    limit(Math.log(center.size / current.size) * 1.8, 0.65)
  ]
}

// Use palm landmarks only for steering, so a pinch doesn't shift the pivot.
export function handPosition(points, width, height) {
  const palm = [0, 5, 9, 13, 17].map(i => points[i])
  const mean = key => palm.reduce((sum,p) => sum+p[key],0)/palm.length
  const distance = (a,b) => Math.hypot((points[a].x-points[b].x)*width,
    (points[a].y-points[b].y)*height)
  const scale = Math.max(distance(5,17),distance(0,9),1)
  return {x:mean('x'), y:mean('y'), gap:limit(distance(4,8)/scale,1.7)}
}

export function handOffset(center, point) {
  return [
    limit((center.x-point.x)*432,135),
    limit((center.y-point.y)*264,68),
    limit((point.gap-center.gap)*0.8,0.65)
  ]
}

// Both normalized gaps must agree for a short hold. Ignore mixed gestures.
export function bloomGesture(state, hands, now) {
  const next = hands.length !== 2 ? null
    : hands.every(p => p.gap < 0.34) ? 'bud'
    : hands.every(p => p.gap > 0.86) ? 'bloom' : null
  const interrupted = now - state.lastGestureFrame > 250
  state.lastGestureFrame = now
  if (interrupted || state.pending !== next) {
    state.pending = next
    state.since = now
  }
  return next && now - state.since >= 150 ? next : null
}

// Reject a single bad landmark frame. Filter palm and pinch independently
// so fast finger motion cannot amplify steering noise (or vice versa).
function filterPalm(state,raw,now){
  const dt=now-state.lastPalm
  state.lastPalm=now
  if(!state.filtered||dt>220){
    state.previous=state.latest=state.filtered=raw
    return raw
  }
  const before=state.previous,last=state.latest,base=state.filtered
  state.previous=last
  state.latest=raw
  function axis(key,noise){
    const a=before[key],b=last[key],c=raw[key]
    const median=Math.max(Math.min(a,b),Math.min(Math.max(a,b),c))
    const delta=median-base[key]
    const speed=Math.min(1,Math.abs(delta)/noise)
    return base[key]+delta*(-Math.expm1(-dt/(15+100*(1-speed)**3)))
  }
  state.filtered={x:axis('x',.024),y:axis('y',.03),gap:axis('gap',.18)}
  return state.filtered
}

export function trackHands(state,hands,now){
  if(now-(state.seen??-Infinity)>480){
    state.center=state.filtered=state.pairStart=null
  }
  if(now-(state.seen??-Infinity)>200)state.pairStart=null
  if(hands.length)state.seen=now
  if(hands.length===2){
    state.pairStart??=now
    if(now-state.pairStart>=85||now-state.lastPair<180){
      state.lastPair=now
      state.filtered=state.center=null
      return hands
    }
    // Detector order can change when a second palm enters the frame.
    const p=state.filtered
    if(!p)return []
    const d=h=>Math.hypot(h.x-p.x,h.y-p.y)
    return [filterPalm(state,d(hands[0])<=d(hands[1])?hands[0]:hands[1],now)]
  }
  state.pairStart=null
  if(!hands.length||now-state.lastPair<180)return []
  return [filterPalm(state,hands[0],now)]
}
