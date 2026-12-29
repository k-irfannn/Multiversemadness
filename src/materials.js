import * as T from 'three'

// Linear sRGB reflectances from physicallybased.info. Surface wear is
// applied separately so the clean metal retains its measured response.
export const brassReflectance=new T.Color(.910,.778,.423)
export const goldReflectance=new T.Color(1.059,.773,.307)

export function loadSurfaces(renderer,redraw){
  const loader=new T.TextureLoader()
  const anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy())
  const urls=import.meta.glob('./pbr/*.webp',{eager:true,query:'?url',import:'default'})
  function map(asset,layer){
    const url=urls[`./pbr/${asset}-${layer}.webp`]
    const texture=loader.load(url,redraw)
    texture.colorSpace=layer==='color'?T.SRGBColorSpace:T.NoColorSpace
    texture.anisotropy=anisotropy
    if(asset!=='leaf')texture.wrapS=texture.wrapT=T.RepeatWrapping
    return texture
  }
  const result={}
  for(const name of ['bark','moss','rock','leaf']){
    const set=result[name]={color:map(name,'color'),normal:map(name,'normal')}
    if(name!=='leaf')set.surface=map(name,'surface')
  }
  return result
}

// UV endpoints need separate coordinates but identical shading normals.
export function joinRingNormals(attribute,seams){
  const n=new T.Vector3(),m=new T.Vector3()
  for(let i=0;i<seams.length;i+=2){
    const a=seams[i],b=seams[i+1]
    n.fromBufferAttribute(attribute,a).add(m.fromBufferAttribute(attribute,b)).normalize()
    attribute.setXYZ(a,n.x,n.y,n.z)
    attribute.setXYZ(b,n.x,n.y,n.z)
  }
}
