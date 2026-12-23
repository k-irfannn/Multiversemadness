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

// Screen records for a single production can be split over multiple
// catalog entries. Preserve catalog order and keep separate episodes apart.
export function indexProductions(tips){
  const groups=new Map(),membership=new Map()
  for(const tip of tips){
    const {show,first}=tip.record
    if(!show)continue
    const key=JSON.stringify([first,show.source])
    if(!groups.has(key))groups.set(key,[])
    const group=groups.get(key)
    group.push(tip)
    membership.set(tip,group)
  }
  return tip=>membership.get(tip)?.filter(peer=>peer!==tip)??[]
}

export function indexSeries(tips){
  const groups=new Map()
  for(const tip of tips){
    const {series}=tip.record
    if(!series)continue
    if(!groups.has(series))groups.set(series,[])
    groups.get(series).push(tip)
  }
  return ({record:{series,first}})=>groups.get(series)?.filter(t=>t.record.first!==first)??[]
}

export function indexIssues(tips){
  const issues=new Map()
  for(const tip of tips){
    const {series,first,show}=tip.record
    if(!series||show)continue
    if(!issues.has(first))issues.set(first,[])
    issues.get(first).push(tip)
  }
  return tip=>tip.record.series&&!tip.record.show
    ? issues.get(tip.record.first)?.filter(peer=>peer!==tip)??[]
    : []
}

// Zero is an ordinary star. Later groups override less specific links.
export function markConnections(data,linked,series,issue,production){
  data.fill(0)
  for(const tip of linked)data[tip.slot]=1
  for(const tip of series)data[tip.slot]=2
  for(const tip of issue)data[tip.slot]=3
  for(const tip of production)data[tip.slot]=4
}
