// The procedural tree is seeded. Reuse the farthest-point order only when
// the ordered bud positions still match, to the precision sent to WebGL.
export function layoutKey(buds){
  const bits=new Uint32Array(3)
  const point=new Float32Array(bits.buffer)
  let key=buds.length
  for(const {p} of buds){
    point[0]=p.x;point[1]=p.y;point[2]=p.z
    for(let i=0;i<3;i++)key=Math.imul(key^bits[i],16777619)
  }
  return key>>>0
}

// Stable by field priority without sorting thousands of partial matches.
export function searchTips(tips,term){
  if(!term)return tips
  const buckets=[]
  for(const tip of tips){
    const fields=tip.record.fields
    for(let i=0;i<fields.length;i++){
      if(!fields[i].includes(term))continue
      const rank=fields[0]===term?0:i+1
      ;(buckets[rank]??=[]).push(tip)
      break
    }
  }
  const matches=[]
  for(const bucket of buckets)if(bucket)matches.push(...bucket)
  return matches
}
