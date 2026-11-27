# Research and OpenGame rules

Reviewed on 2026-11-18. Official rules and terms were retrieved from the organizer’s live site. The table records how the design applies them. The creator should review the version recorded at submission.

## OpenGame

| Official requirement or rule | Application to DegenCity Rio |
| --- | --- |
| Work takes place during the jam. The landing page gives kickoff as Nov 17 at 9:00 p.m. PT, which is Nov 17 at 11:00 p.m. CT and Nov 18 at 05:00 UTC. Entries close Dec 18, 2026 at 11:59 p.m. PT, which is Dec 19 at 1:59 a.m. CT and 07:59 UTC. Upload must finish before close, based on OpenGame’s clock. Winners are scheduled for Dec 30. | Fresh local repository created Nov 18 after kickoff. Record design decisions and the origin of shipped assets. Submit a tested build early. |
| Individual entrant, 18 and at least local age of majority, own OpenGame account and handle, eligible jurisdiction and winner checks. At most two entries per person. | One entry in **Action & adventure** with the campaign as the primary play path. Submission and eligibility belong to the human creator. No player account. |
| Complete, playable and cohesive. A clear objective or replay loop qualifies. Desktop browser, mouse and keyboard, resizable. | Seven-mission solo campaign reaches credits, a replayable set of solo activities, and playable session-only online rounds. |
| Static web export. Fast first frame and no required account, username, email, key or invite code. | Root HTML, bundled renderer and starter block. Play without external service access. Public online rooms use generated guest labels. |
| Own services and network calls are allowed. Offline review still requires a first frame. IP address disclosure is required for how the game connects. No crypto, payments, ads or ad tracking. | Static offline solo and content. Online has one WSS host, information about its receipt of IP addresses at Join/Create, and bounded failure using solo play and retry. No peer connections, monetization or analytics. |
| Organizer’s upload cap is 4 GB packed, 5 GB unpacked and 25,000 files, with a 200:1 compression ratio limit. Root `index.html`, safe archive paths and no symlinks. A render within 30 seconds is a hard check. Docs report warning targets of <50 MB first download, <10 s playable, <1.2 GB peak memory and ≥45 median FPS at 1080p. | Ship only static runtime assets, aim for the tighter budgets in Technical Design, and test the hosted iframe. |
| Rights to serve and distribute everything included. Respect AI tool terms and attribution. Sexual content, hate, harassment and promotion of violence toward real people or groups are forbidden. Terms also exclude gratuitous real-world gore. | Adult drama, drug references, language and stylized fictional conflict. No sexual content or gore. Fictional crews and police marks. Keep a one-line opening notice and credit licensed dependencies and art. |
| Every entry competes for overall and one genre. The $100,000 pool is $50,000 overall and $5,000 per genre. An entry can win at most one cash prize. ElevenLabs, fal and Meshy have separate tool-use credit tracks. | Focus on the Action & adventure entry. Declare tools used and select a sponsor track only if its tool contributes to qualifying shipped work. |
| Creativity/originality, depth, fun, performance and visual fidelity count equally. Plays, likes and in-game scores do not count. Automated review and human judgment follow. | Show decisions and system interaction in minutes, include full offline progression, and gather both performance receipts and external playtest feedback. |
| Private preview and official submission are distinct. Official rules describe the freeze and review timing. A winning game must stay on OpenGame for at least a year after winner announcement. | Verify a host preview, enter and get a verified live build before the deadline buffer. Plan for durable solo and an operable online service if the game wins. |
| Sharing (checked 2026-11-27): the jam page asks only “Tag **#opengamejam** so people can find it. Posts don't count toward awards.” No sponsor or engine handles are requested. The Meshy track entry needs a link to an X post about the game, and Meshy's judges score the workflow from that post. | Lead posts use #opengamejam (case does not matter on X). @opengameio, @threejs, @dimforge and @claudeai are our own credits, not jam requirements. Entering the Meshy track means a dedicated X post on the Meshy character workflow (docs/CHARACTER-PIPELINE.md), linked from the entry. The entries list and entrants' X posts need a signed-in session, so what other entrants tag has not been checked. |

