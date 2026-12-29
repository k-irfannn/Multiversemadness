import {createDwell,gazeTarget,indexGazeTargets} from './gaze.js'
import {buildLore} from './lore.js'
import {layoutKey,searchTips,indexProductions,indexSeries,indexIssues,markConnections} from './atlasIndex.js'
import layout from './atlasLayout.json'
import {swayRate,createTap} from './motion.js'
import * as T from 'three'
import {recordFor,renderAppearance} from './appearances.js'
import source from './universes.txt?raw'

const records=source.trim().split(/^-{20,}\s*$/m).map(s=>s.trim()).filter(Boolean).map(row=>{
  const [,name,first,details]=row.match(/^Universe: (.*)\r?\nFirst Appearance: (.*)\r?\nDetails: (.*)$/)
  return recordFor(name,first,details)
})

// Farthest-point sampling spreads the records through the whole crown,
// including its less populated limbs. No two records share a tip.
function distribute(buds){
  if(buds.length<records.length)throw new Error('Insufficient branch tips')
  if(layout.tips.length===records.length&&layout.key===layoutKey(buds)){
    return records.map((record,i)=>({...buds[layout.tips[i]],record,x:0,y:0,visible:false}))
  }
  const distance=new Float64Array(buds.length).fill(Infinity)
  const tips=[]
  let next=0
  for(const record of records){
    const tip=buds[next]
    tips.push({...tip,record,x:0,y:0,visible:false})
    let best=-1
    for(let i=0;i<buds.length;i++){
      if(distance[i]===0)continue
      distance[i]=Math.min(distance[i],tip.p.distanceToSquared(buds[i].p))
      if(distance[i]>best){best=distance[i];next=i}
    }
  }
  return tips
}

