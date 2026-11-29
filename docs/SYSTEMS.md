# Gameplay systems

> These are earlier systems designs and tuning values. The standalone driving and combat gyms will establish the current implementation and acceptance checks. [Gameplay handoff](HANDOFF.md) · [Gym register](GYMS.md) · [Playable world](WORLD.md)

Numbers below are first-playtest tuning values. Keep the behavior and exit conditions stable while tuning them.

## Player and interface

| Context | Default keyboard and mouse |
| --- | --- |
| On foot | WASD move, mouse look, wheel zoom between third person and first person, Shift sprint, Space hop or vault a marked low obstacle, C crouch, E interact or board, F rob the person in front or use a venue, Q enter or leave cover; in deep water W swims where you look, Space rises, C dives and buoyancy lifts you back up; G graphics panel, M map, Esc pause or release mouse |
| Combat | Left click fire, hold right click aim, R reload. Hold Tab to open the weapon wheel. Scroll or press left/right to change pages and release Tab to equip. Keys 1–0 select the gym quick slots. The first wheel page includes unarmed. Bare-handed, left click throws a punch. Q and strafe handle cover and lean; in the current build Q puts the weapon away. |
| Driving | WASD throttle, reverse and steer, Space handbrake, Shift nitro, E exit at safe speed, F repaint at the paint booth, B horn, V chase or hood camera, R radio channel, M route map |
| Phone | P opens and closes it. Arrows move, Enter selects, Backspace goes back. Contacts call in favours: bring the car, lose a star, a taxi to the map, or more heat. The weather app sets the weather and the hour. |
| Menu | Mouse or keyboard focus, Enter confirm, Esc back. Confirm major story choices with one clearly labeled button. |

On foot, start with a shoulder camera. Scroll inward to reach the eye camera on the same animated body. The head clears the view, with the upper body, hands and feet visible from a downward look. Shorten the shoulder boom against scenery. Both views track the same aim point computed from the player’s collision-tested sight line. Driving defaults to a third-person chase camera. Let players tune sensitivity and FOV, invert look, remap gameplay bindings, disable camera shake and head bob, adjust subtitle size and control music, effects and voice independently. Present key actions in prompts using the current bindings. Reduce flashing from response lights in the reduced-motion setting. Camera position, roll and shake are presentation only.

The HUD shows one objective, the radar at bottom left with health beneath it and responders and the helicopter as blips, the cash in green, a delivery's clock and distance, the weapon in hand with rounds loaded and spare, and the five-star strip at top right, a speedometer with gear and nitro at bottom right while driving, and the clock and weather under the place name. Short notices stack under the place name. The screen edge flashes red when the player is hit. Use shape and text along with color. Mark mission and walkable route with different waypoint icons. Expose first-person look as click-drag when the host cannot grant pointer lock. Esc opens a resume panel. Solo pauses world time. Online opens the local panel while the round continues and sends neutral input.

## Combat and cover

- Player and adult hostile characters have one visible hit feedback response. Use broad collision capsules and two stylized weapon definitions. Initial loadouts are a forgiving sidearm with a 12-round clip and a short carbine with an 18-round clip. Their game statistics express a trade between fast handling and sustained fire. Limit the inventory to those two slots.
- Place hard-cover anchors on authored low walls, planters, garage stacks and selected parked vehicles. Show the cover key within 1.2 m if the anchor has a valid capsule position and line of approach. Enter blends for 120 ms. Walking laterally at the anchor reveals one of its edge slots. Aim may expose the avatar at a free edge. Leaving cover returns to the last valid capsule position.
- Rays and contact queries use the simulation’s colliders. Walls occlude shots and detection. A moving or stalled car invalidates attached cover with an audio cue and a return to a legal stance. Give responders a brief explicit perception cue before firing and an audible reposition cue. Finish encounters by escaping, running the objective or surviving the timed window.
- **Current build, fists and fight-back (November 29).** Bare hands jab every 0.45 s for 12 damage within 1.4 m; a head hit does at most 1.5 times that. A punch bruises, leaves no wound and frightens only those within 6 m. About seven in ten civilians fight back: punched, or robbed bare-handed, they run in, square up and swing every 0.9–1.4 s for 6–9 damage. A brawl ends when the player is over 25 m off for 3 s, on gunfire, when a gun is drawn (hands go up) or when the brawler drops under 35 health and runs. Officers never brawl. F robs the civilian in front within 2.2 m: with a gun drawn everyone gives in, bare-handed only those who do not fight. One who keeps their hands up for a second drops R$ 20–90 and runs; each pays once a visit and each robbery is 1.5 heat.
- Civilian characters and club staff clear a conflict socket when its area becomes unsafe. Collisions involving bystanders carry heat and story feedback. Campaign goals and scoring give them no combat value. NPC reactions are stylized, with silhouettes, voice, posture and dust or sparks.

