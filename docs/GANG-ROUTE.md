# Gang route: Os Marimbondos (plot sheet)

**Original draft for owner review, 2026-12-10.** The build table records implementation and verification. This sheet answers the owner's feedback of 2026-12-10. That feedback asked for three things: the Aurélio questline becomes the legitimate "earn it" route, Nando pushes Léo toward it, and a real gang questline is added. Three writing drafts and three judges fed this sheet. Every line the judges flagged as cringe has been cut or rewritten. The research brief, with file references, is in the session scratchpad and is not shipped.

**Revised later on 2026-12-10.** The owner said Bar do Aurélio is now the legit "raise the money" route and the two routes must not share places. A Tijuca draft (Morro do Borel) followed. It is withdrawn.

**Revised 2026-12-11: the compound is on the Tabajaras.** The owner's notes, quoted:
- "on Morro do Borel (Tijuca), is wrong, its Tabajaras".
- "Aurélio's bar has nothing to do with this campaign".
- "dont make the car you get a sports car after the bar lol".
- After saving the leader, "they get revenge on the rat, boat mission, underwater on beach, rat is on beach. and then the colum combat".

The crew's compound now sits on the Copacabana face of the Tabajaras favela, on the playable map, as one hill of connected places (§3). G2 is a Copacabana drive in a beat-up car (§6), and G5 is the hit on the rat from the surf (§6). No beat leaves the square, and no place is in Tijuca. A private layout brief sets the structure: a hub with wings, the entry at the foot and a back route. Four private reference images set the mood: a paredão going up on a laje at golden hour, dancers rehearsing barefoot on a bare roof, a night baile on a fenced court, and a dungeon-hub map. The concept paintings made for the Borel serve as mood boards for each wing. None of these are traced or reproduced, and no real person in them appears.

### Built

