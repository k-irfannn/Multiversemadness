import {sunward,valleyFog} from './daylight.js'
import * as T from 'three'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'

// Render an actual mirrored view at reduced resolution. The shoreline
// comes from intersections with the sloping terrain, not a circular decal.
export function landscape(scene,field,clock){
  const lake=new Reflector(new T.PlaneGeometry(420,420),{
    textureWidth:512,textureHeight:320,multisample:0,clipBias:.001
  })
  lake.rotation.x=-Math.PI/2
  lake.position.y=-.29
  lake.material.uniforms.waterTime=clock
  lake.material.uniforms.sunward={value:sunward}
  lake.material.uniforms.field={value:field}
  lake.material.vertexShader='varying vec3 world;\n'+lake.material.vertexShader.replace('vUv = textureMatrix','world=(modelMatrix*vec4(position,1.)).xyz;vUv = textureMatrix')
  lake.material.fragmentShader=`
    varying vec3 world;
    varying vec4 vUv;
    uniform sampler2D tDiffuse,field;
    uniform float waterTime;
    uniform vec3 sunward;
    void main(){
      vec3 eye=cameraPosition-world;
      float d=length(eye);
      vec3 v=eye/d;
      vec2 p=world.xz;
      float t=waterTime;
      // Superimpose long swells and two crossing bands of capillary ripples.
      vec2 a=texture2D(field,p*vec2(.079,.26)+vec2(.002,.015)*t).gb-.5;
      vec2 b=texture2D(field,vec2(.19*p.x-.27*p.y,.7*p.y+.31*p.x)-t*.024).gb-.5;
      vec2 ripple=a.xx*vec2(.049,.16)+b.xx*vec2(-.058,.108);
      ripple+=vec2(.012,.023)*sin(dot(p,vec2(1.8,4.3))-t*.99+3.*a.x);
      ripple+=(a.yy+b.yy)*vec2(.018,.029);
      vec3 n=normalize(vec3(ripple.x,1.,ripple.y));
      float cosine=clamp(dot(n,v),0.,1.);
      float fresnel=.021+.979*pow(1.-cosine,5.);
      vec2 uv=clamp(vUv.xy/vUv.w+ripple*vec2(.17,.39),.002,.998);
      vec3 reflection=texture2D(tDiffuse,uv).rgb;
      float shallows=1.-smoothstep(3.6,6.7,length(p)+a.x);
      // Water transmission from Physically Based, with the optical path
      // estimated from distance to the platform and the angle of view.
      float path=mix(22.,1.6,shallows)/max(.34,cosine);
      vec3 transmission=pow(vec3(.969,.996,.997),vec3(path));
      vec3 bottom=mix(vec3(.006,.016,.027),vec3(.018,.065,.046),shallows)*transmission;
      bottom+=vec3(.001,.009,.011)*(1.-transmission);
      vec3 c=mix(bottom,reflection,.19+.77*fresnel);
      float sun=clamp(dot(reflect(-v,n),sunward),0.,1.);
      c+=vec3(1.,.76,.39)*(.046*pow(sun,66.)+.43*pow(sun,830.));
      gl_FragColor=vec4(c,1.);
    }`
  // The bounding sphere of a wide horizontal plane intersects even
  // upward views. Skip the mirror only when the entire lake is offscreen.
  const lakeBounds=new T.Box3(new T.Vector3(-210,-.291,-210),new T.Vector3(210,-.289,210))
  const frustum=new T.Frustum(),viewProjection=new T.Matrix4()
  const renderMirror=lake.onBeforeRender
  let last=-Infinity
  lake.invalidateReflection=()=>{last=-Infinity}
  const pose=new T.Matrix4(),projection=new T.Matrix4()
  lake.onBeforeRender=function(renderer,world,camera,...rest){
    if(camera.position.y<=lake.position.y)return
    viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    if(!frustum.setFromProjectionMatrix(viewProjection).intersectsBox(lakeBounds))return
    if(pose.equals(camera.matrixWorld)&&projection.equals(camera.projectionMatrix)&&
       clock.value>=last&&clock.value-last<.09)return
    last=clock.value
    pose.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix)
    renderMirror.call(this,renderer,world,camera,...rest)
  }
  scene.add(lake)

  // Layered ridgelines with real parallax and mist rising from the basin.
  const group=new T.Group()
  // On a tall screen the overview camera backs right through the near
  // ridges. Cut away the near bank, including in the reflected camera,
  // using the same world-space plane for rock and instanced trees.
  function openView(material){
    const setup=material.onBeforeCompile
    material.onBeforeCompile=function(shader,...args){
      setup.call(this,shader,...args)
      shader.vertexShader='varying float bankDistance;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',`
        #include <project_vertex>
        vec4 rockPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          rockPoint=instanceMatrix*rockPoint;
        #endif
        vec2 eye=cameraPosition.xz;
        float radius=length(eye);
        bankDistance=dot((modelMatrix*rockPoint).xz,eye)/max(.01,radius)-max(18.,54.-radius);
      `)
      shader.fragmentShader='varying float bankDistance;\n'+shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        if(bankDistance>0.)discard;
      `)
    }
    return material
  }
  const ridge=(a,k)=>2+k*2.3+1.8*Math.sin(5*a+k)+1.1*Math.cos(11*a+3*k)+
    .47*Math.sin(29*a)+.23*Math.cos(63*a)+.127*Math.sin(135*a+k)+
    k*(2.2+1.45*Math.cos(8*a)+.45*Math.sin(56*a))
  // Fold each slope toward the lake. Keep the trees on that exact surface
  // when scattering them below the crest.
  function slope(a,k,t){
    const crease=.46*Math.sin(a*21+k+t*2)+.31*Math.cos(a*51-t)+.16*Math.sin(a*105+3*t)
    const radius=34+14*k+3*Math.sin(a*6+k)-t*(7+2*k)+1.42*crease*t
    const h=Math.max(.18,ridge(a,k))
    const y=h-(h+1.4)*t**1.45+Math.sin(Math.PI*t)*(crease*(.8+.55*k)+.15*Math.sin(162*a+18*t))
    return [radius,y]
  }
  const segments=640,rows=12
  for(let k=0;k<3;k++){
    const xyz=[],colors=[],tri=[]
    for(let i=0;i<=segments;i++){
      const a=i/segments*Math.PI*2
      for(let j=0;j<=rows;j++){
        const t=j/rows,[r,y]=slope(a,k,t)
        xyz.push(Math.cos(a)*r,y,Math.sin(a)*r)
        const f=.32+k*.22+.11*Math.sin(45*a+k)+.072*Math.cos(116*a+5*t)
        const stone=T.MathUtils.smoothstep(y,6.,15.)
        colors.push(f*(.018+.086*stone),f*(.046+.083*stone),f*(.056+.10*stone))
        const n=i*(rows+1)+j
        if(i&&j)tri.push(n-rows-2,n-rows-1,n,n-rows-2,n,n-1)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(tri)
    g.computeVertexNormals()
    const rock=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
    rock.onBeforeCompile=s=>{
      s.uniforms.field={value:field}
      s.vertexShader='varying vec3 ridge;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ridge=position;')
      s.fragmentShader='varying vec3 ridge; uniform sampler2D field;\n'+s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 uv=vec2(.33*ridge.x-.17*ridge.z,.082*ridge.y);
        vec3 strata=texture2D(field,uv).rgb;
        diffuseColor.rgb*=.54+strata.r*.44+strata.g*.43;
      `)
    }
    group.add(new T.Mesh(g,openView(rock)))
  }
  // Broken whorls, older drooping boughs and gaps between the needles.
  const pine=[],matrix=new T.Object3D()
  for(let i=0;i<58;i++){
    const h=.045+i*.016
    const a=i*2.399+.31*Math.cos(74*i)
    const r=(1-h)**.74*(.13+.052*Math.cos(27*i))
    const x=r*Math.cos(a),z=r*Math.sin(a)
    const tip=h-r*(.46+.28*Math.sin(i))
    const w=.28+.14*Math.cos(3*i)
    pine.push(0,h+.106,0,x,tip,z,-z*w,h-.039,x*w,
              0,h+.106,0,z*w,h-.036,-x*w,x,tip,z,
              x*.44,h+.027,z*.44,x*1.11,tip+.04,z*1.11,x*.54-z*w,tip-.035,z*.54+x*w)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(pine,3))
  const forest=new T.InstancedMesh(shape,openView(new T.MeshBasicMaterial({side:T.DoubleSide})),1350)
  for(let i=0;i<forest.count;i++){
    const a=i*2.399963+.018*Math.sin(i*47),k=i%3
    const [r,ground]=slope(a,k,.72*(.5+.5*Math.sin(i*61))**2)
    const gap=.73+.22*Math.cos(24*a+k)+.14*Math.sin(40*a)
    const height=(1-.76*T.MathUtils.smoothstep(ground,6,12))*gap*(2.08+1.33*Math.sin(i*425.7)+.38*Math.cos(9*a)+.42*Math.sin(32*a))
    matrix.position.set(Math.cos(a)*r,ground-.12,Math.sin(a)*r)
    matrix.scale.set((.64+height)*(.94+.38*Math.sin(23*i)),.51+height,(.68+height)*1.12)
    matrix.rotation.set(.061*Math.cos(i),a,.06*Math.sin(i));matrix.updateMatrix()
    forest.setMatrixAt(i,matrix.matrix)
    forest.setColorAt(i,new T.Color(.003,.019,.029).multiplyScalar(.36+k*.65+.28*Math.sin(i)))
  }
  group.add(forest)
  scene.add(group)
  return lake
}

