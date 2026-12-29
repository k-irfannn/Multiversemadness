import {Vector3} from 'three'

// Each ring strip occupies a contiguous index range at both detail levels.
// Do the broad phase on whole limbs, then test the original triangles.
// Keep the distance in world units even when the growing tree is nonuniform.
export function createBranchPicker(){
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
  return function pick(cells,localRay,worldRay,matrixWorld,near,far){
    let closest=Infinity
    for(const cell of cells){
      if(!localRay.intersectsBox(cell.bounds))continue
      const geometry=cell.mesh.geometry
      const index=geometry.index.array,positions=geometry.attributes.position
      const fine=geometry===cell.high
      for(const limb of cell.limbs){
        if(!localRay.intersectsBox(limb.bounds))continue
        const start=fine?limb.fineStart:limb.coarseStart
        const end=fine?limb.fineEnd:limb.coarseEnd
        for(let i=start;i<end;i+=3){
          a.fromBufferAttribute(positions,index[i])
          b.fromBufferAttribute(positions,index[i+1])
          c.fromBufferAttribute(positions,index[i+2])
          if(!localRay.intersectTriangle(a,b,c,false,hit))continue
          const distance=worldRay.origin.distanceTo(hit.applyMatrix4(matrixWorld))
          if(distance>=near&&distance<=far&&distance<closest)closest=distance
        }
      }
    }
    return closest
  }
}