| Slice | Beat | State | Where |
|---|---|---|---|
| S1 | Compound core: Lurdinha's boca and speed bump, the quadra, Casa do Neblina with the pool laje | Built, code only | `campaign/gang-compound.ts`, places in `campaign/gang-places.ts`, pads and clearings in `world/geography.ts` and `world/regional.ts`; `make check-gang-places` |
| S1 | The lead at breakfast: Find Neblina (Léo 5.00.01) | Built | `campaign/play.ts`, `campaign/gang.ts` |
| S1 | G1 hookup: walk into Pluma Dourada, 5.01–5.02 mid-campaign through the story bridge | Built | `client/main.ts` playStory, `story/director.ts` `through`/`onDone`/`flags` |
| S1 | G2: the beat-up `barca` sedan (commuter tune, dull silver) waiting on the Atlântica's beach carriageway past Djalma Ulrich, Thaís and Bruna leaning out of the rear windows (as passengers, so the car's own sweep never floors them), two Coruja bikes that ride a lane over level with the back doors and a silver hatchback off the rear quarter, two stars held until the boca clears the heat, the viatura pulled in at the kerb below the boca once the sedan is clear, three lookouts at Lurdinha's; barks 5.90 | Built | `campaign/gang-drive.ts`; `make check-gang-drive` (45 km/h, no flights) |
| S1 | G3: park at the quadra (stopping at the gate on the Ladeira, or getting out there, counts), the girls lead the walk up to the Casa and wait either side of its back gate, the vouch 5.03 (Bruna's take follows the drive; her line 5.03.02 on the rehearsal line she steps out of), then "Stay close" | Built | `story/stage/vouch.ts`; `make check-campaign-gang` |
| S1 | Voices: Tiziu and Sorriso on Pioneer (take A1); faces for every new line | Recorded | Tiziu (`serginho`) and Sorriso (`faisca`) have no face rig and stay out of close-ups |
| S2 | The wings: the party laje with its paredão, the rehearsal roof, Bar do Jurandir, the stash and armory house, the lookout. Each sits on the slope with its floor flush with its beco, a short concrete ramp up from the beco where the slope dips under the edge (`wingApproaches`), and a walk to the quadra | Built, code only | `campaign/gang-wings.ts`, marks and walks in `campaign/gang-places.ts`; frames and clearings in `world/geography.ts`; `make check-gang-places` (365 m from the bar, no survey house on a wing or its walk, no step over 0.5 m in 10 cm, flush entries) |
| S2 | Survey houses under the wings and on their walks are dropped by id (`gangOpened` in `world/geography.ts`, spread into `opened`) rather than levelled with pads: the face is about 1:1, and a pad would terrace it | Decision | Twenty ids, seven of them on S1's back route, which ran through houses and could not be walked |
| S2 | Baile dressing on `flags.gangBaile`: bunting, the projected MC on the end wall, DJ Toninho's booth and LED sign, the LED speaker rig, 18 dancers (no Coruja, crew, streetwalker or stripper skins), emissive fixtures; Neide's kiosk opens on the court side. At dawn the same court is littered, the bunting down and the night's last people on the walls with their phones out | Built | `campaign/gang-baile-set.ts`. The night crowd was cut from 38 to 18: at 38 the quadra's CPU p95 went from about 9 to 30–50 ms on High (24 rigs); at 18 it is within the run-to-run noise of the quadra without the baile on High and Low. GPU median on High rises from about 2.8 to 4.4 ms |
| S2 | G6: the garage scene at the end of G5 leads into golden hour; the party laje at golden hour (5.20), the MC at the boca (5.21), the baile as free play (a skewer at Neide's for R$ 10, or hold F there to skip to dawn; barks 5.91), the batismo (a twenty-second count against Biel, two soldiers and Tiziu, health floored at 1, a drawn gun takes the count back to zero), the gun butt, Kauã's phone clip, 5.22.09–10 over black, and Hospital do Leme by the knockout rule (from a 06:00 batismo with no ally, Day 2 15:00) | Built | `campaign/gang-baile.ts`, `story/stage/paredao.ts`; Quest jumps `gang:roam`, `gang:baile`, `gang:batismo`; `make check-campaign-gang` runs it from breakfast to the hospital |
| S2 | Kauã's clip `public/film/cutscenes/gang-batismo.mp4`: 10 s of the running game at the dawn court through the scenery camera, cropped to a vertical phone frame on black: the fight, the last floodlight, the step where Bruna stands, Neblina's arm with the focus hunting | Built | `make gang-batismo-film BASE=…` against a dev server |
| S2 | Voices: Biel and Kauã on Pioneer (take A1); faces for every new line, Biel on `gilvan-30` | Recorded | |
| S3 | G4: "Stay close" waits for 15:00 at the Casa's back gate (hold F there to go up now); the set-up 5.04 on the pool laje (Kauã's radio, the clippers, the phones in the bucket, the boots insert); the live window with Léo seated, feet locked, the pistol in hand and Stand (F) on screen throughout; Fabinho walks round behind Neblina, hand under the shirt at +0 (the draw), gun out at +1.6 s, fires at +2.4 s. Shoot him before the hand: early shot; between the hand and the shot: kill first; F after the hand: Léo takes the bullet (35 damage, a gauze band on his shoulder for the rest of the route); nothing: Neblina's arm, a sling to the end, no ally; shoot anyone else: Tiziu puts Léo down and the window starts again. `flags.gangAlly`, `gangShoulder`, `gangSling`, `steps.gangBucket`, decision `gang:bucket`. The table after 5.05 (one scene, its lines picked by the outcome), the close 5.06 (the "F." phone, Ferraz, Sorriso, the beach invite), then Neblina goes out the back gate and down the back route | Built | `campaign/gang-bucket.ts`, `story/stage/bucket.ts`, `campaign/gang-wounds.ts`, `seat()` in `world/controller.ts`; Quest jump `gang:bucket`; `make check-campaign-gang` plays it in the run from breakfast and then all five outcomes from the jump |
| S3 | 5.05 is one scene, not 5.05a–e: the screenplay parser takes numeric scene ids only, so its lines are gated on the outcome flag (`when`) | Decision | |
| S3 | Shots from the pool laje: the gang sets block on their 2D footprint, so above the Casa's parapet the Casa no longer stops a round (`blocks(x,z,r,y)` in `campaign/gang.ts`) | Built | |
| S3 | Voices: Fabinho on Pioneer (take A1, figure `local-flanelinha`, no face rig); Ferraz's phone line on his existing voice; faces for every new line | Recorded | |
| S2 follow-up | Bar furniture collision, QA roam without the scheduled bucket pull, revised soundcheck and moto-taxi staging, separate skewer and hold points, court lighting, subtitle-only blackout, and signed hospital arrival | Code updated | Browser verification and a fresh phone video still pending |
| S3 | Verifier fixes: Bruna cuts Neblina's hair with both hands at his crown and his head down; Fabinho on the flanelinha skin without the rag and sandals, in black lace-up boots, a pistol in both hands on the draw; Léo's seated pistol rests low and right so it never covers the table; the dead fall the way the shot sends them (`fallToward`); the wrong-man retry clears the blood and refills the magazine; Tiziu stands up three-quarter to the table after the shot; the G4 close directs Léo to the back gate | Built | `campaign/gang-wounds.ts` (`noWings`, `dressFabinho`, `reach`, `bower`), `story/stage/bucket.ts`, `client/city-gun.ts` (`lowered`) |
| S3 | Bruna's wings come off only in part: on passista-gold the feathers are welded into the body skin and bound to the same back bones as the skin, so a cut by depth leaves short feathers over the shoulders. A wingless passista skin is the fix | Open | |
| S4 | G5 from Casa do Neblina’s back gate. Posto 5 surf hit, speedboat around the Forte, Marina da Glória mooring, motorcycle chase, garage scene and G6 | Simulation and campaign playthrough passed | `campaign/gang-boat.ts`, `world/boat.ts`. Load game `gang:boat`, `gang:escape`, `gang:harbour`, `gang:motorcycle`, `gang:garage`. Run `make check-boat` or `make check-campaign-gang ARGS=--g5` |
| S5 | G7 hospital wake and curb scene, then G8 in Biel’s pickup to the front gate | Convoy reached the gate at 4440 on 2026-12-11. The intermittent walkout was repaired in the follow-up. | Load game has Hospital do Leme and Bonde checkpoints. The parked crew waits on Rua Gustavo Sampaio. The raid freezes the deadline, restores the lead pickup after a loss and holds below the last launcher. |
| S6 | G9 gate to east wicket, kennel, compound fight, bedroom and both Neblina endings | Both endings reached at 4440 on 2026-12-11. Follow-up play and staging checks are pending. | Load game `gang:gate` and `gang:assault` start on the road with the Patrol Rifle. The on-foot fight has 12 Corujas, up to six active and two relief groups of three. The five-resident rule and the arrival, kennel and halfway recovery points still apply. The photo and safe are optional. |
| S6 | Nando’s breakfast pitch and the new lines in both ending cuts | Recorded and packed | 13 spoken lines and 13 Claire solves. Bruna keeps `passista-gold`. Pluma’s supporting dancers use three existing beach cast skins. |
| S6 | Full route from breakfast to both endings | The 2026-12-11 browser check stopped on a script error at G9. | `make check-campaign-gang-route BASE=http://127.0.0.1:4440` now follows both films through credits to the results titles. Chrome aborted at launch on the follow-up. The full rerun, the dawn-to-ending timing and the no-code run through G2 are pending. |

### Review run · 2026-12-12

The breakfast route reached Dia cinco, the yacht, credits and results on one regular save. A short change of character models during Peixe’s dive keeps held steering and throttle at the helm. Releasing a key, leaving the tab, opening a menu, a cutscene or a pause of 650 ms or more clears the corresponding input.

### Performance pass · 2026-12-11

The Tabajaras sets stream in nearest-first, one per frame within 130 m, with a 155 m unload radius. The 5.20–5.21 cut keeps the party roof and the boca ready for the camera. The quadra kiosk and bunting, the paredão, the rehearsal dancers and Jurandir's regulars switch by visibility. Static instances share finishes across sets. Small props skip the shadow pass, and the broad casters stop casting beyond 100 m. The quadra, clinic and party laje use emissive fixtures and the existing world light.

The 12 m full-rig ring fits up to eight people within the graphics-tier cap, with mission and forced figures ahead of street extras. The court reserves full rigs for up to six nearby crowd members and uses the distance batch for the others. Named actors in live scenes such as the bucket and the batismo keep their detailed rigs. The bucket starts after its cast is ready or its existing six-second fallback expires. The opening cast gets the preload slot, and later actors download during idle time.

Compared with the pre-pass worktree at `62a79d6`, the local stream check counted 27 → 9 visible compound instance batches at the boca, 51 → 12 on the climb, and 43 → 14 by the quadra. Shadow-casting batches fell from 26 → 2, 48 → 2, and 40 → 3 respectively. These are counts of compound meshes in the scene graph. Whole-frame draw counts, frame-time percentiles and bucket and boat heap samples remain pending because Chrome stopped during launch under the sandbox. [Checkpoint profiling](PERFORMANCE-PLAN.md#gang-route-checkpoints)

Rules this sheet follows:
- All crews, people and police marks are fictional. Every street, beach and hill is real and on the playable map.
- **The gang route never enters Bar do Aurélio or its walled yard at the top hairpin of the Ladeira dos Tabajaras (−1314, 5160).** It never meets Aurélio, Valmir, Duda or any of Aurélio's crew; those belong to the legit route (§8). The two routes share only the public Ladeira road. Every gang place is on the Copacabana face of the hill, at least 350 m from the bar, and the gang route never drives above the quadra bend, about 400 m up the Ladeira (§3).
- Alto da Coruja geometry stays as it is, and `tools/world/prepare-babilonia.py` is not run.
- Sexual content is suggestive at most. The club scene is the end of a samba show, with no poles.

## 1. Where the route sits: breakfast at Farol do Lido

Nando saves three leads in Maps at the Farol do Lido table. He recommends paid work with Seu Aurélio. The player can put the phone away, follow a lead, or change the route later. **P → Maps** opens the phone and **M** opens the same leads beside the full street plan.

| Maps entry | Contact | Saved track | First destination |
|---|---|---|---|
| Go to the police | Ferraz | `police` | Posto 6 |
| Paid work | Aurélio or Duda | `rival` or `money` | Tabajaras or Farol do Lido |
| Find Neblina | Neblina | `gang` | Pluma Dourada |

The two jobs retain their own steps, rates and outcomes. Switching away from Neblina releases his mission actors and controls. Returning during the drive, rooftop encounter, boat trip or Batismo marks a reachable checkpoint. Interact there to resume. The brief blackout leading to the hospital and the committed convoy remain scripted. The first line from Léo waits until the phone closes so it matches the destination he actually follows.

### Earlier draft of Nando’s pitch, superseded by scene 5.32
The playable breakfast uses a recorded version of this exchange in 5.32. In the longer version, Nando puts his fork down before he starts.

| # | Speaker | PT-BR | EN subtitle |
|---|---|---|---|
| 1 | Nando | Uma coisa antes. Vão te falar do Neblina, da boca no pé da Tabajaras. | One thing first. People are going to tell you about Neblina. The boca at the foot of the Tabajaras. |
| 2 | Nando | Não vai. Lembra do Juninho do lava-jato? Acharam ele numa caçamba na Figueiredo de Magalhães. Por um celular. | Don't. Remember Juninho from the car wash? They found him in a skip on Figueiredo de Magalhães. Over a phone. |
| 3 | Léo | O Tomé também mata, Nando. | Tomé kills people too, Nando. |
| 4 | Nando | E tu chorou três dias quando o Farofa comeu chumbinho. Tu não é bandido, Léo. | And you cried for three days when Farofa ate rat poison. You're not a bandido, Léo. |
| 5 | Nando | O Seu Aurélio é gente boa. Puxou doze anos, saiu, abriu o bar, comprou um reboque. Tem serviço e paga na mão. | Seu Aurélio's a good man. Did twelve years, came out, opened the bar, bought a tow truck. He's got work and he pays cash. |
| 6 | Nando | Escuta ele. Faz o que ele mandar. Tem fé, irmão. | Listen to him. Do what he says. Have faith, irmão. |

What happens after the pick:
- **Neblina.** Léo says "Me passa o endereço da Pluma." (*Give me the address for the Pluma.*) Nando stands up and puts his helmet on, leaving no money on the table. The bill is R$ 36. Nando: "O café é por tua conta." (*Coffee's on you, then.*) He doesn't drive Léo anywhere on this route. Check that no later step assumes Nando is riding.
- **Aurélio.** Léo: "Tá. Me leva no Aurélio." (*All right. Take me to Aurélio.*) Nando: "Isso. Te levo lá." (*That's it. I'll ride you up.*)
- **Police.** Unchanged.

New menu wording for play.ts:34-37:
- **Work for Seu Aurélio.** "Paid jobs from the bar at the top of the Ladeira dos Tabajaras, then Duda's runs. Earn the R$ 100,000."
- **Find Neblina.** "Pluma Dourada, Av. Atlântica at Djalma Ulrich, before the band packs up. Nando says no."

## 2. Logline and arc

**Logline.** Léo has R$ 40, a dog to get back and a woman who opened the door. At the end of a samba night he walks into Pluma Dourada and asks the one man who wants Tomé's hill. Neblina runs the Copacabana face of the Tabajaras, from the boca on Siqueira Campos to the houses under the ridge. He wants Babilônia, the hill that sells to Leme and the whole beachfront. Neblina doesn't lend money. He lends a crew, but only after Léo has driven for it, shot for it and bled for it.

**Arc.** At breakfast Léo is "o da Luana", Luana's guy, the man the whole morro pities. The crew never calls him Léo. To them he is **"Santa Marta"**, after his hill, until Biel calls him *cria* (one of ours) at the hospital kerb. Every mission wins him something and costs him something:

| Mission | Léo wins | What goes wrong |
|---|---|---|
| G2 The drive | The girls vouch for him | Tiziu asks how the Corujas knew which car. Léo is now the suspect |
| G4 The bucket | Neblina's life and an ally (if he reads it) | The cop was brought in by Sorriso, Neblina's oldest friend, and the raid is still coming |
| G5 Posto 5 | Sorriso is dead on the sand | Peixe jumps overboard, and Léo takes the speedboat and motorcycle to the marina garage |
| G6 Batismo | He's in, at dawn on the court after the baile | The watch "runs over", and he wakes up hours later in Leme |
| G8 The convoy | The convoy reaches the gate | Kauã's radio goes dead mid-sentence back on the Tabajaras |

**Order, as the owner gave it.** Save the leader (G4). Straight after, take revenge on the rat (G5: the boat, Léo in the surf, the rat on the sand). Then the column combat (G8). The baile and batismo (G6) and the hospital wake (G7) sit between G5 and G8, because the batismo's knockout is what puts Léo in the hospital bed where the convoy collects him.

Nobody in the script explains what Léo is becoming. Nando says it once, at breakfast, and Léo doesn't listen.

## 3. Copacabana: the Tabajaras compound

### The ground
The Tabajaras is the favela on the hill behind Copacabana, between Rua Siqueira Campos and the Botafogo saddle. Everything below is on the playable map, in game metres (+x east, +z south, `?pos=x,z,yaw` opens a spot). Heights are ground metres from `scripts/probe-heights.mjs` on 2026-12-11.

| What | Where | Notes |
|---|---|---|
| Ladeira dos Tabajaras | From Rua Siqueira Campos at (−780, 5698), 12 m, up through the first bend (−815, 5630), the lower bend at (−879, 5559), the long east-facing run past (−1004, 5494) to the quadra bend at (−1066, 5465), then up (−1144, 5374) and (−1238, 5234) to the hairpins at (−1291, 5156) and (−1171, 5181) | `regional.json` ways `42161338` and `622500513`. About 700 m from Siqueira Campos to the Rua da Coroa junction, 800 m to Aurélio's hairpin. The two hairpins are tight (4–5 m centreline radius). |
| Bar do Aurélio, legit route only | The walled yard at the top hairpin, (−1314, 5160), 58 m | `tabajarasYard` in src/world/geography.ts. Out of bounds for the gang route. |
| Ferragem Tabajaras (clue C6, police and money routes) | Rua Siqueira Campos pavement at (−812, 5694) | 55 m below the boca. Left as it is. |
| The Copacabana face | Survey houses between x −1150 and −900, z 5400 and 5550, from about 30 m at the road up to 100 m under the trees | Part of the 1,183 houses `make prepare-tabajaras` added (box "lower Ladeira dos Tabajaras"). Mapped stairs climb through it from the quadra bend: ways `535846702`, `535846704`, `535846706`, `535846709`, `535846707` and `535846712`. |
| The upper favela | Survey houses between the Ladeira's upper run and Rua da Coroa, x −1250 to −1100, z 5250 to 5350 | Within 100 to 200 m of Aurélio's bar, so the gang does not use it. |
| The Cabritos side | Survey houses along Rua Euclides da Rocha, x −1600 to −1450 | Its only road leaves the Ladeira 80 m from Aurélio's yard, so the gang does not use it. |
| The ridge | Morro de São João, 130 to 186 m, east and north-east of the face | Forest. It hides Pão de Açúcar from the whole Copacabana face (186 m at about (−713, 5299), on the line to the peak at (2347, 3792)). The face looks south-east over Copacabana to the sea. |

### The compound: one hill, a hub and wings
The crew holds the Copacabana face as a set of connected places. The boca is at the foot, the quadra is the hub halfway up, and the wings are reached from it by becos and stairs. Cars stop at the quadra; above it everything is on foot. Distances are straight lines from Bar do Aurélio.

| Place | Centre (x, z) | Ground | From Aurélio | What it is | Missions |
|---|---|---|---|---|---|
| **The boca** | (−812, 5636), on the Ladeira's first bend, 60 m up from Siqueira Campos | 20 m | 690 m | Where the drugs are sold and the lookouts sit: two plastic chairs, a parasol, a radio on a chest freezer and a pile of tyres. **The police line is the speed bump at (−806, 5648).** A viatura stops there with its lights on, and a car that crosses it has entered the favela. | G2 cop chase ends; G6 the MC arrives |
| **The quadra (hub)** | (−1040, 5468), beside the quadra bend, about 400 m up the Ladeira | levelled to the road, about 31 m | 410 m | A fenced concrete football court, 28 × 16 m, cut into the slope with its long side on the Ladeira and its gate on the road. A tall retaining wall of house fronts runs along the uphill side, with a raised concrete step for the crew. The short north-west end wall is painted white for the projector. Chain-link fencing tops the walls, with two floodlight poles. The mapped stairs leave from three of its corners. On baile nights it gets triangle bunting, a face projected on the end wall, a DJ booth with a lit LED sign and the speaker rig. | G2 car parks; G6 baile and dawn batismo; G7 and G8 radio |
| **Casa do Neblina and the pool laje** | (−945, 5397), at the top of stair `535846712`, the last houses under the trees | 100 m | 440 m | The "mansion": four storeys of bare brick with a tiled front, a bolted-on glass balcony and a steel gate onto the beco. The ground floor is the counting room. The roof holds a fibreglass pool under a plastic awning, four blue water tanks on a block plinth, a plastic table, string lights and a half-oil-drum churrasqueira. It looks south-east over the Copacabana rooftops to the sea. | G3 the vouch; G4 the bucket |
| **The party laje** | (−905, 5452), the highest roof on the face's east edge | 72 m (roof 77 m, flush with the beco on its north side) | 500 m | A big open roof built for the paredão: black speaker cabinets on the edge, horn tweeters, moving-head lights on top and a hand-painted wasp canvas across the front. It faces south-east over Copacabana. The golden-hour light comes over the shoulder, from the west. | G6 golden hour |
| **The rehearsal roof** | (−975, 5470), up stair `535846709` east of the quadra | about 55 m (roof 57.5 m) | 460 m | A bare laje with a water tank and a phone on a speaker. The girls rehearse there barefoot. It is the backdrop for the G3 vouch's cutaways. | G3 |
| **Bar do Jurandir (the crew's boteco)** | (−999, 5505), across the Ladeira from the quadra gate | 36 m | 465 m | A tiled counter, a sinuca table under a fluorescent tube, plastic tables spilling onto the road edge, a television and a karaoke machine. Tiziu drinks there. | G3, G4 cutaways; G6 |
| **The stash and armory house** | (−1047, 5410), at the top of stair `535846702`, above the quadra | 72 m | 370 m | A narrow house with a steel door. Weapons and vests sit in feed sacks, with a pickup bed's mount on the floor. The convoy kits up from here. | G7 insert; G8 kit |
| **The lookout** | (−880, 5375), on the ridge spur above the Casa, at the forest edge | 133 m | 485 m | A plank platform on a boulder with a plastic chair and a radio aerial. Kauã watches the Ladeira foot and Siqueira Campos from it. | G4 radio; G8 radio |
| **The back route** | From the Ladeira at (−932, 5525) up stair `535846707` to (−933, 5492), a short new beco west to stair `535846712` near (−955, 5462), then up to (−928, 5407) and the Casa's back gate at (−938, 5398) | 39 → 100 m | — | A narrow beco and stair through the houses, about 150 m long. It links the lower Ladeira, on the boca side, to the top without crossing the quadra. It is Neblina's way out, and the crew's way down when the police come up the road. | G4 (Neblina leaves by it); G7 |

**The rule against Aurélio, checked.** Every wing above is at least 365 m from the bar. G2 drives only as far as the quadra bend, so the gang's cars never reach the Rua da Coroa junction (705 m up) or the hairpin (800 m up). Aurélio's crew drives past the quadra on the public road, and nobody stops them. Aurélio is never named on the gang route, except by Nando (§1).

### The bars (all fictional)
| Bar | Where | What it is |
|---|---|---|
| **Tem de Tudo da Lurdinha** ("Lurdinha's has everything") | At the boca, on the uphill side of the first bend, (−820, 5640) | A birosca: a hole in the wall with a roll-up steel shutter, a chest freezer of beer and Guaraná, loose cigarettes, gas bottles and phone credit. Dona Lurdinha, in her sixties, sells to everyone, including the police at the speed bump. The lookouts' radio sits on her freezer. |
| **Bar do Jurandir** | Across the Ladeira from the quadra gate (above) | The crew's boteco. It belongs to Seu Jurandir, a retired bus driver. |
| **Barraca da Neide** | A tin kiosk inside the quadra gate | Opens on baile nights only, selling churrasquinho (meat skewers) on a grill, beer from a cool box and cachaça in plastic cups. Neide, in her forties, is the last one cleaning up when the batismo starts. |

## 4. Map

**Everything is inside the playable square.** The gang route needs no new district, no region rebake and no tunnel. Here is what exists today and what the build adds:

| Exists | Where in code | Used for |
|---|---|---|
| The Ladeira, Siqueira Campos and the Copacabana grid | src/world/data/regional.json (do not hand-edit) | G2 drive, G8 |
| 1,183 survey houses with sheet roofs and tanks | `tools/world/prepare-tabajaras.py` → `make prepare-tabajaras TAB_ARGS=--write`, checked by `make check-tabajaras` | The face's fabric |
| Mapped stairs on the face | regional.json `steps` ways listed in §3 | Becos to the wings |
| Forecourt pads that level ground and keep houses off | `region.pads` in src/world/regional.ts, `tabajarasYard` in src/world/geography.ts | Precedent for the quadra pad |
| Tree and house clearings | `clearings` in src/world/geography.ts | Precedent for the wings |
| Copacabana sand and swimmable sea | src/world/beach-ground.ts, `swimFloor` in geography.ts, controller.ts swimming | G5 (check Arpoador first) |

The build adds:
- A level pad for the quadra and clearings for the Casa, the party laje, the rehearsal roof, the stash house and the lookout, in code (geography.ts and regional.ts), never in `src/world/data`.
- A procedural set for each place (VenueKit, in the style of rival-boteco.ts), placed at the coordinates above.
- Walkable becos where the mapped stairs do not join.

Pass 1 of the Tabajaras walk (docs/HANDOFF-TABAJARAS.md) found that the survey houses do not form streets. The wings therefore bring their own walkable ground.

**Drive distance.** From Pluma Dourada to the boca is about 2.0 km by the G2 route (§6), and to the quadra about 2.4 km. That is about three real minutes with the chase.

## 5. Cast

**The crew: Os Marimbondos ("the wasps"), the Copacabana face of the Tabajaras.** The crew mark is a small black wasp tattoo on the back of the right hand. In the raid HUD and on combat armbands, the Marimbondos use green and the Corujas use red. The crew’s story mark remains the wasp. The Corujas stay the only enemy crew; no second rival gang is added.

**Base: the Tabajaras compound** (§3): the boca, the quadra and the wings, with Casa do Neblina at the top. It is on the playable map.

### Cast table

| Name | Nickname | Age | Role | Look (short) | Defining line | Placeholder skin until modelled |
|---|---|---|---|---|---|---|
| Robson Teixeira | **Neblina** ("fog": never there when the police arrive) | 36 | Boss of the Tabajaras' Copacabana face. Wants Babilônia. | Tall and lean, pale grey eyes, a silver São Jorge medal, a cheap black digital watch he checks constantly | "Do cachorro eu sinto muito." | `davi-19` (or the gym `davi.glb`) |
| Thaís Teixeira | Thaís | 26 | Neblina's sister. Runs the money. Only she calls him Robson. | Slicked low bun, long white nails, chews gum, a tiny wasp behind her ear | "Se arranhar o carro, tu paga. Se me arranhar, ele te mata." | `carol` |
| Bruna Lopes | **Bruna da Pluma** | 24 | Passista (lead samba dancer) at Pluma Dourada. Fires a revolver from the car. Bait on the beach. | Gold sequin bodysuit under a black satin bomber; her feathered costeiro (backpiece) rides on the back seat | "Na cara não, que ele é bonitinho!" | `passista-gold` (the former `stripper-carnaval` skin, renamed on 2026-12-11, not yet re-dressed) in the club, the car and the vouch: `bia` has no face rig, and Bruna talks in close-up |
| Anderson Lima | **Tiziu** | 35 | Neblina's right hand. Distrusts Léo. **Becomes the ally** if Léo reads the cop in G4. | Small and wiry, a black compression shirt in 35° heat, a toothpick | "Coturno. Ninguém olhou o pé dele." | `serginho` |
| Gabriel Souza | **Gordo Biel** | 28 | Door at Pluma, driver, runs the batismo. Calls the pickup gun **a Patroa** ("the Missus"). | Huge, cheerful, a sleeveless grey hoodie | "Foi mal a coronhada. O relógio dele tava adiantado." | `gilvan-30` |
| Kauã Ribeiro | **Kauã Fogueteiro** | 19 | Lookout and radio voice. Films the batismo. | Bleached buzz cut, bucket hat, a walkie on his waistband | "Tão abrindo a geladeira do Neblina." | `city-motoboy` (radio and phone only, no face rig needed) |
| Wallace Nunes | **Sorriso** ("smile") | 35 | Manager of the boca at the foot of the Ladeira (the sales point) and Neblina's childhood friend. **The rat**: he sold Neblina to Ferraz and brought the cop in. | Brand-new, too-white veneers, white polo, white loafers | "Eu não nado, morena. Eu boio." | `faisca` |
| Fábio Andrade | **Fabinho** | 27 | Armed guard at the sales point for six months. **An undercover DOPA officer**, Ferraz's man. | Clean-cut and forgettable. **Black polished lace-up boots** on a hill of slides. | "Não bebo em serviço." | `local-flanelinha` (shot in profile or from behind, no face rig). Was `rafa`, which rides in a motorcycle helmet |
| Valdir | **Peixe** | 61 | A fisherman at the Posto 6 colony who takes them out in his speedboat. | Leathery, a faded fishing cap, rubber boots | "A chave tá na moto." | `gilvan-60` (seen at a distance only) |

**Bit parts:**
- A nurse at Hospital do Leme, heard off-camera only: `joana`.
- The beach girls with Sorriso: `bikini-arpoador` and `bikini-copacabana`.
- Crew soldiers: `protester-masked` and `local-flanelinha`, each with the white armband.
- Tabajaras locals, all new and fictional: Dona Lurdinha (the birosca at the boca), Seu Jurandir (Bar do Jurandir), Neide (the baile kiosk), the DJ and MC at the baile, and four adult dancers who rehearse with Bruna. These are concept art only for now (§11), with placeholder street skins if they are built.
- **Never use** the `coruja-*` skins (Tomé's men), the `crew-*` skins (Aurélio's people), the `streetwalker-*` skins, or any `stripper-*` id in a shipped build.

**Antagonists already in canon:**
- **Tomé and Os Corujas** chase the car in G2 and fire the rockets in G8.
- **Capitão Ferraz** runs Fabinho and buys the raid on the Tabajaras compound with Tomé's money. This ties to clue C8, "F. – dia 5" ("F., the 5th").
- **Bastos stays clean.**

**Models and cost.** Six new Meshy figures need face rigs: Neblina, Thaís, Bruna, Tiziu, Biel and Sorriso. At about 40 credits each that is **about 240 credits**. Kauã and Fabinho can follow later for another 80 credits, or stay on their placeholders. Nando also needs a face rig, because he now carries an on-camera persuasion beat (today he has only `nando.rioped`). For each sheet, record the tool, prompt, seed, date, outputs and the owner's approval in DEVLOG.md. The owner approves the sheets.

### Turnaround prompts

These use the Davi Vale format (DEVLOG.md:1263, OpenAI ImageGen). Each prompt is the **head** below followed by the **tail**, word for word. Use "his" or "her" in the tail to match the character. The tail differs from Davi's in one place: shorts are allowed, so the last sentence covers torso and hips, not legs. No prompt includes weapons or objects held in the hands. Bruna's costeiro is modelled as a separate prop.

**Tail:**
```
Grounded contemporary Rio design, realistic human proportions. Exactly three separate full-body views, left to right exact FRONT facing camera, {his|her} LEFT PROFILE facing left, exact BACK facing away. Same person, clothes, geometry and strict neutral 35-degree A-pose in all views. Front and rear arms angle down symmetrically off the torso, palms down, fingers readable, feet planted at hip width. Side overlaps far arm naturally. Same orthographic camera scale and aligned soles and crown. Plain pale gray seamless studio background, flat soft light, restrained PBR texture, zero cast shadows. Fit each complete figure inside its equal-width third of the canvas with generous clear gaps, top and bottom margins. No text, grid, crop marks, close-ups, decorations, floor line or extra views. Clothing is fully opaque and continuously covers torso and hips in every view.
```

**Neblina**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Robson "Neblina" Teixeira is an original fictional 36-year-old Brazilian favela crew boss. Tall, lean, hard ropey build, warm brown complexion, pale grey eyes, shaved head with a single razor line above the left ear, thin beard along the jaw, calm unsmiling neutral expression. A shiny burn scar on the left forearm and a small black wasp tattoo on the back of the right hand. He wears a black short-sleeve linen shirt hanging open over a white ribbed tank top, khaki knee-length cargo bermudas, white crew socks and black rubber slides, a thin silver chain with a small round saint medal, and a cheap black plastic digital wristwatch on the left wrist. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice (ElevenLabs Voice Design):* "Brazilian man from Rio de Janeiro, speaking English with a strong Brazilian Portuguese carioca accent. Mid-thirties. Low, quiet, slightly hoarse baritone, unhurried and dry, amused underneath. Short sentences, never raises his voice; gets quieter when angry. Studio quality." If voiced in Portuguese, swap the language clause for "speaking Brazilian Portuguese, carioca". The same swap applies to every voice below.

**Thaís**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Thaís Teixeira is an original fictional 26-year-old Brazilian woman who runs a crew's money. Small, straight-backed, medium-brown complexion, dark eyes, hair slicked into a tight low bun, small gold hoop earrings, long white almond-shaped nails, a thin pale scar on the chin, a tiny black wasp tattoo behind the left ear, cool bored neutral expression. She wears a black long-sleeve fitted crew-neck top, high-waisted straight dark-wash jeans, white platform sneakers and a slim black crossbody bag worn across the body. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice:* "Brazilian woman from Rio de Janeiro, speaking English with a strong carioca accent. Mid-twenties. Low, flat and precise, almost bored; clipped consonants, dry; warmth only when it costs nothing. Studio quality."

**Bruna da Pluma**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Bruna Lopes is an original fictional 24-year-old Brazilian samba show dancer, a passista. Curvy, strong dancer's build with defined calves, warm brown complexion, dark curly shoulder-length hair damp with sweat, long stage lashes, gold glitter on the cheekbones, bright confident neutral expression. She wears an opaque gold sequined long-sleeve high-neck bodysuit, opaque black tights, an oversized black satin bomber jacket worn open over the bodysuit, and gold strappy block-heel sandals. Opaque fabric, simple silhouettes, no feathers, no headpiece, no logos or lettering.
```
*Voice:* "Brazilian woman from Rio de Janeiro, speaking English with a strong carioca accent. Early twenties. Bright, loud and fast, laughs while she curses; a raspy edge from singing all night. Studio quality."

**Tiziu**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Anderson "Tiziu" Lima is an original fictional 35-year-old Brazilian crew enforcer. Small, wiry, very dark complexion, shaved head, sharp watchful eyes, a small gap between the front teeth, suspicious neutral expression. He wears a black long-sleeve compression shirt, grey knee-length cargo shorts, black running shoes, white ankle socks, and a plain white cloth tied around the left upper arm. Opaque fabric, simple silhouettes, no jewelry, no logos or lettering.
```
*Voice:* "Wiry Brazilian man from Rio de Janeiro, mid-thirties, speaking English with a strong carioca accent. Tight tenor, clipped and sarcastic, fast consonants, uses as few words as he can. Studio quality."

**Gordo Biel**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Gabriel "Gordo Biel" Souza is an original fictional 28-year-old Brazilian crew driver and doorman. Huge, broad and heavy-bellied with strong arms, light-brown complexion, buzz cut, patchy chin beard, cheerful easy neutral expression. A pale strap scar across the right shoulder. He wears a sleeveless grey hoodie with the hood down, long black basketball shorts over black leggings, white crew socks and black slides, and a plain white cloth tied around the left upper arm. Opaque fabric, simple silhouettes, no jewelry, no numbers, no logos or lettering.
```
*Voice:* "Very big Brazilian man from Rio de Janeiro, late twenties, speaking English with a strong carioca accent. Big chesty voice, cheerful even when he threatens, laughs at his own jokes. Studio quality."

**Sorriso**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Wallace "Sorriso" Nunes is an original fictional 35-year-old Brazilian street-business manager. Medium build going soft, light sunburnt complexion, gelled short quiff, clean-shaven, lips slightly parted showing unnaturally even, very white new veneers, eager friendly neutral expression. He wears a tight plain white polo shirt, a thin gold bracelet, white tailored shorts and white leather loafers without socks. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice:* "Brazilian man from Rio de Janeiro, mid-thirties, speaking English with a strong carioca accent. Smooth, a little too friendly, slightly nasal; talks while laughing. Studio quality."

**Fabinho** (optional; otherwise `rafa`)
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Fábio "Fabinho" Andrade is an original fictional 27-year-old Brazilian man who works as a street guard. Fit, clean-cut and forgettable, light-brown complexion, neat short fade, clean-shaven, polite blank neutral expression, square stance. He wears a plain grey T-shirt, black joggers, a small black belt bag worn across the chest, and polished black lace-up leather boots. Opaque fabric, simple silhouettes, no jewelry, no insignia, no logos or lettering.
```
*Voice:* "Brazilian man from Rio, late twenties, speaking English with a light carioca accent. Polite, even, careful, slightly too correct. Studio quality."

**Kauã** (optional; otherwise `city-motoboy`)
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Kauã Ribeiro is an original fictional 19-year-old Brazilian favela lookout. Skinny, dark complexion, bleached-blonde buzz cut, a small gold stud in one ear, restless grinning neutral expression. He wears an oversized plain white T-shirt, a black bucket hat, khaki cargo joggers and battered grey running shoes, with a small black handheld radio clipped to the waistband. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice:* "Brazilian young man from Rio, nineteen, speaking English with a strong carioca accent. Fast, nasal, excitable; voice cracks when he panics; never stops talking on the radio. Studio quality."

## 6. Missions

**Clock** (one game hour is one real minute):

| Time | Mission |
|---|---|
| 07:52 Day 1 | Breakfast |
| ~08:30 | G1, the club, as the night ends |
| ~09:00 to ~12:30 | G2, the drive. About 2.4 km across Copacabana to the quadra, about three real minutes with the chase |
| ~12:30 to ~13:00 | G3. The walk up from the quadra and the vouch on Neblina's pool laje, while the dancers rehearse on the next roof |
| 15:00 | G4. Léo can roam, or hold F on Neblina's sofa to skip to it |
| ~15:30 to 18:00 | G5, straight after the bucket: the Posto 6 fishing colony, the hit at Posto 5, the chase past the Forte and the marina garage |
| ~18:30 | Back on the Tabajaras. The paredão goes up on the party laje in the last light |
| ~22:00 to ~06:00 | G6. The baile on the court. Léo can walk it, or hold F at Neide's kiosk to skip to the end. The batismo comes at dawn on Day 2 |
| Wake | The later of **batismo + 6 h** and **Day 2 14:00**, capped so that at least one hour is left before 22:00. A dawn batismo always wakes at 14:00 |
| Wake | G7: **Start the raid** stops the main clock. Then G8, G9 and the ending |

Notes on the clock:
- G5 cuts from the compound to the Posto 6 colony, across the open-water transit from the Forte to Glória, and from the garage back to the compound. The Forte chase, harbour approach and garage ride are played. G6 cuts to Leme after the batismo.
- The six-hour knockout matches the jail cost the owner called balanced.
- The Day 2 floor keeps the deadline real, so the route can't finish on Day 1 as a cheap speedrun.
- Because the wake time is relative, a player who arrives late never gets a time skip that runs backward.

### G1 · "A última música" (the last song): the club sit-down · Size M
- **Where.** Casa de Show Pluma Dourada, a re-dress of the Boate Vênus interior (interiors.ts:269) at Av. Atlântica × Rua Djalma Ulrich (−1102, 7083).
  - Remove the poles.
  - Add a band riser and a singer's microphone, costeiros on stands, and magenta, gold and cyan light through haze.
  - Gate it behind its own non-adult flag or campaign visibility, not `flags.clubs` (src/content/flags.ts).
- **Authoring preview.** Screenplay act V stages the walk-in and sit-down at `/?story=5.01` on the dev server. The finished room redress also applies to free roam with `?clubs`. The preview uses take 1, the davi-19 body for Neblina, and the carnaval lead with four distinct backing dancers and procedural feather pieces. Its key-slide line, 5.02.12, still names "the Borel, in Tijuca". It must be rewritten as §7 line 17 and recorded again, with its face curve solved again, before the campaign plays the scene.
  - The stage track runs four metres from the singers. The curtain camera follows Léo from behind. The stage-corner stands carry smaller gold and ivory feathers.
  - Thaís sits forward of the backrest on the 46 cm cushion. Her profile keeps the counter in view. The dark lacquer table takes the keys and pistol inserts, and the next reverse sees both men from the table end after Neblina stands.
- **When.** About 08:30 on Day 1, the end of the night.
  - The band is playing the last samba to a nearly empty room, and Bruna leads it.
  - Thaís counts notes at a booth with a whirring note counter.
  - Neblina peels the label off a long-neck bottle.
  - Daylight cuts in when the door opens.
- **Play.**
  - Walk in. Biel blocks the door and pats Léo down (hold F, arms out).
  - Walk to the booth.
- **Cutscene.** The sit-down, as talking heads (rival-scenes.ts meeting pattern).
  - Neblina lends Léo a pistol (`c.arm()`) and walks out through the back corridor in the middle of the scene.
  - The scene ends on the car keys on the table.
- **Fail and recovery.** No fail. If Léo draws a weapon inside, Biel throws him onto the kerb (+30 min) and he retries from the door.
- **Systems.**
  - Reused: interiors, CastPerson scenes, `c.arm()`.
  - New: the club re-dress and speaking rigs for Neblina, Thaís, Bruna and Biel.

### G2 · "Carro errado" (wrong car): the drive · Size L
- **Where.** Across Copacabana, from Pluma Dourada to the Tabajaras. About 2.0 km to the boca and 2.4 km to the quadra. The guided line follows the one-way streets, but any road that reaches the boca counts.
  - North-east along Av. Atlântica on the beachfront, about 1 km, from Djalma Ulrich (−1055, 7081) to the Figueiredo de Magalhães corner (−564, 6281).
  - Inland up Rua Figueiredo de Magalhães, across Nossa Senhora de Copacabana, Barata Ribeiro and Tonelero, to Rua Joseph Bloch (−1018, 5700).
  - Right on Joseph Bloch, then down one block of Rua Siqueira Campos to the foot of the Ladeira (−780, 5698).
  - Up the Ladeira, across the police line at the boca (−806, 5648), and on up to the quadra gate (−1040, 5468).
  - The route never goes above the quadra bend, so it stays clear of Aurélio's hairpin, about 400 m further up.
- **Setup.** The car is **the crew's old four-door sedan**: an ordinary family car, dull silver with one primer-grey wing, a dented boot lid, a taped back window and worn tyres. It is the plain `barca` sedan body from the car shop, with no accessories. It is never a sports car, and a player in a fast car of their own leaves it at the kerb.
  - Thaís sits behind the driver with the bag and a compact pistol, and covers the left side.
  - Bruna sits behind the passenger seat with a revolver, the costeiro across her lap, and covers the right side.
  - Two Coruja bikes and a silver hatchback wait on Djalma Ulrich.
- **Play, phase 1: the Corujas, on the Atlântica.**
  - The chasers come through `traffic.dispatch` (src/world/traffic.ts:497-520).
  - The girls hang out of the windows and shoot back. Each one fires only at a chaser **on her own side within about 25 m**, so the skill is putting the right flank on the target.
  - Ramming knocks riders down.
  - The girls share the car's health; there is no separate health bar for them.
  - Barks are keyed to events (§7).
  - The set piece is the beachfront at speed. The bikes weave the kiosk side, the hatchback comes up the bus lane, and the last bike follows them into Figueiredo de Magalhães.
- **Play, phase 2: the police, 30 to 45 s.**
  - The gunfire on the Atlântica draws 2★ (heat.ts). The viaturas pick the car up on Figueiredo de Magalhães.
  - **Entering the boca box, centred at (−808, 5642) with a radius of about 14 m, calls `ctx.clearHeat()` and recalls the units at once.** The cop chase ends the second the car is in the favela. On camera, the viatura stops at the speed bump with its lights still on, and the lookouts at Dona Lurdinha's birosca don't get up.
- **Play, phase 3: the climb.**
  - A slow climb of about 340 m up the Ladeira. The boca waves the car through when Thaís taps the horn twice. The car passes Bar do Jurandir and pulls in at the quadra gate, where last week's bunting is still up.
  - The car stays at the quadra. Léo, Thaís and Bruna walk up the stairs to the Casa, which is G3.
- **Fail and recovery.**
  - Fails: the car is destroyed; Léo leaves the car for more than 15 s while chasers are alive; Léo is busted (existing jail rule; the route stays open).
  - A wrong turn only triggers a bark.
  - Recovery points: the club kerb, the Figueiredo de Magalhães corner, and the start of the police phase.
- **Systems.**
  - Reused: traffic dispatch, heat, `clearHeat`, the car shop's procedural sedan, and the headless city drive (`scripts/check-drive-city.mjs`, which already drives Siqueira Campos and the Ladeira).
  - New: NPCs seated in the car cabin (`CABIN=false` today, src/story/director.ts:16-18) and passengers firing from the windows. Build this from the `fire` pose, tracers and the hit pieces (raid-squad.ts:90).

### G3 · "Não correu" (he didn't run): the vouch · Size S
- **Where.** From the quadra gate up the stairs to Casa do Neblina, then the pool laje. Neblina got there first on a moto, by the back route.
- **Play.** Léo walks Thaís and Bruna (and the bag) from the parked car up through the becos to the Casa: about 120 m of stair and 70 m of climb, past the rehearsal roof. The girls walk ahead and know the way. Kids, washing lines, a moto squeezing past. Nothing can fail; it is the first time the player stands inside the hill.
- **Backdrop.** On the rehearsal roof next door, four dancers rehearse tonight's baile routine barefoot to a phone on a speaker, under a big midday sky with the face's brick houses falling away to Copacabana behind them (mood reference r2 only). Bruna steps off the stair and into the line, and steps back out for her vouch. The vouch plays over the rehearsal, and the music cuts when Tiziu speaks.
- **Cutscene.**
  - Thaís counts the bag. It's all there, less a back window.
  - The girls vouch with specific facts. Bruna's line depends on what the player did: rammed a Coruja, or only held the wheel. If Léo stopped at a light during the chase, Bruna mentions it.
  - Tiziu turns the win around: "How did the Corujas know which car?"
  - Sorriso comes up the stairs with new teeth.
- **Ends with** "Fica por perto, Santa Marta." (*Stay close, Santa Marta.*) G4 opens at 15:00, or at once if Léo holds F on the sofa.
- **Fail.** None.

### G4 · "O balde" (the bucket): the undercover cop · Size M
- **Where.** The same laje, at a plastic table under the water tanks. A football match is on the radio, and the first speaker cabinets for tonight's paredão are stacked under a tarp.
- **Setup cutscene.**
  - Bruna is cutting Neblina's hair with clippers.
  - Kauã radios in from the lookout: a police raid on the Tabajaras, tomorrow at 22:00.
  - Sorriso has been "getting the car" for two hours.
  - The tells come before the window, and nobody remarks on them:
    1. Fabinho turns down a drink "on duty".
    2. One shot frames his **polished black boots** among everyone's slides.
    3. Neblina orders every phone into the bucket. Fabinho keeps his and says "Going to the bathroom".
- **The live window.**
  - Léo is seated with his gun free.
  - A **Stand (F)** prompt is on screen for the whole scene, so the prompt itself gives nothing away. Standing before the draw just gets "Senta." (*Sit.*) and the scene goes on.
  - Fabinho, a `makeGuard` with a long windup (coruja-crew.ts), walks behind Neblina's chair:
    - +0 s: his hand goes under his shirt.
    - +1.6 s: the gun is out.
    - +2.4 s: he fires.

| Outcome | Trigger | Result |
|---|---|---|
| **Kill first** | Léo shoots Fabinho before +2.4 s | **Tiziu becomes the ally.** He gives Léo Fabinho's pistol. |
| **Early shot** | Léo shoots before the draw | Same as kill first, plus two extra lines. |
| **Take the bullet** | Léo presses F after the draw | `ctx.hurt`, then a shoulder bandage for the rest of the route. Tiziu kills Fabinho. **Tiziu becomes the ally.** |
| **Miss** | Léo does neither | Neblina is hit in the arm and wears a sling to the end. Tiziu kills Fabinho. **No ally:** Tiziu uses his belt in G6 (+1 h). |
| **Wrong man** | Léo shoots anyone else | Tiziu kills Léo. Retry from the bucket. |

- **What the ally gives in G8 and G9.**
  - Tiziu rides in the bed of Léo's pickup as a second gun (`runTuning.escort +1`, and real fire, not cosmetic).
  - He fights at Léo's side in the compound.
  - Allies in today's climb follow but don't shoot (rival-climb.ts:448-466), so this needs adapting.
- **All branches close the same way.**
  - Fabinho's phone buzzes on the floor with **"F."** on the screen. Ferraz asks if it's done, and Neblina hangs up without a word.
  - The phone shows that Sorriso brought him in.
  - Sorriso has texted Bruna an invitation to Posto 5.
- **Systems.**
  - Reused: `makeGuard`, `castHit`, `ctx.hurt`, `logDecision` plus a flag.
  - New: the first timed reaction in the game.
  - Optional: 0.6× time during the windup only (decision 7).

### G5 · "Eu boio" (I float): the hit on the rat · Size L
Straight after the bucket. Sorriso, the rat who brought the undercover cop in, has asked Bruna to the beach. He is **on the sand**, on a towel with a bottle and two girls. Léo and Neblina come in from the sea.

- **Where.** The staged fishing colony is on the Posto 6 sand near (−1046, 7480). Peixe opens with a short handoff at anchor, then runs north to Posto 5 and waits offshore near (−915, 7040). Sorriso is on dry sand near (−982, 7050). The escape runs south along Copacabana, around the seaward tip of Forte de Copacabana, then returns control in the western basin of Marina da Glória.
  - The regional map survey found shallow swimmable water and beach geometry along this leg. The authored beach shelf does not reach the proposed Arpoador encounter, so G5 uses the Posto 5 fallback.
- **Why a boat.** Two DOPA minders sit in a sedan on Avenida Atlântica behind the beach. The road is watched and the sea isn't.
- **Undercover.** Neblina wears a fisherman’s cap on Peixe’s ivory and teal speedboat Maré Alta. Neblina can't swim, which is why Léo goes into the water.
- **Play.**
  1. **Over the side.** About 100 m out, Léo rolls over the side with the pistol in a zip bag and swims in to the break, about 30 m off the sand.
  2. **Wait in the surf.** He waits underwater in the surf. Diving holds his breath for about 12 s, and he comes up to breathe between waves (controller.ts swim and dive). A **spotted** meter fills while his head is above water inside about 20 m of the sand, or while he stays up too long. If it fills, Sorriso sees him and bolts early.
  3. **The moment.** Bruna, on the sand with the girls, stands and waves at the boat. Neblina stands at the bow and takes off his cap. Sorriso sees him and freezes on his towel for **about 6 s**. Léo surfaces and shoots him on the sand. If Sorriso bolts, Léo has until Sorriso reaches the road to drop him. An outlined red arrow appears over Sorriso at Bruna’s signal or if he spots Léo first. It follows him to the road and clears when he falls or the attempt resets. The shot window starts when Léo rises after the signal. The sidearm stays holstered until the signal or the spotted branch, and Sorriso cannot be killed before either branch. The default renderer puts haze under the wave surface.
  4. **Swim back.** Léo swims back out to the boat while the minders fire from the promenade and the beach scatters. Bruna walks off up the sand with the girls.
  5. **The speedboat chase.** Peixe dives and Léo takes the helm with three stars. Aim for the orange buoys, take the striped ramp and thread seven pairs of anchored yachts and catamarans. Their positions and party guests are fictional staging off the mapped beach. Close passes and nearby patrol crashes refill Shift boost. A launch that crashes into the fleet drops out. Guests dance, cheer for Léo, heckle the patrol in Portuguese and duck when the helicopter’s stray fire chips a hull. Five extra launches jump across the course from alternating sides. A side warning gives Léo time to steer or brake. A collision costs speed and hull strength. Nearby wrecks throw spray and debris. F deploys smoke once to break the searchlight lock and screen the boat from patrols.
  6. **Around the Forte.** Round the rocks on the seaward side, then pass behind the headland. The land blocks the patrol sightline and the stars clear after a short wait in cover. A cut carries the open-water transit to Glória.
  7. **Marina and motorcycle.** Follow the yacht-side basin to the marked quay. Ease off and press F to tie up. Neblina waits by Peixe’s motorcycle. Mount with E and he rides pillion through to the garage, including after a remount or reload. Two-star street pursuit uses the city’s existing viaturas as Léo crosses the marina access apron and takes the service lane off Avenida Infante Dom Henrique.
  8. **The garage.** Ride through the 3.8 m shutter into the surveyed service building at (679, 720). The shutter rolls down and the stars clear. In scene 5.10, Neblina gives Léo credit for the driving and Tiziu gets one dry line in. The building footprint comes from OSM way 433148033. The garage use and interior are authored for the game.
- **Water and transitions.** The departure, swim, escape and harbour use the enhanced surface on every preset. The dive and return to the boat each have a brief silent film under the HUD, with separate game audio. Input stays live. Reduced motion, a missing clip or a late decoder leaves the live scene in view. Pausing the lead or tying up restores the normal water.
- **Recovery.** If Sorriso reaches the road or Léo goes down before the hit, reset at the breakers. After the hit, reset at the return swim. A wrecked speedboat resets the Forte chase. Reloads in Glória resume at the harbour approach, the quay with the motorcycle, the street escape from the quay, or the garage scene. A save from the old Posto 6 escape endpoint resumes at the marina approach.
- **Getting back.** Scene 5.10 lets out on the path by Casa do Neblina’s back gate at golden hour with no stars and the party laje as the objective. Léo’s motorcycle is parked in the quadra. The bucket outcome, wounds, ally and inventory carry into G6.
- **Checks.** The boat simulation includes a 12-second delay at the helm and checks the mapped route, hull impacts, safe spacing, headland cover and the garage approach. The browser script drives the chase and marina, mounts the bike, enters the garage, and checks the reload and G6 handoff.

### G6 · "Batismo": the baile, then the initiation · Size M
- **Start.** The garage scene cuts to the path outside the Casa. Walk to the party laje. The G6 Load game start uses the same path and heading.
- **Golden hour, about 17:10.** On the party laje, the crew stacks the paredão in the last light: black cabinets, horn tweeters and moving-head lights on top, and a hand-painted canvas of a giant wasp hung across the front (mood reference r1 only). Below the roof edge are the Copacabana rooftops and the sea. Biel tests the bass, and up the hill the water in Neblina's pool shivers. This is a short scene with no play.
- The soundcheck holds the late sun on Biel. His bass test previews the drop from “Treme a laje”. The court lights follow its 150 BPM pulse through the party.
- **About 22:00.** An establishing shot of the boca at night: the MC arrives on the back of a moto-taxi, and the lookouts let the line of baile-goers up the Ladeira. There is no play.
- **The baile, about 22:00 to 06:00.** The quadra, under bunting, with a face projected huge on the end wall, the DJ's booth and its lit LED sign at the side, the LED speaker rig at the far end and a packed crowd (mood reference r3 only). The paredão on the party laje can be heard from the court. Neblina's crew watches from the raised step along the side wall, and Neide's kiosk is grilling.
  - Léo can walk the baile, buy a skewer, find Bruna dancing and Tiziu watching him. He carries no gun here, because Biel checks everyone at the court gate.
  - Hold F at the marked spot facing Neide's kiosk, a few metres from the skewer counter, to skip to the end of the night. Nobody fires a gun at the baile, and nothing in it can fail.
- **Where the batismo happens.** The same court at dawn on Day 2, about 06:00. The paredão has stopped, the floodlights stay on through the fight, and the floor is cans, cups and bunting. About forty people from the end of the night stay on the walls with their phones out.
- **Play.**
  - About 20 s of first-person fists (fp-fists.ts). Biel and two soldiers come at Léo, and Tiziu joins them.
  - Léo can hit back. His health can't drop below 1 until the count ends.
  - If Léo draws a gun, the count restarts.
- **The turn.** At 0:20 Thaís calls time, Neblina checks his watch and says it isn't, and a gun-butt hit cuts to a **10 s clip**. The clip is Kauã's vertical phone video: the last floodlight against a grey dawn, Bruna shouting, and Neblina's watch going in and out of focus.
- The crowd, swings, impacts, reactions and knockout carry from the playable count into Kauã’s phone recording.
- **After the clip.** Two lines over black with subtitles only, then a brief bedside shot at Hospital do Leme. Control returns at the signed exit, facing down Rua Gustavo Sampaio toward the crew. The knockout time rule still applies.
- **Fail.** None. You can't lose a beating.
- **Systems.**
  - Reused: fists and the hospital handoff.
  - New: the count and its HUD, and one clip. The baile needs a crowd on the court, the bunting, the projection, the LED rig and the sound, all on the quadra set (§3).

### G7 · "Alta" (discharge): the hospital wake · Size S
- **Where.** Hospital do Leme (640.5, 5411.5), using the cot pose (seated-clip.ts:13).
  - Léo rests his hands near his knees on the cot. The shoulder dressing carries over if he took the bullet.
  - Morro da Babilônia rises right above the hospital.
- **Play.** Léo walks out while a nurse calls after him. The whole crew is idling at the kerb:
  - Neblina's lead pickup, with steel plate bolted to the grille;
  - Biel's pickup, with **a Patroa** (the Batuque rotary, or a new belt-fed gun) in the bed;
  - the club van, with Bruna and Thaís;
  - six bikes.
- **Cutscene.** The crew has vests and slung weapons from the stash house. Thaís points Léo to his vest on Biel’s tailgate. The crew and the insert share a contoured costume with shoulder panels, seams and a patch. Tiziu identifies Fabinho’s gun if he is the ally.
  - Thaís has texted Ferraz from Fabinho's phone. This is shown, not said: the screen insert reads *"Tá todo mundo em casa. Pode subir."* (*Everyone's home. Come on up.*) The police will raid an empty compound on the Tabajaras.
- **One button: "Start the raid" (Iniciar o ataque).** It stops the main clock (add the route flag beside `rivalMission`, play.ts:453). There is no shop and no second menu, so the stuck van menu the owner hit can't happen on this route.

### G8 · "Bonde" (the convoy) · Size M
- **Where.** From Hospital do Leme along the Leme streets, then up the Babilônia road to the front gate of Alto da Coruja on Rua Mário de Carvalho (1048, 5026). The route uses the regional road graph and stops on the road before the gate wall.
- **Play.** `raidRun` (raid-run.ts) with the gun platform on Léo's pickup instead of the helicopter.
  - Gun: `raid-helicopter.ts` spin-up and heat, `ctx.mountedRound`. Pickup art: `raidPickup()`, raid-art.ts:206.
  - Biel drives the pickup. Roadside crews stage 25 m or more away and reveal behind cover or outside Léo’s view. The first contact begins at 110 m along the route. Two rifles and one launcher can work at once during the first minute.
  - **Corujas fire RPGs from the lajes at Neblina's lead pickup.** Each roadside site fields one fixed crew per attempt. The two bikes make one pass, then the final launcher holds the road. The convoy has green markers and radar dots. Corujas show red when engaged.
- Both pedestrians and staged residents use the convoy fall animation on a fatal hit, including at a distance. Street physics pauses while the pickup camera is active. The first civilian casualty brings a warning and a witness calls out. The convoy continues. The separate yard rule still applies after dismount.
- Red drums flank breakable shopfronts along the route. A blast tears out the shutter and cuts the actual façade, including masonry and glass. Taller buildings can lose part of the bay above the shop. A recessed room and rubble remain until retry or dismount. These rooms are scenery.
- Roadside crews and bike riders stagger when wounded. A fatal hit plays the knockout fall with a directional push in world space. Rockets throw fighters farther, and Corujas at roof edges can tumble into the lane. Carbines drop as pickups and RPG tubes fall as props. The raid keeps up to 12 bodies, which settle, then sink after about 20 seconds.
- **Fail and recovery.**
  - Fails: the lead pickup's armour runs out (6 armour points per direct rocket hit), or Léo dies.
  - Armour loss holds on the burning lead pickup before restarting at the foot or halfway. The checkpoint gives Léo a few seconds to reorient the gun. Radio lines already played stay heard.
  - The column stops below the last launcher. Clearing it opens the final approach. The crew and vehicles stay at the gate, and Léo dismounts with a carbine.
- The pickup, van and bikes share the traffic sound pool. Engines quiet down under radio dialogue. Between calls, the Corujas shout from the street and residents respond from the pavement or a nearby shop. Voices use the recorded Brazilian Portuguese street cast. The opening line waits up to three seconds for its recording on cold starts. If the recording is missing, the caption still plays and the convoy keeps moving.
- **Radio arc.**
  1. Kauã, at the lookout, reports the police going up an empty Tabajaras.
  2. The fridge joke.
  3. Then his radio cuts out mid-sentence. Nobody explains it.

### G9 · Alto da Coruja: the compound, the kennel and the bedroom · Size S, or M with allies who shoot
- Reuse the rival assault: the compound (compound.ts, coruja-crew.ts, rival-assault.ts), Farofa at the kennel, and the bedroom standoff (standoff.ts:190-245).
- The convoy stays on the road. Neblina and another Marimbondo enter ahead of Léo, draw fire and shoot back. Tiziu joins them if Léo earned his help at the bucket. The allied crew at the trucks and in the yard wear green armbands or vests, with green overhead markers and radar dots. The opening HUD reads **Marimbondos · green / Corujas · red** for 20 seconds. Coruja markers appear as they engage.
- Six defenders hold the yard. At most two groups of three arrive as space opens, and never more than six Corujas are active. Entrants keep 25 m of distance. Relief prefers covered approaches and uses a distant alternate entry when Léo keeps watching them. **Corujas left** counts down from 12 as defenders fall, including ally kills. At zero, after Farofa is free, the objective points to Tomé and Luana via the pool gallery and bedroom stair.
- Gold arrows and the radar route lead around the closed front gate and up to the east wicket. Opening it moves the objective to the kennel.
- A shared frame budget allows two new paths and 32 sight checks for finding positions. Movement and direct perception continue between searches.
- Opening the wicket starts a three-second approach. Defenders have 65% of their usual accuracy for the first 20 seconds of contact. Two defenders can aim during the first minute and three thereafter. They release their slots between turns. Léo recovers two health per second after five seconds out of fire. Nine residents take cover. Five resident deaths caused by Léo return him to the convoy’s arrival. Position, cash and kit follow the recovery point, and confirmed yard casualties stay credited.
- Verification runs the ledger, two relief groups and retry through the game’s simulation. `node scripts/check-yard-frame.mjs` compares 360 High frame intervals with a cleared yard at the same camera mark. It fails above 33 ms p95. The G9 browser check also captures Neblina’s green marker at 40 m.
- Keep the canon bedroom beat: Luana says "I opened the door", then the choice *Let Tomé live* or *Raise the gun*.
- Yard defenders use the convoy hit and fall reactions, including when Neblina's crew lands the final shot.

## 7. Dialogue

PT-BR is written first, in carioca register: *tu* with the third-person verb, *os homi*, *conto*, *barbeiro*, *quebra-mola*. The English subtitle is written so it can also be the voiced line under the project's slang rule (at most three Portuguese words in a row, at clause edges; game-content/story/slang.md). Stage directions are in brackets.

### G1 · Pluma Dourada sit-down
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Biel | Ô, ô. A casa fechou, parceiro. | Whoa. We're closed, parceiro. |
| 2 | Léo | Vim falar com o Neblina. | I'm here to see Neblina. |
| 3 | Biel | Ninguém aqui conhece Neblina. | Nobody here knows a Neblina. |
| 4 | Neblina [off, not looking up] | Deixa. Revista ele. | Let him in. Pat him down. |
| 5 | Biel [holding up Léo's things] | Quarenta conto e um celular rachado. Tá rico, hein. | Forty reais and a cracked phone. Loaded, huh. |
| 6 | Neblina [to the band] | Mais devagar, Juca. Ela não é cavalo. | Slower, Juca. She's not a horse. |
| 7 | Bruna [on stage, not breaking step] | Se eu fosse cavalo, tu já tinha me vendido. | If I was a horse, you'd have sold me already. |
| 8 | Neblina | Senta. Fala rápido, que eu tô indo dormir. | Sit. Talk fast, I'm going to bed. |
| 9 | Léo | O Tomé levou minha mulher. E meu cachorro. | Tomé took my woman. And my dog. |
| 10 | Neblina | Do cachorro eu sinto muito. | Sorry about the dog. |
| 11 | Thaís [counting, not looking up] | É o da Luana. Do Santa Marta. | That's Luana's guy. From Santa Marta. |
| 12 | Neblina | Ah. Todo mundo sabe da Luana, menos tu. | Ah. Everybody knows about Luana except you. |
| 13 | Léo | Ele quer cem mil até amanhã, dez da noite. Eu vou subir lá de qualquer jeito. | He wants a hundred grand by ten tomorrow night. I'm going up there either way. |
| 14 | Neblina | Sozinho tu sobe e desce num saco. | Alone, you go up and come down in a bag. |
| 15 | Neblina | Tu dirige? | You drive? |
| 16 | Léo | Moto. | Bikes. |
| 17 | Neblina [slides keys across] | A Thaís e a Bruna levam a semana da casa lá pra cima, na Tabajaras. Tem dois Corujas na Djalma Ulrich esperando esse carro. | Thaís and Bruna take the week's takings up the Tabajaras. Two Corujas on Djalma Ulrich are waiting for that car. |
| 18 | Léo | E a minha? | And mine? |
| 19 | Neblina | Primeiro as minhas. | Mine first. |
| 20 | Bruna [off the stage, sweating, sizing Léo up] | Esse é o motorista? Tem cara de quem para no amarelo. | That's the driver? He looks like he stops on yellow. |
| 21 | Neblina [slides a pistol across, already standing] | Emprestada. | It's a loan. |
| 22 | Léo | E tu? | And you? |
| 23 | Neblina [walking into the back corridor] | Eu já fui. | I'm already gone. |
| 24 | Thaís [zipping the bag] | Se arranhar o carro, tu paga. Se me arranhar, ele te mata. | Scratch the car, you pay. Scratch me, he kills you. |

### G2 · Chase barks (by event; two variants where the event repeats)
| Event | Speaker | PT-BR | EN |
|---|---|---|---|
| Start | Thaís | Pela Atlântica, depois sobe a Figueiredo. Não para em sinal. | Down the Atlântica, then up Figueiredo. Don't stop at lights. |
| Chaser on the left | Thaís | Moto na minha. Encosta. | Bike on my side. Get me close. |
| Chaser on the right | Bruna | Moto colando! Na direita, me dá ele! | Bike on us! Right side, give him to me! |
| Incoming fire | Thaís | Abaixa a cabeça, Santa Marta. | Head down, Santa Marta. |
| Bruna misses | Bruna | Errei! Porra, errei! Ele tá rindo de mim! | Missed! Porra, missed! He's laughing at me! |
| After a Bruna miss | Thaís | Conta as balas, Bruna. | Count your rounds, Bruna. |
| Bruna hits | Bruna | Pegou! Tchau, coruja! | Got him! Bye-bye, owl! |
| Thaís hits (counts like cash) | Thaís | Um. / Dois. / Três. | One. / Two. / Three. |
| Car chaser | Thaís | Carro prata atrás. No pneu, não no vidro. | Silver car behind. The tyre, not the glass. |
| Ram chance | Bruna | Bate nele com a porta! Com a porta! | Hit him with the door! The door! |
| Reload | Thaís | Recarregando. Não freia. | Reloading. Don't brake. |
| Trunk hit | Thaís | Tão acertando a mala. A semana tá na mala. | They're hitting the boot. The money's in the boot. |
| Hard swerve | Bruna | Barbeiro! Minha pluma tá no teu banco! | Learn to drive! My feathers are on your seat! |
| Crash | Thaís | Tu dirige moto, né? Dá pra ver. | You ride bikes, right? It shows. |
| Speed bump | Bruna | Quebra-mola! Quebra-mola! | Speed bump! Speed bump! |
| Stops at a light with chasers | Bruna | Tá parando no amarelo?! | You're stopping on yellow?! |
| Car badly hit | Bruna | Ai, porra, pegou no braço. Tô bem, tô bem, dirige! | Ow, porra, it got my arm. I'm fine, I'm fine, drive! |
| Siren | Bruna | Sirene. Pronto, agora os homi. | Sirens. Great, now the cops. |
| Siren | Thaís | Pega a Siqueira e sobe a Ladeira. Lá eles não sobem. | Get on Siqueira, straight up the Ladeira. They don't come up there. |
| Line crossed, viatura stops | Bruna [out of the window] | Tchau, tio! Beijo pra tua mãe! | Bye, officer! Kiss your mum for me! |
| Wrong way | Thaís | Errado. Volta. | Wrong way. Turn around. |
| Léo out of the car | Thaís | Volta pro carro, Santa Marta. | Back in the car, Santa Marta. |
| Onto the Atlântica, beach side | Bruna | Olha a praia, Santa Marta! Não, não olha! Dirige! | Look at the beach, Santa Marta! No, don't look! Drive! |
| First shot near a kiosk | Bruna | Desculpa, tio do coco! | Sorry, coconut man! |
| Turning inland | Thaís | Figueiredo. Direita na Joseph Bloch, depois desce a Siqueira. | Figueiredo. Right on Joseph Bloch, then down Siqueira. |
| At the boca | Thaís [taps the horn twice] | Buzina duas vezes. É a gente. | Two on the horn. It's us. |

### G3 · The vouch (Casa do Neblina laje)
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Neblina [in a pool chair] | Demoraram. | You took your time. |
| 2 | Bruna [stepping out of the rehearsal line] | Demoraram? A gente tomou tiro da Djalma Ulrich até a boca! | Took our time? We got shot at from Djalma Ulrich to the boca! |
| 3 | Thaís [tips the bag out on the plastic table] | Tá tudo aqui. Menos duzentos, que é o vidro de trás. | It's all here. Minus two hundred. That's the back window. |
| 4 | Neblina | E aí? Ele correu? | So? Did he run? |
| 5a | Bruna [if Léo rammed a Coruja] | Correu nada. Derrubou um coruja com a porta. | Run? He knocked an owl off with the door. |
| 5b | Bruna [otherwise] | Correu nada. Segurou o volante com bala entrando. | No. He held the wheel with rounds coming in. |
| 6 | Bruna [if Léo stopped at a light] | E parou no amarelo uma vez só. | And he only stopped on yellow once. |
| 7 | Thaís | Não correu. | He didn't run. |
| 8 | Tiziu [from the stairs] | Bonito. Agora me explica como os Corujas sabiam qual carro. | Lovely. Now explain how the Corujas knew which car. |
| 9 | Sorriso [coming up, all veneers] | Quem é o playboy? | Who's the pretty boy? |
| 10 | Thaís [not looking up] | Dente novo, Sorriso? Pagou com o quê? | New teeth, Sorriso? Paid with what? |
| 11 | Sorriso | Com o meu, ué. | My own money, duh. |
| 12 | Neblina [to Léo] | Fica por perto, Santa Marta. | Stay close, Santa Marta. |

### G4 · The bucket
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Kauã [radio] | Neblina, papo reto: operação marcada. Amanhã, dez da noite. Aqui na Tabajaras. | Neblina, papo reto: raid's booked. Tomorrow, ten at night. Here on the Tabajaras. |
| 2 | Neblina [head bowed for the clippers] | Quem falou? | Says who? |
| 3 | Kauã | A faxineira da delegacia. O sobrinho dela mora aqui. | The cleaner at the station. Her nephew lives up here. |
| 4 | Neblina | Tomé paga. Ferraz sobe. | Tomé pays. Ferraz comes up. |
| 5 | Bruna [clippers] | Fica parado, senão fica torto. | Hold still or it comes out crooked. |
| 6 | Tiziu | Cadê o Sorriso? | Where's Sorriso? |
| 7 | Thaís | Foi buscar o carro. Faz duas horas. | Went to get the car. Two hours ago. |
| 8 | Tiziu [pushes a can across] | Bebe aí, Fabinho. | Have a drink, Fabinho. |
| 9 | Fabinho | Não bebo em serviço. | I don't drink on duty. |
| 10 | Tiziu | Serviço? | Duty? |
| 11 | Fabinho | Modo de falar. | Figure of speech. |
| — | [Shot: polished black boots under the table among the slides. No line.] | | |
| 12 | Neblina | Biel, passa o balde. Celular de todo mundo. | Biel, pass the bucket. Everybody's phone. |
| 13 | Bruna [drops hers in] | Quem ler minhas mensagens morre. | Whoever reads my messages dies. |
| 14 | Fabinho [stands, phone still in his pocket] | Vou no banheiro. | Going to the bathroom. |
| 15 | Neblina [only if Léo stands before the draw] | Senta. | Sit. |

*Kill first*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 16 | Tiziu [turns the boot over with his toe] | Coturno. Ninguém olhou o pé dele. | Police boots. Nobody looked at his feet. |
| 17 | Neblina [wiping his cheek] | Seis meses. Eu fui no aniversário da filha dele. | Six months. I went to his daughter's birthday. |
| 18 | Neblina [touches his half-cut hair] | Termina, Bruna. | Finish it, Bruna. |
| 19 | Tiziu [hands Léo the pistol] | Fica com a dele. É melhor que a do Neblina. | Keep his. It's better than Neblina's. |
| 20 | Neblina | Eu ouvi isso. | I heard that. |

*Early shot (adds two lines before line 16)*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 21 | Thaís | Tu atirou antes de saber. | You shot before you knew. |
| 22 | Tiziu [pulls the pistol from Fabinho's waistband] | Mas acertou. | You were right, though. |

*Take the bullet*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 23 | Neblina [pressing a bar towel on Léo's shoulder] | Aperta. | Press. |
| 24 | Tiziu | Tá vivo? | Alive? |
| 25 | Léo | Tô. | Yeah. |
| 26 | Neblina [doesn't let go of the towel] | Burro. | Idiot. |
| 27 | Tiziu [drops Fabinho's pistol in Léo's lap] | Na próxima, pula mais rápido. | Next time, jump faster. |

*Miss*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 28 | Neblina [clutching his arm] | Tu tava sentado do lado. | You were sitting right next to me. |
| 29 | Thaís | Ele é novo, Robson. | He's new, Robson. |
| 30 | Neblina | Novo morre. | New gets killed. |

*All branches*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 31 | Ferraz [phone on the floor, "F." on screen] | Fabinho? Tá feito? | Fabinho? Is it done? |
| — | [Neblina ends the call. No line.] | | |
| 32 | Tiziu [scrolling the phone] | Quem trouxe ele foi o Sorriso. | Sorriso's the one who brought him in. |
| 33 | Thaís | Dente novo. | New teeth. |
| 34 | Bruna [her phone, out of the bucket] | O Sorriso me chamou pra praia. Posto 5, com champanhe. | Sorriso's asked me to the beach. Posto 5, with champagne. |
| 35 | Neblina | Responde que tu vai. | Tell him you're coming. |
| 36 | Tiziu | Tem dois homi num carro na Francisco Otaviano. Por terra não chega. | Two cops in a car on Francisco Otaviano. You can't get there by road. |
| 37 | Neblina | Então vai de barco. | Then it's the boat. |

### G5 · The boat
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Peixe | Cinquenta pela tarde. Gasolina é por fora. | Fifty for the afternoon. Petrol's extra. |
| 2 | Neblina [hands Léo a cap, then the pistol in a zip bag] | Tira do saco só na hora. | Keep it in the bag till it's time. |
| 3 | Neblina [as Léo goes over the side] | Fica depois da arrebentação. Espera a Bruna. | Stay past the breakers. Wait for Bruna. |
| 4 | Bruna [on the towel beside him, loud] | Vem pra água, Sorriso! Tá uma delícia! | Come in the water, Sorriso! It's lovely! |
| 5 | Sorriso [stays on his towel, bottle in hand] | Eu não nado, morena. Eu boio. | I don't swim, gorgeous. I float. |
| 5a | Sorriso [only if the spotted meter fills, sitting up] | Quem é aquele ali na água? | Who's that in the water? |
| 5b | Bruna [stands and waves at the boat] | Olha aquela lancha, Sorriso! | Look at that speedboat, Sorriso! |
| — | [Neblina stands at the bow and takes off his cap.] | | |
| 6 | Sorriso [freezes on the towel] | Neblina? | Neblina? |
| 7 | Beach girl [after he drops] | Ele falou que era advogado! | He told me he was a lawyer! |
| 8 | Peixe [the helicopter rounds the Forte; he goes over the side] | Tenho sessenta e um anos, Neblina! Teu X9 não vale um dente meu! | I'm sixty-one, Neblina! Your rat's not worth one of my teeth! |
| 9 | Neblina | Já pilotou uma dessas? | Ever driven one of these? |
| 10 | Léo | Moto. | Bikes. |
| 11 | Neblina | Então finge que é moto. | Then pretend it's a bike. |
| 12 | Neblina [bark: launch] | Lancha na direita! | Launch on the right! |
| 13 | Neblina [bark: helicopter] | Helicóptero. Não anda reto! | Chopper. Don't go straight! |
| 14 | Neblina [when Léo drops smoke] | Aí. Perdeu a gente na fumaça. | There. He lost us in the smoke. |
| 15 | Neblina [after the Forte] | Glória. Encosta na vaga da rampa. | Glória. Take the berth by the ramp. |
| 16 | Peixe [radio at the quay] | A chave tá na moto. A oficina é depois do acesso. | Keys are in the bike. Garage past the access road. |
| 17 | Neblina [garage] | Achei que tu ia jogar a lancha nas pedras. Tu pilota bem. | I thought you'd put it on the rocks. You know how to drive. |
| 18 | Tiziu [garage] | Até parou a moto direito. Olha ele. | Even parked the bike straight. Look at him. |
| 19 | Neblina [garage] | Deixa a chave. Sobe pro baile. | Leave the key. Come up to the baile. |

### G6 · Batismo
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Biel [cracking his knuckles] | Batismo, Santa Marta. Vinte segundos. Pode revidar. | Initiation, Santa Marta. Twenty seconds. You can hit back. |
| 2 | Biel | Protege os dentes da frente, que são os caros. | Cover your front teeth, they're the expensive ones. |
| 3 | Neblina [thumb on his watch] | Valendo. | Go. |
| 4 | Bruna [on the wall] | Na cara não, que ele é bonitinho! | Not the face, he's cute! |
| 5 | Tiziu [took-the-bullet branch only, low] | Ombro não. | Not the shoulder. |
| 6 | Biel [if Léo draws] | Arma não. Do zero. | No guns. From zero. |
| 7 | Thaís | Deu vinte, Robson. | That's twenty, Robson. |
| 8 | Neblina [looking at his watch] | Deu não. | No it isn't. |
| — | [Gun butt. Kauã's phone clip, 10 s.] | | |
| 9 | Biel [over black] | Ele não acorda, Robson. | He's not waking up, Robson. |
| 10 | Neblina [over black] | Leva pro Leme. Larga na porta. | Take him to Leme. Leave him at the door. |

### G7 · Hospital do Leme
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Nurse [off] | Seu Léo! O senhor não teve alta! | Seu Léo! You haven't been discharged! |
| 2 | Biel [pickup window] | Bom dia, cria. | Morning, cria. |
| 3 | Léo | Que horas são? | What time is it? |
| 4 | Thaís [holding up Fabinho's phone] | Mandei. | Sent it. |
| — | [Insert: message to "F.": "Tá todo mundo em casa. Pode subir."] | | |
| 5 | Biel | Foi mal a coronhada. O relógio dele tava adiantado. | Sorry about the gun butt. His watch was fast. |
| 6 | Neblina | Meu relógio tá certo. Tu vai na caçamba. | My watch is right. You're in the back. |
| 7 | Biel [slaps the mounted gun] | Essa é a Patroa. Hoje tu encosta nela. | This is the Missus. Today you get to touch her. |
| 8a | Tiziu [ally; hands over a vest] | Era do Fabinho. | Was Fabinho's. |
| 8b | Thaís [no ally; throws a vest] | Veste. | Put it on. |

### G8 · Convoy radio and barks
| Event | Speaker | PT-BR | EN |
|---|---|---|---|
| Start | Kauã | Coé, bonde. Tô na escuta até a bateria acabar. | Coé, bonde. I'm on the radio till the battery dies. |
| Climb begins | Kauã | Laje da Babilônia acesa. Tem gente de tubo no ombro. | Babilônia rooftops are lit. Guys with tubes on their shoulders. |
| Launcher spotted | Biel | Tubo! Laje da direita! | Rocket! Right-hand roof! |
| Launcher spotted | Thaís | Caixa d'água. Um em cima. | Water tank. One on top. |
| Lead hit | Neblina | Tomei. Ainda anda. | Took one. Still rolling. |
| Lead armour low | Neblina | A frente aguenta mais duas. | The front takes two more. |
| Near miss on the pickup | Biel | Arranharam a Patroa! Quem foi? Aponta quem foi! | They scratched the Missus! Who did it? Point him out! |
| Bikes on the flank | Bruna [van window] | Segura a da esquerda, a da frente é minha! | Hold the left one, the front one's mine! |
| Reload, ally | Tiziu | Recarrega. Eu seguro. | Reload. I've got it. |
| Reload, no ally | Bruna | Recarrega rápido, Santa Marta! | Reload faster, Santa Marta! |
| Mid-climb | Kauã | Fogos na Tabajaras! Os homi tão subindo a Ladeira! | Fireworks on the Tabajaras! The cops are coming up the Ladeira! |
| Later | Kauã | Acharam a casa vazia. Tão abrindo a geladeira do Neblina. | They found the house empty. They're opening Neblina's fridge. |
| Later | Neblina | Deixa. Só tem cerveja. | Let them. It's only beer. |
| Near the gate | Kauã | Ih. Me viram. Tão subindo pro— [static] | Uh-oh. They've seen me. They're coming up to— [static] |
| Near the gate | Thaís | Kauã? Kauã. | Kauã? Kauã. |
| Near the gate | Neblina | Depois. | Later. |
| Restart | Thaís | De novo. | Again. |
| Gate | Neblina | Biel, não freia. | Biel, don't brake. |

### G9 · Standoff
The gang version adds two recorded lines to the shared bedroom standoff.

| Speaker | PT-BR | EN |
|---|---|---|
| Tomé [seeing the vest] | Santa Marta de colete. A Luana vai adorar. | Santa Marta in a vest. Luana's going to love this. |
| Luana [touching the "L." chain, before "I opened the door"] | Ele pagou o telhado, Léo. | He paid for the roof, Léo. |

## 8. The legitimate route: Aurélio, honest work

**Owner direction, 2026-12-11.** The blue ledger and the R$ 100,000 milestone both offer **Pay Tomé the R$ 100,000** and **Take the vans and go in**. If Léo needs more cash he can work for Duda. Paying at the gate leads to Fetch. Starting the raid at Bete’s keeps the cash and takes Aurélio’s own crew up Babilônia to the east wicket. The choice stays open until Léo starts the raid or pays. Losing Aurélio in the rescue closes his raid and leaves the ransom available. [Playable route](CAMPAIGN-GAMEPLAN.md#53-route-2-the-other-favela-the-chair)

### Playable sequence

| Step | Play |
|---|---|
| Paid errands | Carry Luz’s lunches, test Sabiá’s radio and check Bete’s raffle proof. |
| Rescue and ledger | Save Aurélio at Túnel Velho and read C8 at the bar. |
| Ransom | Work for Duda if short, book the meeting and pay at Tomé’s bell. |
| Vans | Arm up on the R$ 25,000 bar tab. **Start the raid** sends the vans out before the Day 2 deadline. |
| Assault | Follow Aurélio’s crew around Babilônia to the east wicket. Free Farofa and clear the yard to reach Tomé. |

### Earlier dialogue proposal
| Replaces | Speaker | PT-BR | EN |
|---|---|---|---|
| step 0 | Aurélio [at the bar door] | Arma aqui dentro não. Deixa com o Valmir, pega na saída. | No guns in here. Leave it with Valmir, get it on the way out. |
| step 0 | Aurélio | Quanto tu tem? | How much have you got? |
| step 0 | Léo | Quarenta conto. | Forty reais. |
| step 0 | Aurélio | Então começa agora. | Then you start now. |
| step 1 (rival-scenes.ts:56) | Aurélio | A Luz precisa de quarenta quentinhas no Quiosque da Volta antes do meio-dia. Paga na entrega. | Luz needs forty lunch boxes at Quiosque da Volta before noon. Cash on delivery. |
| step 1 (rival.ts:141) | Luz | Se chegar fria, o desconto sai do teu. | If they get there cold, the discount comes out of yours. |
| step 3 (rival.ts:150) | Sabiá | Dois mil na entrega. Fiado não. | Two grand on delivery. No credit. |
| any payout | Aurélio | Tá contado. Conta de novo na minha frente. | It's counted. Count it again in front of me. |
| late delivery | Aurélio | Atrasou dez minutos. Dez reais a menos. | Ten minutes late. Ten reais off. |
| handoff to Duda | Aurélio | A Duda no Farol paga vinte e cinco por corrida. Eu ligo pra ela. Se tu atrasar uma vez, eu nunca mais ligo. | Duda at the Farol pays twenty-five a run. I'll call her. You're late once, I never call again. |
| step 5 call (rival.ts:300) | Aurélio | Real Grandeza. Me fecharam no túnel. Vem logo. | Real Grandeza. They boxed me in at the tunnel. Come now. |
| if Léo has been to Pluma | Aurélio | O Neblina te ofereceu carro? Carro dele sobe a Ladeira e desce sem motorista. | Neblina offered you a car? His cars go up the Ladeira and come down without the driver. |
| Day 2 evening, every job on time, still short | Aurélio | Falta quanto? Eu cubro. Me paga em um ano. | How much short? I'll cover it. Pay me back in a year. |
| phone (contacts.ts:84-85) | Aurélio | Passa aqui. Tem serviço. | Come by. There's work. |
| dialogue.ts:6 | Nando | Lá no alto da Tabajaras. O bar do Aurélio. Fala que é meu amigo. | Top of the Tabajaras. Aurélio's bar. Say you're my friend. |

## 9. How the gang route ends against Tomé

**Built in S6.** The canon standoff leads to two cuts with Neblina and Tiziu in place of Aurélio and Valmir. The two cuts use 5.33 and 5.34 with the existing speedrun IDs.
- Every line in both films is rewritten.
- The narrator's table morals are removed. The long table stays on the Alto da Coruja pool terrace as a set, and nobody talks about it.
- The structure stays as approved: sparing and killing are opposites, and people are gained or lost across the time cards.
- The ending is tied to clue C8, "F. – dia 5".

**Local cut, 2026-12-11.** Both variants use the [ending player](CUTSCENES.md#reviewing-a-cut-locally). The narrator explains changes of allegiance and where the money goes. In *A cadeira*, “Deixa a janela aberta” enters 2.5 seconds into the bedroom scene. It drops out when the picture cuts to the roof and returns after Neblina’s last words, under the narrator and Nando’s call. “Domingo na baía” carries *Dia cinco* into Bruna’s song. The same eight chairs stay in the same wide shot as the table empties. The terrace is clear of other bathers. Farofa starts beside Léo and ends at the door.

| | **Spare: "Dia cinco" (the fifth)** | **Kill: "A cadeira" (the chair)** |
|---|---|---|
| Bedroom | Léo spares Tomé, sends Luana away and keeps Farofa. | Tomé falls and asks Luana to leave the window open. Luana kneels, reaches for him and begs him to look at her. |
| That night | Neblina tells Tomé to deliver Ferraz’s share on the fifth and bring Léo the rest. | Neblina says “Done.” Eight people from both crews sit down to supper. |
| Six months later | Léo pays Ferraz at Posto 6. Farofa waits outside. Léo invites Nando and Dani to supper. | Four people remain. Luana lifts the cash and asks Léo to get rid of his friends so they can keep both shares. Léo agrees. |
| Tabajaras | — | Tiziu lets Léo in. Tiziu and Neblina fall. Neblina says “I let you in, irmão.” Back at the table, Léo admits what he did to Nando. |
| The following summer | Léo’s friends fill the table. Farofa sleeps beside him. Ferraz still expects his envelope. | Luana and Léo eat together. She asks for the boat and stays aboard. Léo eats alone. Farofa backs away when called and lowers his head. |
| Sundays on the bay | Bruna brings the women from Pluma Dourada to Maré Branca. The narrator says that Léo started dating Bruna, the club’s lead singer. They dance to her song with their friends. | — |

The bedroom and roof scenes in *A cadeira* cut over Léo’s shoulder before the first sound cue. His hand pose, prop and flash follow the animation clock. The three impacts on Tomé and the one each on Tiziu and Neblina use the street cast’s visible damage. The Mixamo performances continue through each reaction and final line. Nando calls after Neblina finishes speaking.

**Alternative.**
- **Kill, "A casa no morro" (the house on the hill).** Neblina gives Léo Tomé's house to run. Luana stays and asks "Aqui ninguém tem medo, né?" (*Nobody's afraid up here, right?*), and Léo doesn't answer.
- **Spare, "O troco" (the change).** Tomé walks down the hill broke and Luana follows him. Neblina drops exactly R$ 100,000 from Tomé's safe at Léo's feet, with nobody left to pay it to.
- These need new films rather than recasts, and they drop the "Dia cinco" thread.

The game stages the falls with Mixamo motion and holds the final poses under dialogue. Two short Sulphur inserts cover Luana grieving and the arrival in Tabajaras. Both have live fallbacks. Time cards play over black and every line is voiced and skippable.

## 10. Open decisions for the owner

S6 ships the five-resident on-foot rule and the two cuts described above. Owner review remains open for those cuts and the remaining proposals below.

| # | Decision | Recommended default |
|---|---|---|
| 1 | **Voice language.** The game voices English with Rio slang; this route is written Portuguese first. | The hospital, convoy and bedroom use recorded English with Rio slang. The PT-BR column supplies the Portuguese subtitles. |
| 2 | **Track mapping.** | Target: the gang takes the `rival` track, and Aurélio's errands merge into `money` with Duda, leaving three leads. For the build, the gang ships as its own `gang` lead first (§1 build note), so Aurélio's working route is not broken while the gang route is built. |
| 3 | **Base on the Tabajaras** (§3). Decided by the owner on 2026-12-11 ("its Tabajaras"). | The Copacabana face, as hub and wings. The gang never enters Bar do Aurélio, and every gang place is at least 365 m from it. The routes share only the public Ladeira road. |
| 4 | **"Jumped in" as a batismo** on the football court with a watch that runs over. | Yes, at dawn on the empty court after the crew's baile. |
| 5 | **Who fires the RPGs.** | Corujas on Babilônia fire at the gang convoy. The police raid lands on the empty Tabajaras compound and is heard only on the radio. |
| 6 | **The undercover cop's boss.** | Ferraz (the "F." contact, clue C8). Bastos stays clean. |
| 7 | **The reaction window.** | The Stand prompt is up for the whole scene, F after the draw takes the bullet, and the draw lasts 2.4 s. Ship without slow motion; add 0.6× during the windup if playtests show most players miss it. |
| 8 | **Killing an undercover officer** (G4 kill branch) for the OpenGame entry. | Keep both branches. Taking the bullet gives the same reward without the kill. |
| 9 | **Boats.** | Check that Léo can fire from the surface and drive from Posto 5 past the Forte. Verify the marina mooring, motorcycle and garage handoff through the campaign. |
| 10 | **Knockout time.** | Wake at the later of batismo + 6 h and Day 2 14:00, with at least one hour left before 22:00. No ally adds 1 h. |
| 11 | **Civilian failure.** | None in the G8 convoy, as you asked. The on-foot compound keeps its existing five-resident rule unless you want that off too. |
| 12 | **Endings.** | Recast the long table and chair films with Neblina and Tiziu and rewrite every line ("Dia cinco" / "A cadeira"). |
| 13 | **How the legit route ends.** | Owner decision, 2026-12-11. Offer the ransom and Aurélio’s raid. |
| 14 | **Models.** | Six Meshy figures with face rigs (about 240 credits), plus a face rig for Nando. Kauã, Fabinho and Peixe stay on placeholder skins for now. |
| 15 | **The club.** | Re-dress Boate Vênus as Pluma Dourada: remove the poles and gate it behind its own non-adult flag. Rename the `stripper-*` ids before any jam build. |
| 16 | **Name checks.** | Check Neblina, Os Marimbondos, Sorriso, Pluma Dourada, Tem de Tudo da Lurdinha, Bar do Jurandir and Barraca da Neide against real Rio factions, nicknames and venues before recording, and against real bars in Copacabana and on the Tabajaras in particular. The repo has no collisions. |
| 17 | **Map** (§4). | Decided: everything is on the playable square. There is no district, no rebake and no tunnel. |
| 18 | **Concept art before models.** | Superseded by "build the entire campaign option now" (2026-12-11). The Borel paintings in §11 serve as mood boards for the matching wings, and geometry is built directly on the Tabajaras. |
| 19 | **No Sugar Loaf from the face** (§3). | The game's terrain puts the São João ridge between the Copacabana face and Pão de Açúcar. The paredão faces south-east over Copacabana to the sea. If the owner wants the peak in the golden-hour shot, that shot moves to the lookout or the ridge above it. |

## 11. Concept art place list

Concept paintings were made for the Borel on 2026-12-10, before the owner moved the compound. The files are in `artifacts/private-authoring/gang-route/places/`, with the briefs in `places.json`. That folder is private and git-ignored, and nothing in it goes into src/ or public/. The paintings are kept as **mood boards** for the matching Tabajaras places. They show mood, light and dressing; the layout comes from §3. The private compound brief (`gang-route/compound-brief.md`) and its four reference images guide structure and mood only.

| Painting (A and B takes) | Now the mood board for | Mission |
|---|---|---|
| `borel-compound-day` | Casa do Neblina and the pool laje, top of the face | G3, G4 |
| `borel-laje-paredao-golden` | The party laje and paredão at golden hour, facing the sea over Copacabana (no Maracanã) | G6 |
| `borel-laje-rehearsal` | The rehearsal roof | G3 |
| `borel-quadra-baile-night` | The quadra on baile night | G6 |
| `quadra-dawn-batismo` | The quadra at dawn | G6 |
| `borel-boca-line` | The boca and the speed bump at the foot of the Ladeira | G2 |
| `birosca-lurdinha` | Tem de Tudo da Lurdinha at the boca | G2 |
| `bar-do-jurandir` | Bar do Jurandir by the quadra gate | G3, G4, G6 |
| `crew-laje-tijuca` | The crew group shot (re-brief on the Casa laje if repainted) | cast |
| `reboucas-tunnel-chase`, `saens-pena-night` | Retired: no tunnel and no Tijuca on the route | — |

New paintings, only if the owner asks for them: the Atlântica chase with the girls at the windows (G2), the lookout over the Ladeira (G4, G8), the hit from the surf at Posto 5 (G5) and the boat escape past the Forte (G5).

The cast sheet's shared style line (`concepts/sheet.json`) still says "Morro dos Cabritos, a favela above Copacabana". Change it to "the Tabajaras, a favela above Copacabana" before any more cast concepts are painted.

*Unrelated stale line found while researching: docs/ENDINGS.md:16 still places Aurélio on Rua Jupira in Santa Marta. He has been at the top of Ladeira dos Tabajaras since 2026-12-09.*
