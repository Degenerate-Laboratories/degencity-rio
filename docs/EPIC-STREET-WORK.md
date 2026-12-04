# E11 · Street Work (the gamification epic)

Written 2026-11-30 from the owner's request, revised the same day after review. One branch per gate (`epic/e11-g1-…`), each gate playable for review. E10 is not used; this is E11.

**Owner's brief.** Drop the script for now. Make the game directional and progressive with plain busy work: go to a person, short dialog, buy what the job needs at a named shop, do the job somewhere else, go back and get paid. Clear markers and a road line to every target. Lots of little shops (many açaí bars and head shops) all over the map, quick interiors, and at least 2–3 hours of play. Keep it very basic.

## Goal and pitch

Ten givers hand out 44 short jobs across the map, tier by tier, from Lapa to Arpoador. Every job has the same four beats. Each one pays, counts toward rank, and sends you somewhere new. Rank opens the next givers and guns; the shops give the cash somewhere to go. The main chain is sized to at least 2 h at 30 m/s (measured by `check-jobs --plan`, below); discovery, Duda's deliveries and Chaos add about another hour.

**The screenplay is shelved, not deleted.** `src/story/`, `make story` and `make check-story` stay as they are, behind `?campaign=1` and `?story=<id>` (main.ts:99-102). Nothing in this epic runs through the director. Its `quiet` flag switches off the money loop (director.ts:29, 243), so jobs never depend on it. Cast names and homes come from `src/content/cast.ts`, for flavour only. Job lines are new 2–4 line captions, each voiced in Portuguese by a bundled recording (`public/sound/lines/`, made with `tools/voice/lines.py`) and subtitled in English.

## Core loop and mission grammar

**One template, enforced by the data shape.**

```
giver (2–4 lines) → NEED: exactly one `buy` at a named shop → TASK: exactly one step → giver (turn in, paid)
```

A job is one record in `src/content/jobs.ts`. Giver dialog and turn-in are implied by `giver`:

```ts
{ id:"nando-2", giver:"nando", tier:1, title:"Ferro",
  open:["NANDO: Porta, dois seguranças, um cofre. Três.", "NANDO: Falta um ferro. Armaria, ali na praça."],
  need:{buy:"sidearm", shop:"armaria", price:400},
  task:{goto:"largo-lapa", take:"envelope"},
  close:["NANDO: Um envelope. Conta comigo: um."], pay:250 }
```

`check-jobs` lints every record: one `need.buy`, one `task`, every shop id present in `shops.json` (or `armaria`), `take` only inside `task`.

**Step types (closed set of four), plus one turn-in flag.**

| Step | Completes when | Reuses | Fail / retry |
|---|---|---|---|
| `buy` {shop, item, price} | F at the counter and `wallet.spend()` returns true (money.ts:20). Guns: the existing panel plus `gun.owns(id)` (city-gun.ts:265) | Shop kit (G1), `#shop` panel generalised (venues.ts:90-123) | Can't afford: "Falta R$ X" plus the radar nearest cash. Never fails |
| `goto` {at, r=4, who?, give?, take?, car?, clock?, heat?} | Within r of the mark (at `who` if set), holding `give`. `who` spawns the recipient as a `CastPerson` (cast-person.ts:56) with a stated look. `take` adds a job item to the bag. `car:true` needs a vehicle, `car:false` on foot. `heat:n` adds n stars on arrival | `createDeliveries` arrival and `kerb()` (money.ts:192, 261-265), exported | `clock` runs out: the step restarts, not the job |
| `boost` {body, near, to} | The tagged car is taken (`fleet.current`), then stops in the `to` ring under 8 km/h. Taking a car already adds 2 stars (main.ts:622) | `traffic.dispatch` gains a `tag` in both implementations (classic traffic.ts:443, lanes :1429); city-fleet's internal `take()` (city-fleet.ts:16, called from `find()`) gains an `onTake(car)` hook | Wrecked or left 400 m behind: a new target spawns at `near` |
| `knockout` {look, near} | A tagged street ped spawned with `street.addPed` (drive/street.ts:220) at `near` goes down, by fists or weapon. Fight and knockdown state live on street-sim peds; `CastPerson` only draws | Existing fight and knockdown code (`check-money` fist chain) | See Lifecycle |
| turn-in `clean:true` | F at the giver with `heat.stars==0` (`searching` implies stars > 0, heat.ts:115) | Pintura Rápida Copa (venues.ts:41) | None; it waits |

Escort, races and photo modes are left out on purpose.

**Job runner** `src/client/jobs.ts` (~200 lines): one active job, a step index, a bag of job items, a marker per step, and `update(state)`. Exposes `current`, `line()`, `blips()`, `route` and `__jobs`. Duda's timed deliveries stay as repeatable side income.

