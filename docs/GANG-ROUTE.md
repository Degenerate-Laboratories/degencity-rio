# Gang route: Os Marimbondos (plot sheet)

**Status: draft for owner review, 2026-12-10.** Nothing here is built. This sheet answers the owner's feedback of 2026-12-10. That feedback asked for three things: the Aurélio questline becomes the legitimate "earn it" route, Nando pushes Léo toward it, and a real gang questline is added. Three writing drafts and three judges fed this sheet. Every line the judges flagged as cringe has been cut or rewritten. The research brief, with file references, is in the session scratchpad and is not shipped.

**Revised later on 2026-12-10.** The owner's next note was that Bar do Aurélio is now the legit "raise the money" route, that the two routes must not share places, and that the gang needs a compound in Tijuca with real favela bars there, starting with concept art rather than models. The crew therefore moves to **Morro do Borel, Tijuca** (§3), and every Cabritos and Tabajaras beat is gone from the gang route. The map question is in §4, and the concept-art place list is in §11. Three private reference photos set the mood: a paredão being built on a laje at golden hour, dancers rehearsing on a laje, and a night baile on a favela court. They are used for mood and composition only, and no real person in them is reproduced.

Rules this sheet follows:
- All crews, people and police marks are fictional. Every street, beach and hill is real. Tijuca is real but sits outside the playable square (§4).
- **The two routes never share a place or a person.** After the breakfast pick, the gang route never enters Morro dos Cabritos, the Ladeira dos Tabajaras or Bar do Aurélio, and never meets Aurélio, Valmir, Duda or any of Aurélio's crew. Those belong to the legit route (§8). The routes even use different tunnels: Aurélio's ambush is at Túnel Velho, and the gang drives Túnel Rebouças.
- Alto da Coruja geometry stays as it is, and `tools/world/prepare-babilonia.py` is not run.
- Sexual content is suggestive at most. The club scene is the end of a samba show, with no poles.

## 1. Where the route sits: breakfast at Farol do Lido

At breakfast Léo still picks one of three leads. What changes is what the leads mean, and Nando now argues for one of them.

