// The campaign cast in one place: who they are, what the sheet shows and how far each is through production.
// Story source: game-content/story/screenplay.md. Art source: public/loading/<art>.webp.

/** Production steps in order. `done` on a cast member counts how many of these are finished. */
export const castPipeline = ["Sheet", "T-pose", "Mesh", "VRM rig", "Face", "Voice", "Dialogue", "In game"] as const;

export type CastMember = {
  id: string;
  name: string;
  age?: string;
  role: string;
  group: "Playable" | "Cast" | "Needs a sheet";
  /** File stem under public/loading. Absent until a sheet is supplied. */
  art?: string;
  look: string;
  story: string;
  home?: string;
  seat?: string;
  voice?: string;
  done: number;
  /** Set when the entry is a writer's proposal the creator has not approved. */
  proposed?: string;
};

export const cast: readonly CastMember[] = [
  {
    id: "leo", name: "Leandro “Léo” Viana", age: "37", role: "Lead · starting character", group: "Playable", art: "leo", done: 1,
    look: "Dark curls, stubble, an easy grin. Cream knit polo, thin gold chain, square gold watch, dark green trousers, brown loafers. It is his one good shirt in Act I and his uniform by Act IV.",
    story: "Serginho’s boy. At eight he watched Gilvan shoot his father and Davi carried him home. At 37 he owns half a green car and a favor. He drives for money, wins a street race, builds a crew, and ends up expecting a whole neighborhood to owe him.",
    home: "Santa Marta, Botafogo. His old room in Marlene’s house.",
    seat: "Driver. He hands over the keys twice in the whole story.",
    voice: "Warm baritone, quick, amused at himself. Gets quieter when he is angry.",
    proposed: "Home address is a proposal. The story files give him none.",
  },
  {
    id: "lia", name: "Lia Nascimento", age: "32", role: "Playable · mechanic and co-owner", group: "Playable", art: "lia", done: 1,
    look: "Long dark curls, level stare, floral tattoo on the right shoulder, strong forearms. Oxblood work jacket, jeans and tied-back hair at the garage.",
    story: "Léo’s ex and the reason the car runs. She negotiates the deals, keeps the crew paid and sits with Nando’s family. Davi offers her the partnership Léo thought was his. She takes it and leads her own crew.",
    home: "Rua Marechal Francisco de Moura, 74, casa 2, Santa Marta. Upstairs from her grandmother Dona Célia.",
    seat: "The wheel of her own car. The first time she hands Léo the keys in silence is a scene.",
    voice: "Low, dry, unhurried. Funniest when she is furious.",
  },
  {
    id: "faisca", name: "Jonas “Faísca” Barreto", age: "35", role: "Playable · the wild one", group: "Playable", done: 0,
    look: "Wiry and sunburnt, shaved head, half an eyebrow missing from an old electrical burn, gap-toothed grin. Fictional futsal shirt number 7, board shorts, slides with socks, a cheap digital watch, burn scars up both forearms.",
    story: "Last year’s takeover winner and a former auto-electrician’s apprentice who can start any car. He offers Léo the race because the green car is worth beating, then asks to work for him. He does what Léo orders without asking why. By the end that is the problem.",
    home: "Ladeira dos Tabajaras, Copacabana. A rooftop room above his uncle Bira’s auto-electric shop, with a car seat for a sofa and a wall of stolen badges.",
    seat: "Wherever is left. Feet on the dash, or half out of the window.",
    voice: "Raspy tenor, fast, laughs in the middle of sentences. Never raises his voice in a fight.",
    proposed: "New character. Your story has a slot for him (the night-one rival who asks “Can I work for you?”) and no name. Say the word and Rafa takes this seat.",
  },
  {
    id: "davi", name: "Davi Vale", age: "48", role: "Club owner and patron", group: "Cast", art: "davi", done: 1,
    look: "Broad build, heavy-lidded stare, chin raised. Small cross near the eye, crown at the throat, dense black-and-grey chest ink. Open hibiscus shirt, thick gold chain, heavy watch.",
    story: "He carried the boy home in 1997, put the funeral on his credit, hired Léo at seventeen, and has collected on that kindness ever since. His affection is real. He still introduces Léo as Serginho’s boy.",
    home: "Rua Almirante Alexandrino, 1186, Santa Teresa. His mother Ivone runs the dining room.",
    seat: "The back seat, even when the front is empty.",
    voice: "Deep, slow, generous. Sounds like he is doing you a favor by talking.",
  },
  {
    id: "nando", name: "Nando Lima", age: "28", role: "Nightclub shift lead", group: "Cast", art: "nando", done: 1,
    look: "Tight bleached curls, lean build, hard stare, one piece of black-letter forearm ink. Patched black polo and a worn staff pass at work.",
    story: "The man who decides who gets paid when cash is short. He hires Léo for the first night’s rides. In Act III he is kidnapped because Léo called him the man who holds all his money. He rides in the back after that.",
    home: "Rua do Lavradio, 184, ap. 3, Lapa. Shares with Cacá, who cuts hair.",
    seat: "Shotgun. He changes the music and tells you how to drive.",
    voice: "Fast, clipped, tired. Counts things out loud.",
  },
  {
    id: "rafa", name: "Rafael “Rafa” Tavares", age: "30", role: "Copa rider", group: "Cast", art: "copa-rider", done: 1,
    look: "Compact build, full-face helmet with a gold visor, worn black riding jacket with red piping, gloves, dark jeans, boots. The helmet stays on for most of Act I.",
    story: "Gets Léo onto the starting line. He is in Léo’s crew and grew up calling Gilvan tio. He is the one who refuses the next pickup job: “You said the last one was a ride, too.”",
    home: "Rua Santo Amaro, 46, casa dos fundos, Glória. Behind his aunt Sueli’s house.",
    seat: "His own motorcycle, ahead of the car.",
    voice: "Muffled by the helmet at first. Easygoing, a little hoarse. Helmet lines need no lip sync.",
  },
  {
    id: "bia", name: "Beatriz “Bia” Rocha", age: "39", role: "Radio presenter", group: "Cast", art: "beatriz", done: 1,
    look: "Full curls with braids at the temples, tinted shades, an assessing expression, cigarette in hand. Studio clothes: a loose dark shirt over a black tee, headphones round her neck, gold hoops.",
    story: "First drop-off on night one. She has the old tape of Serginho taking song requests. When Léo buys her station and asks for his version on air, she asks whether he is calling as a friend or as the owner.",
    home: "Rua Duvivier, 64, ap. 603, Copacabana. Records on the enclosed balcony.",
    seat: "Back seat, behind the driver, window down.",
    voice: "Radio alto. Every sentence lands on its last word.",
  },
  {
    id: "dani", name: "Daniela “Dani” Rocha", age: "34", role: "Bia’s sister · wedding hair and makeup", group: "Cast", art: "copa-green-floral", done: 1,
    look: "Long dark hair with a yellow flower, a salon apron over a green floral blouse, brushes in the pocket. Bright, quick, already half out of the door.",
    story: "Uses her sister as cover to get to the takeover, and talks Léo into stopping there. Lia’s friend. She finds the cassette deck that plays Serginho’s tape.",
    home: "Rua Duvivier, 64, ap. 603, Copacabana. Same front door as Bia.",
    seat: "Back seat, leaning between the front seats.",
    voice: "Bright and fast, talks over people, laughs first.",
  },
  {
    id: "ferraz", name: "Captain Ferraz", role: "Night Detail captain", group: "Cast", art: "ferraz", done: 1,
    look: "Close braids, broad shoulders, controlled sideways glance. Off duty: ribbed white tank, gold wraparound shades, restrained chain. On duty: work jacket with the fictional Night Detail insignia.",
    story: "Knows Léo as the man behind a string of stolen cars. His daughter Clara knows Léo as the adult who waited with her after a volleyball injury. He meets Léo at the pool, then again outside Davi’s shot-up club.",
    home: "Rua Anchieta, 38, ap. 402, Leme. Clara has the second bedroom on alternate weeks.",
    seat: "His own unmarked sedan. He never gets in Léo’s car.",
    voice: "Even and quiet. Asks questions he already knows the answer to.",
  },
  {
    id: "carol", name: "Carolina “Carol” Azevedo", age: "36", role: "Hotel receptionist", group: "Cast", art: "copa-yellow-green", done: 1,
    look: "Blonde bun, hotel uniform: fitted blazer, name badge, gold jewelry.",
    story: "Worked hotel weddings with Léo when he hauled speakers. Still calls the crew boss Leozinho do som in public. Her pickup takes Léo to the pool where he first meets Ferraz.",
    home: "Rua Francisco Sá, 58, ap. 302, Copacabana, Posto 6. With her father and her son Pedro.",
    seat: "Front passenger, bag on her knees.",
    voice: "Cheerful, loud across a lobby, teasing.",
  },
  {
    id: "luana", name: "Luana Ribeiro", age: "29", role: "Swimming teacher", group: "Cast", art: "copa-olive", done: 1,
    look: "Short Afro, dark shades. Swim-coach one-piece under olive shorts, a whistle on a cord.",
    story: "Teaches Pedro and Clara to swim. The pool is where Léo’s two lives first share a room.",
    home: "Rua Xavier da Silveira, 112, ap. 208, Copacabana.",
    voice: "Calm, carrying, used to being heard over water.",
  },
  {
    id: "marlene", name: "Marlene Viana", age: "64", role: "Léo’s mother · residents’ association president", group: "Needs a sheet", done: 0,
    look: "To design. Retired school secretary in a housedress: reading glasses on a cord, a folder under her arm, sensible sandals.",
    story: "Won a close election because people trust her to read an agreement to the last page. In Act IV she holds the vote and makes her son wait outside.",
    home: "Santa Marta, Botafogo.",
    seat: "Front passenger. Turns the music down herself.",
    voice: "Precise, patient, never louder than the room.",
  },
  {
    id: "gilvan", name: "Gilvan", age: "about 60", role: "The man from 1997", group: "Needs a sheet", done: 0,
    look: "To design, at two ages: about 30 in the prologue and about 60 on his return.",
    story: "Taught Léo to whistle through his fingers, then shot his father. Comes back to town in Act III.",
    voice: "Soft, friendly, older than Léo remembers.",
  },
  {
    id: "joana", name: "Joana", age: "about 31", role: "Rafa’s partner · Gilvan’s daughter", group: "Needs a sheet", done: 0,
    look: "To design.",
    story: "Grew up at Marlene’s table. Knows what her father did. Asks Léo to drive her to see him.",
    home: "Most nights at Rafa’s rear house in Glória.",
    seat: "Front passenger, radio off.",
    voice: "Direct, tired of being called a visitor.",
  },
  {
    id: "serginho", name: "Sérgio “Serginho” Viana", age: "1997", role: "Léo’s father · prologue", group: "Needs a sheet", done: 0,
    look: "To design. Mid-thirties in 1997, sound man’s clothes, a ring of keys. Léo should look like him.",
    story: "Ran sound for dances and sometimes drove for a boss. Alive for one car ride. Later heard on Bia’s tape, mangling a dedication and laughing.",
    seat: "Driver of the 1997 car, with Léo up front.",
    voice: "Léo’s voice, lighter. Records the tape lines too.",
  },
  {
    id: "leo-8", name: "Léo, age 8", age: "1997", role: "Prologue", group: "Needs a sheet", done: 0,
    look: "To design. A coil of orange speaker cable over one shoulder.",
    story: "Rides shotgun home from the dance. The prologue stays on his face.",
    voice: "Child lines kept to the car ride. Cast an adult performer who can play eight.",
  },
  {
    id: "davi-19", name: "Davi, age 19", age: "1997", role: "Prologue", group: "Needs a sheet", done: 0,
    look: "To design. The same man before the ink and the gold.",
    story: "Comes out of the hall, picks the boy up and carries him home.",
    voice: "One line. Davi’s performer, pitched younger.",
  },
];
