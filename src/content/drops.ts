// Short devblog posts built around something you can play. Each carries the X thread that announces it.
// Drafts render only in the local preview (`make blog-preview`). Set status to "published" to ship one.
// X counts every link as 23 characters; the preview shows each post's count against the 280 limit.
// Write each post as one paragraph. Line breaks typed through browser automation are dropped by X, which runs
// sentences together and can turn "word.word" into a link (it happened: "browser.One").

export interface Media { file: string; alt: string; caption?: string }
export interface Tweet { text: string; media?: string }
export interface Drop {
  id: string
  date: string
  status: 'draft' | 'published'
  /** Suggested posting order for the X schedule. */
  order: number
  topic: string
  title: string
  hook: string
  /** A looping clip (mp4) with its poster, or a still. */
  video?: Media & { poster: string }
  image?: Media
  play?: { label: string; href: string }
  stack: string[]
  how: string[]
  broke: string[]
  links: { label: string; href: string }[]
  thread: Tweet[]
}

const site = 'https://degencity.ai'

export const drops: Drop[] = [
  {
    id: 'ten-runners-at-lapa',
    date: '2026-11-25',
    status: 'draft',
    order: 10,
    topic: 'Gym · Combat',
    title: 'Ten runners at Quadra da Lapa',
    hook: 'Five runners circle the west lane and five wind around the east cover. You start with the SPAS-12 shotgun.',
    play: { label: 'Play the running drill', href: '/gyms/combat/' },
    stack: ['three.js', 'Rapier'],
    how: [
      'The Weapon selector holds all 29 models from r2detta’s low-poly pack. The number row keeps the city’s Pistola and Metralhadora on 1 and 2. Press 5 for the Batuque Minigun. Its barrel cluster spins in both camera views and slows when you release the trigger.',
      'Rio’s 43 original street characters now cover walkers, responders, riders and all 26 spectators at a race start. Ten nearby pedestrians jog. The city uses the court armory and the workshop’s wounds and floor pools. Vehicle hits put the crowd on jointed Rapier bodies. You can take over the traffic or a forecourt car with E.',
      'All 43 street models passed the city wound and severing check, including the five with partial finger rigs. The ten court runners completed a 30-second simulation check. In the static build, Chrome played the drill after disconnect on WebGPU and WebGL 2. Enter restored the full group after clearing the court.',
    ],
    broke: [
      'Five characters had fewer finger bones. The handoff’s thumb assertion rejected them even though their body animations worked. All five now pass the street loader with their original rigs.',
      'One runner drifted into cover during a lap. Keeping the movement request level on the flat paving cleared the route.',
    ],
    links: [],
    thread: [{ text: `Ten runners share the Lapa court. Start with the SPAS-12 shotgun, try the city’s guns on 1 and 2, or hold fire with the Batuque Minigun on 5. ${site}/gyms/combat/` }],
  },
  {
    id: 'rio-cast-body-damage',
    date: '2026-11-25',
    status: 'draft',
    order: 9,
    topic: 'Gym · Combat',
    title: 'Davi and Lia enter the shooting gym',
    hook: 'The original Rio cast now takes the court: Davi in linen and Lia in garage workwear. Their clothed bodies share the workshop’s cut geometry.',
    play: { label: 'Open the shooting gym', href: '/gyms/combat/' },
    stack: ['three.js', 'Rapier', 'Meshopt'],
    how: [
      'The Cast selector chooses either character or an alternating group of opponents. Shots leave surface wounds; repeated damage separates body joints and clothing together. Torso separation releases the fitted organs. Enter restores the court.',
      'Both characters passed browser checks on WebGPU and WebGL 2, including independent damage to multiple opponents and reset after disconnect. The workshop also exercises the full tool suite and finite circulation.',
    ],
    broke: [
      'The imported workshop used an older Rapier inertia API. Its new human rigs exposed that mismatch during play, so the controller now reads the installed engine’s inverse tensor directly.',
      'A dangling edge in Davi’s elbow contour prevented its cap. Removing seam spurs before tracing closed rings preserves the body’s measured cut boundary.',
      'Workshop shots now pick the posed skin and retain the hit triangle’s bind coordinates. This fixes missed wounds at blended joints on the new cast.',
      'Every hit dropped a frame: the wound ray skinned all 43,000 triangles on the CPU and copied the body’s vertex buffers. Casting in bind space and sharing the buffers cut a hit from 17–27 ms to 5–8 ms.',
      'Simultaneous cuts still cause frame spikes. The performance panel records this workload; these checks do not establish performance on Windows hardware.',
    ],
    links: [{ label: 'Body destruction workshop', href: '/gyms/combat/workshop/' }],
    thread: [{ text: `Davi and Lia are in the Rio shooting gym, with persistent wounds, body cuts and a full reset. Pick the cast in the drill panel or open the workshop to test the tools. ${site}/gyms/combat/` }],
  },
  {
    id: 'combat-frame-pacing',
    date: '2026-11-24',
    status: 'draft',
    order: 8,
    topic: 'Gym · Combat',
    title: 'Measuring the combat gym’s stutter',
    hook: 'Players reported choppy movement on Windows and lower-end PCs. The combat gym now shows where each frame spends its time and sends anonymous performance summaries during play when automatic reports are enabled.',
    play: { label: 'Play the combat gym', href: '/gyms/combat/' },
    stack: ['three.js', 'Rapier', 'Cloudflare Workers'],
    how: [
      'The top-left panel charts frame timing, main-thread work and GPU render passes where supported. Auto starts with one scene pass and smaller shadows, then switches to Low when slow frames persist.',
      'The opening notice explains automatic reporting and how to turn it off. To send a sample right after a stutter, press Esc and click Send report now.',
      'Chrome on our development Mac measured 16.8 ms at the 95th percentile both online and disconnected. The local Worker accepted reports from both WebGPU and WebGL 2.',
    ],
    broke: [
      'Long frames could exceed the simulation’s catch-up cap and make the eye-height spring oscillate. The spring now takes smaller steps and the simulation completes all six ticks of a 100 ms frame.',
    ],
    links: [{ label: 'Open the combat gym', href: '/gyms/combat/' }],
    thread: [
      { text: `The DegenCity Rio combat gym now shows frame pacing, CPU and GPU timings, and dropped simulation time. Open the top-left panel with H and try Low graphics if your machine struggles. ${site}/gyms/combat/` },
    ],
  },
  {
    id: 'driving-gym-is-playable',
    date: '2026-11-19',
    status: 'published',
    order: 7,
    topic: 'Gym · Driving',
    title: 'Five cars, three rivals and a street that breaks',
    hook: 'Our driving gym is playable in the browser. Checkpoint street races on a Rio circuit, traffic and furniture that turn physical when you hit them, and a passenger who shoots out tyres on one key.',
    video: { file: 'driving-race.mp4', poster: 'driving-race.jpg', alt: 'Four low, glossy cars with neon underglow leave the grid on a beachfront avenue, pass a glowing checkpoint and brake into a tight city corner while a passenger leans out and fires at a rival', caption: 'A race start with the rival driver at the player’s wheel, captured frame by frame at 60 fps on WebGPU. Silent capture.' },
    play: { label: 'Play the driving gym', href: '/gyms/driving/' },
    stack: ['three.js WebGPU', 'Rapier', 'Blender', 'Claude Code'],
    how: [
      'Each car is a Rapier rigid body on four suspension rays at a fixed 120 Hz. Tyre forces act at each wheel, so the body that corners is the same one that rams, jumps the crest and lands.',
      'Cars fall at 2.2 times gravity and everything else at one. They stay planted and land hard, while lamps, tables and people hang in the air a little longer.',
      'Street furniture, walkers, motorcycles and traffic cost almost nothing until a race car is about to touch them. Then they become physical bodies carrying the car’s momentum. A slow car is stopped by a lamp. A fast one folds it.',
      'Press X and the passenger picks the nearest rival, leans out and fires a burst at a tyre. Range, closing speed and your own cornering spoil the aim. A flat loses grip, drags, pulls to its side and sparks on the rim. Rivals shoot back.',
      'Races run on ordered checkpoint gates in three modes: laps, a sprint, and checkpoints against a clock that each gate extends. Three rivals drive the same car model from the racing line and steer around traffic.',
      'The simulation runs without a renderer, so a headless check replays an input trace exactly and races a full two-lap event. On our development Mac the page holds 60 fps on WebGPU (16.7 ms median and 95th-percentile frames).',
    ],
    broke: [
      'Rivals drove into gaps between buildings and wedged inside them. Frontages were placed on rounded road stations, which left openings a car fits through.',
      'Passengers flattened every tyre in the field within 40 seconds and nobody finished. Wider aim error, one tyre per burst and flats that hold air again after 25 seconds fixed the race.',
      'Two cars came out of model conversion squashed. Cached bounding boxes went stale after an in-place mesh edit, so the scale was measured from the wrong shape.',
      'The first link we shared opened the main game. Without its trailing slash the gym address fell through to the game page.',
    ],
    links: [
      { label: 'Play the driving gym', href: '/gyms/driving/' },
      { label: 'Play the combat gym', href: '/gyms/combat/' },
      { label: 'Handling and rival driver reference: Claude-for-speed', href: 'https://github.com/Madni-Aghadi/Claude-for-speed' },
    ],
    thread: [
      { text: `Our DegenCity Rio driving gym is playable in the browser: five cars, three rivals, one Rio street circuit. Checkpoint races, traffic and furniture that turn physical when hit, and a passenger who shoots out tyres. Play it: ${site}/gyms/driving/ #opengamejam @opengameio`, media: 'driving-race.mp4' },
      { text: `Each car is a Rapier rigid body on four suspension rays at 120 Hz. Cars fall at 2.2 times gravity and land hard. Lamps, tables and walkers stay cheap until a car is about to touch them, then become real bodies with its momentum. Built on @threejs WebGPU and @dimforge Rapier.`, media: 'driving-chaos.mp4' },
      { text: `Press X and your passenger picks the nearest rival, leans out and goes for a tyre. A flat loses grip, drags, pulls to its side and sparks on the rim. Rivals shoot back, so watch your mirrors. Built with @claudeai in the loop.` },
    ],
  },
  {
    id: 'combat-gym-is-playable',
    date: '2026-11-19',
    status: 'published',
    order: 1,
    topic: 'Gym · Combat',
    title: 'One court, one sidearm, one opponent',
    hook: 'Our combat gym is playable in the browser. Cover that stops rounds, a body you can see when you look down, and a defeat that hands over from animation to physics.',
    video: { file: 'combat-route.mp4', poster: 'combat-route.jpg', alt: 'First-person run through the court: sprint to a low wall, crouch, defeat the opponent, then climb the stair, cross the ramp and enter the storeroom', caption: 'The scripted route, captured frame by frame at 60 fps on WebGPU. Silent capture.' },
    play: { label: 'Play the combat gym', href: '/gyms/combat/' },
    stack: ['three.js WebGPU', 'Rapier', 'TSL post', 'Claude Code'],
    how: [
      'One Rapier scene at a fixed 60 Hz owns movement, cover, shot rays and the 11 hit-zone bodies that follow the opponent’s skeleton. When a wall stops the capsule, it also stops the round.',
      'Quake-style acceleration and friction, coyote time, a stair step-up that eases the camera instead of snapping it, and sprint, crouch and aim speeds you can feel.',
      'Recoil moves your real aim and returns fully after a single tap. Longer strings keep part of the climb. A wrist spring peaks about 60 ms after the shot.',
      'The arms and pistol render at one fifth of life size in front of the camera, so they keep their framing and can never reach into a wall.',
      'Your own body stays visible below the collarbones when you look down. A shader height mask hides the head and shoulders, and the shadow pass still casts the whole body.',
      'The same scripted route replays from a fixed seed for regression. On our development Mac it holds 60 fps on WebGPU (16.7 ms median and 95th-percentile frames).',
    ],
    broke: [
      'The opponent first held the pistol backwards. The model’s barrel points along −Z, and we had seated it along +Z.',
      'Walking up the plank ramp slowed to a crawl. A constant downward “ground stick” velocity was fighting the character controller’s slope handling.',
      'The controller’s autostep missed the 32 cm stair treads. A blocked step now retries as up, across and down.',
    ],
    links: [
      { label: 'Play the combat gym', href: '/gyms/combat/' },
      { label: 'Asset credits (in the gym)', href: '/gyms/combat/' },
    ],
    thread: [
      { text: `Our combat gym for DegenCity Rio is playable in the browser: one Rio court, one sidearm, one opponent. Cover that stops rounds, a body you can see when you look down, deaths that hand over from animation to physics. Play it: ${site}/gyms/combat/ #opengamejam @opengameio`, media: 'combat-route.mp4' },
      { text: `Everything runs in one Rapier scene at a fixed 60 Hz: movement, cover, shot rays and 11 hit-zone bodies that follow the skeleton. If a wall stops your capsule, it stops the round too. Built on @threejs WebGPU and @dimforge Rapier.`, media: 'combat-shoulder.mp4' },
      { text: `Feel comes from small, bounded layers: recoil that moves your real aim and fully returns after a single tap, a wrist spring that peaks ~60 ms after the shot, sprint FOV, landing dip and stride bob, and arms drawn at 1/5 scale so they never clip into walls.` },
      { text: `A defeat blends 0.24 s of authored fall into a ragdoll with limited knees, hips, spine and neck, caps its speed, then freezes it once it's still. Shoot the body again and the round is logged as spent. It can't fall twice or score twice.`, media: 'combat-death.mp4' },
    ],
  },
  {
    id: 'claude-code-builds-and-checks-the-gym',
    date: '2026-11-19',
    status: 'published',
    order: 2,
    topic: 'AI workflow',
    title: 'The agent that reads its own screenshots',
    hook: 'Claude Code wrote the combat gym, then played it in Chrome on a real GPU and looked at what it captured. Most of the fixes started with a screenshot.',
    image: { file: 'combat-qa-sheet.jpg', alt: 'Six QA captures: first person, looking down at the body, shoulder aim, a round blocked by cover, the physics fall and the downed player', caption: 'Captures from one automated browser check on WebGPU.' },
    play: { label: 'Play the result', href: '/gyms/combat/' },
    stack: ['Claude Code', 'Playwright', 'Chrome WebGPU', 'Node test'],
    how: [
      'A headless Node check drives the Rapier simulation directly. It covers walk and sprint speeds, the jump apex, stair, ramp, kerb and doorway, a miss, a round blocked by cover, a hit, a defeat, the settle, the retry and a deterministic replay.',
      'A browser check opens the built gym in Chrome on the machine’s GPU, plays the scripted route at normal speed and in slow motion, takes screenshots of each state and records frame times.',
      'The agent reviews those screenshots like a playtester. When something looks wrong it isolates the cause, sometimes with a ten-line physics experiment, then reruns both checks.',
      'For the gym we studied the Ironline browser FPS: its design notes for tuning numbers and its QA practice. We used its prepared CC0 and CC BY assets with credit and wrote our own code.',
    ],
    broke: [
      'A defeated body folded in half. The hips and spine were free ball joints, so they had no human limit. They are now hinges with forward and backward ranges.',
      'Before testing joint limits in the full rig, the agent built a two-body Rapier scene to confirm which way the hinge limits turn.',
      'The first video capture held the “Court clear” prompt on screen for the whole route. It now fades after three seconds.',
    ],
    links: [
      { label: 'Ironline, the reference project', href: 'https://github.com/cktang88/3d-fps' },
      { label: 'Play the combat gym', href: '/gyms/combat/' },
    ],
    thread: [
      { text: `How we're building DegenCity Rio: @claudeai Claude Code writes a system, then plays it in Chrome on a real GPU and reads its own screenshots. Our combat gym went from an empty folder to a playable court in one session. ${site}/gyms/combat/ #opengamejam`, media: 'combat-qa-sheet.jpg' },
      { text: `The loop: a headless physics test (stairs, ramp, shots, death, retry, determinism), then a WebGPU browser run that plays a scripted route, captures each state and logs frame times. Then the agent looks at the captures and fixes what looks wrong.` },
      { text: `What the screenshots caught: the opponent holding the pistol backwards, a death that folded the body in half (free joints at hips and spine), and a player crawling up a ramp (a ground-stick velocity fighting the controller).` },
      { text: `We studied the Ironline browser FPS for tuning numbers and QA practice, and credit every asset we borrowed. These are stand-ins; our own models will be built to the specs these drills set. github.com/cktang88/3d-fps` },
    ],
  },
  {
    id: 'rio-from-openstreetmap',
    date: '2026-11-19',
    status: 'published',
    order: 3,
    topic: 'World · OpenStreetMap',
    title: 'Rio, compiled from OpenStreetMap',
    hook: 'A 9.3 km square of Rio de Janeiro, rotated to hold the whole Copacabana arc, compiled from OpenStreetMap into streets, coast and six districts you can walk or drive.',
    image: { file: 'rio-overview.jpg', alt: 'Map of Rio de Janeiro with Copacabana, Corcovado and the waterfront toward Santos Dumont', caption: 'The planning square over Rio.' },
    play: { label: 'Explore the city', href: '/play/' },
    stack: ['OpenStreetMap', 'Python compilers', 'three.js WebGPU', 'Rio open data'],
    how: [
      'The square is turned 46° from east so the beach arc from Forte de Copacabana to Leme and the Santos Dumont peninsula fit in one frame. OSM ways connect Lapa, Santa Teresa, Santa Marta, Copacabana, Marina da Glória and Santos Dumont.',
      'Our Python compilers turn OSM roads, land cover and coastline into paved junctions, sidewalks, footprints, terrain and a bay. The car drives on the same triangles you see on screen.',
      'Where OSM has no building height, Rio’s municipal roof survey filled 175 of the 179 gaps in Copacabana.',
      'Every production build re-checks the baked roads, tile joins, coastline, street-facing façades, pedestrian paths and 30 drives between district parking places.',
      'On WebGPU the ocean runs four 256-point FFT cascades and a moving shore simulation, shaped by a distance field baked from the mapped coastline.',
    ],
    broke: [
      'The generator first placed an ordinary building where the Lapa aqueduct stands. The arches are now reserved before anything else is placed, and a check traces all 39 passages between the piers.',
      'At Marina da Glória the paving and the water followed different lines and left a gap. Terrain, seawall and water now share one shoreline, checked at 1,427 points.',
      'Upper-floor windows still repeat along the longer Copacabana blocks.',
    ],
    links: [
      { label: 'Explore the city', href: '/play/' },
      { label: 'Walking under the Lapa arches', href: '/devblog/walking-under-the-lapa-arches/' },
      { label: 'OpenStreetMap copyright', href: 'https://www.openstreetmap.org/copyright' },
    ],
    thread: [
      { text: `DegenCity Rio is built on @openstreetmap: a 9.3 km square of Rio, turned 46° to hold the whole Copacabana arc, compiled into streets, coast and six districts you can walk or drive in the browser. ${site}/play/ #opengamejam`, media: 'rio-overview.jpg' },
      { text: `OSM gives us the network. The game needs more. Where a building has no height, Rio's municipal roof survey filled 175 of 179 gaps in Copacabana. Every build re-checks road joins, the coastline and 30 drives between districts.`, media: 'atlantica-street.jpg' },
      { text: `The first generator put a building where the Lapa aqueduct stands. Now the arches are reserved before anything else is placed, and a build check traces all 39 passages between the piers.`, media: 'lapa-arches.jpg' },
      { text: `The ocean runs on @threejs WebGPU: four 256-point FFT cascades plus a moving shore simulation, shaped by a distance field baked from the mapped coastline.` },
    ],
  },
  {
    id: 'from-animation-to-physics',
    date: '2026-11-19',
    status: 'published',
    order: 4,
    topic: 'Gym · Animation',
    title: 'From animation to physics in a quarter second',
    hook: 'A defeat in the combat gym starts as an authored fall and finishes as a ragdoll that has to settle next to the wall without hovering, clipping or getting up.',
    video: { file: 'combat-death.mp4', poster: 'combat-death.jpg', alt: 'Seen from behind a low wall: three rounds strike the opponent, who buckles and falls back in slow motion and settles on the paving', caption: 'Three rounds, then the fall at 0.3× speed. Silent capture.' },
    play: { label: 'Try it yourself', href: '/gyms/combat/' },
    stack: ['Rapier joints', 'three.js skinning', 'Quaternius UAL'],
    how: [
      'While the opponent is alive, 11 kinematic bodies follow its bones every step. Shots hit those bodies, so the zone you aim at is the zone you hit.',
      'A lethal hit plays 0.24 s of the authored death clip, then turns the same bodies dynamic, inheriting the speed the animation gave each limb, plus a push from the round.',
      'Knees and elbows bend one way. Hips, spine and neck hinge forward and back within human ranges. Speeds are capped while it falls, and the body freezes after 0.4 s of rest or 5 s at most.',
      'A round into a settled body is logged as spent. It can’t restart the fall or count as a second defeat.',
    ],
    broke: [
      'With free joints at the hips and spine, the first falls folded the torso over the legs.',
      'The handover blend is a tuning slider in the gym (0–0.8 s). We are still choosing the default by eye.',
    ],
    links: [{ label: 'Play the combat gym', href: '/gyms/combat/' }],
    thread: [
      { text: `A defeat in our combat gym starts as an authored fall and hands over to physics 0.24 s later. The settle has to land beside the wall without hovering, clipping or getting back up. Slow motion, built with @dimforge Rapier and @threejs. ${site}/gyms/combat/ #opengamejam`, media: 'combat-death.mp4' },
      { text: `While alive, 11 kinematic bodies follow the bones, so the zone you aim at is the zone you hit. At death they turn dynamic and inherit each limb's animated speed. Knees, hips, spine and neck get hinge limits, and the body freezes once it's still.` },
    ],
  },
  {
    id: 'gyms-you-can-play',
    date: '2026-11-19',
    status: 'published',
    order: 5,
    topic: 'Gyms',
    title: 'Small rooms, one question each',
    hook: 'Before DegenCity Rio is one game, it is a set of playable rooms. Each gym tests one thing and resets with a key press.',
    image: { file: 'effects-preview.jpg', alt: 'The sightseeing helicopter hovering over the effects court', caption: 'Explosions lab · helicopter test.' },
    play: { label: 'Open the gyms', href: '/review/#gym' },
    stack: ['three.js WebGPU', 'Rapier', 'Vite'],
    how: [
      'Combat / Movement: cover, shots, hit reactions, defeat and retry.',
      'Marina: two buoy gates, then come alongside the party yacht under three knots.',
      'Explosions: replay a grenade, a hatchback wreck or a helicopter impact in slow motion.',
      'Cash Only: take R$18,000 and choose an exit on foot or by car under two levels of pressure.',
      'The approach follows Robin-Yann Storm’s talk on gyms, zoos and museums: playable rooms for mechanics, galleries for assets, curated exhibits for design.',
    ],
    broke: [
      'The early Systems room and the city each grew their own movement and driving code. The next milestone joins them so tuning in a gym is tuning in the game.',
    ],
    links: [
      { label: 'Open the gyms', href: '/review/#gym' },
      { label: 'Gyms, zoos and museums (talk)', href: 'https://rystorm.com/blog/gyms-zoos-museums-your-documentation-should-be-in-game' },
    ],
    thread: [
      { text: `Before DegenCity Rio is one game, it's a set of small playable rooms. Each one tests one thing and resets with a key press: combat, docking at a party yacht, explosions, a cash grab escape. All in the browser on @threejs: ${site}/review/#gym #opengamejam`, media: 'effects-preview.jpg' },
      { text: `The idea comes from Robin-Yann Storm's talk on gyms, zoos and museums: rooms for mechanics, galleries for assets, exhibits for design. Ours ship, so anyone can try the build we're judging. rystorm.com/blog/gyms-zoos-museums-your-documentation-should-be-in-game` },
    ],
  },
  {
    id: 'what-we-have-not-solved',
    date: '2026-11-19',
    status: 'published',
    order: 6,
    topic: 'Open problems',
    title: 'What we haven’t solved yet',
    hook: 'A running list of problems we know about. If you’ve solved one in three.js, we’d like to hear how.',
    image: { file: 'atlantica-street.jpg', alt: 'Traffic follows Avenida Atlântica between apartment fronts, a planted median and the beach promenade', caption: 'Avenida Atlântica, where the window repetition shows.' },
    play: { label: 'See for yourself', href: '/play/' },
    stack: ['three.js WebGPU', 'Rapier', 'OpenStreetMap'],
    how: [
      'The gym and the city run separate movement code. One controller for both is next.',
      'Upper-floor windows repeat along the longer Copacabana blocks.',
      'In first person your own shadow doesn’t show on the ground yet, although it does from other cameras.',
      'Gait speeds for the in-place animation clips are set by eye. Measuring them from the feet gave unstable numbers.',
      'Our frame-by-frame captures are silent. The gym has layered gunshots, footsteps and ringing casings in the browser, but the capture doesn’t record audio yet.',
    ],
    broke: [],
    links: [{ label: 'Explore the city', href: '/play/' }],
    thread: [
      { text: `Things we haven't solved yet in DegenCity Rio, in public. If you've cracked any of these in @threejs, tell us how. 🧵 #opengamejam`, media: 'atlantica-street.jpg' },
      { text: `1. Our combat gym and the city run separate movement code. Next: one controller for both, so tuning in the gym is tuning in the game.` },
      { text: `2. Upper-floor windows repeat along the longer Copacabana blocks. The street level holds up. Floors three to twelve don't yet.` },
      { text: `3. In first person, your own shadow doesn't reach the ground, though it shows from other cameras. The body is masked above the collarbones and the shadow pass should keep it whole.` },
      { text: `4. Our gameplay clips are silent. The gym has layered gunshots, footsteps and casings, but our 60 fps frame-by-frame capture doesn't record audio yet.` },
    ],
  },
  {
    id: 'the-crowd-answers-back',
    date: '2026-11-27',
    status: 'published',
    order: 11,
    topic: 'Chaos',
    title: 'The crowd answers back',
    hook: 'Until now a gunshot sent every walker running in a straight line. Now a shot puts the whole street flat, and when it goes quiet each one gets up and reacts in its own way. Some sprint off, some take cover and some film. Point a gun at someone and they put their hands up.',
    image: { file: 'crowd-reactions.jpg', alt: 'Three people on Avenida Atlântica: a woman with her hands raised, a man kneeling with his hands on his head, and a man in black holding a phone to his face', caption: 'Hands up, cowering and filming, posed over each character’s own idle clip.' },
    play: { label: 'Turn Chaos on and fire a shot', href: '/play/' },
    stack: ['three.js WebGPU', 'Rapier'],
    how: [
      'A shot, a blast, a fast car, a body on the ground and a raised gun are all the same kind of event: a threat with a position and a reach. Each walker answers it according to a temperament fixed by its seed.',
      'Runners spread the panic to the people they pass, more weakly each time it is passed on, so it dies out. A fast car sends people sideways off its line instead of along it.',
      'Gunfire, hit or only heard, puts every walker within 48 m on the ground in a fraction of a second. Each further shot keeps them down. Two and a half to four seconds after the last one they get up and sprint at about 5.5 m/s. About half crawl away first.',
      'People taking cover crouch behind the nearest stall, bin, bench, car or wall on the far side from the threat. Seeing a drawn gun or a body on the ground makes some cower.',
      'Every frightened walker leaves a trail of points as it moves. Once things calm down it walks the trail back to its route, so it never takes a straight line through a building.',
    ],
    broke: [
      'The first gate run found a walker standing inside a planter in Lapa. Its route ran straight through the bed. Calm walkers near the player now check the ground ahead and turn back. A fleeing walker also checks where its next step lands, as well as the ground ahead.',
      'That ground check first ran for every walker in the city and took 0.6 ms of every frame. Now it only runs within 90 m of the player, and its cost dropped out of the profile.',
      'Review found that a fast car froze the people it was meant to scatter. The car re-sends its threat every frame, and each repeat restarted the startled beat, so walkers stood in its path until it had passed. A startled walker now finishes its beat and then reacts to the latest threat.',
    ],
    links: [{ label: 'Explore the city', href: '/play/' }],
    thread: [
      { text: `Fire a shot on Copacabana now and the whole street hits the deck. When it goes quiet they get up and choose: sprint away, crouch behind a car or a kiosk, or stop and film. Point a gun at someone and they put their hands up. ${site}/devblog/the-crowd-answers-back/ #opengamejam`, media: 'crowd-reactions.jpg' },
    ],
  },  {
    id: 'the-police-fight-back',
    date: '2026-11-27',
    status: 'published',
    order: 12,
    topic: 'Chaos',
    title: 'The police fight back',
    hook: 'Turn Chaos on and the police come with tactics. Officers run to cover behind their cars and come up to fire. Crews move up one at a time. At five stars a SWAT stack and a tank arrive, and the tank brings soldiers.',
    image: { file: 'chaos-tank.jpg', alt: 'First-person view on Avenida Atlântica at five stars: a green tank with its long gun across the road, a yellow taxi to its left and a red sports car to its right, apartment blocks behind', caption: 'Five stars on Avenida Atlântica, and the tank is here.' },
    play: { label: 'Turn Chaos on and fire a shot', href: '/play/' },
    stack: ['three.js WebGPU', 'Rapier', 'Mixamo'],
    how: [
      'Officers and soldiers carry a carbine in both hands and play Mixamo rifle clips for aiming, firing, running, walking, kneeling and cover.',
      'Each officer runs to the nearest vehicle, crouches on the side away from you and comes up to fire. Caught in the open, an officer kneels. A shot near officers in cover sends them down for a moment.',
      'In Chaos mode, or once they lose sight of you, a crew advances one member at a time while the others cover. The armoured unit is a four-strong SWAT crew that moves as a stack behind its leader and fans out when it arrives. The tank brings four soldiers who hold behind it.',
      'Shoot an officer down and the others call for backup. Heat goes up and another patrol car joins for 45 seconds, plus an armoured unit from three stars.',
    ],
    broke: [
      'The check runs five stars for a minute with the player kept alive and counts what the officers do. It saw 86 samples in cover, 73 firing, 55 aiming and 34 running, with four soldiers out of the tank. Shooting one officer took the response from 9 units to 11.',
      'Still to do: roadblocks, a helicopter spotlight and sniper, and a survival leaderboard.',
    ],
    links: [{ label: 'Play the city', href: '/play/' }],
    thread: [
      { text: `The police in DegenCity Rio fight back now. Officers run to cover behind their cars and come up to fire, crews move up one at a time, and at five stars a SWAT stack and a tank roll onto Avenida Atlântica. How it works: ${site}/devblog/the-police-fight-back/ #opengamejam`, media: 'chaos-tank.jpg' },
      { text: `Shoot an officer and the rest call for backup: more heat and another patrol car for 45 seconds. Our check holds five stars for a minute and counts stances. Last run: 86 in cover, 73 firing, 4 soldiers out of the tank.` },
    ],
  },
  {
    id: 'swim-off-copacabana',
    date: '2026-11-27',
    status: 'published',
    order: 13,
    topic: 'World · Beach',
    title: 'Swim off Copacabana',
    hook: 'The beach has people on it now and the sea has a floor. Swim out past the breakers, look down and dive. Sunbathers lie on towels, others sit in folding chairs, and swimmers float in the water.',
    image: { file: 'under-copacabana.jpg', alt: 'Underwater view off Copacabana: sunlit sand ripples with moving caustics, deep blue water above, particles drifting', caption: 'Four metres down off Copacabana with advanced water on. Caustics and drifting particles come from the coastal water renderer.' },
    play: { label: 'Swim off Copacabana', href: '/play/' },
    stack: ['three.js WebGPU', 'Mixamo'],
    how: [
      'Past chest depth you swim. W follows your view, so look down and swim to dive. Space rises, C dives, and when you let go buoyancy carries you back up to the moving surface.',
      'A 9 m grid around the player decides from a hash who is in each cell. Sunbathers lie on towels, sit in folding beach chairs, swim to and fro or tread water. Everyone is in the same place each time you pass.',
      'Each swimmer rides its own swell with a slow bob and roll, and nobody floats above the water any more.',
      'A Graphics button (or G) opens live quality settings: resolution up to your screen’s, internal render scale, temporal anti-aliasing response, ambient occlusion, bloom, how many people get the full rigged model, and texture sharpness. Advanced water is a checkbox there too.',
    ],
    broke: [
      'Swimmers floated 30 cm above the sea. The swim clip keeps the hips about 65 cm up, and the people were placed as if it did not.',
      'Seated beachgoers sat on air over a towel. The sitting clips hold the hips at chair height, so they now get a chair.',
      'Deep water held you at one height and C sank you to one depth, so you could not really swim under. Now you can.',
      'The people models still ship at a reduced level of detail with 512 px textures, so close up they look soft. That needs a new cast export, not a settings change.',
    ],
    links: [{ label: 'Play the city', href: '/play/' }],
    thread: [
      { text: `You can swim under the sea off Copacabana now. Swim out past the breakers, look down and dive. Space takes you up, and if you let go you float back to the surface. ${site}/devblog/swim-off-copacabana/ #opengamejam`, media: 'under-copacabana.jpg' },
      { text: `The sand has people on it too. Sunbathers lie on towels, others sit in folding chairs, and swimmers ride their own swell past the surf. Turn on advanced water in the new Graphics panel (G) for the breakers.`, media: 'copacabana-surf.jpg' },
    ],
  },
  {
    id: 'play-together-no-account',
    date: '2026-11-27',
    status: 'published',
    order: 14,
    topic: 'Online',
    title: 'Play together, no account',
    hook: 'Open the game twice, or send the link to a friend, and you are in the same Rio. There is no sign-up and no code. If your network drops, the game keeps going on its own and rejoins when it comes back.',
    image: { file: 'online-room.jpg', alt: 'First-person view on Copacabana: a second player, a woman in a gold outfit, stands by a red sports car; a notice reads Jogador entrou · 2 na sala', caption: 'Two windows, one room. The notice says a player joined and there are two in the room.' },
    play: { label: 'Play the city', href: '/play/' },
    stack: ['three.js WebGPU', 'Cloudflare Durable Objects'],
    how: [
      'Each public room is one Cloudflare Durable Object that relays positions and shots between up to 16 players. It stores nothing and sleeps between messages. The local dev server runs the same relay.',
      'Players in a room see each other and each other’s shots, and the crowd near each of them reacts to those shots.',
      'Add ?room= with a name to the address to pick a room. ?solo stays offline. With no network at all it is the same single-player game it always was.',
      'Rooms keep nothing. There are no accounts and no personal details, and nothing survives after the room empties.',
    ],
    broke: [
      'When the network went, the socket hung open, so the game waited instead of carrying on. It now drops the socket at once, plays on solo and rejoins when the network is back.',
    ],
    links: [{ label: 'Play the city', href: '/play/' }],
    thread: [
      { text: `DegenCity Rio has online play with no account. Open the game, share the link, and you are in the same Copacabana. You see each other, you hear each other's shots, and the crowd reacts to both. ${site}/devblog/play-together-no-account/ #opengamejam`, media: 'online-room.jpg' },
      { text: `Each public room is one Cloudflare Durable Object relaying positions and shots. Lose your network and the game carries on solo, then rejoins when it is back. No sign-up, no codes, nothing kept.` },
    ],
  },
  {
    id: 'two-thousand-people',
    date: '2026-11-27',
    status: 'published',
    order: 15,
    topic: 'Tech · Crowds',
    title: 'Drawing 2,000 people in under 3 ms',
    hook: 'A beach and a promenade need far more people than a street. We measured three ways to draw a crowd at 500, 2,000 and 5,000 people. Instanced skinning drew 2,000 in 2.74 ms of GPU time, inside our 3 ms budget.',
    image: { file: 'copacabana-surf.jpg', alt: 'Copacabana beach from the sand: breakers rolling in, swimmers in the surf and a woman in a folding chair', caption: 'The beach today. The crowd test is the groundwork for filling it.' },
    stack: ['three.js WebGPU'],
    how: [
      'We compared three methods on one street skin and its walk: posed meshes, a vertex animation texture, and instanced skinning, where the bones live in a texture and one draw call skins every copy.',
      'Instanced skinning won for the middle and far distances. Close people keep their full rigs so they can react, ragdoll and take wounds.',
      'The spike runs on WebGPU and WebGL 2 with no page errors. The test room is in the review build.',
    ],
    broke: [
      'Our GPU was shared with other work during the first runs, which gave 2.79 ms and then 1.54 ms. The clean run after the merge, with nothing else running, gave 2.74 ms.',
      'Next we wire the chosen method into the live city, starting with the beach and the promenade.',
    ],
    links: [{ label: 'Play the city', href: '/play/' }],
    thread: [
      { text: `How many people can a browser draw on a Rio beach? We measured three methods. Instanced skinning drew 2,000 animated people in 2.74 ms of GPU time on WebGPU, inside our 3 ms budget. Next we fill Copacabana with them. ${site}/devblog/two-thousand-people/ #opengamejam`, media: 'copacabana-surf.jpg' },
    ],
  },
  {
    id: 'eight-days-in-rio',
    date: '2026-11-27',
    status: 'published',
    order: 16,
    topic: 'Recap',
    title: 'Eight days in Rio',
    hook: 'Since the gyms opened on 19 November the city has grown teeth. Chaos mode, a crowd that reacts, police with tactics, a beach you can swim off and online rooms with no account. Here is what changed.',
    image: { file: 'city-look-dusk.jpg', alt: 'Copacabana apartment blocks at dusk with lit windows scattered across their facades', caption: 'Every window has its own tint, blinds and evening light.' },
    play: { label: 'Play the city', href: '/play/' },
    stack: ['three.js WebGPU', 'Rapier', 'Mixamo', 'Cloudflare', 'Claude Code'],
    how: [
      'Chaos mode: stars with teeth and a survival clock. The police take cover, advance and bring a SWAT stack and a tank.',
      'The crowd: a shot puts the street flat, then each person sprints, hides or films by temperament. Drivers abandon their cars. People flinch and limp when hit.',
      'The city look: every window has its own tint, blinds and lit rooms at dusk. Walls weather and the coast has a humid haze.',
      'The beach: sunbathers, beach chairs, swimmers, and a sea you can dive into.',
      'Online: public rooms with no account, solo when offline.',
    ],
    broke: [
      'We still run every change through browser checks in headless Chrome. Some pass on a quiet machine and fail when other work holds the GPU, and we note which in the game plan.',
    ],
    links: [{ label: 'Play the city', href: '/play/' }],
    thread: [
      { text: `Eight days of DegenCity Rio since our gyms opened: Chaos mode, a crowd that hits the deck and makes its own choices, police with cover and a tank, a beach you can swim off, and online rooms with no account. The full story: ${site}/devblog/eight-days-in-rio/ #opengamejam`, media: 'city-look-dusk.jpg' },
      { text: `Built on @threejs WebGPU and @dimforge Rapier, with @claudeai writing and checking the code in headless Chrome. A thread on each piece is coming this week.` },
    ],
  },
]
