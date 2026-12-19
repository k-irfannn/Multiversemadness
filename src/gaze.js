// Use both iris centers in a roll-corrected, eye-width-relative frame.
// The per-person calibration learns the camera's horizontal mirroring.
export function eyeSignal(points,width,height){
  if(!points?.[473]||!width||!height)return null
  function eye(left,right,upper,lower,iris){
    const a=points[left],b=points[right],p=points[iris]
    const dx=(b.x-a.x)*width,dy=(b.y-a.y)*height
    const span=dx*dx+dy*dy
    if(span<14*14)return null
    const vertical=q=>((q.y-a.y)*height*dx-(q.x-a.x)*width*dy)/span
    const gap=vertical(points[lower])-vertical(points[upper])
    if(gap<.105)return null
    const x=((p.x-a.x)*width*dx+(p.y-a.y)*height*dy)/span
    const y=vertical(p)
    return x>.05&&x<.95&&Math.abs(y)<.4?{x,y}:null
  }
  const a=eye(33,133,159,145,468),b=eye(362,263,386,374,473)
  if(!a||!b||Math.abs(a.y-b.y)>.16||Math.abs(a.x-b.x)>.26)return null
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2}
}

// Revisit the center to detect posture drift across the calibration.
export const targets=[[.5,.5],[.14,.22],[.5,.22],[.86,.22],[.86,.5],
  [.86,.8],[.5,.8],[.14,.8],[.14,.5],[.5,.5]].map(([x,y])=>({x,y}))
const clamp=x=>Math.max(0,Math.min(1,x))
const mean=(points,k)=>points.reduce((s,p)=>s+p[k],0)/points.length
const median=(samples,k)=>samples.map(s=>s[k]).sort((a,b)=>a-b)[samples.length>>1]

// Least-squares affine map with a separate intercept per axis.
function affine(samples,targets){
  const cx=mean(samples,'x'),cy=mean(samples,'y')
  let xx=0,yy=0,xy=0
  const deltas=samples.map(p=>{
    const x=p.x-cx,y=p.y-cy
    xx+=x*x;yy+=y*y;xy+=x*y
    return {x,y}
  })
  const det=xx*yy-xy*xy
  if(xx<.00012||yy<.00005||det<.08*xx*yy)return null
  function axis(k){
    const center=mean(targets,k)
    let u=0,v=0
    deltas.forEach(({x,y},i)=>{
      u+=x*(targets[i][k]-center)
      v+=y*(targets[i][k]-center)
    })
    const a=(yy*u-xy*v)/det,b=(xx*v-xy*u)/det
    return p=>center+a*(p.x-cx)+b*(p.y-cy)
  }
  const X=axis('x'),Y=axis('y')
  return p=>({x:X(p),y:Y(p)})
}

export function fitGaze(samples){
  // Fit all dots and each leave-one-out subset. Score before clamping so
  // extreme estimates cannot masquerade as accurate corner predictions.
  let best=null,score=Infinity
  for(let skip=-1;skip<samples.length;skip++){
    const keep=(_,i)=>i!==skip
    const map=affine(samples.filter(keep),targets.filter(keep))
    if(!map)continue
    const errors=samples.map((p,i)=>{
      const {x,y}=map(p)
      return Math.hypot(x-targets[i].x,y-targets[i].y)
    })
    if(errors[0]>.16||errors.at(-1)>.16)continue
    const loss=errors.reduce((sum,e)=>sum+Math.min(e,.22)**2,0)
    if(loss<score){score=loss;best=map}
  }
  if(!best||score>samples.length*.135**2)return null
  return p=>{
    const {x,y}=best(p)
    return {x:clamp(x),y:clamp(y)}
  }
}

// Use camera timestamps, independent of rendering rate. A median over a
// short window rejects spikes. Require agreement across the window before
// accumulating dwell so the cursor cannot select stars during a saccade.
export function createFixation(){
  let history=[],anchor=null
  return (point,time)=>{
    if(!history.length||time-history.at(-1).time>230)anchor=null
    history=history.filter(p=>time-p.time<=290)
    history.push({...point,time})
    const center={x:median(history,'x'),y:median(history,'y')}
    const distance=p=>Math.hypot(p.x-center.x,p.y-center.y)
    const good=history.filter(p=>distance(p)<.078)
    const steady=good.length>=3&&good.length>=history.length*.7&&
      good.at(-1).time-good[0].time>=145&&history.slice(-2).some(p=>distance(p)<.09)
    if(!steady)anchor=null
    else {
      const average={x:mean(good,'x'),y:mean(good,'y')}
      if(!anchor||distance(anchor)>.055)anchor=average
      else if(Math.hypot(average.x-anchor.x,average.y-anchor.y)>.012){
        anchor.x+=(average.x-anchor.x)*.28
        anchor.y+=(average.y-anchor.y)*.28
      }
    }
    return {...(anchor||center),time,steady}
  }
}

export function gazeTarget(tips,x,y,radius,current=null){
  const distance=tip=>Math.hypot(tip.x-x,tip.y-y)
  let best=null,limit=radius
  // A small margin prevents jitter from switching between adjacent nodes.
  if(current?.visible&&distance(current)<=radius){
    best=current
    limit=distance(current)-7
  }
  for(const tip of tips){
    if(!tip.visible)continue
    const d=distance(tip)
    if(d<limit){best=tip;limit=d}
  }
  return best
}

export function createCalibration(){
  const samples=[]
  let since=null,last=-Infinity,buffer=[]
  return (point,now)=>{
    if(samples.length===targets.length)return {failed:true}
    if(now-last>400){since=now;buffer=[]}
    if(!point)return {index:samples.length}
    last=now
    // Wait for the saccade to finish before collecting the fixation.
    if(now-since>=440)buffer.push(point)
    if(now-since<1080||buffer.length<7)return {index:samples.length}
    samples.push({x:median(buffer,'x'),y:median(buffer,'y')})
    since=now;buffer=[]
    if(samples.length<targets.length)return {index:samples.length}
    const fit=fitGaze(samples)
    return fit?{fit}:{failed:true}
  }
}

export function createDwell(duration=1200){
  let candidate=null,start=0,last=-Infinity,fired=false
  return (target,now)=>{
    if(!target||candidate!==target||now-last>300){
      candidate=target;start=now;fired=false
    }
    last=now
    const progress=target?clamp((now-start)/duration):0
    const activate=!fired&&progress===1
    if(activate)fired=true
    return {progress,activate}
  }
}
