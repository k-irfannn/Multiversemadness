import {events} from './loreEvents.js'
// IDs follow universes.txt. The films use 616 for the MCU on screen, but
// the atlas reserves that ID for comics and stores the MCU as 199999.
const stories=[
 ['199999','838','Crossover','America Chavez brings Doctor Strange to the Illuminati’s world. Wanda follows by dreamwalking.','Doctor Strange in the Multiverse of Madness','Doctor_Strange_in_the_Multiverse_of_Madness'],
 ['199999','96283','Crossover','A spell draws the Raimi films’ Peter Parker into the MCU, where he helps cure the displaced villains.','Spider-Man: No Way Home','Spider-Man:_No_Way_Home'],
 ['199999','120703','Crossover','The Amazing Spider-Man’s Peter Parker crosses into the MCU and saves MJ at the Statue of Liberty.','Spider-Man: No Way Home','Spider-Man:_No_Way_Home'],
 ['199999','10005','Crossover','Wade Wilson leaves Earth-10005 to interview with Happy Hogan about joining the Avengers.','Deadpool & Wolverine','Deadpool_%26_Wolverine'],
 ['199999','1130','Timeline branch','During the Avengers’ visit to 2012, Loki escapes with the Tesseract and the TVA intervenes.','Avengers: Endgame · Loki S1E1','Glorious_Purpose_(Loki_season_1)'],
 ['41578','10005','Timeline rewrite','Wolverine’s journey to 1973 changes the Sentinel program and rewrites the X-Men’s future.','X-Men: Days of Future Past','X-Men:_Days_of_Future_Past'],
 ['10005','17315','Possible future','Logan depicts a later future of the revised X-Men film timeline.','Logan','Logan_(film)'],
 ['616','1610','Incursion','Peter Parker meets Miles Morales through Mysterio’s portal. Later, a final incursion brings their Earths into collision.','Spider-Men (2012) · Secret Wars (2015) #1','Secret_Wars_(2015_comic_book)'],
 ['616','65','Crossover','Gwen Stacy from Earth-65 attends college on the main comics Earth while continuing to protect her own world.','Ghost-Spider (2019) #1','Spider-Gwen'],
 ['616','811','Time travel','Kate Pryde sends her consciousness into her younger self to prevent Senator Kelly’s assassination.','Uncanny X-Men #141–142','Days_of_Future_Past'],
 ['616','295','Timeline branch','Legion’s trip into the past results in Xavier’s death and the rise of Apocalypse.','Legion Quest · X-Men: Alpha #1','Age_of_Apocalypse'],
 ['616','928','Time travel','Peter Parker and Miguel O’Hara trade places across time, each facing the other’s enemies.','Spider-Man 2099 Meets Spider-Man #1','Spider-Man_2099'],
 ['616','001','Crossover','Peter Parker leads the Spider-Army against the Inheritors on Loomworld.','Amazing Spider-Man (2014) #14–15','Spider-Verse'],
 ['65','001','Crossover','Spider-Gwen travels to Loomworld and helps rescue Jessica Drew from the Inheritors.','Spider-Verse · Spider-Woman (2014) #3','Spider-Verse'],
 ['982','001','Crossover','Mayday Parker goes to Loomworld to rescue her baby brother Benjy from the Inheritors.','Amazing Spider-Man (2014) #14','Spider-Verse'],
 ['1610','2149','Crossover','A zombified Reed Richards tricks his Ultimate counterpart into opening a passage between their worlds.','Ultimate Fantastic Four #21–23','Marvel_Zombies'],
 ['1610','6160','Crossover','The Maker, originally Reed Richards of Earth-1610, reshapes Earth-6160 by preventing its heroes’ origins.','Ultimate Invasion #1–4','Ultimate_Invasion'],
 ['616','6160','Crossover','The Maker escapes confinement on Earth-616 and travels to the world he will remake.','Ultimate Invasion #1','Ultimate_Invasion']
]

// Reviewed directional statements in the supplied catalog. Each row names
// the record containing the evidence and only the relevant target IDs.
// Similarities, common cast, inferred futures and shared titles are excluded.
const references={
 'Possible future':'8:65 967:811 5200:616 12772:9602 17721:616 24948:94824 81175:9411 84054:10995 92136:616 94366:89020',
 'Alternate reality':'1121:712 21220:200080 23291:928 61265:8107 81472:2600',
 'Vision':'95920:9591',
 'Timeline branch':'10943:10071 98:616 460:311 6375:928 9532:721 10322:80521 19312:92131 21050:2149 32000:616 45162:61112 52415:94102 62412:61112 70766:616 89209:712 92147:21443',
 'Timeline rewrite':'12201:13021 21170:818 35521:91 20476:616 18315:41633',
 'Incursion':'7355:8558 13054:616 15340:616,1610 28744923048932:616',
 'Merged realities':'892:616 14112:616 19141:616 61610:616,1610',
 'Time travel':'460:616 15097:135263 19299:91119 32211:616',
 'Conflict':'95325:92131 10269:9411 189:43 421:1610 492:18 594:1219 689:616 4871:4872 4873:4872 10190:616 11206:7192 12472:889 21811:81211 22126:3031 45162:14622 58123:92272 59957:8107 63241:10222',
 'Crossover':'56:65,161 74:616 228:555 1298:616 2038:616,9658 2098:998 2349:616 5012:616 7429:9997 10162:616 11313:11418 11813:11418 11891:616 12069:616 12083:616 12901:12245 13140:616,12128 14447:616 24192:91119 34219:616 49163:616,21611 62111:12116 80104:81244 83292:14325 91118:616 95523:616 99914:91119 389694:616'
}