// Apply a short, bounded shutter in the output pass, before drawing the
// interactive markers. A stationary camera always costs one sample.
export function finishPass(composer,camera,field,time){
  const pass=new OutputPass()
  const velocity=new T.Vector3(),prev=new T.Vector3(),current=new T.Vector3()
  let initialized=false
  pass.uniforms.shutter={value:velocity}
  pass.material.fragmentShader='precision highp float; uniform vec3 shutter;\n'+pass.material.fragmentShader.replace(
    'gl_FragColor = texture2D( tDiffuse, vUv );',`
      vec2 offset=vUv-.5;
      vec2 drift=shutter.xy+offset*shutter.z;
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      if(dot(drift,drift)>.00000008){
        c=(c*2.+texture2D(tDiffuse,vUv+drift).rgb+texture2D(tDiffuse,vUv-drift).rgb+
            texture2D(tDiffuse,vUv+drift*.5).rgb+texture2D(tDiffuse,vUv-drift*.5).rgb)/6.;
      }
      c*=vec3(1.04,1.015,.985)*(1.08-.56*dot(offset,offset));
      c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.06);
      // Shoulder keeps the emissive filaments colored under bloom.
      c=max(vec3(0.),c);
      gl_FragColor=vec4(c/(1.+.34*c),1.);
    `)
  if(camera)valleyFog(pass,composer,camera,field,time)
  composer.addPass(pass)
  return (angle,pitch,radius,freeze)=>{
    velocity.set(angle,pitch,Math.log(radius))
    current.copy(velocity)
    velocity.sub(prev).multiplyScalar(.13).clampLength(0,.004)
    if(!initialized||freeze)velocity.setScalar(0)
    prev.copy(current);initialized=true
  }
}
