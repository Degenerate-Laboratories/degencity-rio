# DegenCity Rio · Screenplay

Draft 1 · November 19, 2026. Act I is a full shooting script with line IDs. Acts II–IV are scene breakdowns with the lines each scene has to hit. The cast speaks English with a lot of Rio slang brought in. Act I below still has the lighter first-draft level and gets a slang pass once the level in the voice auditions is approved. [Slang glossary](slang.md) Built from `background.md`, `act-1.md`, `archive/acts-overview.md` and `../charatures.md`. [Cast zoo data](../../src/content/cast.ts)

## What this draft settles

| Question the three drafts left open | This draft |
| --- | --- |
| Where Léo starts | Broke at 37, at Lapa's Tuesday takeover with the good shirt on and half a green car he cannot fuel. The crew boss in `background.md` is where he arrives, in Act III. |
| Four acts or five chapters | Four acts, as in `archive/acts-overview.md`. The second takeover and the last-seat choice from Chapter I open Act II. |
| The night Davi names a partner | Act III, scene 3.09. Léo’s sheet (cream polo, gold watch) is his look for that night. In Act I it is his only good shirt. |
| Who the player controls | Léo from the start. Lia from Act II. A third lead, the wild one, from Act II. **Proposed:** Jonas “Faísca” Barreto, written into the unnamed night-one rival. |
| Two men named Sérgio | Léo’s father keeps the name. Carol’s father becomes **Seu Álvaro** here. `charatures.md` still says Sérgio. |
| How much the player watches | Everything is watched until a scene is marked DRIVE, PLAY or MISSION. Act I opens on the hands-on stretches: the takeover walk, the race and the fare tour. |

## How a scene is written

| Mode | What the player does |
| --- | --- |
| **STORY** | Watches. Characters on foot, fixed and tracking cameras. Skippable. |
| **RIDE** | Watches. The car drives the route itself and the cameras below cut on the speaker. |
| **DRIVE** | Drives. Lines play as audio with captions from a chase camera. |
| **PLAY** | Walks. One objective, ambient lines. |
| **MISSION** | Full control. Race, fight, chase or theft with retry. |

Car cameras. Lip sync is only visible in C1–C4. Cut to C5–C7 for any line whose face is not ready.

| Camera | Shot |
| --- | --- |
| C1 | Windshield two-shot from the hood: driver and front passenger |
| C2 | Driver close, from the passenger-side pillar |
| C3 | Front passenger close, from the driver-side pillar |
| C4 | Back seat, from between the front headrests |
| C5 | Over the driver’s shoulder from the back seat, road ahead |
| C6 | Exterior side track at the driver’s window |
| C7 | High wide behind the car, city in frame |
| C8 | Kerb camera, fixed, for doors opening and closing |

A line is `` `act.scene.line` SPEAKER (direction): text ``. A trailing `w` or `l` marks the win or lose take. `EVENT` rows are the triggers staging listens for. `(O.S.)` is a voice with no model on screen, `(PHONE)` and `(RADIO)` are filtered.

Seats in the green car: Léo drives, Nando takes the front, Bia sits behind the driver, Dani behind the passenger.

---

## PROLOGUE · TOMORROW NIGHT

The game opens as a boyfriend simulator and stops being one. Léo, 37, and Luana, 29, rent a house built up room by room at the top of Santa Marta, with the whole city off the balcony and a dog called Farofa. He is good. She is good. She picks up the wrong bag. By dawn she and the dog are gone on the back of two motorbikes and Léo owes a hundred thousand reais by tomorrow night. Everything after this is about getting her back. Dani, her best friend, hid the two kilos; nobody knows that yet, and nothing here gives it away beyond Dani never looking at the bag. Luana saw the courier come off his motorbike on Voluntários and ran with his bag; she tells Léo it was thrown from a car. Films (`EVENT film:<id>`) are the owner's image-to-video cutscenes; until a clip exists the slot shows its still or its description.

### 0.01 · Sunday
**PLAY · INT. LÉO AND LUANA'S HOUSE, TOP OF SANTA MARTA · DUSK**

A front room and kitchen open to a balcony over the favela and the bay; behind them a bedroom, a wash corner and a bathroom. Two couches that do not match, a gas range, a clay water filter, the dog's bed by the balcony door. The mess of a man alone for a weekend. Tidying is his to do or leave: the scene goes on when he waits for her at the balcony rail.

- EVENT `shot:arrive` · Blue hour over Santa Marta, the first windows lit. The camera comes in over the roofs of the favela, the wires and the kites, to a pink house at the top of the hill and Léo at its balcony rail. Title: Santa Marta.
- EVENT `phone:ring` · Léo lifts his phone at the balcony rail. LUANA on the screen. He answers after one ring, or sooner with F.
- `0.01.01` LUANA (PHONE): Amor, I'm leaving the pool. Twenty minutes. Is the house clean?
- `0.01.02` LÉO: Define clean.
- `0.01.03` LUANA (PHONE): Léo.
- `0.01.04` LÉO: It's clean. It's very clean. Take the long way home.
- `0.01.05` LUANA (PHONE): I can hear the pizza box from here, gato. Twenty minutes.
- EVENT `phone:hang` · He looks at the screen a second longer, then puts the phone away. The controls are his.
- EVENT `objective` · **Wait for Luana on the balcony.** Léo can tidy up, pet Farofa or take a quick shower before she arrives. F at the TV or the action wheel starts Rio Turbo. Léo can steer with A and D or put the game down with F. Three seconds in, cut straight from the race to Luana in the doorway.
- `0.01.06` LÉO (to himself, at the rail): Thirty-seven years old, watching the lane like the dog does. Nobody tell her.

### 0.02 · Home
**STORY · INT. THE HOUSE · DUSK**

Luana home with her handbag, hair still wet from the pool. Farofa gets to her first. Léo comes in off the balcony and they meet at its door, the city behind them. Whatever he did or did not pick up is still where it was.

- EVENT `cast:home` · Luana by the balcony door, her handbag on her shoulder; Léo in from the rail.
- `0.02.14` LÉO (if he chose the video game, startled): Wait. How’d you get here so fast?
- `0.02.15` LUANA (if he chose the video game, deadpan): I heard the controller.
- `0.02.13` LUANA (if he played before finishing the cleanup): Léo. You told me it was clean. Put the controller down and look at this mess.
- `0.02.01` LUANA (to the dog): Farofa! Oi, meu amor! Did he feed you, or did you two just watch football?
- `0.02.02` LÉO: He ate before I did. He ate some of mine.
- `0.02.03` LUANA (arms round his neck): Hmm. You smell like detergent. Did you clean for me, or did you fall in it?
- `0.02.04` LÉO: I cleaned. With these hands. I want that remembered at Christmas.
- `0.02.05` LUANA: Vem cá.
- `0.02.06` LÉO: Three years, and I still go stupid when you walk in.
- `0.02.07` LUANA: You were stupid before, amor. I just walk in.
- `0.02.08` LUANA: The landlord called again. Four hundred, Léo. Friday.
- `0.02.09` LÉO: Friday I get paid for the Botafogo job. We're fine. We're always fine by Friday.
- `0.02.10` LUANA: And my mother's roof? It rained on Caio's bed again.
- `0.02.11` LÉO: Then Saturday I'm on your mother's roof with a hammer, and she can shout at me from below, the way she likes.
- `0.02.12` LUANA (dropping her bag on the kitchen table, the gold chain hanging over its flap): She does like it. Okay. Shower. Don't touch my stuff.
- EVENT `door:bathroom` · She goes into the bathroom, leaves the door open and starts the water.

### 0.03 · Don't Touch My Stuff
**PLAY · INT. THE HOUSE · NIGHT**

- `0.03.01` LÉO (to himself): "Don't touch my stuff." My charger has been in that bag since March.
- EVENT `objective` · **Look in her bag.** On the kitchen table. As he opens it, show Luana in her towel and chain under the spray through the drawn-back curtain, then back to the bag.
- EVENT `marker:bag-open` · STORY from here. Léo lays out the watch, earrings and an empty velvet box on the kitchen table.
- `0.03.02` LÉO (digging): Towel. Goggles. My charger. I knew it.
- `0.03.03` LÉO (lifting out a velvet box): And what are you? Joalheria Atlântica. A gold watch. Earrings. And a box with nothing in it.
- `0.03.04` LÉO: Lu? Lu, what was in the empty one?

