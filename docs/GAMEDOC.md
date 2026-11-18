# DegenCity Rio game design

Version 1 · 2026-11-18

## People

| Person | Profile and performance | Role and change |
| --- | --- | --- |
| **Lia Nascimento, 32** | Copa night courier. Short curls, brick-red windbreaker, green sling bag. She counts minutes, fixes small things and talks plainly when pressure climbs. She quit working for Davi two years ago, but her name is still on his books. | Player character. Starts out thinking one clean delivery can buy distance. Ends the night choosing what she owes the people who stayed. First-person arms match the jacket. |
| **Beatriz “Bia” Rocha, 39** | Producer at community station Rádio Horizonte. Amber shirt, headphones at her collar. She can fill dead air with an ordinary observation. She insists on confirming names before reading them publicly. | Plays the recording in M2 and copies it to a fresh card. Provides the public endpoint and reports what the neighborhood experienced in every ending. |
| **Davi Vale, 48** | Owner of Maré Alta and leader of its small crew. Cream shirt, pressed trousers. He knows which staff take the late bus and uses that knowledge like leverage. Sounds wounded when someone calls a favor a debt. | Hired Lia to move the pouch. Wants the genuine recording back. Offers cash and a way out, then closes the club if the deal goes through. |
| **Insp. Renata Salles, 43** | Investigator in a fictional city service. Navy layer and slate notebook. She makes promises in terms she can deliver. | Opposes the corrupt night detail. Teaches how to read the response instead of escalating it. Offers recorded receipt and a protected handoff. |
| **Nando Lima, 28** | Maré Alta shift lead. Grease-stained club lanyard and soft voice. Takes care of his crew before he answers Davi. | His shift decision changes a locked or open service doorway and traffic placement. Appears in closure and credits. |
| **Cida Duarte, 54** | Kiosk owner, sea-green apron. Knows which shops close before midnight. Remembers Lia as a regular and gives practical directions. | Introduces movement, optional activities and the endgame’s neighborhood perspective. |
| **Night Detail** | A three-role fictional police response group. Gray-green uniforms and invented badge. The dispatch voice is brisk. Some responders follow orders without knowing the larger story. | Provides patrol, pursuit and containment. The recording implicates its captain. The antagonist is a fictional operation, with no real officers or groups represented. |
| **Maré Alta crew** | Davi’s runners and hired lookouts. Sea-green accent and distinctive work shirts. Staff and lookouts have different indicators. | Uses the same readable detection and cover state machine as patrols. Ordinary club workers and bystanders leave danger zones. |

Four hero models, two named portraits with shared body rigs, and a small pedestrian kit cover the cast. Online guests use the shared rig with color and icon variants.

## Places

The playable map is roughly **850 m along the coast by 550 m inland** in game units. One continuous route from either end to the other should take 60–90 seconds in normal traffic. A block should take 20–45 seconds to cross on foot. Shore and building silhouettes suggest a larger city. Drivable turnarounds, seawall and the inland rise define the playable edge. Use fictional block geometry with everyday details informed by Copa.

| Block and landmark | Function | Outline and approach |
| --- | --- | --- |
| A · Posto Azul | Cida, spawn, kiosk side activity, race staging | Green awning and blue kiosk marker. Coastal road and pedestrian promenade connect to B. Inland crossing leads to D. |
| B · Calçadão | Coast lap, crowd contrast, Chaos events | Black-and-white waves, planters and a broad sea sightline. Connects A and C. Two inland crossings lead to E. |
| C · Baía Steps | Dawn overlook, fallback route, protected handoff lay-by | Warm stone landing. Coastal approach from B and service drive to F. Stair shortcut bypasses cars on foot. |
| D · Oficina Sol | Garage, reset point, relay start | Amber shutters and blue tool cabinet. Links A to E, with a foot shortcut behind the shop. |
| E · Radio Block | Rádio Horizonte, small upstairs interior, Roof Relay | Teal window frame over tiled shopfront. Entry from D or F. Side door and public stairs branch off B. |
| F · Maré Alta | Club foyer and service court, M4 encounter, M7 deal | Cream concrete facade and warm red sign. Inland avenue from E, service drive from C, pedestrian stairs to the court. |