## Police heat and search

Heat is fired by witnessed game events in Free Roam or by explicitly authored campaign triggers. The first witness cue shows who spotted the event and briefly states the cause. Unconfirmed incidents can attract an inspection without instantly adding stars. Report sources are game-state NPCs and triggers, with no real-location data.

| Stars | Response cap in active region | Visual and audio read | Clear after time unseen |
| --- | --- | --- | --- |
| 0 | Routine traffic, idle patrol at most | Empty strip or hidden in quiet moments | — |
| 1 | One response sedan, up to two responders | Single star, alert bark, one nearby search sweep | 12 s |
| 2 | Two active sedans, up to three responders | Siren, broader search footprint | 18 s |
| 3 | Two active sedans, up to four responders and one marked lane block | Held search zone, dispatch cue, visible alternate route | 24 s |
| 4 | Three active sedans, up to five responders and at most two marked lane blocks | Two approach routes under pressure and a clear map change | 32 s |
| 5 | Three active sedans, up to six responders and at most two marked lane blocks | Sustained highest pressure, clear zone edge and audible relief cue | 42 s |

**Current build (2026-11-19).** Responders drive to the player’s last known position, which moves only while a unit within 60 m, an officer within 70 m or the helicopter can see them. Stars are lost only while unseen, after the clear times above; the strip flashes during the search. A unit that has not closed in for 7 s while more than 40 m off is retired and replaced from 45 to 140 m away. From three stars a police helicopter circles about 35 m up and 36 m out and fires 14-round bursts from a door gun every 3.4 s when it has a clear line (buildings are taken to stand under 30 m). Twenty-four rounds bring it down; another comes 30 s later. It lights a searchlight after dark.

**Paint booth (November 29).** Pintura Rápida Copa on Rua Xavier da Silveira repaints the player's car for R$ 150 plus R$ 250 a star: stop inside its ring under 12 km/h and press F. It clears every star and sends every unit home, but only while the police have lost sight of the car; seen, it refuses. Health is left as it is.

State transitions are **clear → investigating → pursuit → searching → cool down → clear**. Confirmed new actions step heat up, subject to a 3-second per-source debounce and a five-star cap. Losing sight for 3 seconds starts the search near the last reported position. Show the remaining search time after the player reaches a valid hiding area or exits the footprint unseen. Reacquisition resumes pursuit at the current star tier. During a protected scripted beat, hold the tier until the objective starts or the checkpoint restores. Draw response actors from named sockets outside view, never in a committed car’s path or at an active destination. Keep one valid walking route and one valid car route between required exterior objective nodes. Game response uses a map state machine and abstract encounter placement.

## Driving and damage

Hatchback, work van and response sedan use the same arcade controller with mass, acceleration and turn curves per class. Make low-speed steering generous, high-speed steering gradual and let short braking restore control. The horn and lamp cues should work without music. A stuck or overturned car allows an exit at a free socket, else offers **Recover vehicle** at the nearest safe turnout or checkpoint. Online recovery uses a mode penalty.

| State | Entry condition | In-game consequence |
| --- | --- | --- |
| Intact | Integrity 76–100 | Normal steering and speed |
| Dented | Integrity 46–75 | One visible panel change and a scrape. Full steering and speed. |
| Limping | Integrity 16–45 | Visible rough wheel or bumper and pulsing status. Top speed cap about 70% and slight steering drag. |
| Stalled | Integrity 0–15 | Power cuts, steam cue and visible Exit prompt. Car coasts to a stop. Safe exit remains available. |

Game contact impulses and scripted hits reduce capped integrity. Apply one damage event for a sustained scrape, use audio and state changes instead of rigid-body fragments, and cap hit effects. Keep car doors visually aligned with exit sockets across all damage states. Garage repair restores an occupied car in Free Roam. In campaign, pay against the optional spending cap or redeem a voucher earned from a side activity. Replace a destroyed or unreachable mission vehicle with a compatible substitute at a marked safe node, preserving objectives that were already committed. Parked traffic shells and empty cars are culled outside the active radius. Mission, player-occupied and damaged player-abandoned cars keep a stable ID for the current session. Wrecks do not trigger simulation chains.

## Effects and marine vehicles

