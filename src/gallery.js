import {posters,cast,covers} from './media.json'

const assets=import.meta.glob('./art/*',{eager:true,query:'?url',import:'default'})
const viewer=document.getElementById('viewer')
const large=viewer.querySelector('img')
viewer.querySelector('button').onclick=()=>viewer.close()
viewer.onclick=e=>{if(e.target===viewer)viewer.close()}
viewer.onclose=()=>large.removeAttribute('src')
viewer.onkeydown=e=>e.stopPropagation()

function image(parent,entry,label,kind){
  let [file,source,credit,backup]=entry
  const button=document.createElement('button')
  button.className=kind
  button.type='button'
  button.title='Enlarge '+label
  button.setAttribute('aria-label',button.title)
  const img=new Image()
  img.alt=label
  img.decoding='async'
  img.referrerPolicy='no-referrer'
  img.onerror=()=>{
    if(kind==='portrait'){button.remove();return}
    if(backup){
      const [path,id]=backup
      backup=null
      source='https://www.marvel.com/comics/issue/'+id
      credit='Data provided by Marvel. © 2017 MARVEL'
      img.src='https://cdn.marvel.com/u/prod/marvel/i/mg/'+path.replace(/\.jpg$/, '/portrait_uncanny.jpg')
      return
    }
    const link=document.createElement('a')
    link.href=source
    link.target='_blank'
    link.rel='noopener noreferrer'
    link.textContent='Cover unavailable · Look up this issue ↗'
    button.replaceWith(link)
  }
  img.src=assets['./art/'+file]||file
  button.append(img)
  button.onclick=()=>{
    if(!img.naturalWidth)return
    large.src=img.src
    large.alt=label
    viewer.querySelector('strong').textContent=label
    const link=viewer.querySelector('a')
    link.href=source
    link.textContent=credit+' ↗'
    viewer.showModal()
  }
  parent.append(button)
}

export function artwork(panel,{first,show}){
  if(show){
    const entry=posters[show.source]
    if(entry)image(panel,entry,first+' · '+show.year,'art poster')
  }else if(covers[first]){
    const [slug,file,backup]=covers[first]
    const url='https://static.wikia.nocookie.net/marveldatabase/images/'+slug
    const page='https://marvel.fandom.com/wiki/'+slug.split('/').pop().replace(/\.jpg$/,'')
    image(panel,[file||url+'/revision/latest/scale-to-width-down/420',page,'Marvel Database',backup],first,'art cover')
  }
}

export function portrait(parent,actor,thumbnail=false){
  if(thumbnail){
    const entry=cast[actor]
    if(entry){
      const img=new Image()
      img.alt=''
      img.decoding='async'
      img.loading='lazy'
      img.src=assets['./art/'+entry[0]]
      parent.append(img)
    }else{
      const badge=document.createElement('b')
      badge.textContent=actor.split(' ').map(word=>word[0]).join('').slice(0,2)
      parent.append(badge)
    }
    return
  }
  if(cast[actor])image(parent,cast[actor],actor,'portrait')
}
