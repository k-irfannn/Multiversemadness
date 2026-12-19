// Adapted from JEOresearch/EyeTracker b1fbb66,
// Webcam3DTracker/MonitorTracking.py. See EyeTracker-LICENSE.txt (MIT).
// Estimate the sphere center behind the canthus midpoint, using the
// head's local forward axis. Scale radius with eye width, including depth.
export function binocularRay(points,w,h,m){
  if(!m||m.length!==16)return null
  // MediaPipe face coordinates are y-up and z-toward the viewer.
  const length=Math.hypot(m[8],m[9],m[10])
  if(!(length>0&&m[10]/length>.65))return null
  function direction(a,b,i){
    const left=points[a],right=points[b],iris=points[i]
    const z=p=>(p.z??0)*w
    const radius=.42*Math.hypot((right.x-left.x)*w,(right.y-left.y)*h,z(right)-z(left))
    const scale=radius/length
    const x=(iris.x-(left.x+right.x)/2)*w+m[8]*scale
    const y=(iris.y-(left.y+right.y)/2)*h-m[9]*scale
    const depth=z(iris)-(z(left)+z(right))/2-m[10]*scale
    const size=Math.hypot(x,y,depth)
    if(!(size>radius*.35&&size<radius*2&&depth<0))return null
    return [x/size,y/size,depth/size]
  }
  const l=direction(33,133,468),r=direction(362,263,473)
  if(!l||!r)return null
  const [x,y,z]=l.map((v,i)=>v+r[i])
  // Signed yaw and pitch of the normalized sum. atan2 cancels the
  // common normalization factor. Calibration learns the display axes.
  return {x:-Math.atan2(x,-z),y:-Math.atan2(y,-z)}
}
