import * as T from 'three'
import {Sky} from 'three/examples/jsm/objects/Sky.js'

// Low evening light shared by the skydome, water, canopy and valley.
export const sunward=new T.Vector3(-.53,.27,-1).normalize()

export function eveningSky(panorama){
  const sky=new Sky()
  sky.scale.setScalar(205)
  const m=sky.material,u=m.uniforms
  u.sunPosition.value.copy(sunward).multiplyScalar(400000)
  u.turbidity.value=5
  u.rayleigh.value=2.7
  u.mieCoefficient.value=.008
  u.mieDirectionalG.value=.84
  u.clouds={value:panorama}
  // Retain the nebula as a layer of clouds attenuating the daylight.
  m.fragmentShader='uniform sampler2D clouds;\n'+m.fragmentShader.replace(
    'gl_FragColor = vec4( retColor, 1.0 );',`
    vec3 nebula=texture2D(clouds,vec2(uv.x*2.,clamp((.5-uv.y)*1.55+.419,0.,1.))).rgb;
    float gap=clamp(.22+nebula.g*4.,.24,1.);
    float silver=pow(max(0.,cosTheta),16.);
    vec3 veil=vec3(.028,.085,.146)+vec3(.317,.194,.08)*silver;
    vec3 exposed=retColor*veil*gap;
    vec3 dusk=exposed/(1.+exposed*3.4)+nebula*(.47+silver*.68);
    dusk+=vec3(1.5,1.04,.62)*smoothstep(.99982,.99995,cosTheta)*gap;
    gl_FragColor=vec4(dusk,1.);`)
  return sky
}

// Integrate density in world space up to the first opaque surface. Sampling
// along the ray keeps fog in place as the camera moves through the basin.
export function valleyFog(pass,composer,camera,field,time){
  for(const target of [composer.renderTarget1,composer.renderTarget2]){
    target.depthTexture=new T.DepthTexture(target.width,target.height)
  }
  Object.assign(pass.uniforms,{
    zScene:{value:null},terrainNoise:{value:field},fogTime:time,
    eyeWorld:{value:camera.matrixWorld},unproject:{value:camera.projectionMatrixInverse},
    sunward:{value:sunward}
  })
  const render=pass.render
  pass.render=function(renderer,write,read,...rest){
    this.uniforms.zScene.value=read.depthTexture
    render.call(this,renderer,write,read,...rest)
  }
  pass.material.fragmentShader=`
    precision highp float;
    uniform mat4 eyeWorld,unproject;
    uniform sampler2D zScene,terrainNoise;
    uniform vec3 sunward;
    uniform float fogTime;
    vec3 mist(vec3 sceneColor, vec2 uv){
      float z=texture2D(zScene,uv).r;
      vec4 local=unproject*vec4(vec3(uv,z)*2.-1.,1.);
      vec3 ray=mat3(eyeWorld)*local.xyz/local.w;
      vec3 origin=eyeWorld[3].xyz;
      float len=length(ray);
      if(len<1.)return sceneColor;
      ray/=len;
      float stepSize=min(len,74.)/10.;
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec3 p=origin+ray*stepSize*jitter;
      float transmission=1.;
      vec3 scatter=vec3(0.);
      float forward=pow(max(0.,dot(sunward,ray)),9.);
      vec3 sky=vec3(.045,.126,.173)+forward*vec3(.196,.148,.077);
      for(int i=0;i<10;i++){
        vec2 q=vec2(p.x+.38*p.y,p.z-.91*p.y);
        float fog=texture2D(terrainNoise,q*.029+vec2(fogTime*.0014,0.),1.).g;
        float tuft=texture2D(terrainNoise,q*.083+vec2(.06*p.y,-fogTime*.002),1.).g;
        float bank=smoothstep(.31,.8,fog+.49*tuft-.21);
        float farField=smoothstep(6.,32.,length(p.xz));
        float height=exp(-abs(p.y-.56)*.56);
        float density=(.001+height*(.004+.062*bank))*(.12+farField);
        density+=.009*farField*bank*exp(-max(p.y,0.)*.1);
        float absorbed=1.-exp(-density*stepSize);
        scatter+=transmission*absorbed*sky*(.69+.58*fog);
        transmission*=1.-absorbed;
        p+=ray*stepSize;
      }
      return sceneColor*transmission+scatter;
    }\n`+pass.material.fragmentShader.replace('c*=vec3(1.04','c=mist(c,vUv); c*=vec3(1.04')
}
