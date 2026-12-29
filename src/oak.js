import {createBranchPicker} from './branchPicker.js'
import {createPath} from './branchPath.js'
import {swayRate,cursorTravel,damp,wheelStep,zoomBy} from './motion.js'
import {setProfile,frameProfile} from './profile.js'
import {createAtlas} from './universes.js'
import {buildThrone} from './throne.js'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {loadSurfaces,joinRingNormals} from './materials.js'
import {citadel} from './citadel.js'
import {eveningSky,sunward} from './daylight.js'
import {landscape,finishPass} from './atmosphere.js'
import {forestTexture,foliage,bakeSky,bulbScales} from './forest.js'
import * as T from 'three'

const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:false})
const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.05,180)
renderer.shadowMap.enabled=true
renderer.shadowMap.autoUpdate=false
renderer.shadowMap.type=T.PCFSoftShadowMap
const field=forestTexture()
field.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
// Only scene textures participate. Posters and webcam models load on demand.
const textures=new T.TextureLoader(new T.LoadingManager(prepare))
const surfaces=loadSurfaces(renderer,textures)
const {bark,moss}=surfaces
const V=(...args)=>new T.Vector3(...args),up=V(0,1,0)
const {sin,cos,PI,pow,max,min}=Math, tau=PI*2
let seed=94253
const random=()=> (seed=seed*16807%2147483647)/2147483647
const noise=()=>random()-.5
const radial=(a,y=0)=>V(cos(a),y,sin(a))
const smooth=T.MathUtils.smoothstep
const highlight={value:0}
const cutaway={value:0},nearDetail={value:0}
const age={value:0},clock={value:0}
const tree=new T.Group()
scene.add(tree)
scene.fog=new T.FogExp2(0x02131d,.012)
scene.add(new T.HemisphereLight(0xb3d4ff,0x605230,.94))
const sun=new T.DirectionalLight(0xffdfae,3.14)
sun.position.copy(sunward).multiplyScalar(25)
sun.castShadow=true
const shadowSize=innerWidth<720?1024:2048
sun.shadow.mapSize.set(shadowSize,shadowSize)
Object.assign(sun.shadow.camera,{left:-14,right:14,top:16,bottom:-9,near:.1,far:58})
sun.shadow.normalBias=.014
sun.shadow.bias=-.00023
sun.shadow.camera.updateProjectionMatrix()
scene.add(sun)
const rim=new T.DirectionalLight(0xadddff,1.58)
rim.position.set(3,6,3)
scene.add(rim)

