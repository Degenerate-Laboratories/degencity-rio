interface Milestone {
  id: string
  date: string
  title: string
  excerpt: string
  cover: { file: string; alt: string; caption: string }
  captures: { file: string; alt: string; caption: string }[]
  sections: { heading: string; paragraphs: string[] }[]
  links: { label: string; href: string }[]
}

export const milestones: Milestone[] = [
  {
    id: 'from-the-cash-court-to-the-marina',
    date: '2026-11-18',
    title: 'From the cash court to the marina',
    excerpt: 'Take R$18,000 from a Copacabana cash room, then try docking a bowrider at a yacht party. Our first playable milestone puts both ends of Lia’s night in your hands.',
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
          'We started with two moments we could put on a clock. In Cash Only, take the marked R$18,000 and choose an exit. At Marina da Glória, steer through two buoy gates and ease alongside the yacht at under three knots. Both drills can now be played, finished and restarted in a desktop browser.',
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
        heading: 'What this build covers',
        paragraphs: [
          'These are individual prototype rooms. The Museum lays out seven planned chapters and three possible endings. The connected solo campaign and online guest rooms are still in development, and the figures on the party deck are stand-ins for the cast.',
          'The labs run on TypeScript, Three.js and Rapier physics. We checked the marina route and helicopter sequence in Chrome with WebGPU and the WebGL 2 fallback.',
        ],
      },
    ],
    links: [
      { label: 'Play Cash Only', href: '/rio/review/#gym/cash-only' },
      { label: 'Try the Systems court', href: '/rio/review/#gym/controls' },
      { label: 'Replay the effects', href: '/rio/review/#gym/effects' },
      { label: 'Pilot the bowrider', href: '/rio/review/#gym/marina' },
    ],
  },
]
