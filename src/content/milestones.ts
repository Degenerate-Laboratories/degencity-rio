interface Milestone {
  id: string
  date: string
  title: string
  topic: string
  legacyMilestone?: true
  excerpt: string
  cover: { file: string; alt: string; caption: string }
  captures: { file: string; alt: string; caption: string }[]
  sections: { heading: string; paragraphs: string[] }[]
  links: { label: string; href: string }[]
}

export const milestones: Milestone[] = [
  {
    id: 'windows-that-light-up',
    date: '2026-11-26',
    title: 'Windows that light up',
    topic: 'World building',
    excerpt: 'Every window on a street repeated the same photographed room, the city went dark at dusk and the far blocks popped in as you drove. Windows now differ, a third of them light up after sunset, the haze sits along the coast and the near city dissolves in.',
    cover: { file: 'city-look-dusk.jpg', alt: 'Apartment blocks along Avenida Atlântica after sunset, with scattered warm and cool lit windows and the beach on the right', caption: 'Gameplay capture at 18:40 on Avenida Atlântica.' },
    captures: [
      { file: 'city-look-haze.jpg', alt: 'The city seen from 400 m over Lapa, with Santa Teresa’s hill and the Tijuca range fading into a pale haze', caption: 'Gameplay capture from 420 m over Lapa at 16:00.' },
    ],
    sections: [
      { heading: 'One room per window', paragraphs: [
        'A façade tile is one storey of a two-window bay, so the wall already counts windows. Each building now starts at its own bay, and a hash of each window’s column and storey picks its glass tint, a blind, how much sky it reflects and whether the room is lit after dark. Walls get a tint from their building, grime over the first two metres and streaks under the sills, and they darken in the rain.',
      ] },
      { heading: 'Haze that thins with height', paragraphs: [
        'Plain distance fog greyed out the view from the hills as much as the street. The haze now lies along the shore and thins every 260 m up, and it takes the sun’s colour toward the sun. We tried two softer tone curves as well; both washed out the blue sky and the sand, so we kept the existing one.',
      ] },
      { heading: 'No more popping blocks', paragraphs: [
        'When a city cell’s buildings finished loading they replaced the plain distant blocks in one frame. They now dissolve in over 0.9 s through a dither, with the distant blocks drawing exactly the pixels the new buildings leave. The frame probe passed before and after on the same machine.',
      ] },
    ],
    links: [],
  },
  {
    id: 'stars-a-helicopter-and-a-phone',
    date: '2026-11-19',
    title: 'Stars, a helicopter and a phone',
    topic: 'Gameplay',
    excerpt: 'The race car stopped dead on planted medians, the police circled at a distance and the HUD had little to show. We added a search you can escape, a helicopter with a door gun, a weapon wheel, a phone and a day that turns to night.',
    cover: { file: 'heat-officers.jpg', alt: 'A white patrol car has stopped on Avenida Atlântica and two officers stand beside it, three stars lit at top right', caption: 'Gameplay capture at three stars on Avenida Atlântica.' },
    captures: [
      { file: 'night-atlantica.jpg', alt: 'The red race car at night on the Copacabana promenade, tail lamps lit and neon under passing cars', caption: 'Gameplay capture at 22:00. The neon and lamp flares only come on after dark.' },
      { file: 'phone-home.jpg', alt: 'A phone on the right of the screen shows the time and four apps: contacts, map, weather and sound', caption: 'Gameplay capture of the phone, with a contact list that calls in favours.' },
    ],
    sections: [
      { heading: 'Hop the kerb', paragraphs: [
        'The car treated every planted median as a wall, because its solid test borrowed the walking rule. A median is now ground 18 cm up that the car climbs onto; only the tree in it stops you. Street furniture gives way at a crawl, and a car that is asked to move and cannot is lifted free after half a second. From the Copacabana start, a crawl in eight directions crossed the kerb, the promenade and the sand without sticking once.',
      ] },
      { heading: 'Lose them to lose the stars', paragraphs: [
        'Stars now only fall while nobody can see you, and responders drive to where you were last seen. The strip flashes while they search. A unit that circles without closing in is replaced from nearer by. From three stars a helicopter comes out, circles about 35 m up and fires bursts from a door gun. It can be shot down.',
      ] },
      { heading: 'Hear the street', paragraphs: [
        'The old engine was a single quiet tone. The car now uses the driving gym’s synthesised engine, turbo, wind, tyres and impacts. Responders have sirens, the helicopter has a rotor, other drivers honk when you hold them up, and people on the pavement shout through the browser’s own speech voice.',
      ] },
    ],
    links: [],
  },
  {
    id: 'walking-under-the-lapa-arches',
    date: '2026-11-19',
    title: 'Walking under the Lapa arches',
    topic: 'World building',
    excerpt: 'A building stood where the aqueduct belonged, and a gap opened between the quay and the water. Both looked plausible on a map. A walk through the city showed us where the generator had gone wrong.',
    cover: {
      file: 'lapa-arches.jpg',
      alt: 'A yellow tram crosses two tiers of white arches above pedestrians in the Lapa plaza',
      caption: 'Gameplay capture from the plaza at Arcos da Lapa.',
    },
    captures: [
      { file: 'atlantica-street.jpg', alt: 'Traffic follows Avenida Atlântica between apartment fronts, a planted median and the beach promenade', caption: 'Gameplay capture from Avenida Atlântica, looking along the beach.' },
      { file: 'gloria-berth.jpg', alt: 'A boarding ramp connects the promenade to a yacht in the marina', caption: 'Gameplay capture from the charter berth at Marina da Glória.' },
    ],
    sections: [
      { heading: 'Leave room under the tram', paragraphs: [
        'From the plaza, the old façade put windows where you should see the street through the arches. We reserved the aqueduct before placing ordinary buildings. Its piers now carry the tram across the square, and a build check traces all 39 passages between them to catch anything that fills one in.',
      ] },
      { heading: 'Give the quay one edge', paragraphs: [
        'At Marina da Glória, the paving ended on one line and the water began on another. We used one shoreline to shape the terrain, seawall and water, then moved the charter yacht to a berth with room for its hull. We checked the join at 1,427 points and walked from the promenade across both boarding ramps onto the yacht.',
      ] },
      { heading: 'Look down Avenida Atlântica', paragraphs: [
        'Too many buildings along the beach had the same silhouette. Rio’s municipal survey supplied 175 of the 179 missing heights in the Copacabana district. Shops and balconies now go on walls that face a street and have room for them. Upper-floor windows still repeat along the longer blocks.',
        'We also wanted the streets between landmarks to hold up from the driver’s seat. The hatchback now follows the same pavement you see on screen. In a test with ambient traffic switched off, it drove 5.25 km from Lapa to the marina without a recovery reverse.',
      ] },
    ],
    links: [{ label: 'Explore the city', href: '/play/' }],
  },
  {
    id: 'from-the-cash-court-to-the-marina',
    date: '2026-11-18',
    title: 'From the cash court to the marina',
    topic: 'Milestone',
    legacyMilestone: true,
    excerpt: 'The first development labs isolate two moments from Lia’s night. One tests the escape with R$18,000. The other tests how slowly a bowrider has to approach a party yacht.',
    cover: {
      file: 'marina-party.jpg',
      alt: 'Guests gather on a yacht at blue hour with the Rio skyline across the water',
      caption: 'Marina da Glória at blue hour · Yacht party concept art',
    },
    captures: [
      { file: 'systems-preview.jpg', alt: 'A third-person character and lookouts in the Copa test court', caption: 'Systems Gym · Third-person combat' },
      { file: 'yacht-preview.jpg', alt: 'The modeled yacht and four guests in the playable marina', caption: 'Marina Gym · Yacht exterior' },
      { file: 'effects-preview.jpg', alt: 'The sightseeing helicopter hovering over the effects court', caption: 'Explosions Lab · Helicopter test' },
    ],
    sections: [
      {
        heading: 'One wet night in Copacabana',
        paragraphs: [
          'Lia Nascimento is a mechanic whose crew stopped getting paid. In DegenCity Rio · Good Business, stealing the boss’s cash is the easy decision. By dawn the people who sent men after her want to offer her a seat on a charity board.',
          'We started with two moments we could put on a clock. In Cash Only, take the marked R$18,000 and choose an exit. At Marina da Glória, steer through two buoy gates and ease alongside the yacht at under three knots. We can finish and restart each drill independently while the connected campaign is in development.',
        ],
      },
      {
        heading: 'A body behind the camera',
        paragraphs: [
          'In Systems, scroll from an over-the-shoulder camera to eye level and look down. The test character’s body stays in view, and the low wall you used for cover is still there when you change perspective. Two lookouts give you a reason to try the corner from both sides.',
          'The effects court lets you replay a hatchback wreck or slow down a helicopter impact. The sightseeing helicopter now has separate main and tail rotors that keep turning during its descent. At the marina, a textured bowrider sits beside a cabin cruiser, and the rebuilt party yacht has a teak deck and a tiered swim platform you can inspect from the helm.',
        ],
      },
      {
        heading: 'What the labs cover',
        paragraphs: [
          'These are individual prototype rooms. The Museum lays out seven planned chapters and three possible endings. The connected solo campaign and online guest rooms are still in development, and the figures on the party deck are stand-ins for the cast.',
          'The labs run on TypeScript, Three.js and Rapier physics. We checked the marina route and helicopter sequence in Chrome with WebGPU and the WebGL 2 fallback.',
        ],
      },
    ],
    links: [
      { label: 'Cash Only development lab', href: '/review/#gym/cash-only' },
      { label: 'Try the Systems court', href: '/review/#gym/controls' },
      { label: 'Replay the effects', href: '/review/#gym/effects' },
      { label: 'Marina development lab', href: '/review/#gym/marina' },
    ],
  },
  {
    id: 'writing-cash-only',
    date: '2026-11-18',
    title: 'Writing Cash Only, from pitch to retry',
    topic: 'Game docs',
    excerpt: '“Steal the boss’s cash” fits on the game sheet. The mission brief also has to answer what happens to the money when Lia fails an escape.',
    cover: { file: 'systems-preview.jpg', alt: 'Third-person view of the Copa systems test court', caption: 'Systems Gym · Development capture of the street test court' },
    captures: [],
    sections: [
      { heading: 'Follow the R$18,000', paragraphs: [
        'Our game sheet gives Lia a reason to take the money. She worked for Maré Alta and her crew went unpaid. The campaign document follows that premise into seven jobs and three possible deals at dawn. The scene scripts bring the first job down to actions someone can rehearse on one block.',
        'For Cash Only, we wrote the finish condition around extraction. Taking the bundle starts the escape. Getting it back to Oficina Sol is the planned payout. The production check asks for exactly R$18,000 once, including after a retry. That gives us a specific bug to look for when we connect the court to campaign saves.',
      ] },
      { heading: 'Put the brief where the team can read it', paragraphs: [
        'The Museum imports the Markdown game sheet, campaign design and systems tables when we build the review site. Select a job in Plot and its beats appear beside the failure and recovery notes. A writer can change the mission table and see that change in the next review build.',
        'The current cash court isolates the take and two ways out. The longer approach, return to the garage and persistent payout belong to the connected mission plan. We can already ask whether the player recognises the cash and finds an exit before committing to the rest of that route.',
      ] },
    ],
    links: [
      { label: 'Read the game sheet in the Museum', href: '/review/#museum/gamesheet' },
      { label: 'Inspect the mission briefs', href: '/review/#museum/plot' },
    ],
  },
  {
    id: 'what-the-marina-gym-measures',
    date: '2026-11-18',
    title: 'How slow is slow enough to dock?',
    topic: 'Gyms and Museum',
    excerpt: 'The Museum shows the party Lia needs to reach. Two buoy gates, a speed display and a restart button let us test the last few metres.',
    cover: { file: 'yacht-preview.jpg', alt: 'Modeled party yacht in the Marina Gym', caption: 'Marina Gym · Yacht exterior in the development scene' },
    captures: [{ file: 'marina-party.jpg', alt: 'Party guests on a yacht at blue hour', caption: 'Museum · Concept art for the planned reception' }],
    sections: [
      { heading: 'Read the approach from the helm', paragraphs: [
        'On the concept board, guests and the lit deck draw the eye across the water. From the helm of a moving bowrider, we have a different question. Can the driver recognise where to come alongside in time to brake? The Marina Gym puts the board one click away from the route so we can compare the same approach from both viewpoints.',
        'The drill asks the driver to clear two buoy gates in order and arrive alongside the yacht under three knots. A speed readout makes the last condition visible. Restart returns us to the beginning so we can try a later braking point. Switching to the party deck or exterior view lets us inspect the arrival from the other side.',
      ] },
      { heading: 'Keep the test small enough to repeat', paragraphs: [
        'In the Cash Only gym we apply the same idea to a decision on foot. The quiet cut gives Lia 36 seconds and starts at two stars. The pressure cut starts at four stars, gives her 24 seconds and opens the gate when she takes the money. Trying the same exit twice makes the cost of each cut easier to feel.',
        'The Museum holds the campaign context for both drills. We can revise how a boat stops or how an exit reads without running the preceding chapters to reach that moment again.',
      ] },
    ],
    links: [
      { label: 'Inspect the marina development lab', href: '/review/#gym/marina' },
      { label: 'See the yacht concept in the Museum', href: '/review/#museum/art/marina-party' },
    ],
  },
  {
    id: 'measuring-the-hatchback',
    date: '2026-11-18',
    title: 'Measuring Lia’s hatchback in the Zoo',
    topic: 'Zoo',
    excerpt: 'A car can fill the camera at almost any size. Our asset inspection room puts it on a grid and reports its dimensions before we take it into the street.',
    cover: { file: 'systems-preview.jpg', alt: 'The Copa street court from the third-person camera', caption: 'Systems Gym · The street setting where vehicle scale has to read from a player’s viewpoint' },
    captures: [],
    sections: [
      { heading: 'Read the dimensions before the silhouette', paragraphs: [
        'The Zoo fits the camera around each exhibit, from a standing figure to a three-storey façade. That makes inspection comfortable, but a close crop can hide a scale error. The room provides a floor grid and reports width, height and depth in metres. The models share an up axis, and the review hatchback is aligned to face forward along positive Z.',
        'On the hatchback we apply cream paint and reversible wear at runtime. An alley lighting probe gives the paint something to reflect. Moving between the intact, dented, limping and stalled presets from one camera angle lets us see where a change in condition becomes legible. Driving and handling have their own test in Systems.',
      ] },
      { heading: 'Keep a source record with the model', paragraphs: [
        'The unmarked five-door is an Innerscene CC0 model. Our review asset record identifies the original model and the changes applied at runtime. For the façade, the record credits James Ray Cock’s Poly Haven apartment kit and describes the assembly of its doorway, windows and cornice. Those details let us trace the meshes and materials back to their sources.',
        'The Zoo also opens a local GLB or VRM in browser memory. That lets an artist inspect an outfit before adding it to the build. For a production character we check the body and every garment for permission to modify and distribute them in a browser game. The static clothed figures currently on display establish wardrobe and scale while the production cast is developed.',
      ] },
    ],
    links: [
      { label: 'Inspect the hatchback in the Zoo', href: '/review/#zoo/hatchback' },
      { label: 'Original five-door model', href: 'https://www.innerscene.com/tools/library/3d-parts/blue-five-door-compact-hatchback-5b95b2a0' },
      { label: 'Original apartment modules', href: 'https://polyhaven.com/a/modular_urban_apartments_facade' },
    ],
  },
]
