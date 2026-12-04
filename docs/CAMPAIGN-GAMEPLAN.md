# DegenCity Rio: campaign gameplan and handoff

## Proposed final cuts for editorial review

The December 2 editorial board follows each ending from its last condition through its final image. The deadline, ransom and police routes have one continuous screenplay each. The rival route has two complete cuts that share the confrontation. Each includes a timed video prompt and directions for performance, sound and the next cut. Each completed read has a downloadable Fountain screenplay and a clean dialogue WAV. The compound at Alto da Coruja in Babilônia is the first location in picture production. Work backward from each final image. Capture each beat with the game cast and the playable architecture, then use those frames for private Beast image edits and motion takes. Keep the timed campaign voices under playback. The playable version is documented below. [Review board guide](REVIEW.md)

| Route | Proposed cut |
| --- | --- |
| Deadline | Tomé and his crew arrive when time runs out. An explosion kills Léo. Cut to tattooed Luana beside Tomé at a favela party among his other adult girlfriends. Her expression is subdued. |
| Ransom | R$100,000 from any open-world activity, including street crime, buys one handoff with Tomé. He releases Farofa, who goes straight to Léo. Luana likes Tomé’s money, his looks and the way he makes her laugh. She tells Léo she’s staying and sends him home. Repeat the deadline party composition with Luana visibly happier. |
| Rival crew | Léo chooses to kill Tomé and Luana cries “NO!” The player can then shove Luana and fire or choose “Don’t kill.” If he fires, the montage opens on the night Tomé dies. Léo takes command of the Corujas. The same desk recurs over weeks of collections before Luana asks for more money. Six months later Léo kills his friends and takes the rival crew too. By the following summer he sits in the mansion chair thinking about what it cost. Luana wears her jewelry in the hot tub among opened gifts. The last image belongs to Farofa, sitting sadly at his bowl beside an enormous dog bed. If Léo spares Tomé, he goes home with Farofa and the story cuts to Luana at the pool party. |
| Police | Played in the game world since 3 December, with no cable car. On the compound helipad, rotors turning, Ferraz orders his officers to put Léo and Farofa in the same cell and mocks Léo’s love for the dog. Luana goes to Tomé. Cut to Léo and Farofa in a cell, then to Ferraz, Luana and Tomé partying on the yacht. |

The local ending player accepts a single scene for review, for example `?ending=deadline&shot=deadline-party`. The complete cut plays at `?ending=deadline`.

## Playable campaign, December 2

Press **E** at Léo’s motorcycle on Rua Oswaldo Seabra and choose who drives. If Léo drives, Nando rides pillion. If Nando takes the bars, Léo can use the phone as a passenger. The first clue is the visor and box Nando brought from Voluntários to the first bend on their street. Inspecting them opens all three leads immediately. At the first lead choice, either make your own way or skip the connecting ride with Nando and arrive with your bike. **F** interacts at a stop. Hold **Tab** for the action wheel, use **P** for the phone, or open the map with **M**. The smaller direction arrow sits above the road. The map shows the current job and available evidence. Selecting evidence changes the route on the radar.

The phone keeps the three leads, clues, work dispatches and conversations together. Calls arrive during quiet stretches between objectives. Answer for two replies, or find the missed call in Notes. Ferraz, Aurélio and Duda have calls for their respective tracks. The campaign clock and wallet survive a reload. Missing the Day 2 deadline plays The Courier and offers a dawn restart with collected clues.

The police track reaches The Yacht, the Tabajaras track reaches The Chair, and the independent track reaches Fetch. Duda pays R$25,000 per completed dispatch. The six jobs repeat. Four dispatches cover the ransom on their own. Once the money is ready, call Tomé, then ride up or meet his driver at the assigned pickup for a twenty-game-minute transfer. The design estimates below predate the timed bike check.


## Opening ride and early scouting

The opening calls start after choosing a driver. They can ring while parked or after choosing a lead. The phone names the caller, rings until answered or missed, and keeps missed story calls in Notes. Tomé calls with Luana on the line, Farofa barks and whimpers, Léo’s mother calls about his laundry, and Dani and Nando explain the lead and its alternatives. Tomé’s current mission set is Alto da Coruja on the Dona Marta ridge. The map can route there from dawn. The outer gate stays closed before the assault routes. A warning gives Léo time to leave. Surrender or remain near the gate to see Tomé’s warning, an implied injury and release with a bandaged hand.

## QA console

