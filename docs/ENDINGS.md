# Endings bible

One page that every ending, scene and clip agrees with. Written by the lead on 2026-12-04 after the owner's playtests
("the betrayal was too abstract", "I have no idea why she likes him", "is Lua the boss? all not clear"). When a scene
disagrees with this page, the scene changes. Luana's backstory and exact lines are in [STORY.md](STORY.md#luana-and-tomé-what-the-player-must-see-owner-note-2026-12-04).

## What the player knows by the end, on every route

- **Tomé** runs Os Corujas from Alto da Coruja on Morro da Babilônia. His crew took Luana and Farofa the night of the
  prologue and set the price: R$ 100,000 by 22:00 on Day 2.
- **Luana** was with Tomé three months ago, in August. He paid for the roof tiles and the "L." necklace. The night his
  crew came, she opened the door. Farofa was never part of her plan. She wants the house on the hill and not being
  afraid. She still cares for Léo, which is why she steps between them. She is never the boss of anything.
- **Ferraz** (DOPA desk, Posto 6) is Tomé's partner, paid every 5th (“F. – dia 5” in Aurélio’s ledger and on the plain manila envelope at the helipad).
- **Coronel Bastos** commands the raid. He wants Ícaro's blue folder and the march broken. He is on nobody's side.
- **Seu Aurélio** runs the rival crew from his boteco on Rua Jupira, Santa Marta. Valmir is his right hand.

## The five endings

| Ending | Léo's fate | Luana's fate | Farofa | Last image |
|---|---|---|---|---|
| **Deadline** (22:00 passes) | Killed by the bomb Tomé brings in person. Flashback before the blast: Farofa on the balcony, laughing with Luana. | At Tomé's pool party, his. | Still at Tomé's: one shot of him tied by the kennel at the party, ears down. | Luana by the pool, the party going on. |
| **Ransom** (pays R$ 100,000) | Goes home to Santa Marta with Farofa, alone. | Stays with Tomé: "He makes me laugh, Léo. And nobody here is afraid." | Runs to Léo at the handover. | Léo and Farofa on the balcony over the bay. |
| **Police** (the raid) | Betrayed on the helipad, cuffed, in the DOPA cell with Farofa. | Kisses Tomé on the helipad; with him on the yacht. | In the cell with Léo. **Never on the yacht.** | Luana and Tomé on Maré Branca, Ferraz drinking with them. |
| **Rival · spare** | Lowers the gun, goes home with Farofa. | Stays with Tomé. | Goes home with Léo. | Léo's ride home / the balcony; Luana at the party. |
| **Rival · kill** | Kills Tomé, takes the chair: both crews work for him. Six months later he turns on Aurélio and Valmir for the money. The following summer he is alone at the top. | Puts her hand on Léo's shoulder at the chair: she stays with whoever holds the hill. Wants more money. | Up at the house; won't jump up to the chair (whimpers, sits back down). | Léo alone in the chair. |

The police van fades to black. The Narrator reads the outcome of Ferraz’s report as the police score begins over “DOPA POSTO 6 · THAT NIGHT.” The cell camera moves toward Léo and Farofa through the corridor, and the grille cuts to Maré Branca’s stern rail. “MARINA DA GLÓRIA · SUNDAY” introduces Ferraz’s toast. After the two fate cards and the Narrator’s last line, the camera holds on Luana and Tomé.

## How every ending is told

- **At real places in the world** (no invented sets): DOPA Posto 6, Alto da Coruja (gate, yard, pool, helipad, the
  chair), Marina da Glória, the Copacabana promenade, Rua Jupira, the Santa Marta home.
- **Dialogue as talking heads in the engine**, a camera per line; **video for action** that is hard to animate.
- **Clips: 10 s takes**, several cut together for longer action, each showing its named action; the lead checks frames
  before merging. Clips fade in and out through black.
- **Time breaks** as title cards over black: place and time ("DOPA Posto 6 · that night", "Later that night…", "SIX
  MONTHS LATER", "THE FOLLOWING SUMMER").
- **The Narrator** (one voice: ElevenLabs premade **George**, a deep, traditional storyteller, owner pick 2026-12-04; `artifacts/private-authoring/voices/narrator.json`) speaks over black between fates: one
  or two short lines, never describing what the picture shows. Each ending ends on a held last shot, the narrator and fate cards (LÉO · …, then LUANA · …).
- **Music**: each ending has its own approved track in `public/music/tracks.json` (`ending-deadline`, `ending-police`,
  `ending-ransom`, `ending-rival-kill`, `ending-rival-spare`).
- Every line is voiced (bundled recordings only), skippable, and Space steps in order.

## After every ending (owner, 2026-12-04)

1. **Short credits** over black: the Degen Labs mark (`public/credits/degen-labs.png`), "Made by Degen Labs with
   Claude", and the tech stack (Three.js WebGPU, TypeScript, Vite, Meshy, ElevenLabs voices and music, the Beast
   renderer with Qwen-Image and Sulphur-3, Blender). Short: under 20 seconds.
2. **The story artwork slideshow** with its own music: painted crime-saga illustrations of the people, places and
   events of the campaign, ending on the art for the ending the player just saw.

## Story artwork and the loading screen

One growing gallery (`public/art/story/manifest.json`) of original painted illustrations, in the bold style of an
open-world crime saga's loading screens (no real game's logos, fonts or artwork). Each piece unlocks at a story stage.
The loading screen always plays the pieces the player has unlocked, so it fills up as they progress; ending art shows
only after that ending has been seen. Watched endings belong to the local soft account and survive New Game, a restart
at dawn and loading an older slot. The apartment paintings unlock at “Tomorrow,” after the night at home. Dawn opens when the player takes the motorcycle. Other stages follow the current campaign. Returning to an already watched ending
opens its results screen; Replay ending also replays its credits.

The credits card holds for 8.5 seconds. The gallery plays each unlocked illustration in story order, with the current
ending’s illustrations last, accompanied by “The last light on the bay.” Space, Escape or the skip button returns to
the results screen. Loading galleries rotate about every five seconds and cut between still frames when reduced motion
is enabled. A destination already in memory opens immediately.