### 0.04 · Thrown From a Car
**STORY · INT. THE HOUSE · NIGHT**

- EVENT `cast:necklace` · Luana in the bathroom doorway in an ivory towel. The square gold pendant rests against its folded edge. Léo stands by the table.
- `0.04.01` LUANA: Don't look at me like that.
- `0.04.02` LÉO: I'm not looking at you. I'm looking at a year of my salary, sitting on your neck.
- `0.04.15` LÉO (looking at the chain): Where's this from?
- `0.04.16` LUANA: A gift. Don't start.
- `0.04.03` LUANA: Somebody threw the bag out of a car. On Voluntários. I picked it up. That's all.
- `0.04.04` LÉO: Lu. People throw cigarettes out of cars. Sometimes a husband. Not gold.
- `0.04.05` LUANA: Rich people throw everything.
- `0.04.06` LÉO: And then they send somebody to pick it up.
- `0.04.07` LUANA (quiet): It rains on my brother's bed, Léo. Tomorrow I sell this in the Saara and my mother has a roof. One day.
- `0.04.08` LÉO: And the day after, somebody comes up this hill asking who sold it. I can't fix that with a hammer.
- `0.04.09` LUANA: You're scared.
- `0.04.10` LÉO: Of course I'm scared. There's one thing in this house I can't replace, and she's wearing a stolen necklace.
- `0.04.11` LUANA (a small smile): It does look good on me.
- `0.04.12` LÉO: It looks incredible on you. That's what makes me so angry.
- `0.04.13` LÉO: Tomorrow we find out whose it is. If there's a reward, your mother gets her roof. If there isn't, I'm up there Saturday anyway.
- `0.04.14` LUANA (laughing despite herself): With your one hammer. Tá bom. Tomorrow. Now come to bed, idiot.

### 0.05 · Lights Out
**PLAY · INT. THE HOUSE · NIGHT**

- EVENT `objective` · **Get some sleep.** The bed, through the door by the sofa.
- EVENT `cut:black` · Title: 03:12.
- EVENT `sound:knock` · Three knocks at the door, then three more.
- `0.05.01` LUANA (O.S., whispering): Léo. Léo, the door.

### 0.06 · Three Knocks
**PLAY · INT. THE HOUSE · NIGHT**

- `0.06.01` DANI (O.S.): Lu? Lu, it's me. Open up. Please.
- EVENT `objective` · **Answer the door.** The front door, past the kitchen table.
- `0.06.02` LÉO: Dani? It's three in the morning. Who died?
- `0.06.03` DANI (shaking, not looking at him): I'm sorry. I'm so sorry, Léo.
- EVENT `film:p02` · The door kicked wide. Five men fill the doorway behind Dani: a heavy man in gold chains and an owl-print shirt at the front, a giant in a tank top at his shoulder. Os Corujas.

### 0.07 · The Owls
**STORY · INT. THE HOUSE · NIGHT**

Os Corujas are a fictional crew. Tomé leads them: heavy, bald, gold on every finger, a smile with no fun in it. His crew: the enforcer, the lieutenant, the rider, the lookout.

Léo and Dani stand with their hands on their heads, the lieutenant by the stove with an eye on them and the enforcer at Léo's shoulder. Luana is on her knees in front of the settee, the rider over her. Farofa is already out on the lane with the lookout, barking. Tomé is at the balcony door with his back to the room, looking at the view.

- `0.07.01` TOMÉ: Nice view. You can see the whole city from here. You could have seen us coming up, too, if anybody had looked.
- `0.07.02` TOMÉ: Last night my courier comes off his bike on Voluntários. He's lying in the road, and a pretty girl picks up his bag and runs.
- `0.07.03` LUANA: There was jewellery. That's all that was in it. I swear on my mother—
- `0.07.04` TOMÉ: There was jewellery. And under the jewellery, two kilos.
- `0.07.05` LÉO: Take the gold. Take the television. Take whatever you want, there's nothing else here.
- `0.07.06` TOMÉ: I looked. The gold's here. My two kilos aren't.
- `0.07.07` TOMÉ: Two kilos is a hundred thousand reais. You have until tomorrow night.
- `0.07.08` LÉO: A hundred thousand? Brother, look around. The sofa is two different sofas.
- `0.07.09` TOMÉ: I'm looking. That's why she comes with me. And the dog. So you don't get ideas about moving.
- `0.07.10` LÉO: Not her. Take me. I'm the one who— take me.
- `0.07.11` TOMÉ: You, I need working.
- `0.07.12` LUANA: Léo!
- `0.07.13` LÉO: Lu, look at me. Look at me. Tomorrow night. I'm coming.
- EVENT `film:p04` · Luana cries out and twists toward Léo. Two men pull her through the front door. Farofa has already been taken outside. The doorway empties.
- `0.07.14` TOMÉ (turning back from the landing): Tomorrow night. Not a minute later. Call the police and you never see either of them again.

The intended exterior continuation shows Luana on a motorbike and Farofa in a crate on the second bike, tail lights heading down the alleys. That shot is still to be made.

### 0.08 · Tomorrow
**PLAY · INT. THE HOUSE · DAWN**

- EVENT `cut:black` · Title: DEGENCITY RIO. Card: A hundred thousand reais by tomorrow night.
- EVENT `cast:lane` · Dani in the open front door, arms wrapped round herself.
- `0.08.01` DANI: I'm sorry. I'm so sorry, Léo.
- `0.08.02` LÉO: Go home, Dani. Lock your door.
- `0.08.03` LÉO (to himself): Forty reais and a phone. Okay. Okay. I'm coming, Lu.
- EVENT `objective` · **Get Luana back.** A hundred thousand reais, or the two kilos, by tomorrow night.

---

## ACT I · HALF A CAR

### 1.01 · The Takeover
**PLAY · EXT. POSTO ONDA FORECOURT, AVENIDA AUGUSTO SEVERO, LAPA · NIGHT**

Léo, 37, broke, wearing the good shirt. Lapa's Tuesday takeover: engines ticking, music off a sound stage, a crowd of about forty, a dozen parked cars with their hoods up, one car turning circles at the junction below. The crowd watches the cars, not the arrivals.

- `1.01.01` SPECTATOR-1: Joninhas left the gold one running again.
- `1.01.02` SPECTATOR-2: Third week running. One day somebody is going to test that theory.
- `1.01.03` LÉO (under his breath): Somebody will.
- EVENT `objective` · **Find the car with the keys in it.** The gold coupé at the end of the row, engine running, nobody near it.

### 1.02 · Keys In It
**STORY · EXT. THE GOLD COUPÉ, THE FORECOURT · MOMENTS LATER**

Cast: Léo, Lia by phone. Faísca across the lot, back turned, working the crowd. The door of the gold coupé stands open, the engine warm. It is Faísca's Brasa, the gold muscle coupé he drove to the win last year. Camera: kerb shot on the car, then C8 for the doors.

- `1.02.01` LIA (PHONE): I said seven, with fuel in it. Where are you?
- `1.02.02` LÉO: Out. Networking.
- `1.02.03` LIA (PHONE): That's not our car. Whose is that?
- `1.02.04` LÉO: Nobody's, right now. Keys are in it.
- `1.02.05` LIA (PHONE): Léo. That is somebody's whole life in—
- EVENT `car:started` · he drops it into gear. Across the lot, Faísca turns around.
- `1.02.06` FAÍSCA (O.S.): That's not a rental!
- `1.02.07` LÉO: Talk later! Motor now!

### 1.03 · The Queue
**RIDE · THE FORECOURT TO THE START LINE · NIGHT**

Lia hangs up and is somehow already in the passenger seat. The coupé rolls out onto Avenida Augusto Severo; headlights swing in behind and stay there. Cameras: C7 for the roll-out, C1 when the headlights fill the mirror.