Type **/** then **X** and enter a code. Codes cover the prologue scenes, campaign branches and encounters, deadline, cash and selected weapons. The console reloads into an isolated per-tab save. The exit code reloads the regular campaign. Generate codes with `node tools/create-rio-qa-codes.mjs`. Open the local, Git-ignored `RIO-CHEATS.md` for the endings, route checkpoints and prologue scenes, followed by utility and weapon codes. The generator also maintains `.env.rio-cheats` for automated checks and retains previously issued hashes. The browser ships SHA-256 digests and command names. This keeps plaintext codes out of the bundle. Someone who can change the client can still bypass the checks.

The `playtest` code restarts the game at the balcony with both testing codes on. Space then answers the phone, cuts to the next line, travels to the marked step and does it, fights included. V and Z mark the step on the checklist in the map tab. [Playtest and checklist](PLAYTEST.md)

**Map → Quest progression** opens a playable outline from the apartment to the ending films. Expand a chapter to see its missions, decisions and consequences. The active mission is marked Current. The police lead ends on the compound terrace, paying Tomé starts the ransom ending, and Luana’s intervention gives the rival lead two endings.

The two quest testing codes are under Test utilities in the private guide. Either copies the current save into this tab’s QA slot. The travel code makes **Space** move Léo to the marked stop, including motorcycle arrival for Aurélio’s radio. Use the normal interaction, combat and dialogue controls on arrival. The replay code makes each mission and ending in the outline clickable. A visited entry restores the first save taken at that mission in this test run, including the clock, wallet, equipment and earlier choices. An unvisited entry supplies a prepared start. Rewinding replaces later progress in the test run. Previously tested choices remain visible until exiting the test session or starting a new game. After an ending, the results menu opens the same outline. The exit code returns to the regular save.

**December 2 map revision.** Morro da Babilônia follows the street map and municipal building survey. The experimental plaza and climbing road were removed. The existing finale plays at its earlier ridge set while interior selection is pending.

Four stock dispatches and their return legs covered 9.1 km in two timed driving and walking sessions. Movement took about 20 minutes including a five-minute delay at a kerb. That leaves about 19 minutes for the opening, conversations, rendezvous and finale. The payout is calibrated against this run. A first-time player’s uninterrupted dawn-to-Fetch time is still unmeasured.

The Chrome route checks reached The Yacht, The Chair, Fetch and The Courier. The police and rival checks use checkpoint travel and controlled damage for portions of their sequences. A disconnected static build went through the towel scene, the motorcycle handoff, a conversation choice and decoding recorded audio. At 1080 × 650 on the test Mac, courtyard and terrace frame intervals both measured 33.4 ms at p95. Renderer calls ranged from 516 to 538 in the last run. The 16.7 ms target remains open.

Written 2026-12-02 from the owner's design of the same day, a read of the code, three independent designs (places, quests, scope) and two skeptics' challenges. It replaces the four-act "rise to crew boss" campaign as the plan for the jam entry. The jam closes **2026-12-18** (16 days). This is the document a builder starts from: what the game is, what exists, what to build, in what order, and how each gate is checked.

Read first: [AGENTS.md](../AGENTS.md), [GAMESHEET.md](../GAMESHEET.md), [STORY.md](STORY.md), [screenplay](../game-content/story/screenplay.md) (prologue 0.01-0.08 is built and voiced). Older plans ([GAMEPLAN.md](GAMEPLAN.md), [HANDOFF.md](HANDOFF.md), [CAMPAIGN-HOME-HANDOFF.md](CAMPAIGN-HOME-HANDOFF.md)) stay as history; where they disagree with this file, this file wins.

## 1. What is decided, and by whom

**The owner's design, verbatim (2026-12-02):**

> ok, game starts, we get a call from the fiend who herd the story, I want him high energy and positive, he gets picked up on a motorycyle and driven. retells the story, and the clues. and then users has some options, go to the police, and we go through a curropt police flow that leads to being imprisioned on suspission of drug trafficig and led on a short quest line that leads to spying on a red shirt protest parate on copa, if he does shady stuff and get the curropt police on his side then they lead a police raid on the boss to free the girl, leo can join, if successfull you get to the final boss, betryoed by the curropt police chief who is actually allied with the capture and your girl and the man actually became a couple, laff at you and leave with the police on a hilicopter that lands on yaht and you see them all parting as the ending scene. and stealing info from one of the leaders and setting them up with drugs/arrest is the "turn bad". or go to a semi shady other favela gang leader and do work for him for money that cant get close, but a quest you can save his life and then they ally and take the favela on, this is the happy ending, you get to kill the boss, save your dog, and steal all the gangs money and take over the favella, but the end cutscene is you betraying your friend that helped you into power by being maniplated by your girlfriend. A player can also just brute force this and get the money and pay, if this happends girlfiend leaves with boss, but your dog doesnt betray you and comes back with you and it ends with you back in the appartment playing with your dog.

Also decided by the owner: **Play is the campaign and the only play mode** (live on degencity.ai since 2026-12-02; in a build every link starts it; `?story=`, `?freeroam`, `?at=` work on the dev server only). Dialogue plays in the engine as talking heads; generated video is for short action beats only. The order of work is: the gangsters' homebase, then the pieces and clues scattered through the map, then the endgame.

**Calls the lead made (the owner can reverse any of them):**

| # | Call | Why |
|---|---|---|
| D1 | The friend on the phone is **Nando**, the Lapa moto-taxi friend already in the Act I screenplay with a body (`nando.rioped`), a voice and three jobs. | A new friend costs a Meshy model, a face rig (about 2 MB) and a voice for nothing. He is high energy and positive by direction. |
| D2 | The corrupt chief is **Capitão Ferraz** (Act I's police captain, re-purposed); his sergeant is **Pinho**. | Ferraz already has a body. |
| D3 | The other favela's leader is **Seu Aurélio**, 55, leader of Os Tamanduás, at a bar on Ladeira dos Tabajaras. | Fictional; no real crew. |
| D4 | Alto da Coruja remains the working finale set. | The upper west house is the bedroom set for Tomé and Luana. The pool, exterior stair and balcony share one playable space. |
| D5 | One **running, saved clock**: 06:12 Day 1 to 22:00 Day 2, one game hour per real minute, **39.8 real minutes**. Money lost, arrest and knockdown cost game hours. | It makes the money route tense and gives the other routes real windows. If playtests say it is too tight, raise payouts, never the clock. |
| D6 | Four endings: **The Yacht** (police), **The Chair** (other favela), **Fetch** (brute force), and a fail ending, **The Courier**. | The owner's three plus a fail that is never silent. |
| D7 | The four-act campaign is retired (section 11). | One jam entry cannot carry two plots. |
| D8 | Route 3 is built first, then Route 1, then Route 2. | Route 3 needs no allied AI and no mid-game director work beyond the clock and two scenes, so it is the first completable game. Route 2 needs the most new code. |
| D9 | The two kilos are worth **R$ 50,000** toward Tomé's price, once, and the game says so before the player hands them over. | They must neither dominate Route 3 nor silently vanish. |

## 2. The game in one page

At dawn on Rua Oswaldo Seabra, Léo finds his own motorcycle at the kerb. Nando has heard from Dani and joins him. Léo drives, with Nando on the back, to the crash on Voluntários and down Rua Real Grandeza. At Posto 6, Léo can follow three leads from his phone:

1. **The police** (Route 1). The station is corrupt. Léo is searched, "caught" with drugs and locked up, then offered a deal: spy on a red-shirt protest on Copacabana. The "turn bad" is a choice during that job: plant drugs on a protest leader and have him arrested. If he does enough shady work the police lead a raid on Tomé's compound, Léo goes in with them, wins the terrace fight and reaches Luana at the helipad. There Ferraz reveals his alliance. Léo and Farofa are locked in the DOPA holding cell while Luana, Tomé and Ferraz party aboard the yacht. **Ending: The Yacht.**
2. **The other favela** (Route 2). Seu Aurélio pays small money for errands that can never reach R$ 100,000. One job saves his life; he allies. Together they take Tomé's ridge. Léo frees Farofa and takes the safe. He follows Tomé’s gondola, confronts him at the upper station and uses Aurélio’s one-shot launcher in the scripted helicopter escape. Luana, manipulated, turns him on the man who put him there, and the last cutscene is Léo betraying Aurélio. **Ending: The Chair.**
3. **The money** (Route 3). Earn R$ 100,000 in the open city and pay at the gate. Farofa comes back to Léo. Luana speaks to him before running for the first cabin. Léo follows and hears her goodbye at the upper station. **Fetch** ends with Léo and Farofa playing ball at home.
4. **The deadline** passes with a route still open. **Ending: The Courier.**

Clues found in the world do not change which ending is reachable. They change what a route costs, give a sharp player the quiet way in, and let them see the betrayal coming.

## 3. People

Everyone is fictional. The protest, its colours, cause and leaders, and the police are an invented movement and an invented force; a name check runs before shipping (section 14).

| Person | Role | Status today | Needs |
|---|---|---|---|
| Léo Viana, 37 | player | model, face rig, voice | new lines |
| Luana, 29 | taken; the secret partner of Tomé | model, face rig, voice | lines in the new scenes (see her arc, section 6) |
| Dani | Luana's best friend; hid the two kilos under threat to her sister Bia | model, face rig, voice | 3-4 short confession lines |
| Farofa | the dog | casa dog model and clips | a leash/run state, a bark clip (barks exist as sounds only) |
| **Nando** | the friend: high energy, positive, rides pillion with Léo | body (`nando.rioped`) + voice in Act I | **face rig**, about 24 new lines, a riding pose |
| **Tomé** | boss of Os Corujas, heavy, bald, gold, owl shirt | model, face rig, 8 lines | boss fight (shotgun, 600 health) |
| Os Corujas: enforcer (`coruja-big`), lieutenant, rider, young lookout | guards and riders | models, rigs built, no shipped face file | guard AI, tinted extra skins |
| **Raid major** | proposed commander who betrays Léo at the raid, distinct from Ferraz who interviews him at Posto 6 | bald, moustache, spectacles, dress and field uniform references | casting approved, name and scene revisions pending |
| **Capitão Ferraz** | corrupt chief, Tomé's partner | body (Act I) | face rig, about 14 lines |
| **Sargento Pinho** | plants the drugs | none | model or roster reuse; voice |
| **Seu Aurélio**, 55 | leader of Os Tamanduás | none | model, face rig, about 14 lines |
| **Ícaro Salgueiro** | protest organiser to be set up | none | model; voice; no face file |
| **Teo Brandão** and his daughter | at the rally | none | voices, over-the-shoulder only |
| **Seu Moacir** | jeweller, Joalheria Atlântica | none | model, voice |
| Duda | job-giver at Farol do Lido | in Act I | the owl-eye parcel clue |

Face files cost about 2 MB gzip each and the package is already far over target. Rule: **cap faces, not lines.** Faces for Nando, Ferraz and Aurélio; everyone else speaks from behind, over the shoulder or on the phone. Voices are made with `make story-voices` (ElevenLabs Voice Design, Eleven v4), faces with `make stage-faces` and `make story-faces`.

## 4. Places

All coordinates are world metres from the existing map data (house-frame coordinates, `casa.x -1580.06, casa.z 3400.59, yaw 1.141`, are used inside the casa and the base). Re-read heights in the engine before building: the survey values below are raw.

| Place | Where | Exists today | To build |
|---|---|---|---|
| Léo's house (the casa) | (-1580, 3400), y 188 | built, voiced, staged | a clue view WNW from the balcony (C1); the Fetch ending |
| The lane | (-1570, 3410) | pedestrian lanes below the casa | walk back to the balcony |
| Rua Oswaldo Seabra end | (-1447.6, 3426.8) | driven in the city physics harness | dawn handoff; Léo’s motorcycle and Nando |
| Voluntários crash site | (-1320, 4301) | street | prop set: skid marks, visor, jeweller's box |
| Rua Real Grandeza | (-1199, 5069) | street | ride stop B |
| Posto 6, the drop | (-580, 6262) | Copacabana | ride stop C |
| **DOPA · Posto 6** | (−739, 6412), Copacabana | Glazed reception, Pinho’s interview room and two furnished holding cells. The arrest, evidence clue and release play in this building as three dialogue scenes with camera cuts (`stationShot` marks in `police-world.ts`): the story at the counter, the statement and search in the interview room with the planting clip and Ferraz at the door, then a card and the deal through the bars | Separate evidence cage remains a design proposal |
| Joalheria Atlântica | Av. Atlântica (-922, 6800) | nothing | walk-in Room (counter, back room); Seu Moacir |
| Parade route | Posto 4 (-848.7, 6609.5) to the stage at (-1038, 7022), about 454 m, six minutes | Av. Atlântica | marchers, marshals, a drum truck, a stage |
| Bar do Aurélio | Ladeira dos Tabajaras (-1171, 5190) | Tabajaras road | bar Room or set |
| Ambush | tunnel mouth, ridge road (-1199, 5069) | road | scripted ambush on road only |
| Dani | Rua Duvivier 64 (123.1, 5574.2) | street | kerb scene; roof tank with the kilos |
| Farol do Lido | (513.5, 5513.7) | built Room | owl-eye sticker on Duda's parcel |
| Ferragem Riachuelo | Lapa (-302, -146) | street | shutter and ledger (needs Nando's picklock) |
| Marina da Glória, yacht "Maré Branca" | (745.1, 493.2) | yacht, berth, salon anchors | a helideck or a pad box on the stern |
| **Alto da Coruja** | centre (-1830, 3335), ground about 315-320 m | nothing; 258 m WNW of Léo's door and about 130 m above it | the whole base (below) |
| Estrada Mirante Dona Marta | ends at (-1865.7, 3371.3), 14 m from the gate | in road data; **never driven in game** | drive and fix |
| Donasanta lane | Léo's back door to the district edge (-1768, about 3345) | Santa Marta lanes | **Beco da Coruja**, 40 m footway to the east gate |

Rule: **no combat inside a real favela.** Donasanta is silent; shooting starts only past x -1768. Route 2's ambush is on the ridge road, not in the lanes.

### 4.1 Alto da Coruja

Before the confrontation, Tomé and Luana can appear together upstairs, with the pool visible beyond the timber gallery. During the assault their mission positions are the terrace and annex.


A fictional walled compound on forest ground west of the district edge. Local frame: origin (-1830, 3335), +x east, +z south. Wall 72 x 56 m (x -36..36, z -28..28), three-metre blocks, north edge a retaining wall over the drop.

```
z-28 +----------------------------------------------+  north: drop to the ridge
     |  TERRACE + POOL (x-14..10, z-27..-17)         |
     |  Tomé's stand (0,-24)         [ANNEX x10..18] |
     |  +---------------------------+  Luana's room  | [HELIPAD 14m slab]
     |  | CASA 22x14 at (-2,-2)     |  (14,-14)      |  at (+27,-12)
     |  | hall/sala | office+SAFE   |                |
     |  | kitchen   | (+8.5,-6)     |                |
 z+0 |  +------[door +z]-----------+                 |
     | TOWER(-32,+10)   FORECOURT        DOG RUN     |
     |  hut(-28,+22)   3 cars          (+26,+10)  E-GATE(+34,+6)
z+28 +--GATE(-30,+24)-----------------------------+
      road end (-1865.7, 3371.3)           lane from Léo's house -->
```

- **Garrison (11 gunmen plus Tomé):** gate and hut 2; tower 1 (`coruja-young`, 70 m view down the road); forecourt 2 patrolling; hall 1; office 1 with a shotgun; annex door 1 (`coruja-big`, the enforcer); east gate 1; two `coruja-rider` arrive on bikes when the alarm sounds; Tomé on the terrace.
- **Tomé** (boss): 600 health, slow, shotgun and heavy melee, uses the pool as cover. The same arena and the same man in Routes 1 and 2.
- **Luana** is in the annex, locked from outside, in new clothes with champagne on the dresser (innocent reading: a gift, a comfort). The key is on Tomé. **Farofa** is in the dog run. The **safe** (office, local (+7,-6)) holds R$ 240,000 and the Joalheria gold.
- **Approaches:** the road to the front gate (police convoy; the Route 3 payment point); the lane to the east gate (Aurélio's crew, silent; the stealth way in); the fictional cable station for the getaway.
- **Guards notice** the player for 0.45 s inside a 60° cone (40 m by day, 20 m at night), then raise an alarm and fire; the tower alarm sends everyone to alert.
- **Solo rush.** A player who goes at the base at 06:15 cannot win: if the alarm sounds before a route has unlocked the assault, the riders move Luana to the yacht, Tomé phones to say so, and the base stays reachable. It is a setback, not a fifth ending. A knockdown costs 25 game minutes and the hospital's cut.
- **Hidden until found:** the base is not on radar or map until clue C1 or C9 adds the "Casa branca" pin.

## 5. The flow, beat by beat

### 5.1 The opening (always)

1. **06:12, Rua Oswaldo Seabra.** Dani and Léo finish the prologue at the drivable end of the road. Léo has R$ 40. His motorcycle is parked in front of him. Press **E** beside it to choose the driver. Nando calls at dawn.
2. **The ride.** A short surface trip on Rua Oswaldo Seabra brings both riders to the cracked visor and velvet box. Nando picked them up at the Voluntários crash. The original site still works for returning riders. The local clue opens the three leads. There is no required Rua Real Grandeza or Posto 6 waypoint on the opening ride. Nando will talk at the corner about the hill and the leads. After the calls, he can also talk about Farofa and lunch. Tomé asks for R$ 100,000 by 22:00 tomorrow. Choosing to skip the connecting ride drops Léo and his motorcycle at the selected contact, where the mission begins normally.
3. A route can be abandoned until its point of no return.

### 5.2 Route 1: the police ("The Yacht")

1. **Delegacia.** Capitão Ferraz is warm. Léo puts a piece of the gold on the counter as proof. Pinho "finds" 40 g in his jacket. Locked up on suspicion of trafficking; cost 3 game hours. In the cell the empty evidence hook for tag 7714, "Cabo Jair", signed out by Ferraz (C7). Walking out before the search, or attacking the desk, closes the route with 3 stars.
2. **The deal.** At the cell bars Léo meets Coronel Bastos, who commands the raid. Ferraz offers to drop the charges for spying on the parade. Léo gets a red shirt and a recorder. Refusing costs 3 more game hours and closes the route without touching the debt (no spiral).
3. **The Marcha Maré Cheia** (invented: red shirts, a drum truck, cause: beach-kiosk licences) walks Av. Atlântica; 40 walkers. Ferraz wants the organiser's folder; Léo does not know it holds Ferraz's own payoff ledger.
   - Listen at two posts: +2 trust. Lift Ícaro Salgueiro's phone from behind (F-hold): +3; fails if Ícaro faces him. Trust 5 opens the raid.
   - **The turn bad:** plant Ferraz's parcel in the support van and tip Pinho; Ícaro is arrested on stage in front of Teo Brandão and his daughter: +5 trust and a bigger raid. Or warn Ícaro instead.
   - **Consequence:** red-shirt walkers swing at Léo for the rest of the game, and Ícaro's voicemail from his child plays once.
4. **Raid window.** With trust 5 or more Ferraz invites Léo to join Bastos’s raid column on Rua Gustavo Sampaio in Leme at **17:00 Day 2**; the convoy leaves with or without Léo. With less, he lets Léo go with no raid and Routes 2 and 3 stay open. There is free time before 17:00 to hedge or find clues.
5. **The raid.** F boards the helicopter on Rua Gustavo Sampaio. Léo watches the tank, two armoured vans, Pinho’s squad pickup and two patrol cars climb Babilônia from the open door. Ferraz rides in the first van. The pilot follows the column while Léo patches the march recorder into the Corujas’ channel. Police and intercepted calls carry distinct subtitle tags and share the campaign dialogue queue. When the tank crushes the gate, Bastos releases the door gun. Mouse movement aims, and holding the primary button spins up the Batuque. Releasing it lets the barrels cool. At full heat the gun stops until it cools. The marked yard defenders and four waves of four hunters fire back. Once they are down, the pilot lands at the compound helipad and Léo continues on foot. The mounted and carried Batuques use separate local models. `scripts/convoy-check.mjs` covers the flight.
6. **The terrace.** Once Tomé yields, Léo reaches Luana on the terrace and the ending begins there. No cable car (removed 3 December).
7. **The Yacht.** The ending plays in the world with the game’s camera (`police-world.ts` `film`): the helipad, where Ferraz reveals his alliance and Luana goes to Tomé; the DOPA holding cell with Léo and Farofa; the yacht at Marina da Glória.

### 5.3 Route 2: the other favela ("The Chair")

1. **Bar do Aurélio.** "You find me a door, I give you men." Pay is small, about R$ 5,000 in total, never near R$ 100,000. Three errands (existing `jobs.ts` tasks `give`, `boost`, `goto`) and a pistol.
2. **The ambush** at the tunnel mouth on the ridge road: two Coruja riders hit his SUV; Léo shoots both and drags Aurélio to cover before a third closes. **If Aurélio dies** the route closes with a plain on-screen reason and a call from Nando listing what is left; no silent lock.
3. **Aurélio's ledger** ("F. - dia 5" every month): Ferraz and Tomé drink together on the yacht (C8). With the kilos he adds six men, without them five.
4. **Assault window 20:00 Day 2.** Vans at Oswaldo Seabra, then a silent walk down Donasanta and the Beco da Coruja. Allies are a **friendly flag that draws fire**, not real AI. Léo frees Farofa first, clears the yard and house, wins the terrace fight and recovers Tomé’s key.
5. **The safe**, R$ 240,000. The code is in the Riachuelo ledger (C6); without it the lock takes a minute under fire.
6. **The pursuit.** Tomé escapes in a gondola. Léo follows in the next cabin and confronts him at the upper station. Aurélio gives Léo a one-shot story launcher to destroy the getaway helicopter.
7. **The Chair.** The story returns to dinner on the terrace. Luana whispers that Aurélio will take the ridge. Léo hands Aurélio to his own men. Farofa walks out of the room.

### 5.4 Route 3: brute force ("Fetch")

1. Earn R$ 100,000 (section 8) with no clue needed and phone Tomé's number. Tomé names the road end.
2. Léo confirms the payment at the gate. Tomé releases Farofa. The dog returns to Léo. At the cable station Léo talks to Luana before she runs for the departing cabin.
3. Léo follows her in the next gondola. After their goodbye at the upper station, the story returns Léo to Farofa’s corner at home. Throw the ball to finish **Fetch**.
4. Paying is possible from inside Routes 1 and 2 until the first shot is fired on the ridge.

### 5.5 The fail ending: "The Courier"

The clock hits 22:00 Day 2 with a route still open. Last image: Léo on a motorbike with a bag on Voluntários at dawn, as the courier was. **A restart keeps the clues and resets cash, weapons and the clock.** If the player is already unwinnable (the money is out of reach and no route is open), Nando rings an hour before and says so. The fail is never silent.

### Calls, map objectives and recording cues

The phone carries the player from scene to scene. Each answered call leaves a short entry in Notes with the task, the contact and any deadline. Selecting that entry highlights its known destination on the map. Clues found in the world can add a more precise pin. A missed call leaves the same directions in a message and can be replayed from Notes. Reloading resumes the current objective. These are the campaign beats for Gates 2–6. The phone supports incoming calls, reply choices, saved Notes and optional clue pins.

| Trigger and voice direction | Player-facing objective and map | What advances play |
| --- | --- | --- |
| **Dawn, incoming from Nando.** Bright and out of breath. Nando has heard from Dani. He asks Léo to drive and tell him about the bag. | **Get on Léo’s motorcycle.** Pin the actual bike beside him at dawn. | Approach Léo’s parked bike and press E. He waits if Léo stops to look back at the ridge (C1). |
| **On the bike.** Léo recounts what Luana told him. At the crash Nando lets the silence sit before asking whose initials are on the visor. | **Look at the crash site.** The ride stops at the bend on Oswaldo Seabra. Notes lists the station, Aurélio’s bar and the money lead. | Inspect the visor and box (C2). Nando names the three choices on the ride. The jeweller can identify the box (C3). |
| **Dani returns Léo’s call.** She wants to talk in person. “On the kerb. Don’t ring the house.” | **Meet Dani on Rua Duvivier.** Pin number 64. If she asks for proof, Notes keeps the open lead to the jeweller. | C2 or C3 opens her confession (C4). Only then does the roof tank become a search objective (C5). Confirm before spending the one-use kilos. |
| **Police.** Ferraz speaks gently at the desk. Pinho gives the parade assignment over the phone after the cell deal. | **Bring the gold to DOPA at Posto 6.** Then **meet the march at Posto 4**. The two listening posts appear in sequence. | Inspect tag 7714 (C7), hear both conversations, take the folder lead and decide how to handle Ícaro. At trust 5, Ferraz gives Léo the Leme muster at 17:00 Day 2. Cover Bastos’s column from the helicopter, then reach the terrace on foot for the Yacht ending. |
| **Aurélio.** Three terse jobs from the bar. After the last errand, his interrupted call gives Léo a reason to hurry back. | **Visit Bar do Aurélio**, then follow the active errand pin. The distress call pins the tunnel mouth on the ridge road. | Reach his SUV and save him to read his ledger (C8). He calls in the vans at Oswaldo Seabra for 20:00 Day 2. Free Farofa, find Luana and open the safe on the way to the Chair ending. If the rescue fails, Nando calls with the doors still open. |
| **Money.** Nando names the paying jobs. Duda gives the pickup and drop over the phone. Tomé calls when Léo first handles a parcel with the owl sticker (C10). | **Raise R$ 100,000.** Highlight only the selected paying job. Track the amount Léo still needs after each hand-in. | Léo can follow the Riachuelo ledger (C6), pursue the gold or keep working. When he has the money he calls Tomé. Only that call pins the meeting point for Fetch. |
| **Closing time.** Each missed muster gets one call explaining who left. Nando’s last warning names an option the player can still take, or says time is running out. | Keep the current debt and **22:00 Day 2** visible. Remove expired muster pins. | An accepted ending clears the other calls. If the deadline expires first, play The Courier and offer the documented restart. |

Record the incoming call, Léo’s answer and the destination instruction as separate ElevenLabs takes with stable screenplay line IDs. On the bike, leave space between lines for the player to see the clue. At each route closure, record a short variant for the doors still open. The contact who gives the instruction also voices the changed plan. Use the English captions as Notes text where a line already gives clear directions. See S11 for casting and line budgets.

## 6. Luana's arc and the three prologue threads

One want explains Luana in all three routes: **she wants the ridge and her own safety**. She was never only a victim: three months ago she and Tomé were together. Every tell has an innocent first reading (the necklace is a gift, the champagne a comfort, the new roof tiles a favour).

| Route | Luana | Dani's kilos | "You, I need working" | The jeweller's gold |
|---|---|---|---|---|
| 1 | a guest in a new dress, then the kiss | Dani is the evidence in the cell corridor, then the leverage Ferraz uses | Tomé yields: "You worked. Good." | the piece Léo puts on the counter is the bribe that books him |
| 2 | manipulates Léo against Aurélio | six men instead of five; Dani is the one who points out the ledger | Léo is now the one who makes Tomé work (he is killed, Léo takes the chair) | in the safe, Léo's now |
| 3 | leaves in the first cabin and says goodbye at the top | the kilos are R$ 50,000 toward the price | "You worked. Good." at the gate | sold at the jeweller for R$ 4,000 (10,000 with the slip) |

Dani's secret is told three different ways (doorstep, cell corridor, a short note in the safe) so a second route does not feel copied.

## 7. Clues

Eleven physical pieces. Clues change costs, never the ending. Each is stored as a saved fact and a Notes entry on the phone.

| id | where | what you find | what it tells you |
|---|---|---|---|
| C1 | Léo’s balcony | a memory of the owl banner above Leme; free | the base; adds the "Casa branca" pin |
| C2 | Oswaldo Seabra bend, or the original wreck on Voluntários | visor "J.A.", the jeweller's box | the courier carried jewellery; leads to C3 |
| C3 | Joalheria, Seu Moacir | slip 7714: sold to Capitão Ferraz, paid in an owl-stamped envelope; a necklace engraved "L." ordered by an owl-shirt man | Ferraz is paid by Tomé; Luana knew Tomé before |
| C4 | Dani on the kerb, Duvivier 64 | she will not talk; with C2 or C3 she confesses | she led them to the door under threat to Bia and hid the kilos |
| C5 | roof water tank, Duvivier 64 | the two kilos (one use, R$ 50,000) | see D9 |
| C6 | Ferragem Riachuelo shutter, Lapa (needs Nando's picklock) | ledger: pontos, guard shifts (change 21:00), safe code | Route 3 payouts, Route 2 safe |
| C7 | the cell hook; Ícaro's folder | tag 7714 signed out by Ferraz; copy of his payoff ledger | proof of the betrayer; Léo hands it to him |
| C8 | Aurélio's ledger, after the rescue | "F. - dia 5", the yacht on Sundays | Ferraz and Tomé are partners |
| C9 | Donasanta and the Beco after dark | east gate, generator box, tower view, kennel | the quiet way in |
| C10 | Duda's first Produto parcel, Farol do Lido | owl-eye sticker | Duda works for Tomé; Tomé calls |
| C11 | the yacht, any route | a three-month-old framed photo of Luana and Tomé | she was never only a victim |

**Chain.** C1 shows the base. C2 leads to C3 (the Ferraz and Luana truths). C2 or C3 unlocks C4 ("come back with proof": the game must say so), which opens C5. C6 gives money and the safe. C7 and C8 are the betrayal proof for Routes 1 and 2. C9 and C11 reward scouts.

**Rules.** Every tell needs an innocent first reading. The ride must not hand over the conclusion (a skeptic found that C2 reading "the courier was a police corporal" talks the player out of Route 1 before it starts; keep that reveal for the cell, C7). Before handing over the kilos the game says that doing so spends them.

## 8. Clock and money

- **Clock.** A saved counter advanced in `frame()`: one game hour per real minute; 06:12 Day 1 to 22:00 Day 2 is 39.8 real minutes. It pauses in story scenes and the map and runs at 0.25x with the Tab wheel open. The phone's weather-hour buttons and map fast travel are off in the campaign. The objective card reads "22:00 tomorrow night" so Tomé's line and the clock agree. Fixed costs in game hours: arrest 3, knockdown 25 minutes. The debt stays R$ 100,000. The prologue's R$ 40 wins over the save's R$ 100 at campaign start.
- **Real windows.** The police leave at 17:00 Day 2; Aurélio's crew moves at 20:00 Day 2. A window that passes closes that route; the player is told.
- **Route 3 money, no clue needed.** Nando names these on the ride:

| Source | Payout |
|---|---|
| six Tomé runs (the Duda delivery mechanic with new payouts), R$ 12,000 each | 72,000 |
| armoured van, Av. Atlântica 10:00 and 15:00, three stars | 25,000 |
| the collector | 20,000 |
| the gold at the jeweller | 4,000 (10,000 with C3) |
| **total** | **about 121,000: 21% slack** |

These are estimates; existing earners pay about R$ 150-350 a minute and only `wallet.earn` exists in three places. **Gate 3 starts with a timed playtest by a player who reads nothing**; payouts are raised, never the clock. The HUD shows the running total and shortfall from minute one.

## 9. Systems to build

Each entry: what exists, what is new, where it lives, how it is accepted. Sizes are the skeptics' honest ones, not the designers'.

### S1. Campaign state and the clock (small)

- Exists: `rio-save` holds cash, kit, stars, look and `work.done` only (`src/client/money.ts` load/write); the hour lives in `light.ts`, starts at 11 on every load, wraps at 24 with no day counter, and the phone weather app can set it.
- New: a `story` key `{ clock, route, trust, flags, clues }` validated in `money.ts` load, reset by New game (clues survive a Courier restart); the clock advances in `frame()` and slaves the hour of day; the phone's hour buttons and fast travel are disabled while `campaign` is on; a Notes app and a debt readout in `hud.ts`.
- Accept: reload keeps the clock and clues; New game clears them; the Courier restart keeps clues and resets the rest.

### S2. The director lives in the open world (medium, biggest change to the story system, every route needs it)

- Exists: `createStory` is called once at Play (`main.ts` about line 486); `quiet` is one flag for the whole run (`director.ts` 31 and 260) and disables gun, heat and street reactions; `MISSION` is treated as `PLAY`; `ui.choose` is yes/no only (`ui.ts` 104); flags are in memory.
- New: start a scene mid-roam from a trigger (a phone call, a door, a zone); a scene-level `live: true` mode where the gun, heat and street stay on; a three-option choice; conditions on flags (`when`); persisted flags (S1). Incoming phone calls that interrupt play.
- Accept: `make check-story` 0.01-0.08 still pass first, then scenes 0.09+ (the opening) are added to it.

### S3. Crew AI and factions (large; the biggest unknown)

- Exists: officer behaviour (`run`, `coverAt`, `sees`) is closure-private inside `createHeat` (`src/client/heat.ts` from about line 140) and tied to stars and police spawns. The combat gym (`src/gyms/combat/sim.ts`) has notice states but runs on a separate court and is not in the city. Nobody except police shoots at the player.
- New: `src/client/crew.ts`: guards with idle, notice (cone and range above), alert and fire; a tower alarm; hostile rounds through `gun.incoming` and `heat.hurt`. Export or copy `run`, `coverAt`, `sees`. A new faction look code `-3` with edits at `city-crowd.ts` 57-63, `city-gun.ts` 158-163, `money.ts` 52 and `cast-person.ts` 27 and 151, so a shot Coruja pays no police heat, no "known 15", no police purse. Expose crouch in `ControllerState` if stealth stays in (it is private to the controller today and sight is 2D 360°). Beyond 38 m guards draw as instanced idle meshes (24-person rigged cap).
- Allies are **a friendly flag that draws fire** and police are **scripted tracers**; neither is AI. Gate 1 builds guards only.
- Accept: a shot Coruja leaves the star count alone; guards notice, alarm and fire; frame gate holds with 11 guards.

### S4. The motorbike ride (medium)

- Exists: watched RIDE scenes follow a car course through `createRide`; `CABIN` is false (`director.ts` 16) so cabins are empty; traffic has `bike.glb` and `rider.glb`.
- New: a bike with a pillion seat and a riding pose for Léo (crowd clip or a seated frame); the ride on `route:` events; Nando's face and voice. **Commit now to the fallback**: a watched jump cut, Nando on the bike and Léo walking up to it, then a scene.
- Accept: both driver choices reach the nearby visor and open all three leads. The campaign clock and phone calls continue.

### S5. Sets and Rooms (large for the base, medium each otherwise)

- Exists: the casa (`casa.ts`, `casa-kit.ts`), `VenueKit` sets (`venue-estate.ts`, `race-venues.ts`), walk-in Rooms (`interiors.ts`, `venues.ts`), `region.pads` (regional.ts 158 and 263), the hillside lane builder.
- New: `src/world/venue-coruja.ts` (the compound, section 10); Rooms for the compound house, the Delegacia and the Joalheria (all Rooms build at boot in `createInteriors`: there is no streaming, so a Room costs boot time); the Beco da Coruja footway; a yacht helideck or pad box.
- Each needs `groundHeight`/`carBlocked` wiring in `main.ts` about 539-566, an `opened` or clearing entry in `geography.ts` for the building it replaces, a radar and map entry hidden behind a discovered flag (Room dots are pushed unconditionally today).
- Accept: collision and ground checks pass; the base never shows before its clue.

### S6. The parade and the plant (medium)

- 40 walkers (12 as the cut) with a red-top variant (crowd tinting does not exist: a small variant), marshals, a drum truck, a stage, banners, listening posts; the **F-hold lift** (rework `mugging.start()` into a hold from behind that fails if the target faces you); the **plant** action; red-shirt walkers swing at Léo afterwards (`street.provoke`). The cause, colours, names and slogans are invented.

### S7. Tomé, the boss (medium)

- One arena, one boss, three arrivals. 600 health, slow, shotgun and heavy melee, pool as cover, yields at 20% in Route 1 and dies in Route 2. Stand-in with no special moves in Gate 1.

### S8. The raid and the assault (medium)

- Route 1: a convoy ride up Estrada Mirante (verify the road first), a ram beat (one generated clip or an in-engine ram), police tracers. Route 2: vans and a silent walk, allies as a flag.

### S9. The endings (medium; two short generated clips at most)

- Yacht: `chopper.ts` helicopter, the berthed yacht (745, 493) with salon anchors, a 3.8 km staged flight; the one new prop is the helideck (fallback: a hover shot or a pad box). Fetch reuses the casa, the dog and the fetch ball. The Chair is an in-engine scene. Courier is a short in-engine scene. Allowed generated clips: G1 gate ram, G2 helicopter on the yacht, about 1.2 MB each, and they must match the live scene on both sides.

### S10. HUD, Notes, map and radar (small)

- The debt line "R$ x / 100,000", "22:00 tomorrow night" and time left; a Notes app on the phone listing found clues and the three doors; a `discovered` flag filter on `venues.dots` and `venueStops` and a `labelShift` entry; the Tab wheel runs the clock at 0.25x.

### S11. Voices, faces, recordings (cost: lines are cheap, faces are not)

- About 190 new recordings (opening 38, Route 1 about 70, Route 2 about 55, Route 3 about 30) plus about 40 one-line clue captions, from `make story-voices` (the prologue's 57 lines are 1.4 MB). Four face rigs (Nando, Ferraz, Aurélio, Pinho or merged into Ferraz) at about 2 MB each. Cast ten voices with Voice Design. Owner listens and approves; no runtime speech.

### S12. Size and performance (a constraint on every gate)

- `dist` is about 157-188 MB against a 60 MB target; cold start 15.8 s against 10 s; 597-730 draws. Gate 1 reports draws and p95 and **pays for itself**: cut Act I assets (the plan is to retire Act I, section 11) and measure. Every face rig and every Room needs an equal cut elsewhere.

## 10. Gates

Every gate is something the owner can play. Verify with `make check`, `make check-story`, `make check-frame` (CPU 8 ms, GPU 10 ms p95), `make check-chaos`, `make check-collide` as relevant, record in `DEVLOG.md`, commit and push per gate.

**Gate 1: Alto da Coruja** (the owner's next item). The base alone, reviewable at `/?at=mirante` and `/?pos=-1860,3359,1.9` on the dev server.
- Step 0, before building: read terrain height at (-1830, 3335), the road end (-1865.7, 3371.3) and the east gate (-1796, 3341) with `cityscan/probe.mjs`; check a possible draw bug at `src/world/city.ts` 283-285 (the hillside branch may ignore `opened`); drive Estrada Mirante and Oswaldo Seabra in the engine; test the Donasanta extension past x -1768. Do not trust the survey figures.
- Build: (1) `venue-coruja.ts` as a `VenueKit`: wall, steel gate (-30,+24), guard hut, tower (-32,+10), forecourt with three parked cars as cover, terrace and pool 24 x 10 m at (-2,-22), helipad slab 14 m at (+27,-12), dog run 10 x 8 at (+26,+10) with the east gate (+34,+6); push `region.pads {x,z,r:48,y}` and a forest clearing; add `heightAt` and `blocks` to `groundHeight` and `carBlocked` in `main.ts`. (2) The house as a bare Room 22 x 14 at local (-2,-2), door in the +z wall, hall, sala, kitchen, Tomé's office NE with the safe; a guest annex 8 x 6 at (+14,-14) with a locked door (the gate rectangle, as `casa.ts setDoor`) and Luana in pose `cower`; the key on Tomé. (3) The Beco da Coruja footway in the hillside data. (4) `crew.ts`, guards only, 8 at first from the roster ids plus tinted extras; the faction look code and its four edits. (5) Tomé as a 600-health stand-in; Farofa in the dog run using the casa dog; Luana in the annex. (6) `mirante` in `venueStops` behind a debug flag, `venues.dots` filtered by `discovered`. (7) A `check-frame` scenario `coruja` at the gate and on the terrace, and `check-collide` on the compound, wired into the Makefile.
- Owner can: stand on the balcony and see the white wall; walk up Donasanta in the dark and creep to the east gate; drive Estrada Mirante to the front gate; get shot at by guards that notice and alarm; free Farofa; open the annex with Tomé's key; reach Luana; shoot Tomé; take the safe.
- Stubbed or out: story, clues, clock, Nando, voices, station, helicopter, allies, other routes, boss special moves, guard cover movement. The helipad is a slab. Report draws and p95; defer the Act I asset cut's measurement to gate 2 but start it.

**Gate 2: call and ride.** Director changes first (S2), proven with `check-story` 0.01-0.08; then the saved clock and campaign state (S1), Nando's face and voice (about 24 lines), the ride and its three stops (S4), the three doors, the debt line and Notes (S10); the Act I asset cut. Docs pass (section 11) lands with it.

**Gate 3: Route 3 end to end.** The timed playtest of the money first; Tomé runs, the armoured van, the collector, the gold; the payment scene; Fetch; The Courier; the HUD debt line. **First completable game.**

**Gate 4: Route 1.** Station Room, cell, deal, parade, lift, plant, trust, convoy, Tomé fight, Ferraz's betrayal, helicopter, yacht.

**Gate 5: Route 2.** Aurélio, errands, ambush, ledger, assault, the safe, The Chair.

**Gate 6: clues and polish.** Fill the clue spots, name checks, docs pass, the OpenGame and degencity.ai deploys.

## 11. What happens to the four-act campaign and Act I

Act I (`game-content/story/act-1.md`, `src/story/stage/act-1.ts`, scenes 1.01-1.15) is frozen behind `?story=1.01` on the dev server and removed from the shipped flow; **GAMESHEET lines 5, 7, 16 and 20 and PRODUCTION.md line 3 are rewritten in one pass when Gate 2 lands**. Acts II-IV move to `game-content/story/archive/`. Keep for reuse: Nando, Ferraz, Dani and the Posto Onda forecourts. Drop Lia, Davi, Faísca, Gilvan and the Meia Chave line. Rename the barber Caio so Luana's brother keeps the name. The E11 job runner stays as the free-roam money engine. The Santa Teresa estate stays unused. Its assets are the cut that pays for the new ones.

## 12. Cut order if time runs short (jam closes 2026-12-18)

No cut removes a route or an ending; it stages a cheaper version. In order:
1. Allies stay a friendly flag.
2. The parade drops to 12 figures and banners.
3. The helicopter on the yacht becomes a hover shot or a pad box on the stern.
4. Route 2's Tomé fight becomes a scripted kill.
5. The Route 1 raid police stay scripted tracers.

Minimum honest ship: the base, the opening, Route 3, then Route 1 as a scripted raid.

## 13. Risks and the problems the skeptics found, with the answer

| Problem | Answer in this plan |
|---|---|
| Hostile armed non-police AI does not exist | S3; guards only in gate 1; allies are a flag |
| The director cannot host the game (one-shot, quiet, yes/no) | S2, first in gate 2, guarded by `check-story` |
| The motorbike ride cannot be built as written (empty cabins, no pillion) | S4 fallback committed now |
| Nothing stores a clock or campaign state | S1 |
| The base geography is unverified (never driven, raw heights) | Gate 1 step 0 |
| Budget is already blown (188 MB vs 60 MB, 15.8 s vs 10 s) | S12: every addition pays; cap faces |
| R$ 100,000 unreachable without a clue / zero slack | one payout curve, 21% slack, timed playtest, payouts not clock (section 8) |
| The kilos dominate or vanish | D9: R$ 50,000, once, warned |
| Unfair soft locks (refusing the deal twice, Aurélio dying, losing the kilos) | every closed route gets an on-screen reason and a Nando call; refusing costs time only |
| Solo rush at the base | the riders move Luana; a setback, not an ending |
| Route 1 had no final boss, and its spy quest was unconnected to the plot | Tomé is fought in Route 1; the protest folder holds Ferraz's ledger, so the stolen information is what Ferraz needs |
| The deadline never bites in scripted routes | the raid and assault are real windows that leave without the player |
| Canon: R$ 40 vs R$ 100; the necklace is on Luana but "in the bag"; the gold "is here" but also in the safe | **Check screenplay 0.03-0.08 before writing C3**; R$ 40 wins; Léo carries only the piece he keeps |
| Real-favela combat | Donasanta silent, shooting past x -1768, the ambush on the ridge road |
| Night lighting is shelved and the light limit is three | day windows where possible; guard cone shorter at night; check-frame at the base |
| The turn bad and parade content | invented movement, colours, cause, slogan and names; a chosen wrong with visible cost; name check before shipping |
| Two characters named Caio; Jair vs Aurélio | rename the barber; one name per person (Aurélio, Cabo Jair is only the tag name) |

## 14. Before shipping

Name-check Ferraz, Pinho, Aurélio, Ícaro Salgueiro, Teo Brandão, Maré Cheia, Maré Branca, Os Tamanduás and Alto da Coruja for real people, parties and places. Check the OpenGame rules (no ads, payments, crypto, account, tracking; content notice and a single Play). Record tools, prompts, dates and permissions for every generated asset in `DEVLOG.md`; the owner reviews media.

## 15. Questions that are the owner's

1. **Is Nando the friend on the bike?** Recommended yes (body, voice and jobs exist). Alternative: a new friend, which costs a model, a face rig and a voice.
2. **Is the 39.8-minute running clock right?** Recommended yes. Alternative: a staged deadline that only moves at story beats; cheaper, but the money route stops mattering.
3. **Is Act I retired and frozen?** Recommended yes. Alternative: keep it as an optional Day 1 money tutorial, at a cost in build size and doc consistency.
4. **If time runs short, which route is staged cheapest?** Recommended: Route 2 (allies as a flag, a scripted Tomé kill); Routes 3 and 1 get full builds.
5. **Where is the base?** The working ridge set is described in section 4.1.

Campaign map fast travel starts after the visor. Selecting a lead unlocks its meeting place. The completed SUV encounter, police muster orders and first ridge warning open further stops. Travel uses the meeting drop-off with Léo’s bike and keeps the current objective. Settings → Cheat codes lists successfully entered codes for reuse on this browser across playthroughs.
