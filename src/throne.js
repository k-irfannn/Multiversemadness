import {goldReflectance} from './materials.js'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Local units put the soles at zero and the hands at .78.
export function buildThrone(redraw,stone){
  const group=new T.Group()
  const V=(...p)=>new T.Vector3(...p)
  const {cos,sin,PI}=Math
  let seed=37
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const surface=(color,metalness=0,roughness=.64)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
  const robe=surface(0x014131,.13,.67),fold=surface(0x064234,.14,.58)
  const leather=surface(0x051a16,.08,.82),hair=surface(0x100e0e,.08,.43)
  const gold=surface(goldReflectance,.86,.49),bronze=surface(0xa67937,.36,.58)
  const skin=surface(0xbb866c),jade=surface(0x064331,.58,.37)
  const pieces=new Map()
  // Full and distant versions share positions, UVs and normals. Only the
  // triangle indices differ, so moving in for a portrait needs no new textures.
  function add(geometry,mat,coarse){
    if(!mat.map)geometry.deleteAttribute('uv')
    if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i))
    if(!pieces.has(mat))pieces.set(mat,{parts:[],far:[],base:0})
    const bucket=pieces.get(mat)
    if(geometry.type==='SphereGeometry'){
      const {widthSegments:w,heightSegments:h}=geometry.parameters
      const step=w>40?6:2
      coarse=[]
      for(let j=0;j<h;j+=step)for(let i=0;i<w;i+=step){
        const b=j*(w+1)+i,a=b+step,c=b+step*(w+1),d=c+step
        if(j>0)coarse.push(a,b,d)
        if(j+step<h)coarse.push(b,c,d)
      }
    }
    for(const i of coarse||geometry.index.array)bucket.far.push(bucket.base+i)
    bucket.base+=geometry.attributes.position.count
    bucket.parts.push(geometry)
  }
  function oval(mat,x,y,z,w,h,d,angle=0){
    const g=new T.SphereGeometry(1,20,14)
    g.scale(w,h,d);g.rotateZ(angle);g.translate(x,y,z);add(g,mat)
  }
  // Tapered sweeps for garment folds, fingers, hair, horns and the armature.
  function sweep(mat,stations,n=20,sides=9){
    const curve=new T.CatmullRomCurve3(stations.map(([x,y,z])=>V(x,y,z)))
    const frames=curve.computeFrenetFrames(n,false),points=[],indices=[]
    for(let j=0;j<=n;j++){
      const t=j/n,p=curve.getPointAt(t)
      const u=t*(stations.length-1),k=Math.min(stations.length-2,Math.floor(u))
      const r=T.MathUtils.lerp(stations[k][3],stations[k+1][3],u-k)
      for(let l=0;l<sides;l++){
        const a=l*PI*2/sides,i=j*sides+l,b=j*sides+(l+1)%sides
        points.push(p.clone().addScaledVector(frames.normals[j],cos(a)*r).addScaledVector(frames.binormals[j],sin(a)*r))
        if(j)indices.push(i-sides,b-sides,i,i,b-sides,b)
      }
    }
    const g=new T.BufferGeometry().setFromPoints(points)
    const coarse=[]
    const rings=Math.ceil(n/3),cols=Math.max(4,Math.ceil(sides/2))
    const at=(j,i)=>Math.round(j*n/rings)*sides+Math.floor(i%cols*sides/cols)
    for(let j=0;j<rings;j++)for(let i=0;i<cols;i++){
      const a=at(j,i),b=at(j,i+1),c=at(j+1,i),d=at(j+1,i+1)
      coarse.push(a,b,c,c,b,d)
    }
    g.setIndex(indices);g.computeVertexNormals();add(g,mat,coarse)
  }
  function mantle(mat,rows,pleat){
    const points=[],indices=[],n=80
    rows.forEach(([y,x,z,front],j)=>{
      for(let k=0;k<n;k++){
        const a=PI*2*k/n,i=j*n+k,b=j*n+(k+1)%n
        const f=1+pleat*(sin(12*a+y*4)+.45*sin(19*a-y*3))
        points.push(V(x*cos(a)*f,y,front+z*sin(a)*f))
        if(j)indices.push(i-n,i,b-n,i,b,b-n)
      }
    })
    const g=new T.BufferGeometry().setFromPoints(points)
    g.setIndex(indices);g.computeVertexNormals();add(g,mat)
  }
  // Faceted golden seat and stone dais.
  function rock(mat,x,y,z,w,h,d){
    const g=new T.DodecahedronGeometry(1,1),p=g.attributes.position
    for(let i=0;i<p.count;i++){
      const v=V().fromBufferAttribute(p,i)
      v.multiplyScalar(1+.12*sin(v.x*9+v.y*7)*cos(v.z*11))
      p.setXYZ(i,v.x,v.y,v.z)
    }
    g.computeVertexNormals();g.scale(w,h,d);g.translate(x,y,z);add(g,mat)
  }
  const dais=new T.MeshStandardMaterial({color:0x838594,roughness:1,map:stone.color,
    normalMap:stone.normal,roughnessMap:stone.surface,aoMap:stone.surface})
  rock(dais,0,-.095,-.15,.76,.128,.85)
  rock(bronze,0,.41,-.035,.335,.094,.275)
  rock(gold,0,.595,-.154,.31,.32,.103)
  mantle(robe,[[.035,.44,.19,-.115],[.19,.36,.174,-.1],[.5,.274,.16,-.095],[.78,.237,.12,-.065],[.92,.19,.081,-.045]],.085)
  mantle(robe,[[.45,.172,.137,.025],[.54,.142,.113,.02],[.65,.143,.1,.007],[.755,.172,.109,.003],[.835,.202,.118,0],[.891,.192,.094,0],[.936,.075,.06,0]],.038)
  mantle(leather,[[.537,.149,.119,.022],[.59,.151,.112,.016]],.012)
  for(const y of [.54,.589])mantle(gold,[[y,.152,.121,.02],[y+.005,.152,.121,.02]],.01)
  oval(skin,0,.95,.003,.052,.09,.051)
  for(const s of [-1,1]){
    rock(gold,s*.275,.52,.03,.071,.081,.22)
    rock(bronze,s*.268,.264,.143,.043,.275,.052)
    for(let i=0;i<13;i++)rock(i%3?gold:bronze,s*(.278+rand()*.036),.46+rand()*.19,.19-rand()*.33,.02+rand()*.042,.044,.055)
    // Seated legs, cuffs and boots.
    sweep(leather,[[.079*s,.485,.01,.107],[s*.154,.48,.172,.094],[s*.187,.457,.348,.079],[s*.193,.37,.361,.067],[s*.207,.09,.375,.044]])
    oval(leather,s*.19,.437,.36,.08,.082,.077)
    sweep(leather,[[s*.196,.355,.373,.071],[s*.206,.263,.368,.067],[s*.21,.094,.392,.045],[s*.218,.059,.43,.049]])
    oval(leather,s*.22,.06,.45,.064,.05,.126)
    oval(bronze,s*.22,.027,.455,.066,.015,.129)
    for(const y of [.332,.346,.116])oval(gold,s*.202,y,.374,y>.2?.071:.051,.008,y>.2?.072:.062)
    // Loose sleeves fitted to the bent elbow, cuff and curled hands.
    sweep(robe,[[s*.14,.845,0,.085],[s*.22,.839,.013,.079],[s*.36,.762,.052,.062],[s*.42,.757,.073,.062],[s*.569,.786,.119,.036]],30,16)
    sweep(leather,[[s*.447,.761,.082,.059],[s*.529,.78,.111,.043],[s*.566,.788,.12,.04]])
    for(const x of [.453,.467,.554])oval(gold,s*x,.761+(x-.45)*.25,.082+(x-.45)*.39,.005,x>.5?.042:.06,x>.5?.042:.06,s*.22)
    oval(skin,s*.602,.791,.126,.046,.052,.038)
    for(let k=0;k<4;k++){
      const y=.758+.021*k
      sweep(skin,[[s*.592,y,.143,.013],[s*.624,y,.157,.013],[s*.641,y,.144,.011],[s*.639,y,.122,.008]],9,6)
    }
    sweep(skin,[[s*.579,.796,.142,.019],[s*.59,.828,.158,.016],[s*.616,.814,.174,.012]])
    for(let k=0;k<5;k++){
      const y=.905-k*.017
      sweep(k===1?gold:k%2?robe:fold,[[s*.167,y,-.068,.014],[s*.2,y-.013,.054,.014],[s*.113,y-.042,.107,.013],[0,y-.104,.127,.009],[-s*.105,y-.15,.097,.003]])
    }
    // Swept locks and helmet.
    for(let i=0;i<22;i++){
      const z=rand()*.116-.105,x=s*(.065+rand()*.023)
      sweep(hair,[[s*.028,1.143,z*.4,.016],[x,1.082,z,.018],[x+s*.012,.995,z-.013,.016],[x+s*rand()*.06,.938,z-.035,.011],[s*(.135+rand()*.041),.9,z-.012,.001]])
    }
    sweep(gold,[[s*.067,1.111,.037,.025],[s*.107,1.189,.066,.022],[s*.132,1.31,.066,.014],[s*.118,1.403,.041,.008],[s*.077,1.488,-.01,.0007]],42,14)
    sweep(jade,[[s*.078,1.115,.061,.013],[s*.102,1.197,.084,.009],[s*.125,1.31,.079,.004],[s*.111,1.41,.046,.0005]])
  }
  oval(hair,0,1.065,-.026,.097,.119,.092)
  mantle(jade,[[1.096,.094,.104,0],[1.127,.093,.1,0],[1.171,.073,.074,0],[1.19,.002,.002,0]],.01)
  mantle(gold,[[1.096,.096,.106,0],[1.104,.096,.106,0]],.006)
  oval(gold,0,1.108,.1,.015,.023,.005)
  oval(jade,0,1.108,.105,.009,.016,.004)
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const y=1.108+.009*j
      sweep(j===0?gold:bronze,[[0,y,.101,.0018],[s*.038,y+.018,.092,.0017],[s*.069,y+.014,.068,.0013],[s*.083,y,.05,.0006]])
    }
    for(let j=0;j<24;j++){
      const x=s*(.073+.017*rand()),z=.017+.034*rand()
      sweep(hair,[[x,1.112,z,.002],[x+s*.009,1.056,z,.003],[x+s*.016,1.003,z-.02,.002],[x+s*.042,.956,z+.01,.0013],[x+s*.045,.927,z+.035,.0001]])
    }
  }
  // Fit the portrait to the brow, eye line, mouth and jaw of the sculpt.
  const photo=new T.TextureLoader().load(new URL('./skin.png',import.meta.url).href,redraw)
  photo.colorSpace=T.SRGBColorSpace
  const head=new T.SphereGeometry(1,192,144)
  const pos=head.attributes.position,uv=head.attributes.uv
  function relief(x,y){
    const hill=(cx,cy,w,h)=>Math.exp(-(((Math.abs(x)-cx)/w)**2+((y-cy)/h)**2))
    return .013*hill(0,.036,.17,.45)+.017*hill(0,-.18,.16,.12)
      +.009*hill(.118,-.204,.09,.065)-.009*hill(.37,.13,.25,.13)
      +.008*hill(.35,.249,.32,.083)+.006*hill(.49,-.05,.24,.165)
      +.009*hill(0,-.42,.36,.17)+.023*hill(0,-.755,.38,.18)
  }
  for(let i=0;i<pos.count;i++){
    const p=V().fromBufferAttribute(pos,i)
    const chin=1-.17*T.MathUtils.smoothstep(-p.y,.04,.89)
    const y=p.y
    const scale=427+36*T.MathUtils.smoothstep(-y,.25,.77)
    const v=y>.13?516-(y-.13)*625:y>-.42?516+(.13-y)*785:948+(-y-.42)*443
    uv.setXY(i,(638+p.x*scale)/1254,1-v/1254)
    pos.setXYZ(i,p.x*.079*chin,1.035+p.y*.112,p.z*.088+.009+relief(p.x,p.y)*Math.max(0,p.z))
  }
  head.computeVertexNormals()
  const face=surface(0xffffff,0,.78)
  face.map=photo
  face.emissiveMap=photo
  face.emissive.setRGB(.075,.09,.094)
  add(head,face)
  // Dark, layered pleats descend from the lap and gather over the ankles.
  for(const side of [-1,1]){
    for(let j=0;j<11;j++){
      const u=j/10
      sweep(j%2?robe:fold,[[side*(.1+.07*u),.528,.12,.012],
        [side*(.14+.07*u),.49,.16+u*.128,.018],
        [side*(.19+.098*u),.36,.18+u*.114,.019],
        [side*(.214+.11*u),.21,.18+u*.105,.017],
        [side*(.28+.15*u),.052,.25+u*.108,.01]],22,7)
    }
    // The cloak drapes from the shoulders rather than ending at the upper arms.
    for(let j=0;j<10;j++){
      const u=j/9
      sweep(j%3?robe:fold,[[side*.042,.946,-.042,.017],
        [side*(.147+.048*u),.916,.018+.016*u,.014],
        [side*(.21+.055*u),.862,.054,.012],
        [side*(.19+.064*u),.798,.081,.009],
        [side*(.095+.08*u),.726+.033*u,.098,.003]])
    }
    for(let j=0;j<7;j++){
      const u=j/6
      sweep(robe,[[side*.154,.683+.024*u,.015,.006],[side*.086,.637+.056*u,.113,.009],
        [0,.62+.076*u,.124,.008],[-side*.133,.596+.08*u,.067,.003]])
    }
  }
  for(const s of [-1,1]){
    oval(skin,s*.079,1.032,.014,.01,.023,.012)
    // Collar, sleeve seams and an inlaid clasp.
    for(let k=0;k<4;k++){
      const y=.933-k*.011
      sweep(k===0?bronze:fold,[[s*.056,y,-.055,.007],[s*.08,y+.004,.01,.007],[s*.057,y-.008,.072,.008],[0,y-.028,.103,.007]])
    }
    for(let k=0;k<8;k++){
      const x=.25+.022*k
      const y=.837-.51*(x-.22)+.019*Math.sin(k*.98)
      sweep(k%3?robe:fold,[[s*x,y+.058,.036,.004],[s*(x+.015),y+.023,.084,.007],[s*(x+.024),y-.024,.092,.005],[s*(x+.004),y-.05,.065,.002]])
    }
  }
  sweep(gold,[[0,.939,.104,.003],[0,.905,.119,.004],[0,.861,.134,.003],[0,.823,.137,.002]])
  oval(gold,0,.808,.139,.017,.024,.005)
  oval(jade,0,.81,.144,.011,.016,.004)
  const silk=new T.TextureLoader().load(new URL('./brocade.png',import.meta.url).href,redraw)
  silk.wrapS=silk.wrapT=T.RepeatWrapping
  silk.anisotropy=8
  silk.colorSpace=T.SRGBColorSpace
  for(const mat of [fold,robe,leather,bronze,gold]){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.silk={value:silk}
      shader.uniforms.woven={value:mat===robe||mat===fold?1:0}
      shader.vertexShader='varying vec3 localP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;')
      shader.fragmentShader='uniform sampler2D silk;uniform float woven;varying vec3 localP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float grain=fract(sin(dot(floor(localP*440.),vec3(29.,31.,97.)))*21784.);
        float weave=sin(localP.y*174.+localP.x*31.+sin(localP.z*69.));
        vec2 st=vec2(localP.x+.23*localP.z,localP.y+.3*localP.z+.018*sin(localP.x*26.));
        vec3 cloth=texture2D(silk,st*2.4).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.53+cloth*1.65,woven);
        diffuseColor.rgb*=.87+.26*grain+.17*weave;
      `)
    }
  }

  const levels=[]
  for(const [mat,{parts,far}] of pieces){
    const high=mergeGeometries(parts)
    const low=new T.BufferGeometry()
    for(const [name,attr] of Object.entries(high.attributes))low.setAttribute(name,attr)
    low.setIndex(far)
    const mesh=new T.Mesh(low,mat)
    levels.push({mesh,high,low})
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh)
  }
  let detailed=false
  group.updateDetail=distance=>{
    const next=distance<(detailed?10:8)
    if(detailed===next)return
    detailed=next
    for(const {mesh,high,low} of levels)mesh.geometry=detailed?high:low
  }
  return group
}
