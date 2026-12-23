import text from './loki.txt?raw'
import './profile.css'

const profile=document.getElementById('profile')
const story=document.getElementById('story')
const chapter=document.getElementById('chapter')
const sections=text.trim().replaceAll('\r','').split(/^={10,}\n(.+)\n={10,}$/m)
function add(parent,tag,label){
  const node=document.createElement(tag)
  if(label)node.textContent=label
  parent.append(node)
  return node
}
function field(parent,key,value){
  const row=add(parent,'div')
  add(row,'dt',key)
  return add(row,'dd',value)
}
function section(title){
  const part=add(story,'section')
  add(part,'h3',title)
  const option=add(chapter,'option',title)
  option.value=chapter.options.length-1
  return part
}
const [title,,...fields]=sections[0].trim().split('\n')
const facts=add(section(title),'dl')
let items
for(const line of fields){
  if(line.startsWith('- '))add(items,'li',line.slice(2))
  else{
    const split=line.indexOf(':')
    const value=line.slice(split+1).trim()
    const cell=field(facts,line.slice(0,split),value)
    if(!value)items=add(cell,'ul')
  }
}
const labels=['Biography','Powers and abilities','Equipment & weapons','Key relationships','Major appearances']
for(let i=1;i<sections.length;i+=2){
  const part=section(labels[(i-1)/2]||sections[i])
  const body=sections[i+1].trim()
  if(sections[i]==='BIOGRAPHY'){
    for(const unit of body.split(/\n\n/)){
      const [heading,paragraph]=unit.split(/\n-{10,}\n/)
      if(paragraph)add(part,'h4',heading)
      add(part,'p',(paragraph||heading).replaceAll('\n',' '))
    }
  }else{
    for(const group of body.split(/\n\n/)){
      const [header,...rows]=group.split(/^- /m)
      if(header.trim())add(part,'h4',header.trim())
      const list=add(part,'ul')
      for(const row of rows){
        const item=add(list,'li'),line=row.trim().replaceAll('\n',' ')
        const split=line.indexOf(': ')
        if(split<0)item.textContent=line
        else{
          add(item,'strong',line.slice(0,split))
          item.append(' — '+line.slice(split+2))
        }
      }
    }
  }
}
chapter.onchange=()=>{story.scrollTop=story.children[chapter.selectedIndex].offsetTop}
story.onscroll=()=>{
  let selected=0
  for(const part of story.children)if(part.offsetTop<=story.scrollTop+10)selected++
  chapter.selectedIndex=story.scrollHeight-story.clientHeight-story.scrollTop<2?story.children.length-1:Math.max(0,selected-1)
}
export function setProfile(open){
  profile.hidden=!open
  document.body.classList.toggle('reading',open)
  document.getElementById('throne').setAttribute('aria-expanded',String(open))
  if(open){story.scrollTop=0;chapter.selectedIndex=0;story.focus({preventScroll:true})}
}
export function frameProfile(camera,framing=0){
  if(profile.hidden){
    // On a phone keep the branch in the open space above the details sheet.
    if(framing){
      const dx=innerWidth>910?-Math.min(200,innerWidth*.18)*framing:0
      const dy=innerWidth<=910?innerHeight*.225*framing:0
      camera.setViewOffset(innerWidth,innerHeight,dx,dy,innerWidth,innerHeight)
    }else if(camera.view?.enabled)camera.clearViewOffset()
    return
  }
  const mobile=matchMedia('(max-width: 800px)').matches
  const dx=mobile?0:(profile.offsetWidth+16)/2
  const dy=mobile?(profile.offsetHeight+40)/2:0
  camera.setViewOffset(innerWidth,innerHeight,dx,dy,innerWidth,innerHeight)
}