[Jam landing page](https://opengame.io/jam) · [Official rules](https://opengame.io/rules) · [Platform terms](https://opengame.io/terms) · [Submission guide](https://docs.opengame.io/guides/jams) · [Multiplayer guide](https://docs.opengame.io/guides/multiplayer)

### Related events

OpenGame advertises Chroma Awards Season 2 cross-submission for browser games. **Interactive Narrative** fits this campaign. Chroma lists a Jan 7, 2027 deadline at 11:45 p.m. PT, separate link, thumbnail and download requirements, and English subtitles or voice for entries with speech. Jamference also lists an OpenGame-compatible round from Nov 27 to Dec 4 with an AI-use requirement and its own scoring. OpenGame sets the production calendar. [Chroma rules](https://chromaawards.com/terms), [Chroma FAQ](https://chromaawards.com/faq), [Jamference](https://jamference.com/)

## Classic GTA and player reception

The previews document which affordances reviewers noticed before launch. The first-hand reviews document what those reviewers enjoyed or found cumbersome. Reader comments are anecdotal. Treat the following as design hypotheses to test with new players.

| Reference | What stood out | Decision for Copa |
| --- | --- | --- |
| Original top-down GTA | Taking any nearby car, moving freely and choosing how long to provoke pursuit gave very short interactions a memorable rhythm. Radio added identity even in the top-down game. | Keep a car within reach, a second route visible and a short uninterrupted cycle from street to car to objective. [Original GameSpot review](https://www.gamespot.com/reviews/grand-theft-auto-review/1900-2547751/) |
| GTA 2 | Choosing gangs was enjoyable, but advancing could require cycling through them. Faction identity could feel shallow. | Commit two human choices with specific local changes and expose three final outcomes without reputation farming. [Original GameSpot review](https://www.gamespot.com/reviews/grand-theft-auto-2-review/1900-2545965/) |
| GTA III | Previewers identified quick transitions from walking to driving. The release review valued the mixture of directed missions and freeform distraction. Dan Houser described movement as a consequence of interacting with the world. | A single contextual interact boards and exits a car. Every main job has clear direction with room for ordinary street activity and at least two approaches where specified. [2001 hands-on](https://www.gamespot.com/articles/hands-on-grand-theft-auto-3/1100-2809575/), [launch review](https://www.gamespot.com/reviews/grand-theft-auto-iii-review/1900-2820025/), [Dan Houser interview](https://www.gamespot.com/articles/dan-houser-opens-up-about-grand-theft-auto-iii/1100-6341347/) |
| Vice City | Reviews praised the mix of driving feel, a distinctive city and place-defining music or voices. Nostalgic reader comments independently mention radio, colors and ease of play. | Neighborhood station, wet palette and Portuguese signage work together. Author original music and text. Keep controls immediate. [Launch review](https://www.gamespot.com/reviews/grand-theft-auto-vice-city-review/1900-2895954/), [retrospective reader discussion](https://www.reddit.com/r/GTA/comments/1ugxz2j/what_did_this_game_feel_like_in_2002/) |
| San Andreas | Variety and favorite ways to spend time helped the city feel broad. Extra systems carried a much larger content load. | Use three distinct side activities on the same small map. Spend the rest of production on authored pacing, responsive vehicles and reliable missions. [2004 firsthand review](https://www.gamespot.com/reviews/grand-theft-auto-san-andreas-review/1900-6111345/), [Rockstar manual](https://media.rockstargames.com/rockstargames-newsite/img/manuals/en_us/GTA_SA_PS3_MANUAL_ENG.pdf) |

## Linked gameplay clip

Reviewed the public 158-second video from sampled frames. Evidence is visual and applies to this clip. Its cover and aim are shown in third person. First-person aiming is our own camera direction for street play. **Chaos** is our proposed gameplay mode. The post’s caption describes the clip as freeform mayhem. [Blue Thunder gameplay post](https://x.com/bluethunderreal/status/2123040071704359129/video/1?s=46)

| Approx. time | Visible behavior | Copa adaptation |
| --- | --- | --- |
| 0:00–0:39 | Traffic blocks parts of an intersection as the player walks between vehicles. On-screen feedback identifies escalating behavior and then a search area. | Route geometry, traffic and witnesses make each approach feel different. Heat feedback labels the state and cause. |
| 0:40–1:19 | Response cars enter the existing street scene, the minimap changes search state and civilian traffic keeps shaping the open space. | Spawn capped response groups from authored sockets and show the footprint without shutting off all routes. |
| 1:20–1:59 | A white SUV is both temporary street cover and a vehicle the player later drives. Its damaged condition is visibly scuffed and smoking. A storefront changes exposure and camera distance. | Reuse parked vehicles as marked cover while stable. Transition between foot and driving quickly. Make limp and stall states legible and let the mission continue after a car loss. |
| 2:00–2:38 | Indoor counters give low cover. The last section returns to a damaged vehicle and a route overlay. | Provide a dependable cover input, compact interior arenas and objective continuity across exit, driving and damage. |

The clip does not establish an isolated five-star progression or the detailed vehicle simulation. Our stars, fire and collision numbers, cover rules and director scheduling are original choices in [Systems](SYSTEMS.md).

## Rio geography

A public street, a building entrance and the edge of the sea need to agree at walking height. World generation uses one coordinate system for the road network, bays, footprints and terrain. Local art references help establish shop entrances, waterfront edges and street-level materials. [Rio atlas](RIO-MAP.md) · [Street and architectural references](WORLD.md#street-and-architectural-references)

## Engineering sources

Three.js documents WebGPU-first initialization with WebGL2 fallback. Vite documents static export and relative base. Rapier JS loads its WASM asynchronously and can support the shared collision world. OpenGame documents exact game-origin checks, offline review and private preview. Test the hosting and hardware assumptions in a real deployment. [Three.js WebGPURenderer](https://threejs.org/manual/pages/webgpurenderer), [Vite build guide](https://vite.dev/guide/build.html), [Rapier JS guide](https://rapier.rs/docs/user_guides/javascript/getting_started_js/), [OpenGame CLI](https://docs.opengame.io/reference/cli), [runtime contracts](https://docs.opengame.io/reference/runtimes)
