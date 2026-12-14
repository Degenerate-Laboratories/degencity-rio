# Playtest and checklist

How the owner and Claude verify the campaign together, what the 3 December walk found, and the order of work that follows from it.

## Run a playtest

1. Press Play, then **/** and **X**, type `playtest`, Enter. The game starts again at dawn, in Léo’s house, in this tab's test save: the prologue is tested and accepted, so playtests start after it (`intro1` to `intro8` still open its scenes). The regular save is untouched (`back0` returns to it).
2. **Space** is "next", and nothing spoken or staged has to be sat through. In the prologue it stops a film, cuts the line being said, or ends whatever the scene is waiting on (the fly-in, the ringing phone, a walk, a press). In the campaign it answers a ringing phone, cuts to the next line, travels to the marked step, then does the step; in a fight it puts the gunmen down. In a campaign cutscene (Tomé's warning, a look at the upper house) it cuts the line and runs the rest at ten times speed. In an ending it jumps to the next line or scene. It also cuts a street encounter's line. Menus with a choice wait for a click. `scripts/skip-check.mjs` checks the balcony call, Tomé's warning and the police ending.
3. **V** marks the step being played as working. **Z** marks it broken and opens its note on the checklist.
4. **M → Quest progression** is the checklist: every prologue scene, mission, clue and ending with ✓, ✗ and a note. Marks are kept in this browser (`rio-checklist`) across reloads, new games and test sessions. Any row can be replayed from there.
5. **Copy report** puts the list on the clipboard as Markdown. Paste it to Claude.
6. Entering a code, jumping between scenes and leaving a test save all keep the existing canvas. Run `node scripts/check-live-session.mjs <url>` for the first activation, checkpoint jumps, prologue, tools and return to the original save. It watches both loading overlays. `godmode` makes Léo take no damage, gives every weapon and keeps the rounds topped up. `scripts/code-check.mjs` checks both.
7. **M → Saves → Load game** and title **Load game** show the active autosave even before the first manual save. Check six recent checkpoints, twelve manual slots and separate campaign and test lists. Development builds group the staged missions under **Test starts**. Run `scripts/check-save-library.mjs` with the local URL for legacy saves, visible checkpoints, quiet position updates, a manual copy, route replay, reload, a second tab and a storage failure. Use `--gl` for the fallback.
8. **M → Cheats** shows remembered codes. Check **Resume saved cheats** across restarts with `scripts/check-cheat-memory.mjs`. Run `scripts/check-meal-choice.mjs` for the saved choice after Nando’s meal, `skip3` and the `skip4` finale.
9. **Jet alerts** run in both free flight and Vidal’s job. Use `scripts/check-jet-alert.mjs` to check the lock warning, three successful deflections, an empty counter, a lost jet and clinic recovery. Use `scripts/check-jet-job.mjs` for the full flight simulation including a paid landing.
10. For the police raid, `cop5` starts at the helicopter door and `cop6` starts on the approach to the gate. `?review=police:morro` starts the door gun at the foot of the morro. The gun is live for the whole drive: shoot the yellow-marked crews, the launcher men first (their mark flashes orange before they fire), and leave unmarked residents alone. Losing the tank or hitting six residents shows a card and restarts the run from the last of the muster, the foot of the morro or the halfway bend. `make check-raid-run PORT=4510 ARGS="test-results/raid-run/run --from 830 --human --stills"` flies it with a slow mouse; `--passive` never fires and must lose the tank. In playtest, Space skips the current transmission or accelerates the drive. During the orbit it puts down the current defenders after the van-hit exchange. The pilot finishes the yard-clear call before descending. Pinho meets Léo on the pad. Follow the squad to the foot of the exterior stair, climb to the bedroom and inspect the August photo on the wall. Space skips one line or action beat during the bedroom confrontation. The rival choice requires a click. To test the door gun itself, hold the primary mouse button and aim at the marked defenders. `make check-raid PORT=4510` drives the real mouse through the fight. `make check-finale PORT=4510 OUT=test-results/finale` checks the sequence, checkpoint reloads, a knockdown and both bedroom outcomes. Use `?review=police:suite` for the bedroom entry and photo, or `?review=police:boss` for the confrontation. With the dev server running, `make check-compound-paths PORT=4531` samples the dismount and escort legs against compound collision, walks the bedroom stair and saves the officer and police confrontation stills in `test-results/bedroom`.
11. Claude answers in `src/campaign/verify-notes.json`. An answer newer than a mark shows on that row as "Play it again" and turns the row amber.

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
| Independent | Earn cash freely. Select a race marker for its first-place prize. Tomé’s call directs Léo to the front gate on Rua Mário de Carvalho. |
| Ferraz, the police | The DOPA station holds up. The march has two listening stops and an on-foot folder copy. Hold F at each. The column forms on Rua Gustavo Sampaio in Leme, 1.26 km by road from the compound. |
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


## December 13 gameplay checks

- On a clean local save, run `node scripts/check-campaign-opening.mjs <url>`. Follow the balcony shortcut, advance one line at a time through the ride and choose the highlighted lead at breakfast. Check the optional dog and TV actions separately with `check-apartment-return.mjs`.
- For the march, run `node scripts/check-march.mjs <url>` and repeat with `--gl`. E leaves the bike at the curb. F joins the march. Hold F at both listening posts, approach Ícaro from behind and hold again until the copy completes. The check uses real inputs and moves between stops programmatically. Use `?review=police:phone` on the dev server to start behind Ícaro.
- Check night riding with `check-headlights.mjs` and mouse capture with `check-bike-pointer.mjs`. Run `check-ride-traffic.mjs` and `check-cast-traffic.mjs` directly in Node for vehicle and pedestrian checks.
- Run `node scripts/check-airframes.mjs` to sample the departure surfaces every 2 m and measure both takeoff rolls. Use `node scripts/check-airfields.mjs <dev-url>` for boarding and exit and `node scripts/check-jet-job.mjs` for the landing, payout, six failure cases and free-flight pursuit.
- Use High with Auto. Append `--webgpu` to the browser checks to fail if Auto falls back. Run `node scripts/check-base-gates.mjs <dev-url>` for a sedan and repeat with `--bike` for map travel and mounting. Both bases should block entry on foot, admit the moving vehicle, keep neighboring panels solid and have only patrols in the yard. Run `node scripts/check-runway-pursuit.mjs <dev-url>` to verify that both jets keep the same responders on the runway, the vehicles cross, hull falls and the Maré has a clear takeoff.
- Run `node scripts/check-clinic.mjs <dev-url> --webgpu` for the street bill, time, recovery room, discharge and reload during the receipt.
- In Copacabana listen across 18:00 and 06:00. Start a race, leave it, board at Brisa and return. Each switch should crossfade with the music slider unchanged. Verify flight music after street dialogue and its fade at impact.
- Run `node scripts/check-aircraft-crash.mjs <dev-url>` and repeat with `--gl`. The check boards and takes off, then moves the airborne plane to a repeatable approach. Check both kinds of city batch, hospital discharge, the wallet, reboarding and the empty lot after streaming back.
- Run `node scripts/check-phone-races.mjs <url>` for the race directory and GPS, and `node scripts/check-street-opponents.mjs` for both opponents on all five courses.

## Independent earning and travel

Start with `pay1` to explore freely or `pay2` to start with R$ 75,040. Map pins identify five race starts. Stop at the gantry in a vehicle and press F. The map shows whether the first-place prize is available. Use `gamedev` to add Fast travel buttons beside the playable landmarks. Galeão stays an off-map reference. With travel assist, use Space on foot or Enter driving to reach the active side-job leg, otherwise the pin marked in Maps, Contacts or Races. An unmarked trip uses the current objective. Run `node scripts/check-gamedev-navigation.mjs <dev-url>` to check all five contacts, both banks, race grids and returning to Ferraz. Regular campaign travel is on foot or by vehicle.

With the local game running, use `make check-campaign-money` to check the retired dispatch save migration, race entry and cancellation, prize payout and reload, landmark travel and the call to Tomé.

Run `make check-rival-scenes PORT=4507 ARGS=--site` for the rival checkpoint landings, motorcycle clearances, the map and Space arrivals and the night rooms. Add `--gl` to the arguments for the WebGL 2 fallback.

### Capture at Alto da Coruja

Start at the front approach with the hill checkpoint or ride to the gate from the map. Walk up on foot and wait facing the gate. Two Corujas approach from behind. Back down the approach to shake them, then walk back and let them catch Léo. Verify the drag, holding room and hospital wake-up. After the film, the same lead and kit should be available and Léo’s hand should be bandaged. The payment appointment remains safe to approach.

`node scripts/check-ridge-capture.mjs <preview-url>` checks the front approach, retreat, the payment appointment, the film, interrupted playback, the hospital checkpoint and skip.

With the dev server running, use `make check-rival-fight PORT=4507` for the six 40-second pursuit stands, the wicket-to-pool walk, time-to-down, cover, ammo pickups, the compound knockdown restore, the resident restart and Space completion. Add `ARGS=--fallback` for WebGL 2. Run `node scripts/check-crew-nav.mjs` for the grid and path checks without a browser.

### Fetch at the gate

On port 4517, press Play and enter `pay3` in the QA console. Choose **Pay Tomé the R$ 100,000**, ring the gate bell on foot, climb the exterior stair and inspect the photograph on the bedroom wall, and return to the bell to pay him. For a film-only preview, open `/?ending=ransom` and press Play. The preview starts with its own temporary campaign. Space advances through the lines and action shots. The results menu can replay the cut or restart at dawn.

With the game served on that port, `make check-ransom-ending` checks the debit, checks all three 10-second inserts through their final second, captures the shots, steps through the replay and restarts. Set `RENDERER=webgl2` to check the fallback renderer. `BLOCK_CLIPS=1` exercises a missing insert. With `make preview PORT=4517` serving the production build, `OFFLINE=1` waits for installation and disconnects before payment.

### Campaign score

Start the dev server with `make dev PORT=4518` and run `make check-music`. Chrome decodes all 15 stereo masters and exercises all nine loop boundaries. The campaign path checks boarding, relief waves, a mid-raid reload, descent, landing, radio ducking, Settings mute, the last hour, daytime playback after a failed request and a call to Dani.

For the offline check, serve the production build on the same port with `make preview PORT=4518` after stopping the dev server. Run `make check-music ARGS="--offline --webgpu"` for High with Auto. Chrome verifies WebGPU at startup and after an offline reload, resumes in Copacabana and requests a cached byte range from every cue. Use `make check-music ARGS=--offline` for the WebGL 2 fallback.
