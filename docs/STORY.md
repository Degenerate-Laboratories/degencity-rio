# Story system

The apartment close-ups show Luana’s open bag and pendant on the kitchen table. Keep the watch and empty case above the subtitle area. At the balcony Léo kneels to meet Farofa’s paw. The apartment cleanup saves after each of the six items.

The screenplay is the program. `make story` compiles [the screenplay](../game-content/story/screenplay.md) into `src/story/acts/`, and the director plays each scene's rows in order in the city. A scene that has only been written already plays, as captions over the real streets. Staging, the race, the cast models and recorded lines are added scene by scene on top. [Contract](../src/story/types.ts) · [Act I staging](../src/story/stage/act-1.ts)

The prologue plays in the house the [Santa Marta home brief](CAMPAIGN-HOME-HANDOFF.md) asked for: an opening shot over the favela, a first-person phone call, optional tidying, the dog Farofa. Os Corujas take Luana and the dog (owner's decision, 2026-12-01).

**Voices.** Recorded prologue lines are keyed by line id (`public/sound/story/`, `make story-voices`); the director holds each line for its recording. The owner picks every voice by ear from an options page (`tools/voice/story_audition.py`). Lines are English with a Rio accent and some Portuguese words.

**Films.** `EVENT film:<id>` plays `public/film/cutscenes/<id>.mp4` and, when the clip ends, hands back to the live scene. Films are for action only: p02 (the door kicked in) and p04 (the drag-off). The prologue plays these inserts in the story player. At Posto 6 the campaign uses `ctx.clip` (`src/campaign/clip.ts`) between the `room-search` and `room-caught` cameras for Pinho’s search and the reveal of the taped packet. A clip starts from a frame rendered in the game with the real room and cast models and is animated with the video model, so it must match the live scene on both sides of it: costume, who stands where, the camera. Each film holds its row through the last frame. Space skips it. A missing or stalled movie gives the still or written action four seconds. The drag-off retains its original soundtrack. Tomé’s off-screen deadline starts after the struggle.

**The two showers.** Before Luana arrives, Léo can take a short first-person shower from the action wheel or by pressing F at the bathroom door. In 0.03 Luana runs the Mixamo brow-wipe motion under the spray while Léo can walk to the bag. The bathroom door is open and the curtain is drawn back. Léo can see Luana from the kitchen before opening the bag. Opening it cuts to her rinse and back to the bag. In 0.04 she wears the same ivory wrap and square gold pendant throughout the conversation. The camera holds on Luana and the chain when Léo mentions his salary. Her everyday outfit returns after the overnight time cut. Both shower inserts use the live house, actors and lighting.

**Talking heads.** A story actor can have a separate wardrobe mesh while retaining their speaker ID. Luana’s towel and pendant use the full facial rig throughout her bathroom scenes. Dialogue scenes play in the engine (owner's decision, 2026-12-02; it replaces the video close-ups). A story person who speaks on screen is put on stage with `face` and loads `<id>.face.rioped`, the same body with mouth, blink and emotion shapes (`make stage-faces`). Each line's recording is solved once to mouth curves (`tools/voice/faces.py`, Audio2Face-3D Claire) and packed into `public/sound/story/faces.u8` and `faces.json` (`make story-faces`); the speaker's mouth follows the recording's own clock. Everyone with a face blinks and turns head and eyes to the speaker (`src/story/performance.ts`). A scene's `lines` table in its stage file gives a line its camera (fixed, or gliding from one framing to another while the line is held), the speaker's gesture and mood, who they look at, and a beat that moves people (`walk` in `src/story/stage/prologue.ts`). A line with no entry plays on the shot the scene is already on. Scenes 0.02, 0.04 and 0.07 are staged this way; the director waits for every staged character, including Tomé’s four silent crew, before revealing the shot or starting its dialogue.

**In the bedroom.** The police and rival standoffs take place in Tomé and Luana’s upper bedroom at Alto da Coruja. On the police route, the radio call on the pad sends Léo with Pinho’s squad to the exterior stair. Léo climbs to the room and reads the August photo on the wall. Léo, Tomé and Luana have their own camera moves and their face rigs follow the bundled voices. Luana stepping free, Pinho cuffing Tomé and both rival outcomes play in the room. The police exit leads to the helipad ending. On the rival route, **Let Tomé live** leads straight to Léo’s order that Tomé collect for him. **Raise the gun** brings Luana between them and a second choice between **Let Tomé live** and **Shove Luana and fire**. If Léo spares Tomé, he shouts at Luana to get off his hill. She leaves past Valmir with the chain while Farofa stays at Léo’s leg. On the money route Léo visits the bedroom for the photo, then returns to the gate bell to pay.

**On the helipad.** Pinho cuffs Léo in front of Bastos. Tomé passes Ferraz a plain manila envelope marked “F. – dia 5”. Ferraz thumbs the banknotes at its mouth and pockets it. He tells Léo whose hill the column just cleared. Bastos leaves with Ícaro’s blue folder. Luana looks at the necklace Tomé gave her in August, admits she loves him and returns his kiss. Ferraz sends Léo and Farofa to the van. The holding cell and the couple dancing on the yacht close the route. The nine spoken beats use the cast recordings over live cameras. Five silent inserts carry the physical action. A live shot returns to Léo’s face with his hands behind his back, and Farofa walks on the lead to the van before the cut to the cell.

## The Courier

At 21:00 Nando calls Léo at Quiosque da Volta. At 22:00 Tomé and two Corujas walk up the promenade. Léo looks for Luana, then catches a light beneath his red bike. Three flashes of his life at home interrupt the exchange. Farofa reaches for his ball, Luana laughs on the balcony and Léo laughs back. The cut returns to the bike just before the explosion. Léo dies on the promenade.

Over black, George narrates what Nando did with Léo’s key. He returns after the kennel shot for the line about Luana. Farofa spends the night in the compound run. At the pool Luana still wears Tomé’s chain. When he calls to her she answers quietly, then watches the water. Nando’s call, the face-to-face exchange and the party dialogue use the original cast recordings. Mouth openings are sampled from those performances every 40 ms.

## Play it

After the call, **F** at the balcony waits for Luana. The player can also hold **Tab** and choose **Wait for Luana** immediately. **Tidy up** points to the nearest remaining item and **F** picks it up. **Pet Farofa** frames both of them at floor level. Léo looks down, scratches Farofa behind the ears and meets his raised paw. The dog follows the kneeling actor even when the player opens the wheel from across the apartment. Good Boy appears with their greeting.

Play opens the prologue for a new player. The opening film begins at the five-second mark. Luana’s call connects after one ring. Press F at the balcony to wait for her without opening the phone or the action wheel. Returning in the same browser resumes the phone call, the apartment objective or the current scene. Each item Léo picks up stays tidied. Press F at the TV or choose **Play video game** from Tab. Two short notes start Rio Turbo. A and D steer the yellow car. F puts the controller down and returns to cleanup. After 3.4 seconds the game cuts straight to Luana and the race freezes on the TV behind Léo. Both TV paths play the controller joke (0.02.14 and 0.02.15, recorded in English with English and Brazilian Portuguese captions). She also calls out any remaining mess. Waiting on the balcony bypasses the joke. The checkpoint remembers the choice and the clutter. Press F beside Farofa or choose **Pet Farofa** from Tab to earn **Good Boy**. Pressing F or using Tab during the petting shot cannot queue another visit. The achievement banner and map show its status. Players can also earn it by throwing his ball in the Fetch ending. OpenGame receives the unlock when its achievement service is available. At dawn the title fades to show Dani in the open doorway. The objective card holds for two seconds. The ride loads both characters during this conversation. After scene 0.08, Léo and Nando ride to breakfast. Space advances one line at a time. F or Enter follows the highlighted lead, initially Posto 6. A saved ride from earlier versions can still resume at the motorcycle. E mounts or dismounts, F inspects and talks, Tab opens the action wheel, P opens the phone and M opens the route map. Development links support `?freeroam` and `?story=<scene>`, including the retired Act I screenplay.

| Link | What it plays |
| --- | --- |
| `/` | The prologue on Play, the first time |
| `/?campaign=1` | The campaign from its saved checkpoint, or the prologue on a first visit |
| `/?story=0.04` | The prologue from the necklace scene |
| `/?story=1.01` | Act I from its opening, skipping the notice |
| `/?story=1.07` | From any scene |
| `/?story=1.11&outcome=lose` | The losing takes after the race |

Tomé stays in view for his last line after the drag-off. Leaving a scene stops its dialogue, including a recording still loading. The starter car stays hidden through the opening ride and breakfast. Nando takes his seat once the ride ends.

During campaign dialogue, F advances the current spoken line. A new interaction requires a fresh press. Space or Enter ends a line early in a watched scene. N skips to the next scene. For free roam on a development server, use `?freeroam`.

## Cast loading

The city draws simplified crowd models beyond 12 m. Within 12 m of the camera a person draws their rigged model, or stays hidden while it loads. Featured actors keep their rigs through reverse angles, including on Low. The director uses the existing fade for story waits. Campaign cameras hold the last complete frame for short waits and show a status after 650 ms. Story and film waits never fetch gallery art. The Marimbondos, police raid and Aurélio’s assault preload their packed models on entry and checkpoint load. A restart in the same tab reuses the packed models and waits for any new instances the camera needs.

A character download retries if it receives no bytes for 12 visible seconds. After three failed attempts the loading card offers **Retry**. `make check` exercises the actual distance batch at the 12 m boundary and times the G8 packed cast preload with a delayed response. `make check-cast-loading PORT=4547` exercises the vouch scene and raid checkpoint reveals against a dev server on that port. It prints the measured browser waits.

## Language and subtitles

Choose English or Português (Brasil) at the top of the public landing page or the game title screen. In play, the same setting is under **M → Game → Options**. The game uses the first supported browser language until the player makes a choice, then saves that choice in the browser. The language applies to loading and menus, the HUD and prompts, phone and mission text, radio and dialogue captions, ending cards, credits and results. Jobs and venue dialogue use their written English and Portuguese pairs.

Add Brazilian Portuguese copy to the catalogue when adding or changing an English cue or interface string. The key is the source text. Keep numbered placeholders such as `{0}` intact and pass values separately at the render boundary where possible. Saved mission state and typed player messages keep their original text. The story and campaign use the original cue for recording and mouth animation, and the ending uses the original timeline. [Interface catalogue](../src/content/interface-pt-BR.json) · [Subtitle catalogue](../src/content/subtitles-pt-BR.json)

## Add a scene

Use [cutscene direction](CUTSCENES.md#stage-the-beat-before-picking-the-shot) to block the scene, choose coverage and plan the handoff to play. The [shot notes and review](CUTSCENES.md#shot-notes-and-review) apply to live cameras and action inserts.

1. Write it in the screenplay in the existing format: a `### 1.15 · Title` heading, the bold mode and slug line, then line and `EVENT` rows. Run `make story`. It names the screenplay line of any row it cannot read.
2. Stage it in `src/story/stage/act-<n>.ts`: where it happens (`at`, `car`), the hour, the route for a ride or drive, the opening shot, who sits where, and the marks for its `marker` rows. Everything is optional; an unstaged scene still plays its lines where the last one ended.
3. Run `make check-story` with the game dev server up. It plays every scene, fails on any page error and checks that rides move.

An `EVENT` row does what its family does by default. A scene that needs something else gives a beat for it in `on`, keyed `family:arg` or `family`.

| Family | Default |
| --- | --- |
| `route:N%` | On a ride, a jump cut: the car skips ahead to N percent of its route if the lines got there first. `route:100%` lets it arrive. In a drive, waits until the player has come that far. |
| `marker:name` | Waits until the player reaches the mark. On a ride, the car arrives there. A note starting "STORY from here" turns a played scene into a watched one. |
| `objective` | Shows the bold phrase as the objective and waits for the stage's `objective` test, handing the player the controls if they were watching. "Mission title: X." shows a title. |
| `cut:black` | Fades out and shows the note's "Title:" and "Card:" pieces as a card. |
| `race:…` | A stand-in until the city race is wired in: each split takes six seconds and the result is `&outcome`. |
| anything else | A short beat. |

## Rides and real distances

The city is at real scale, so a ride is far longer than its conversation. The world stays as it is and the screenplay's `route:N%` rows are the edit points: when the lines reach one, the car cuts ahead to that point. Put a `route:N%` row wherever a conversation would otherwise run out of road.

## Polish the world along the story's path

The staging check in `scripts/check-story-places.mjs` builds every route, measures every step of road height along it and checks every place a person or car stands. When it reports a bad stretch, fix the cause in the world rather than routing round it, as was done for Avenida Augusto Severo, and rerun the story check. Record each fix in the devlog.

## What is a stand-in

- The cabin is empty and unlit, so a speaker's seat cuts to an outside camera. `CABIN` in `src/story/director.ts` switches to the inside mounts once the cast is seated.
- Outside the prologue, lines are timed captions. The prologue is voiced. Its on-screen speakers use facial animation curves where available. For the two TV lines the jaw follows a 40 ms window of the decoded speech, resetting at the end of the line or on skip.
- The player's car is the physics race car, not the green hatchback, and rides use a separate hatchback.
- The race is timed, not run.


## Fetch

Léo works for the full R$100,000. At the Farol do Lido kerb, he checks ten banded packets on his motorcycle before he takes the bag to Alto da Coruja. Tomé accepts it at the gate and releases Farofa. The dog runs to Léo.

The exchange at the gate

- Léo — “Come on, Lu. I parked down the hill.”
- Luana — “I'm not coming, Léo.”
- Léo — “He took you.”
- Luana — “He didn't take me. I opened the door.”
- Luana — “He makes me laugh, Léo. And nobody here is afraid.”
- Luana — “Take Farofa home.”

Luana glances at Tomé when she says he makes her laugh. The sound of the baile starts under the first black. Later that night she answers Tomé across his pool. Across town, the kitchen light spills onto the Santa Marta balcony. Hold on Léo and Farofa together.

The first black holds “Later that night…”. After the pool comes “Santa Marta · that night”. The Narrator closes over Léo and Farofa on the balcony. “He paid a hundred thousand for a dog. He'd have paid it twice. Luana never came back down the hill.” Space advances one line or silent shot. The results screen offers a replay and a fresh start at dawn.

## Luana and Tomé: what the player must see (owner note, 2026-12-04)

The owner played to the pool and could not tell why Luana goes to Tomé: "Look at me, I'm right here" was the only line.
Her turn must be planted on the main path and said plainly at the end, not left to optional clues.

**What happened.** Three months ago, while Léo worked nights, Luana met Tomé at a baile on Babilônia. He paid for the new
roof tiles and had the "L." necklace made at the jeweller (C3). She broke it off for Léo, then didn't. The night his crew
came she opened the door herself; Farofa was never part of her plan. She wants Alto da Coruja: a house that doesn't
leak, and not being afraid. She still cares for Léo, which is why she steps between them.

**Planted on the main path (every route):**
1. Prologue: the heavy gold chain in the bag. Léo: "Where's this from?" Luana: "A gift. Don't start."
2. Tomé's ransom call: Tomé says "Tell him, Lu." Luana, calm, not scared: "Just do what he says, Léo." After the call
   Léo says to Nando: "She called him by his name."
3. A message from Nando after the first lead is chosen: "People on the morro say Luana was at Tomé's baile in August.
   I'm sorry, irmão."
4. In Tomé and Luana’s bedroom on every route that reaches Alto da Coruja, a framed photo of the two of them (C11) hangs
   on the wall. Léo inspects the frame and says "August. That was before the package. What is going on here?"

**Said in the bedroom on the rival route:**
- Léo: "Lu. Come here. We're going home."
- Luana: "Home? A roof that leaks?"
- Léo: "He took you."
- Luana: "He didn't take me, Léo. I opened the door. The tiles, the chain: he paid for all of it."
- Léo: "And Farofa?"
- Luana: "Farofa was never part of it. Take him."
- Then, only if Léo raises the gun: "NO! Look at me. I'm right here."
On the ransom route she says she's staying ("He makes me laugh, Léo. And nobody here is afraid."); on the police route
the helipad has the same exchange before the kiss.

## The rival films

Both cuts return to the long table on Alto da Coruja’s pool terrace. Its head chair and the wide camera stay in the same place as the years pass.

**The long table.** Tomé tells the Corujas to lower their guns and Aurélio welcomes Léo to the table. Farofa jumps up on Léo’s right. Six months later Tomé walks up to the pool party and hands over the collections, and Léo gives Aurélio’s crew half. The following summer Nando arrives to find a chair waiting. Years later Aurélio and Léo toast a full table and Farofa sleeps with his head on Léo’s knee. Luana left that first night with the chain.

**The chair.** Aurélio pledges both crews to Léo at the table. Luana puts her hand on his shoulder. Six months later she wants Aurélio’s share. The camera stays on Farofa when the shots ring out at supper. Léo calls Nando beside Aurélio and Valmir’s empty chairs and spilled glasses. The following summer Luana wants the boat and asks Léo to do up her clasp. Farofa whimpers and sits back down by the veranda opening when Léo calls him to the chair. The last shot holds on Léo alone.
