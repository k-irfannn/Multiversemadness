import {openPerformer} from './performer.js'
import {artwork,portrait} from './gallery.js'
import productions from './screen.json'

const screen=new Map()
for(const production of productions){
  for(const [id,scene] of Object.entries(production.scenes)){
    screen.set('Earth-'+id,{...production,scene})
  }
}

export function recordFor(name,first,details){
  const match=screen.get(name)
  const show=match?.first===first?match:null
  const issue=first.match(/^(.+?) #(\d+[A-Za-z]?)$/)
  const keywords=show?[show.year,show.format,'on screen',...Object.entries(show.cast).flat()]:[]
  return {name,first,details,show,series:issue?.[1],fields:[name,first,...keywords,details].map(value=>String(value).toLowerCase())}
}

function append(parent,tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}

const counterparts=[
  ['616Prime Marvel Universe','199999'],['41578','10005'],['96283','120703'],
  ['121698','15866','828','94000'],['41633','66345'],['838','199999'],
  ['1130','365','353'],['42','616B'],['3488','60808'],['400083','400005'],
  ['58732','58627','47281'],['600001','600043','697064'],['12933','21514']
].map(group=>group.map(id=>'Earth-'+id))

export function renderAppearance(panel,current,tips,select){
  const {name,show,first,details,series}=current.record
  artwork(panel,current.record)
  if(show){
    append(panel,'small',show.format+' · '+show.year)
    append(panel,'div',show.scene)
    append(panel,'small',show.format==='Animation'?'Selected voice cast':'Selected cast')
    const list=append(panel,'div','')
    list.className='castRows'
    for(const [actor,role] of Object.entries(show.cast)){
      const row=append(list,'button','')
      row.className='castRow'
      portrait(row,actor,true)
      append(row,'strong',actor)
      append(row,'span',role)
      row.onclick=()=>openPerformer(actor,current,tips,select)
    }
    const link=append(panel,'a','Production source ↗')
    link.href=show.source
    link.target='_blank'
    link.rel='noopener noreferrer'
  }
  function links(label,items){
    if(!items.length)return
    append(panel,'small',label)
    const strip=append(panel,'div','')
    for(const tip of items.slice(0,6)){
      const button=append(strip,'button',tip.record.name)
      button.title=tip.record.first+' · '+tip.record.details
      button.onclick=()=>select(tip)
    }
  }
  const others=tips.filter(t=>t!==current)
  const ids=new Set(details.match(/\bEarth-[\w-]+/gi)?.map(s=>s.toLowerCase()))
  const related=counterparts.filter(g=>g.includes(name)).flat()
  links('Referenced worlds',others.filter(({record:r})=>ids.has(r.name.split(' ')[0].toLowerCase())))
  links('Related stories',others.filter(t=>related.includes(t.record.name)))
  if(show||series){
    links(show?'In this production':'In this issue',others.filter(({record:r})=>
      r.first===first&&(!show||r.show?.source===show.source)))
  }
  if(series)links('From the same series',others.filter(({record:r})=>r.series===series&&r.first!==first))
}