**Rules.**
- A finished NEED stays finished. Job items live in the bag, not the gun, so `gun.strip()` on knockdown (main.ts:615) never undoes a `buy`.
- Job ids are idempotent: a job in `done` never pays twice.
- **Duda's F** (venues.ts:157): chain job first when one is open for the player's rank, otherwise a delivery.

**Lifecycle.**
- Knockdown (main.ts:605-619) bills, strips and calls `travel(district)`, which resets the fleet and moves the player (main.ts:184). The job resumes from the district start with the bag kept and the current step reset: a `goto` keeps its target; a `boost` re-spawns its car at `near`; a `knockout` target that went down before the player did already completed the step, otherwise a fresh one spawns. The map's Restart does the same.
- **No fast travel (owner, 2026-11-30): the player drives.** The map's Fast travel (main.ts:424) stays only as a dev tool while the gates are built; G9 removes it from the map. No taxi. Restart and knockdown still return to the district arrival.
- New game clears progress.
- **Rooms.** Jobs run in a room per window, like deliveries: boost and knockout targets are local to each window (SYSTEMS.md:97). Joining a room drops the job in hand; rank and `done` come along, like cash.

**Save.** `save` (money.ts:28-43) gains `look` and `work:{v:1, done:string[], met:string[], seen:string[], job?:{id,step,bag}}`. `load` and `write` drop malformed parts. The owner allows saving anything locally (2026-11-30); AGENTS.md and SYSTEMS.md are updated.

**Pick your character (owner, 2026-11-30).** The player chooses any look from the full crowd roster (`src/client/assets/crowd/roster.json`, 62 looks, cast first). The picker sits on the M map beside New game, so the opener stays one notice and Play; a first visit opens the map on the picker once. The choice is `save.look`, drives `new CastPerson(look,"player")` (main.ts:555) and is already what rooms send as the model (net.ts:64, 86). If the player wears a giver's look, that giver uses a stand-in look. About 40 lines, in G1.

## Guidance

All layers read one `nav` target set by `jobs.ts`: `{x, z, door?, color, label}`.

1. **World marker.** Lift the pillar and ring out of money.ts:216 into a pooled `markers.ts` (pillar, ring, arrow). Yellow for a giver with work, orange for a shop step, red for a task, green for turn-in. A bobbing cone over the giver uses `MeshBasicMaterial` with `depthTest` off. The pillar fades within 25 m. Indoor targets take y from `groundHeightAt` (declared main.ts:120, set :580).
2. **Radar.**
   - Draw `route` in radar mode too: move map.ts:119-121 out of the overview branch and pass the job route at main.ts:228 instead of `[]`.
   - Zoom out with speed, from the fixed 1.24 px/m (map.ts:102) to about 0.45 above 60 km/h.
   - Shop blips within about 300 m, by kind: açaí purple, headshop green, errand white. Givers with work yellow.
   - Off-screen targets stay clamped to the rim (map.ts:143).
3. **Road GPS.**
   - `region.route()` → `findDriveRoute` (regional-route.ts:61). Fixes, about 3 h: A* priority (`hypot(node − target)` at l.69); a kind multiplier at l.21 to prefer primary roads; `nearest()` through `segmentsAt` instead of the linear scan (l.56-59); prepend the player and append the target.
   - `build()` samples `canMove` every 2 m in the detail districts (l.25-30). Prebuild the graph in an idle callback after load so the first job route doesn't hitch; that is separate from the ≤ 3 ms A* budget.
   - Route once per step and cache. Re-route at most once a second, and only when over 25 m from the line.
   - **3D line:** one `InstancedMesh` of 48 chevrons every 6 m along the next ~280 m, y and half-width from `courseThrough` (circuits.ts:47-86, in try/catch), 6 cm above the road, additive, `depthWrite` off, `polygonOffset`.
4. **Map.** M shows the job target as a pin with the route, and `places.ts` blips for givers and seen shops. Labels on hover. No travel buttons once G9 removes fast travel.
5. **Objective text.** `#job` becomes two lines: `NANDO · FERRO 2/4` and `Compre a Pistola .40 na Armaria Tiro Certo · 120 m`.
6. **Signs.** Every shop has a tall lit sign readable from the road.

