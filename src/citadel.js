import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {brassReflectance} from './materials.js'
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// A fractured observatory floor at the waterline. Independent random
// stream so adding masonry cannot change the assignment of universes.
export function citadel(scene,field,rock){
  let seed=9381
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const {sin,cos,PI}=Math,tau=2*PI
  const basalt=[],inlay=[]
  const stone=new T.MeshStandardMaterial({
    color:0xb5bdd8,roughness:1,metalness:0,side:T.DoubleSide,
    map:rock.color,normalMap:rock.normal,roughnessMap:rock.surface,aoMap:rock.surface,
    normalScale:new T.Vector2(.45,.45)
  })
  stone.onBeforeCompile=s=>{
    s.uniforms.field={value:field}
    s.vertexShader='varying float elevation;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n elevation=position.y;')
    s.fragmentShader='varying float elevation; uniform sampler2D field;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 strata=texture2D(roughnessMap,vMapUv).rgb;
      float seam=texture2D(field,vMapUv*.22+.008*strata.b).g;
      float kintsugi=1.-smoothstep(.0003,.003+min(.006,fwidth(seam)*.45),abs(seam-.615));
      kintsugi*=.63*(1.-smoothstep(.005,.026,fwidth(seam)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.26,.071),kintsugi);
    `).replace('#include <roughnessmap_fragment>',`
      float wet=1.-smoothstep(-.27,-.085,elevation+.095*(strata.b-.6));
      float roughnessFactor=clamp(.24+strata.g*.78-.35*wet,.33,.97);
      diffuseColor.rgb*=1.-.38*wet;
    `).replace('#include <emissivemap_fragment>',`
      totalEmissiveRadiance+=vec3(.08,.052,.019)*kintsugi;
    `)
  }
  const brass=new T.MeshStandardMaterial({color:brassReflectance,metalness:.86,roughness:.49,
    bumpMap:field,bumpScale:.0009})
  function block(x,y,z,w,h,d,a,tilt=0,metal=false){
    const g=new RoundedBoxGeometry(w,h,d,1,Math.min(.027,w*.09,h*.09,d*.09))
    g.rotateZ(tilt);g.rotateY(-a);g.translate(x,y,z)
    ;(metal?inlay:basalt).push(g.index?g.toNonIndexed():g)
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
    // A common world scale prevents the rock grain from stretching
    // across tall piers or collapsing on the vertical slab edges.
    const {position,normal,uv}=mesh.geometry.attributes
    for(let i=0;i<position.count;i+=3){
      const sum=axis=>Math.abs(axis(i)+axis(i+1)+axis(i+2))
      const nx=sum(j=>normal.getX(j)),ny=sum(j=>normal.getY(j)),nz=sum(j=>normal.getZ(j))
      for(let j=i;j<i+3;j++){
        const x=position.getX(j),y=position.getY(j),z=position.getZ(j)
        if(ny>nx&&ny>nz)uv.setXY(j,x*.73,z*.73)
        else uv.setXY(j,(nx>nz?z:x)*.73,y*.73)
      }
    }
    mesh.castShadow=mesh.receiveShadow=true
    scene.add(mesh)
    for(const g of parts)g.dispose()
  }
  const rubble=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({
    color:0x9994ad,roughness:1,map:rock.color,normalMap:rock.normal,roughnessMap:rock.surface}),280)
  const o=new T.Object3D()
  for(let i=0;i<rubble.count;i++){
    const tile=tiles[Math.floor(rand()*tiles.length)]
    const a=tile.a+(.12+.76*rand())*(tile.b-tile.a),r=tile.r-.12-.68*rand()
    // Small chips at the entrance, larger broken blocks at the rim.
    const size=.018+.22*rand()**3
    const s=Math.abs(r*cos(a))<.85&&r*sin(a)>0?size*.23:size
    o.position.set(r*cos(a),tile.y+.08*s,r*sin(a))
    o.scale.set(s,s*(.45+rand()*1.33),s*.78)
    o.rotation.set(rand()*6,rand()*5,a)
    o.updateMatrix();rubble.setMatrixAt(i,o.matrix)
  }
  rubble.castShadow=rubble.receiveShadow=true
  scene.add(rubble)
}