- Give a game grenade, vehicle wreck and rotorcraft impact distinct event timings and silhouettes. Keep simulation damage independent of effect intensity, playback speed and camera shake. The effects lab replays preset sequences with a capped particle pool. Campaign events use authored recovery and cleanup points.
- Give the speedboat smooth throttle and braking, speed-sensitive steering, visible wake and clear buoy gates. Mark low-speed berth entry. The starter marina drill requires two gates and an approach slower than three knots.
- At the yacht, keep the party readable from the helm and deck cameras. Compose guests and service workers around a clear walking lane. Use a distinct staff path and sponsor gathering point for Floating Assets. [Marina visual target](concept-art/gym-labs/marina-party.png)

## Chaos

Free Roam defaults to ordinary city life. Toggle Chaos from its menu. Start the optional **five-minute Chaos run** for an objective and a results screen. The director draws seeded event cards based on available sockets, distance, recent use and current heat. Cards move through **signal → active → resolved → cooldown**. Cap live events at one main card plus one ambient reaction and leave at least 20 seconds between starts. Give each type a 60-second per-socket cooldown. If all candidates are blocked, wait and use the next eligible card.

| Card | Signal | Player opportunity | Resolution |
| --- | --- | --- | --- |
| Stalled traffic | Horn, stalled vehicle and map icon | Detour a queue or help at an interact marker | Opens an alternate lane and regular traffic resumes |
| Street relay | Bia announces the objective | Exchange a battery at a marked socket before time expires | Bonus for delivery, then resets |
| Crew arrival | Crew car and pedestrian scatter cue | Break contact or cross the block with the objective intact | Expires after objective completion or search clears |
| Street sweep | Dispatch and a search footprint | Cross the map, use a bypass or wait in a safe location | Survive and clear pressure, then normal patrol state |
| Quick sprint | Race start beacon | Pass three route gates before timeout | Gate scoring and a clean result banner |

Five-minute score is **100 per event completed + 25 per distinct district reached + 50 per fully cleared 3–5 star search**, with a maximum of one district award per block and two heat clears per run. Damage to bystanders gives zero points and cancels the current event completion bonus. Top score stays in memory for the current visit. Free turning and escaping continue when the timer finishes. Choose **Again** to reset the run, **Keep roaming** to return to the open world, or **Main Menu**.

## Failure, checkpoints and session state

