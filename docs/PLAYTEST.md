# Playtest and checklist

How the owner and Claude verify the campaign together, what the 3 December walk found, and the order of work that follows from it.

## Run a playtest

1. Press Play, then **/** and **X**, type `playtest`, Enter. The game starts again at dawn, in Léo’s house, in this tab's test save: the prologue is tested and accepted, so playtests start after it (`intro1` to `intro8` still open its scenes). The regular save is untouched (`back0` returns to it).
2. **Space** is "next", and nothing spoken or staged has to be sat through. In the prologue it stops a film, cuts the line being said, or ends whatever the scene is waiting on (the fly-in, the ringing phone, a walk, a press). In the campaign it answers a ringing phone, cuts to the next line, travels to the marked step, then does the step; in a fight it puts the gunmen down. In a campaign cutscene (Tomé's warning, a look at the upper house) it cuts the line and runs the rest at ten times speed. In an ending it jumps to the next line or scene. It also cuts a street encounter's line. Menus with a choice wait for a click. `scripts/skip-check.mjs` checks the balcony call, Tomé's warning and the police ending.
3. **V** marks the step being played as working. **Z** marks it broken and opens its note on the checklist.
4. **M → Quest progression** is the checklist: every prologue scene, mission, clue and ending with ✓, ✗ and a note. Marks are kept in this browser (`rio-checklist`) across reloads, new games and test sessions. Any row can be replayed from there.
5. **Copy report** puts the list on the clipboard as Markdown. Paste it to Claude.
6. Inside a test session a code applies at once, without a page load: campaign jumps (`cop1`, `hill1`, `end1`…), modes, cash, the clock and weapons. Entering or leaving the test session and prologue scenes still load the page. `godmode` makes Léo take no damage, gives every weapon and keeps the rounds topped up. `scripts/code-check.mjs` checks both.
7. **Map → Load game** lists the player's own saves and, in a test session, **Test starts**: saves made in advance at every mission of the three leads, Alto da Coruja and the deadline. **Save game** keeps a copy of the running game (twelve at most, in this browser). Loading inside the campaign is instant; from the prologue it loads the page. `scripts/save-check.mjs` checks a start, a save, a load and that a reload restores the place.
8. For the police raid, `cop5` starts at the helicopter door and `cop6` starts on the approach to the gate. `?review=police:morro` starts the door gun at the foot of the morro. The gun is live for the whole drive: shoot the red-marked crews, the launcher men first (their red marker pulses before they fire), and leave green-marked officers and unmarked residents alone. Losing the tank or hitting six residents shows a card and restarts the run from the last of the muster, the foot of the morro or the halfway bend. `make check-raid-run PORT=4510 ARGS="test-results/raid-run/run --from 830 --human --stills"` flies it with a slow mouse; `--passive` never fires and records tank armour at the gate or checks the recovery if the tank burns. In playtest, Space skips the current transmission or accelerates the drive. During the orbit it puts down the current defenders after the van-hit exchange. The pilot finishes the yard-clear call before descending. Pinho meets Léo on the pad. Follow the squad to the foot of the exterior stair, climb to the bedroom and inspect the August photo on the wall. Space skips one line or action beat during the bedroom confrontation. The rival choice requires a click. To test the door gun itself, hold the primary mouse button and aim at the marked defenders. `make check-raid PORT=4510` drives the real mouse through the fight. `make check-finale PORT=4510 OUT=test-results/finale` checks the sequence, checkpoint reloads, a knockdown and both bedroom outcomes. Use `?review=police:suite` for the bedroom entry and photo, or `?review=police:boss` for the confrontation. With the dev server running, `make check-compound-paths PORT=4531` samples the dismount and escort legs against compound collision, walks the bedroom stair and saves the officer and police confrontation stills in `test-results/bedroom`.
9. Claude answers in `src/campaign/verify-notes.json`. An answer newer than a mark shows on that row as "Play it again" and turns the row amber.

**Review links (dev server):** `http://127.0.0.1:4410/?review=<start id>` opens any test start (the ids in `qaCheckpoint`, e.g. `police:deal`, `rival:suv`, `money:last-run`) in a fresh playtest session. `scripts/review-link-check.mjs` checks four of them.

For the complete police route, use `/?review=police` on the dev server and walk through the Posto 6 entrance to Ferraz’s counter. The [police editorial review](CUTSCENES.md#police-route-editorial-review) lists the beats to watch through the yacht ending.

`node scripts/playtest-walk.mjs <url> <police|rival-kill|rival-spare|money|deadline> <out dir>` plays a route the same way and saves a still per step. Add `--watch` to let cutscene lines run at their own length.

For the rival bedroom, choose **Let Tomé live** or **Raise the gun**. After Luana steps between Léo and Tomé, choose **Let Tomé live** or **Shove Luana and fire**. Space advances one line or beat and the menus wait for a click. The spare branch plays seven lines and holds for Luana to walk past Valmir before **The long table** begins.

Run `make check-rival-stage ARGS=--brief` for a Node check against the owner’s scene list, or `make check-rival-stage` against the bundled timeline. In Chrome, `make check-rival-endings` saves the shared table, party handoff, Farofa’s retreat and final holds. Add `ARGS="spare late-spare"` to spare Tomé after raising the gun, `ARGS="offline resume"` on the installed static build to reload after choosing, or `ARGS="kill offline fallback"` to exercise the unavailable bedroom clip on replay.

`make check-geography PORT=4503` checks the street names, ransom call, convoy route and Bondinho on the running dev server. It saves stills in `artifacts/geography-check`.

## G5 speedboat and marina

The Neblina Test starts include the Posto 5 ride, the speedboat chase, the marina approach, the waiting motorcycle and the garage scene. The regular route starts at Casa do Neblina’s back gate after the bucket. Run `make check-boat` for the boat, terrain, shutter and campaign recovery checks. With the dev server running, `make check-campaign-gang ARGS=--g5` drives the escape and tests reloads at sea, at the quay and in the garage. Use `ARGS="--g5 --gl"` to force WebGL 2. Serve the production build for `ARGS=--g5-offline`, which loads the garage through Test starts, disconnects, reloads and checks the local voice clips and G6 handoff.

## What the walk found, 3 December

All five endings were reached from the balcony with Space, with no page errors. What is on screen along the way:

| Part | State |
| --- | --- |
| Prologue 0.01 to 0.08 | The finished part of the game: voiced, faces move, cameras cut, in the real house. It is the bar for the rest. |
| Dawn, visor, leads | Works. Mission lines share one queue with phone calls, so a ringing phone holds every line behind it. |
| Duda, the money | Four identical parcel runs originally made the R$ 100,000. The revised jobs are detailed below. Tomé’s call directs Léo to the front gate on Rua Mário de Carvalho. |
| Ferraz, the police | The DOPA station holds up. The march is a crowd to walk through with three "press F" stops. The column forms on Rua Gustavo Sampaio in Leme, 1.26 km by road from the compound. |
| Aurélio, the rival crew | Walk in from Rua Jupira to meet Aurélio, deliver the match radio at the Farol do Lido kerb and return to the accounts room after rescuing him in Túnel Velho. |
| Alto da Coruja | Moved to Morro da Babilônia in Leme on 3 December. The front gate is on Rua Mário de Carvalho. The updated captions need new voice takes. Gate and stair lamps light both approaches. The east arrival and C9 share the mapped lane at the wicket stair. The table arrival stands clear of the chair. |
| Combat | Every gunman is a fixed post that fires on a timer with a dice roll. Nobody moves, takes cover or flinches. Tomé is 600 health on a rail. Allies and police are not in the fight. |
| Endings | On 3 December all five were films in a second renderer on stand-in sets, started by a menu. They replay what the player just did, then cut to a results menu. The police ending has since moved into the world (below); the cable-car clip, the only Beast clip in the game, went with it. |
| Left in the code, unplugged | The earlier endings played in the world: the terrace betrayal, helicopter and yacht (`police-world.ts`), Fetch at home (`fetch.ts`), the courier ride (`courier.ts`). |
| Beast | 23 compound shots were queued on 3 December from frames of the stand-in sets. Six clips are back in `artifacts/private-authoring/ending-film/compound-batch/masters/`; none is in the game. |

## Aurélio follow-up, 3 December

The front door on Rua Jupira in Santa Marta now leads to a tiled bar and a separate office. Walk to the counter to meet Aurélio. After the rescue, walk past the stools to read the blue ledger at his desk. The replay point `rival:envelope` faces Farol do Lido. Walk to Luz at the kitchen pass, then cross Atlântica to the courier under the Quiosque da Volta canopy. At `rival:radio`, walk into Rádios Sabiá on Nossa Senhora and tune the set. At `rival:return`, mount the bike beside the Farol kerb before delivering it. At `rival:tickets`, enter the red Gráfica da Bete storefront on Aires Saldanha and check the ochre and blue proofs. Return after the ledger for `rival:vans` at the adjoining dispatch door. Press F to open Valmir’s menu, use the R$ 25,000 bar tab for weapons and ammunition, then choose to depart at 20:00. Léo’s cash covers any difference.

`rival:climb`, `rival:climb-half` and `rival:climb-top` start at the foot, halfway up the road and the road summit. `assault` starts at the east stair with a fresh ledger. Follow the pins on foot for normal play. Playtest Space clears nearby road crews and moves Léo to the next recovery point. Inside, use Space at the wicket and kennel to do each action, then at the yard to empty the living crew and reserve. The starts `rival:boss`, `rival:annex`, `rival:face`, `rival:decision` and `ending:chair` open with an empty ledger.

Check “Residents killed n / 5” on both sides of the wicket and “Corujas · N left” in the compound. Wounding a resident leaves the count alone. Killing the fifth resident anywhere draws the same call-off card and restores the foot with its initial weapons, rounds and cash. A knockdown restores the latest point and its saved state. The last two points are the kennel with the wicket open and Farofa free, and the place where half the compound ledger is down.

Run `make check-rival-climb PORT=4507` with the dev server running. System Chrome checks the van purchase, launcher fire, blast distances, car hits, the resident count across the wicket, climb rollback and the east-stair handoff. The on-foot run prints encounter density, the longest stretch without a gunman within 35 m, peak encounter cast and worst frame. `make check` runs the climb, recovery and crew navigation logic in Node.

The old SUV pin was outside Túnel Velho. Moving the encounter into the bore exposed a hillside building footprint blocking shots underground. The Chrome walk now checks that the two Coruja riders leave their posts, fire from the roadway and duck behind dividers. It shoots both through the city gun system, collects a dropped carbine and opens the driver’s door.

Run `make check-rival-scenes PORT=4507` against the running dev server for gang1 through gang4, including the desk reload and the missed rescue. Stills from the player and dialogue cameras go to `artifacts/rival-check/after`. Add `ARGS=--whole-route` to continue from the vans to the decision in the bedroom. Against an installed production build, use `ARGS=--offline-ledger` to disconnect Chrome, reload at the desk and verify the ledger read awards C8. Use `ARGS=--offline-errands` to load Bete’s shop through the map, disconnect, reload inside and stamp the proof. The revised errand dialogue is captioned and ready for recording.

## Order of work

1. **Done 3 December.** Playtest mode, checklist, scripted walk. The Bondinho remains available for development sightseeing on the Morro da Urca to Pão de Açúcar leg. Its first leg begins at Praia Vermelha.
2. **Endings in the world.** One ending first, shown and accepted before the others: the police route. **Built 3 December, awaiting the owner’s notes:** the playable confrontation ends in the upper bedroom, and the ending plays with the game’s camera at the compound helipad, in the real DOPA cell and on the yacht at Marina da Glória, on the existing voiced mix. No cable car. The film player takes a world stage per ending (`MissionRoute.film`), so the others move one at a time. Then ransom (ends at home with Farofa), the rival choice played as a scene in the bedroom with the montage after it, and the deadline.
3. **Combat.** The rival climb runs from the foot of Babilônia to the east stair, sharing raid prop and blast assets. Beyond the wicket, Corujas use the compound walk grid to pursue Léo and take firing angles while the roof lookouts stay on their perches. The director fields up to 18 of the 70 Corujas and lets three land hits at a time. Enemies drop carbines. Walk over a drop to take the weapon or two magazines for an owned carbine. The police orbit keeps its four posts and one relief wave.
4. **The middle.** The compound and raid names are aligned in captions, Notes, HUD and docs. Re-record the changed lines. The bar, the ambush and the parcel runs brought up to the station's level.
5. **Beast clips.** Action beats only, from frames of the real scenes once step 2 has them.


## Duda’s four dispatches

Start with `pay1` at the Farol. Beat the curtain on Bolívar, catch Beto for the missing rolls, lose the police before the Duvivier handoff, then bring home the ticket till. Tomé’s collectors can be fought or outrun. Each hand-in pays R$ 25,000. `pay2` starts the fourth job with R$ 75,040. `pay3` opens the ransom or vans choice with R$ 100,040.

With the dev server on 4508, run `make check-campaign-money PORT=4508`. Chrome plays the three codes at 1280 × 720 and writes player-camera stills to `artifacts/duda/after`. Use `OUT=artifacts/duda/webgl2 RENDERER=webgl2` for the fallback renderer. The check skips long road legs, expires one delivery clock, reloads the chase and the getaway, and checks the police search, offline hand-in, hunter injuries and gun drops, hospital recovery and ransom debit. The routed distances from dispatch through settlement are approximately 1.95, 2.28, 3.72 and 3.06 km. Return travel between jobs is additional.

A separate motorcycle timing on the 1.94 km turn-by-turn path took 119.5 seconds from mounting to hand-in with traffic bodies disabled. A centreline driver in live traffic stalled behind a vehicle. First-time player timings across all four jobs remain open. The installed production game also resumed an accepted parcel after an offline reload and paid R$ 25,000 at the handoff.

Run `make check-rival-scenes PORT=4507 ARGS=--site` for the rival checkpoint landings, motorcycle clearances, the map and Space arrivals and the night rooms. Add `--gl` to the arguments for the WebGL 2 fallback.

### Capture at Alto da Coruja

Start at the front approach with the hill checkpoint or ride to the gate from the map. Walk up on foot and wait facing the gate. Two Corujas approach from behind. Back down the approach to shake them, then walk back and let them catch Léo. Verify the drag, holding room and hospital wake-up. After the film, the same lead and kit should be available and Léo’s hand should be bandaged. The payment appointment remains safe to approach.

`node scripts/check-ridge-capture.mjs <preview-url>` checks the front approach, retreat, the payment appointment, the film, interrupted playback, the hospital checkpoint and skip.

With the dev server running, use `make check-rival-fight PORT=4507` for the six 40-second pursuit stands, the wicket-to-pool walk, time-to-down, cover, ammo pickups, the compound knockdown restore, the resident restart and Space completion. Add `ARGS=--fallback` for WebGL 2. Run `node scripts/check-crew-nav.mjs` for the grid and path checks without a browser.

### Fetch at the gate

On port 4517, press Play and enter `pay3` in the QA console. Choose **Pay Tomé the R$ 100,000**, ring the gate bell on foot, climb the exterior stair and inspect the photograph on the bedroom wall, and return to the bell to pay him. For a film-only preview, open `/?ending=ransom` and press Play. The preview starts with its own temporary campaign. Space advances through the lines and action shots. The results menu can replay the cut or restart at dawn.

With the game served on that port, `make check-ransom-ending` checks the debit, checks all three 10-second inserts through their final second, captures the shots, steps through the replay and restarts. Set `RENDERER=webgl2` to check the fallback renderer. `BLOCK_CLIPS=1` exercises a missing insert. With `make preview PORT=4517` serving the production build, `OFFLINE=1` waits for installation and disconnects before payment.

### Campaign score

Start the dev server with `make dev PORT=4518` and run `make check-music`. Chrome decodes all nine stereo masters and exercises all four loop boundaries. The campaign path checks boarding, relief waves, a mid-raid reload, descent, landing, radio ducking, Settings mute, the last hour, daytime playback after a failed request and a call to Dani.

For the offline check, serve the production build on the same port with `make preview PORT=4518` after stopping the dev server. Run `make check-music ARGS=--offline`. Chrome installs the game, disconnects, resumes in Copacabana on WebGL 2 and requests a cached byte range from every cue.
