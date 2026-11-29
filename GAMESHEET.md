# DegenCity Rio

**Playable baseline · An offline Rio world for a future linear action campaign.**

**Next milestone · Act I staged in the city.** The owner passed both gyms on November 20, 2026. The screenplay now runs in the game through the story system: `make story` compiles the screenplay, a director plays each scene's rows in order, and a scene's staging says where it happens and how it is shot. Act I plays first as captions over the real streets with stand-ins, then gains the race, the cast models and the recorded lines scene by scene. Roads and sets along the story's path are polished as the story reaches them. [Screenplay](game-content/story/screenplay.md) · [Story system](docs/STORY.md) · [Gameplay handoff](docs/HANDOFF.md) · [Gym register](docs/GYMS.md)

Enter on Rua Joaquim Silva facing Lapa’s red stairway. The white Arcos da Lapa and its passing yellow bonde are a short walk north. Walk the first tiled flights toward Santa Teresa, explore Santa Marta’s mapped pedestrian lanes, or take a compact hatchback along Copacabana. Marina da Glória, a fictional hillside party estate and the public Santos Dumont forecourt give a writer distinct places to stage later scenes.

| Decision | Current direction |
| --- | --- |
| World | A connected 9.3 km × 9.3 km Rio selection with a Lapa extension for the full aqueduct and public plaza. Keep the recognizable landmarks, street network and coastline. Where source geometry conflicts, give the player a continuous street, clear sidewalk and credible shore. The six detailed districts share this geometry with the connecting city. M offers a regional map, driving routes and fast travel. |
| Play loop | Walk or drive between sights, share breakable roads with moving traffic, visit the beach and yacht, or restart at an arrival point. Wrecking the street earns stars; police, a fire engine, an armoured unit, a tank and from three stars a helicopter answer, and you lose them by staying out of sight. A day passes in 24 minutes, with changing weather. |
| Money loop | Start with R$ 100 and bare hands. Punch or rob people for cash (most fight back), pick up the green stacks the fallen drop, buy guns at Armaria Tiro Certo, run timed deliveries for Gerente Duda at the Lua Vermelha club in Lapa, and lose stars at Pintura Rápida Copa once out of sight. Knocked down, the hospital takes a tenth of the cash (R$ 100 at least) and every weapon. Cash is fictional. A soft account in the browser (a random key in localStorage, no server, no login) keeps the cash, weapons and rounds between visits and into rooms; New game on the map starts over. |
| Campaign | The previous *Good Business* campaign has been retired. Léo Viana, 37, starts with half a green car and rises to crew boss over four acts. Lia and a third lead become playable in Act II. Scenes play as watched story rides until a mission starts. Lapa holds the 1997 prologue and the first pickup. The mansion hosts Act III and the yacht Act IV. [Screenplay](game-content/story/screenplay.md) |
| Feel | Aim for a convincing street-level Rio, responsive racing-style handling and readable character reactions. Tune vehicle handling and combat movement in their own gyms. |
| Characters | Nine creator-supplied cast sheets rotate before Play and during loading. The review Zoo lists the whole cast, with Léo’s sheet and each person’s production step. Meshy and Blender prepare production candidates for VRM. Accepted dialogue, captions and Claire curves ship locally by chapter. |
| Entry | One content notice and Play. Desktop browser, local static game, WebGPU with WebGL 2 fallback. |
| Future online | Public join/create, no login. Each player brings their own locally saved cash and weapons; what lies on the street and jobs under way belong to the room visit. The current world milestone runs solo. |

[World build and handoff](docs/WORLD.md) · [Character pipeline](docs/CHARACTER-PIPELINE.md) · [Voice recording](docs/VOICE-RECORDING.md)