- A checkpoint contains mission ID, active beat, authored world phase, player position, car reference or fallback, inventory, flags and seed. Save once at each named checkpoint and after a committed choice. Retry restores a valid spawn and clears transient event actors. Trigger IDs are idempotent to avoid duplicate rewards when loading or re-entering a zone.
- Loss uses **Downed**, **Caught** or the mission-specific cause with **Retry checkpoint** and **Main Menu**. Retrying rolls back to the checkpoint’s loadout and transient state. Waiting for a failed objective or stranded NPC is bounded by a recovery timer.
- Campaign state lives in memory for one visit, with Pause for breaks and **Resume** after returning to the menu in the same tab. Refresh or closing the tab resets the run. Explain this on New Night or Pause in one line. The game can store settings locally if host storage is available. Settings have an in-memory fallback. No persisted campaign items or characters (free roam's soft account, below, is the one saved state).
- **Current build, free roam (November 29).** Knocked down, the player wakes 2.6 s later at the district arrival with full health. The hospital bills a tenth of the cash, R$ 100 at least and never more than there is, and every weapon and round is lost. A delivery in hand fails. The map's Restart keeps the weapons and rounds as they are, but ends a delivery and clears cash on the ground. Campaign scenes charge nothing and take nothing.
- **Soft account (November 29).** Free roam keeps the cash, weapons and rounds in this browser under `rio-save` in localStorage: a random key, the cash and each weapon's magazine and spare rounds, written 0.3 s after a change and when the page is hidden or closed. It also keeps the stars the player had when the page went, so a reload brings the police back rather than shaking them off, and a knockdown is billed and saved at once, so a reload during the notice changes nothing. Another tab's save replaces this tab's copy at once. No server, nothing secret, nothing personal. The player starts each visit with fists out. **New game** on the map (click twice) goes back to R$ 100 and bare hands. Clearing site data does the same.
- Campaign, solo Free Roam and online rooms use separate in-memory copies of the same world. Entering Free Roam or Online from the main menu keeps the paused campaign in that tab available to Resume.

## Online

Create a public room or join a public list directly. Auto-assign a session display label and icon. Show the multiplayer host IP disclosure on the Online screen next to Join or Create. The browser keeps an opaque reconnect ticket in memory for the live connection and a 45-second reconnect window. It is sent automatically, with no player-entered credentials or code.

What ships now (`src/client/net.ts`, `make check-net`): a relay room where each player sends its position, pose, character and the car it is in ten times a second, and its shots. Others draw that player as their own character, and their car as the race car model or the city body they took. The player who has been in the room longest keeps everyone's hour and weather. Walkers, traffic, wrecks and police still run separately in each window: a shot frightens each window's own crowd. Cash, dropped stacks and deliveries are each window's own too. Each player's cash and weapons come from their own soft account and go with them into a room. When a room is joined any stacks, robbery or delivery under way are dropped; a reconnect within the 45-second window keeps them.

| Mode | Rules and result |
| --- | --- |
| **Free Roam** | 2–4 guests share marked events, vehicles and patrols. One waiting guest can drive in free roam. Cars and props remain available from safe spawns. Choose a round from the staging screen. |
| **Chaos** | 5-minute shared score under the solo director rules. Everyone earns the same result with a contribution summary. Late players can spectate until the next round. |
| **Shoreline Sprint** | Start together in identical hatchbacks after a 20-second ready window. Two laps or 4-minute cap. First valid finish wins, with elapsed time then join order as a deterministic tie break for equal ticks. Race entrants ghost through each other. Wreck recovery costs 5 seconds. Guests who fail to finish are listed as DNF. |
| **Hold the Air** | 8-minute cooperative round. Retrieve two batteries from distinct sockets and hold the relay active for 60 seconds while game responders arrive in capped waves. A downed guest respawns after 8 seconds while at least one active teammate remains. Win at 60 seconds secured, lose on full-team down or timer expiration, or show **Round ended** if every guest leaves. |

A player can return to the lobby or rematch from results. Rooms use one simulation authority and a rotating coordinator after the creator leaves. Round start requires two ready guests. Next-round voting has a 20-second timeout and uses the displayed mode order to resolve a tie. In active rounds the roster locks and a disconnected runner can be replaced only after the round. Co-op pressure scales at round start with the connected roster. After the reconnect window, count remaining players for elimination and return an orphaned mission item to a safe socket. A remaining guest may finish an active co-op round. Direct friendly damage and free-text or voice chat are absent. Use four fixed pings with rate limits. Online requires no carried character, power unlock or match rewards beyond the current round result; free roam's soft-account cash and weapons are the one thing a player brings.

**Free-roam city loadout, November 29.** On a first visit, or after New game, the player starts with R$ 100, bare hands and every weapon slot locked; after that the soft account brings back the saved cash and weapons. A walker who goes down leaves a green stack of R$ 5–60 beside the body (about one in six carries nothing; officers and soldiers R$ 40–150), taken by walking within 1.3 m or driving within 2.8 m; stacks last 90 s. Armaria Tiro Certo in Lapa sells seven weapons under its own names: Faca de Cozinha R$ 120, Pistola .40 Sentinela R$ 400, Sub Mosquito R$ 1.200, Escopeta Trovão R$ 1.800, Fuzil Patrulha R$ 3.500, Rifle Longo R$ 5.000 and Lança-Rojão R$ 12.000. A gun bought comes loaded with two spare magazines; for a gun already owned the shop sells two magazines for about an eighth of its price. Reloads draw on the spare rounds. The other weapons of the 29-piece pack stay locked. Every model uses the gym’s per-weapon game balance and its own magazine. On-foot hits use the city’s scenery, walkers, vehicles and heat system. A map restart keeps the weapons and rounds and restores the current street walkers. Quiet campaign scenes keep their scripted disarm.

City hits mark the individual character’s clothing and skin. Repeated impacts can open mesh cuts and release simulated pieces. Bleeding consumes that actor’s finite supply. Drops collide with city geometry, stain walls and pool on the local floor. Hits on fallen characters continue to affect the same body. District travel and map restart clear wounds, detached pieces and surface effects. Hits from responders mark Léo’s own body and leave blood in the world. The downed view shows Léo before the district respawn clears the effects. The local crowd and injury checks run against the shipped city entry point.

In free roam, press **E** at a vehicle door to take control. Brake to a stop and press **E** to leave. Public traffic, taxis, motorcycles, buses, service vehicles, race-venue parking and the active race rival support entry. A captured vehicle keeps its appearance and uses a Rapier chassis with its wheelbase, track and mass. Switching cars leaves the previous one parked for re-entry. District travel and restart restore the starter vehicle.

On impact, crowd members switch from animation to eleven jointed Rapier bodies fitted to the current pose. Traffic and the player’s car can knock them down. The rendered hips, spine, head, arms and legs follow their simulated links. Settled bodies retain their pose and can be hit again.
