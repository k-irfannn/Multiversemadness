// Shared by the branch shader and the screen-space universe picker.
export const swayRate=2*Math.PI/3.25*0.6

// Exponential response in seconds so high-refresh displays follow the same path.
export function damp(value,target,dt,rate){
  if(Math.abs(target-value)<.00001)return target
  return target+(value-target)*Math.exp(-rate*dt)
}
export function wheelStep(delta,mode,trackpadPinch=false){
  const pixels=delta*(mode===1?16:mode===2?480:1)
  return Math.max(-.29,Math.min(.29,pixels*(trackpadPinch?.009:.00115)))
}
export function zoomBy(value,step,minimum=.022){
  return Math.max(minimum,Math.min(2,value*Math.exp(step)))
}

// The dolly already moves along camera -Z. Supply the lateral displacement
// of that same ray, including asymmetric projections used by the profile.
export function cursorTravel(out,camera,cursor,distance){
  const m=camera.projectionMatrix.elements
  return out.set((cursor.x+m[8])/m[0],(cursor.y+m[9])/m[5],0)
    .applyQuaternion(camera.quaternion).multiplyScalar(distance)
}

// Remember the full gesture, even if a drag finishes where it started.
export function createTap(){
  let start=null,dragged=false
  function move(e){
    if(start&&e.pointerId===start.pointerId&&
       Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>=6)dragged=true
  }
  return {
    get active(){return !!start},
    start(e){
      if(!e.isPrimary||e.button!==0){dragged=true;return}
      start=e
      dragged=false
    },
    move,
    cancel(e){if(start?.pointerId===e.pointerId)start=null},
    finish(e){
      if(!start||e.pointerId!==start.pointerId)return false
      move(e)
      start=null
      return !dragged
    }
  }
}