export function createAtlas({buds,canvas,camera,tree,age,clock,renderer,currentGLSL,visit,restore,overviewPath,openProfileAt,highlight}){
  const tips=distribute(buds)
  const lore=buildLore(tips)
  const productionPeers=indexProductions(tips)
  const seriesPeers=indexSeries(tips)
  const issuePeers=indexIssues(tips)
  const pageSize=5
  let linked=[],production=[],sameSeries=[],sameIssue=[]
  function showLore(tip){
    const edges=lore.get(tip)
    production=productionPeers(tip)
    sameSeries=seriesPeers(tip)
    sameIssue=issuePeers(tip)
    const routes={
      lore:edges.map(edge=>edge.tip.route),
      issue:sameIssue.map(t=>t.route),
      series:sameSeries.map(t=>t.route),
      production:production.map(t=>t.route)
    }
    linked=[...new Set([...edges.map(edge=>edge.tip),...production,...sameIssue,...sameSeries])]
    markConnections(links.array,linked,sameSeries,sameIssue,production)
    links.needsUpdate=true
    renderLorePage(edges,0)
    return routes
  }
  function renderLorePage(edges,page){
    const start=page*pageSize
    const visible=edges.slice(start,start+pageSize)
    emphasized=null
    const box=el('lore')
    box.replaceChildren()
    function add(parent,tag,text){
      const element=document.createElement(tag)
      element.textContent=text
      parent.append(element)
      return element
    }
    if(!edges.length){
      if(!production.length&&!sameSeries.length&&!sameIssue.length)add(box,'span','This universe has no documented connections in the atlas.')
      return
    }
    const heading=add(box,'header','')
    add(heading,'small','Lore connections · '+edges.length)
    if(edges.length>pageSize){
      const pages=Math.ceil(edges.length/pageSize)
      for(const [symbol,delta,label] of [['‹',-1,'Previous connections'],['›',1,'Next connections']]){
        if(delta===1)add(heading,'span',(page+1)+' / '+pages)
        const button=add(heading,'button',symbol)
        button.setAttribute('aria-label',label)
        button.onclick=()=>{
          renderLorePage(edges,(page+delta+pages)%pages)
          ring()
          box.querySelector('[aria-label="'+label+'"]').focus({preventScroll:true})
        }
      }
    }
    for(const {tip:other,type,reason,source,url} of visible){
      const item=add(box,'div','')
      const button=add(item,'button',other.record.label.replace(/^(Earth-\d+)(?=[A-Z][a-z]|MC2)/,'$1 · '))
      button.onclick=()=>focus(other)
      bindPreview(button,other)
      const details=add(item,'details','')
      add(details,'summary',type)
      add(details,'div',reason)
      if(url){
        const link=add(details,'a',source+' ↗')
        link.href=url
        link.target='_blank'
        link.rel='noopener noreferrer'
      }else add(details,'span',source)
    }
  }
  // Resolve the fixed spatial phases once. Per-frame picking now needs only
  // four trigonometric calls for the entire canopy.
  const {sin,cos}=Math
  const waves=new Float32Array(tips.length*8)
  tips.forEach((tip,i)=>{
    const {x,y,z}=tip.p,lift=T.MathUtils.smoothstep(y,1.1,7.6)
    tip.slot=i
    let k=tip.wave=i*8
    for(const [a,r] of [[-.85*y+.71*z,.104],[x*1.9,.036],[x*1.36-z,.049],[-1.06*y+.53*x,.091]]){
      waves[k++]=lift*r*cos(a)
      waves[k++]=lift*r*sin(a)
    }
  })
  let s1=0,c1=1,s2=0,c2=1
  const el=id=>document.getElementById(id)
  const overlay=el('stars')
  // One focus indicator, independent of how many stars are lit.
  const preview=document.createElement('div')
  preview.className='connectedStar'
  preview.hidden=true
  overlay.after(preview)
  let emphasized=null
  function bindPreview(button,tip){
    button.onpointerenter=button.onfocus=()=>{emphasized=tip;ring()}
    button.onpointerleave=button.onblur=()=>{
      if(emphasized===tip){emphasized=null;ring()}
    }
  }
  const finder=el('finder'),results=el('results'),card=el('card')
  finder.placeholder='Universe, title or actor'
  const profile=el('profile')
  const tap=createTap()
  let pinned=null,hover=null,enabled=false
  // All universe markers share one GPU draw. Only project positions on the
  // CPU when picking, or when a single highlighted star needs its ring.
  const layer=new T.Scene(),geo=new T.BufferGeometry()
  const links=new T.Uint8BufferAttribute(new Uint8Array(tips.length),1)
  links.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('linkKind',links)
  geo.setAttribute('position',new T.Float32BufferAttribute(tips.flatMap(t=>t.p.toArray()),3))
  geo.setAttribute('birth',new T.Float32BufferAttribute(tips.map(t=>t.birth),1))
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
    uniforms:{age,time:clock,base:{value:4},ratio:{value:1},gain:{value:1}},
    vertexShader:currentGLSL+`
      uniform float age,time,base,ratio,gain;
      attribute float birth,linkKind;
      varying float strength,kind;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position+branchOffset(position,time),1.);
        gl_PointSize=ratio*clamp(base+570.*(1.-gl_Position.z/gl_Position.w),3.2,14.);
        kind=linkKind;
        if(kind>0.)gl_PointSize=ratio*(kind==1.||kind==4.?24.:18.);
        strength=step(birth,age)*gain*(.64+.34*sin(time*6.2831853/2.6+position.x*3.+position.z));
      }`,
    fragmentShader:`
      varying float strength,kind;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        if(kind>0.){
          vec3 ink=kind==1.?vec3(.12,.94,1.):kind==2.?vec3(.16,.43,1.):
                   kind==3.?vec3(.06,1.,.39):vec3(1.,.69,.22);
          float core=1.-smoothstep(.07,.24,r);
          float halo=.58*exp(-5.*r*r)+.53*(1.-smoothstep(.24,.42,r));
          gl_FragColor=vec4(ink*halo+vec3(core),kind==4. ? .7 : .6);
          return;
        }
        vec3 c=mix(vec3(.13,.64,1.),vec3(1.),1.-smoothstep(.13,.36,r));
        gl_FragColor=vec4(c,strength*(1.-smoothstep(.19,.65,r)));
      }`
  })
  const stars=new T.Points(geo,material)
  stars.matrixAutoUpdate=false
  layer.add(stars)
  const viewport=new T.Vector2()
  const world=new T.Vector3(),projection=new T.Matrix4()
  function project(tip){
    const w=viewport.x,h=viewport.y
    tip.visible=false
    if(!enabled||age.value<tip.birth)return
    const {x,y,z}=tip.p,k=tip.wave
    world.set(x+s1*waves[k]+c1*waves[k+1]+s2*waves[k+2]+c2*waves[k+3],
      y+c1*waves[k+4]-s1*waves[k+5],z+c1*waves[k+6]-s1*waves[k+7]).applyMatrix4(projection)
    if(Math.abs(world.x)>1||Math.abs(world.y)>1||Math.abs(world.z)>1)return
    tip.x=(world.x+1)*w/2;tip.y=(1-world.y)*h/2
    tip.visible=true
  }
  function ring(){
    if(emphasized)project(emphasized)
    if(preview.hidden===!!emphasized?.visible)preview.hidden=!emphasized?.visible
    if(emphasized?.visible)preview.style.transform='translate('+emphasized.x+'px,'+emphasized.y+'px)'
    const active=pinned||hover
    if(active)project(active)
    if(overlay.hidden===!!active?.visible)overlay.hidden=!active?.visible
    if(active?.visible)overlay.style.transform='translate('+active.x+'px,'+active.y+'px)'
  }
  // Reuse the projections while the scene is still (gaze, reduced motion,
  // or several input events before the next draw). A new pose expires them.
  let nearby=null,projected=false
  function projectAll(){
    if(projected)return
    tips.forEach(project)
    projected=true
  }
  function draw(show,detail){
    nearby=null
    projected=false
    const phase=clock.value*swayRate
    s1=sin(phase);c1=cos(phase);s2=sin(2*phase);c2=cos(2*phase)
    renderer.getSize(viewport)
    enabled=show
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(tree.matrixWorld)
    ring()
    if(!show||age.value<4)return
    stars.matrix.copy(tree.matrixWorld)
    stars.matrixWorldNeedsUpdate=true
    material.uniforms.ratio.value=renderer.getPixelRatio()
    material.uniforms.base.value=viewport.x<720?2.7:4.3
    material.uniforms.gain.value=(detail?.43:viewport.x<720?.55:.7)*(1-.64*highlight.value)
    const auto=renderer.autoClear
    renderer.autoClear=false
    renderer.render(layer,camera)
    renderer.autoClear=auto
  }
  function nearest(x,y,r){
    if(!enabled||!profile.hidden)return null
    let best=null,distance=r*r
    // A lit endpoint takes priority over tiny unlit stars behind it.
    if(pinned){
      for(const tip of linked){
        if(!projected)project(tip)
        if(!tip.visible)continue
        const d=(tip.x-x)**2+(tip.y-y)**2
        if(d<distance){best=tip;distance=d}
      }
      if(best)return best
    }
    projectAll()
    for(const tip of tips){
      if(!tip.visible)continue
      const d=(tip.x-x)**2+(tip.y-y)**2
      if(d<distance){best=tip;distance=d}
    }
    return best
  }
  function display(tip,pin){
    if(!pin&&pinned){
      emphasized=null
      linked=[]
      links.array.fill(0)
      links.needsUpdate=true
    }
    hover=pin?null:tip
    pinned=pin?tip:null
    card.classList.remove('pathView')
    card.hidden=!tip
    card.classList.toggle('pinned',!!pinned)
    card.style.left=card.style.top=''
    el('extra').replaceChildren()
    if(pin)renderAppearance(el('extra'),tip,tips,focus,production,sameSeries,sameIssue,bindPreview)
    if(tip){
      const {label,first,details}=tip.record
      card.querySelector('h2').textContent=label
      el('first').textContent=first
      card.querySelector('p').textContent=details
      if(!pin){
        card.style.left=Math.max(10,tip.x+card.offsetWidth+25>innerWidth?tip.x-card.offsetWidth-16:tip.x+16)+'px'
        card.style.top=Math.max(8,Math.min(innerHeight-card.offsetHeight-10,tip.y-40))+'px'
      }
    }
    ring()
  }
  function dismiss(){
    if(pinned)restore()
    clear()
  }
  function clear(){
    pending=null
    if(pinned)card.scrollTop=0
    display(null,false)
    results.hidden=true
    finder.value=''
    canvas.style.cursor=''
  }
  // Coalesce high-frequency mouse events into one atlas hit test per frame.
  let pending=null,hoverFrame=0
  function pickHover(){
    hoverFrame=0
    if(!pending||!enabled||pinned)return
    const tip=nearest(pending.clientX,pending.clientY,9)
    pending=null
    canvas.style.cursor=tip?'pointer':''
    if(!pinned&&tip!==hover)display(tip,false)
  }
  canvas.addEventListener('pointermove',e=>{
    tap.move(e)
    if(!enabled||!profile.hidden||pinned||e.buttons||e.pointerType==='touch')return
    pending=e
    if(!hoverFrame)hoverFrame=requestAnimationFrame(pickHover)
  })
  canvas.addEventListener('pointerleave',hideHover)
  canvas.addEventListener('pointerdown',e=>{
    results.hidden=true
    tap.start(e)
    hideHover()
  })
  canvas.addEventListener('pointercancel',tap.cancel)
  canvas.addEventListener('lostpointercapture',tap.cancel)
  canvas.addEventListener('pointerup',e=>{
    if(!tap.finish(e))return
    const tip=nearest(e.clientX,e.clientY,e.pointerType==='touch'?18:10)
    if(tip)focus(tip,true)
    else if(!openProfileAt(e))dismiss()
  })
  let showingPath=false
  function focus(tip,direct=false){
    // Reset before replacing the card to avoid forcing full layout of the new cast and connections.
    if(pinned)card.scrollTop=0
    pending=null
    canvas.style.cursor=''
    results.hidden=true;finder.value='';finder.blur()
    const routes=showLore(tip)
    display(tip,true)
    showingPath=true
    el('visit').textContent='Zoom to branch'
    visit(tip,direct,routes)
  }
  let matches=[]
  function search(){
    const term=finder.value.trim().toLowerCase()
    matches=searchTips(tips,term)
    results.hidden=false;results.replaceChildren()
    if(!matches.length)results.textContent='No matching universe'
    let count=0
    function page(){
      for(const tip of matches.slice(count,count+50)){
        const button=document.createElement('button')
        button.textContent=tip.record.label;button.onclick=()=>focus(tip)
        if(term&&tip.record.show){
          const subtitle=document.createElement('span')
          subtitle.textContent=tip.record.first+' · '+tip.record.show.year
          button.append(subtitle)
        }
        results.append(button)
      }
      count+=50
      if(count<matches.length){
        const more=document.createElement('button')
        more.textContent='Show more…';more.onclick=()=>{page();more.nextElementSibling?.focus();more.remove()}
        results.append(more)
      }
    }
    page();results.scrollTop=0
  }
  finder.oninput=finder.onfocus=search
  finder.onkeydown=e=>{
    if(e.isComposing)return
    if(e.key==='Enter'&&matches.length)focus(matches[0])
    if(e.key==='ArrowDown'){e.preventDefault();results.querySelector('button')?.focus()}
  }
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.isComposing)return
    if(!results.hidden){
      e.preventDefault()
      e.stopPropagation()
      results.hidden=true
      finder.value=''
      finder.blur()
      return
    }
    dismiss()
    finder.blur()
  })
  document.addEventListener('pointerdown',e=>{if(!el('atlas').contains(e.target))results.hidden=true})
  el('atlas').addEventListener('focusout',e=>{if(e.relatedTarget&&!el('atlas').contains(e.relatedTarget))results.hidden=true})
  el('dismiss').onclick=dismiss
  el('visit').onclick=()=>{
    if(!pinned)return
    if(showingPath){
      showingPath=false
      card.classList.remove('pathView')
      el('visit').textContent='Show full path'
      visit(pinned,true)
      return
    }
    showingPath=true
    card.classList.add('pathView')
    card.scrollTop=0
    el('visit').textContent='Zoom to branch'
    overviewPath()
  }
  function depthAt(x,y){
    const tip=enabled&&nearest(x,y,9)
    if(!tip)return null
    project(tip)
    // Recover eye-space depth from the projected star, including its sway.
    const m=camera.projectionMatrix.elements
    return m[14]/(world.z+m[10])
  }
  function hideHover(){
    pending=null
    if(hover)display(null,false)
    if(canvas.style.cursor)canvas.style.cursor=''
  }
  const cursor=document.createElement('div')
  cursor.id='gazeCursor'
  cursor.hidden=true
  cursor.setAttribute('aria-hidden','true')
  document.body.append(cursor)
  const dwell=createDwell()
  let candidate=null,quietUntil=0,previousSample=null
  function releaseGaze(){
    cursor.hidden=true
    candidate=previousSample=null
    dwell(null,0)
  }
  function manualInput(){
    quietUntil=performance.now()+950
    if(!cursor.hidden||previousSample||candidate)releaseGaze()
  }
  for(const event of ['pointerdown','pointermove','wheel','keydown','resize']){
    window.addEventListener(event,manualInput,{capture:true,passive:true})
  }
  document.addEventListener('visibilitychange',releaseGaze)
  function updateGaze(gaze,now,inFlight){
    if(!gaze?.ready||pinned||inFlight||tap.active||!results.hidden){
      if(!cursor.hidden)releaseGaze()
      return
    }
    const point=gaze.current
    if(!point||now-point.time>300||now<quietUntil){
      if(!cursor.hidden)releaseGaze()
      return
    }
    if(previousSample===point)return
    const x=point.x*innerWidth,y=point.y*innerHeight
    if(!profile.hidden||document.querySelector('dialog[open]')||
        document.elementFromPoint(x,y)!==canvas){
      releaseGaze()
      return
    }
    if(!point.steady)releaseGaze()
    previousSample=point
    if(hover)hideHover()
    cursor.hidden=false
    if(enabled&&point.steady&&!nearby){
      projectAll()
      nearby=indexGazeTargets(tips)
    }
    const radius=Math.min(48,Math.max(26,innerWidth*.035))
    candidate=enabled&&point.steady?gazeTarget(nearby(x,y),x,y,radius,candidate):null
    const {progress,activate}=dwell(candidate,point.time)
    cursor.classList.toggle('locked',!!candidate)
    cursor.style.transform='translate('+(candidate?.x??x)+'px,'+(candidate?.y??y)+'px) translate(-50%,-50%)'
    cursor.style.setProperty('--progress',progress*100+'%')
    if(activate){
      const selected=candidate
      releaseGaze()
      focus(selected,true)
    }
  }
  return {draw,clear,depthAt,hideHover,updateGaze}
}
