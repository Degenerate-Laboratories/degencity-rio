# Production and submission plan

The schedule uses Central time for work sessions. The hard public upload deadline is **Dec 18, 2026 at 11:59 p.m. PT** or **Dec 19 at 1:59 a.m. CT**. Aim for the first complete build a week before close and a reviewed submission at least 48 hours early. The individual creator owns release and submission. [OpenGame official rules](https://opengame.io/rules)

## Work order

| Dates | Deliverable | Exit check |
| --- | --- | --- |
| Nov 18 | Research, clean repo, gamesheet, design, scripts, concept art and pinned stack | Every major gameplay feature has a testable rule. First user messages are archived verbatim. |
| Nov 19–22 | First playable slice on blocks A/B/D · start, drive, heat, lose it, garage checkpoint, first shoreline | A desktop player completes M1 twice via different routes with no server. Two camera views work in the hosted runtime. Record first frame, interactive time, frame rate and coast screenshots. |
| Nov 23–30 | Six-block route, all traffic and core player systems, damage, cover, four reusable objective verbs, mission scripts wired through M5. Begin hosted room transport once local simulation works. | New players learn controls unaided in M1. Two browsers in a preview share one car and resolve a round result. Coast reads at all three camera positions. |
| Dec 1–7 | Finish all campaign jobs, three endings, captions, control settings, Chaos, online modes and lobby flows | All branch-to-ending combinations pass with working retries. Full offline run reaches credits. Two-to-four player rounds reach results and survive disconnects. |
| Dec 8–11 | Measure first playthroughs, fix blockers, finish required audio and visual language, create first full private preview | Each campaign route has a completed human run. Capture actual round timing and low-tier browser performance. Finish first complete release candidate. |
| Dec 12–16 | Hosted compatibility and review, creator-facing submission text, provenance, screenshots, private verification and first official entry | OpenGame checks complete. A real OpenGame launch is playable and the release shown for judging is verified. Record timestamp, release and link. |
| Dec 17–18 | Review corrections or stability fixes, then freeze | Last eligible build playable from a separate signed-out desktop browser. |

Solve the content spine early. Reuse the street actions **Drive**, **Interact**, **Evade** and **Hold** across jobs with authored dialogue and route variation. Keep navigation time useful by changing the street or objective. If measured playtime is below two hours and player interest holds, deepen choices inside existing encounters and side activities. Avoid extending drives, countdown repeats or empty traversal to hit a number.

## Build priorities and cuts

| Tier | Commitment |
| --- | --- |
| Complete solo entry | Opening, M1–M7, choices and three conclusions, credits, checkpoint retries, same-tab Resume, Free Roam and Chaos, minimum three activities, reliable fallback rendering |
| Complete online entry | Public drop-in and create, same world, clean results, two to four guests, Free Roam, Chaos, Shoreline Sprint and Hold the Air, reconnect and service-unavailable behavior |
| Polish within budget | Improve light and water, audio and Portuguese localization, responsiveness, input prompts, material and animation quality |
| First cuts | Full cast voice work, alternate station, optional hood art, extra facades, decorative props, expensive effects. Keep captions, the first radio station, readable damage and shoreline identity. |

If online hosting or a mode fails the preview, fix it by the Dec 11 candidate review and retain working online modes in order of priority. If a server remains unavailable at freeze, the complete solo game is still eligible. Any mode excluded from the submitted release must have its missing feature disclosed and omitted from the entry claims. Offline campaign completion and the hard deadline take priority.

## Acceptance matrix

| Area | Release evidence |
| --- | --- |
| First minute | Observed cold player moves, boards, brakes and understands the first objective without assistance. Single notice, no sign-in or data entry. |
| Complete campaign | All 12 combinations of M2 and M3 binary choices and three ending choices reach their correct results. Run the alternative decoy-acquisition path separately. Actual first-time runs target 120–180 minutes without required optional objectives. Accompany the stopwatch with notes about confusion, boredom and retries. |
| Checkpoint and options | Retry each named failure state, stall the required hatchback, take foot fallbacks, reprise final route, Pause/Resume, and New Night. Verify a refresh starts a fresh game run. Verify default and remapped input, captions, slow GPU and mouse capture denial. |
| Street and coast | Representative five-star search, clear due to valid movement, cover exposed and protected, four damage states, vehicle replacement, three world phases, all shore views, both GPU backends. Record busy street and long-session memory traces. |
| Chaos and side jobs | All card types have usable signals and endings. Five-minute score matches the rules and resets cleanly. Re-enter complete, fail and retry paths. |
| Online | Fresh public join in two independent browsers, four-player busy room, no age gate or personal data request, LAN/hosted smoke tests, reconnect inside and after the window, race DNF and coop loss, host stop with solo fallback, distinct rooms and no retained character or items. |
| Browser | Current Chrome/Edge on Windows, Chrome on macOS, Firefox or Safari WebGL2 fallback, host iframe pointer lock or drag, 5 review viewports and a resize mid-game. Capture missing assets, exceptions and runtime logs. |
| Host package | Clean build from lockfile, root HTML and relative asset URLs, no external calls during offline solo, IP disclosure at online join, package size and rights metadata, OpenGame private preview and signed-out live play. |

Budget at least three first-time campaign testers, including one who rarely plays first-person games, and two groups for online rounds. Ask each to recall two landmarks and explain one consequence from the story and one cause of heat before showing the answers. Record issues by observed behavior and priority. Prioritize broken completion, unresponsive controls and unreadable route information before polish.

## Submission workflow

1. Build `dist` from the lockfile and test no-network startup and campaign progression while the static origin remains reachable. Package only the static build and credits.
2. Run the pinned CLI’s local check and a dry-run deployment. Use the creator account for the authenticated upload only after a checked release is ready. Deploy to a private preview and wait on the platform checks.
3. In the private preview, run the first slice, all hosted entry routes, signed-out-style guest flow, online WSS handshake and resized iframe tests. Record package bytes, release ID, actual renderer and frame timings.
4. In the submission form, choose **Action & adventure**, declare actual models/tools, complete any sponsor fields based on shipped use, and attach concise gameplay footage and credits. Confirm the correct version is entered and live within the deadline buffer.
5. Keep release notes, acceptance evidence and deploy timestamps in the devlog. Record decisions about shortcomings and eligible follow-up events there. Follow the retention and freeze rules from the [rules review](RESEARCH.md#opengame). [OpenGame CLI reference](https://docs.opengame.io/reference/cli), [jam entry guide](https://docs.opengame.io/guides/jams)

Proposed entry name **DegenCity Rio: Last Delivery**. A courier’s final job turns six blocks of Copacabana into a choice between a payday and the truth. Drive, take cover and get the recording to one of three destinations before dawn. The browser campaign plays solo. Online rounds get fresh cars, objectives and scores every session.