```text
SEA / promenade
   A Posto Azul ===== B Calçadão ===== C Baía Steps
        |              |  |                 |
   D Oficina Sol ==== E Radio Block ===== F Maré Alta
INLAND / short rise
```

The south and north coastal ends each turn back onto the inland loop. Garage, radio and club are the three authored interiors. The steps and promenade kiosks are open-air spaces. Main objectives have an approach from both loops, except the last pedestrian segment at the steps. Drive lanes, footpaths and mission sockets are authored. The [world pipeline](TECH.md#procedural-copa) varies facades, signs, curb life, props and event locations.

## Things

| Thing | Gameplay use and feedback |
| --- | --- |
| Cream hatchback | Lia’s first car. Agile with forgiving steering. Dents, rough sound, steering drag and steam communicate damage. |
| Work van | Heavy and slow to turn. Durable round vehicle with clear horns and a large loading silhouette. |
| Response sedan | Fictional unmarked geometry with a readable lamp bar. Patrol behavior and sound identify it. |
| Courier pouch and recording | Pouch holds an audio card from the night’s delivery. Bia verifies it in M2. The captain’s voice ties the shipment to Davi’s payment ledger. The recording later occupies one mission inventory slot. M4 seizes the verified card. M5 recovers it. |
| Empty case | Optional preparation item that opens the decoy route in M4. Supplying it costs the first shift’s repair voucher. |
| Prop sidearm and short carbine | Two stylized game loadouts with abstract damage and arcade handling. Both use the same reticle, reload and cover rules. The starter route offers a noncombat bypass. |
| Tool roll and repair voucher | Garage items for restoring a car to intact. M1 and M5 provide one each. Optional jobs can replace a spent voucher during the same run. |
| Roof relay and portable battery | Reusable world props for M6, the Relay Check activity and Hold the Air. The relay makes public or protected transfer possible. |
| Phone and dash radio | One current objective, route choice, captions and optional hints. The station changes state at scripted boundaries. |
| Planters, concrete kiosk walls and garage stacks | Authored hard-cover sockets with consistent silhouettes. Parked cars become temporary cover. |

## Events

### Campaign

The night advances on completed jobs. The story budget is **118 active minutes**, with **15–47 minutes** of travel, optional activity and normal retries forecast on a first pass. Measure the 120–180 minute target with fresh players. Each job has two or three playable beats and a usable checkpoint before its biggest encounter. Once a branch has been confirmed, a retry keeps it.

| Job and active budget | Beats and completion | Failure and recovery |
| --- | --- | --- |
| **M1 · Last Delivery · 12 min** | Cida sends Lia to collect the pouch and unlock her hatchback. Take it to the club courtyard via the coast or inland. A chase starts when the marked lookout recognizes the car. Reach the garage after heat clears and keep the pouch. Earn one repair voucher. | Losing the car opens the garage’s on-foot return marker. Downed or caught retries from the courtyard exit with the pouch. |
| **M2 · Dead Air · 15 min** | Find Bia and listen as she verifies a recording of the Night Detail captain using the club to move a fictional drug shipment. Retrieve the backup battery from a contested service lot. Confirm **Prepare a decoy** (spend the M1 voucher on an empty case) or **Keep the voucher** at the station. Bia carries the verified card. | The player can reroute through the footpath or approach the lot from the garage. Retry before entering the service lot. If the first voucher was spent on damage, Bia’s workbench offers an empty case in exchange for returning its battery at the existing pickup point, with the extra trip stated in the choice. |
| **M3 · Late Shift · 16 min** | Meet Renata by Baía Steps, read a fictional patrol/search tutorial, then circle the boulevard to see the Night Detail cordon. Choose **Warn Nando** or **Keep the shift ordinary** on the phone. Return to the Radio Block after clearing heat. | Both routes have a drivable loop and a sidewalk fallback. The shift choice is committed before the search checkpoint. |
| **M4 · Closing Time · 18 min** | Reach the club to escort Bia. With the warning, staff leave and Nando opens the service door. Without it, the staffed foyer remains accessible and the service door stays locked. With the empty case, the decoy diverts one lookout and unlocks a timed courtyard route. Both exits converge at the club loading gate. The captain takes the verified card from Bia in a scripted story beat. Get Bia back to the radio doorway. | The theft is a defined cutscene with control restored at the start of the escape objective. Downed or separated too long retries the relevant segment without replaying the theft. Bia reaches safe scripted waypoints and calls out if stuck. |
| **M5 · Second Copy · 18 min** | Renata locates the seized card in a gray van stopped by the garage. Watch one patrol cycle, choose the shop entrance or the marked loading approach, reclaim the card and reach the steps. The van is a fixed mission object. Lia can leave on foot or drive any available car. Earn a repair voucher. | Reacquire the dropped card from a marked safe socket if a collision or downed state interrupts pickup. Reset from the garage approach on retry. |
| **M6 · High Ground · 19 min** | Bring the battery to the roof relay. Choose roof stairs or rear stairs, activate the relay and finish a 60-second upload readiness check while a wave of pressure moves through the block. Bia and Renata can now receive verification. Davi calls with a trade. The verified evidence remains with Lia. | Hostile waves cap at three arrivals and may be survived with movement and cover. Retry immediately before activation with the supplied battery. |
| **M7 · Morning Tide · 20 min** | At the station, review three outcomes with their costs and confirm one. Complete the public broadcast, protected handoff or private trade, then reach the marked overlook. The outro reports the selected ending plus the consequences of the shift decision. | Each route takes a checkpoint after commitment. Retry resets the failing encounter. Before objective completion, **Choose another ending** returns to briefing and drops route-local state. |

### Ending outcomes

| Ending | Final objective | Ending and trade-off |
| --- | --- | --- |
| **Open Signal** | Return to Bia, prepare the booth, then maintain the signal for 60 seconds while coordinating two radio consoles. Reach the overlook. | Bia breaks the story and the audience hears the captain’s voice. The station must deal with the attention. Lia stays through the morning and leaves the city later without Davi’s money. |
| **On the Record** | Bring the card to Renata at the steps lay-by. Finish the recorded chain-of-custody scene, then escort her vehicle across two marked junctions to the turnout. Reach the overlook. | The captain loses control of the detail and an investigation opens. The station agrees to wait on publication. Lia receives a case receipt and limited protection. |
| **Clean Exit** | Accept Davi’s exchange in the service court, then drive his van to the signed turnout. Leave the card behind at the handoff and go to the overlook. | The club closes and Lia gets her exit money. People hear rumors without getting the recording. Bia reads the names of the businesses that closed early. |

All three offers are reachable after every M2/M3 branch. The campaign always ends with a credits card and **Free Roam**, **New Night**, **Replay finale** and **Main Menu**. Mission outcome text records choices without completion ranks. Replaying a final route starts at the last briefing with its existing branch choices. New Night resets the full run.

### Side activities and free roam

| Activity | Rules | Campaign reward |
| --- | --- | --- |
| **Shoreline Sprint** | Two laps of a marked coast and inland circuit. Gates must be passed in order. Show best time for this run. After a wreck, restart at the staging line. | First completion earns a repair voucher. |
| **Relay Check** | Retrieve a portable battery and carry it through two possible stair paths to the roof, then interact with the relay. | Reveals an annotated foot shortcut on the campaign map. |
| **Closing Run** | Carry two kiosk boxes to marked storefronts in either order. Drop-off follows the same interact rules as main jobs. | One repair voucher on first completion. |

Offer the first side activity after M1. Offer Relay Check after M2 and Closing Run after M3. Side rewards are capped at once per campaign run. Free Roam exposes all activities through the map and adds the optional Chaos rules from the [systems spec](SYSTEMS.md#chaos). Campaign pacing and branch flags stay independent of Free Roam.

## Identity and artistic needs

Copa should read from the paving and shop signs before the player sees a label. Use dated apartment slabs, tile, shade awnings, mixed pedestrian routines, ordinary talk radio and food counters, plus the coast as an orientation line. The city sounds busiest before the conflict and quieter in the dawn epilogues.

The visual grammar, asset cutlines and localization plan live in [art direction](ART.md). The scene-by-scene production dialogue lives in [scripts](SCRIPTS.md). See [concept art](concept-art/README.md) for the keyframe, character lineup, damage reference and shoreline study.
