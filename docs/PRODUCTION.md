# Production and submission plan

The schedule uses Central time for work sessions. The hard public upload deadline is **Dec 18, 2026 at 11:59 p.m. PT** or **Dec 19 at 1:59 a.m. CT**. Aim for the first complete build a week before close and a reviewed submission at least 48 hours early. The individual creator owns release and submission. [OpenGame official rules](https://opengame.io/rules)

## Work order

| Dates | Deliverable | Exit check |
| --- | --- | --- |
| Nov 18 | Modern Rio review build with geographic Atlas, seven four-panel mission boards, model and material samples, and a controller gym | Compare realistic faces, vehicle scale and street lighting before selecting production art. Verify the Atlas boundary and public route anchors offline. Log actual asset status and rights. |
| Nov 19–22 | First playable M1 slice · Posto Azul, a short shore and inland approach, Maré Alta door and Oficina Sol checkpoint | Complete M1 twice offline via different routes. Compare a close sidewalk view, turn at driving speed, collision-damage state and shoreline establishing shot. Record interactive time and both rendering backends. |
| Nov 23–30 | Finish the Copa core, go through the M2 and M3 choices, and wire M4 and M5 using one authored yacht party pocket, mansion terrace and hillside market/clinic pocket. Start hosted transport after local simulation works. | A fresh player understands the choices and reaches Nando. Each location plays from its shortest readable bounds. Two browsers share a car and resolve one result. |
| Dec 1–7 | M6 relay, M7’s three endings, credits, captions, control settings, Chaos and guest lobby plus rounds | All 12 branch and ending combinations pass with working retries. Full offline solo reaches credits. Two-to-four player rounds reach results and survive disconnects. |
| Dec 8–11 | Human playthroughs, blockers, materials, runtime and first full private preview | A completed human run per ending. Capture cold start, low-tier browser performance, vehicle damage read and actual round timing. Finish first candidate. |
| Dec 12–16 | Hosted compatibility, provenance, content review, capture and first official entry | OpenGame checks complete. Confirm actual host launch, judged release and timestamp. |
| Dec 17–18 | Review corrections, stability fixes and freeze | Last eligible build playable from a separate signed-out desktop browser. |

First make the opening playable on one short block and its alternate turn. Review at player eye height with one realistic facade, car and set of hands. Improve lighting, material, scale and movement using the same three capture angles. Finish one local mission loop before adding more city. The broader Atlas gives bearings and route references. Release surfaces expand around the dense Copa circuit and the small authored pockets needed for the seven objectives.

Reuse **Drive**, **Interact**, **Evade** and **Hold**. Keep the strong scenes short. Give yacht guest arrival, mansion staff movement and clinic recovery their own pacing within existing rules. If first runs finish below two hours, test whether clearer or more meaningful choices add value before adding length. The [shot brief](MISSION-ART.md) directs which settings and story moments need visual coverage.

## Build priorities and cuts

| Tier | Commitment |
| --- | --- |
| Complete solo entry | Opening, M1–M7, choices and three conclusions, credits, checkpoint retries, same-tab Resume, Free Roam and Chaos, minimum three activities, reliable fallback rendering |
| Complete online entry | Public drop-in and create, same world, clean results, two to four guests, Free Roam, Chaos, Shoreline Sprint and Hold the Air, reconnect and service-unavailable behavior |
| Polish within budget | Verify skin, cloth, paint, glass and wet or dry surfaces at gameplay distance. Improve practical lighting, audio, localization and input responsiveness |
| First cuts | Off-camera rooms, extra character variants, alternate station, optional hood interior, full cast voice work and expensive effects. Keep captions, readable damage, the dense Copa circuit and the authored parts of each required route. |

If online hosting or a mode fails the preview, fix it by the Dec 11 candidate review and retain working online modes in order of priority. If a server remains unavailable at freeze, the complete solo game is still eligible. Any mode excluded from the submitted release must have its missing feature disclosed and omitted from the entry claims. Offline campaign completion and the hard deadline take priority.

## Acceptance matrix

| Area | Release evidence |
| --- | --- |
| First minute | Observed cold player moves, boards, brakes and understands the first objective without assistance. Single notice, no sign-in or data entry. |
| Complete campaign | All 12 combinations of M2 and M3 binary choices and three ending choices reach their correct results. Verify the M2 choice gives exactly one result even after the M1 voucher has been used. Actual first-time runs target 120–180 minutes without required optional objectives. Accompany the stopwatch with notes about confusion, boredom and retries. |
| Checkpoint and options | Retry each named failure state, stall the required hatchback, take foot fallbacks, reprise final route, Pause/Resume, and New Night. Verify a refresh starts a fresh game run. Verify default and remapped input, captions, slow GPU and mouse capture denial. |
| Street and coast | Representative five-star search, cover and four damage states, replacement car, three lighting phases, shore and atlas orientation checks. Verify legitimate public route boundaries and both rendering backends. Record busy street and long-session memory traces. |
| Visual and content review | Render a playable close, middle and far view with real meter scale. Compare adult anatomy, working clothing, skin under stage lights, street and coast breaks, and vehicle surface states. Check the seven missions and three ending captures for the fictional cast, original marks and non-graphic treatment. |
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

Proposed entry name **DegenCity Rio: Last Delivery**. A courier’s final job leads from Copacabana’s working storefronts into a marina party and a police scandal. Drive the shoreline, bring a witness home and get the recording to one of three destinations before dawn. The browser campaign plays solo. Online rounds get fresh cars, objectives and scores every session.
