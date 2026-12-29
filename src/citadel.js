import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// A fractured observatory floor at the waterline. Independent random
// stream so adding masonry cannot change the assignment of universes.
export function citadel(scene,field){
  let seed=9381
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const {sin,cos,PI}=Math,tau=2*PI
  const basalt=[],inlay=[]
  const stone=new T.MeshStandardMaterial({color:0x4a4756,roughness:.68,metalness:.18,side:T.DoubleSide,
    bumpMap:field,bumpScale:.024})
  stone.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 ruin;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nruin=position;')
    s.fragmentShader='varying vec3 ruin;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=ruin.xz+ruin.y*vec2(.57,.92);
      vec3 strata=texture2D(bumpMap,p*.68).rgb;
      float seam=texture2D(bumpMap,p*.19+.024*strata.b).g;
      diffuseColor.rgb*=.24+.73*strata.r+.39*strata.b;
      float kintsugi=(1.-smoothstep(.001,.006,abs(seam-.557)))*(1.-smoothstep(.01,.082,fwidth(seam)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.26,.071),kintsugi);
    `).replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=vec3(.08,.052,.019)*kintsugi;
    `)
  }
  const brass=new T.MeshStandardMaterial({color:0xb99b54,metalness:.62,roughness:.42,emissive:0x52391d})
  function block(x,y,z,w,h,d,a,tilt=0,metal=false){
    const g=new T.BoxGeometry(w,h,d)
    g.rotateZ(tilt);g.rotateY(-a);g.translate(x,y,z)
    ;(metal?inlay:basalt).push(g.toNonIndexed())
  }
  function slab(inner,outer,start,end,y,depth,metal=false){
    const p=[],uv=[]
    const v=(r,a,h)=>[r*cos(a),h,r*sin(a)]
    function quad(a,b,c,d){
      for(const point of [a,b,c,a,c,d]){
        p.push(...point);uv.push(point[0]+point[1],point[2]+point[1])
      }
    }
    for(let j=0;j<5;j++){
      const a=start+(end-start)*j/5,b=start+(end-start)*(j+1)/5
      const A=v(inner,a,y),B=v(inner,b,y),C=v(outer,b,y),D=v(outer,a,y)
      const E=v(inner,a,y-depth),F=v(inner,b,y-depth),G=v(outer,b,y-depth),H=v(outer,a,y-depth)
      quad(A,B,C,D);quad(E,H,G,F);quad(D,C,G,H);quad(A,E,F,B)
      if(j===0)quad(A,D,H,E)
      if(j===4)quad(B,F,G,C)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.computeVertexNormals()
    ;(metal?inlay:basalt).push(g)
  }
  const tiles=[]
  for(let k=0;k<5;k++){
    const n=8+k*7
    for(let i=0;i<n;i++){
      const a=tau*i/n+k*1.16,b=a+tau/n
      if(k>=3&&rand()<(k===4?.42:.15))continue
      const y=-.037-.007*k-(k>=3?.22*rand():.009*rand())
      const r=(k+1)*1.19-(k>2?.26*rand():.007)
      slab(k*1.19+.001,r,a,b-.004,y,.38+rand()*1.21)
      if(k>=2)tiles.push({a,b,r,y})
      for(const inset of [.061,.127])slab(r-inset,r-inset+.022,a,b-.004,y+.004,.01,true)
      block((r-.24)*cos(a+.026),y+.005,(r-.24)*sin(a+.026),.36,.009,.019,a+.026,0,true)
    }
  }
  // Broken fluted piers, capped with fragments of their original arches.
  for(let i=0;i<19;i++){
    const a=tau*i/19,r=4.73+.78*rand()
    if(sin(a)>.21||rand()<.22)continue
    const x=r*cos(a),z=r*sin(a),h=.59+rand()*2.66
    block(x,-.21,z,.92,.79,.92,a)
    block(x,h*.5-.04,z,.54,h,.58,a)
    for(let j=0;j<8;j++){
      const q=a+j*PI/4
      block(x+.321*cos(q),h/2,z+.321*sin(q),.083,h+.38*rand(),.093,q)
    }
    for(const y of [.21,h-.13])block(x,y,z,.79,.12,.78,a,0,true)
    block(x,h,z,.85,.21,.95,a,.081)
    if(h>1.8)for(let j=0;j<4;j++){
      const t=.13+j*.251,d=.99*(1-cos(t))
      block(x-d*sin(a),h+.16+.99*sin(t),z+d*cos(a),.39,.31,.49,a+PI/2,-t)
    }
  }
  for(const [parts,mat] of [[basalt,stone],[inlay,brass]]){
    const mesh=new T.Mesh(mergeGeometries(parts),mat)
    mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
    for(const g of parts)g.dispose()
  }
  const rubble=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({
    color:0x292638,roughness:.83,emissive:0x080817}),280)
  const o=new T.Object3D()
  for(let i=0;i<rubble.count;i++){
    const tile=tiles[Math.floor(rand()*tiles.length)]
    const a=tile.a+(.12+.76*rand())*(tile.b-tile.a),r=tile.r-.12-.68*rand()
    const s=.018+.22*rand()**3
    o.position.set(r*cos(a),tile.y+.08*s,r*sin(a))
    o.scale.set(s,s*(.45+rand()*1.33),s*.78)
    o.rotation.set(rand()*6,rand()*5,a)
    o.updateMatrix();rubble.setMatrixAt(i,o.matrix)
  }
  scene.add(rubble)
}