**Fallbacks.**
- No road path, or on foot under 300 m: a straight radar line plus chevrons along the bearing. Lapa stairs and Santa Marta lanes have no foot graph.
- Indoors: route to the door pose from `destinations.arrive()` (destinations.ts:31-34), then to the spot.
- Target in an unloaded cell: place at `terrainHeight`, re-ground when the cell streams in (Duda's `checked`, money.ts:259).

## Progression

**Rank = finished jobs, by threshold only.** The whole map is open from the start; rank opens givers and guns, not roads. A chain's last job introduces the next giver in its lines only.

| Rank | At | Opens |
|---|---|---|
| 1 · Rua | 0 | Nando, Caio (Lapa). Faca, Pistola .40 |
| 2 · Conhecido | 6 | Rafa (Glória), Luana (Praia do Flamengo). Sub Mosquito |
| 3 · Parceiro | 14 | Davi (Santa Teresa), Lia (Oficina Sol). Escopeta Trovão |
| 4 · Sócio | 23 | Faísca (Copacabana), Duda's chain (Leme). Fuzil Patrulha, Rifle Longo |
| 5 · Dono | 31 | Bia (Copacabana), Carol (Posto 6). Lança-Rojão |

Weapons above your rank show locked in the Armaria panel.

**Money.** A new save has R$ 100 (money.ts:16). nando-1 pays R$ 350, so the R$ 400 Pistola in nando-2 is affordable. Every job pays its own buy back with a margin. Gun prices and ammo (two magazines, about an eighth of the price) are from venues.ts:14-20.

| Rank | Jobs | Pay each | Tier pay | Job buys | Guns opened (+ammo) |
|---|---|---|---|---|---|
| 1 | 9 | 150–350 | 2,200 | 640 | Faca 120 (+10), Pistola 400 (+50; bought in nando-2) |
| 2 | 9 | 300–600 | 3,950 | 452 | Sub 1,200 (+140) |
| 3 | 9 | 500–800 | 6,000 | 830 | Escopeta 1,800 (+220) |
| 4 | 9 | 1,000–1,600 | 11,200 | 650 | Fuzil 3,500 (+420), Rifle 5,000 (+600) |
| 5 | 8 | 1,500–3,000 | 17,300 | 1,885 | Lança-Rojão 12,000 (+1,440) |

The chain pays R$ 40,650; job buys and every gun with ammo cost about R$ 31,000. The hospital (10%, min R$ 100, every weapon) and paint booth (R$ 150 + 250 a star) take the rest.

## Content plan

### Givers (10)

Exact doors come from the `?place` helper (G1). Looks are named per giver.

| Giver | Where | Look | Rank |
|---|---|---|---|
| **Nando Lima** | Maré Alta door, Rua Joaquim Silva, Lapa (14, −8) | roster `nando` | 1 |
| **Caio** (barber, Nando's flatmate) | Barbearia, Rua do Lavradio, Lapa ~(125, −128) | none; stand-in `city-student` until a sheet exists | 1 |
| **Rafa Tavares** | Rua Santo Amaro, Glória ~(418, 325) | roster `rafa` | 2 |
| **Luana Ribeiro** (swimming teacher) | Kiosk, Praia do Flamengo ~(418, 2117) | roster `luana` | 2 |
| **Davi Vale** | Estate house, Santa Teresa (−662, 947) | `davi` (content/models/characters.ts) | 3 |
| **Lia Nascimento** | Oficina Sol, foot of Santa Marta, Botafogo ~(−1503, 3592) | `lia` (street-actor.ts:13) | 3 |
| **Jonas "Faísca" Barreto** | Bira's auto-electric, Ladeira dos Tabajaras, Copacabana | roster `faisca` | 4 |
| **Gerente Duda** | Farol do Lido pass (514.6, 5509.8), existing | `city-boteco` staff (interiors.ts:107) | 4 |
| **Bia Rocha** | Rádio Horizonte, Rua Duvivier 64, Copacabana | roster `bia` | 5 |
| **Carol Azevedo** | Hotel desk, Rua Francisco Sá, Posto 6, near Órion (−1598, 7748) | roster `carol` | 5 |

Luana replaces the earlier Dona Zezé, who had no model; "Açaí da Zezé" stays as the açaí chain's name. Marlene (roster `marlene`, residents' association, Santa Marta) and Dani (roster `dani`) appear as recipients. Other recipients are roster crowd looks, named per job. Captain Ferraz is not a giver.

### Jobs (44 records)

`buy` is `shop: item R$`. Task notation: `goto @place who:look give/take:item`, flags as in the step table. Places without coordinates are fixed by `?place` at the job's gate; `check-jobs --plan` fails on any unresolved place.

**Nando** (rank 1)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Recado | `acai-arco`: açaí 12 | goto @Barbearia door who:caio give:açaí | 350 |
| 2 | Ferro | `armaria`: Pistola .40 400 | goto @Largo da Lapa take:envelope | 250 |
| 3 | Chave | `ferragem-riachuelo`: slim-jim 60 | boost hatch near Av. Mem de Sá to Garagem Riachuelo | 300 |
| 4 | Gelo | `lanche-arcos`: ice 15 | goto @kiosk under the Arcos who:local-mate-vendor give:ice | 150 |
| 5 | Glória | `acai-lavradio`: two açaís 24 | goto @Rua Santo Amaro who:rafa give:açaí | 200 |

**Caio** (rank 1)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Navalha | `ferragem-riachuelo`: blades 40 | goto @red stairway who:city-office give:blades | 200 |
| 2 | Fiado | `acai-lavradio`: two açaís 24 | goto @bonde stop, Largo da Carioca who:city-busdriver give:açaí | 200 |
| 3 | Calote | `ferragem-riachuelo`: work gloves 30 | knockout look:city-office near the Arcos | 250 |
| 4 | Centro | `celular-centro`: phone case 35 | goto @Santos Dumont landside (1189, −400) who:beach-tourist give:case | 300 |

**Rafa** (rank 2)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Capacete | `roupas-gloria`: helmet 150 | goto @Marina da Glória gate (891, 642) who:city-motoboy give:helmet | 400 |
| 2 | Vela | `mecanica-catete`: spark plug 60 | goto @Santos Dumont pickup lane car:true who:city-motoboy give:plug | 400 |
| 3 | Atalho | `mecanica-catete`: fuel can 40 | goto @Av. Pres. Antônio Carlos car:true clock:90 | 450 |
| 4 | Recusa | `celular-catete`: burner 80 | goto @Davi's gate (−662, 947) who:city-office give:burner | 600 |

**Luana** (rank 2): restock runs for the Açaí da Zezé counters.

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Granola | `acai-zeze-flamengo`: granola 25 | goto @`acai-zeze-catete` who:clerk give:granola | 300 |
| 2 | Tigelas | `acai-zeze-flamengo`: bowls 40 | goto @`acai-zeze-laranjeiras` who:clerk give:bowls | 350 |
| 3 | Gelo | `lanche-catete`: ice 15 | goto @`acai-zeze-urca`, Av. Pasteur car:true clock:120 who:clerk give:ice | 400 |
| 4 | Faixas | `roupas-gloria`: banner cloth 30 | goto @`acai-zeze-botafogo` who:clerk give:banner | 450 |
| 5 | Denúncia | `acai-botafogo` (rival): a bowl 12 | goto @Enseada de Botafogo kiosk who:local-biscoito give:bowl heat:2; turn-in clean:true | 600 |

**Davi** (rank 3)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Óculos | `farmacia-catete`: reading glasses 60 | goto @Marina da Glória pier gate (891, 642) who:local-arpoador-uncle give:glasses | 500 |
| 2 | Linho | `roupas-laranjeiras`: linen shirt 180 | goto @Largo do Boticário, Cosme Velho who:city-office give:shirt | 600 |
| 3 | Cobrança | `farmacia-catete`: knuckle tape 25 | knockout look:city-office near Largo do Machado | 700 |
| 4 | Carro do patrão | `ferragem-humaita`: slim-jim 60 | boost sedan near R. Voluntários da Pátria to Oficina Sol | 800 |

**Lia** (rank 3)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Óleo | `autopecas-humaita`: scooter oil 45 | goto @Santa Marta steps car:false who:marlene give:oil | 500 |
| 2 | Placas | `penhor-botafogo`: old plates 120 | boost hatch near R. das Laranjeiras to Oficina Sol | 650 |
| 3 | Peça | `mecanica-urca`: starter motor 250 | goto @Lagoa ring road car:true who:city-office give:part | 700 |
| 4 | Guincho | `ferragem-humaita`: tow strap 50 | boost van near R. Barata Ribeiro, Copacabana to Oficina Sol | 750 |
| 5 | Calor | `autopecas-humaita`: jerrycan 40 | boost van near R. Siqueira Campos, Copacabana to Oficina Sol; turn-in clean:true | 800 |

**Faísca** (rank 4): each boost ends at his Tabajaras garage unless stated.

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Leme | `headshop-leme`: lighter "for the wires" 15 | boost sedan near Av. Atlântica, Leme | 1,000 |
| 2 | Lagoa | `headshop-lagoa`: torch lighter 30 | boost hatch near Av. Epitácio Pessoa | 1,100 |
| 3 | Jardim | `ferragem-copa`: wire strippers 45 | boost sedan near R. Jardim Botânico | 1,200 |
| 4 | Humaitá | `headshop-humaita`: long lighter 20 | boost van near R. Humaitá | 1,300 |
| 5 | Copa | `headshop-copa`: narguilé kit 90 | boost sedan near R. Barata Ribeiro to Pintura Rápida Copa; turn-in clean:true | 1,500 |

**Duda** (rank 4)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Cooler | `lanche-leme`: cooler of ice 30 | goto @Boate Vênus kitchen (−1102, 7083) who:city-boteco give:cooler | 1,000 |
| 2 | Lata Verde | `headshop-leme`: sealed tin 80 | goto @Clube Órion door who:city-office give:tin | 1,200 |
| 3 | Gelo grande | `lanche-leme`: ice block 40 | goto @Arpoador kiosk car:true clock:150 who:local-mate-vendor give:ice | 1,300 |
| 4 | Produto | `penhor-copa`: locked case 300 | goto @Posto 6 hotel back door who:city-motoboy give:case heat:2; turn-in clean:true | 1,600 |

**Bia** (rank 5)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Fita | `penhor-copa`: cassette 120 | goto @`celular-copa` who:clerk give:cassette | 1,500 |
| 2 | Patrocínio | `celular-copa`: USB stick with the ad 40 | goto @`acai-zeze-flamengo` who:clerk give:stick | 1,700 |
| 3 | Casamento | `farmacia-copa`: hairspray 35 | goto @Lagoa, Parque dos Patins who:dani give:hairspray | 1,800 |
| 4 | Antena | `ferragem-copa`: antenna cable 70 | goto @Arpoador rock car:false give:cable | 2,000 |

**Carol** (rank 5)

| # | Title | Buy | Task | Pay |
|---|---|---|---|---|
| 1 | Mala | `roupas-copa`: suit 300 | goto @Clube Órion reception who:city-office give:suit | 2,000 |
| 2 | Passaporte | `penhor-copa`: travel wallet 60 | goto @Santos Dumont landside car:true take:passport | 2,500 |
| 3 | Reboque | `ferragem-copa`: slim-jim 60 | boost sedan near a fictional Night Detail lot, Botafogo, to the Posto 6 hotel garage; turn-in clean:true | 2,800 |
| 4 | Final | `penhor-copa`: gold watch 1,200 | goto @Davi's estate (−662, 947) who:davi give:watch | 3,000 |

After Carol 4 the rest is free roam.

### Shops (86 plus the 5 existing venues)

| Type | n | Sells |
|---|---|---|
| Açaí bar (Açaí da Zezé plus independents) | 36 | Açaí bowl R$ 12, full health (`heat.heal()`); job items |
| Headshop | 30 | Legal paraphernalia under a green-leaf sign: lighters, papers, grinders, narguilé kits, the sealed *Lata Verde* tin (errand item). |
| Lanchonete | 4 | Coxinha R$ 8, full health; ice, quentinha. Includes the hand-placed Santa Marta shop |
| Ferragem | 3 | Slim-jim, blades, gloves, strap, cable, strippers |
| Conserto de celular | 3 | Burner, phone case, USB stick |
| Roupas | 3 | Helmet, banner cloth, shirt, suit |
| Mecânica / auto peças | 3 | Plugs, fuel, oil, parts |
| Penhor | 2 | Plates, cassette, case, wallet, watch |
| Farmácia | 2 | Glasses, tape, hairspray |

Errand shops (20): `lanche-arcos`, `ferragem-riachuelo` (Lapa); `celular-centro`; `roupas-gloria`; `lanche-catete`, `celular-catete`, `mecanica-catete`, `farmacia-catete`; `roupas-laranjeiras`; `penhor-botafogo`, `lanche-santa-marta` (hand-placed: hillside has no frontage plans); `ferragem-humaita`, `autopecas-humaita`; `mecanica-urca`; `lanche-leme`; `ferragem-copa`, `celular-copa`, `roupas-copa`, `penhor-copa`, `farmacia-copa`.

By bairro (açaí / headshop / errand). Only bairros with at least 5 km of drivable road in `regional.json` get shops; Ipanema (0.2 km), Alto da Boa Vista (0.2) and Rio Comprido (1.0) get none. Posto 6 and Arpoador lie outside every `bairros.json` polygon and count as Copacabana.

| Bairro | Açaí | Head | Errand | Total |
|---|---|---|---|---|
| Copacabana | 5 | 2 | 5 | 12 |
| Botafogo | 4 | 2 | 2 | 8 |
| Catete | 2 | 2 | 4 | 8 |
| Lapa | 2 | 2 | 2 | 6 |
| Humaitá | 2 | 2 | 2 | 6 |
| Flamengo | 3 | 2 | 0 | 5 |
| Centro, Glória, Laranjeiras, Urca, Leme | 2 each | 2 each | 1 each | 5 each |
| Santa Teresa, Lagoa, Cosme Velho, Jardim Botânico | 2 each | 2 each | 0 | 4 each |
| **Total** | **36** | **30** | **20** | **86** |

**Placement by bake.** `make shops` reads `frontage-plans.json` and the block rows, takes clear bays at least 2.2 m wide within 15 m of a named drivable street, spreads them by `bairros.json` polygon, and writes `src/world/data/shops.json` as `{id, kind, name, bairro, street, x, z, yaw}`. The offline scan found 36,692 candidate bays. Named shops are pinned by id. The bake fails if a listed bairro gets fewer than 2 açaí or 2 headshops.

### Discovery

Walking within 6 m of a shop or landmark marks it `seen`: it lights up on the map. The map footer shows `Lojas 31/86 · Lugares 14/20` (landmarks: the districts, race starts, beach, arches, five venues, the Arpoador rock, the Urca waterfront, Largo do Machado). All açaí bars seen pays R$ 1,000 once.

## Interiors

1. **Counter front (84 of the 86 shops).** Shutter, counter, sign, awning, clerk `CastPerson` and an F ring in an existing bay. The `gunShop()` pattern (venues.ts:27) driven by one kind table through a shared instanced kit; nothing goes in `opened`.
2. **Quick walk-in room (6).** `shop(spec): Room` in `src/client/shop-rooms.ts`. It returns a normal `Room`, so collision, `cut`, `route`, `roofed`, guests, lights and the shell work unchanged (interiors.ts:28-30). Rooms: Barbearia do Caio (G2), Açaí da Zezé head counter (Flamengo), Oficina Sol (`open` front, drive-in; needs a `drivable` flag so `r>=1` stops blocking the footprint, interiors.ts:621), Bira's auto-electric, Headshop Leme, Rádio Horizonte.
3. **Reuse.** Farol (Duda), Vênus (Duda 1), Órion (Duda 2, Carol 1), Armaria (gun buys), Pintura Rápida (clean turn-ins), the estate house (Davi).

**`shop(spec)`.** Placement `name, x, z, yaw, y, seed, dot, cell, level?`; size `w=6, d=8, door=0, wide=1.4, shell`; `kind` (barber, acai, garage, headshop, studio); `front` (shutter, glass, door, open); `palette`; `sign`; `fixtures[]` (counter, shelf, fridge, menu, table, sofa, bench, lift, tyres, case); `spots {clerk, buy}`; clerk guest with a `role`. About 240 lines: builder 70, fixtures 60, 5 presets 100, placed rooms 10.

**Required with it.**
- `interact.ts`, a spot-to-action registry keyed by spot id and role (G1 for the new entries; G3 moves the venues.ts:142-178 if-chain in).
- A shared material cache in `VenueKit.finish` (~5 lines).
- A 64 m grid for `blocks`, `cut`, `heightAt` and `route`; `cut()` has no distance check today (interiors.ts:660) (~25 lines).
- Small rooms drawn within 250 m; furnishings built lazily, disposed beyond 400 m (~30 lines).
- `?place` dev helper: logs x, z, yaw, ground y, nearest building id and bay (~15 lines).

## Playtime budget

The default car is the Trovão (main.ts:533, drive/cars.ts:29 topSpeed 97 m/s; DEVLOG 0–100 km/h in 3.55 s). Stolen traffic cars also get `cars[0].topSpeed` unless over 3 t (city-fleet.ts:18-20), so every car is fast. Legs are planned at 30 m/s average.

`make check-jobs PLAN=1` sums every leg (giver → shop → task → giver, plus the tier relocation) with `findDriveRoute` from the real coordinates and prints totals at 15, 25 and 35 m/s, plus 4 min per job for talk, buy, task and getting in and out. **Rule:** the main chain is ≥ 120 min at 30 m/s; if short, pick farther shops before adding jobs. G1 logs a human's average leg speed in DEVLOG.

Estimate until `--plan` exists:

| Rank | Jobs | Min per job at 30 m/s | Minutes |
|---|---|---|---|
| 1 Lapa, Centro (much on foot) | 9 | 2.2 | 20 |
| 2 Glória, Flamengo, Catete, Urca, Botafogo | 9 | 2.6 | 23 |
| 3 Santa Teresa, Cosme Velho, Botafogo, Lagoa | 9 | 2.9 | 26 |
| 4 Copa, Leme, Lagoa, J. Botânico | 9 | 3.0 | 27 |
| 5 Copa, cross-map | 8 | 3.6 | 29 |
| **Main chain** | **44** | | **≈ 125** |
| Optional: discovery (86 shops, 20 landmarks; ~50 off-route stops) | | | +30 |
| Optional: Duda's deliveries, mugging, Chaos | | | +30–60 |

## Gates

**Frame budget.** Every gate stays within the GAMEPLAN baseline (p95 ≤ 8 ms CPU, ≤ 10 ms GPU) in the `check-frame` Copacabana scenario. Markers and chevrons add ≤ 3 draw calls. A* runs at most once a second in ≤ 3 ms. The 86 shops add ≤ 0.5 ms CPU in Copacabana.

### Before G1 merges
- Done 2026-11-30: owner answers; AGENTS.md:7 and SYSTEMS.md soft account updated.
- GAMESHEET.md:5: the next milestone becomes "E11 · Street Work"; the Act I line moves under the shelved screenplay.
- docs/GAMEPLAN.md gains E11 after E9, linking this doc.

### G1 · Slice: Nando 1–3
**Built 2026-11-30 (`epic/e11-g1-slice`).** Leaner than planned: `src/content/jobs.ts` (data) and one `src/client/jobs.ts` (runner, givers, kiosks, marker, chevrons) instead of six files. `region.route` already answers in ≤ 63 ms cold and ~0 ms warm, so the A* changes were not needed; where one-way streets cut a node off, the reversed route and then a straight line guide instead. The boost takes any stolen car (no tagged target yet). The character picker is a plain select on the map. `make check-jobs` plays nando-1..3 and passes (21 checks); `make check-money` passes. Still open from the exit list: a human playthrough with timing, and `--plan` totals.

**Subtitles (2026-11-30).** Every spoken line is a `[pt, en]` pair: the Portuguese caption with its English subtitle under it. That covers the givers, Gerente Duda and the phone contacts. The UI (HUD steps, prompts, toasts, phone, shop panel, notices, weapon names) is English, per ART.md ("ship English text"); signs, place and shop names, spoken lines and crowd shouts stay Portuguese.

**Heat at turn-ins (2026-11-30, owner).** No giver takes a turn-in or a hand-over while the player is wanted: the giver says to lose the police first, and the marker, chevrons and radar route go straight to the nearest cover, a kiosk counter on foot, or the paint booth too from a car. Lying low at any kiosk counter or bar counter (Farol do Lido, Clube Órion) is free (owner, 2026-11-30) and clears the stars at once; the respray stays R$ 150 + 250 a star. `make check-jobs` covers the refusal, the re-route and the lie-low.

**Owner playtest notes (2026-12-01, to revisit next session).** "The overall fun and impressiveness isn't there." The quests are boring, and stars come too easily. Next session starts here: job variety and stakes, and the heat curve (how much it takes to earn each star).

**Clubs off for the OpenGame entry (2026-12-01, owner).** OpenGame's terms bar "sexual content", so Boate Vênus and Clube Órion are behind `flags.clubs` (`src/content/flags.ts`, `?clubs` turns them on): off, both stand closed with a shutter over the door, nobody inside, no tip or whisky counter, and neither is on the map. The fight, police and crime violence stays.

**Navigation overhaul (2026-11-30, owner: "if you miss a turn it doesn't renavigate smartly").** Audit of G1 guidance: (1) the route began at the nearest road node whatever way the car faced, so a missed turn was answered with a U-turn back to the junction; (2) leaving the route was measured to its corner points, not its streets, at 30 m, so a missed turn took 30 m or more to notice and long straight pieces looked like leaving it; (3) chevrons started at the nearest corner point, which can be behind the car; (4) where one-way streets left no way the guide reversed a route the other way, against the one-way; (5) on foot, one-way streets still bent the route. Now `region.guide` (`findGuideRoute`) starts on the street piece the player is on, the way the car faces when driving, searches over street pieces so turning back costs 250 m (taken only at dead ends or where going round is longer), ends on the nearest street piece to the target, ignores one-way streets on foot and falls back to the walking graph for a car the one-way streets leave no way. The game re-routes twice a second at most when the player is 18 m off the route, 10 m on past a turn, or driving against it for 0.8 s; chevrons start from the player's own spot on the route. `region.route` (race circuits, map preview) is unchanged. `make check-nav` covers it. A discreet 3D arrow floats above the bottom-left radar, drawn over everything in the target's colour with a dark rim, turned toward a point 25 m on along the route (35 m driving), or at the target once the route ends.

**Scope.** Nando and Caio outdoors with arrows. nando-1 (buy an açaí at a new counter-front Açaí do Arco → give it to Caio), nando-2 (Pistola at the Armaria → take the envelope at Largo da Lapa), nando-3 (slim-jim at Ferragem Riachuelo → boost a hatch to the garage ring). Two counter fronts from the shared kit with lit signs; `interact.ts` with their entries and the givers; `?place`. Markers, radar route and blips, chevrons, A* fixes and idle prebuild. Two-line `#job`. The character picker and `save.look`. Pay and the finished-job count. `save.work` with reload resume. Boost `tag` in both `dispatch` implementations. The fast-travel and knockdown rules. `check-jobs PLAN=1`.

**Files.** New: `src/content/jobs.ts`, `src/client/{jobs,givers,markers,gps,interact,shop-fronts}.ts`, `scripts/check-jobs.mjs`. Edited: `src/world/regional-route.ts`, `src/world/traffic.ts`, `src/client/{map,money,city-fleet,main}.ts`, `index.html`, `Makefile`, the docs above.

**Exit.** The three jobs play by hand from a clean profile; time logged. The line follows the road and re-routes after a wrong turn. Reload resumes the step. Knockdown during the boost re-spawns the car. The picked look shows in the car and to a second window in a room, and survives reload. New game clears progress. `check-money` passes. `--plan` totals and a human leg speed are in DEVLOG.

**Check.** `make check-jobs` (`?solo&time=11&weather=clear`) plays nando-1..3 through `__jobs`, `__controller` teleports, F presses, `__gun` and `__fleet`; asserts cash deltas, `done`, the saved resume, a non-empty route at every step, and the record lint.

### G2 · Barbearia, knockout; rank 1 complete
**Scope.** `shop(spec)` builder with the barber preset; Barbearia do Caio walk-in. The `knockout` step. Nando 4–5, Caio 1–4. Pinned counter fronts `lanche-arcos`, `acai-lavradio`, `celular-centro`.
**Exit.** Rank 1 completes by hand; police follow through the Barbearia door and `cut` stops shots at its walls. **Check.** `check-jobs` to rank 1; `check-frame` Lapa.

### G3 · Shops bake and registry
**Scope.** `make shops` writes `shops.json`; all 84 counter fronts. `interact.ts` takes over the venues if-chain. Radar shop blips at scale.
**Exit.** Every shop is reachable from a road, its counter outside solids, and sells. **Check.** New `make check-shops`: kerb route, clear counter (`__carBlocked`), menu opens, a buy works, 86/86. `check-money` (venues unchanged). `check-frame` Copacabana.

### G4 · Map, rank; rank 2
**Scope.** `places.ts` blips, `seen`, the map footer counter. Rank thresholds and the Armaria lock. Rafa and Luana chains; `heat` on `goto`, `clean` turn-in.
**Exit.** Rank 2 completes. **Check.** `check-jobs` to rank 2.

### G5 · Interiors grid; Davi
**Scope.** Interiors grid, cutoff and lazy build. Açaí da Zezé head counter walk-in. Davi chain.
**Exit.** Davi's four jobs play. **Check.** `check-jobs` through Davi; `check-frame` Copacabana and Lapa.

### G6 · Oficina Sol; rank 3
**Scope.** Oficina Sol drive-in. Lia chain.
**Exit.** A car drives into Oficina Sol; rank 3 completes. **Check.** `check-jobs` to rank 3.

### G7 · Copacabana walk-ins; Faísca
**Scope.** Bira's auto-electric and Headshop Leme walk-ins. Faísca chain.
**Exit.** Faísca's five jobs play. **Check.** `check-jobs` through Faísca; `check-frame`.

### G8 · Duda; rank 4
**Scope.** Duda chain and the F rule at `spots.duda`.
**Exit.** F at Duda gives the chain job first, then deliveries; rank 4 completes. **Check.** `check-jobs` to rank 4; `check-money` (deliveries).

### G9 · Rank 5 and the timed run
**Scope.** Rádio Horizonte walk-in. Bia and Carol chains. The açaí discovery reward. Fast travel removed from the map. Docs: GAMESHEET Money loop; GAMEDOC People, Places and Side activities (and the stale Campaign state); the devblog.
**Exit.** One owner playthrough from New game to Dono, timed per tier: main chain ≥ 2 h. **Check.** `make check-jobs ALL=1` (all 44 headless), `check-money`, `check-net` (a room join drops the job in hand and keeps the rank).

## Later (not in E11)

Safehouses with respawn and a saved car; car purchase and repairs; engine upgrades; armour I and II; partial-heal items; the açaí loyalty card; the lighter skin (no cosmetics system exists); the Trampos phone app; map legend toggles; Ipanema shops (off the road map).

## Owner decisions (2026-11-30)

1. Save anything locally: rank, jobs, met givers, seen shops, the job in hand and the look join the soft account.
2. No fixed lead: the player picks any look from the full roster.
3. Headshop with a green-leaf sign, legal paraphernalia: fine.
4. No fast travel and no taxi: the player drives. Fast travel stays as a dev tool until G9 removes it.

## Open questions

1. **Givers.** Luana replaces Dona Zezé (in-roster look); Caio uses a stand-in until he has a sheet. OK?
2. **Shop depth.** 84 counter fronts plus 6 walk-ins. Walking into every shop is about 2–3 more days of placement and a heavier frame. Counter fronts first?