- `1.03.01` FAÍSCA (over the engines): Nobody touches the red one! That's rule one!
- `1.03.02` LIA: Rule two says you left it running, Jonas.
- `1.03.03` FAÍSCA: Down to the Largo, back up the hill. One lap. Winner keeps the car.
- `1.03.04` LÉO: And the loser?
- `1.03.05` FAÍSCA: Loser walks home dressed like the till. Everybody gets something!
- EVENT `call:nando`
- `1.03.06` NANDO (PHONE): Léo. Whatever that noise is, the club's till is not involved. Meanwhile: Maré Alta, ten minutes. Three fares, fifty a head. Lapa, Copacabana, Leme.
- `1.03.07` LÉO: I'm wearing the good shirt.
- `1.03.08` NANDO (PHONE): Then drive carefully, and win.
- EVENT `race:start`

### 1.04 · Half a Car
**MISSION · THE VOLTA DA LAPA, TWO LAPS · NIGHT**

The Lapa circuit. Léo drives, Lia rides shotgun, Faísca hunts in the black coupé. The engine and the crowd carry the race, so the script has five lines.

- `1.04.01` LIA (on the grid, an expert): Left lane is oil. Trust the kerb, not your eyes.
- `1.04.02` LÉO: You don't drive.
- `1.04.03` LIA: I build. Same nerves, less talking.
- EVENT `race:start` · the crowd drops a shirt.
- EVENT `race:50%` · the black coupé fills the mirrors.
- `1.04.04` LIA (quiet): Say the word and I ruin his night.
- EVENT `choice:tires` · Lia can lean out and shoot out Faísca's tyres. **Cheat to win.**
- `1.04.05w` LÉO: Ruin it.
- `1.04.05l` LÉO: Not tonight.
- EVENT `race:finished(win|lose)`

### 1.05 · The Purse
**STORY · EXT. THE FINISH, LARGO DA LAPA · NIGHT**

Both cars back where they started, the crowd flooding in. Camera: kerb wide, then C8 on the doors.

If the player won:
- `1.05.01w` FAÍSCA (slaps the gold roof, delighted): Again! No. Pay the man. Then again.
- `1.05.02w` FAÍSCA (drops a wad on the dash): A thousand. Count it where people can see.
If the player lost:
- `1.05.01l` FAÍSCA (leaning in the window): You lifted at the corner. Why'd you lift?
- `1.05.02l` LÉO: I was saving something.
- `1.05.03l` FAÍSCA (tosses the keys through the window): Boring. Thursday, Posto Onda by the fort. I want the rematch more than the car.
Both:
- `1.05.04` FAÍSCA: Who do you drive for?
- `1.05.05` LÉO: Whoever calls.
- `1.05.06` FAÍSCA (taps his own chest): Then I'm calling. Posto Onda, Thursday.
- `1.05.07w` LIA (counting the notes into her lap): He's going to want Thursdays now.
- `1.05.07c` LIA (dumping the magazine in her lap): You let me do that, and now he wants Thursdays.
- `1.05.07l` LIA: Clean, then. He'll talk about that corner for years. Both of you will.
- `1.05.08w` FAÍSCA (walking off, laughing): Keep the keys, Serginho's boy! Keep the keys!
- EVENT `objective` · **Pick up Nando's fares at Maré Alta.** Mission title: THREE ADDRESSES.

### 1.06 · One Lap Home
**RIDE · THE FINISH TO MARÉ ALTA, DOWN RUA JOAQUIM SILVA · NIGHT**

The red coupé is now the gold coupé under Léo: Faísca's Brasa.

The red coupé rolls the last lap alone. Faísca hands the keys through the window. The street empties as it goes. Cameras: C5 held long, then the memory below.