// One indexed mesh per material. Each vertex grows out of a local branch or leaf axis.
function batch(){
  const pos=[],colors=[],index=[],axes=[],dates=[]
  function vertex(p,c,axis,birth,life=0){
    pos.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b)
    if(axis){axes.push(axis.x,axis.y,axis.z);dates.push(birth,life)}
    return pos.length/3-1
  }
  function build(parent,material){
    const geo=new T.BufferGeometry()
    for(const [name,values,n] of [['position',pos,3],['color',colors,3],['axis',axes,3],['dates',dates,2]]){
      if(values.length)geo.setAttribute(name,new T.Float32BufferAttribute(values,n))
    }
    geo.setIndex(index);geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.receiveShadow=true
    if(axes.length){
      mesh.castShadow=true
      mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
      mesh.customDepthMaterial.onBeforeCompile=material.onBeforeCompile
      mesh.customDepthMaterial.customProgramCacheKey=material.customProgramCacheKey
    }
    pos.length=colors.length=index.length=axes.length=dates.length=0
    parent.add(mesh)
    return mesh
  }
  return {vertex,index,build}
}
// Keep the branch motion independent of the light pulses.
const currentGLSL=`
  vec3 branchOffset(vec3 p,float t){
    float phase=t*${swayRate};
    float lift=smoothstep(1.1,7.6,p.y);
    return lift*vec3(.104*sin(phase-.85*p.y+.71*p.z)+.036*sin(2.*phase+p.x*1.9),
                      .049*cos(phase+p.x*1.36-p.z),
                      .091*cos(phase-1.06*p.y+.53*p.x));
  }
`
function growingMaterial(){
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:1,normalMap:bark.normal})
  material.customProgramCacheKey=()=>'wood'
  material.onBeforeCompile=shader=>{
    {
      Object.assign(shader.uniforms,{
        field:{value:field},bark:{value:bark.color},barkData:{value:bark.surface},
        mossMap:{value:moss.color},mossData:{value:moss.surface},mossNormal:{value:moss.normal}
      })
      shader.fragmentShader=`
        uniform sampler2D bark,field,barkData,mossMap,mossData,mossNormal;
        uniform float age;
        varying vec2 grainUV;
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 woodColor=texture2D(bark,grainUV).rgb;
        vec3 grain=sqrt(woodColor);
        vec3 surface=texture2D(barkData,grainUV).rgb;
        vec2 slope=vec2(organic.x+.63*organic.z,organic.y-.26*organic.z);
        float moisture=texture2D(field,slope*vec2(.58,.26)).g;
        vec2 patchUV=grainUV*vec2(1.5,3.);
        vec3 turf=texture2D(mossMap,patchUV).rgb;
        vec3 mossProps=texture2D(mossData,patchUV).rgb;
        float humidity=moisture+.21*exp(-abs(organic.y)*.7)-.057*organic.x
          -.043*max(0.,organic.y-1.)+.21*(mossProps.b-.5)+.13*(.5-surface.b);
        float moss=smoothstep(.488,.659,humidity)*smoothstep(5.,11.,age)*(1.-smoothstep(2.7,4.2,organic.y));
        vec3 variation=clamp(diffuseColor.rgb*vec3(7.2,8.2,8.6),.15,1.65);
        vec3 timber=woodColor*mix(vec3(.62,.415,.29),variation,.53)*(.32+.88*surface.b);
        timber=mix(timber,turf*vec3(.32,.68,.25)*(.5+.52*mossProps.r),moss);
        diffuseColor.rgb=mix(vec3(.038,.39,.078),timber,smoothstep(2.,6.4,age));
      `).replace('#include <roughnessmap_fragment>',`
        float damp=1.-smoothstep(-.17,.075,organic.y);
        float roughnessFactor=clamp(.22+mix(surface.g,mossProps.g,moss)*.82-.19*damp,.46,.98);
        diffuseColor.rgb*=1.-.28*damp;
      `).replace('#include <normal_fragment_maps>',`
        vec3 dry=texture2D(normalMap,grainUV).xyz*2.-1.;
        vec3 wet=texture2D(mossNormal,patchUV).xyz*2.-1.;
        vec3 relief=mix(dry,wet,moss*.83);
        relief.xy*=smoothstep(1.9,6.4,age)*.87;
        normal=normalize(tbn*relief);
      `)
    }
    shader.fragmentShader='varying vec3 organic;uniform float time;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
       float h=organic.y;
       float cloud=smoothstep(2.4,5.8,h);
       float core=exp(-pow(abs(h-1.45)*1.12,2.))*exp(-dot(organic.xz,organic.xz)*.81);
       vec2 fiber=vec2(grainUV.x-.15*h+.06*sin(h*3.+organic.x*2.),grainUV.y);
       vec3 furrow=sqrt(texture2D(bark,fiber*vec2(1.12,.55)).rgb);
       float ribs=1.-smoothstep(.15,.56,furrow.r);
       ribs*=.67+.33*sin(organic.x*8.+organic.z*5.-h*4.+grain.g*3.);
       float lit=pow(ribs,2.)*pow(grain.g,1.25)*(.9+.18*sin(time*1.6-h*4.));
       totalEmissiveRadiance+=vec3(.37,1.78,.43)*core*lit*2.6*mix(1.,.095,max(nearDetail,smoothstep(.04,.45,cutaway)));
       float phase=6.2831853*time/2.6;
       float flow=length(organic-vec3(0.,1.,0.))*4.7+2.1*sin(organic.z*2.4+h)+1.28*sin(organic.x*2.9+organic.y*1.73);
       float filament=.5+.5*sin(organic.x*1.83+organic.y*2.13+organic.z*1.51);
       float tendril=exp(-abs(h-.73)*1.15)*smoothstep(.9,1.3,organic.z)*smoothstep(.39,.68,abs(organic.x));
       totalEmissiveRadiance+=vec3(.015,.62,.35)*tendril*pow(.5+.5*cos(abs(organic.x)*5.-phase+organic.z*4.),5.0)*(.15+lit);
       float thread=pow(.5+.5*sin(flow-phase+grain.r*1.4),4.);
       float pulse=pow(.5+.5*cos(flow-phase+organic.x*1.12),12.);
       float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
       totalEmissiveRadiance+=mix(vec3(.018,.76,1.34),vec3(.28,.33,1.65),.5+.5*sin(organic.x+h))*
           cloud*(.026+.43*edge)*(.28+(1.1+1.95*filament)*pulse)*(.26+grain.b);
       totalEmissiveRadiance+=vec3(.008,.37,.24)*edge*thread*(1.-cloud)*.43;
       totalEmissiveRadiance+=vec3(.004,.133,.39)*cloud*(.09+thread)*(.026+grain.r*.84);
       totalEmissiveRadiance+=vec3(.002,.38,.24)*(lit+.04*thread)*exp(-abs(h)*.53);
    `)
    shader.uniforms.highlight=highlight
    shader.fragmentShader='uniform float highlight; varying float vPath,vComic;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float pathLight=vPath*highlight;
      outgoingLight*=1.-.28*highlight;
      vec3 tint=mix(vec3(.02,.55,.68),vec3(.95,.42,.06),smoothstep(.61,.69,vPath));
      tint=mix(tint,vec3(.015,.14,1.),max(vComic,0.));
      tint=mix(tint,vec3(.035,1.,.14),max(-vComic,0.));
      outgoingLight+=tint*pathLight*(.036+.33*grain.r+.18*edge)*mix(.17,1.,smoothstep(.5,4.6,h));
      #include <opaque_fragment>
    `)
    shader.uniforms.cutaway=cutaway
    shader.uniforms.nearDetail=nearDetail
    shader.fragmentShader='varying float sprouted; uniform float nearDetail,cutaway;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(sprouted<.025 || (cutaway>0. && gl_FragCoord.w>1./cutaway)) discard;
    `)
    shader.uniforms.age=age;shader.uniforms.time=clock
    shader.vertexShader=currentGLSL+`uniform sampler2D barkData; varying float sprouted; attribute float pathMask,comicMask; varying float vPath,vComic; varying vec3 organic; varying vec2 grainUV; uniform float age,time; attribute vec3 axis; attribute vec2 dates;\n`+shader.vertexShader.replace('#include <begin_vertex>',`
      float maturity=smoothstep(0.,1.,(age-dates.x)/1.35);
      if(dates.y>0.) maturity*=1.-smoothstep(dates.y,dates.y+1.5,age);
      sprouted=maturity;vPath=pathMask;vComic=comicMask;grainUV=uv;organic=position;
      maturity*=.105+.895*smoothstep(3.7,11.,age);
      vec3 radial=position-axis;
      float radius=length(radial);
      float relief=0.;
      if(radius>.038){
        float height=textureLod(barkData,uv,2.).b;
        relief=(height-.73)*min(.041,radius*.21)*smoothstep(.038,.11,radius);
      }
      vec3 transformed=axis+radial*maturity*(1.+relief/max(.001,radius));
      transformed.y-=.16*(1.-smoothstep(1.6,4.,age))*exp(-max(0.,axis.y)*3.);
      transformed+=branchOffset(axis,time);
    `)
  }
  return material
}
const uvs=[],seams=[],clusters=new Map()
const wood=batch()
const brown=new T.Color(0x49342c),lightBark=new T.Color(0xa48762)
const dark=new T.Color(0x061934),lime=new T.Color(0x0958bf)
// Parallel-transported cross sections keep the bark ridges continuous around bends.
function limb(points,r0,r1,start,end,root=false){
  const curve=new T.CatmullRomCurve3(points)
  // A branch belongs to one spatial cell at both detail levels. Keep its
  // entire length together, including tips that extend outside the cell.
  const mid=points[points.length>>1]
  const key=[mid.x,mid.y,mid.z].map(v=>Math.floor(v/3.5)).join(',')
  if(!clusters.has(key))clusters.set(key,{fine:[],coarse:[],limbs:[],bounds:new T.Box3()})
  const cell=clusters.get(key)
  cell.birth=min(cell.birth??Infinity,start,end)
  const {fine,coarse}=cell
  const bounds=new T.Box3(),fineStart=fine.length,coarseStart=coarse.length
  const count=r0>.35?48:r0>.1?22:r0<.025?5:9
  const sides=r0>.35?72:r0>.11?24:r0>.05?10:r0<.025?4:5
  const frame=curve.computeFrenetFrames(count,false)
  const first=uvs.length/2
  const length=curve.getLength()
  // Share vertex buffers between views. Keep every tip, sampling fewer rings
  // and fewer points per ring when their projected size is small.
  const levels=r0>.1?count:r0<.025?2:4
  const around=r0>.1?sides:r0<.05?3:6
  // Split the cylinder at one meridian so interpolation never wraps
  // back across a whole texture on the final face of each ring.
  const stride=sides+1
  const repeats=Math.max(1,Math.round(r0*9))
  const vertexAt=(j,k)=>first+Math.round(count*j/levels)*stride+Math.floor(sides*k/around)
  for(let j=0;j<levels;j++)for(let k=0;k<around;k++){
    const a=vertexAt(j,k),b=vertexAt(j,k+1),c=vertexAt(j+1,k),d=vertexAt(j+1,k+1)
    coarse.push(a,b,c,b,d,c)
  }
  const ridges=Array.from({length:sides},()=>noise())
  let prev
  for(let j=0;j<=count;j++){
    const t=j/count,c=curve.getPointAt(t)
    const radius=r1+(r0-r1)*pow(1-t,1.15)
    const flare=root?1:1+.51*Math.exp(-t*13)
    let seamPoint,seamColor
    for(let k=0;k<sides;k++){
      const a=tau*k/sides
      const groove=ridges[k]+sin(9*a+t*4)*.39+sin(5*a-t*3)*.31
      const channel=r0>.35 ? .5+.5*cos(14*a+1.8*sin(t*9+3*a)+t*7):0
      const flute=r0>.35?(.14*sin(6*a+t*5)*Math.exp(-t*5)-.089*channel**6):0
      const R=radius*flare*(1+.13*groove+flute+.04*noise())
      const p=c.clone().addScaledVector(frame.normals[j],R*cos(a)).addScaledVector(frame.binormals[j],R*sin(a))
      const color=brown.clone().lerp(lightBark,random()*.46).multiplyScalar(max(.16,.8+groove*.52+noise()*.26))
      if(c.y>3.1)color.lerp(new T.Color(0x063954),.46)
      if(c.y<.53&&random()>.4)color.lerp(dark,.36)
      if(!k){seamPoint=p;seamColor=color}
      uvs.push(k/sides*repeats,t*length*.84)
      bounds.expandByPoint(p)
      const i=wood.vertex(p,color,c,start+t*(end-start))
      if(j){
        const n=k+1
        fine.push(prev+k,prev+n,i,prev+n,i-k+n,i)
        wood.index.push(prev+k,prev+n,i,prev+n,i-k+n,i)
      }
    }
    uvs.push(repeats,t*length*.84)
    const last=wood.vertex(seamPoint,seamColor,c,start+t*(end-start))
    prev=last-sides
    seams.push(prev,last)
  }
  cell.bounds.union(bounds)
  // Include rounding when positions are uploaded as Float32.
  cell.limbs.push({bounds:bounds.expandByScalar(1e-5),fineStart,coarseStart,
    fineEnd:fine.length,coarseEnd:coarse.length})
  curve.route={first,sides:stride,count}
  return curve
}
const trunk=limb([V(0,-.16,0),V(.06,.55,.1),V(.26,1.32,.05),V(.12,2.05,-.15),
  V(-.15,2.75,-.2),V(-.17,3.49,-.51),V(.12,4.35,-.7),V(.02,5.3,-.53),V(.28,6.16,0)],.64,.036,.35,6.2)
for(let i=0;i<14;i++){
  const d=radial(i*2.4),s=radial(i*2.4+PI/2),len=1.4+random()*1.7
  const points=[V(.06,.63,.04)]
  for(let j=1;j<=6;j++){
    const t=j/6
    points.push(d.clone().multiplyScalar(t*len).addScaledVector(s,noise()*.44).setY(.55*Math.exp(-t*7)-t*.12+noise()*.1))
  }
  limb(points,.24+random()*.15,.008,3.6+random(),9,true)
}
const buds=[]
function branch(base,dir,len,width,depth,birth,parent,fork){
  const points=[base],duration=[.78,.98,1.42,2.13][depth]
  // Primary limbs sweep outward under load. Young shoots turn upward into
  // the light and follow uneven clusters of open space around the crown.
  const azimuth=Math.atan2(dir.z,dir.x)
  const lobe=.62*sin(azimuth*5+base.y*.9)+.29*cos(azimuth*9-base.y)
  const reach=len*(1+.23*lobe)
  const goal=base.clone().addScaledVector(dir,reach)
  goal.y+=reach*(.21+.21*lobe)
  let heading=dir.clone()
  for(let j=1;j<=6;j++){
    const t=j/6
    const aim=goal.clone().sub(points[j-1]).normalize()
    heading.lerp(aim,.16)
    heading.y+=depth===3 ? .18*cos(t*tau)+.26*t*t:.13*t-.103
    heading.add(V(noise()*.55,.022+noise()*.45,noise()*.55)).normalize()
    const p=points[j-1].clone().addScaledVector(heading,reach/6)
    p.y=max(p.y,1.42+.13*max(0,p.z)+.38*sin(p.x*1.25+p.z*.7)+.27*cos(p.z*1.4))
    const roof=8.16-.077*(p.x*p.x+p.z*p.z)+.62*sin(p.x*1.4+p.z*.8)+.18*cos(p.z*2.3)
    if(p.y>roof)p.y=roof+.65*Math.tanh((p.y-roof)*1.5)
    // Turn the longest tips upward at the edge of the crown.
    const radius=Math.hypot(p.x,p.z)
    if(radius>5.85+.34*lobe){
      const rim=5.85+.34*lobe
      const edge=rim+.58*Math.tanh((radius-rim)/.58)
      p.x*=edge/radius;p.z*=edge/radius;p.y+=(radius-edge)*.8
    }
    points.push(p)
  }
  const curve=limb(points,width,width*.135,birth,birth+duration)
  curve.route.parent=parent
  curve.route.fork=fork
  if(depth>0){
    const n=depth===3?7:depth===2?6:4
    for(let j=0;j<n;j++){
      const t=.31+.69*(j+random()*.6)/(n-.4)
      const a=2.4*j+base.y*8+noise()
      const next=curve.getTangentAt(t).multiplyScalar(.7).add(radial(a,noise()*.93+.18).multiplyScalar(.86)).normalize()
      next.y=max(-.42,next.y)
      branch(curve.getPointAt(t),next.normalize(),len*(.44+random()*.25),width*(.4+.23*random()),depth-1,birth+t*duration+.21,curve.route,t)
    }
  }else{
    buds.push({p:curve.getPointAt(1),route:curve.route,birth:min(15.3,birth+duration+1.08)})
  }
}
// Mature scaffolds carry groups of laterals. Keep the space between
// scaffolds open so each cluster has room to reach a different skylight.
for(let i=0;i<14;i++){
  const t=.321+.61*(i/13)**.92
  const origin=trunk.getPointAt(t),a=i*2.399+.23*sin(i*5)
  const outward=radial(a),across=radial(a+PI/2)
  const spread=(3.63-2.28*t)*(1+.21*sin(i*4.7))
  const rise=.91+.77*t+.45*cos(11*i)
  const points=[origin]
  for(let j=1;j<=8;j++){
    const v=j/8
    const p=origin.clone().addScaledVector(outward,v*spread)
    p.addScaledVector(across,.22*sin(5*v+i)*v+.13*noise())
    p.y+=rise*(.64*v+.36*v*v)+.26*sin(v*tau)+.11*noise()
    points.push(p)
  }
  const start=1.44+t*5.84
  const w=.324*(1.31-t)
  const scaffold=limb(points,w,.28*w,start,start+1.94)
  scaffold.route.parent=trunk.route
  scaffold.route.fork=t
  for(let j=0;j<4;j++){
    const fork=.39+.201*j
    const angle=a+[1.17,-.98,.54,-.23][j]+.28*noise()
    const dir=radial(angle,.12+random()*.68+.24*t).normalize()
    const len=(2.9-1.12*t)*(.76+.41*random())*(j===3?1.12:.94)
    branch(scaffold.getPointAt(fork),dir,len,w*(.58-.09*j),3,start+fork*1.94+.1,scaffold.route,fork)
  }
}
// The throne and strands share a local frame at the root flare.
const seatY=.065,seatZ=1.05,fullWidth=1.96,fullHeight=1.74
for(const s of [-1,1]){
  for(let i=0;i<28;i++){
    const a=i*2.4,r=.14+random()*.94,pts=[]
    for(let j=0;j<=9;j++){
      const t=j/9
      pts.push(V(s*(.609/fullWidth+t*(1.25+r*1.26)+.24*sin(t*6+a)*t),
        seatY+.79/fullHeight+t*(.44+.55*sin(a)*r)+t*t*(1.84+.8*r)+.26*t*sin(t*7+a),
        seatZ+.126/fullWidth+t*(cos(a)*r-1.02)+.21*t*sin(t*9+a)+.06*t*sin(a+t*10)))
    }
    limb(pts,.005+random()*.013,.003,7.4+random(),10.8)
  }
  // Buttress roots cradle the dais and branch into the soil.
  for(let i=0;i<20;i++){
    const w=.48+random()*.43,z=.72+random()*.85
    limb([V(.1,1.83,-.08),V(s*w*.54,1.02,.28),V(s*w,.34,z*.63),
      V(s*w*1.49,.105,z),V(s*(w*2+random()),-.11,z+.82*random())],
      .09+random()*.093,.005,3.1+random()*.6,5.9,true)
  }
  for(let i=0;i<24;i++){
    const x=s*(.23+random()*.21),z=.52+random()*.27
    limb([V(x,.15,z),V(x*.68,.82,z),V(x*1.35,1.72,z-.25),
      V(x*2.8,2.65,z-.35),V(x*5,4.2+noise(),z+noise())],.037,.003,4+random(),7.5)
  }
}
const branches=wood.build(tree,growingMaterial())
// All cells share vertex buffers. Only nearby portions of the crown need
// every bark ring. A margin covers the displacement in branchOffset().
const shared=branches.geometry
joinRingNormals(shared.attributes.normal,seams)
seams.length=0
const skyVisibility=bakeSky(buds)
const growLeaves=foliage(tree,buds,shared,trunk.route,skyVisibility,{age,time:clock,highlight,cutaway},currentGLSL,surfaces.leaf)
const path=createPath(tree,shared,clock,currentGLSL,highlight)
shared.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
// One draw for the overview, independently culled cells for close-ups.
shared.setIndex(Array.from(clusters.values()).flatMap(cell=>cell.coarse))
const cells=[]
for(const {fine,coarse,bounds,birth,limbs} of clusters.values()){
  bounds.expandByScalar(.23)
  function geometry(indices){
    const g=new T.BufferGeometry()
    for(const [key,attr] of Object.entries(shared.attributes))g.setAttribute(key,attr)
    g.setIndex(indices)
    g.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
    return g
  }
  const low=geometry(coarse),high=geometry(fine)
  const mesh=new T.Mesh(low,branches.material)
  mesh.customDepthMaterial=branches.customDepthMaterial
  mesh.castShadow=mesh.receiveShadow=true
  tree.add(mesh)
  cells.push({mesh,low,high,bounds,birth,limbs})
}
clusters.clear()
uvs.length=0
const eye=V(),offset=V(),lookPoint=V()
const loki=buildThrone(textures,surfaces.rock)
tree.add(loki)
loki.position.set(0,seatY,seatZ)
const keyLight=new T.PointLight(0xffe1b3,0,2.15)
scene.add(keyLight)


const panorama=textures.load(new URL('./nebula.png',import.meta.url).href,()=>{
  // Convolve the same sky seen above the lake once, for glossy surfaces
  // and diffuse fill in the sheltered parts of the tree.
  const probe=new T.Scene()
  const dome=eveningSky(panorama)
  probe.add(dome)
  const generator=new T.PMREMGenerator(renderer)
  scene.environment=generator.fromScene(probe,.037,.1,220).texture
  scene.environmentIntensity=.48
  generator.dispose()
  dome.material.dispose();dome.geometry.dispose()
  invalidate()
})
panorama.colorSpace=T.SRGBColorSpace
panorama.wrapS=T.MirroredRepeatWrapping
const sky=eveningSky(panorama)
scene.add(sky)

// Small spiral star fields live in the crowns of individual branches.
const positions=[],photons=[],spec=[]
function particle(p,col,when,size,drift){
  positions.push(...p.toArray());photons.push(...col)
  spec.push(when,size,drift,random()*tau)
}
// Small lights between the roots illuminate the moss as the tree takes hold.
const centers=[]
for(const {p,birth} of buds.filter((_,i)=>i%7===0)){
  if(p.y<3.1||p.length()<4.2||centers.some(q=>p.distanceToSquared(q)<1.22))continue
  centers.push(p)
  const power=.52+random()*.6
  const a=tau*random(),right=radial(a),across=radial(a+PI/2,.6+random()).normalize()
  for(let j=0;j<132;j++){
    const r=pow(random(),1.45),theta=r*6+(j%2)*PI+noise()*.95
    const q=p.clone().addScaledVector(right,.5*r*cos(theta)).addScaledVector(across,.38*r*sin(theta))
    q.y+=noise()*.13
    particle(q,r<.14?[2,.5,1.5]:[2.25,.09,1.43],birth+.35+r*.6,(.015+random()*.043)*power,.018)
  }
  particle(p,[3,.7,2.1],birth+.2,.141*power,.01)
  if(centers.length>=76)break
}
for(const {p,birth} of buds){
  for(let j=0;j<3;j++)particle(p.clone().add(V(noise()*.56,noise()*.54,noise()*.56)),[.048,.27,.72],birth+.24,.009+.027*random(),.066)
}
for(let i=0;i<640;i++){
  const p=radial(random()*tau).multiplyScalar(1+random()*17)
  p.y=.15+pow(random(),2)*11
  particle(p,random()<.5?[.03,.74,.55]:[.23,.48,.98],-2,.008+.022*random(),.13)
}
const dust=new T.BufferGeometry()
for(const [name,v,n] of [['position',positions,3],['photon',photons,3],['spec',spec,4]])
  dust.setAttribute(name,new T.Float32BufferAttribute(v,n))
const sparks=new T.Points(dust,new T.ShaderMaterial({
  uniforms:{age,time:clock,cutaway,highlight,pixels:{value:1}},
  blending:T.AdditiveBlending,transparent:true,depthWrite:false,
  vertexShader:currentGLSL+`attribute vec4 spec;attribute vec3 photon;uniform float age,time,pixels,cutaway,highlight;varying vec3 flux;
    void main(){
      float phase=time*(spec.x<0.?.52:2.41661)+spec.w;
      vec3 pos=position+spec.z*vec3(sin(phase),cos(phase*.69),sin(phase*.48));
      if(spec.x>0.) pos+=branchOffset(position,time);
      else{
        pos.xz+=vec2(.39*sin(phase*.41+position.z),.28*cos(phase*.71+position.x));
        pos.y+=.32*(1.+sin(phase*.62));
      }
      vec4 view=modelViewMatrix*vec4(pos,1.);
      gl_Position=projectionMatrix*view;
      gl_PointSize=clamp(spec.y*pixels/max(1.,-view.z)*mix(.18,1.,smoothstep(1.,13.,age)),1.,32.);
      flux=(1.-.5*highlight)*smoothstep(cutaway,cutaway+.85,-view.z)*photon*smoothstep(0.,1.,age-spec.x)*(.69+.31*sin(phase*1.4));
    }`,
  fragmentShader:`varying vec3 flux;
    void main(){float d=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(flux,exp(-d*d*4.8));}`
}))
tree.add(sparks)
const heart=new T.PointLight(0x78ffe5,18,5)
const echoLight=new T.PointLight(0x13bf74,1,4)
scene.add(echoLight)
const seedLight=new T.PointLight(0x73ff9c,1.4,4)
scene.add(heart,seedLight)
const composer=new EffectComposer(renderer)
composer.addPass(new RenderPass(scene,camera))
// Keep the scene sharp while rendering diffuse light at a lower resolution.
class TreeBloom extends UnrealBloomPass{
  setSize(w,h){super.setSize(Math.max(64,Math.round(w*.68)),Math.max(64,Math.round(h*.68)))}
}
const bloom=new TreeBloom(new T.Vector2(innerWidth,innerHeight),.99,.46,.37)
composer.addPass(bloom)
const grade=finishPass(composer,camera,field,clock)
const water=landscape(scene,field,clock)

citadel(scene,field,surfaces.rock)
const scales=bulbScales(scene,field)
const seedHull=new T.SphereGeometry(1,40,32)
for(let i=0;i<seedHull.attributes.position.count;i++){
  const v=V().fromBufferAttribute(seedHull.attributes.position,i)
  const ribs=(1-.43*v.y)*(.945+.055*cos(9*Math.atan2(v.x,v.z)+v.y))
  seedHull.attributes.position.setXYZ(i,v.x*ribs,v.y,v.z*ribs)
}
seedHull.computeVertexNormals()
const seedMesh=new T.Mesh(seedHull,new T.MeshStandardMaterial({color:0x8b5826,emissive:0x130903,roughness:.56,bumpMap:field,bumpScale:.0015}))
seedMesh.castShadow=true
scene.add(seedMesh)
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
let paused=reduced,direction=1,angle=.13,elevation=.12,zoom=1,zoomTarget=1,pan=0,tilt=0,depth=0
age.value=reduced?16:0
let dirty=true,shadowAge=-1
function invalidate(){dirty=true}
function pixelRatio(){
  return Math.min(devicePixelRatio,1.5,Math.sqrt(2350000/(innerWidth*innerHeight)))
}
let bufferWidth=0,bufferHeight=0
function resize(){
  const ratio=pixelRatio()
  const changed=renderer.getPixelRatio()!==ratio
  if(!changed&&bufferWidth===innerWidth&&bufferHeight===innerHeight)return
  bufferWidth=innerWidth
  bufferHeight=innerHeight
  renderer.setDrawingBufferSize(innerWidth,innerHeight,ratio)
  if(changed)composer.setPixelRatio(ratio)
  composer.setSize(innerWidth,innerHeight)
  sparks.material.uniforms.pixels.value=innerHeight*ratio*1.65
  invalidate()
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
addEventListener('resize',()=>{
  resize()
  if(bookmark&&!manual&&!destination){
    zoomTarget=networkRadius()/viewDistance(16)
    if(reduced)zoom=zoomTarget
  }
})
resize()
const targetOffset=V(0,0,0)
let destination=null
let manual=false,lastRadius=0,anchorX=Infinity,anchorY=Infinity
const cursor=new T.Vector2(),cursorAim=V(),sideways=V()
const centerHeight=t=>.33+6.93*smooth(t,2.02,12.4)
const aim=V(),fromAim=V()
let flight=1,fromClip=0
function fly(){
  fromAim.copy(lookPoint)
  fromClip=cutaway.value
  flight=reduced?1:0
}
let orbit=angle,pitch=elevation
function setView(a,e,z){
  orbit=angle+Math.atan2(sin(a-angle),cos(a-angle))
  pitch=e
  zoomTarget=z
  targetOffset.set(0,0,0)
  manual=false
  anchorX=Infinity
  if(reduced){angle=orbit;elevation=pitch;zoom=z;offset.copy(targetOffset)}
}
// One bookmark per open card session, even when following related worlds.
// Capture the displayed pose, not a pending wheel or drag target.
let bookmark=null,trip=null,framing=0,manualClip=0
function startTrip(){
  fly()
  trip=reduced?null:{angle,elevation,zoom,offset:offset.clone(),framing}
  invalidate()
}
function visit(tip,direct,connections){
  const {p,route}=tip
  path.select(route,connections?.lore,connections?.production,connections?.series,connections?.issue)
  if(!bookmark){
    bookmark={angle,elevation,zoom,offset:offset.clone(),manual,
      aim:cursorAim.clone(),manualStartRadius,manualClip}
    // A selection during initial growth reveals the mature tree. Retain the
    // actual view distance and center from before that scale change.
    if(age.value<12.5&&lastRadius){
      bookmark.manual=true
      bookmark.zoom=lastRadius/(viewDistance(16)*Math.exp(depth))
      bookmark.aim.copy(lookPoint)
      bookmark.aim.y-=centerHeight(16)
      bookmark.manualStartRadius=lastRadius
      bookmark.manualClip=cutaway.value
    }
  }
  startTrip()
  if(connections){
    destination=null
    age.value=16;direction=1
    frameNetwork()
    return
  }
  destination=p.clone().multiply(V(fullWidth,fullHeight,fullWidth))
  const distance=clamp(camera.position.distanceTo(destination)*.55,.85,5)
  // A visible star already has a good viewing direction. Keep it instead
  // of orbiting to the other side of the tree for a far-side tip.
  const heading=direct?angle:Math.atan2(destination.x,destination.z)
  setView(heading,direct?elevation:.13,distance/viewDistance(16))
  age.value=16;direction=1
}
function restore(){
  if(!bookmark)return
  const saved=bookmark
  bookmark=null
  startTrip()
  destination=null
  setView(saved.angle,saved.elevation,saved.zoom)
  targetOffset.copy(saved.offset)
  if(reduced)offset.copy(targetOffset)
  manual=saved.manual
  cursorAim.copy(saved.aim)
  manualStartRadius=saved.manualStartRadius
  manualClip=saved.manualClip
}
function networkRadius(){
  // Use dimensions from resize throughout the flight. Reading innerWidth
  // just after populating a large card forces synchronous layout on mobile.
  const available=bufferWidth>910?bufferWidth-400:bufferWidth
  const halfAngle=Math.atan(Math.tan(camera.fov*Math.PI/360)*available/bufferHeight)
  return Math.max(bufferWidth>910?34:56,14.2/Math.sin(halfAngle))
}
function frameNetwork(){
  const radius=networkRadius()
  setView(angle,.12,radius/viewDistance(16,bufferWidth/bufferHeight))
}
function overviewPath(){
  startTrip()
  destination=null
  frameNetwork()
}
const atlas=createAtlas({buds,canvas,tree,camera,age,clock,renderer,currentGLSL,visit,restore,overviewPath,openProfileAt,highlight})
function leaveBranch(){
  if(destination||manual||trip)fly()
  trip=bookmark=null
  manual=false;setProfile(false);destination=null;atlas.clear()
}
const clamp=T.MathUtils.clamp
function viewDistance(t,aspect=camera.aspect){return (2.55+30.35*smooth(t,2.22,12.5))*max(1,1.17/aspect)}
function paint(){
  const t=age.value
  const height=.22+(fullHeight-.22)*smooth(t,.8,12)
  const width=.17+(fullWidth-.17)*smooth(t,2.7,13)
  tree.scale.set(width,height,width)
  const seedSize=1-smooth(t,1.28,2.45)
  seedMesh.visible=seedSize>0
  seedMesh.scale.set(.087*seedSize,.138*seedSize,.082*seedSize)
  seedMesh.position.y=.009*seedSize-.014
  const appear=smooth(t,6.2,8.25)
  loki.visible=appear>0
  loki.scale.set(appear/fullWidth,appear/fullHeight,appear/fullWidth)
  const close=destination||manual?0:1-smooth(zoom,.195,.6)
  const center=close*appear
  const portrait=1-smooth(zoom,.049,.109)
  const focus=T.MathUtils.lerp(centerHeight(t),height*(seatY+(.76+.256*portrait)/fullHeight),center)
  const targetZ=center*(seatZ*width+.038*portrait)
  keyLight.position.set(.59,1.67,seatZ*width+1.22)
  keyLight.intensity=appear*4.5
  const radius=viewDistance(t)*zoom*Math.exp(depth)*T.MathUtils.lerp(1,max(camera.aspect,1.04)/max(camera.aspect,1.17),center)
  // Branch and overview share a single dolly. Ease the focal point back
  // toward the trunk as the branch recedes, without dropping the selection.
  nearDetail.value=manual?1-smooth(radius,2,12):close
  lastRadius=radius
  const weight=destination&&!manual?(trip?1:1-smooth(zoom,5/viewDistance(16),.96)):0
  aim.set(0,focus,targetZ)
  if(manual)aim.add(cursorAim)
  else if(destination)aim.lerp(destination,weight)
  const look=lookPoint.lerpVectors(fromAim,aim,smooth(flight,0,1))
  const a=angle-pan*.016,e=clamp(elevation+tilt*.008,-.03,1.43)
  camera.position.set(look.x+radius*sin(a)*cos(e),manual?look.y+radius*sin(e):max(.24,look.y+radius*sin(e)),look.z+radius*cos(a)*cos(e))
  camera.position.add(offset)
  const targetFraming=bookmark?1:0
  framing=trip?T.MathUtils.lerp(trip.framing,targetFraming,smooth(flight,0,1)):targetFraming
  frameProfile(camera,framing,bufferWidth,bufferHeight)
  camera.lookAt(offset.x+look.x,look.y+offset.y,look.z+offset.z)
  // Leave the near roots intact from the open side of the throne.
  // Only cut into the trunk when orbiting behind it or visiting a tip.
  const cover=1-smooth(cos(a),.36,.71)
  const clip=manual?manualClip*min(1,radius/manualStartRadius)*(1-smooth(radius,5,13)):destination?max(0,radius-.85)*(1-smooth(radius,5,13)):cover*close*max(0,radius-.34)*(1-smooth(offset.length(),.35,1.5))
  cutaway.value=T.MathUtils.lerp(fromClip,clip,smooth(flight,0,1))
  eye.copy(camera.position).divide(tree.scale)
  loki.updateDetail(eye.distanceTo(loki.position)*min(width,height))
  const overview=t>=14&&eye.lengthSq()>14*14
  branches.visible=overview
  for(const {mesh,bounds,high,low,birth} of cells){
    mesh.visible=!overview&&t>=birth
    if(!mesh.visible)continue
    const threshold=mesh.geometry===high?5:4.2
    mesh.geometry=t>5&&bounds.distanceToPoint(eye)<threshold?high:low
  }
  scales(t)
  if(Math.abs(t-shadowAge)>.2||(t===16||t===0)&&t!==shadowAge){
    renderer.shadowMap.needsUpdate=true
    shadowAge=t
  }
  sky.position.copy(camera.position)
  heart.position.set(-.15,4.75*height,-.85)
  const dim=max(close,nearDetail.value)
  heart.intensity=(5.4-5.1*dim)*smooth(t,8.6,14)*pow(width,2.)*(1+.09*sin(clock.value))
  seedLight.position.set(.26,.15+1.42*height, 1.55)
  seedLight.intensity=.018+1.24*smooth(t,7,12)*(1-dim)
  echoLight.position.set(-.65,.8*height,-1.38)
  echoLight.intensity=seedLight.intensity*.9
  scene.fog.density=.016*min(1,34/radius)
  growLeaves(t,!overview)
  water.visible=camera.position.y>.02
  grade(a,e,radius,reduced||!!window.treeInput?.gaze.enabled)
  bloom.strength=max(.19,.24+.59*smooth(t,3.,10.)-.42*max(weight,nearDetail.value,.85*highlight.value))
  path.draw(bufferWidth,bufferHeight)
  composer.render()
  atlas.draw(manual||!!destination||zoom>.216,weight>.5||manual&&radius<8)
}
// Keep the full pixel budget during gestures. Resizing the drawing buffer
// mid-flight would reallocate every post-processing target and blur the view.
const still=[0,0,0]
let last=performance.now()
document.addEventListener('visibilitychange',()=>{
  last=performance.now();invalidate()
})
function frame(now){
  if(document.hidden){requestAnimationFrame(frame);return}
  const dt=clamp((now-last)/1000,0,.15);last=now
  const input=window.treeInput
  const gazeMode=!!input?.gaze.enabled
  // Freeze the shared CPU/GPU clock even during calibration or tracking loss.
  // Finish growth first so every universe is available on a fresh load.
  if(gazeMode){
    if(age.value!==16||pan||tilt||depth){
      age.value=16;direction=1;pan=tilt=depth=0
      invalidate()
    }
  }
  const animate=!paused&&!gazeMode
  if(input?.gesture.current){
    if(bookmark||destination||manual){leaveBranch();setView(angle,elevation,1)}
    const next=input.gesture.current==='bud'?-1:1
    input.gesture.current=null
    if(direction!==next||paused){direction=next;paused=false}
  }
  const intensity=bookmark?1:0
  if(intensity!==highlight.value){
    highlight.value=reduced?intensity:T.MathUtils.clamp(highlight.value+(bookmark?6:-3.2)*dt,0,1)
    invalidate()
  }
  const [x,y,z]=input?.motion.current??still
  if(flight<1){
    flight=min(1,flight+max(0,min(.05,dt))/(trip?.86:.46))
    invalidate()
  }
  if(trip){
    const k=smooth(flight,0,1)
    angle=T.MathUtils.lerp(trip.angle,orbit,k)
    elevation=T.MathUtils.lerp(trip.elevation,pitch,k)
    offset.lerpVectors(trip.offset,targetOffset,k)
    zoom=flight===1?zoomTarget:trip.zoom*Math.pow(zoomTarget/trip.zoom,k)
    if(flight===1)trip=null
  }else if(zoom!==zoomTarget||angle!==orbit||elevation!==pitch||!offset.equals(targetOffset)){
    // Limit the first step after a busy frame. Zoom in log space to keep
    // apparent speed consistent from the full tree down to the portrait.
    const step=Math.max(0,min(dt,.05))
    const oldZoom=zoom
    const dz=Math.log(zoomTarget/zoom)
    const follow=flight<1?10:26
    zoom=reduced||Math.abs(dz)<.0001?zoomTarget:
      zoom*Math.exp(dz*-Math.expm1(-step*(pointers.size===2?26:flight<1?10:15)))
    if(manual&&zoom!==oldZoom){
      const travel=(oldZoom-zoom)*viewDistance(age.value)*Math.exp(depth)
      cursorAim.add(cursorTravel(sideways,camera,cursor,travel))
    }
    angle=reduced?orbit:damp(angle,orbit,step,follow)
    elevation=reduced?pitch:damp(elevation,pitch,step,follow)
    if(reduced||offset.distanceToSquared(targetOffset)<1e-9)offset.copy(targetOffset)
    else offset.lerp(targetOffset,-Math.expm1(-step*26))
    invalidate()
  }
  const moving=Math.abs(x-pan)+Math.abs(y-tilt)+100*Math.abs(z-depth)>.05
  if(moving||animate){
    const k=1-Math.exp(-dt*8)
    pan+=(x-pan)*k;tilt+=(y-tilt)*k;depth+=(z-depth)*k
    if(animate){
      clock.value+=dt
      age.value=clamp(age.value+dt*(direction<0?-4:1),0,16)
    }
    invalidate()
  }
  if(dirty){dirty=false;paint()}
  atlas.updateGaze(input?.gaze,now,!!trip||flight<1)
  requestAnimationFrame(frame)
}
const profilePanel=document.getElementById('profile')
function closeProfile(){
  setProfile(false)
  document.getElementById('throne').focus({preventScroll:true})
  invalidate()
}
document.getElementById('closeProfile').onclick=closeProfile
addEventListener('keydown',e=>{if(e.key==='Escape'&&!profilePanel.hidden)closeProfile()})
const ray=new T.Raycaster()
function openProfileAt(e){
  if(!loki.visible||!profilePanel.hidden)return false
  const rect=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera)
  if(!ray.intersectObject(loki,true).length)return false
  document.getElementById('throne').click()
  return true
}
const pointers=new Map()
const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
const dragAxis=V()
let manualStartRadius=1
const zoomRay=new T.Raycaster(),forward=V(),localRay=new T.Ray(),inverseTree=new T.Matrix4()
const pickBranch=createBranchPicker(),profileHits=[]
function pickDepth(x,y){
  if(age.value<12)return lastRadius
  const star=atlas.depthAt(x,y)
  if(star)return star
  // Only probe geometry when acquiring a new anchor, never per animation frame.
  zoomRay.setFromCamera(cursor,camera)
  const cosine=zoomRay.ray.direction.dot(forward)
  zoomRay.near=max(.06,cutaway.value)/cosine
  zoomRay.far=camera.far
  localRay.copy(zoomRay.ray).applyMatrix4(inverseTree.copy(tree.matrixWorld).invert())
  let distance=pickBranch(cells,localRay,zoomRay.ray,tree.matrixWorld,zoomRay.near,zoomRay.far)
  if(loki.visible){
    profileHits.length=0
    zoomRay.far=Math.min(zoomRay.far,distance)
    zoomRay.intersectObject(loki,true,profileHits)
    if(profileHits.length)distance=profileHits[0].distance
  }
  return Number.isFinite(distance)?distance*cosine:lastRadius
}
function dolly(step,x,y){
  if(!step||!lastRadius)return
  atlas.hideHover()
  const rect=canvas.getBoundingClientRect()
  cursor.set((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height)
  if(!manual||trip||Math.hypot(x-anchorX,y-anchorY)>40){
    if(trip){
      trip=null
      orbit=angle;pitch=elevation;zoomTarget=zoom
      targetOffset.copy(offset)
    }
    camera.getWorldDirection(forward)
    const length=viewDistance(age.value)*Math.exp(depth)
    const radius=clamp(pickDepth(x,y),.11,2*length)
    // Rebase the orbit pivot on the visible surface without moving the eye.
    cursorAim.copy(camera.position).addScaledVector(forward,radius).sub(offset)
    cursorAim.y-=centerHeight(age.value)
    const pending=manual?zoomTarget/zoom:1
    zoom=radius/length
    zoomTarget=zoom*pending
    lastRadius=manualStartRadius=radius
    manualClip=cutaway.value
    flight=1
    manual=true
    anchorX=x;anchorY=y
  }
  zoomTarget=zoomBy(zoomTarget,step,.11/viewDistance(age.value))
  invalidate()
}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
canvas.onpointermove=e=>{
  const old=pointers.get(e.pointerId)
  if(!old)return
  const dist=pointers.size===2?gap():0
  pointers.set(e.pointerId,e)
  if(dist){
    const [a,b]=pointers.values()
    dolly(Math.log(dist/max(1,gap())),(a.x+b.x)/2,(a.y+b.y)/2)
  }
  else if(pointers.size>1)return
  else if(e.shiftKey||e.buttons===2){
    anchorX=Infinity
    const speed=viewDistance(age.value)*zoom*Math.exp(depth)*.71/innerHeight
    targetOffset.addScaledVector(dragAxis.set(1,0,0).applyQuaternion(camera.quaternion),(old.x-e.x)*speed)
    targetOffset.addScaledVector(dragAxis.set(0,1,0).applyQuaternion(camera.quaternion),(e.y-old.y)*speed)
    targetOffset.clampLength(0,16)
  }
  else{anchorX=Infinity;orbit-=(e.x-old.x)*.007;pitch=clamp(pitch+(e.y-old.y)*.005,-.03,1.38)}
  invalidate()
}
canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onwheel=e=>{e.preventDefault();dolly(wheelStep(e.deltaY,e.deltaMode,e.ctrlKey),e.clientX,e.clientY)}
document.querySelector('#reset').onclick=()=>{leaveBranch();setView(.13,.12,1);age.value=16;direction=1;invalidate()}
document.querySelector('#throne').onclick=()=>{
  leaveBranch();setProfile(true);setView(0,.025,.12);age.value=16;direction=1;invalidate()
}
document.querySelector('#portrait').onclick=()=>{
  leaveBranch();setView(0,.005,.031);age.value=16;direction=1;invalidate()
}
function replay(){if(window.treeInput?.gaze.enabled)return;leaveBranch();flight=1;setView(.13,.12,1);zoom=1;direction=1;age.value=0;paused=false;invalidate()}
addEventListener('keydown',e=>{if(e.target.id!=='finder'&&e.target.id!=='chapter'&&e.key.toLowerCase()==='r')replay()})

// Upload the full-resolution maps and compile the reflection, shadow,
// foliage, throne, star and ribbon variants before advancing the clock.
function prepare(){
  const initial=age.value
  age.value=13.9 // individual branch cells and grown foliage
  paint()
  age.value=16 // merged crown and selected path
  // Exercise shared forks too, so the first dense selection does not pay
  // the cold cost of tracing many paths during a touch event.
  const peers=[]
  for(let i=1;i<buds.length;i+=Math.ceil(buds.length/128))peers.push(buds[i].route)
  path.prime(buds[0].route,paint,peers)
  age.value=initial
  // Reduced motion opens at the same pose, so discard the warm-up reflection.
  water.invalidateReflection()
  shadowAge=-1
  paint()
  // Poll without blocking the browser while the GPU finishes the warm-up.
  const gl=renderer.getContext()
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  gl.flush()
  function reveal(now){
    if(fence&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED){
      requestAnimationFrame(reveal)
      return
    }
    if(fence)gl.deleteSync(fence)
    document.getElementById('preparing').remove()
    document.querySelector('main').inert=false
    last=now
    invalidate()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(reveal)
}