// These entries use names, character suffixes or event titles rather than
// explicit Earth numbers. Only pair a world with its documented counterpart.
const catalogLinks=[
 ['DC Universe','616','Crossover'],['Mojoverse','616','Crossover'],
 ['9712','616','Time travel'],['94732','616','Crossover'],
 ['50210','523002','Crossover'],['78362','13122','Crossover'],
 ['71956','71986','Delusion'],['95523','93060','Time travel'],
 ['238','794','Crossover'],['238','839','Crossover'],
 ['89020','8096','Possible future'],
 ['2600','295','Crossover'],['1985','833','Observation'],
 ['21050','8101','Conflict'],['15731','148611','Alternate reality'],
 ['8657','6311','Timeline branch'],['15180','93060','Timeline branch'],
 ['21222','93060','Possible future'],['95431','93060','Possible future'],
 ['96535','93060','Alternate reality'],['9997','616','Possible future'],
 ['10298','58163','Timeline branch'],['29018','58163','Timeline branch'],
 ['88041','18201','Conflict'],
 ...['4559','93748','199452'].map(id=>[id,'18201','Magic']),
 // Doom’s 2015 Battleworld is distinct from the Beyonder’s and Korvac’s.
 ...['10169','13116','13664','14029','14227','18119','19172','21261','21923',
     '22385','23134','23291','25158','32134','38929','51725','51910','51920',
     '61610','66232','69413','71535','71612','81518','91240','91312','91912',
     '93787'].map(id=>[id,'15513','Battleworld'])
]

// Follow the specific traveling Wade in One Last Time. The other Killology
// protagonists and the other worlds in these issues have separate histories.
const missions=new Set(['15176','19893','22104','23952','29184','41120','42219',
 '42277','45525','52258','55951','59904','61461','62514','75231','83198',
 '84257','91475'])

export function buildLore(tips){
  const graph=new Map(),byId=new Map()
  for(const tip of tips){
    graph.set(tip,[])
    const name=tip.record.name
    // Two display names include titles without the usual separator.
    const id=name==='Earth-3111602'?'311':name==='Earth-61112 Age of Ultron'?'61112':name.match(/^Earth-(\d+)(?:[A-Z][a-z].*|MC2)?$/)?.[1]
    // Preserve variant suffixes such as 616B and names like Mojoverse.
    byId.set(id??name.replace(/^Earth-/,''),tip)
  }
  function link(a,b,type,reason,source,url){
    if(!a||!b||a===b||graph.get(a).some(edge=>edge.tip===b))return
    graph.get(a).push({tip:b,type,reason,source,url})
    graph.get(b).push({tip:a,type,reason,source,url})
  }
  for(const [from,to,type,reason,source,page] of stories){
    link(byId.get(from),byId.get(to),type,reason,source,'https://en.wikipedia.org/wiki/'+page)
  }
  for(const [from,to,type,reason,source,url] of events){
    link(byId.get(from),byId.get(to),type,reason,source,url)
  }
  for(const [from,to,type] of catalogLinks){
    const a=byId.get(from),b=byId.get(to)
    if(!a||!b)continue
    link(a,b,type,a.record.details,(a.record.label||a.record.name)+' · '+a.record.first)
  }
  for(const id of missions){
    const target=byId.get(id)
    if(!target)continue
    const {first,details}=target.record
    if(!first.startsWith('Deadpool Kills the Marvel Universe One Last Time #'))continue
    link(byId.get('71986'),target,'Conflict','Wade from Earth-71986 hunts variants across realities. '+details+'.',first,
      'https://marvelreading.com/listing/deadpool-kills-the-marvel-universe-one-last-time-2025-'+first.split('#')[1])
  }
  for(const [type,rows] of Object.entries(references)){
    for(const row of rows.split(' ')){
      const [id,targets]=row.split(':')
      const a=byId.get(id)
      for(const target of targets.split(',')){
        if(!a||!new RegExp('\\bEarth-'+target+'\\b','i').test(a.record.details))continue
        const reason=a.record.details
        link(a,byId.get(target),type,reason,'Atlas entry · Earth-'+id+' · First appearance: '+a.record.first)
      }
    }
  }
  return graph
}
