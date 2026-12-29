// The atlas supplies the world IDs. Each event identifies the story that
// connects them. Membership in a franchise by itself never creates an edge.
const spider='https://share.marvel.com/comics/discover/1020/spider-verse-the-complete-event'
const wars='https://share.marvel.com/comics/discover/508/secret-wars'
const oath='https://en.wikipedia.org/wiki/What_If..._the_Watcher_Broke_His_Oath%3F'
export const events=[
 ['1127','10005','Incursion','The TVA display identifies Earth-1127 and Earth-10005 as the two worlds on a collision course.','Avengers: Endgame Encore · TVA sequence','https://www.thewrap.com/creative-content/movies/whats-in-avengers-endgame-encore-new-footage-doomsday/'],
 ['96283','120703','Team-up','The two visiting Peter Parkers meet in the MCU and work together to cure the displaced villains.','Spider-Man: No Way Home · Statue of Liberty'],
 ['1130','62171','Crossover','The Loki who escaped in 2012 teams up with Sylvie, whose Asgardian timeline was pruned by the TVA.','Loki S1E3–4'],
 ['62171','3311987','Crossover','After leaving the Citadel, Sylvie makes a home on a branch in 1982 Oklahoma.','Loki S2E1–2'],
 ['1130','3311987','Crossover','Loki tracks Sylvie to the McDonald’s where she works in Broxton.','Loki S2E2','https://www.tvline.com/recaps/loki-recap-season-2-episode-2-loki-sylvie-reunited-1235060085/'],
 ['1130','353','Time travel','Loki slips into Don’s life before he becomes Mobius and asks for his help rebuilding the team.','Loki S2E5 · Science/Fiction'],
 ['199999','8911','Conflict','Scott and his family encounter the exiled Kang, whose ship reveals his past destruction of other timelines.','Ant-Man and the Wasp: Quantumania'],
 ['10005','66345','Conflict','Kidpool joins the Deadpool Corps on Wade’s Earth as they try to stop Wade and Logan.','Deadpool & Wolverine · street battle'],
 ['41633','66250','Time travel','Cable travels back from the future where Firefist killed his family to stop Russell in Wade’s timeline.','Deadpool 2'],
 ['12933','51553','Timeline rewrite','Boris goes back to 1969 and kills K, erasing his partnership with J from the present.','Men in Black 3'],
 ['51553','21514','Time travel','J returns to 1969 to save K and prevent the invasion in the altered present.','Men in Black 3'],
 ['12933','21514','Timeline rewrite','J saves K at the Apollo 11 launch, restoring their partnership in the revised timeline.','Men in Black 3'],
 ['616B','23693','Crossover','Peter B. Parker is present when the dimension where Miguel took his counterpart’s place collapses.','Spider-Man: Across the Spider-Verse · Miguel’s recording','https://assets.scriptslug.com/live/pdf/scripts/spider-man-across-the-spider-verse-2023.pdf#page=120'],
 // Alternate outcomes are identified separately from journeys between worlds.
 ...[
  ['82111','Peggy Carter receives the serum in place of Steve Rogers.'],
  ['21818','The Ravagers take T’Challa from Earth instead of Peter Quill.'],
  ['51825','Hank Pym kills Fury’s Avengers candidates before the team forms.'],
  ['91233','Strange loses Christine in the crash instead of losing the use of his hands.'],
  ['89521','Janet returns from the Quantum Realm carrying a zombie virus.'],
  ['32938','Killmonger rescues Tony Stark in Afghanistan before the Ten Rings can capture him.'],
  ['72124','Odin returns the infant Loki to Laufey, leaving Thor to grow up without him.'],
  ['29929','Ultron takes the synthetic body that became Vision in the main MCU timeline.']
 ].map(([id,reason],i)=>['199999',id,'Alternate outcome',reason,'What If…? S1E'+(i+1)]),
 ['199999','625','Alternate outcome','Ronan turns on Thanos and Nebula joins the Nova Corps on an isolated Xandar.','What If…? S2E1'],
 ['199999','43166','Alternate outcome','Ragnarok destroys Asgard early and the Tesseract lands in the territory of the Mohawk people.','What If…? S2E6'],
 ['29929','51825','Crossover','The Watcher takes Natasha from Ultron’s ruined world to the timeline where most of Fury’s Avengers were murdered.','What If…? S1E9',oath],
 ['29929','89521','Conflict','Strange Supreme drops the zombies and their Scarlet Witch into the battle against Infinity Ultron.','What If…? S1E9',oath],
 ...[['82111','Captain Carter'],['21818','Star-Lord T’Challa'],['32938','Killmonger'],['72124','Party Thor'],['91233','Strange Supreme']].map(([id,hero])=>
   [id,'29929','Crossover',hero+' joins the Watcher’s team and fights Infinity Ultron in his home universe.','What If…? S1E9',oath]),
 ['82111','43166','Team-up','Captain Carter and Kahhori join forces to stop Strange Supreme from feeding captured variants to his Forge.','What If…? S2E9'],
 ['91233','43166','Conflict','Strange Supreme hunts Kahhori after she breaks out of his collection of multiversal prisoners.','What If…? S2E9'],
 ['92131','13393','Time travel','Cable travels from his future to the animated X-Men’s present to preserve his timeline.','X-Men: The Animated Series · Time Fugitives'],
 ['92131','11983','Team-up','Peter joins the Spider-Man who uses Doctor Octopus’s tentacles to stop Spider-Carnage.','Spider-Man (1994) S5E12'],
 ['92131','39811','Team-up','The six-armed Spider-Man joins the team assembled to stop Spider-Carnage.','Spider-Man (1994) S5E12'],
 ['92131','98311','Conflict','The animated Spider-Man leads a team of alternate Spider-Men to stop Spider-Carnage.','Spider-Man (1994) S5E12–13'],
 ['98311','33489','Conflict','The Beyonder shows Spider-Man the destruction caused by Spider-Carnage’s dimensional bomb.','Spider-Man (1994) S5E12'],
 ['98311','31198','Crossover','Spider-Carnage takes his plan to the world of the wealthy armored Peter Parker.','Spider-Man (1994) S5E13'],
 ['92131','31198','Crossover','Peter finds the armored Spider-Man’s Uncle Ben and asks him to reach Spider-Carnage.','Spider-Man (1994) S5E13'],
 ['92131','38119','Crossover','The powerless Spider-Man brings Peter to his world to meet Stan Lee.','Spider-Man (1994) S5E13'],

 ...[
  ['15321','Spider-Man 2099','3E9'],['51356','Petra Parker','3E9'],
  ['16168','Spider-Ham','3E10'],['21534','Spider-Man Noir','3E10'],
  ['19165','Spider-Knight','3E11'],['24233','Miles Morales','3E11']
 ].map(([id,hero,episode])=>['12041',id,'Crossover','Peter follows the Green Goblin into the world of '+hero+'.','Ultimate Spider-Man · The Spider-Verse S'+episode,'https://www.youtube.com/watch?v=qdegsbYmbU4']),
 ...[['84799','Blood Spider'],['32224','Web Beard'],['41596','Webslinger']].map(([id,hero])=>
   ['12041',id,'Crossover','Peter and Miles encounter '+hero+' while tracking shards of the Siege Perilous.','Ultimate Spider-Man · Return to the Spider-Verse, parts 1–2']),
 ['16827','24233','Conflict','Wolf Spider confronts Peter and Miles on Miles’s native Earth.','Ultimate Spider-Man S4E19','https://www.youtube.com/watch?v=O81f2sztBpc'],
 ['16827','12041','Conflict','The Spider-Man of the animated series battles Wolf Spider over the Siege Perilous.','Ultimate Spider-Man S4E19','https://www.youtube.com/watch?v=O81f2sztBpc'],
 ...[['29593','Ultimate'],['42949','Noir'],['68926','2099']].map(([id,version])=>
   ['10955',id,'Team-up','Madame Web enlists the '+version+' Spider-Man to recover fragments of the Tablet of Order and Chaos shattered by Amazing Spider-Man.','Spider-Man: Shattered Dimensions (2010)','https://www.mobygames.com/game/48519/spider-man-shattered-dimensions/']),
 ...[['12711','the Old West'],['31945','Nueva York in 2099'],['43978','the Hydra Empire'],['72112','Manhattan Noir'],['74557','ancient Egypt']].map(([id,place])=>
   ['13122',id,'Merged realities','Kang joins the LEGO heroes’ Manhattan and '+place+' in Chronopolis.','LEGO Marvel Super Heroes 2']),
 ['616','1048','Crossover','The Superior Spider-Man visits the Insomniac universe to recruit its Peter Parker against the Inheritors.','Spider-Geddon #0','https://comicon.com/2018/10/02/ps4-spider-man-makes-marvel-comics-debut-in-spider-geddon-0/'],
 ['616','238','Crossover','Brian Braddock travels to the Crooked World and faces the Fury.','Captain Britain · The Jaspers’ Warp'],
 ...[['12','Mimic'],['27','Magnus'],['1081','Morph'],['1100','Thunderbird'],['2182','Nocturne']].map(([id,hero])=>
   ['295',id,'Team-up',hero+' and Blink from the Age of Apocalypse are among the six original Exiles brought together by the Timebroker.','Exiles (2001) #1','https://share.marvel.com/comics/discover/1147/blink']),
 ['616','2182','Crossover','Nocturne travels to the main comics universe and later joins New Excalibur.','New Excalibur #1–3'],
 ['12101','41210','Crossover','Dreadpool breaks through into the world where the writers are scripting his story.','Deadpool Kills the Marvel Universe #4'],
 ['12101','Ideaverse','Crossover','Dreadpool goes after literary characters in the Ideaverse to erase the ideas behind the heroes.','Deadpool Killustrated #1–4','https://www.comics.org/issue/1625187/'],
 ['12101','616','Conflict','The main comics Deadpool confronts Dreadpool at the end of his multiversal killing spree.','Deadpool Kills Deadpool #4'],
 ['616','58163','Timeline rewrite','Wanda reshapes the main comics reality into the world ruled by the House of Magnus.','House of M #1–8'],
 ['616','61112','Timeline rewrite','Wolverine and Sue Storm travel back from Ultron’s conquest to change how Hank Pym creates Ultron.','Age of Ultron #6–10'],
 ['616','712','Crossover','The Avengers land on the Squadron Supreme’s Earth while returning from Arkon’s world.','Avengers #85–86'],
 ['616','6311','Time travel','Kang, a native of Other-Earth, travels back to challenge the Avengers.','Avengers #8','https://share.marvel.com/comics/discover/2358/timeline-of-kang'],
 ['616','1191','Time travel','Bishop follows Trevor Fitzroy through a portal to the X-Men’s present.','Uncanny X-Men #282–283'],
 ['616','4935','Time travel','Cyclops entrusts Nathan Summers to the Askani in the future so he can survive the techno-organic virus.','X-Factor #68 · The Adventures of Cyclops and Phoenix #1–4'],
 ['616','9200','Time travel','The resistance brings the Hulk into a possible future to fight his older self, the Maestro.','Hulk: Future Imperfect #1–2'],
 ['616','13034','Crossover','A.I.M. pulls Hyperion from the remains of his destroyed universe into the main comics reality.','Avengers (2012) #4'],
 ['616','200080','Crossover','Noh-Varr survives the crash of his dimension-traveling Kree ship on the main comics Earth.','Marvel Boy (2000) #1'],
 ['616','4290001','Incursion','The Illuminati confront the Great Society during an incursion. Namor destroys the Society’s Earth.','New Avengers (2013) #18–21'],
 ['1610','13074','Time travel','The Ultimate universe’s future Sue Storm returns as Kang to intervene in the past.','Ultimate Comics: The Ultimates #30'],
 ['1610','31916','Crossover','The Supreme Power Squadron crosses into the Ultimate universe to take Reed Richards back for trial.','Ultimate Power #1–9'],
 ['712','31916','Crossover','The original Squadron Supreme confronts its counterparts on the Supreme Power Earth.','Ultimate Power #7–9'],
 ['2149','91126','Crossover','Displaced zombie heroes infect Earth-Z. The Watcher sends the infected Sentry back to the outbreak’s origin.','Marvel Zombies Return #1–5'],
 ['2149','818793','Crossover','Ash Williams lands in the zombie universe at the start of the outbreak.','Marvel Zombies vs. The Army of Darkness #1','https://uncannyxmen.net/comics/issue/marvel-zombiesarmy-of-darkness-1'],
 ['616','15513','Crossover','Reed Richards and the other life raft survivors emerge on Doom’s Battleworld.','Secret Wars (2015) #3–4',wars],
 ['1610','15513','Crossover','Miles Morales hides aboard the Cabal’s raft and reaches Battleworld after the final incursion.','Secret Wars (2015) #3–4',wars],
 ['21923','616','Crossover','The Logan who crossed Battleworld wakes up in the rebuilt main Marvel universe.','Old Man Logan (2015) #5 · Old Man Logan (2016) #1'],
 ['616','9602','Merged realities','The two cosmic brothers combine Marvel and DC into the Amalgam universe.','DC vs. Marvel #3–4'],
 ['DC Universe','9602','Merged realities','DC heroes merge with Marvel counterparts to form the Amalgam universe before the two worlds separate.','DC vs. Marvel #3–4'],

 ...[
 ['616','13','Peter joins the Spider-Army at Cosmic Spider-Man’s safe zone.'],
 ['833','13','Spider-UK gathers Spider-Totems on the world protected by Cosmic Spider-Man.'],
 ['833','616','Billy Braddock recruits Peter Parker to fight the Inheritors.'],
 ['13','001','Solus invades the safe zone and consumes Cosmic Spider-Man’s power.'],
 ['13','982','Morlun seizes Mayday’s brother Benjy in the attack on the safe zone.'],
 ['13','51778','Takuya Yamashiro brings Leopardon into battle against Solus at the safe zone.'],
 ['13','8847','The Spider-Army escapes to Earth-8847 after the Inheritors breach its refuge.'],
 ['8847','3145','Silk contacts the displaced Spider-Army and leads it to the irradiated world of Uncle Ben.'],
 ['616','8847','Peter receives the scrolls Jessica Drew sends from Loomworld during the retreat.'],
 ['616','3145','Silk finds a refuge in the radioactive wasteland and Peter meets its surviving Uncle Ben.'],
 ['001','3145','The defeated Inheritors are exiled to the irradiated world and take shelter in the bunker.'],
 ['3145','982','Uncle Ben takes Benjy Parker home after the rescue on Loomworld.'],
 ['001','8311','Spider-Ham impersonates Benjy to help the Spider-Army rescue him on Loomworld.'],
 ['001','928','Miguel O’Hara brings the repaired Leopardon to the final battle on Loomworld.'],
 ['001','803','Lady Spider accompanies Miguel and the repaired Leopardon to Loomworld.'],
 ['138','1610','Spider-Punk helps rescue Miles Morales and Jessica Drew from the Hounds.'],
 ['616','981','Silk escapes the Inheritors by fleeing to this reality.'],
 ['616','802','Kaine attacks Jennix’s cloning facility.'],
 ['94','802','Ben Reilly sacrifices himself to destroy Jennix’s cloning facility.'],
 ['1610','802','The Ultimate Jessica Drew joins the Scarlet Spiders on their mission against Jennix.']
 ].map(([a,b,reason])=>[a,b,'Crossover',reason,'Spider-Verse (2014–15) · Amazing Spider-Man, Spider-Woman and Scarlet Spiders',spider])
]