- `1.06.01` FAÍSCA (through the window): Gold goes home with you tonight. Scratch it and I keep the thumbs.
- `1.06.02` LÉO: Poetic.
- `1.06.03` LIA (climbing out, keys in Léo's hand): Oil's fresh. Fifteen hundred on the clock. She pulls left under brake, so don't brake like you're sorry.
- `1.06.04` LÉO (to himself): Twelve blocks of nobody owing me anything.
- EVENT `route:25%` · the street outside the car goes back twenty-nine years.

### 1.07 · Front Seat
**RIDE · INT. SERGINHO'S CAR, CATETE TO LAPA · NIGHT, OCTOBER 1997**

Cast: Serginho (driving), Léo aged 8 (front). Vehicle: cream 1980s saloon, speakers stacked in the back. Background: yellow-and-white bunting over the street for the papal visit, police lights two blocks off, period traffic. Cameras: C1 to open, C2 and C3 on the lines, C7 once over the Arcos.

- `1.07.01` SERGINHO: Seat belt.
- `1.07.02` LÉO-8: Mãe says I can't ride in front.
- `1.07.03` SERGINHO: Did she say it in this car?
- `1.07.04` LÉO-8: No.
- `1.07.05` SERGINHO: Then it's a house rule. This is a car.
- `1.07.06` LÉO-8 (whistles through his fingers, badly):
- `1.07.07` SERGINHO: Who taught you that?
- `1.07.08` LÉO-8: Tio Gilvan.
- `1.07.09` SERGINHO: Did he teach you to do it right, or just loud?
- `1.07.10` LÉO-8: Loud.
- `1.07.11` SERGINHO: That's Gilvan.
- EVENT `route:45%` · a patrol car passes the other way, lights on, no siren.
- `1.07.12` LÉO-8: Is the dance next week canceled?
- `1.07.13` SERGINHO: Who said canceled?
- `1.07.14` LÉO-8: Everybody. Because of the Pope.
- `1.07.15` SERGINHO: The Pope's not coming to our dance. I asked. He's busy.
- `1.07.16` LÉO-8: You asked the Pope?
- `1.07.17` SERGINHO: I asked a man who knows a man. Same way I got six people into a sold-out show on Saturday. You know how many tickets I had?
- `1.07.18` LÉO-8: Six?
- `1.07.19` SERGINHO: None. That's the job, Leozinho. Anybody can get in with a ticket.
- `1.07.20` LÉO-8: Can I carry the cable?
- `1.07.21` SERGINHO: The orange one. Over the shoulder, like a man going to work.
- EVENT `route:100%` · the car stops outside the hall. Cut to 1.08.

### 1.08 · The Hall
**STORY · INT./EXT. DANCE HALL, RUA JOAQUIM SILVA, LAPA · LATER**

Cast: Serginho, Léo-8, Gilvan aged about 30, Davi aged 19, four adults stacking chairs (no lines). This is the building that becomes Maré Alta. Props: speaker stacks, stacked chairs, the coil of orange cable. The camera stays at Léo's height and on Léo. The shooting is heard and seen only as a flash on his face.

- `1.08.01` GILVAN (O.S., from the street): Serginho! Come out here a second.
- `1.08.02` SERGINHO (to Léo): Coil that. I'll be right back.
- EVENT `serginho:exits` · Léo lifts the cable onto his shoulder and follows to the door.
- `1.08.03` GILVAN (sees the boy, whistles once through his fingers, soft): Go back inside, campeão.
- `1.08.04` SERGINHO: Gilvan. Not in front of—
- EVENT `shot` · one gunshot. The cable slides off Léo's shoulder. Gilvan looks at him, then walks away.
- EVENT `davi:enters` · Davi comes out of the hall, picks Léo up and turns the boy's face into his shoulder.
- `1.08.05` DAVI-19: Don't look. I've got you. I've got you.

### 1.09 · The Carry
**STORY · EXT. SANTA MARTA STEPS · NIGHT**

Cast: Davi-19 carrying Léo-8. Marlene as a silhouette in a lit doorway. Three shots: the foot of the hill, the tiled stair, the door. No music.

- `1.09.01` MARLENE (O.S.): Where's Sérgio?
- `1.09.02` MARLENE (O.S.): Davi. Where's Sérgio.
- EVENT `cut:black` · Title: DEGENCITY RIO. Card: 2026.

### 1.10 · Three Addresses
**STORY · EXT. MARÉ ALTA, RUA JOAQUIM SILVA, LAPA · NIGHT**

Cast: Léo (in the car), Nando, Bia, Dani. The 1997 hall with a warm red sign. Camera: C8 for the doors, then C1.

- EVENT `door:front` · Nando gets in the front and reaches for the radio before he sits.
- `1.10.01` NANDO: Rua do Lavradio. Two minutes from here. I could walk it.
- `1.10.02` LÉO: Then walk it.
- `1.10.03` NANDO: I'm paying. I ride.
- EVENT `door:rear` · Bia and Dani get in the back.
- `1.10.04` BIA: Duvivier. Copacabana.
- `1.10.05` DANI: Leme.
- `1.10.06` BIA: You live with me.
- `1.10.07` DANI: I'm seeing a friend.
- `1.10.08` LÉO: That's three addresses. Who's paying for the tour?
- EVENT `gesture:point` · Bia and Dani point at Nando. Nando points at himself.
- `1.10.09` NANDO: The till's paying. I'm just the hand.
- `1.10.10` LÉO: Copacabana first, then. Ladies before the hand.
- `1.10.11` NANDO: I'm two minutes away!
- `1.10.12` LÉO: You'll be two minutes away later.

### 1.11 · Whose Radio
**RIDE · LAPA TO COPACABANA BY THE ATERRO AND TÚNEL NOVO · NIGHT**

Cameras: C1 for the bickering, C4 for the sisters, C2 held on Léo through the tape exchange, C7 across the bay.

- `1.11.01` NANDO (changes the station): No.
- `1.11.02` NANDO (changes it again): No.
- `1.11.03` LÉO: That's my radio.
- `1.11.04` NANDO: It's Lia's radio. I've seen the receipt.
- `1.11.05` BIA: Is this Lia's car?
- `1.11.06` LÉO: Half.
- `1.11.07` DANI: Which half?
- `1.11.08` LÉO: Tonight? The half that's working.
- `1.11.09` NANDO: Take the Aterro. Not this lane. You brake like you're apologizing.
- `1.11.10` LÉO: You want to drive?
- `1.11.11` NANDO: I want to arrive.
- EVENT `route:40%` · the bay opens on the left. C7.
- `1.11.12` BIA: You're Serginho's boy.
- `1.11.13` LÉO: I'm thirty-seven.
- `1.11.14` BIA: You're Serginho's boy, thirty-seven. I've got a box at the station with his name on it. Dance tapes. One still has him on it, taking requests.
- `1.11.15` LÉO: Keep it.
- `1.11.16` BIA: I want to play it on air.
- `1.11.17` LÉO: Then you don't need me.
- `1.11.18` BIA: I need you to say yes.
- `1.11.19` LÉO (eyes on the road): Ask me when I've eaten.
- `1.11.20` DANI: He hasn't eaten. Look at him. He put the dinner in the shirt.
- `1.11.21` LÉO: It's a good shirt.
- `1.11.22` DANI: It's a very good shirt.
- EVENT `route:80%` · tunnel. Sodium light across the faces.
- `1.11.23` NANDO: Davi asked who was driving. I said you. He said, "Serginho's boy? Good. He needs it."
- `1.11.24` LÉO: He said that.
- `1.11.25` NANDO: He said it nicely.
- `1.11.26` LÉO: He says everything nicely.

### 1.12 · Duvivier
**STORY · EXT. RUA DUVIVIER, 64, COPACABANA · NIGHT**

Camera: C8 on the kerb, then C4 on Dani the moment the door shuts. Bia's door is the one with the tapes behind it.

- `1.12.01` BIA (getting out): Dani. Home by two.
- `1.12.02` DANI: Yes, Mãe.
- `1.12.03` BIA (at Léo's window): Think about the tape. He's laughing on it.
- EVENT `door:closed`
- `1.12.04` NANDO: Two fares down. One address left.
- `1.12.05` DANI: Mine first. Leme. There's water in the deal.
- `1.12.06` NANDO: Leme is the opposite of the till, Dani.
- `1.12.07` DANI: The till can watch. Who do you drive for, Léo?
- `1.12.08` LÉO: Whoever calls tonight.
- `1.12.09` DANI: Then call this. Two minutes at the water.
- EVENT `car:turns-south`

### 1.13 · Leme
**STORY · EXT. LEME END OF THE AVENIDA · NIGHT**

Cast: Léo, Nando (still in the car), Dani. Camera: C8 on the kerb, the sea behind the doors. A silent figure at the kiosk, off-duty, white tank, gold shades, watches the green half of Léo's luck. He has no line.

- `1.13.01` DANI (getting out): I never saw the car. Tell your mechanic friend it drives like a liar.
- `1.13.02` LÉO: Two minutes of water.
- `1.13.03` DANI (already walking): You drove it. The water doesn't know.
- EVENT `door:rear` · Dani crosses the avenue and does not look back.

### 1.14 · Paid by the Corner
**RIDE · LEME TO RUA DO LAVRADIO, LAPA · LATE NIGHT**

Two men and an empty back seat. Cameras: C1 held long, C3 on Nando counting, C6 for the silence.

- `1.14.01` NANDO (counting from an envelope): Fifty. Fifty. Fifty. And ten because nobody died.
- `1.14.02` LÉO: Generous.
- `1.14.03` NANDO: It's Davi's ten.
- EVENT `route:30%` · eight seconds with no line.
- `1.14.04` NANDO: The driver you replaced makes four hundred a week to fall asleep in the ice room.
- `1.14.05` LÉO: Is that an offer?
- `1.14.06` NANDO: It's a number. Thursday there's a wedding party that needs taking home. Two runs. It pays better if they like you.
- `1.14.07` LÉO: People like me.
- `1.14.08` NANDO: People like your father. You haven't given them anything else to work with.
- `1.14.09` LÉO: Are you always this warm?
- `1.14.10` NANDO: I'm warm on Fridays. Left here. Your other left.
- EVENT `marker:lavradio` · C8.
- `1.14.11` NANDO (getting out): Thursday. Same car. Don't race it.
- `1.14.12` LÉO: I didn't race it. I drove it quickly near other people.
- `1.14.13` NANDO (through the window): You drive like you get paid by the corner.

### 1.15 · The Clutch
**STORY · EXT. OFICINA SOL, FOOT OF SANTA MARTA · DAWN**

Cast: Lia, Léo. She is waiting with a coffee, the green car's hood already up beside her. She walks round the red coupé once before she speaks, and the camera goes round with her. The oxblood work jacket.

- `1.15.01` LIA: How much did you win?
- `1.15.02w` LÉO: A thousand.
- `1.15.02l` LÉO: A hundred. And a job offer.
- `1.15.03` LIA: Good. That covers my half. Now tell me what happened to the clutch.
- `1.15.04` LÉO: Nothing happened to the—
- `1.15.05` LIA (hood open, hand out for the keys): Léo. I can hear it from here.
- `1.15.06` LÉO (hands them over): It's seven o'clock. There's fuel in it. Mostly other people's.
- `1.15.07` LIA (looks at the gauge): Somebody else paid for that.
- EVENT `cut:black` · Card: ACT II · HALF THE DOOR.

## ACT II · HALF THE DOOR

Racing gets Léo and Lia noticed. Rides become thefts. The act ends with the first people on his payroll and the keys to a shot-up club.

| Scene | Mode | Where | Who | What happens | The line to hit |
| --- | --- | --- | --- | --- | --- |
| 2.01 Can I Work for You | RIDE | Ladeira dos Tabajaras to Botafogo | Léo, Faísca | Faísca calls, as promised. He needs a lift with a car battery on his knees. By the end of the ride he has asked for a job and explained that he can start anything with wheels. | FAÍSCA: “Can I work for you?” LÉO: “Doing what?” FAÍSCA: “What have you got?” |
| 2.02 The Wedding Run | RIDE | Copacabana hotel to Posto 6 | Léo, Carol | Thursday’s job. Carol was on reception when Léo hauled speakers. She calls him Leozinho do som in front of the guests. He lets her. | CAROL: “Leozinho do som! Look at you. A shirt.” |
| 2.03 The Pool | STORY | Swimming club by the beach | Léo, Carol, Luana, Clara, Pedro, Ferraz | Luana teaches Pedro and Clara. Clara twists a wrist at the volleyball net. Léo waits with her until her father arrives. Ferraz thanks him and takes a long look at the green car. No violence in this scene. | FERRAZ: “You waited. Most people find somewhere to be.” |
| 2.04 First Start | MISSION | Copacabana side streets | Faísca (playable), Lia | First theft and the player’s first minutes as Faísca. He opens and starts a marked car while Lia times him from the green car. | LIA: “Forty seconds.” FAÍSCA: “I stopped to adjust the seat.” |
| 2.05 Davi’s Back Seat | RIDE | Santa Teresa to Lapa | Léo, Davi, Nando | Davi rides in the back with the front seat empty. He is warm, funny and proud. He says Serginho’s boy twice. He offers Léo one club night. | DAVI: “Your father held that door for me. I’m giving you half of it for a night.” |
| 2.06 Second Takeover | MISSION | Posto Onda, then the Três Túneis loop | Léo, Lia, Rafa, Faísca, Dani, Nando, Turma do Túnel | The race is stopped by a fight between Léo’s people and the Turma do Túnel. The player gets the car out through the tunnels. | NANDO: “This is why I walk.” |
| 2.07 The Last Seat | STORY, one choice | Tunnel mouth | Léo, Dani, Faísca | One seat is left. Dani or Faísca. The other is left on the kerb with the Night Detail arriving. **Proposed pair.** Whoever stays behind brings it up in Acts III and IV. | Left behind: “Go. I’ll remember the car.” |
| 2.08 The Guest List | STORY | Maré Alta door, Lapa | Léo, Lia, Nando, Rafa | Léo’s club night. He pays everyone for the first time and discovers he likes deciding whose name is on the list. | LIA: “You wrote your own name first.” |
| 2.09 Dinner | RIDE | Santa Marta to a restaurant in Botafogo | Léo, Marlene | Marlene rides in front and turns the music down herself. He pays. She asks where the money is from and accepts the first answer. | MARLENE: “I’ll believe that tonight.” |
| 2.10 The Door | MISSION | Maré Alta, inside and out | Léo, Lia, Faísca (all playable), Davi, Nando, Turma do Túnel | The Turma do Túnel take the club on a full night. The first large battle. The player switches between Lia in the street, Léo in the sound booth his father worked, and Faísca coming in from the roof. | LÉO, at the desk: “He stood here.” |
| 2.11 The Keys and the Bill | STORY | Maré Alta, morning | Léo, Davi, Ferraz | Davi hands Léo a share of the door and the invoice for the damage. Ferraz is outside with a notebook. It is their second meeting. | FERRAZ: “Last time I saw you, you were holding my daughter’s bag.” |

## ACT III · THE PRICE OF A RIDE

Léo has money, a payroll and a name. He spends all three.

| Scene | Mode | Where | Who | What happens | The line to hit |
| --- | --- | --- | --- | --- | --- |
| 3.01 Payday | STORY | Oficina Sol | Léo, Lia, Nando, Rafa, Faísca, crew | A wage argument in front of everybody. Léo wins it with a joke. | LÉO: “Ask Nando. He’s the man who holds all my money.” |
| 3.02 The Empty Chair | STORY | Rua do Lavradio | Léo, Caio, Lia | Nando does not come home. Caio has the coffee on for two. A phone call names a figure equal to the crew’s payday. | CAIO: “He never misses the coffee.” |
| 3.03 Both | MISSION | Glória waterfront warehouses | Léo, Lia, Faísca (playable) | Léo has promised the ransom and the payday. The player takes the money to the drop and brings Nando out. The payday is gone either way. | LIA: “You promised both. Pick the one you meant.” |
| 3.04 The Back Seat | RIDE | Glória to Lapa | Léo, Lia, Nando | Nando opens the back door and gives his address. Léo starts explaining what the rescue cost. C4 stays on Nando. | NANDO: “Lia. Turn the radio up.” |
| 3.05 Radio Off | RIDE | Glória to Praça Cardeal Câmara, under the Arcos | Léo, Joana, then Gilvan | Joana asks for a lift to see her father. Léo drives the daughter of the man from 1997 to a reunion he wants to stop. Gilvan is sixty and waiting on a bench. He whistles through his fingers to get her attention. | JOANA: “You can wait in the car. You’re good at that.” |
| 3.06 That Was My Turn | RIDE | Santos Dumont forecourt to Glória | Léo, Otávio Lessa, Faísca | Léo collects a rival promoter, an adult who thinks they are going to lunch to settle a debt. The same pickup interface as every other ride. The car passes his street. Faísca is waiting at the other end. | LESSA: “My place was that turn.” Léo keeps driving. |
| 3.07 A Ride Too | STORY | Rua Santo Amaro, Rafa’s gate | Léo, Rafa, Joana | Léo offers Rafa the next pickup. Rafa keeps his helmet on and does not open the gate. | RAFA: “You said the last one was a ride, too.” |
| 3.08 The Tape | STORY | Bia’s balcony, Rua Duvivier | Léo, Bia, Dani, Serginho (tape) | Dani has found a deck that works. Serginho takes requests, mangles a dedication and laughs. Nothing on it is a clue. | SERGINHO (TAPE): “This one’s for… I can’t read this. For somebody’s aunt.” |
| 3.09 Serginho’s Boy | STORY | The hillside estate | Everyone | Léo dresses for the night Davi names a partner. Lia arrives in the green car, dressed for it too. Davi thanks Léo from the stage, calls him Serginho’s boy and offers the partnership to Lia. She takes the microphone. The player can walk Léo round the room and cannot leave it. | DAVI: “She did the work. Leozinho knows that better than anybody.” |
| 3.10 Half the Crew | RIDE | Estate to Santa Marta | Léo, Faísca | Léo drives home with the one person who came with him. Marlene’s phone has been ringing all evening with neighbors who will not say it to her son. | FAÍSCA: “I didn’t like the food anyway.” |

## ACT IV · EVERYBODY OWES LÉO

Léo takes what he was not given. Lia is on the other side and still playable.

| Scene | Mode | Where | Who | What happens | The line to hit |
| --- | --- | --- | --- | --- | --- |
| 4.01 The Owner | MISSION | Lapa and Copacabana | Léo, Faísca (playable) | Three takings in one night: Davi’s door money, his cars and his drivers. | NANDO, on the phone: “Tell me who I’m paying on Friday.” |
| 4.02 On Air | STORY | Rádio Horizonte | Léo, Bia | Léo buys the station and asks Bia to give his version of what is coming. | BIA: “Are you calling because I’m your friend, or because you own the station now?” |
| 4.03 Tio | RIDE | Glória | Rafa, Joana, Léo | Rafa has to choose between Léo and Joana. He chooses in the car, with her in it. | RAFA: “Stop here. We’ll walk.” |
| 4.04 The Marina | MISSION | Marina da Glória, the dock and the yacht | Léo, Lia, Faísca (all playable), Davi, Ferraz, Night Detail, both crews, party guests | The gang war reaches Davi’s party on the yacht. The player fights it from three sides: Léo coming for Davi, Lia getting guests off the dock, Faísca in the car park among cars from the first race. Ferraz arrives in uniform. | LIA, across the dock: “Look at who’s still here, Léo.” |
| 4.05 Accounts | STORY | Rádio Horizonte | Bia, callers | Bia goes on air with people who were there. Léo listens in the car. She does not read his version. | BIA: “Next caller. Say what you saw.” |
| 4.06 Friday | STORY | Rua do Lavradio | Léo, Nando | Nando decides who still gets paid. Léo is on the list. It is not at the top. | NANDO: “You’re on it. Read down.” |
| 4.07 The Vote | STORY | Residents’ association hall, Santa Marta | Léo, Marlene, neighbors | He comes home the richest man on the block and expects her to deliver the vote. Three shopkeepers have called to ask how he wants them to vote. She holds the meeting and he waits outside. | MARLENE: “Wait out here. We’ll tell you what we decide.” |
| 4.08 Só até o Leme | DRIVE | Santa Marta to Leme | Léo, and whoever gets in | The first route again in the same green car. He stops for each of them. The earlier choices decide who opens a door. Faísca is always already in the back seat, asleep. | LÉO: “Just to Leme.” |

Still open in Act IV: what Léo does about Gilvan. The drafts put him back in reach and stop there.

---

## ACT V · A ÚLTIMA MÚSICA

The gang lead (docs/GANG-ROUTE.md). These scenes play mid-campaign through the story bridge; 5.90 is never staged, its lines are said one at a time by the drive.

### 5.00 · A pista

**PLAY · EXT. FAROL DO LIDO · MORNING**

At breakfast Léo takes Neblina's lead. Nando says no.

- `5.00.01` LÉO: Give me the address for the Pluma.

### 5.01 · Pluma Dourada

**STORY · INT. PLUMA DOURADA, AV. ATLÂNTICA · MORNING**

Daylight follows Léo through the door while Bruna and the passistas sing the last samba.

- EVENT `song:pluma` · Start the last song.
- EVENT `walkin` · Follow Léo from the avenue to Neblina's booth.

### 5.02 · Senta

**STORY · INT. PLUMA DOURADA · MORNING**

- `5.02.01` NEBLINA (to the band, not looking up): Slower, Juca. She's not a horse.
- `5.02.02` BRUNA (on stage, not breaking step): If I was a horse, you'd have sold me already.
- `5.02.03` NEBLINA: Sit. Talk fast, I'm going to bed.
- `5.02.04` LÉO: Tomé took my woman. And my dog.
- `5.02.05` NEBLINA: Sorry about the dog.
- `5.02.06` THAÍS (counting, not looking up): That's Luana's guy. From Santa Marta.
- `5.02.07` NEBLINA: Ah. Everybody knows about Luana except you.
- `5.02.08` LÉO: He wants a hundred grand by ten tomorrow night. I'm going up there either way.
- `5.02.09` NEBLINA: Alone, you go up and come down in a bag.
- `5.02.10` NEBLINA: You drive?
- `5.02.11` LÉO: Bikes.
- `5.02.12` NEBLINA (slides keys across): Thaís and Bruna take the week's takings up the Tabajaras. Two Corujas on Djalma Ulrich are waiting for that car.
- `5.02.13` LÉO: And mine?
- `5.02.14` NEBLINA: Mine first.
- `5.02.15` BRUNA (off the stage, sweating, sizing Léo up): That's the driver? He looks like he stops on yellow.
- `5.02.16` NEBLINA (slides a pistol across, already standing): It's a loan.
- `5.02.17` LÉO: And you?
- `5.02.18` NEBLINA (walking into the back corridor): I'm already gone.
- `5.02.19` THAÍS (zipping the bag): Scratch the car, you pay. Scratch me, he kills you.
- EVENT `keys` · Hold on the car keys on the table, then hand over.

### 5.03 · Não correu

**STORY · EXT. CASA DO NEBLINA, POOL LAJE, TABAJARAS · MIDDAY**

The roof of Neblina's house above the Copacabana face. Four dancers rehearse tonight's routine barefoot to a phone on a speaker at the far end of the laje. The bag goes on the plastic table. Bruna's take depends on the drive: 5.03.05 if Léo knocked a Coruja off with the door, 5.03.06 if not, 5.03.07 if he stopped at a light with the Corujas behind.

- `5.03.01` NEBLINA (in a pool chair): You took your time.
- `5.03.02` BRUNA (stepping out of the rehearsal line): Took our time? We got shot at from Djalma Ulrich to the boca!
- `5.03.03` THAÍS (tips the bag out on the plastic table): It's all here. Minus two hundred. That's the back window.
- `5.03.04` NEBLINA: So? Did he run?
- `5.03.05` BRUNA (if Léo rammed a Coruja): Run? He knocked an owl off with the door.
- `5.03.06` BRUNA (if he did not): No. He held the wheel with rounds coming in.
- `5.03.07` BRUNA (if Léo stopped at a light): And he only stopped on yellow once.
- `5.03.08` THAÍS: He didn't run.
- `5.03.09` TIZIU (from the stairs): Lovely. Now explain how the Corujas knew which car.
- `5.03.10` SORRISO (coming up, all veneers): Who's the pretty boy?
- `5.03.11` THAÍS (not looking up): New teeth, Sorriso? Paid with what?
- `5.03.12` SORRISO: My own money, duh.
- `5.03.13` NEBLINA (to Léo): Stay close, Santa Marta.

### 5.04 · O balde

**STORY · EXT. CASA DO NEBLINA, POOL LAJE, TABAJARAS · AFTERNOON**

Three in the afternoon at the plastic table under the water tanks. Bruna runs the clippers over Neblina's bowed head. The first cabinets for tonight's paredão stand under a tarp by the stair. Fabinho, the boca's guard for six months, stands by the tanks. The tells come before the window and nobody remarks on them. The live window after this scene is campaign play (campaign/gang-bucket.ts).

- EVENT `clippers` · The table from the tanks: the clippers buzzing over Neblina's head, the crew round the table, Fabinho standing.
- `5.04.01` KAUÃ (RADIO): Neblina, papo reto: raid's booked. Tomorrow, ten at night. Here on the Tabajaras.
- `5.04.02` NEBLINA (head bowed for the clippers): Says who?
- `5.04.03` KAUÃ (RADIO): The cleaner at the station. Her nephew lives up here.
- `5.04.04` NEBLINA: Tomé pays. Ferraz comes up.
- `5.04.05` BRUNA (clippers): Hold still or it comes out crooked.
- `5.04.06` TIZIU: Where's Sorriso?
- `5.04.07` THAÍS: Went to get the car. Two hours ago.
- `5.04.08` TIZIU (pushes a can across): Have a drink, Fabinho.
- `5.04.09` FABINHO: I don't drink on duty.
- `5.04.10` TIZIU: Duty?
- `5.04.11` FABINHO: Figure of speech.
- EVENT `boots` · Under the table: polished black boots among everyone's slides. No line.
- `5.04.12` NEBLINA: Biel, pass the bucket. Everybody's phone.
- `5.04.13` BRUNA (drops hers in): Whoever reads my messages dies.
- `5.04.14` FABINHO (stands, phone still in his pocket): Going to the bathroom.

### 5.05 · Coturno

**STORY · EXT. CASA DO NEBLINA, POOL LAJE, TABAJARAS · AFTERNOON**

The table after the window. The rows play by how it went (campaign/gang-bucket.ts sets `gangOutcome`): an early shot plays 5.05.01–02 and then the kill-first rows 5.05.03–07; taking the bullet plays 5.05.08–12; doing nothing plays 5.05.13–15. A wrong man is a retry, with no scene.

- EVENT `aftermath` · Fabinho on the floor behind Neblina's chair. The table as the window left it.
- `5.05.01` THAÍS (early shot): You shot before you knew.
- `5.05.02` TIZIU (pulls the pistol from Fabinho's waistband): You were right, though.
- `5.05.03` TIZIU (turns the boot over with his toe): Police boots. Nobody looked at his feet.
- `5.05.04` NEBLINA (wiping his cheek): Six months. I went to his daughter's birthday.
- `5.05.05` NEBLINA (touches his half-cut hair): Finish it, Bruna.
- `5.05.06` TIZIU (hands Léo the pistol): Keep his. It's better than Neblina's.
- `5.05.07` NEBLINA: I heard that.
- `5.05.08` NEBLINA (pressing a bar towel on Léo's shoulder): Press.
- `5.05.09` TIZIU: Alive?
- `5.05.10` LÉO: Yeah.
- `5.05.11` NEBLINA (does not let go of the towel): Idiot.
- `5.05.12` TIZIU (drops Fabinho's pistol in Léo's lap): Next time, jump faster.
- `5.05.13` NEBLINA (clutching his arm): You were sitting right next to me.
- `5.05.14` THAÍS: He's new, Robson.
- `5.05.15` NEBLINA: New gets killed.

### 5.06 · F.

**STORY · EXT. CASA DO NEBLINA, POOL LAJE, TABAJARAS · AFTERNOON**

Every branch closes here. Then Neblina goes out the back way, down the beco.

- EVENT `phone` · Fabinho's phone buzzes on the floor. On the screen: F.
- `5.06.01` FERRAZ (PHONE): Fabinho? Is it done?
- EVENT `hangup` · Neblina picks it up and ends the call without a word.
- `5.06.02` TIZIU (scrolling the phone): Sorriso's the one who brought him in.
- `5.06.03` THAÍS: New teeth.
- `5.06.04` BRUNA (her phone, out of the bucket): Sorriso's asked me to the beach. Posto 5, with champagne.
- `5.06.05` NEBLINA: Tell him you're coming.
- `5.06.06` TIZIU: Two cops in a car on Atlântica. You can't get there by road.
- `5.06.07` NEBLINA: Then it's the boat.

### 5.07 · The boat

**PLAY · EXT. POSTO 6 FISHING COLONY AND COPACABANA BAY · AFTERNOON**

Peixe takes Léo and Neblina to Posto 5 in his blue fishing boat. Léo goes over the side while Peixe holds offshore.

- `5.07.01` NEBLINA: Keep it in the bag till it's time.
- `5.07.02` NEBLINA: This is it. Over the side.
- `5.07.03` NEBLINA: Stay past the breakers. Wait for Bruna.
- `5.07.04` PEIXE: Fifty for the afternoon. Petrol's extra.

### 5.08 · Eu boio

**PLAY · EXT. POSTO 5 · AFTERNOON**

Sorriso stays on his towel while Bruna watches the boat. Her wave gives Léo the signal. If he gives himself away, Sorriso runs for Atlântica.

- `5.08.01` SORRISO: I don't swim, gorgeous. I float.
- `5.08.02` BRUNA: Look at that speedboat, Sorriso!
- `5.08.03` SORRISO: Who's that in the water?
- `5.08.04` SORRISO: Neblina?
- `5.08.05` BEACH GIRL: He told me he was a lawyer!
- `5.08.06` BRUNA: Come in the water, Sorriso! It’s lovely!

### 5.09 · Around the Forte

**PLAY · EXT. COPACABANA BAY AND MARINA DA GLÓRIA · AFTERNOON**

Peixe goes overboard when the police helicopter arrives. Léo takes his speedboat around the Forte. After the launches lose him, he ties up at Glória, takes Peixe's motorcycle and rides into the service garage.

- `5.09.01` NEBLINA: You ride a bike. Pretend it's a bike.
- `5.09.02` NEBLINA: Launch on the right!
- `5.09.03` NEBLINA: Glória. Take the berth by the ramp.
- `5.09.04` PEIXE: I'm sixty-one, Neblina! Your rat's not worth one of my teeth!
- `5.09.05` NEBLINA: There. He lost us in the smoke.
- `5.09.06` NEBLINA: Ever driven one of these?
- `5.09.07` LÉO: Bikes.
- `5.09.08` NEBLINA: Chopper. Don’t go straight!
- `5.09.09` PEIXE (RADIO): Keys are in the bike. Garage past the access road.

### 5.10 · A oficina

**STORY · INT. MARINA DA GLÓRIA SERVICE GARAGE · AFTERNOON**

The steel shutter drops behind the bike. Neblina looks at Léo, then at the door. Tiziu listens for the sirens.

- `5.10.01` NEBLINA: I thought you'd put it on the rocks. You know how to drive.
- `5.10.02` TIZIU: Even parked the bike straight. Look at him.
- `5.10.03` NEBLINA: Leave the key. Come up to the baile.

### 5.20 · O paredão

**STORY · EXT. THE PARTY LAJE, TABAJARAS · GOLDEN HOUR**

The highest roof on the Copacabana face. The crew stacks the paredão on the east edge in the last light: black cabinets, horn tweeters, the moving heads on the truss and the painted wasp across it. Copacabana's rooftops and the sea fall away to the south. Léo comes up the beco onto the roof.

- EVENT `paredao` · The last cabinet goes up on the stack; Biel takes the mixer.
- `5.20.01` BIEL (fader up, grinning at Léo): Bass check. Hold on to something.
- EVENT `bass` · The paredão hits once. Up the hill, the water in Neblina's pool shivers.
- `5.20.02` KAUÃ (RADIO): Lurdinha's freezer just walked a metre. Perfeito.
- `5.20.03` BIEL: That's the warm-up. Tonight the windows go.

### 5.21 · O MC

**STORY · EXT. THE BOCA, LADEIRA DOS TABAJARAS · NIGHT**

The boca after dark. A moto-taxi brings the MC up from Siqueira Campos and the lookouts wave the line of baile-goers past the speed bump and up the Ladeira.

- EVENT `mc` · The moto-taxi pulls up at the speed bump; the line starts up the hill.
- `5.21.01` KAUÃ (RADIO): MC's here. Open it up, let them climb.

### 5.22 · Batismo

**PLAY · EXT. THE QUADRA, TABAJARAS · DAWN**

The same court at dawn on Day 2. The paredão has stopped, the floodlights go off one by one, the floor is cans, cups and bunting. The end of the night stays on the walls with phones out. Twenty seconds of fists: Biel and two soldiers, then Tiziu. Said one at a time by the campaign (campaign/gang-baile.ts). 5.22.05 plays only if Léo took the bullet in G4; 5.22.06 only if he draws a gun.

- `5.22.01` BIEL (cracking his knuckles): Initiation, Santa Marta. Twenty seconds. You can hit back.
- `5.22.02` BIEL: Cover your front teeth, they're the expensive ones.
- `5.22.03` NEBLINA (thumb on his watch): Go.
- `5.22.04` BRUNA (on the wall): Not the face, he's cute!
- `5.22.05` TIZIU (low, if Léo took the bullet): Not the shoulder.
- `5.22.06` BIEL (if Léo draws): No guns. From zero.
- `5.22.07` THAÍS: That's twenty, Robson.
- `5.22.08` NEBLINA (looking at his watch): No it isn't.
- `5.22.09` BIEL (over black): He's not waking up, Robson.
- `5.22.10` NEBLINA (over black): Take him to Leme. Leave him at the door.

### 5.30 · Alta

**STORY · EXT. HOSPITAL DO LEME · AFTERNOON**

 Léo walks out in his bandages. Neblina's crew waits at the curb in vests. Biel's gun, the Patroa, is already on its mount. Thaís has left Léo a vest across the tailgate. Her phone shows the bait she sent Ferraz.

- `5.30.01` JOANA (O.S.): Mr. Léo! You haven't been discharged!
- `5.30.02` BIEL: Morning, cria.
- `5.30.05` BIEL: Sorry about the gun butt. His watch was fast.
- `5.30.06` NEBLINA: My watch is right. You're in the back.
- `5.30.08` TIZIU: Was Fabinho's.
- `5.30.09` THAÍS: Put it on.

### 5.31 · Bonde

**PLAY · EXT. LEME TO ALTO DA CORUJA · AFTERNOON**

 The crew's radio, over the convoy.

- `5.31.01` KAUÃ (PHONE): Coé, bonde. I'm on the radio till the battery dies.
- `5.31.02` KAUÃ (PHONE): Babilônia rooftops are lit. Guys with tubes on their shoulders.
- `5.31.03` BIEL (PHONE): Rocket! Right-hand roof!
- `5.31.04` NEBLINA (PHONE): Took one. Still rolling.
- `5.31.05` NEBLINA (PHONE): The front takes two more.
- `5.31.06` KAUÃ (PHONE): Fireworks on the Tabajaras! The cops are coming up the Ladeira!
- `5.31.07` KAUÃ (PHONE): They found the house empty. They're opening Neblina's fridge.
- `5.31.08` NEBLINA (PHONE): Let them. It's only beer.
- `5.31.09` KAUÃ (PHONE): Uh-oh. They've seen me. They're coming up to—
- `5.31.10` THAÍS (PHONE): Kauã? Kauã.
- `5.31.11` NEBLINA (PHONE): Later.
- `5.31.12` THAÍS (PHONE): Again.
- `5.31.13` NEBLINA (PHONE): Biel, don't brake.

### 5.91 · Baile

**PLAY · EXT. THE QUADRA, TABAJARAS · NIGHT**

The baile's barks, said one at a time by where Léo goes (campaign/gang-baile.ts).

- `5.91.01` BIEL (at the court gate, a hand out): Gun stays with me tonight. You get it back at the end.
- `5.91.02` BRUNA (dancing, as Léo comes close): Look who came down! Dance, Santa Marta, nobody's filming.
- `5.91.03` TIZIU (on the crew step, not getting up): Don't get comfortable.
- `5.91.04` BIEL (if Léo draws on the court): Put it away. Nobody shoots at the baile.

### 5.92 · O balde, a janela

**PLAY · EXT. CASA DO NEBLINA, POOL LAJE, TABAJARAS · AFTERNOON**

The live window's one bark, said by the campaign (campaign/gang-bucket.ts) when Léo stands before Fabinho draws.

- `5.92.01` NEBLINA (not looking up, the clippers going): Sit.

### 5.32 · Café com Nando

**PLAY · EXT. FAROL DO LIDO · MORNING**

- `5.32.01` NANDO: Eat something, irmão. You won't find a hundred grand on an empty stomach.
- `5.32.02` NANDO: Leave Neblina alone. His boys killed Juninho from the car wash over a phone.
- `5.32.03` LÉO: Tomé kills people too.
- `5.32.04` NANDO: And you cried three days over that dog. You've got a good heart, Léo.
- `5.32.05` NANDO: Seu Aurélio's a good man. He's got work and he pays cash. Talk to him. Have faith, irmão.
- `5.32.06` NANDO: Here, Léo. I put all three leads in Maps on your phone. The police, paid work, and Neblina.
- `5.32.07` NANDO: Tap a lead. See that gold line? Follow it on the little map in the corner.
- `5.32.08` NANDO: Change your mind? Open Maps and tap another lead. I saved all three for you, irmão.

### 5.33 · Dia cinco

**PLAY · EXT. ALTO DA CORUJA / INT. DOPA · POSTO 6**

- `5.33.01` NEBLINA: On the fifth you pay Ferraz. Same as always. Bring the rest up here.
- `5.33.02` TOMÉ: To you?
- `5.33.03` NEBLINA: To him.
- `5.33.04` FERRAZ: It's all here.
- `5.33.05` NANDO: Six months, Léo. Now you remember my number?

### 5.34 · A cadeira

**PLAY · EXT. ALTO DA CORUJA / MARINA DA GLÓRIA**

- `5.34.01` NEBLINA: Done.
- `5.34.02` LUANA: Why does he get half?
- `5.34.03` NANDO: They're saying Neblina's dead. Tell me it wasn't you.

### 5.35 · The bedroom

**PLAY · INT. ALTO DA CORUJA · UPPER BEDROOM**

- `5.35.01` TOMÉ (seeing the vest): Santa Marta in a vest. Luana's going to love this.
- `5.35.02` LUANA (touching the chain): He paid for the roof, Léo.

### 5.90 · Carro errado

**PLAY · EXT. COPACABANA, THE CREW'S OLD SEDAN · MORNING**

The drive's barks, said one at a time by what happens (campaign/gang-drive.ts). Thaís sits behind the driver, Bruna behind the passenger.

- `5.90.01` THAÍS (as they pull off): Down the Atlântica, then up Figueiredo. Don't stop at lights.
- `5.90.02` THAÍS (a bike on the left): Bike on my side. Get me close.
- `5.90.03` BRUNA (a bike on the right): Bike on us! Right side, give him to me!
- `5.90.04` THAÍS (rounds coming in): Head down, Santa Marta.
- `5.90.05` BRUNA (a miss): Missed! Porra, missed! He's laughing at me!
- `5.90.06` THAÍS (after Bruna misses): Count your rounds, Bruna.
- `5.90.07` BRUNA (a hit): Got him! Bye-bye, owl!
- `5.90.08` THAÍS (counting it like cash): One.
- `5.90.09` THAÍS: Two.
- `5.90.10` THAÍS: Three.
- `5.90.11` THAÍS (the hatchback behind): Silver car behind. The tyre, not the glass.
- `5.90.12` BRUNA (a bike alongside): Hit him with the door! The door!
- `5.90.13` THAÍS (reloading): Reloading. Don't brake.
- `5.90.14` THAÍS (rounds in the boot): They're hitting the boot. The money's in the boot.
- `5.90.15` BRUNA (a hard swerve): Learn to drive! My feathers are on your seat!
- `5.90.16` THAÍS (after a crash): You ride bikes, right? It shows.
- `5.90.17` BRUNA (the speed bump): Speed bump! Speed bump!
- `5.90.18` BRUNA (stopped with the Corujas behind): You're stopping on yellow?!
- `5.90.19` BRUNA (the car badly hit): Ow, porra, it got my arm. I'm fine, I'm fine, drive!
- `5.90.20` BRUNA (sirens): Sirens. Great, now the cops.
- `5.90.21` THAÍS (sirens): Get on Siqueira, straight up the Ladeira. They don't come up there.
- `5.90.22` BRUNA (out of the window, the viatura stopped at the speed bump): Bye, officer! Kiss your mum for me!
- `5.90.23` THAÍS (a wrong turn): Wrong way. Turn around.
- `5.90.24` THAÍS (Léo out of the car): Back in the car, Santa Marta.
- `5.90.25` BRUNA (onto the Atlântica, the beach side): Look at the beach, Santa Marta! No, don't look! Drive!
- `5.90.26` BRUNA (the first shot, near a kiosk): Sorry, coconut man!
- `5.90.27` THAÍS (turning inland): Figueiredo. Right on Joseph Bloch, then down Siqueira.
- `5.90.28` THAÍS (taps the horn twice at the boca): Two on the horn. It's us.

## What Act I needs built

| Kind | Item | State |
| --- | --- | --- |
| Location | Rua Joaquim Silva, Lapa: hall frontage in 1997 dress and as Maré Alta in 2026, plus one interior room | Street exists. Frontage and room are new. |
| Location | Santa Marta steps and one lit doorway | Lanes exist. Door is new. |
| Location | Foot of Santa Marta with Oficina Sol bay | Street exists. Bay is new. |
| Location | Rua Duvivier, 64 frontage | Street exists. Dress one door. |
| Location | Posto Onda forecourt and start gantry at the fort | Exists. |
| Location | Atlântica sprint, fort to Leme | Exists. |
| Location | Leme finish with a kiosk | Avenue exists. Dress the finish. |
| Location | Rua do Lavradio, 184 door | Dress one door. |
| Character | Léo, Nando, Bia, Dani, Rafa, Lia | Sheets exist. Need T-pose, mesh, rig, face, voice. Rafa needs no face. |
| Character | Faísca | Needs a sheet first. |
| Character | Serginho, Léo aged 8, Gilvan aged 30, Davi aged 19 | Need sheets. Prologue only. Gilvan and Davi need one mouth shape each. |
| Voice only | Marlene, Bia on the radio, two spectators | No model in Act I. |
| Vehicle | The green car, with a fuel light and a working passenger seat belt | New hero car with an interior for C1–C5. |
| Vehicle | Serginho’s cream saloon, Faísca’s car, Rafa’s motorcycle, three grid cars | Grid cars come from the driving gym. |
| Prop | Orange speaker cable, speaker stacks, phone, banknotes, till envelope, pastel, key ring | New. |
| System | Scene player: route autopilot, camera cuts by line, event triggers, win and lose branches | New. |
| System | Passenger seats, door enter and exit, seated idle and talking poses | New. |

## Act I lines to record

| Speaker | Lines | Speaker | Lines |
| --- | --- | --- | --- |
| Léo | 45 | Léo aged 8 | 10 |
| Nando | 36 | Lia | 8 |
| Dani | 14 | Marlene | 4 |
| Serginho | 13 | Rafa | 4 |
| Bia | 11 | Gilvan | 2 |
| Faísca | 11 | Davi aged 19, two spectators | 1 each |

161 takes and about 1,050 words, counting both race outcomes.
