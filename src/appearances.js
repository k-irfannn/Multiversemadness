import {universeIdentity} from './atlasIndex.js'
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
  return {name,...universeIdentity(name),first,details,show,series:issue?.[1],fields:[name,first,...keywords,details].map(value=>String(value).toLowerCase())}
}

function append(parent,tag,text){
  const node=document.createElement(tag)
  node.textContent=text
  parent.append(node)
  return node
}

export function renderAppearance(panel,current,tips,select,production,sameSeries,sameIssue,bindPreview){
  const {show}=current.record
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
  function links(label,items,kind){
    if(!items.length)return
    append(panel,'small',label).className=kind
    const strip=append(panel,'div','')
    strip.className='connections '+kind
    for(const tip of items){
      const button=append(strip,'button',tip.record.label)
      button.title=tip.record.first+' · '+tip.record.details
      bindPreview(button,tip)
      button.onclick=()=>select(tip)
    }
  }
  links('In this production',production,'production')
  links('In this issue',sameIssue,'issue')
  links('From the same series',sameSeries,'series')
}
