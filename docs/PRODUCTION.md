# Production and submission plan

> The world-first rebuild supersedes the *Good Business* campaign and its milestone schedule. The material below records the earlier design and review work. [Current game sheet](../GAMESHEET.md) · [Playable world](WORLD.md)

The schedule uses Central time for work sessions. The hard public upload deadline is **Dec 18, 2026 at 11:59 p.m. PT** or **Dec 19 at 1:59 a.m. CT**. Aim for the first complete build a week before close and a reviewed submission at least 48 hours early. The individual creator owns release and submission. [OpenGame official rules](https://opengame.io/rules)

## Work order

| Dates | Deliverable | Exit check |
| --- | --- | --- |
| Nov 18 | Good Business review build with Atlas, seven mission briefs, model and material samples, and the controller gym | Compare the cash-room visual target to the live Gym. Review realistic faces, vehicle scale, wet street lighting and the Atlas anchors. Log actual asset status and rights. |
| Nov 19–22 | M1 Cash Only · Davi’s stolen hatchback, a short shore and inland approach, the Maré Alta safe and Oficina Sol extraction | Take the drug cash with one interaction, clear a two- or four-star search and extract R$18,000 once. Complete both routes offline and exercise retry and foot fallback. Record time to first input and both rendering backends. |
| Nov 23–30 | Finish the Copa core, the M2 wage choice and M3 yacht choice, M4’s auction reserve and M5’s impound. Build one authored pocket per mission. Start hosted transport after local simulation works. | Verify each early choice commits once and changes the gala and the impound. Two browsers share a car and resolve one result. |
| Dec 1–7 | M6 live broadcast, M7’s board, hearing and buyout paths, credits, captions, control settings, Chaos and guest lobby plus rounds | All 12 branch and ending combinations pass with working retries. Full offline solo reaches credits. Two-to-four player rounds reach results and survive disconnects. |
| Dec 8–11 | Human playthroughs, blockers, materials, runtime and first full private preview | A completed human run per ending. Capture cold start, low-tier browser performance, vehicle damage read and actual round timing. Finish first candidate. |
| Dec 12–16 | Hosted compatibility, provenance, content review, capture and first official entry | OpenGame checks complete. Confirm actual host launch, judged release and timestamp. |
| Dec 17–18 | Review corrections, stability fixes and freeze | Last eligible build playable from a separate signed-out desktop browser. |

First make the Cash Only review loop playable on one short block and its alternate turn. Judge one believable facade, car and set of hands from street level. Capture before and after from the same three positions. Ask another reviewer to compare the pair on their own, identify what could only be in Rio and name the player action visible in each shot. Keep changes that hold up in motion and within the frame budget. Finish one local mission loop before adding more city. The broader Atlas gives bearings and route references. Release surfaces expand around the dense Copa circuit and the small authored pockets needed for the seven objectives.

Reuse **Drive**, **Interact**, **Evade** and **Hold**. Give the yacht’s sponsor reception, gala staff handoff and station takeover their own pace within the existing controls. If first runs finish below two hours, test which choices deserve space to play out. The mission boards specify objective framing from normal playable cameras. [Mission art](MISSION-ART.md)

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
| First minute | A cold player gets into the hatchback, brakes and can tell whose cash they plan to steal. One notice and a single Play action. |
| Complete campaign | Play all 12 combinations of M2 and M3 binary choices and three ending choices. Verify M1 and M4 rewards post once, M2’s separate wage pot remains available after repairs, M3’s payment survives retry and pre-finale cash stays at R$24,000 or higher. Compare outcomes for crew support and remaining cash. Time first runs against 120–180 minutes without optional objectives. Record choices, confusion, idle time and retries. |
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

Proposed entry name **DegenCity Rio: Good Business**. Copacabana mechanic Lia Nascimento steals a kingpin’s hatchback and drug cash. By dawn she can buy a seat at his sponsor’s table, put the operation on the public record or sell her stake and leave. Play the seven-chapter campaign solo or get fresh cars, objectives and scores in each online session.