| Lead | Who | Track | What it is | How it ends |
|---|---|---|---|---|
| Go to the police | Ferraz, Bastos | `police` | Unchanged | The Yacht |
| **Work for Seu Aurélio** | Aurélio, then Duda | `money` (Aurélio's errands merge into it) | Honest, paid work. Nando's choice. | Fetch: Léo pays the ransom |
| **Find Neblina** | Neblina and Os Marimbondos | `rival` (re-pointed) | Take Babilônia with killers. Nando's nightmare. | A spare or kill standoff, then "Dia cinco" or "A cadeira" (§9) |

This mapping adds no fourth `Track` (src/campaign/types.ts:10). The gang inherits everything the `rival` track already owns: the climb, the compound, the kennel, the standoff, the ending films and the clock-stop flag (play.ts:453). Aurélio's errands join Duda's R$ 25,000 runs, which fixes the pay gap. His current errands pay only about R$ 5,000.

### Nando's pitch
These lines replace copa-opening.ts:39 ("So. The police, the crew who hate Tomé, or we earn it ourselves. Your call."). Nando puts his fork down before he starts.

| # | Speaker | PT-BR | EN subtitle |
|---|---|---|---|
| 1 | Nando | Uma coisa antes. Vão te falar do Neblina, lá do Borel. | One thing first. People are going to tell you about Neblina. Up on the Borel, in Tijuca. |
| 2 | Nando | Não vai. Lembra do Juninho do lava-jato? Acharam ele numa caçamba na São Miguel. Por um celular. | Don't. Remember Juninho from the car wash? They found him in a skip on Rua São Miguel. Over a phone. |
| 3 | Léo | O Tomé também mata, Nando. | Tomé kills people too, Nando. |
| 4 | Nando | E tu chorou três dias quando o Farofa comeu chumbinho. Tu não é bandido, Léo. | And you cried for three days when Farofa ate rat poison. You're not a bandido, Léo. |
| 5 | Nando | O Seu Aurélio é gente boa. Puxou doze anos, saiu, abriu o bar, comprou um reboque. Tem serviço e paga na mão. | Seu Aurélio's a good man. Did twelve years, came out, opened the bar, bought a tow truck. He's got work and he pays cash. |
| 6 | Nando | Escuta ele. Faz o que ele mandar. Tem fé, irmão. | Listen to him. Do what he says. Have faith, irmão. |

What happens after the pick:
- **Neblina.** Léo says "Me passa o endereço da Pluma." (*Give me the address for the Pluma.*) Nando stands up and puts his helmet on, leaving no money on the table. The bill is R$ 36. Nando: "O café é por tua conta." (*Coffee's on you, then.*) He doesn't drive Léo anywhere on this route. Check that no later step assumes Nando is riding.
- **Aurélio.** Léo: "Tá. Me leva no Aurélio." (*All right. Take me to Aurélio.*) Nando: "Isso. Te levo lá." (*That's it. I'll ride you up.*)
- **Police.** Unchanged.

New menu wording for play.ts:34-37:
- **Work for Seu Aurélio.** "Paid jobs from the bar at the top of the Ladeira dos Tabajaras, then Duda's runs. Earn the R$ 100,000."
- **Find Neblina.** "Pluma Dourada, Av. Atlântica at Djalma Ulrich, before the band packs up. Nando says no."

## 2. Logline and arc

**Logline.** Léo has R$ 40, a dog to get back and a woman who opened the door. At the end of a samba night he walks into Pluma Dourada and asks the one man who wants Tomé's hill. Neblina runs Morro do Borel in Tijuca, on the far side of the Rebouças tunnel, and wants a hill that sells to Copacabana. Neblina doesn't lend money. He lends a crew, but only after Léo has driven for it, shot for it and bled for it.

**Arc.** At breakfast Léo is "o da Luana", Luana's guy, the man the whole morro pities. The crew never calls him Léo. To them he is **"Santa Marta"**, after his hill, until Biel calls him *cria* (one of ours) at the hospital kerb. Every mission wins him something and costs him something:

| Mission | Léo wins | What goes wrong |
|---|---|---|
| G2 The drive | The girls vouch for him | Tiziu asks how the Corujas knew which car. Léo is now the suspect |
| G4 The bucket | Neblina's life and an ally (if he reads it) | The cop was brought in by Sorriso, Neblina's oldest friend, and the raid is still coming |
| G5 Arpoador | Sorriso is dead | The boatman jumps overboard, and Léo has to drive a boat he can't drive |
| G6 Batismo | He's in, at dawn on the court after the baile | The watch "runs over", and he wakes up hours later in Leme |
| G8 The convoy | The convoy reaches the gate | Kauã's radio goes dead mid-sentence on the Borel |

Nobody in the script explains what Léo is becoming. Nando says it once, at breakfast, and Léo doesn't listen.

## 3. Tijuca: Morro do Borel

### The ground
Tijuca is the Zona Norte valley on the far side of the Tijuca massif from Copacabana. Positions below come from the Geofabrik Sudeste extract of 2026-11-08 (OpenStreetMap), rounded:

| Place | Where | Notes for the route |
|---|---|---|
| **Morro do Borel** | 22.937 S 43.254 W | A hillside favela at the Usina end of Tijuca. Rua São Miguel wraps round its foot. One drivable street, Estrada da Independência do Borel, climbs into it from São Miguel beside the municipal school and the health post. The upper end, Chácara do Céu, stops at the forest of the massif. Several concrete courts sit inside it. |
| Morro da Casa Branca | 22.937 S 43.249 W | Borel's eastern neighbour, up Estrada da Casa Branca, with its own court. |
| Morro da Formiga | 22.942 S 43.243 W | Off Conde de Bonfim near the Usina. Stairs and becos named after fruit and flowers, with no road up. |
| Morro do Salgueiro | 22.930 S 43.227 W | Above the Rio Comprido end of Tijuca. Its name also belongs to a famous samba school, so keep it free of a gang. |
| Morro do Andaraí | 22.934 S 43.259 W | West of Borel across a spur, facing Andaraí and Grajaú. |
| Morro do Turano | 22.926 S 43.219 W (Pedra do Turano) | Between Tijuca and Rio Comprido, just north of the Rebouças north mouth. The closest of these hills to the playable square (§4). |
| Morro dos Macacos | 22.912 S 43.252 W | In Vila Isabel, north of Tijuca, so not part of Tijuca. |
| Praça Saens Peña | 22.925 S 43.233 W | The centre of Tijuca: a tree-lined square, metro entrances, kiosks, shops and bus terminals on Conde de Bonfim. |
| Rua Conde de Bonfim | From Largo da Segunda-Feira (the end of Rua Haddock Lobo) southwest through Saens Peña to the Usina | Tijuca's spine. At the Usina it becomes the road up to Alto da Boa Vista. |
| Rua São Miguel | Leaves Conde de Bonfim near the Uruguai metro and climbs southwest round the foot of Borel to the Usina | The street where the police stop. |
| The Usina | 22.943 S 43.254 W, with a bus terminal at 22.946 S 43.257 W | The extract has no road named "Estrada da Usina". "A Usina" is the bend and terminal at the top of Conde de Bonfim, so use that as the place name. |
| Túnel Rebouças | About 2.8 km in two bores. Lagoa to Cosme Velho, then Cosme Velho to Rio Comprido | The north mouth comes out at Rio Comprido near Av. Paulo de Frontin. Rua Haddock Lobo and then Conde de Bonfim lead on into Tijuca. |
| Túnel Santa Bárbara | Laranjeiras to Catumbi, about 1.3 km | The alternative way north. It comes out near the Sambódromo, further from Tijuca. |

### The pick: Morro do Borel
**Borel, because one drivable street climbs in from Rua São Miguel, so the boca and the police line are the same spot; the forest of the massif closes the top, and is the back door Neblina ("fog") vanishes through; and the top looks down the whole Tijuca valley to Maracanã.** Turano would be cheaper to build (§4), but it reads as Rio Comprido rather than Tijuca. Salgueiro is avoided because of the samba school.

### The compound: Casa do Neblina
- **Where.** At the top of Estrada da Independência do Borel, the last houses before the trees, at about 22.941 S 43.257 W. It sits on a bend of the road, with the court one bend below.
- **The house.** Four storeys of bare brick with a tiled front and a bolted-on glass balcony. A steel gate opens onto the road, and a motorbike ramp has been poured over the kerb. The ground floor is the garage and the counting room. A satellite dish and a tangle of gato (pirated) wires hang off the side.
- **The laje.** The flat roof holds a fibreglass pool under a plastic awning, four blue water tanks on a block plinth, a plastic table, string lights and a churrasqueira (barbecue) built from half an oil drum. Its edge looks straight down onto the court. On baile day the crew builds the paredão there: a wall of black speaker cabinets on the laje edge, facing out over the court. The view runs northeast over the Tijuca rooftops to Maracanã, the Zona Norte haze and the bay. Behind and above the house are the forest and the Sumaré ridge with its antenna masts.
- **The quadra (court).** A walled concrete football court one bend below the house, with chain-link above the walls, two floodlight poles and a painted end wall. On baile nights it gets triangle bunting, a projector throwing onto the end wall, a DJ booth with a lit LED sign at the side and the paredão firing down from the laje above. The batismo is fought here at dawn, after the baile.
- **The boca and the line.** The foot of Estrada da Independência do Borel at Rua São Miguel, beside the municipal school. Two plastic chairs, a parasol, a radio on a freezer and a pile of tyres beside a speed bump. The boca is where the drugs are sold and the lookouts sit. This is where the viatura stops in G2. The police line is the speed bump.

### The bars (all fictional)
| Bar | Where | What it is |
|---|---|---|
| **Tem de Tudo da Lurdinha** ("Lurdinha's has everything") | At the boca, on the corner of Rua São Miguel | A birosca: a hole in the wall with a roll-up steel shutter, a chest freezer of beer and Guaraná, loose cigarettes, gas bottles and phone credit. Dona Lurdinha, in her sixties, sells to everyone, including the police at the corner. The lookouts' radio sits on her freezer. Léo's first stop on the hill. |
| **Bar do Jurandir** | Halfway up, on the bend above the court | The crew's boteco: a tiled counter, a sinuca (snooker) table under a fluorescent tube, plastic tables spilling onto a little laje with a view over Tijuca, and a karaokê machine. It belongs to Seu Jurandir, a retired bus driver. This is where Tiziu drinks and the crew watches football. |
| **Barraca da Neide** | A tin kiosk at the edge of the court | Opens on baile nights only, selling churrasquinho (meat skewers) on a grill, beer from a cool box and cachaça in plastic cups. Neide, in her forties, is the last one cleaning up when the batismo starts. |

## 4. Map

**Tijuca is outside the playable world.** The 9.3 km square (docs/RIO-MAP.md) has its west edge running from 22.954210 S 43.225029 W (lower left) to 22.896111 S 43.159779 W (upper left). In the game frame (tools/world/rio_frame.py) that edge runs from (−4715, 4315) to (1975, −2120). Tijuca exists only as the backdrop mesh in src/world/regional-landscape.ts ("Tijuca, Guanabara and the Atlantic islands"), whose bounds reach x −12480. Projected distances, measured to the nearest point of the playable boundary (regional.json, which matches the square on this side):

| Place | Game frame (x, z) | Outside the edge by |
|---|---|---|
| Rebouças north mouth (Rio Comprido) | (−3123, 2187) | 0.4 km |
| Rio Comprido | (−3057, 1405) | 0.9 km |
| Turano | (−4064, 1199) | 1.8 km |
| Praça Saens Peña | (−5520, 1042) | 2.9 km |
| Borel boca, Rua São Miguel | (−7614, 2741) | 3.3 km |
| Casa do Neblina, top of Borel | (−7952, 2830) | 3.6 km |

The Lagoa–Cosme Velho bore of Rebouças lies inside the square. The Cosme Velho–Rio Comprido bore crosses the edge. Neither bore is a tunnel in the game today: the road runs over the open hillside (docs/WORLD-HANDOFF.md, the "Túnel André Rebouças" finding). By road, the G2 drive from Pluma Dourada is about 12 km: about 3 km to the Lagoa mouth, 2.8 km of tunnel, then about 6 km through Rio Comprido, Haddock Lobo, Conde de Bonfim and São Miguel.

| Option | What it takes | Rough size | Risk |
|---|---|---|---|
| **(a) Extend the region square west** | Move the west edge out by about 4 km, so the world is about 13.3 × 9.3 km (about 43% more area), then do a full region rebake. That means OSM roads, municipal buildings, DEM, ground, LOD and street decks for Rio Comprido, Tijuca and Andaraí. | The largest. Every world tool reruns, plus new performance budgets. | tools/world/README.md: `compile-region.py` rewrites every block tile and `regional.json`, drops the negative-id survey rows that the Babilônia and Tabajaras fills add, and drops `groundMesh`. The Tabajaras rows can be regenerated (`make prepare-tabajaras`). **The Babilônia rows cannot, because `prepare-babilonia.py` must not be run.** A rebake therefore risks Alto da Coruja, which the gang finale (G8, G9) needs. |
| **(b) A separate Tijuca detail district, entered through Rebouças** | A self-contained district built the way the six existing districts are: Borel, Rua São Miguel and Conde de Bonfim from the Uruguai metro to Praça Saens Peña, with its own ground, buildings and traffic. Driving into the Cosme Velho mouth of Rebouças loads it, and the car comes out at the Rio Comprido mouth, compressed to the Conde de Bonfim end. A tunnel bore is a natural loading screen. | About 2.5 × 1.2 km: a 1.0 × 1.0 km hill block plus a 1.5 km corridor to Saens Peña. Plus one real tunnel bore. | The main world is not touched. It needs a district-transition system, which the game doesn't have yet, and the compression of Rio Comprido must be accepted. |
| **(c) Concept and cutscene only for now** | Tijuca appears as concept art, as talking-head scenes on small built sets (the laje, the court, Bar do Jurandir's counter) and as 10 s clips. G2 is played inside the square up to the Rebouças tunnel. The north bore, the police stop at the Borel line and the climb become a clip. | Small: three small sets plus clips. | The chase loses its payoff of crossing the police line under the player's own control. |

**Recommendation: (c) now, with (b) as the build path once the owner approves the route.** The current milestone is Copacabana and Leme only, and the owner asked to start with concept art. (a) is not recommended at any stage, because of the Babilônia survey rows. If (b) turns out too costly, Turano is a 1.8 km fallback hill next to the tunnel. That would mean re-picking the hill, though, and the Tijuca read would be lost.

## 5. Cast

**The crew: Os Marimbondos ("the wasps"), Morro do Borel, Tijuca.** The crew mark is a small black wasp tattoo on the back of the right hand. In a fight every member ties a white cloth round the left upper arm, which reads clearly against the Corujas' yellow. Red, green and yellow are not used for crew marks because real factions use them. The Corujas stay the only enemy crew; no second rival gang is added.

**Base: Casa do Neblina, at the top of Morro do Borel** (§3). The base is outside the playable square, so it needs the map decision in §4.

### Cast table

| Name | Nickname | Age | Role | Look (short) | Defining line | Placeholder skin until modelled |
|---|---|---|---|---|---|---|
| Robson Teixeira | **Neblina** ("fog": never there when the police arrive) | 36 | Boss of the Borel. Wants Babilônia. | Tall and lean, pale grey eyes, a silver São Jorge medal, a cheap black digital watch he checks constantly | "Do cachorro eu sinto muito." | `davi-19` (or the gym `davi.glb`) |
| Thaís Teixeira | Thaís | 26 | Neblina's sister. Runs the money. Only she calls him Robson. | Slicked low bun, long white nails, chews gum, a tiny wasp behind her ear | "Se arranhar o carro, tu paga. Se me arranhar, ele te mata." | `carol` |
| Bruna Lopes | **Bruna da Pluma** | 24 | Passista (lead samba dancer) at Pluma Dourada. Fires a revolver from the car. Bait on the beach. | Gold sequin bodysuit under a black satin bomber; her feathered costeiro (backpiece) rides on the back seat | "Na cara não, que ele é bonitinho!" | `bia` outside the club. Inside: `stripper-carnaval` re-dressed and renamed `passista-gold` before any jam build |
| Anderson Lima | **Tiziu** | 35 | Neblina's right hand. Distrusts Léo. **Becomes the ally** if Léo reads the cop in G4. | Small and wiry, a black compression shirt in 35° heat, a toothpick | "Coturno. Ninguém olhou o pé dele." | `serginho` |
| Gabriel Souza | **Gordo Biel** | 28 | Door at Pluma, driver, runs the batismo. Calls the pickup gun **a Patroa** ("the Missus"). | Huge, cheerful, a sleeveless grey hoodie | "Foi mal a coronhada. O relógio dele tava adiantado." | `gilvan-30` |
| Kauã Ribeiro | **Kauã Fogueteiro** | 19 | Lookout and radio voice. Films the batismo. | Bleached buzz cut, bucket hat, a walkie on his waistband | "Tão abrindo a geladeira do Neblina." | `city-motoboy` (radio and phone only, no face rig needed) |
| Wallace Nunes | **Sorriso** ("smile") | 35 | Manager of the Borel boca (sales point) and Neblina's childhood friend. **The rat**: he sold Neblina to Ferraz and brought the cop in. | Brand-new, too-white veneers, white polo, white loafers | "Eu não nado, morena. Eu boio." | `faisca` |
| Fábio Andrade | **Fabinho** | 27 | Armed guard at the sales point for six months. **An undercover DOPA officer**, Ferraz's man. | Clean-cut and forgettable. **Black polished lace-up boots** on a hill of slides. | "Não bebo em serviço." | `rafa` (shot in profile or from behind, no face rig) |
| Valdir | **Peixe** | 61 | A fisherman at the Posto 6 fishing colony who takes them out in his boat. | Leathery, a faded fishing cap, rubber boots | "Arranhou." | `gilvan-60` (seen at a distance only) |

**Bit parts:**
- A nurse at Hospital do Leme, heard off-camera only: `joana`.
- The beach girls with Sorriso: `bikini-arpoador` and `bikini-copacabana`.
- Crew soldiers: `protester-masked` and `local-flanelinha`, each with the white armband.
- Borel locals, all new and fictional: Dona Lurdinha (the birosca at the boca), Seu Jurandir (Bar do Jurandir), Neide (the baile kiosk), the DJ and MC at the baile, and four adult dancers who rehearse with Bruna. These are concept art only for now (§11), with placeholder street skins if they are built.
- **Never use** the `coruja-*` skins (Tomé's men), the `crew-*` skins (Aurélio's people), the `streetwalker-*` skins, or any `stripper-*` id in a shipped build.

**Antagonists already in canon:**
- **Tomé and Os Corujas** chase the car in G2 and fire the rockets in G8.
- **Capitão Ferraz** runs Fabinho and buys the raid on the Borel with Tomé's money. This ties to clue C8, "F. – dia 5" ("F., the 5th").
- **Bastos stays clean.**

**Models and cost.** Six new Meshy figures need face rigs: Neblina, Thaís, Bruna, Tiziu, Biel and Sorriso. At about 40 credits each that is **about 240 credits**. Kauã and Fabinho can follow later for another 80 credits, or stay on their placeholders. Nando also needs a face rig, because he now carries an on-camera persuasion beat (today he has only `nando.rioped`). For each sheet, record the tool, prompt, seed, date, outputs and the owner's approval in DEVLOG.md. The owner approves the sheets.

### Turnaround prompts

These use the Davi Vale format (DEVLOG.md:1263, OpenAI ImageGen). Each prompt is the **head** below followed by the **tail**, word for word. Use "his" or "her" in the tail to match the character. The tail differs from Davi's in one place: shorts are allowed, so the last sentence covers torso and hips, not legs. No prompt includes weapons or objects held in the hands. Bruna's costeiro is modelled as a separate prop.

**Tail:**
```
Grounded contemporary Rio design, realistic human proportions. Exactly three separate full-body views, left to right exact FRONT facing camera, {his|her} LEFT PROFILE facing left, exact BACK facing away. Same person, clothes, geometry and strict neutral 35-degree A-pose in all views. Front and rear arms angle down symmetrically off the torso, palms down, fingers readable, feet planted at hip width. Side overlaps far arm naturally. Same orthographic camera scale and aligned soles and crown. Plain pale gray seamless studio background, flat soft light, restrained PBR texture, zero cast shadows. Fit each complete figure inside its equal-width third of the canvas with generous clear gaps, top and bottom margins. No text, grid, crop marks, close-ups, decorations, floor line or extra views. Clothing is fully opaque and continuously covers torso and hips in every view.
```

**Neblina**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Robson "Neblina" Teixeira is an original fictional 36-year-old Brazilian favela crew boss. Tall, lean, hard ropey build, warm brown complexion, pale grey eyes, shaved head with a single razor line above the left ear, thin beard along the jaw, calm unsmiling neutral expression. A shiny burn scar on the left forearm and a small black wasp tattoo on the back of the right hand. He wears a black short-sleeve linen shirt hanging open over a white ribbed tank top, khaki knee-length cargo bermudas, white crew socks and black rubber slides, a thin silver chain with a small round saint medal, and a cheap black plastic digital wristwatch on the left wrist. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice (ElevenLabs Voice Design):* "Brazilian man from Rio de Janeiro, speaking English with a strong Brazilian Portuguese carioca accent. Mid-thirties. Low, quiet, slightly hoarse baritone, unhurried and dry, amused underneath. Short sentences, never raises his voice; gets quieter when angry. Studio quality." If voiced in Portuguese, swap the language clause for "speaking Brazilian Portuguese, carioca". The same swap applies to every voice below.

**Thaís**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Thaís Teixeira is an original fictional 26-year-old Brazilian woman who runs a crew's money. Small, straight-backed, medium-brown complexion, dark eyes, hair slicked into a tight low bun, small gold hoop earrings, long white almond-shaped nails, a thin pale scar on the chin, a tiny black wasp tattoo behind the left ear, cool bored neutral expression. She wears a black long-sleeve fitted crew-neck top, high-waisted straight dark-wash jeans, white platform sneakers and a slim black crossbody bag worn across the body. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice:* "Brazilian woman from Rio de Janeiro, speaking English with a strong carioca accent. Mid-twenties. Low, flat and precise, almost bored; clipped consonants, dry; warmth only when it costs nothing. Studio quality."

**Bruna da Pluma**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Bruna Lopes is an original fictional 24-year-old Brazilian samba show dancer, a passista. Curvy, strong dancer's build with defined calves, warm brown complexion, dark curly shoulder-length hair damp with sweat, long stage lashes, gold glitter on the cheekbones, bright confident neutral expression. She wears an opaque gold sequined long-sleeve high-neck bodysuit, opaque black tights, an oversized black satin bomber jacket worn open over the bodysuit, and gold strappy block-heel sandals. Opaque fabric, simple silhouettes, no feathers, no headpiece, no logos or lettering.
```
*Voice:* "Brazilian woman from Rio de Janeiro, speaking English with a strong carioca accent. Early twenties. Bright, loud and fast, laughs while she curses; a raspy edge from singing all night. Studio quality."

**Tiziu**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Anderson "Tiziu" Lima is an original fictional 35-year-old Brazilian crew enforcer. Small, wiry, very dark complexion, shaved head, sharp watchful eyes, a small gap between the front teeth, suspicious neutral expression. He wears a black long-sleeve compression shirt, grey knee-length cargo shorts, black running shoes, white ankle socks, and a plain white cloth tied around the left upper arm. Opaque fabric, simple silhouettes, no jewelry, no logos or lettering.
```
*Voice:* "Wiry Brazilian man from Rio de Janeiro, mid-thirties, speaking English with a strong carioca accent. Tight tenor, clipped and sarcastic, fast consonants, uses as few words as he can. Studio quality."

**Gordo Biel**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Gabriel "Gordo Biel" Souza is an original fictional 28-year-old Brazilian crew driver and doorman. Huge, broad and heavy-bellied with strong arms, light-brown complexion, buzz cut, patchy chin beard, cheerful easy neutral expression. A pale strap scar across the right shoulder. He wears a sleeveless grey hoodie with the hood down, long black basketball shorts over black leggings, white crew socks and black slides, and a plain white cloth tied around the left upper arm. Opaque fabric, simple silhouettes, no jewelry, no numbers, no logos or lettering.
```
*Voice:* "Very big Brazilian man from Rio de Janeiro, late twenties, speaking English with a strong carioca accent. Big chesty voice, cheerful even when he threatens, laughs at his own jokes. Studio quality."

**Sorriso**
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Wallace "Sorriso" Nunes is an original fictional 35-year-old Brazilian street-business manager. Medium build going soft, light sunburnt complexion, gelled short quiff, clean-shaven, lips slightly parted showing unnaturally even, very white new veneers, eager friendly neutral expression. He wears a tight plain white polo shirt, a thin gold bracelet, white tailored shorts and white leather loafers without socks. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice:* "Brazilian man from Rio de Janeiro, mid-thirties, speaking English with a strong carioca accent. Smooth, a little too friendly, slightly nasal; talks while laughing. Studio quality."

**Fabinho** (optional; otherwise `rafa`)
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Fábio "Fabinho" Andrade is an original fictional 27-year-old Brazilian man who works as a street guard. Fit, clean-cut and forgettable, light-brown complexion, neat short fade, clean-shaven, polite blank neutral expression, square stance. He wears a plain grey T-shirt, black joggers, a small black belt bag worn across the chest, and polished black lace-up leather boots. Opaque fabric, simple silhouettes, no jewelry, no insignia, no logos or lettering.
```
*Voice:* "Brazilian man from Rio, late twenties, speaking English with a light carioca accent. Polite, even, careful, slightly too correct. Studio quality."

**Kauã** (optional; otherwise `city-motoboy`)
```
Create one professional three-view 3D game-character turnaround sheet for DegenCity Rio, landscape wide, based on this text-only brief. Kauã Ribeiro is an original fictional 19-year-old Brazilian favela lookout. Skinny, dark complexion, bleached-blonde buzz cut, a small gold stud in one ear, restless grinning neutral expression. He wears an oversized plain white T-shirt, a black bucket hat, khaki cargo joggers and battered grey running shoes, with a small black handheld radio clipped to the waistband. Opaque fabric, simple silhouettes, no logos or lettering.
```
*Voice:* "Brazilian young man from Rio, nineteen, speaking English with a strong carioca accent. Fast, nasal, excitable; voice cracks when he panics; never stops talking on the radio. Studio quality."

## 6. Missions

**Clock** (one game hour is one real minute):

| Time | Mission |
|---|---|
| 07:52 Day 1 | Breakfast |
| ~08:30 | G1, the club, as the night ends |
| ~09:00 to ~13:00 | G2, the drive. About 12 km, which is about four real minutes of driving inside the square under option (c) |
| ~13:00 | G3 on the laje, while the dancers rehearse for tonight's baile |
| 15:00 | G4. Léo can roam, or hold F on Neblina's sofa to skip to it |
| ~16:30 to 18:00 | G5, golden hour, at Posto 6 and Arpoador |
| ~18:30 | Back on the Borel. The paredão goes up on the laje in the last light |
| ~22:00 to ~05:30 | G6. The baile on the court. Léo can walk it, or hold F at Neide's kiosk to skip to the end. The batismo comes at dawn on Day 2 |
| Wake | The later of **batismo + 6 h** and **Day 2 14:00**, capped so that at least one hour is left before 22:00. A dawn batismo always wakes at 14:00 |
| Wake | G7: **Start the raid** stops the main clock. Then G8, G9 and the ending |

Notes on the clock:
- Trips between Tijuca and Copa outside G2 are cuts, not drives: G4 to G5 (the Borel to Posto 6), G5 back to the Borel, and the drop at Leme after G6. A 12 km drive costs about eight game hours, and a repeat of the tunnel adds nothing.
- The six-hour knockout matches the jail cost the owner called balanced.
- The Day 2 floor keeps the deadline real, so the route can't finish on Day 1 as a cheap speedrun.
- Because the wake time is relative, a player who arrives late never gets a time skip that runs backward.

### G1 · "A última música" (the last song): the club sit-down · Size M
- **Where.** Casa de Show Pluma Dourada, a re-dress of the Boate Vênus interior (interiors.ts:269) at Av. Atlântica × Rua Djalma Ulrich (−1102, 7083).
  - Remove the poles.
  - Add a band riser and a singer's microphone, costeiros on stands, and magenta, gold and cyan light through haze.
  - Gate it behind its own non-adult flag or campaign visibility, not `flags.clubs` (src/content/flags.ts).
- **Authoring preview.** Screenplay act V stages the walk-in and sit-down at `/?story=5.01` on the dev server. The finished room redress also applies to free roam with `?clubs`. The preview uses take 1, the davi-19 body for Neblina, and the carnaval lead with four distinct backing dancers and procedural feather pieces. Its key-slide line follows the staging plan’s Borel destination. The campaign route below still takes the cash to Cabritos.
  - The stage track runs four metres from the singers. The curtain camera follows Léo from behind. The stage-corner stands carry smaller gold and ivory feathers.
  - Thaís sits forward of the backrest on the 46 cm cushion. Her profile keeps the counter in view. The dark lacquer table takes the keys and pistol inserts, and the next reverse sees both men from the table end after Neblina stands.
- **When.** About 08:30 on Day 1, the end of the night.
  - The band is playing the last samba to a nearly empty room, and Bruna leads it.
  - Thaís counts notes at a booth with a whirring note counter.
  - Neblina peels the label off a long-neck bottle.
  - Daylight cuts in when the door opens.
- **Play.**
  - Walk in. Biel blocks the door and pats Léo down (hold F, arms out).
  - Walk to the booth.
- **Cutscene.** The sit-down, as talking heads (rival-scenes.ts meeting pattern).
  - Neblina lends Léo a pistol (`c.arm()`) and walks out through the back corridor in the middle of the scene.
  - The scene ends on the car keys on the table.
- **Fail and recovery.** No fail. If Léo draws a weapon inside, Biel throws him onto the kerb (+30 min) and he retries from the door.
- **Systems.**
  - Reused: interiors, CastPerson scenes, `c.arm()`.
  - New: the club re-dress and speaking rigs for Neblina, Thaís, Bruna and Biel.

### G2 · "Carro errado" (wrong car): the drive · Size L
- **Where.** Copa, then Túnel Rebouças, then Rio Comprido, then the Borel. About 12 km by road.
  - Inland on Rua Djalma Ulrich and along Barata Ribeiro, through the Corte do Cantagalo to the Lagoa, and round the lake on Av. Epitácio Pessoa into the Lagoa mouth of Túnel Rebouças.
  - Through both bores (about 2.8 km), out at Rio Comprido, along Rua Haddock Lobo onto Rua Conde de Bonfim, past Praça Saens Peña, and right into Rua São Miguel to the Borel line.
  - Then up Estrada da Independência do Borel to the Casa do Neblina.
  - None of this is on Aurélio's hill. The old Siqueira Campos and Tabajaras route is retired, and its 12-09 headless check no longer applies.
  - Under map option (c) (§4), play ends at the Cosme Velho mouth on the square's edge. The north bore, the police stop and the climb then become one 10 s clip. Under (b), the north bore is the load into the Tijuca district, and the chase is played to the line.
- **Setup.** Neblina's old white SUV.
  - Thaís sits behind the driver with the bag and a compact pistol, and covers the left side.
  - Bruna sits behind the passenger seat with a revolver, the costeiro across her lap, and covers the right side.
  - Two Coruja bikes and a silver hatchback wait at the corner.
- **Play, phase 1: Corujas.**
  - The chasers come through `traffic.dispatch` (src/world/traffic.ts:497-520).
  - Each girl fires only at a chaser **on her own side within about 25 m**, so the skill is putting the right flank on the target.
  - Ramming knocks riders down.
  - The girls share the car's health; there is no separate health bar for them.
  - Barks are keyed to events (§7).
  - The last Coruja bike catches them inside the Lagoa–Cosme Velho bore. That is the set piece: gunfire echoing off the walls, sparks and the lamps streaking past. The bore needs real tunnel geometry first, because today the road runs over the open hillside (docs/WORLD-HANDOFF.md).
- **Play, phase 2: police, 45 to 60 s.**
  - The gunfire in the tunnel draws 2★ (heat.ts). The viaturas join at the Cosme Velho mouth.
  - Under (b): **entering a box at the foot of Estrada da Independência do Borel, on Rua São Miguel, calls `ctx.clearHeat()` and recalls the units.** On camera, the viatura stops at the speed bump by the boca with its lights still on, and the lookouts at Dona Lurdinha's birosca don't get up. Under (c), the same beat is the clip.
- **Play, phase 3.**
  - A slow climb up Estrada da Independência do Borel. The boca waves the car through when Thaís taps the horn twice. The car passes Bar do Jurandir and the court, where last week's bunting is still up, and pulls in at the house.
- **Fail and recovery.**
  - Fails: the car is destroyed; Léo leaves the car for more than 15 s while chasers are alive; Léo is busted (existing jail rule; the route stays open).
  - A wrong turn only triggers a bark.
  - Recovery points: the club kerb, the Lagoa mouth of the tunnel, and the start of the police phase.
- **Systems.**
  - Reused: traffic dispatch, heat, `clearHeat`.
  - New: a bored Rebouças tunnel inside the square, and either the end-of-play clip (c) or the district transition (b).
  - New: NPCs seated in the car cabin (`CABIN=false` today, src/story/director.ts:16-18) and passengers firing from the windows. Build this from the `fire` pose, tracers and the hit pieces (raid-squad.ts:90).

### G3 · "Não correu" (he didn't run): the vouch · Size S
- **Where.** The Casa do Neblina laje, by the pool. Neblina got there first on a moto.
- **Backdrop.** On the bare half of the laje, four dancers rehearse tonight's baile routine barefoot to a phone on a speaker, under a big midday sky with the Borel's brick houses falling away behind (reference R2, mood only). Bruna steps straight out of the car and into the line, and steps back out for her vouch. The vouch plays over the rehearsal, and the music cuts when Tiziu speaks.
- **Cutscene.**
  - Thaís counts the bag. It's all there, less a back window.
  - The girls vouch with specific facts. Bruna's line depends on what the player did: rammed a Coruja, or only held the wheel. If Léo stopped at a light during the chase, Bruna mentions it.
  - Tiziu turns the win around: "How did the Corujas know which car?"
  - Sorriso comes up the stairs with new teeth.
- **Ends with** "Fica por perto, Santa Marta." (*Stay close, Santa Marta.*) G4 opens at 15:00, or at once if Léo holds F on the sofa.
- **Fail.** None.

### G4 · "O balde" (the bucket): the undercover cop · Size M
- **Where.** The same laje, at a plastic table under the water tanks. A football match is on the radio, and the first speaker cabinets for tonight's paredão are stacked under a tarp.
- **Setup cutscene.**
  - Bruna is cutting Neblina's hair with clippers.
  - Kauã radios in the raid: the Borel, tomorrow at 22:00.
  - Sorriso has been "getting the car" for two hours.
  - The tells come before the window, and nobody remarks on them:
    1. Fabinho turns down a drink "on duty".
    2. One shot frames his **polished black boots** among everyone's slides.
    3. Neblina orders every phone into the bucket. Fabinho keeps his and says "Bathroom".
- **The live window.**
  - Léo is seated with his gun free.
  - A **Stand (F)** prompt is on screen for the whole scene, so the prompt itself gives nothing away. Standing before the draw just gets "Senta." (*Sit.*) and the scene goes on.
  - Fabinho, a `makeGuard` with a long windup (coruja-crew.ts), walks behind Neblina's chair:
    - +0 s: his hand goes under his shirt.
    - +1.6 s: the gun is out.
    - +2.4 s: he fires.

| Outcome | Trigger | Result |
|---|---|---|
| **Kill first** | Léo shoots Fabinho before +2.4 s | **Tiziu becomes the ally.** He gives Léo Fabinho's pistol. |
| **Early shot** | Léo shoots before the draw | Same as kill first, plus two extra lines. |
| **Take the bullet** | Léo presses F after the draw | `ctx.hurt`, then a shoulder bandage for the rest of the route. Tiziu kills Fabinho. **Tiziu becomes the ally.** |
| **Miss** | Léo does neither | Neblina is hit in the arm and wears a sling to the end. Tiziu kills Fabinho. **No ally:** Tiziu uses his belt in G6 (+1 h). |
| **Wrong man** | Léo shoots anyone else | Tiziu kills Léo. Retry from the bucket. |

- **What the ally gives in G8 and G9.**
  - Tiziu rides in the bed of Léo's pickup as a second gun (`runTuning.escort +1`, and real fire, not cosmetic).
  - He fights at Léo's side in the compound.
  - Allies in today's climb follow but don't shoot (rival-climb.ts:448-466), so this needs adapting.
- **All branches close the same way.**
  - Fabinho's phone buzzes on the floor with **"F."** on the screen. Ferraz asks if it's done, and Neblina hangs up without a word.
  - The phone shows that Sorriso brought him in.
  - Sorriso has texted Bruna an invitation to Arpoador.
- **Systems.**
  - Reused: `makeGuard`, `castHit`, `ctx.hurt`, `logDecision` plus a flag.
  - New: the first timed reaction in the game.
  - Optional: 0.6× time during the windup only (decision 7).

### G5 · "Eu boio" (I float): the boat hit · Size L
- **Where.**
  - The fishing colony at Posto 6, on the sand at the Forte end of Copacabana. Verify the placement on the beach arc.
  - Out to Praia do Arpoador, past the Forte point.
  - Back around the point to the colony, about 1 km.
  - Verify that the Arpoador sand, water and beach crowd exist (beach-people.ts). Fallback: Posto 5 sand, with the same beats.
- **Why a boat.** Two DOPA minders sit in a sedan on Av. Francisco Otaviano, so the road is watched and the sea isn't.
- **Undercover.** Neblina and Léo wear fishermen's caps on Peixe's blue wooden boat. Neblina can't swim, which is why Léo goes into the water.
- **Play.**
  1. About 80 m out, Léo rolls over the side, swims to the break and treads water among the swimmers (controller.ts swim and tread). If he gets closer than about 15 m to the sand, the minders spot him and Sorriso bolts early.
  2. Bruna walks Sorriso into the water.
  3. Neblina stands at the bow and takes off his cap. Sorriso sees him, freezes, then runs up the sand toward the sedan: **a window of about 6 s**. Léo shoots from the water. **Firing while swimming is not verified yet.**
  4. Léo swims back under the minders' fire while the beach scatters.
  5. **Reversal.** The police helicopter rounds the Forte (3★, chopper.ts) and Peixe dives overboard. Léo drives the boat, Neblina fires from the stern, and two police launches carry fictional "Patrulha Costeira" marks.
  6. Run the boat up the sand among the blue boats. The fishermen throw a tarp over it, and **heat clears** under the tarp. Peixe is already sitting on the sand, soaking wet.
- **Fail and recovery.**
  - Sorriso reaches the sedan: retry from treading water.
  - Léo dies or drowns: retry from treading water.
  - The hull is destroyed: retry from the boat after the kill.
  - Hitting a bather does **not** fail the mission.
- **Systems.**
  - Reused: swimming, beach crowd, helicopter heat.
  - New, and the biggest item on the route: a drivable boat with arcade physics, and police launches. The hull geometry exists (marina-boats.ts `boatGeometry("launch")`).
  - **Fallback if boats slip:** a 10 s clip of the boat escape, then play resumes on foot at the colony under the helicopter. Léo and Neblina duck under an upturned blue boat, the fishermen drop the tarp, and heat clears there. The fallback never runs into a Zona Sul favela: the crew has no hill on this side of the tunnel.
- **Getting back.** A cut: Biel collects them in the club van on Av. Atlântica, and the next shot is the Borel laje at about 18:30.

### G6 · "Batismo": the baile, then the initiation · Size M
- **Golden hour, about 18:30.** On the laje, the crew stacks the paredão in the last light: black cabinets, horn tweeters and moving-head lights on top, and a hand-painted canvas of a giant wasp hung across the front (reference R1, mood only). Biel tests the bass and the water in the pool shivers. This is a short scene with no play.
- **About 22:00.** An establishing shot of Praça Saens Peña at night: Biel's van collects the MC at the metro stairs. There is no play.
- **The baile, about 22:00 to 05:30.** The court below the house, under bunting, with a face projected huge on the end wall, the DJ's booth and its lit LED sign at the side, the paredão firing down from the laje and a packed crowd (reference R3, mood only). Neblina's crew watches from the raised step along the side wall, and Neide's kiosk is grilling.
  - Léo can walk the baile, buy a skewer, find Bruna dancing and Tiziu watching him. He carries no gun here, because Biel checks everyone at the court gate.
  - Hold F at Neide's kiosk to skip to the end of the night. Nobody fires a gun at the baile, and nothing in it can fail.
- **Where the batismo happens.** The same court at dawn on Day 2, about 05:30. The paredão has stopped, the floodlights click off one by one, and the floor is cans, cups and bunting. About forty people from the end of the night stay on the walls with their phones out.
- **Play.**
  - About 20 s of first-person fists (fp-fists.ts). Biel and two soldiers come at Léo, and Tiziu joins them.
  - Léo can hit back. His health can't drop below 1 until the count ends.
  - If Léo draws a gun, the count restarts.
- **The turn.** At 0:20 Thaís calls time, Neblina checks his watch and says it isn't, and a gun-butt hit cuts to a **10 s clip**. The clip is Kauã's vertical phone video: the last floodlight against a grey dawn, Bruna shouting, and Neblina's watch going in and out of focus.
- **After the clip.** Two lines over black, then the existing capture-to-hospital handoff (ridge-warning.ts:132-143, play.ts:385-397), with the knockout time rule above.
- **Fail.** None. You can't lose a beating.
- **Systems.**
  - Reused: fists and the hospital handoff.
  - New: the count and its HUD, and one clip. The baile needs a crowd on the court, the bunting, the projection and the sound. Under map option (c) it is a set the size of the court.

### G7 · "Alta" (discharge): the hospital wake · Size S
- **Where.** Hospital do Leme (640.5, 5411.5), using the cot pose (seated-clip.ts:13).
  - Bandages: brow stitches and taped ribs, plus the shoulder if Léo took the bullet.
  - Morro da Babilônia rises right above the hospital.
- **Play.** Léo walks out while a nurse calls after him. The whole crew is idling at the kerb:
  - Neblina's lead pickup, with steel plate bolted to the grille;
  - Biel's pickup, with **a Patroa** (the Batuque rotary, or a new belt-fed gun) in the bed;
  - the club van, with Bruna and Thaís;
  - six bikes.
- **Cutscene.** About eight lines. Gear is handed over in the cutscene: a vest from Tiziu if he's the ally, otherwise from Thaís.
  - Thaís has texted Ferraz from Fabinho's phone. This is shown, not said: the screen insert reads *"Tá todo mundo em casa. Pode subir."* (*Everyone's home. Come on up.*) The police will raid an empty Borel.
- **One button: "Start the raid" (Iniciar o ataque).** It stops the main clock (add the route flag beside `rivalMission`, play.ts:453). There is no shop and no second menu, so the stuck van menu the owner hit can't happen on this route.

### G8 · "Bonde" (the convoy) · Size M
- **Where.** From Hospital do Leme along the Leme streets, then up the Babilônia road to the front gate of Alto da Coruja on Rua Mário de Carvalho (1048, 5026). The route is `region.route(hospital, gate)` (police-world.ts:546-561).
- **Play.** `raidRun` (raid-run.ts) with the gun platform on Léo's pickup instead of the helicopter.
  - Gun: `raid-helicopter.ts` spin-up and heat, `ctx.mountedRound`. Pickup art: `raidPickup()`, raid-art.ts:206.
  - Biel drives the pickup.
  - **Corujas fire RPGs from the lajes at Neblina's lead pickup.** Parked cars blow up, and Coruja bikes come up the flanks.
- **No civilian failure.** For this run, drop `runTuning.residents` and skip `fail("residents")` (raid-run.ts:149-156).
- **Fail and recovery.**
  - Fails: the lead pickup's armour runs out (the `rocket: 7` hits rule), or Léo dies.
  - Restart from the foot or halfway (`retreat`, police-world.ts:280).
- **Radio arc.**
  1. Kauã reports the police going up an empty Borel.
  2. The fridge joke.
  3. Then his radio cuts out mid-sentence. Nobody explains it.

### G9 · Alto da Coruja: the compound, the kennel and the bedroom · Size S, or M with allies who shoot
- Reuse the rival assault: the compound (compound.ts, coruja-crew.ts, rival-assault.ts), Farofa at the kennel, and the bedroom standoff (standoff.ts:190-245).
- The Marimbondos replace Aurélio's ally list (rival-climb.ts:32, rival-places.ts:5).
- Tiziu fights beside Léo if he's the ally.
- Keep the canon bedroom beat: Luana says "I opened the door", then the choice *Let Tomé live* or *Raise the gun*.

## 7. Dialogue

PT-BR is written first, in carioca register: *tu* with the third-person verb, *os homi*, *conto*, *barbeiro*, *quebra-mola*. The English subtitle is written so it can also be the voiced line under the project's slang rule (at most three Portuguese words in a row, at clause edges; game-content/story/slang.md). Stage directions are in brackets.

### G1 · Pluma Dourada sit-down
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Biel | Ô, ô. A casa fechou, parceiro. | Whoa. We're closed, parceiro. |
| 2 | Léo | Vim falar com o Neblina. | I'm here to see Neblina. |
| 3 | Biel | Ninguém aqui conhece Neblina. | Nobody here knows a Neblina. |
| 4 | Neblina [off, not looking up] | Deixa. Revista ele. | Let him in. Pat him down. |
| 5 | Biel [holding up Léo's things] | Quarenta conto e um celular rachado. Tá rico, hein. | Forty reais and a cracked phone. Loaded, huh. |
| 6 | Neblina [to the band] | Mais devagar, Juca. Ela não é cavalo. | Slower, Juca. She's not a horse. |
| 7 | Bruna [on stage, not breaking step] | Se eu fosse cavalo, tu já tinha me vendido. | If I was a horse, you'd have sold me already. |
| 8 | Neblina | Senta. Fala rápido, que eu tô indo dormir. | Sit. Talk fast, I'm going to bed. |
| 9 | Léo | O Tomé levou minha mulher. E meu cachorro. | Tomé took my woman. And my dog. |
| 10 | Neblina | Do cachorro eu sinto muito. | Sorry about the dog. |
| 11 | Thaís [counting, not looking up] | É o da Luana. Do Santa Marta. | That's Luana's guy. From Santa Marta. |
| 12 | Neblina | Ah. Todo mundo sabe da Luana, menos tu. | Ah. Everybody knows about Luana except you. |
| 13 | Léo | Ele quer cem mil até amanhã, dez da noite. Eu vou subir lá de qualquer jeito. | He wants a hundred grand by ten tomorrow night. I'm going up there either way. |
| 14 | Neblina | Sozinho tu sobe e desce num saco. | Alone, you go up and come down in a bag. |
| 15 | Neblina | Tu dirige? | You drive? |
| 16 | Léo | Moto. | Bikes. |
| 17 | Neblina [slides keys across] | A Thaís e a Bruna levam a semana da casa pro Borel. Tem dois Corujas na Djalma Ulrich esperando esse carro. | Thaís and Bruna take the week's takings up to the Borel, in Tijuca. Two Corujas on Djalma Ulrich are waiting for that car. |
| 18 | Léo | E a minha? | And mine? |
| 19 | Neblina | Primeiro as minhas. | Mine first. |
| 20 | Bruna [off the stage, sweating, sizing Léo up] | Esse é o motorista? Tem cara de quem para no amarelo. | That's the driver? He looks like he stops on yellow. |
| 21 | Neblina [slides a pistol across, already standing] | Emprestada. | It's a loan. |
| 22 | Léo | E tu? | And you? |
| 23 | Neblina [walking into the back corridor] | Eu já fui. | I'm already gone. |
| 24 | Thaís [zipping the bag] | Se arranhar o carro, tu paga. Se me arranhar, ele te mata. | Scratch the car, you pay. Scratch me, he kills you. |

### G2 · Chase barks (by event; two variants where the event repeats)
| Event | Speaker | PT-BR | EN |
|---|---|---|---|
| Start | Thaís | Corta pelo Cantagalo, depois o Rebouças. Não para em sinal. | Through the Cantagalo cut, then the Rebouças tunnel. Don't stop at lights. |
| Chaser on the left | Thaís | Moto na minha. Encosta. | Bike on my side. Get me close. |
| Chaser on the right | Bruna | Moto colando! Na direita, me dá ele! | Bike on us! Right side, give him to me! |
| Incoming fire | Thaís | Abaixa a cabeça, Santa Marta. | Head down, Santa Marta. |
| Bruna misses | Bruna | Errei! Porra, errei! Ele tá rindo de mim! | Missed! Porra, missed! He's laughing at me! |
| After a Bruna miss | Thaís | Conta as balas, Bruna. | Count your rounds, Bruna. |
| Bruna hits | Bruna | Pegou! Tchau, coruja! | Got him! Bye-bye, owl! |
| Thaís hits (counts like cash) | Thaís | Um. / Dois. / Três. | One. / Two. / Three. |
| Car chaser | Thaís | Carro prata atrás. No pneu, não no vidro. | Silver car behind. The tyre, not the glass. |
| Ram chance | Bruna | Bate nele com a porta! Com a porta! | Hit him with the door! The door! |
| Reload | Thaís | Recarregando. Não freia. | Reloading. Don't brake. |
| Trunk hit | Thaís | Tão acertando a mala. A semana tá na mala. | They're hitting the boot. The money's in the boot. |
| Hard swerve | Bruna | Barbeiro! Minha pluma tá no teu banco! | Learn to drive! My feathers are on your seat! |
| Crash | Thaís | Tu dirige moto, né? Dá pra ver. | You ride bikes, right? It shows. |
| Speed bump | Bruna | Quebra-mola! Quebra-mola! | Speed bump! Speed bump! |
| Stops at a light with chasers | Bruna | Tá parando no amarelo?! | You're stopping on yellow?! |
| Car badly hit | Bruna | Ai, porra, pegou no braço. Tô bem, tô bem, dirige! | Ow, porra, it got my arm. I'm fine, I'm fine, drive! |
| Siren | Bruna | Sirene. Pronto, agora os homi. | Sirens. Great, now the cops. |
| Siren | Thaís | Sai na São Miguel e sobe o Borel. Lá eles não sobem. | Off at São Miguel, straight up the Borel. They don't come up there. |
| Line crossed, viatura stops | Bruna [out of the window] | Tchau, tio! Beijo pra tua mãe! | Bye, officer! Kiss your mum for me! |
| Wrong way | Thaís | Errado. Volta. | Wrong way. Turn around. |
| Léo out of the car | Thaís | Volta pro carro, Santa Marta. | Back in the car, Santa Marta. |
| Entering the tunnel | Bruna | Túnel! Agora ninguém corre. Nem eles. | Tunnel! Nobody's running now. Not them either. |
| First shot inside the tunnel | Bruna | Tô surda! Porra, tô surda! | I'm deaf! Porra, I'm deaf! |
| Out at Rio Comprido | Thaís | Haddock Lobo, depois a Conde de Bonfim. Reto. | Haddock Lobo, then Conde de Bonfim. Straight on. |
| At the boca | Thaís [taps the horn twice] | Buzina duas vezes. É a gente. | Two on the horn. It's us. |

### G3 · The vouch (Casa do Neblina laje)
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Neblina [in a pool chair] | Demoraram. | You took your time. |
| 2 | Bruna [stepping out of the rehearsal line] | Demoraram? A gente tomou tiro de Copa até a Tijuca! | Took our time? We got shot at from Copa to Tijuca! |
| 3 | Thaís [tips the bag out on the plastic table] | Tá tudo aqui. Menos duzentos, que é o vidro de trás. | It's all here. Minus two hundred. That's the back window. |
| 4 | Neblina | E aí? Ele correu? | So? Did he run? |
| 5a | Bruna [if Léo rammed a Coruja] | Correu nada. Derrubou um coruja com a porta. | Run? He knocked an owl off with the door. |
| 5b | Bruna [otherwise] | Correu nada. Segurou o volante com bala entrando. | No. He held the wheel with rounds coming in. |
| 6 | Bruna [if Léo stopped at a light] | E parou no amarelo uma vez só. | And he only stopped on yellow once. |
| 7 | Thaís | Não correu. | He didn't run. |
| 8 | Tiziu [from the stairs] | Bonito. Agora me explica como os Corujas sabiam qual carro. | Lovely. Now explain how the Corujas knew which car. |
| 9 | Sorriso [coming up, all veneers] | Quem é o playboy? | Who's the pretty boy? |
| 10 | Thaís [not looking up] | Dente novo, Sorriso? Pagou com o quê? | New teeth, Sorriso? Paid with what? |
| 11 | Sorriso | Com o meu, ué. | My own money, duh. |
| 12 | Neblina [to Léo] | Fica por perto, Santa Marta. | Stay close, Santa Marta. |

### G4 · The bucket
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Kauã [radio] | Neblina, papo reto: operação marcada. Amanhã, dez da noite. Aqui no Borel. | Neblina, papo reto: raid's booked. Tomorrow, ten at night. Here on the Borel. |
| 2 | Neblina [head bowed for the clippers] | Quem falou? | Says who? |
| 3 | Kauã | A faxineira da delegacia. O sobrinho dela mora aqui. | The cleaner at the station. Her nephew lives up here. |
| 4 | Neblina | Tomé paga. Ferraz sobe. | Tomé pays. Ferraz comes up. |
| 5 | Bruna [clippers] | Fica parado, senão fica torto. | Hold still or it comes out crooked. |
| 6 | Tiziu | Cadê o Sorriso? | Where's Sorriso? |
| 7 | Thaís | Foi buscar o carro. Faz duas horas. | Went to get the car. Two hours ago. |
| 8 | Tiziu [pushes a can across] | Bebe aí, Fabinho. | Have a drink, Fabinho. |
| 9 | Fabinho | Não bebo em serviço. | I don't drink on duty. |
| 10 | Tiziu | Serviço? | Duty? |
| 11 | Fabinho | Modo de falar. | Figure of speech. |
| — | [Shot: polished black boots under the table among the slides. No line.] | | |
| 12 | Neblina | Biel, passa o balde. Celular de todo mundo. | Biel, pass the bucket. Everybody's phone. |
| 13 | Bruna [drops hers in] | Quem ler minhas mensagens morre. | Whoever reads my messages dies. |
| 14 | Fabinho [stands, phone still in his pocket] | Vou no banheiro. | Bathroom. |
| 15 | Neblina [only if Léo stands before the draw] | Senta. | Sit. |

*Kill first*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 16 | Tiziu [turns the boot over with his toe] | Coturno. Ninguém olhou o pé dele. | Police boots. Nobody looked at his feet. |
| 17 | Neblina [wiping his cheek] | Seis meses. Eu fui no aniversário da filha dele. | Six months. I went to his daughter's birthday. |
| 18 | Neblina [touches his half-cut hair] | Termina, Bruna. | Finish it, Bruna. |
| 19 | Tiziu [hands Léo the pistol] | Fica com a dele. É melhor que a do Neblina. | Keep his. It's better than Neblina's. |
| 20 | Neblina | Eu ouvi isso. | I heard that. |

*Early shot (adds two lines before line 16)*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 21 | Thaís | Tu atirou antes de saber. | You shot before you knew. |
| 22 | Tiziu [pulls the pistol from Fabinho's waistband] | Mas acertou. | You were right, though. |

*Take the bullet*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 23 | Neblina [pressing a bar towel on Léo's shoulder] | Aperta. | Press. |
| 24 | Tiziu | Tá vivo? | Alive? |
| 25 | Léo | Tô. | Yeah. |
| 26 | Neblina [doesn't let go of the towel] | Burro. | Idiot. |
| 27 | Tiziu [drops Fabinho's pistol in Léo's lap] | Na próxima, pula mais rápido. | Next time, jump faster. |

*Miss*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 28 | Neblina [clutching his arm] | Tu tava sentado do lado. | You were sitting right next to me. |
| 29 | Thaís | Ele é novo, Robson. | He's new, Robson. |
| 30 | Neblina | Novo morre. | New gets killed. |

*All branches*
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 31 | Ferraz [phone on the floor, "F." on screen] | Fabinho? Tá feito? | Fabinho? Is it done? |
| — | [Neblina ends the call. No line.] | | |
| 32 | Tiziu [scrolling the phone] | Quem trouxe ele foi o Sorriso. | Sorriso's the one who brought him in. |
| 33 | Thaís | Dente novo. | New teeth. |
| 34 | Bruna [her phone, out of the bucket] | O Sorriso me chamou pra praia. Arpoador, com champanhe. | Sorriso's asked me to the beach. Arpoador, with champagne. |
| 35 | Neblina | Responde que tu vai. | Tell him you're coming. |
| 36 | Tiziu | Tem dois homi num carro na Francisco Otaviano. Por terra não chega. | Two cops in a car on Francisco Otaviano. You can't get there by road. |
| 37 | Neblina | Então vai de barco. | Then it's the boat. |

### G5 · The boat
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Peixe | Cinquenta pela tarde. Gasolina é por fora. | Fifty for the afternoon. Petrol's extra. |
| 2 | Neblina [hands Léo a cap, then the pistol in a zip bag] | Tira do saco só na hora. | Keep it in the bag till it's time. |
| 3 | Neblina [as Léo goes over the side] | Fica depois da arrebentação. Espera a Bruna. | Stay past the breakers. Wait for Bruna. |
| 4 | Bruna [on the sand, loud] | Vem, Sorriso! A água tá uma delícia! | Come on, Sorriso! The water's lovely! |
| 5 | Sorriso [wading in, bottle in hand] | Eu não nado, morena. Eu boio. | I don't swim, gorgeous. I float. |
| — | [Neblina stands at the bow and takes off his cap.] | | |
| 6 | Sorriso [freezes] | Neblina? | Neblina? |
| 7 | Beach girl [after he drops] | Ele falou que era advogado! | He told me he was a lawyer! |
| 8 | Peixe [the helicopter rounds the Forte; he goes over the side] | Tenho sessenta e um anos, Neblina! Teu X9 não vale um dente meu! | I'm sixty-one, Neblina! Your rat's not worth one of my teeth! |
| 9 | Neblina | Tu pilota barco? | You drive boats? |
| 10 | Léo | Moto. | Bikes. |
| 11 | Neblina | Então finge que é moto. | Then pretend it's a bike. |
| 12 | Neblina [bark: launch] | Lancha na direita. Corta pelo raso. | Launch on the right. Cut through the shallows. |
| 13 | Neblina [bark: helicopter] | Helicóptero. Não anda reto! | Chopper. Don't go straight! |
| 14 | Neblina [bark: past the point] | Pros barcos azuis. | Into the blue boats. |
| 15 | Fisherman [dragging the tarp over] | Mais um barco azul. | One more blue boat. |
| 16 | Peixe [already on the sand, soaked, thumb along the hull] | Arranhou. | You scratched her. |

### G6 · Batismo
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Biel [cracking his knuckles] | Batismo, Santa Marta. Vinte segundos. Pode revidar. | Initiation, Santa Marta. Twenty seconds. You can hit back. |
| 2 | Biel | Protege os dentes da frente, que são os caros. | Cover your front teeth, they're the expensive ones. |
| 3 | Neblina [thumb on his watch] | Valendo. | Go. |
| 4 | Bruna [on the wall] | Na cara não, que ele é bonitinho! | Not the face, he's cute! |
| 5 | Tiziu [took-the-bullet branch only, low] | Ombro não. | Not the shoulder. |
| 6 | Biel [if Léo draws] | Arma não. Do zero. | No guns. From zero. |
| 7 | Thaís | Deu vinte, Robson. | That's twenty, Robson. |
| 8 | Neblina [looking at his watch] | Deu não. | No it isn't. |
| — | [Gun butt. Kauã's phone clip, 10 s.] | | |
| 9 | Biel [over black] | Ele não acorda, Robson. | He's not waking up, Robson. |
| 10 | Neblina [over black] | Leva pro Leme. Larga na porta. | Take him to Leme. Leave him at the door. |

### G7 · Hospital do Leme
| # | Speaker | PT-BR | EN |
|---|---|---|---|
| 1 | Nurse [off] | Seu Léo! O senhor não teve alta! | Seu Léo! You haven't been discharged! |
| 2 | Biel [pickup window] | Bom dia, cria. | Morning, cria. |
| 3 | Léo | Que horas são? | What time is it? |
| 4 | Thaís [holding up Fabinho's phone] | Mandei. | Sent it. |
| — | [Insert: message to "F.": "Tá todo mundo em casa. Pode subir."] | | |
| 5 | Biel | Foi mal a coronhada. O relógio dele tava adiantado. | Sorry about the gun butt. His watch was fast. |
| 6 | Neblina | Meu relógio tá certo. Tu vai na caçamba. | My watch is right. You're in the back. |
| 7 | Biel [slaps the mounted gun] | Essa é a Patroa. Hoje tu encosta nela. | This is the Missus. Today you get to touch her. |
| 8a | Tiziu [ally; hands over a vest] | Era do Fabinho. | Was Fabinho's. |
| 8b | Thaís [no ally; throws a vest] | Veste. | Put it on. |

### G8 · Convoy radio and barks
| Event | Speaker | PT-BR | EN |
|---|---|---|---|
| Start | Kauã | Coé, bonde. Tô na escuta até a bateria acabar. | Coé, bonde. I'm on the radio till the battery dies. |
| Climb begins | Kauã | Laje da Babilônia acesa. Tem gente de tubo no ombro. | Babilônia rooftops are lit. Guys with tubes on their shoulders. |
| Launcher spotted | Biel | Tubo! Laje da direita! | Rocket! Right-hand roof! |
| Launcher spotted | Thaís | Caixa d'água. Um em cima. | Water tank. One on top. |
| Lead hit | Neblina | Tomei. Ainda anda. | Took one. Still rolling. |
| Lead armour low | Neblina | A frente aguenta mais duas. | The front takes two more. |
| Near miss on the pickup | Biel | Arranharam a Patroa! Quem foi? Aponta quem foi! | They scratched the Missus! Who did it? Point him out! |
| Bikes on the flank | Bruna [van window] | Segura a da esquerda, a da frente é minha! | Hold the left one, the front one's mine! |
| Reload, ally | Tiziu | Recarrega. Eu seguro. | Reload. I've got it. |
| Reload, no ally | Bruna | Recarrega rápido, Santa Marta! | Reload faster, Santa Marta! |
| Mid-climb | Kauã | Fogos no Borel! Os homi tão subindo a São Miguel! | Fireworks on the Borel! The cops are coming up São Miguel! |
| Later | Kauã | Acharam o Borel vazio. Tão abrindo a geladeira do Neblina. | They found the Borel empty. They're opening Neblina's fridge. |
| Later | Neblina | Deixa. Só tem cerveja. | Let them. It's only beer. |
| Near the gate | Kauã | Ih. Me viram. Tão subindo pro— [static] | Uh-oh. They've seen me. They're coming up to— [static] |
| Near the gate | Thaís | Kauã? Kauã. | Kauã? Kauã. |
| Near the gate | Neblina | Depois. | Later. |
| Restart | Thaís | De novo. | Again. |
| Gate | Neblina | Biel, não freia. | Biel, don't brake. |

### G9 · Standoff
Keep the canon lines in standoff.ts:196-242. Two optional additions:

| Speaker | PT-BR | EN |
|---|---|---|
| Tomé [seeing the vest] | Santa Marta de colete. A Luana vai adorar. | Santa Marta in a vest. Luana's going to love this. |
| Luana [touching the "L." chain, before "I opened the door"] | Ele pagou o telhado, Léo. | He paid for the roof, Léo. |

## 8. The legitimate route: Aurélio, honest work

**Recommendation: the Aurélio route ends by paying the ransom (Fetch), with no assault on Tomé.**
- Aurélio's own paid jobs come first.
- Then he vouches Léo into Duda's four R$ 25,000 runs.
- If every job was on time and Léo is still short on Day 2 evening, Aurélio fronts the rest.
- Léo pays at the gate. Farofa comes home and Luana stays, as in the canon Fetch ending.
- The war material (vans, allies, climb, table films) moves to the gang route.
- Aurélio's current look, the soft boteco owner the owner rejected for a gang boss, fits a legit employer, so he needs no remodel.

**Alternative:** keep the route's own climb against Tomé after the money is in hand. This is not recommended. It turns "earn it" back into a war and makes the route the same as the gang route.

### What changes, step by step

| Step (`steps.rival` today) | Defined in | Legit route |
|---|---|---|
| 0 sit-down | rival.ts:135-137, rival-scenes.ts:50-58 | **Re-voice.** He offers work, not his people. Drop the war lines (brief #2-4) and drop `c.arm()`. |
| 1-4 errands: Luz, Sabiá, the ride back, Bete | rival.ts:138-168, copa-workplaces.ts:10-11 | **Keep the mechanics and places; re-voice as priced jobs.** Raise the pay to about R$ 10,000 in total, then hand off to Duda. |
| 5-7 tunnel ambush, rescue, ledger | rival.ts:169-188, rival-ambush.ts, rival-scenes.ts:59-87 | **Keep** as the route's one fight: Aurélio's SUV is boxed in at Túnel Velho. Clue C8 stays. Re-voice brief lines #5-9 and #19. |
| 8 vans and bar-tab shop | rival.ts:90-130, rival-places.ts:4-10 | **Cut from Aurélio.** The gang route uses the hospital-kerb button instead. |
| Optional: kilos for a sixth ally | rival.ts:232-236 | **Cut.** |
| 9 climb, assault, kennel, yard | rival-climb.ts, rival-assault.ts, compound.ts | **Move to the gang route** (G8 and G9). |
| 10 standoff and table films | standoff.ts, rival-epilogue.ts, timeline.json | **Move to the gang route**, recast (§9). |
| Lead label, `rivalLead`, Léo's pick line | play.ts:36, rival-places.ts:30, play.ts:222 | Re-word (§1). |
| Nando's Aurélio lines | dialogue.ts:6, opening-ride.ts:88-91 | Re-voice. Drop "carried my avó's shopping". |
| Aurélio's phone replies, closing call | contacts.ts:84-85, rival.ts:42-52 | Re-voice. |
| armoryLine, climb line, resident bark | rival.ts:27, rival.ts:125, rival-climb.ts | Cut from Aurélio. |

Voice-index rule: add each new line to `src/campaign/voice-index.json` by hand. A full `tools/voice/campaign.py` run rewrites the whole index. PT-BR subtitles go in `src/content/subtitles-pt-BR.json`, keyed by the English line.

### Sample replacement lines
| Replaces | Speaker | PT-BR | EN |
|---|---|---|---|
| step 0 | Aurélio [at the bar door] | Arma aqui dentro não. Deixa com o Valmir, pega na saída. | No guns in here. Leave it with Valmir, get it on the way out. |
| step 0 | Aurélio | Quanto tu tem? | How much have you got? |
| step 0 | Léo | Quarenta conto. | Forty reais. |
| step 0 | Aurélio | Então começa agora. | Then you start now. |
| step 1 (rival-scenes.ts:56) | Aurélio | A Luz precisa de quarenta quentinhas no Quiosque da Volta antes do meio-dia. Paga na entrega. | Luz needs forty lunch boxes at Quiosque da Volta before noon. Cash on delivery. |
| step 1 (rival.ts:141) | Luz | Se chegar fria, o desconto sai do teu. | If they get there cold, the discount comes out of yours. |
| step 3 (rival.ts:150) | Sabiá | Dois mil na entrega. Fiado não. | Two grand on delivery. No credit. |
| any payout | Aurélio | Tá contado. Conta de novo na minha frente. | It's counted. Count it again in front of me. |
| late delivery | Aurélio | Atrasou dez minutos. Dez reais a menos. | Ten minutes late. Ten reais off. |
| handoff to Duda | Aurélio | A Duda no Farol paga vinte e cinco por corrida. Eu ligo pra ela. Se tu atrasar uma vez, eu nunca mais ligo. | Duda at the Farol pays twenty-five a run. I'll call her. You're late once, I never call again. |
| step 5 call (rival.ts:300) | Aurélio | Real Grandeza. Me fecharam no túnel. Vem logo. | Real Grandeza. They boxed me in at the tunnel. Come now. |
| if Léo has been to Pluma | Aurélio | O Neblina te ofereceu carro? Carro dele vai pra Tijuca e volta sem motorista. | Neblina offered you a car? His cars go to Tijuca and come back without the driver. |
| Day 2 evening, every job on time, still short | Aurélio | Falta quanto? Eu cubro. Me paga em um ano. | How much short? I'll cover it. Pay me back in a year. |
| phone (contacts.ts:84-85) | Aurélio | Passa aqui. Tem serviço. | Come by. There's work. |
| dialogue.ts:6 | Nando | Lá no alto da Tabajaras. O bar do Aurélio. Fala que é meu amigo. | Top of the Tabajaras. Aurélio's bar. Say you're my friend. |

## 9. How the gang route ends against Tomé

**Recommendation: keep the canon standoff and recast both table films with Neblina and Tiziu in place of Aurélio and Valmir.**
- Every line in both films is rewritten.
- The narrator's table morals are removed. The long table stays on the Alto da Coruja pool terrace as a set, and nobody talks about it.
- The structure stays as approved: sparing and killing are opposites, and people are gained or lost across the time cards.
- The ending is tied to clue C8, "F. – dia 5".

| | **Spare: "Dia cinco" (the fifth)** | **Kill: "A cadeira" (the chair)** |
|---|---|---|
| Standoff | Canon: "You live, Tomé… you collect for me." / "Dead men don't pay." Luana is sent off the hill. | Canon: Léo shoves Luana and fires. Her hand goes to his shoulder. |
| Neblina walks in | To Tomé: "Dia cinco tu desce e paga o Ferraz. Igual sempre. Depois sobe com o resto." (*On the fifth you go down and pay Ferraz. Like always. Then bring the rest up here.*) Tomé: "Pra tu?" (*To you?*) Neblina, nodding at Léo: "Pra ele." (*To him.*) | Looks at the body: "Pronto." (*Done.*) |
| SIX MONTHS LATER | The DOPA counter at Posto 6. Léo slides an envelope across the glass and Ferraz counts it: "Tá certo." (*It's right.*) Farofa waits on the bike outside. | The long table: Neblina at the head, Tiziu, Léo, Luana. Luana, low, to Léo: "Metade é dele por quê?" (*Why does he get half?*) |
| THE FOLLOWING SUMMER | Léo is the bagman on every fifth. Tomé's money passes through his hands. Nando's canon call: "Six months, Léo. Now you remember my number?" | Two shots off-screen, staying on Farofa (the canon betrayal, recast). Luana on the boat. The chairs are empty and Farofa is in the doorway. Nando, on the phone: "Tão falando que o Neblina morreu. Me diz que não foi tu." (*They're saying Neblina's dead. Tell me it wasn't you.*) Léo hangs up. |
| What it costs | He got the dog and became the man who carries the envelope. | He got the hill and the woman, and he ends up alone with the dog. |

**Alternative.**
- **Kill, "A casa no morro" (the house on the hill).** Neblina gives Léo Tomé's house to run. Luana stays and asks "Aqui ninguém tem medo, né?" (*Nobody's afraid up here, right?*), and Léo doesn't answer.
- **Spare, "O troco" (the change).** Tomé walks down the hill broke and Luana follows him. Neblina drops exactly R$ 100,000 from Tomé's safe at Léo's feet, with nobody left to pay it to.
- These need new films rather than recasts, and they drop the "Dia cinco" thread.

Endings follow the existing rules: real places, talking heads in the engine, action only as frame-checked 10 s clips, time cards over black, and every line voiced and skippable.

## 10. Open decisions for the owner

| # | Decision | Recommended default |
|---|---|---|
| 1 | **Voice language.** The game voices English with Rio slang; this route is written Portuguese first. | Voice the English column so it matches the rest of the cast; the PT-BR column becomes the pt-BR subtitles. Audition the G1 scene in both languages first and pick by ear. Don't mix languages inside the route. |
| 2 | **Track mapping.** | The gang takes the `rival` track. Aurélio's errands merge into `money` with Duda. Three leads, no fourth `Track`. |
| 3 | **Base on Morro do Borel, Tijuca** (§3). The owner ruled out the same hill as Aurélio's bar. | Borel. The routes share no place: the gang drives Rebouças to Tijuca, and Aurélio stays on the Tabajaras. Turano is the fallback if a Tijuca district proves too costly. |
| 4 | **"Jumped in" as a batismo** on the football court with a watch that runs over. | Yes, at dawn on the empty court after the crew's baile. |
| 5 | **Who fires the RPGs.** | Corujas on Babilônia fire at the gang convoy. The police raid lands on an empty Borel and is heard only on the radio. |
| 6 | **The undercover cop's boss.** | Ferraz (the "F." contact, clue C8). Bastos stays clean. |
| 7 | **The reaction window.** | The Stand prompt is up for the whole scene, F after the draw takes the bullet, and the draw lasts 2.4 s. Ship without slow motion; add 0.6× during the windup if playtests show most players miss it. |
| 8 | **Killing an undercover officer** (G4 kill branch) for the OpenGame entry. | Keep both branches. Taking the bullet gives the same reward without the kill. |
| 9 | **Boats.** | Build the drivable boat and the police launches. If they slip, use the G5 fallback (a clip, then the tarp on foot at the colony). Check that Léo can fire while swimming before anything else. |
| 10 | **Knockout time.** | Wake at the later of batismo + 6 h and Day 2 14:00, with at least one hour left before 22:00. No ally adds 1 h. |
| 11 | **Civilian failure.** | None in the G8 convoy, as you asked. The on-foot compound keeps its existing five-resident rule unless you want that off too. |
| 12 | **Endings.** | Recast the long table and chair films with Neblina and Tiziu and rewrite every line ("Dia cinco" / "A cadeira"). |
| 13 | **How the legit route ends.** | Fetch: pay the ransom. Aurélio fronts the shortfall only if every job was on time. |
| 14 | **Models.** | Six Meshy figures with face rigs (about 240 credits), plus a face rig for Nando. Kauã, Fabinho and Peixe stay on placeholder skins for now. |
| 15 | **The club.** | Re-dress Boate Vênus as Pluma Dourada: remove the poles and gate it behind its own non-adult flag. Rename the `stripper-*` ids before any jam build. |
| 16 | **Name checks.** | Check Neblina, Os Marimbondos, Sorriso, Pluma Dourada, Tem de Tudo da Lurdinha, Bar do Jurandir and Barraca da Neide against real Rio factions, nicknames and venues before recording, and against real bars in Tijuca in particular. The repo has no collisions. |
| 17 | **How Tijuca gets into the game** (§4). | (c) concept art, small sets and clips now; (b) a Tijuca district through the Rebouças bore once the route is approved. Never (a), because a region rebake loses the Babilônia survey rows. |
| 18 | **Concept art before models.** | Paint the place list in §11 first and have the owner review it. No Tijuca geometry is built until the owner approves. |

## 11. Concept art place list

The owner asked for concept art first, not models. The full briefs are in `artifacts/private-authoring/gang-route/places/places.json`. That folder is private and git-ignored, and the briefs never go into src/ or public/. Every brief is a cinematic landscape painting in the same gritty, realistic AAA open-world crime register as the cast concepts. Each one carries its own style header and avoid list: no text, no logos, no real people, no children, and no red, green or yellow crew colours. The three reference photos guide mood and composition only.

| id | Place | Mission | Mood source |
|---|---|---|---|
| `borel-compound-day` | Casa do Neblina at the top of the Borel, hot midday, from the road below | G2/G3 | — |
| `borel-laje-paredao-golden` | The paredão going up on the laje edge at golden hour, Maracanã in the haze | G6 | R1 |
| `borel-laje-rehearsal` | Bruna, Thaís and three original adult dancers rehearsing barefoot on the laje | G3 | R2 |
| `borel-quadra-baile-night` | The baile on the court: bunting, projection wall, LED rig, crowd, Neblina's crew on the side step | G6 | R3 |
| `borel-boca-line` | The boca on Rua São Miguel, the viatura stopped at the speed bump | G2 | — |
| `birosca-lurdinha` | Tem de Tudo da Lurdinha, the birosca at the boca | G2 | — |
| `bar-do-jurandir` | Bar do Jurandir halfway up: sinuca, karaokê, football, Tiziu at the counter | G3-G4 | — |
| `reboucas-tunnel-chase` | The chase inside Túnel Rebouças | G2 | — |
| `saens-pena-night` | Praça Saens Peña at night, Biel's van at the metro | G6 | — |
| `quadra-dawn-batismo` | The batismo at dawn on the empty court after the baile | G6 | R3 (aftermath) |
| `crew-laje-tijuca` | Re-brief of the crew group shot, set on the Borel laje at dusk with the forest behind and Tijuca below | cast | — |

The cast sheet's shared style line (`concepts/sheet.json`) still says "Morro dos Cabritos, a favela above Copacabana". Change it to the Borel before any more cast concepts are painted.

*Unrelated stale line found while researching: docs/ENDINGS.md:16 still places Aurélio on Rua Jupira in Santa Marta. He has been at the top of Ladeira dos Tabajaras since 2026-12-09.*
