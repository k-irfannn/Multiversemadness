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

  // A thin core stays legible through overlapping branches. The bark itself
  // carries the wider amber light, using the same mask at both detail levels.
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,
    blending:T.AdditiveBlending,
    uniforms:{time:clock,highlight,viewport:{value:new T.Vector2()}},
    vertexShader:currentGLSL+`
      uniform float time;
      uniform vec2 viewport;
      attribute vec3 beforePoint,afterPoint;
      attribute float side,along;
      varying float vSide,vAlong;
      vec4 projectPoint(vec3 p){
        return projectionMatrix*modelViewMatrix*vec4(p+branchOffset(p,time),1.);
      }
      void main(){
        vec4 a=projectPoint(beforePoint),b=projectPoint(afterPoint);
        vec4 center=projectPoint(position);
        vec2 tangent=(b.xy*max(a.w,.001)-a.xy*max(b.w,.001))*viewport;
        vec2 across=vec2(-tangent.y,tangent.x)/max(length(tangent),.0001);
        center.xy+=across*side*19.*center.w/viewport;
        gl_Position=center;
        vSide=side;
        vAlong=along;
      }`,
    fragmentShader:`
      uniform float time,highlight;
      varying float vSide,vAlong;
      void main(){
        float d=abs(vSide);
        float pulse=pow(.5+.5*cos(6.2831853*(vAlong-time*.32)),12.);
        float core=1.-smoothstep(.055,.21,d);
        vec3 color=vec3(1.9,1.2,.38)*core+vec3(.9,.31,.036)*exp(-5.5*d*d);
        gl_FragColor=vec4(color*(1.+pulse*.65),highlight);
      }`
  })
  material.forceSinglePass=true
  const ribbon=new T.Mesh(new T.BufferGeometry(),material)
  ribbon.frustumCulled=false
  ribbon.renderOrder=10
  ribbon.visible=false
  tree.add(ribbon)
  let spans=[],active=null

  function mark(value){
    for(const [first,sides,end] of spans){
      const count=sides*(end+1)
      mask.array.fill(value,first,first+count)
      mask.addUpdateRange(first,count)
    }
    mask.needsUpdate=true
  }
  function select(node){
    if(active===node)return
    active=node
    mark(0)
    spans=routeRings(node)
    mark(255)
    const points=[]
    for(const [first,sides,end] of spans){
      for(let i=0;i<=end;i++){
        const point=new T.Vector3().fromBufferAttribute(axis,first+i*sides)
        if(!points.length||point.distanceToSquared(points.at(-1))>1e-9)points.push(point)
      }
    }
    const pos=[],prev=[],next=[],side=[],along=[],index=[]
    let length=0
    points.forEach((point,i)=>{
      if(i)length+=point.distanceTo(points[i-1])
      for(const sign of [-1,1]){
        pos.push(...point)
        prev.push(...(points[i-1]||point))
        next.push(...(points[i+1]||point))
        side.push(sign)
        along.push(length)
      }
      const j=i*2
      if(i)index.push(j-2,j-1,j,j,j-1,j+1)
    })
    const geo=new T.BufferGeometry()
    for(const [key,data,size] of [['position',pos,3],['beforePoint',prev,3],['afterPoint',next,3],['side',side,1],['along',along.map(x=>x/length),1]]){
      geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
    }
    geo.setIndex(index)
    ribbon.geometry.dispose()
    ribbon.geometry=geo
  }
  function draw(width,height){
    ribbon.visible=highlight.value>0&&!!active
    if(ribbon.visible)material.uniforms.viewport.value.set(width,height)
  }
  return {select,draw}
}
