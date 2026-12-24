import people from './people.json'
import {portrait} from './gallery.js'
import './performer.css'

const dialog=document.createElement('dialog')
dialog.id='performer'
dialog.setAttribute('aria-labelledby','actorName')
document.body.append(dialog)
dialog.onkeydown=e=>e.stopPropagation()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
function add(parent,tag,text='',cls=''){
  const node=document.createElement(tag)
  node.textContent=text
  if(cls)node.className=cls
  parent.append(node)
  return node
}
function link(parent,text,url){
  const a=add(parent,'a',text)
  a.href=url
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
function key(title,year){
  return year+title.toLowerCase().replace(/ \((?:\d{4} )?film\)$/,'').replace(/[^a-z0-9]/g,'')
}

// Films in a continuing series can lead to its atlas entry even if they
// are not that world's first appearance. Keep those links distinct.
const series=new Map()
function connect(id,entries){
  for(const entry of entries.split('|'))series.set(key(entry.slice(5),entry.slice(0,4)),id)
}
connect('199999','2008 Iron Man|2008 The Incredible Hulk|2010 Iron Man 2|2011 Thor|2011 Captain America: The First Avenger|2012 The Avengers|2013 Iron Man 3|2013 Thor: The Dark World|2014 Captain America: The Winter Soldier|2014 Guardians of the Galaxy|2015 Avengers: Age of Ultron|2015 Ant-Man|2016 Captain America: Civil War|2016 Doctor Strange|2017 Guardians of the Galaxy Vol. 2|2017 Spider-Man: Homecoming|2017 Thor: Ragnarok|2018 Black Panther|2018 Avengers: Infinity War|2018 Ant-Man and the Wasp|2019 Captain Marvel|2019 Avengers: Endgame|2019 Spider-Man: Far From Home|2021 Black Widow|2021 Shang-Chi and the Legend of the Ten Rings|2021 Eternals|2021 Spider-Man: No Way Home|2022 Doctor Strange in the Multiverse of Madness|2022 Thor: Love and Thunder|2022 Black Panther: Wakanda Forever|2023 Ant-Man and the Wasp: Quantumania|2023 Guardians of the Galaxy Vol. 3|2023 The Marvels|2025 Captain America: Brave New World|2025 Thunderbolts*')
connect('96283','2004 Spider-Man 2|2007 Spider-Man 3')
connect('120703','2014 The Amazing Spider-Man 2')
connect('121698','2007 Fantastic Four: Rise of the Silver Surfer')
connect('41578','2003 X2|2006 X-Men: The Last Stand|2009 X-Men Origins: Wolverine|2011 X-Men: First Class|2013 The Wolverine')
connect('10005','2016 X-Men: Apocalypse|2016 Deadpool|2018 Deadpool 2|2019 Dark Phoenix|2024 Deadpool & Wolverine')
connect('26320','2002 Blade II|2004 Blade: Trinity')
connect('12933','2002 Men in Black II')
connect('121347','2011 Ghost Rider: Spirit of Vengeance')
connect('701306','2005 Elektra')
connect('14133','2017 Kingsman: The Golden Circle')

const catalogs=new WeakMap()
function filmography(actor,tips){
  let cache=catalogs.get(tips)
  if(!cache){
    cache={screen:tips.filter(t=>t.record.show),byActor:new Map()}
    catalogs.set(tips,cache)
  }
  if(cache.byActor.has(actor))return cache.byActor.get(actor)
  const films=new Map(people[actor].films.map(([title,year,id,role])=>[key(title,year),{title,year,id,role,branches:[]}]))
  const worlds=new Map()
  for(const tip of cache.screen){
    const {first,show,name}=tip.record
    if(!show)continue
    worlds.set(name.slice(6),tip)
    const k=key(first,show.year)
    const role=show.cast[actor]
    if(!role&&!films.has(k))continue
    const film=films.get(k)||{title:first,year:show.year,branches:[]}
    if(role)film.role=role
    film.source=show.source
    film.format=show.format
    film.branches.push(tip)
    films.set(k,film)
  }
  for(const [k,film] of films){
    const world=worlds.get(series.get(k))
    if(world&&!film.branches.includes(world))film.related=world
  }
  const sorted=[...films.values()].sort((a,b)=>b.year-a.year||a.title.localeCompare(b.title))
  cache.byActor.set(actor,sorted)
  return sorted
}

export function openPerformer(actor,current,tips,select){
  const person=people[actor]
  const films=filmography(actor,tips)
  const worlds=new Map()
  function index(tip,film){
    if(!worlds.has(tip))worlds.set(tip,[])
    worlds.get(tip).push(film)
  }
  for(const film of films){
    for(const tip of film.branches)index(tip,film)
    if(film.related)index(film.related,film)
  }
  dialog.replaceChildren()
  const wrap=add(dialog,'div','','actorWrap')
  const header=add(wrap,'header')
  const back=add(header,'button','‹  '+current.record.label)
  back.onclick=()=>dialog.close()
  const close=add(header,'button','×')
  close.setAttribute('aria-label','Close cast profile')
  close.onclick=back.onclick
  const hero=add(wrap,'section','','actorHero')
  portrait(hero,actor)
  const text=add(hero,'div')
  add(text,'h2',actor).id='actorName'
  const bio=[person.about,person.born&&'Born '+person.born,person.place].filter(Boolean)
  if(bio.length)add(text,'div',bio.join(' · '))
  add(text,'strong',current.record.show.cast[actor]+' · '+current.record.first)
  if(person.award)add(text,'small','✦  '+person.award,'distinction')
  const sources=add(text,'div','','actorLinks')
  if(person.id)link(sources,'Wikidata ↗','https://www.wikidata.org/wiki/'+person.id)
  if(person.page)link(sources,'Biography ↗',person.page)
  if(person.imdb)link(sources,'IMDb ↗','https://www.imdb.com/name/'+person.imdb+'/')
  const body=add(wrap,'div','','actorBody')
  const left=add(body,'section')
  add(left,'h3','Linked universes · '+worlds.size)
  add(left,'p','Explore worlds from these productions. A cast credit can link to worlds where the character doesn’t appear.')
  const jumps=add(left,'div','','actorJumps')
  function jump(parent,tip){
    const btn=add(parent,'button')
    add(btn,'span',tip.record.label)
    btn.onclick=()=>{dialog.close();select(tip)}
    return btn
  }
  const order=[...worlds].sort(([a,af],[b,bf])=>
    Number(b===current)-Number(a===current)||bf.length-af.length||Number(b.record.show.first===current.record.first)-Number(a.record.show.first===current.record.first))
  for(const [tip,entries] of order){
    const b=jump(jumps,tip)
    if(tip===current)b.setAttribute('aria-current','location')
    const label=entries.length>1?entries.length+' credits · '+tip.record.details:entries[0].title
    add(b,'small',label)
    b.title=tip.record.details
  }
  const right=add(body,'section')
  add(right,'h3','Screen credits · '+films.length)
  const filter=add(right,'input')
  filter.type='search'
  filter.id='filmFilter'
  filter.placeholder='Filter by title, year or role'
  filter.setAttribute('aria-label',filter.placeholder)
  const list=add(right,'div','','actorFilms')
  list.id='filmList'
  const rows=films.map(film=>{
      const {year,title,id,role,branches,related}=film
      const row=add(list,'article')
      add(row,'time',year)
      const data=add(row,'div')
      link(data,title,film.source||'https://www.wikidata.org/wiki/'+id)
      if(role)add(data,'small',role)
      if(related)jump(data,related)
      if(branches.length>5){
        const group=add(data,'details')
        add(group,'summary',branches.length+' linked branches')
        for(const tip of branches)jump(group,tip)
      }else for(const tip of branches)jump(data,tip)
      return {row,search:[title,year,role].join(' ').toLowerCase()}
  })
  const empty=add(list,'p','No matching credits')
  function draw(){
    const term=filter.value.trim().toLowerCase()
    let any=false
    for(const {row,search} of rows){
      const show=search.includes(term)
      if(row.hidden===show)row.hidden=!show
      any||=show
    }
    empty.hidden=any
    list.scrollTop=0
  }
  filter.oninput=draw
  draw()
  add(wrap,'footer','Film and voice credits from Wikidata and the tree’s cast lists. Coverage varies by performer.')
  dialog.showModal()
  dialog.scrollTop=0
}
