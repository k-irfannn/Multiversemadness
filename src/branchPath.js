import * as T from 'three'

// Walk back to the trunk. Each child's first ring is the exact junction,
// so never include rings from the continuation beyond that fork.
export function routeRings(node){
  const spans=[]
  let end=1
  while(node){
    spans.push([node.first,node.sides,Math.floor(node.count*end)])
    end=node.fork
    node=node.parent
  }
  return spans.reverse()
}

export function createPath(tree,wood,clock,currentGLSL,highlight){
  const axis=wood.getAttribute('axis')
  const mask=new T.Uint8BufferAttribute(new Uint8Array(axis.count),1,true)
  mask.setUsage(T.DynamicDrawUsage)
  wood.setAttribute('pathMask',mask)
  // One signed byte per vertex encodes series (+1), issue (-1) or neither.
  const comicMask=new T.Int8BufferAttribute(new Int8Array(axis.count),1,true)
  comicMask.setUsage(T.DynamicDrawUsage)
  wood.setAttribute('comicMask',comicMask)

  // A thin core stays legible through overlapping branches. The bark itself
  // carries the wider light, using the same mask at both detail levels.
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,
    uniforms:{time:clock,highlight,density:{value:0},viewport:{value:new T.Vector2()}},
    vertexShader:currentGLSL+`
      uniform float time,density;
      uniform vec2 viewport;
      attribute vec3 beforePoint,afterPoint;
      attribute float side,along,strength,comicMask;
      varying float vSide,vAlong,vStrength,vComic;
      vec4 projectPoint(vec3 p){
        return projectionMatrix*modelViewMatrix*vec4(p+branchOffset(p,time),1.);
      }
      void main(){
        vec4 a=projectPoint(beforePoint),b=projectPoint(afterPoint);
        vec4 center=projectPoint(position);
        vec2 tangent=(b.xy*max(a.w,.001)-a.xy*max(b.w,.001))*viewport;
        vec2 across=vec2(-tangent.y,tangent.x)/max(length(tangent),.0001);
        float width=mix(15.,6.5,density*(1.-step(.95,strength)));
        center.xy+=across*side*width*mix(.78,1.,step(.65,strength))*clamp(viewport.x/800.,.72,1.)*center.w/viewport;
        gl_Position=center;
        vSide=side;
        vAlong=along;
        vStrength=strength;
        vComic=comicMask;
      }`,
    fragmentShader:`
      uniform float time,highlight,density;
      varying float vSide,vAlong,vStrength,vComic;
      void main(){
        float d=abs(vSide);
        float pulse=pow(.5+.5*cos(6.2831853*(vAlong-time*.23)),22.);
        float primary=step(.65,vStrength);
        float core=1.-smoothstep(.018,.14+fwidth(vSide)*.38,d);
        vec3 tint=mix(vec3(.045,.79,.92),vec3(1.,.56,.105),primary);
        tint=mix(tint,vec3(.035,.26,1.35),max(vComic,0.));
        tint=mix(tint,vec3(.035,1.,.14),max(-vComic,0.));
        float crowd=density*(1.-step(.95,vStrength));
        vec3 light=(1.-.62*crowd)*tint*(.24*exp(-6.*d*d)+.36*exp(-39.*d*d));
        light+=mix(tint,vec3(1.),.33-.24*crowd)*core*1.01;
        gl_FragColor=vec4(light*(1.+pulse*.52),highlight*vStrength);
      }`
  })
  material.forceSinglePass=true
  const ribbon=new T.Mesh(new T.BufferGeometry(),material)
  ribbon.frustumCulled=false
  ribbon.renderOrder=10
  ribbon.visible=false
  tree.add(ribbon)
  let spans=[],active=null,routeCount=0

  // Dense paths can touch hundreds of scattered strips. Keep small edits
  // sparse, then combine them into one contiguous upload per byte mask.
  // Include pending writes from earlier selections in this same frame.
  function batchMasks(){
    if(mask.updateRanges.length<=32)return
    let first=mask.count,end=0
    for(const range of mask.updateRanges){
      first=Math.min(first,range.start)
      end=Math.max(end,range.start+range.count)
    }
    for(const attr of [mask,comicMask]){
      attr.clearUpdateRanges()
      attr.addUpdateRange(first,end-first)
    }
  }
  function mark(value,tint=0){
    for(const [first,sides,end] of spans){
      const count=sides*(end+1)
      mask.array.fill(value,first,first+count)
      comicMask.array.fill(tint*127,first,first+count)
      mask.addUpdateRange(first,count)
      comicMask.addUpdateRange(first,count)
    }
    comicMask.needsUpdate=true
    mask.needsUpdate=true
  }
  function select(node,connections,production=[],series=[],issue=[]){
    if(active===node&&!connections&&!production.length&&!series.length&&!issue.length)return
    active=node
    mark(0)
    // At equal brightness, the most specific relationship wins.
    const lore=0,blue=1,green=2,gold=3,selected=4
    const intensity=[.6,.6,.6,.7,1]
    const tint=[0,1,-1,0,0]
    const priorities=new Map()
    for(const [level,tips] of [[selected,[node]],[gold,production],[green,issue],[blue,series],[lore,connections||[]]]){
      for(const tip of tips)if(!priorities.has(tip))priorities.set(tip,level)
    }
    // Normalize by available screen width so narrow canopies stay legible.
    routeCount=priorities.size
    const ranges=intensity.map(()=>new Map())
    // Highest priority first, so shared wood is illuminated only once.
    const levels=new Map()
    // A lore link can share any number of limbs with another link. Collect
    // only the edges in use, with the selected child first on every limb.
    const branches=new Map()
    // Shared mask walks can stop at a fork. Always trace from the actual trunk.
    let root=node
    while(root.parent)root=root.parent
    for(const [tip,level] of priorities){
      // Merge shared prefixes before writing or uploading any bark attributes.
      let end=1
      for(let part=tip;part;part=part.parent){
        const last=Math.floor(part.count*end)
        const previous=ranges[level].get(part)
        if(previous!==undefined&&previous>=last)break
        ranges[level].set(part,last)
        if(!part.parent)break
        end=part.fork
        if(!levels.has(part))levels.set(part,level)
        const parent=part.parent
        if(!branches.has(parent))branches.set(parent,new Set())
        branches.get(parent).add(part)
      }
    }
    const all=[]
    for(const level of [lore,blue,green,gold,selected]){
      spans=Array.from(ranges[level],([part,end])=>[part.first,part.sides,end])
      mark(Math.round(255*intensity[level]),tint[level])
      all.push(...spans)
    }
    spans=all
    batchMasks()

    // Keep separate strips in one draw call. Each side branch inherits the
    // pulse phase at its exact junction, including forks between bark rings.
    const pos=[],prev=[],next=[],side=[],along=[],strength=[],comicTint=[],index=[]
    function strip(points,priority,length=0){
      points.forEach((point,i)=>{
        if(i)length+=point.distanceTo(points[i-1])
        const j=side.length
        // Each center point feeds both sides of the strip. Avoid iterating
        // Vector3 objects and allocating temporary arrays per vertex.
        const a=points[i-1]||point,b=points[i+1]||point
        pos.push(point.x,point.y,point.z,point.x,point.y,point.z)
        prev.push(a.x,a.y,a.z,a.x,a.y,a.z)
        next.push(b.x,b.y,b.z,b.x,b.y,b.z)
        side.push(-1,1)
        along.push(length,length)
        strength.push(intensity[priority],intensity[priority])
        comicTint.push(tint[priority],tint[priority])
        if(i)index.push(j-2,j-1,j,j,j-1,j+1)
      })
      return length
    }
    const read=(first,sides,i)=>new T.Vector3().fromBufferAttribute(axis,first+i*sides)
    // Follow the first route through a fork and emit every side route
    // separately, starting at the accumulated distance of its junction.
    function trace(part,line,priority,start){
      const children=branches.get(part)
      const primary=children?.values().next().value
      const forks=[]
      const extension=[]
      let current=line,ring=0
      function append(point){
        if(!current.length||!point.equals(current.at(-1)))current.push(point)
      }
      for(const child of [...(children||[])].sort((a,b)=>a.fork-b.fork)){
        while(ring<=child.fork*part.count)append(read(part.first,part.sides,ring++))
        const junction=read(child.first,child.sides,0)
        append(junction)
        forks.push({child,line:current,at:current.length-1})
        if(child===primary){
          current=extension
          current.push(junction)
        }
      }
      if(!primary){
        while(ring<=part.count)append(read(part.first,part.sides,ring++))
        return strip(line,priority,start)
      }
      const base=side.length
      const length=trace(primary,line,priority,start)
      // Carry the strongest remaining route along the parent until its fork.
      let distance=along[base+2*forks.find(f=>f.child===primary).at]
      let remaining=lore
      for(let i=forks.length-1;i>=0;i--){
        const fork=forks[i]
        remaining=Math.max(remaining,levels.get(fork.child))
        fork.level=remaining
      }
      let previous=0
      for(const fork of forks){
        if(fork.child===primary)continue
        if(fork.line===extension){
          if(fork.at>previous)distance=strip(extension.slice(previous,fork.at+1),fork.level,distance)
          previous=fork.at
        }
        const phase=fork.line===line?along[base+2*fork.at]:distance
        trace(fork.child,[],levels.get(fork.child),phase)
      }
      return length
    }
    const length=trace(root,[],selected,0)
    const geo=new T.BufferGeometry()
    for(const [key,data,size] of [['position',pos,3],['beforePoint',prev,3],['afterPoint',next,3],['side',side,1],['strength',strength,1],['comicMask',comicTint,1],['along',along.map(x=>x/length),1]]){
      geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
    }
    geo.setIndex(index)
    ribbon.geometry.dispose()
    ribbon.geometry=geo
  }
  function draw(width,height){
    ribbon.visible=highlight.value>0&&!!active
    if(!ribbon.visible)return
    material.uniforms.viewport.value.set(width,height)
    const capacity=T.MathUtils.clamp(width/1050,.45,1)
    material.uniforms.density.value=T.MathUtils.smoothstep(routeCount,8*capacity,80*capacity)
  }
  // Exercise the actual ribbon shader once, then clear both bark masks
  // before the first visible frame. No universe is selected by this pass.
  function prime(route,render,peers=[]){
    select(route,peers)
    highlight.value=1
    try{render()}finally{
      highlight.value=0
      mark(0)
      batchMasks()
      spans=[]
      active=null
      ribbon.visible=false
    }
  }
  return {select,draw,prime}
}
