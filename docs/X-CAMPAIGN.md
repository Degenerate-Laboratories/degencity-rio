# X campaign: late November progress

Threads live with their posts in `src/content/drops.ts` (each post's `thread`). Preview every post and its thread with
character counts at `make blog-preview` (127.0.0.1:4180). A post goes live on the devblog when its `status` is
`published` and the site is rebuilt and deployed; post its thread on X the same day, after the page is up.

One thread a day, mid-afternoon Brasília, recap first so the later threads have something to point back to.

| Day | Post (`id`) | Lead media | Why this slot |
|---|---|---|---|
| Fri 28 Nov | `eight-days-in-rio` | city-look-dusk.jpg | Recap and promise of a thread a day |
| Sat 29 Nov | `the-crowd-answers-back` | crowd-reactions.jpg | Most visible change on first play |
| Sun 30 Nov | `the-police-fight-back` | chaos-tank.jpg | Strongest image (tank at five stars) |
| Mon 1 Dec | `swim-off-copacabana` | under-copacabana.jpg, copacabana-surf.jpg | Beach and the Graphics panel |
| Tue 2 Dec | `play-together-no-account` | online-room.jpg | Ask readers to join a room |
| Wed 3 Dec | `two-thousand-people` | copacabana-surf.jpg | Tech post for developers |
| Thu 4 Dec | `first-gameplay-reel` | rio-reel-v04.mp4 | The two-minute reel; strongest clip so far |
| Fri 5 Dec | `three-days-broke-in-rio` | fists-guard.jpg | Recap of the money loop, clubs and saves |
| Sat 6 Dec | `start-broke` | start-broke.mp4 | Rob, buy, repaint |
| Sun 7 Dec | `fists-that-box-back` | fists-box-back.mp4 | First-person boxing |
| Mon 8 Dec | `the-police-follow-you-in` | venus-follow.mp4 | Walk-in venues |
| Tue 9 Dec | `saved-in-your-browser` | map-venues.mp4 | Soft account and fast travel |
| later | `ten-runners-at-lapa`, `rio-cast-body-damage`, `combat-frame-pacing` | (need media) | Combat gym drafts, now behind the city work |
| unscheduled | `one-deadline-three-leads` | phone-home-apps.jpg | The move to solo, the phone as quest log, the removed shortcuts |
| unscheduled | `faces-in-santa-marta` | santa-marta-balcony-call.jpg | Recorded dialogue and baked mouth shapes in the engine |
| unscheduled | `five-endings-in-the-city` | gloria-berth.jpg | Cutscenes move onto the playable map |
| unscheduled | `walking-five-endings` | cheats-tools.jpg | Jump codes, checklist and headless walks |

Rules carried from the drops file: each post is one paragraph (no line breaks), no `word.word` outside real links,
links count as 23 characters, #opengamejam on the lead post. Posts and threads say how the game is built and what broke: no plot, no character fates, no ending content. Every thread is a draft until the owner approves it.
Nothing here is posted automatically.

Approved by the owner on 30 Nov 2026: the threads of the six 30 Nov posts (first-gameplay-reel through
saved-in-your-browser), as written in `src/content/drops.ts`. Post each on its day in the table above.

Clips would beat stills on X. The captures that exist are silent 60 fps frame-by-frame recordings
(`scripts/capture-*-clips.mjs`); a Chaos and a swim clip are the next media to make.
