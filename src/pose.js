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
  if (state.pending !== next) {
    state.pending = next
    state.since = now
  }
  return next && now - state.since >= 150 ? next : null
}
