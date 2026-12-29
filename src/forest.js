import * as T from 'three'
import {sunward} from './daylight.js'

// Separate stream so changing undergrowth never moves a universe.
function randomStream(seed){
  return ()=> (seed=seed*16807%2147483647)/2147483647
}
const {sin,cos,PI,exp,floor,min,max}=Math
const tau=2*PI
const V=(...xyz)=>new T.Vector3(...xyz)

// Tileable, domain-warped ridges. R is height, G is a soft humidity
// field, B controls fine fibers. All three are sampled in linear space.
export function forestTexture(size=512){
  const random=randomStream(533)
  const grid=Float32Array.from({length:65536},random)
  function noise(x,y,n,m=n){
    const a=floor(x*n),b=floor(y*m)
    let f=x*n-a,g=y*m-b
    f=f*f*(3-2*f);g=g*g*(3-2*g)
    const x0=a&(n-1),x1=(a+1)&(n-1),i=(b&(m-1))*256,j=((b+1)&(m-1))*256
    return (1-g)*((1-f)*grid[i+x0]+f*grid[i+x1])+g*((1-f)*grid[j+x0]+f*grid[j+x1])
  }
  const data=new Uint8Array(size*size*4)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size,y=j/size,k=4*(i+j*size)
    const grain=noise(x,y,256),d=noise(x,y,32)
    const u=x+.064*noise(x,y,8)+.012*d+.003*grain
    const v=y+.032*noise(x,y,16)
    const a=Math.abs(noise(u,v,32,8)-.5)
    const b=Math.abs(noise(u,v,64,16)-.5)
    const plate=T.MathUtils.smoothstep(a,.012,.17)*(.48+.52*T.MathUtils.smoothstep(b,.01,.1))
    data[k]=255*(plate*.73+.13*grain+.14*noise(u,v,128,32))
    data[k+1]=255*(.55*noise(x,y,4)+.21*noise(x,y,8)+.14*d+.1*grain)
    data[k+2]=255*grain
    data[k+3]=255
  }
  const map=new T.DataTexture(data,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// Bake sky transmittance in a sparse crown grid. Each occupied cell
// integrates twelve upper-hemisphere rays once, before the first frame.
export function bakeSky(buds){
  const N=48,S=N*N
  const density=new Float32Array(S*N),light=new Float32Array(S*N)
  function cell(p){
    return floor(24+p.x*3)+N*floor(4+p.y*3)+S*floor(24+p.z*3)
  }
  const sunlight=new Float32Array(S*N),bounce=new Float32Array(S*N)
  for(const {p} of buds)density[cell(p)]+=.26
  // Direct transmittance first, then gather radiance scattered off nearby
  // sunlit leaves along the same rays used for diffuse sky visibility.
  for(let k=0;k<density.length;k++){
    if(!density[k])continue
    const a=k%N,b=floor(k/N)%N,c=floor(k/S)
    let depth=0
    for(let i=1;i<N;i++){
      const x=Math.round(a+i*sunward.x),y=Math.round(b+i*sunward.y),z=Math.round(c+i*sunward.z)
      if(x<0||y>=N||z<0)break
      depth+=density[x+N*y+S*z]
    }
    sunlight[k]=exp(-depth)
  }
  const rays=Array.from({length:12},(_,i)=>{
    const y=(i+.5)/12,r=Math.sqrt(1-y*y)
    return V(cos(i*2.4)*r,y,sin(i*2.4)*r)
  })
  function sample(p){
    const k=cell(p)
    if(light[k])return light[k]
    const a=k%N,b=floor(k/N)%N,c=floor(k/S)
    let sky=0,indirect=0
    for(const ray of rays){
      let depth=0
      for(let i=1;i<29;i++){
        const x=Math.round(a+i*ray.x),y=Math.round(b+i*ray.y),z=Math.round(c+i*ray.z)
        if(x<0||x>=N||y>=N||z<0||z>=N)break
        const j=x+N*y+S*z
        if(!density[j])continue
        indirect+=exp(-depth)*(1-exp(-density[j]))*sunlight[j]
        depth+=density[j]
        if(depth>5)break
      }
      sky+=exp(-depth)
    }
    bounce[k]=indirect/rays.length
    return light[k]=.2+.8*sky/rays.length
  }
  sample.direct=p=>sunlight[cell(p)]
  sample.bounce=p=>{sample(p);return bounce[cell(p)]}
  return sample
}

// A folded blade with a curved midrib. The same mesh supports tiny moss
// shoots, juvenile leaves and terminal sprays on the mature tree.
function blade(){
  const g=new T.BufferGeometry(),p=[],uv=[],faces=[]
  // Cross sections bound the two Leaf001 silhouettes. Use an atlas
  // coordinate independent of the curved mesh so veins follow the fold.
  const outline=[[885,18],[821,22],[781,143],[664,197],[509,226],[367,183],[249,100],[104,24]]
  for(let i=0;i<outline.length;i++){
    const [row,extent]=outline[i],t=(885-row)/781,w=extent/810
    for(let j=-1;j<=1;j++){
      p.push(j*w+.035*t*t,t,.12*sin(PI*t)-.15*t*t+Math.abs(j)*w*.33)
      uv.push((256+j*extent)/1024,1-row/1024)
      const n=p.length/3-1
      if(i&&j>-1)faces.push(n-4,n-3,n,n-4,n,n-1)
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces);g.computeVertexNormals()
  return g
}

export function foliage(tree,buds,wood,trunk,sky,uniforms,wind,leafMaps={}){
  const random=randomStream(7412),dummy=new T.Object3D(),up=V(0,1,0)
  const axis=wood.attributes.axis,pos=wood.attributes.position,color=wood.attributes.color
  const center=V(),normal=V(),point=V()
  const plants=[]
  function leaf(base,dir,size,birth,kind,light,direct=1,indirect=0){
    dummy.position.copy(base)
    dummy.quaternion.setFromUnitVectors(up,dir.normalize())
    dummy.rotateY(kind===2?.4*sin(6.7*birth):random()*tau)
    dummy.scale.set(size*(.7+.52*random()),size,size)
    dummy.updateMatrix()
    plants.push({matrix:dummy.matrix.clone(),birth,kind,light,direct,indirect,phase:random()})
  }
  // Shade the timber and grow tufts out of crevices on the damp side.
  let occlusion=1,bounce=0
  for(let i=0;i<pos.count;i++){
    if(i===0||axis.getX(i)!==center.x||axis.getY(i)!==center.y||axis.getZ(i)!==center.z){
      center.fromBufferAttribute(axis,i)
      occlusion=.35+.81*sky(center)
      bounce=sky.bounce?.(center)??0
    }
    color.setXYZ(i,color.getX(i)*(occlusion+.42*bounce),color.getY(i)*(occlusion+.95*bounce),color.getZ(i)*(occlusion+.22*bounce))
    if(i>=trunk.first+(trunk.count+1)*trunk.sides||center.y>3.2)continue
    if(trunk.sides>1&&(i-trunk.first+1)%trunk.sides===0)continue
    point.fromBufferAttribute(pos,i)
    normal.subVectors(point,center).normalize()
    const patch=sin(7*point.z+3*point.y)+.65*cos(13*point.x-5*point.y)-normal.x
    if(patch<.35+center.y*.28)continue
    for(let j=0;j<5;j++){
      const dir=normal.clone().multiplyScalar(.7).add(V(random()-.5,.6+random(),random()-.5))
      leaf(point,dir,.018+.065*random(),8.9+center.y+random(),1,.68+random()*.3)
    }
  }
  for(let i=0;i<6;i++){
    const a=i%2*PI+i*.35-.2
    center.fromBufferAttribute(axis,trunk.first+(6+2*i)*trunk.sides)
    leaf(center,V(cos(a),.12+random()*.52,sin(a)),.91+.21*random(),1.18+i*.254,2,1)
  }
  for(const {p,birth,route} of buds){
    const exposure=sky(p)
    const cluster=.5+.22*sin(3*p.x+p.z)+.19*cos(4*p.z-1.6*p.y)+.09*sin(5*p.y)
    if(random()>.16+.64*exposure+.37*cluster)continue
    const a=random()*tau
    const length=.155+.141*random()+.102*cluster
    for(let j=0;j<3;j++){
      const angle=a+j*2.4
      const anchor=point.fromBufferAttribute(axis,route.first+(route.count-j)*route.sides)
      leaf(anchor,V(cos(angle),random()*1.2-.49,sin(angle)),length*(1-.14*j),
           min(14.8,birth-.4+random()*.55),0,exposure,sky.direct(p),sky.bounce(p))
    }
  }
  // While the fine twigs are still forming, unfolding leaves on the
  // leading shoots keep the juvenile tree green. They shed under the crown.
  const leaders=new Set()
  for(const bud of buds){
    const leader=bud.route.parent.parent.parent
    if(leaders.has(leader))continue
    leaders.add(leader)
    for(let i=0;i<6;i++){
      const j=leader.first+Math.round(leader.count*(.42+.112*i))*leader.sides
      const born=wood.attributes.dates.getX(j)
      const a=i*2.4+born
      center.fromBufferAttribute(axis,j)
      leaf(center,V(cos(a),random()-.18,sin(a)),.25+.16*random(),born+.32,3,.86)
    }
  }
  // Draw only the prefix that has sprouted. This also works in reverse
  // when a two-hand gesture shrinks the tree.
  plants.sort((a,b)=>a.birth-b.birth)
  const g=blade(),meta=new Float32Array(plants.length*4)
  const illumination=new Float32Array(plants.length*2)
  const mat=new T.ShaderMaterial({
    uniforms:{...uniforms,sunward:{value:sunward},lamina:{value:leafMaps.color},leafRelief:{value:leafMaps.normal}},side:T.DoubleSide,
    vertexShader:wind+`
      attribute vec4 life;
      attribute vec2 irradiance;
      uniform vec3 sunward;
      uniform float age,time,cutaway;
      varying vec2 st;
      varying vec3 pigment;
      varying float facing,back,dist,glint,seed;
      varying vec3 bladeLight;
      void main(){
        st=uv;
        float along=clamp((uv.y-.136)*1.311,0.,1.);
        float kind=life.y;seed=life.w;
        float grow=smoothstep(life.x,life.x+1.1,age);
        if(kind>2.5)grow*=1.-smoothstep(10.5,14.,age);
        else if(kind>1.5)grow*=1.-smoothstep(3.8,6.2,age);
        if(grow<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 anchor=instanceMatrix[3].xyz;
        if(kind>1.5&&kind<2.5)anchor.y-=.16*(1.-smoothstep(1.6,4.,age))*exp(-max(0.,anchor.y)*3.);
        vec3 q=position;
        q.x*=mix(.09,1.,grow);
        q.z+=q.x*(seed-.5)*along*1.76+.35*(seed-.44)*along*along;
        q.x+=.092*(seed-.48)*sin(along*3.14159);
        q.z+=along*along*(.1*sin(time*1.3+seed*47.)+.35*(1.-grow));
        vec3 p=anchor+branchOffset(anchor,time)+mat3(instanceMatrix)*q*grow;
        vec4 v=modelViewMatrix*vec4(p,1.);
        dist=-v.z;
        vec3 n=normalize(normalMatrix*mat3(instanceMatrix)*(normal-vec3((seed-.5)*uv.y*1.76,0.,0.)));
        vec3 light=mat3(viewMatrix)*sunward;
        vec3 across=normalize(normalMatrix*instanceMatrix[0].xyz);
        vec3 midrib=normalize(normalMatrix*instanceMatrix[1].xyz);
        bladeLight=vec3(dot(light,across),dot(light,midrib),dot(light,n));
        n*=sign(dot(n,-v.xyz));
        float direct=.065+.935*irradiance.x;
        facing=direct*max(0.,dot(n,light));
        back=direct*max(0.,-dot(n,light));
        glint=direct*pow(max(0.,dot(n,normalize(light-normalize(v.xyz)))),32.);
        float warmth=.45+.26*sin(1.66*anchor.x+.8*anchor.z)+.21*cos(anchor.y*3.+anchor.z*2.);
        float hue=clamp(.36*seed+.45*warmth+.26*life.z,0.,1.);
        pigment=mix(vec3(.005,.044,.036),vec3(.054,.194,.045),hue);
        pigment=mix(pigment,vec3(.32,.377,.062),smoothstep(.65,1.,hue));
        if(kind>.5)pigment=mix(vec3(.026,.058,.015),vec3(.18,.25,.045),seed);
        if(kind>1.5)pigment=mix(vec3(.036,.142,.021),vec3(.142,.289,.032),seed);
        pigment*=vec3(.31,.57,.72)*life.z+vec3(.76,1.18,.38)*irradiance.y+.116;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec2 st;
      varying vec3 pigment;
      varying float facing,back,dist,glint,seed;
      varying vec3 bladeLight;
      uniform float highlight,cutaway;
      uniform sampler2D lamina,leafRelief;
      void main(){
        if(dist<cutaway)discard;
        // The left half is the pale underside, the right the upper face.
        vec2 uvLeaf=st+vec2(gl_FrontFacing?.5:0.,0.);
        vec4 leaf=texture2D(lamina,uvLeaf);
        float detail=1.-smoothstep(.012,.11,fwidth(st.y));
        if(leaf.a<mix(.28,.52,detail))discard;
        vec3 N=texture2D(leafRelief,uvLeaf).xyz*2.-1.;
        float shading=clamp(dot(N.xy,bladeLight.xy)*1.4,-.55,.55);
        vec3 laminaColor=mix(vec3(1.),clamp(leaf.rgb*vec3(5.2,3.6,16.),.25,2.55),.81);
        float thickness=clamp(.5+leaf.g*.93,.52,1.);
        vec3 c=pigment*laminaColor*(vec3(.47,.62,.84)+facing*1.54+
          back*vec3(2.46,1.86,.71)*thickness);
        float vein=1.-smoothstep(.001,.008,abs(st.x-.247));
        float textureContrast=clamp((leaf.g-.23)*1.3,-.25,.31);
        c*=(.67+.43*st.y)*(1.+shading*.95)*(1.+detail*(textureContrast+.18*vein));
        c+=glint*vec3(.21,.22,.16)*clamp(.94+shading*2.3,.1,1.6);
        gl_FragColor=vec4(c*(1.-.68*highlight),1.);
      }`
  })
  const mesh=new T.InstancedMesh(g,mat,plants.length)
  plants.forEach(({matrix,birth,kind,light,phase,direct,indirect},i)=>{
    illumination.set([direct,indirect],2*i)
    mesh.setMatrixAt(i,matrix)
    meta.set([birth,kind,light,phase],4*i)
  })
  g.setAttribute('irradiance',new T.InstancedBufferAttribute(illumination,2))
  g.setAttribute('life',new T.InstancedBufferAttribute(meta,4))
  // Use the visible growth and wind transforms in the cached shadow
  // pass. Alpha cutouts keep the gaps between individual leaves open.
  mesh.castShadow=true
  mesh.customDepthMaterial=new T.ShaderMaterial({
    uniforms:mat.uniforms,side:T.DoubleSide,vertexShader:mat.vertexShader,
    fragmentShader:`
      #include <packing>
      varying vec2 st;
      uniform sampler2D lamina;
      void main(){
        if(texture2D(lamina,st).a<.4)discard;
        gl_FragColor=packDepthToRGBA(gl_FragCoord.z);
      }`
  })
  // Keep the sorted growth batch intact for distant views. Close up, the
  // same instances are grouped by position for independent frustum tests
  // in the main, reflected, and shadow cameras. No per-frame buffer uploads.
  mesh.frustumCulled=false
  tree.add(mesh)
  const groups=new Map()
  for(let i=0;i<plants.length;i++){
    const {matrix,kind}=plants[i],m=matrix.elements
    if(kind>=2)continue // Juvenile leaves have shed by age 14.
    const key=kind===1?'trunk':[m[12],m[13],m[14]].map(v=>floor(v/5)).join(',')
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(i)
  }
  const patches=new T.Group()
  tree.add(patches)
  for(const indices of groups.values()){
    const geo=new T.BufferGeometry()
    geo.setIndex(g.index)
    geo.setAttribute('position',g.attributes.position)
    geo.setAttribute('normal',g.attributes.normal)
    geo.setAttribute('uv',g.attributes.uv)
    const life=new Float32Array(4*indices.length)
    const light=new Float32Array(2*indices.length)
    geo.setAttribute('life',new T.InstancedBufferAttribute(life,4))
    geo.setAttribute('irradiance',new T.InstancedBufferAttribute(light,2))
    const patch=new T.InstancedMesh(geo,mat,indices.length)
    for(let j=0;j<indices.length;j++){
      const i=indices[j]
      patch.setMatrixAt(j,plants[i].matrix)
      life.set(meta.subarray(i*4,i*4+4),j*4)
      light.set(illumination.subarray(i*2,i*2+2),j*2)
    }
    patch.computeBoundingSphere()
    // Include the full branch sway, leaf flex and unfurling offsets.
    patch.boundingSphere.radius+=.64
    patch.castShadow=true
    patch.customDepthMaterial=mesh.customDepthMaterial
    patches.add(patch)
  }
  patches.visible=false
  return (age,close=false)=>{
    const local=close&&age>=14
    patches.visible=local
    if(local){
      mesh.visible=false
      for(const patch of patches.children){
        patch.count=sproutedCount(patch.geometry.attributes.life.array,age)
        patch.visible=patch.count>0
      }
    }else{
      mesh.count=sproutedCount(meta,age)
      mesh.visible=mesh.count>0
    }
  }
}

function sproutedCount(meta,age){
  let lo=0,hi=meta.length/4
  if(meta[meta.length-4]<=age)return hi
  while(lo<hi){
    const mid=(lo+hi)>>>1
    if(meta[mid*4]<=age)lo=mid+1
    else hi=mid
  }
  return lo
}

// Joined pairs of pointed pinnae follow a springy, tapering fern rachis.
export function groundCover(scene,floorY,field){
  const random=randomStream(413),dummy=new T.Object3D()
  const p=[],c=[],index=[]
  for(let j=0;j<7;j++){
    const a=j*2.4,l=.38+random()*.45,h=.21+random()*.39
    function spine(t){return V(l*t*cos(a),h*(sin(t*2.6)*.69+t*.31),l*t*sin(a))}
    const across=V(-sin(a),0,cos(a))
    for(let i=0;i<=21;i++){
      const t=i/21,mid=spine(t),k=p.length/3
      for(const side of [-1,1]){
        const v=mid.clone().addScaledVector(across,.005*side*(1-.87*t))
        p.push(v.x,v.y,v.z);c.push(.06,.16,.035)
      }
      if(i)index.push(k-2,k-1,k,k,k-1,k+1)
      if(i<4)continue
      for(const side of [-1,1]){
        const w=.118*(1-t**2)*(.61+.39*random())
        const tip=spine(t+.078).addScaledVector(across,w*side)
        tip.y+=w*.11
        const base=p.length/3
        for(const v of [mid,spine(t+.033),tip]){
          p.push(v.x,v.y,v.z);c.push(.018+.08*t,.062+.204*t,.016+.053*t)
        }
        index.push(base,base+1,base+2)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.setIndex(index);g.computeVertexNormals()
  const ferns=new T.InstancedMesh(g,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),104)
  const pointOnStone=V(),stone=new T.DodecahedronGeometry(1,2)
  for(let i=0;i<stone.attributes.position.count;i++){
    pointOnStone.fromBufferAttribute(stone.attributes.position,i)
    const {x,y,z}=pointOnStone
    const ridge=.94+.15*sin(5*x+3*z)*cos(4*y+z)+.08*cos(7*z-4*x)
    stone.attributes.position.setXYZ(i,x*ridge,min(y,.64)*ridge,z*ridge)
  }
  stone.computeVertexNormals()
  const rockMaterial=new T.MeshStandardMaterial({roughness:.81,bumpMap:field,bumpScale:.009})
  rockMaterial.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 grit=texture2D(bumpMap,vBumpMapUv*2.3).rgb;
      vec3 speckle=texture2D(bumpMap,vBumpMapUv*8.2).rgb;
      diffuseColor.rgb*=.23+.71*grit.r+.61*speckle.b;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.068,.11,.023)*speckle.r,smoothstep(.54,.77,grit.g+.17*speckle.g));
    `)
  }
  const rocks=new T.InstancedMesh(stone,rockMaterial,446)
  for(const mesh of [ferns,rocks]){
    for(let i=0;i<mesh.count;i++){
      const a=random()*tau,r=mesh===ferns?1.62+random()*3.45:i<230?3.22+random()*3.18:.15+random()*3.9
      const x=r*cos(a),z=r*sin(a),s=i<230?.065+.4*random()**2:.009+.068*random()**2
      dummy.position.set(x,floorY(x,z)-.016,z)
      dummy.rotation.set(0,random()*tau,0)
      if(mesh===ferns)dummy.scale.setScalar(.18+random()*.71)
      else dummy.scale.set(s,s*(.27+.53*random()),s*.87)
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
      if(mesh===rocks)mesh.setColorAt(i,new T.Color(0x18242a).lerp(new T.Color(0x485339),random()))
    }
    mesh.castShadow=true
    mesh.receiveShadow=true
    scene.add(mesh)
  }
}

// Each tuft is one instance of a fan of curved blades. Root positions
// stay fixed as the tips move, even on the sloping edge of the island.
export function meadow(scene,floorY,time){
  const rand=randomStream(56329),p=[],index=[],uv=[]
  for(let blade=0;blade<8;blade++){
    const a=blade*2.4,x=cos(a),z=sin(a)
    const h=.48+.6*rand(),lean=.12+.78*rand(),r=.18*rand()
    for(let j=0;j<=3;j++){
      const t=j/3,w=.045*(1-t**1.5),d=r+lean*t*t
      const i=p.length/3
      for(const s of [-1,1]){
        p.push(x*d-z*w*s,t*h*(1-.3*t*lean),z*d+x*w*s)
        uv.push(s,t)
      }
      if(j)index.push(i-2,i-1,i,i-1,i+1,i)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  const grass=new T.InstancedMesh(geo,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{time},
    vertexShader:`
      uniform float time;
      varying vec3 tint;
      void main(){
        vec3 anchor=instanceMatrix[3].xyz;
        vec3 v=position;
        float gust=sin(anchor.x*3.+anchor.z*1.55+time*1.2);
        v.x+=uv.y*uv.y*(.15*gust+.04*sin(time*2.8+anchor.x*7.));
        tint=instanceColor*(.12+uv.y*uv.y*1.18)*(.8+.2*position.z+.11*uv.x);
        tint*=.44+.56*smoothstep(.04,2.,length(anchor.xz));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(v,1.);
      }`,
    fragmentShader:'varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}'
  }),16800)
  const o=new T.Object3D()
  for(let i=0;i<grass.count;i++){
    const a=rand()*tau,r=.135+rand()**.61*5.7
    const x=r*cos(a),z=r*sin(a),patch=.5+.28*sin(x*4+z)*cos(5*z)+.2*cos(x*9-z*4)
    const h=(.039+.098*rand()+.102*patch)*(.19+.81*T.MathUtils.smoothstep(r,.1,1.65))
    o.position.set(x,floorY(x,z)-.008,z)
    o.rotation.y=rand()*tau
    o.scale.set(.054+.06*rand(),h,.071+.05*rand())
    o.updateMatrix()
    grass.setMatrixAt(i,o.matrix)
    const grassColor=new T.Color(0x173329).lerp(new T.Color(0x7b9b48),.53*rand()+.42*patch)
    grass.setColorAt(i,grassColor.multiplyScalar(.24+.62*patch))
  }
  scene.add(grass)
  return grass
}

// Dry scales split along the grain and fold outward as the shoot emerges.
export function bulbScales(scene,field){
  const holder=new T.Group(),rand=randomStream(317)
  for(let j=0;j<9;j++){
    const p=[],uv=[],tri=[]
    const stretch=.89+.18*rand()
    for(let i=0;i<=10;i++)for(let k=-3;k<=3;k++){
      const t=i/10,s=k/3
      const radius=.071+.054*sin(t*PI)-.069*t*t
      const a=s*.51*(1.-.34*t)
      const n=p.length/3
      p.push(radius*sin(a),stretch*(t*.225+.013*sin(t*6)-.027*s*s*t),radius*cos(a)-.071)
      uv.push((s+1)*.5,t)
      if(i&&k>-3)tri.push(n-8,n-7,n,n-8,n,n-1)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(tri);g.computeVertexNormals()
    const m=new T.MeshStandardMaterial({color:new T.Color(0x704023).lerp(new T.Color(0xbd8238),rand()),
      bumpMap:field,bumpScale:.0017,roughness:.78,side:T.DoubleSide})
    m.onBeforeCompile=s=>{
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 skin=texture2D(bumpMap,vBumpMapUv*vec2(.37,.29)).rgb;
        float rim=pow(abs(vBumpMapUv.x*2.-1.),4.);
        diffuseColor.rgb*=(.45+.81*skin.r+.51*skin.b)*(.41+.94*vBumpMapUv.y)+rim*.26;
      `)
    }
    const scale=new T.Mesh(g,m),a=j*tau/9
    scale.position.set(.071*sin(a),-.041,.071*cos(a))
    scale.rotation.order='YXZ'
    scale.rotation.y=a
    holder.add(scale)
  }
  scene.add(holder)
  return t=>{
    holder.visible=t<3
    if(!holder.visible)return
    holder.scale.y=1-.98*T.MathUtils.smoothstep(t,1.54,3)
    holder.position.y=-.081*T.MathUtils.smoothstep(t,1.24,2.71)
    holder.children.forEach((m,i)=>m.rotation.x=(1.16+.22*sin(i*2.4))*T.MathUtils.smoothstep(t,.44+.27*sin(i),2.16))
  }
}
