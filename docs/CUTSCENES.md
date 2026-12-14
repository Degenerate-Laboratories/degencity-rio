# Cutscene direction

Use this guide when staging a [story scene](STORY.md#add-a-scene) or recutting a campaign ending. The [endings bible](ENDINGS.md) gives the story beats and last images. The [Méliès technique index](#méliès-technique-index) gives 424 camera, lighting, editing and look ideas with a Rio application for each.

## Credits playback

After each film, use the [same closing roll](ENDINGS.md#after-every-ending). The live set and the other travel clips loop while visible. The singer’s Instagram credit follows her clip. The clip follows the Music and Master levels. Run `node scripts/check-tribute.mjs http://127.0.0.1:4199/` against Vite for the scrolling and reduced-motion versions, media playback, pause, fallback and replay.

## Stage the beat before picking the shot

1. Write what the player needs to see, hear or infer by the end of the beat. Separate the speaker, the person receiving the news and the detail that changes its meaning. Give the actor time to finish the look or gesture before cutting.
2. Block the actors and the path of the action in a wide or two-shot. Keep screen direction and eyelines consistent across singles and inserts. Cross the axis with a visible move or a new wide that re-establishes positions. Frame a close-up for a change in feeling and an insert for evidence or action the audience must read.
3. Motivate a move with a new sightline, a changing relationship or a handoff to play. Start and finish on strong frames. Let the shot settle on the payoff. A dolly changes the camera position and parallax. A zoom changes the field of view from the same position. For Three.js, record vertical FOV and review aspect ratio alongside camera position and aim. For a full-frame focal length reference with a 36 mm horizontal gate, the vertical FOV in degrees is `2 * atan(36 / (2 * focalLengthMm * aspect)) * 180 / π`, where `aspect` is width divided by height. A 50 mm lens at 16:9 starts near 23° vertical.
4. Establish the expected light source for the room or street. Keep faces, costume clues and background shapes legible under it. Use one selective accent when attention has to shift. Carry the room tone across a coverage change and time sound bridges to the next location or time card.
5. Keep the visual fact in the coverage. The player needs enough time to recognize the pendant, the date, the payment, the dog’s position or the empty seat. Preserve the existing dialogue, caption, choice and checkpoint order as you refine the view.

Prefer in-engine dialogue, faces and cameras. The story rig supports fixed shots, a push, interpolation of position and aim, field of view, an orbit and vehicle mounts. Stage actor looks, gestures and movement in the relevant scene. Use the existing film path for difficult action, with entry and exit frames matched to the live set. Plan readable coverage on both graphics backends, stationary alternatives for intense camera motion, and a still or written beat if an optional clip fails. Leave clean title and caption space in the authored frame, and use the game's bundled voices, effects and music offline. [Story camera rig](../src/story/shots.ts)

The Santa Marta opener uses a 12-second 720p video captured from the game’s existing camera path. The balcony and phone call resume in the engine. Space or Enter skips the video. Missing media and reduced motion go directly to the live balcony. Use `?live-fly-in` on the public build or `?campaign&live-fly-in` in development to compare the original camera move.

## Reviewing a cut

On degencity.ai use `/play/?ending=` followed by `deadline`, `ransom`, `police`, `rival-spare`, `rival-kill`, `gang-spare` (Dia cinco) or `gang-kill` (A cadeira). Press **Play Campaign**. The preview uses a separate tab save. **Back to game** on the results screen returns to the regular campaign.

Run `node scripts/check-music.mjs http://127.0.0.1:4446 --masters` against the local server, adjusting the port if needed. The duration check counts only the scenes with music. `tools/ending-review/ending_score.py` calculates the return point from the picture times. `ending_sound.py` places the room tone and effects before the final dialogue encode. Keep the stereo score separate so the Music setting also controls the club chorus.

To watch the yacht party and Bruna’s dance together, open `?gang=ending-spare&ending=rival-spare&fromScene=gang-yacht-party`. In development, `fromScene` plays from the named scene through credits. Use `shot=gang-bruna-date` instead for the dance alone. The bedroom and rooftop scenes in *A cadeira* are `rival-pool-fall` and `gang-shots`.

On the development server, open `?gang=ending-kill` for *A cadeira* or `?gang=ending-spare` for *Dia cinco*. The other five cuts use `?review=film:deadline`, `?review=film:ransom`, `?review=film:police`, `?review=film:rival-kill` and `?review=film:rival-spare`. Press Play. Space goes to the next cue, Escape pauses, and the controls return on pointer movement or keyboard focus. For the dinner alone, use `?gang=ending-kill&ending=rival-kill&shot=rival-chair`.

Run `make check-ending-playback ARGS=--stills` for one Chrome WebGL 2 observation per scene on Low. The report and stills are under `test-results/ending-playback`. Use `ARGS="--natural gang-kill"` to play through to credits without seeking, or `ARGS="--blocked-clip --pt police"` to check the live fallback and Portuguese captions. Run `make check-rival-stage` to compare framing, occupied places and the number of chairs.

The shared director carries camera moves across consecutive lines with the same framing. Reduced motion suppresses decorative pushes and orbits while allowing pans that keep a moving person in view. Use fitted seat clips for dining chairs, armchairs, booths, the bunk and interviews. The hips settle onto the cushion and the limbs solve against the floor and armrests in each rig's proportions. Use a held last frame for a fallen actor through a reverse angle or a final line.

## First passes to try

These are editorial proposals for existing scenes. Use the current script and ending timeline for approved story facts and timing.

| Scene | Coverage proposal | Read the cut for |
| --- | --- | --- |
| Santa Marta at blue hour | Establish the hillside and bay, descend toward the lit balcony, and settle at the rail before the first-person phone view. Let the house light and the cool exterior share the frame. | Where Léo is, which home is his, and where control resumes. |
| Necklace and August photo | Use an insert for the pendant, hold Luana's response in a two-shot or clean single, then echo its framing on the August photo upstairs. Keep the date in focus during the inspection. | The connection between the gift and the relationship. Give both props enough screen time to register. |
| First Tomé call | Keep the phone in Léo’s space and hold on him listening. Use the caller’s tone, Farofa’s off-screen bark and Luana’s response to place the danger on the far end of the line. Keep room tone under the pauses and caption meaningful nonverbal sounds. | Who has Farofa, who reacts, and why Léo takes the call seriously. Listen once at normal game mix level and watch again with captions. |
| Posto 6 search | Establish Léo and Pinho in the interview room. Match the live entry and exit frames around the action insert. Let the taped packet read and cut back to Léo’s reaction. | Where the packet appears and how Léo reacts. Compare costume, hand position, direction, light and room tone across both cuts. |
| Upper bedroom choice | Play the triangle of Léo, Tomé and Luana in one master. Use a held reaction after “I opened the door.” Reframe only when Luana steps between them, then leave space for the choice. | Luana’s agency, who looks at whom, and the exact moment the player decides. |
| Police ending | Stage the cuffs, marked envelope and blue folder as separate readable beats. Hold Luana’s look at the chain before the kiss. Match the DOPA grille to the yacht rail at the cut described in the endings bible. | Who detains Léo, who gets paid, who leaves with the folder, and that Farofa stays with Léo. |
| Ransom ending | Track Farofa’s release from gate to Léo in one readable direction. Give Luana room to finish her refusal. Bring in the pool party sound under the existing black and finish on the balcony with Léo and Farofa. | Luana chooses to stay, Farofa comes home, and the last image has time to land. |
| Deadline ending | Keep a clear promenade master, cut briefly to the home memories, and return to the same kiosk geography. Bring the action back to the already established location. Hold Luana by the pool after the kennel beat. | The memories read as Léo’s memories and the end is clear at ordinary speed. Use the same readable clues in the reduced-motion cut. |
| Rival endings | Repeat the wide setup at the exact same terrace position, aim and FOV through the time cards in both films. Cover Farofa at floor level between wides where the script calls for him. | The head chair’s position makes the growing or emptying table clear. Farofa closes the distance in the spare cut and moves away in the kill cut. |

## Alto da Coruja capture

The linked shot plays in one 24.8-second insert. The cut moves from the rear approach to the gate-level drag, then to the holding room. Its plaster has a low painted dado, a stained vent, exposed electrical conduit and a worn workbench under a hanging lamp. The hammer insert ends on the lift. Two sounds and Léo’s face carry the impacts. The cold hospital insert starts on his gauze and then opens up to his face for “Well, that was a bad idea.” Léo is seated squarely on the lowered cot with both feet on the floor. His right wrist rises as he studies the bandage, then he glances up to speak.

The authoring stage is in [tools/ridge-film](../tools/ridge-film). Its geometry and seeded materials are original and it uses existing campaign cast rigs. Place the three private masters `hospital.mp3`, `reaction.mp3` and `workbench.mp3` in the work folder. Generate mouth cues with `python3 tools/ridge-film/mix.py <work-folder> --audio-only`, then capture with `node tools/ridge-film/capture.mjs <dev-url> <work-folder>`. Run the mix again without the flag to encode the campaign MP4. The campaign plays the resulting MP4 locally and uses timed English or Brazilian Portuguese captions. The gate sequence remains skippable.

## Police route editorial review

Start at `/?review=police` on the dev server. Press **Play Campaign**, walk in through the front door, and use **F** at Ferraz’s counter. Play the entrance, interview and march before boarding. `/?review=police:convoy` opens the helicopter muster and `/?ending=police` replays the finished film for comparison.

The first visit already gives Léo grounds to distrust Ferraz and Pinho. Pinho pulls a packet from Léo’s pocket, and Bastos offers to make the charge disappear in exchange for the folder. At the march, Léo even says Ferraz wants his own accounts back. The raid gives Pinho a chance to win Léo over. He teases Léo about his shoelace, Bastos asks Léo to cover him, and on landing Pinho promises to look after Farofa. In the landing capture, the squad crowds the camera while that promise plays. Give the player a clear view of Pinho making it and Léo taking him at his word.

| Beat | Editorial proposal | What should read |
| --- | --- | --- |
| Posto 6 | Stay in Léo’s view through the threshold. Keep Ferraz’s welcome warm. In the search insert, make Pinho’s hand and Léo’s first look at the packet clear in one match on action. | Ferraz offers help and then uses the packet to put Léo in his debt. |
| Helicopter and landing | Keep the firefight in the player’s view. On landing, try a shared frame of Pinho and Léo for “I’ve got Farofa’s side,” and hold for Léo to look back before he follows the squad. | The two have just covered each other. Léo believes Pinho when he says he’ll look after Farofa. |
| Bedroom to helipad | Hold long enough to identify Pinho taking Tomé into custody. Open with a wider view on the pad so we can see where Tomé and Pinho stand. Cut on Pinho’s hand as the escort becomes an arrest, then hold Léo’s reaction. | The officer who took Tomé into custody is now cuffing Léo. Tomé has walked free. |
| Payment and departure | Give the manila envelope and its “F. – dia 5” mark a readable insert. Return to Léo while Ferraz explains the raid, using an L-cut to let Ferraz’s voice finish over Léo’s face. Give Bastos and the blue folder their own clear moment. | Tomé keeps the hill, Ferraz takes his regular payment and Bastos takes the evidence that could expose the deal. |
| Holding cell and yacht | Reuse the geography of the first lockup. Match the cell grille to the yacht rail and try bringing in marina sound under the rail before the deck reveal. Preserve the hold on Léo with Farofa and the final hold on Luana and Tomé. | Léo is back where the deal started, Ferraz is celebrating with Tomé, and Farofa stays with Léo. |

The current 2:18 film gives five helipad action inserts about 54 seconds of timeline space. Review the cuffs and payment first. Léo says Pinho has the wrong man at 0:00, before the wide cuff insert begins at 0:02.5. In the insert, the officers wait before turning him and his wrists are small against their uniforms. At 0:14.4 the live payday shot already shows the marked envelope behind Ferraz’s arm. The next take starts with it in front of Tomé before he hands it over. Keep the envelope with Tomé through the question, cut on the handoff and let the mark read once. Trim around the turns and handoffs, then compare a closer insert from the live set. Retain Luana’s look at the chain, her line and the kiss as a distinct beat after the police deal.

Review a full-speed cut and a captions-only pass. Starting at Posto 6, check that a first-time viewer can name Pinho as the officer who turns on Léo, say when Léo starts to trust him, and explain what Ferraz, Bastos and Tomé each get. Use the isolated ending replay to check whether the picture still shows who cuffs whom and who gets paid.

## Shot notes and review

For each shot, write the story beat, scene or line ID, cut-in and cut-out cues, actor marks and eyelines, camera start and end position, aim and vertical FOV, focus subject, light source, carry-over sound, and the frame control returns to the player. For an action clip, record the matched game frames and its missing-media fallback. A cut timed to dialogue uses the bundled recording and captions as its reference.

- Play the scene through its normal trigger. Keep a start, payoff and exit still for framing, then watch the full scene at normal speed with sound and with captions alone. Check the opening, reveal and handoff end to end. Use a narrow viewport to catch clipped faces, props and captions.
- Inspect the camera move through the real room or street. Look for near-plane intersections, occluding foreground, drifting eye lines, wardrobe or prop discontinuities, and light popping during a cut. Compare both graphics backends if the technique depends on rendering.
- Check the relevant Space/Enter behavior, story choice, replay, reload or checkpoint, offline bundled playback, and the missing or stalled clip path where applicable. For effects with roll, blur, flashing or rapid camera travel, author a stable, readable version for reduced motion. Keep VO, captions and the point of the cut in that version.
- Use [the playtest paths](PLAYTEST.md#run-a-playtest) for campaign entry and route checks. With a dev build, `?story=0.04` opens the necklace scene and `?ending=deadline&shot=deadline-party` isolates an editorial shot. Follow the normal campaign path for the final handoff check.

## Méliès technique index

Each entry pairs the source’s name with an original application or review exercise. Stylized treatments marked as private studies can be explored against a captured game frame when they help a specific beat. The campaign’s look and accepted scene direction guide the final choice. [Méliès Cinematic Techniques](https://melies.co/cinematic-techniques)

- [Camera movement](#camera-movement) and [framing and shot size](#framing-and-shot-size)
- [Camera angles](#camera-angles), [lighting](#lighting) and [composition](#composition)
- [Lenses and optics](#lenses-and-optics), [color and film look](#color-and-film-look) and [time and motion](#time-and-motion)
- [In-camera and optical effects](#in-camera-and-optical-effects) and [editing and transitions](#editing-and-transitions)
- [Atmosphere and weather](#atmosphere-and-weather), [genre looks](#genre-looks) and [viral looks](#viral-looks)

### Camera movement

| Technique | Application in DegenCity Rio |
| --- | --- |
| Slow Zoom In | Narrow the FOV gradually as Léo recognizes a detail in the August photo. Hold camera position. [Méliès](https://melies.co/cinematic-techniques/camera-movement/slow-zoom-in) |
| Slow Zoom Out | Widen from Léo at the table until the empty seats register. Keep the perspective fixed. [Méliès](https://melies.co/cinematic-techniques/camera-movement/slow-zoom-out) |
| Crash Zoom In | Snap to the packet at the moment Léo realizes it is there. Compare it against a straight insert. [Méliès](https://melies.co/cinematic-techniques/camera-movement/crash-zoom-in) |
| Crash Zoom Out | Snap from the bike detail back to the people around it in a draft of the deadline cut. [Méliès](https://melies.co/cinematic-techniques/camera-movement/crash-zoom-out) |
| Dolly In | Move toward Luana as she chooses her words. Use shifting doorframe parallax to make the move physical. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-in) |
| Dolly Out | Retreat from Léo on the balcony until the surrounding roofs enter the frame. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-out) |
| Dolly Left | Slide left past the DOPA counter post to bring Ferraz’s face clear of the glass frame. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-left) |
| Dolly Right | Slide right across the compound gatepost to reveal Farofa running toward Léo. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-right) |
| Pan Left | Stay planted and turn left from the gate bell to the person answering it. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pan-left) |
| Pan Right | Stay planted and turn right from Luana to Farofa as she asks Léo to take him. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pan-right) |
| Tilt Up | Follow Léo’s gaze from the gate threshold to the exterior bedroom stair. [Méliès](https://melies.co/cinematic-techniques/camera-movement/tilt-up) |
| Tilt Down | Follow Tomé’s hand from his face down to the marked envelope. [Méliès](https://melies.co/cinematic-techniques/camera-movement/tilt-down) |
| Whip Pan | Use a quick turn between two fixed points in an action insert. Hold its landing on the reaction. [Méliès](https://melies.co/cinematic-techniques/camera-movement/whip-pan) |
| Whip Tilt | Test a fast upward tilt from footsteps to the gallery above. Use a clean cut for the steady version. [Méliès](https://melies.co/cinematic-techniques/camera-movement/whip-tilt) |
| Pedestal Up | Raise the camera vertically from Farofa’s level to human eye level at the gate. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pedestal-up) |
| Pedestal Down | Lower the camera vertically to let Farofa take over the frame at the table. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pedestal-down) |
| Crane Up | Rise and travel out above the terrace as the party’s layout comes into view. [Méliès](https://melies.co/cinematic-techniques/camera-movement/crane-up) |
| Crane Down | Descend from the Santa Marta roofs toward the balcony Léo is about to occupy. [Méliès](https://melies.co/cinematic-techniques/camera-movement/crane-down) |
| Crane Over | Move over a terrace wall to show the layout of the chairs and the pool together. [Méliès](https://melies.co/cinematic-techniques/camera-movement/crane-over) |
| Jib Shot | Arc the camera on a short arm from the pool edge up to the table at the terrace. [Méliès](https://melies.co/cinematic-techniques/camera-movement/jib) |
| 360-Degree Orbit | Use a private blocking pass around the bedroom to find clean angles. Select a short readable section if it earns a story shot. [Méliès](https://melies.co/cinematic-techniques/camera-movement/orbit-360) |
| Arc Left | Move left around Léo at the bell to expose Tomé in the background while keeping Léo in frame. [Méliès](https://melies.co/cinematic-techniques/camera-movement/arc-left) |
| Arc Right | Move right around Ferraz so the envelope and his face share the reveal. [Méliès](https://melies.co/cinematic-techniques/camera-movement/arc-right) |
| Tracking Shot | Move beside Léo and Farofa down the kerb at their pace. [Méliès](https://melies.co/cinematic-techniques/camera-movement/tracking) |
| Follow Shot | Stay behind Pinho’s squad and show the start of the stair they are heading toward. [Méliès](https://melies.co/cinematic-techniques/camera-movement/follow) |
| Steadicam | Float at walking height behind Léo through Aurélio’s boteco. Preserve the feel of a walking operator. [Méliès](https://melies.co/cinematic-techniques/camera-movement/steadicam) |
| Handheld | Give a brief subjective beat small irregular drift. Use a stable frame to carry the same information. [Méliès](https://melies.co/cinematic-techniques/camera-movement/handheld) |
| Gimbal Shot | Keep the horizon level on a tight follow through the house hall and ease to a stop at the doorway. [Méliès](https://melies.co/cinematic-techniques/camera-movement/gimbal) |
| FPV Drone | Privately test a fast, banked route above the rooftops. Screen the slow opening route separately for legibility. [Méliès](https://melies.co/cinematic-techniques/camera-movement/fpv-drone) |
| Aerial Pullback | Start with the Santa Marta balcony as a recognizable anchor, then rise back across the hillside. [Méliès](https://melies.co/cinematic-techniques/camera-movement/aerial-pullback) |
| Aerial Push In | Advance above the bay toward the block that contains Léo’s house. [Méliès](https://melies.co/cinematic-techniques/camera-movement/aerial-push) |
| Push In | Tighten on Léo when he hears Luana call Tomé by name. Pick a move duration that leaves his reaction visible. [Méliès](https://melies.co/cinematic-techniques/camera-movement/push-in) |
| Pull Out | Widen away from the final table portrait until the chair arrangement tells the outcome. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pull-out) |
| Static Locked-Off | Repeat identical table framing across the rival time cards so changes come from the people and chairs. [Méliès](https://melies.co/cinematic-techniques/camera-movement/static) |
| Dolly Zoom | Move the camera and counter with FOV to hold Léo’s scale while the background shifts. Test only for a moment of altered perception. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-zoom) |
| Dutch Roll | Start level, roll into a tilted horizon during a subjective shock, then cut to a stable anchor. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dutch-roll) |
| Camera Roll | Test a controlled roll around the lens axis for a private memory study. Keep geometry and horizon deliberate. [Méliès](https://melies.co/cinematic-techniques/camera-movement/camera-roll) |
| Double Dolly | Move Léo and the camera together at matched speed for a detached memory shot. Keep it out of ordinary walking coverage. [Méliès](https://melies.co/cinematic-techniques/camera-movement/double-dolly) |
| SnorriCam | Keep Léo’s face fixed relative to a body-mounted perspective while the background moves in a private shock test. [Méliès](https://melies.co/cinematic-techniques/camera-movement/snorricam) |
| Locked-On | Anchor the pendant clasp in frame while Luana turns so the viewer can track it without searching. [Méliès](https://melies.co/cinematic-techniques/camera-movement/locked-on) |
| Walk and Talk | Stage Léo and Nando side by side through a readable stretch of lane. Preserve eyelines and leave room ahead. [Méliès](https://melies.co/cinematic-techniques/camera-movement/walk-and-talk) |
| Hyperlapse | Sample positions along a Santa Marta route to compress travel in an editorial study. Use an existing place card when geography needs a clean break. [Méliès](https://melies.co/cinematic-techniques/camera-movement/hyperlapse) |
| Slider Shot | Make a short, slow lateral move along the bar to reveal the blue ledger from behind a foreground object. [Méliès](https://melies.co/cinematic-techniques/camera-movement/slider) |
| Lazy Susan | Rotate a prop on its own axis in private reference footage to compare pendant and clasp silhouettes. [Méliès](https://melies.co/cinematic-techniques/camera-movement/lazy-susan) |
| Bolt Cam | Test a precise high-speed move toward the clasp on a rigged insert. Keep a static plate to compare clarity. [Méliès](https://melies.co/cinematic-techniques/camera-movement/bolt-cam) |
| Aerial | Use the opening overhead vantage to relate the hillside to the bay before dropping into human scale. [Méliès](https://melies.co/cinematic-techniques/camera-movement/aerial) |
| Arc | Curve around a subject while holding aim, then stop when the second character’s face clears. [Méliès](https://melies.co/cinematic-techniques/camera-movement/arc) |
| Choreo | Time a camera glide and Luana’s step into the bedroom triangle as one rehearsed beat. [Méliès](https://melies.co/cinematic-techniques/camera-movement/choreo) |
| Conveyor | Move at constant lateral speed along Bete’s press bench to study repeated workstations and sheets. [Méliès](https://melies.co/cinematic-techniques/camera-movement/conveyor) |
| Dolly | Choose a start and finish in world space and watch the doorway parallax throughout the move. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly) |
| Falling | Test a lens descending with a dropped harmless prop in a memory insert. Give the prop a clear landing frame. [Méliès](https://melies.co/cinematic-techniques/camera-movement/falling) |
| Fixed Cam | Leave the camera attached to one place while Farofa runs fully into and out of view. [Méliès](https://melies.co/cinematic-techniques/camera-movement/fixed-cam) |
| Omnidirectional | Render a private 360° sphere at the terrace table and inspect the set behind every candidate shot. [Méliès](https://melies.co/cinematic-techniques/camera-movement/omnidirectional) |
| Pan | Rotate horizontally at a fixed point to follow a look from the bedroom door to the wall photo. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pan) |
| Parallax | Move sideways past the balcony rail so the nearby spindles travel faster than the distant bay. [Méliès](https://melies.co/cinematic-techniques/camera-movement/parallax) |
| Pass Through | Test a continuous virtual path through the boteco window in previs and use the reveal to set the next real shot. [Méliès](https://melies.co/cinematic-techniques/camera-movement/pass-through) |
| Tilt | Use a vertical pivot to discover the upper landing at the end of Léo’s view up the stairs. [Méliès](https://melies.co/cinematic-techniques/camera-movement/tilt) |
| Trucking | Slide parallel to the promenade, keeping Léo and the kerb at a steady distance. [Méliès](https://melies.co/cinematic-techniques/camera-movement/trucking) |
| Wandering | Give a private environmental study a drifting observer through an empty boteco. Land on a story detail before using it in a cut. [Méliès](https://melies.co/cinematic-techniques/camera-movement/wandering) |
| Zoom | Alter FOV from a planted position on an insert and compare it with a camera move for perspective. [Méliès](https://melies.co/cinematic-techniques/camera-movement/zoom) |
| Eyes In | Travel into Luana’s gaze in a private memory transition until the iris supplies the outgoing shape. [Méliès](https://melies.co/cinematic-techniques/camera-movement/eyes-in) |
| Mouth In | Travel from a speaking portrait into the mouth in a private stylized study and compare it with an ordinary close-up. [Méliès](https://melies.co/cinematic-techniques/camera-movement/mouth-in) |
| Eating Zoom | Try a quick move toward a bite in a Farol menu study. Keep the campaign scene on the conversation. [Méliès](https://melies.co/cinematic-techniques/camera-movement/eating-zoom) |
| Buckle Up | Mount the camera in the cabin with the passenger so the interior holds steady while the road moves. [Méliès](https://melies.co/cinematic-techniques/camera-movement/buckle-up) |
| Car Chasing | Use a second vehicle’s viewpoint to keep both cars’ direction readable in watched pursuit coverage. [Méliès](https://melies.co/cinematic-techniques/camera-movement/car-chasing) |
| Car Grip | Bolt the view to a hood, door or bumper and leave a strip of bodywork in frame beside the passing road. [Méliès](https://melies.co/cinematic-techniques/camera-movement/car-grip) |
| Road Rush | Try a low road-facing mount in a private arrival study. Check that fast paving motion leaves the destination readable. [Méliès](https://melies.co/cinematic-techniques/camera-movement/road-rush) |
| Flying Cam Transition | Test a flying link between outdoor story beats only where the route itself explains the relationship. [Méliès](https://melies.co/cinematic-techniques/camera-movement/flying-cam-transition) |
| Through Object In | Enter the bell opening in a private scale-changing transition and use it to reveal a new view. [Méliès](https://melies.co/cinematic-techniques/camera-movement/through-object-in) |
| Through Object Out | Travel out through a stylized lens or aperture to reveal the surrounding world from the inside. [Méliès](https://melies.co/cinematic-techniques/camera-movement/through-object-out) |
| Super Dolly In | Test a large move from skyline to a single balcony target, with a clean settled final composition. [Méliès](https://melies.co/cinematic-techniques/camera-movement/super-dolly-in) |
| Super Dolly Out | Pull far enough from the terrace to situate it on the morro in a private ending study. [Méliès](https://melies.co/cinematic-techniques/camera-movement/super-dolly-out) |
| Dolly Zoom In | Move closer and widen FOV to keep the face the same size as the space behind it seems to stretch away. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-zoom-in) |
| Dolly Zoom Out | Move back and narrow FOV to keep the face the same size as the background appears to crowd it. [Méliès](https://melies.co/cinematic-techniques/camera-movement/dolly-zoom-out) |
| YoYo Zoom | Test alternating lens moves toward and away from a prop in a private arcade or title study. [Méliès](https://melies.co/cinematic-techniques/camera-movement/yoyo-zoom) |
| Rapid Zoom In | Tighten FOV quickly toward the envelope with a readable landing before returning to coverage. [Méliès](https://melies.co/cinematic-techniques/camera-movement/rapid-zoom-in) |
| Rapid Zoom Out | Widen quickly from Farofa’s face to show his distance from Léo’s chair. [Méliès](https://melies.co/cinematic-techniques/camera-movement/rapid-zoom-out) |
| Head Tracking | Pin Léo’s face in a head-relative frame through one turn and examine how the room swings behind him. [Méliès](https://melies.co/cinematic-techniques/camera-movement/head-tracking) |
| Hero Cam | Track a named actor from a low three-quarter view with a hard edge of light to test a strong entrance. [Méliès](https://melies.co/cinematic-techniques/camera-movement/hero-cam) |
| Robo Arm | Design a repeatable multi-axis pass around the chain for close review. Mark the curve and endpoint explicitly. [Méliès](https://melies.co/cinematic-techniques/camera-movement/robo-arm) |
| Wiggle | Use one small side-to-side oscillation in a private reflection study and review the steady variant. [Méliès](https://melies.co/cinematic-techniques/camera-movement/wiggle) |
| 3D Rotation | Orbit and change elevation around the chair in private reference footage to compare the back, seat and silhouette. [Méliès](https://melies.co/cinematic-techniques/camera-movement/3d-rotation) |
| Crane Over The Head | Pass over Léo’s head and finish near straight down so his position reads against the terrace plan. [Méliès](https://melies.co/cinematic-techniques/camera-movement/crane-over-the-head) |
| Earth Zoom | Use a private map-to-neighborhood test for orientation. Keep actual campaign geography grounded in the existing skyline and route. [Méliès](https://melies.co/cinematic-techniques/camera-movement/earth-zoom) |
| Jib Down | Dip on a short arm from standing faces to Farofa at Léo’s feet. [Méliès](https://melies.co/cinematic-techniques/camera-movement/jib-down) |
| Jib Up | Rise on a short arm from the envelope to the shared view of Tomé and Ferraz. [Méliès](https://melies.co/cinematic-techniques/camera-movement/jib-up) |

### Framing and shot size

| Technique | Application in DegenCity Rio |
| --- | --- |
| Extreme Close-Up | Fill the frame with the pendant engraving or a shift in Luana’s eyes. Hold long enough to register. [Méliès](https://melies.co/cinematic-techniques/framing/extreme-close-up) |
| Choker Shot | Crop close around Léo’s face for a held reaction. Check chin, forehead and caption clearance. [Méliès](https://melies.co/cinematic-techniques/framing/choker) |
| Close-Up | Let Luana’s face carry the reply about why she stays. Hold the first reaction after the line. [Méliès](https://melies.co/cinematic-techniques/framing/close-up) |
| Medium Close-Up | Give Ferraz’s face and shoulders room for a restrained response at the desk. [Méliès](https://melies.co/cinematic-techniques/framing/medium-close-up) |
| Medium Shot | Keep Léo’s hands and face in frame while he studies the bag or answers the phone. [Méliès](https://melies.co/cinematic-techniques/framing/medium-shot) |
| Cowboy Shot | Frame from mid-thigh up when posture and a hand at Léo’s side need to read together in the bedroom. [Méliès](https://melies.co/cinematic-techniques/framing/cowboy-shot) |
| Full Body | Keep Farofa and Léo head to toe during the gate reunion, including the moment of contact. [Méliès](https://melies.co/cinematic-techniques/framing/full-body) |
| Long Shot | Show the whole person with enough of the promenade to read distance and direction. [Méliès](https://melies.co/cinematic-techniques/framing/long-shot) |
| Extreme Long Shot | Put a tiny figure against the hillside and bay to place the scene in Rio. [Méliès](https://melies.co/cinematic-techniques/framing/extreme-long-shot) |
| Establishing Shot | Open on a recognizable street, gate or room entrance before moving to faces. [Méliès](https://melies.co/cinematic-techniques/framing/establishing-shot) |
| Master Shot | Cover the bedroom beat continuously with all principal actors and the doorway in view. [Méliès](https://melies.co/cinematic-techniques/framing/master-shot) |
| Two-Shot | Keep Léo and Luana together when the reply changes how they see each other. [Méliès](https://melies.co/cinematic-techniques/framing/two-shot) |
| Three-Shot | Keep Luana’s move between the two men visible in the shared bedroom frame. [Méliès](https://melies.co/cinematic-techniques/framing/three-shot) |
| Group Shot | Gather the occupied table into one image so friendships and changes in attendance read. [Méliès](https://melies.co/cinematic-techniques/framing/group-shot) |
| Insert Shot | Give the August date or the envelope mark its own legible evidence frame. [Méliès](https://melies.co/cinematic-techniques/framing/insert) |
| Cutaway | Break away from the conversation to Farofa at the doorway, then return with the original eyeline intact. [Méliès](https://melies.co/cinematic-techniques/framing/cutaway) |
| Reaction Shot | Stay with Léo when someone else says the words that change his understanding. [Méliès](https://melies.co/cinematic-techniques/framing/reaction-shot) |
| Over-the-Shoulder Coverage | Keep a shoulder as the spatial anchor through dialogue reversals and preserve the camera side. [Méliès](https://melies.co/cinematic-techniques/framing/over-the-shoulder-frame) |
| Single | Isolate Luana in one frame when her answer needs to stand on its own. [Méliès](https://melies.co/cinematic-techniques/framing/single) |
| Cut-ins | Move closer within the current action to show a grip, clasp or stamp without losing the wider action’s direction. [Méliès](https://melies.co/cinematic-techniques/framing/cut-ins) |
| Gesture | Frame Luana’s hand settling on a shoulder so the position and time carry intent. [Méliès](https://melies.co/cinematic-techniques/framing/gesture) |
| Interview | Use opposing seated coverage in the DOPA room, with fixed eye lines and a stable shared master. [Méliès](https://melies.co/cinematic-techniques/framing/interview) |
| Product | Treat the hero pendant as a prop study with readable surfaces, scale and clasp before shooting the story. [Méliès](https://melies.co/cinematic-techniques/framing/product) |
| Video Portraits | Hold on a named cast member’s quiet breathing in a private likeness and lighting review. [Méliès](https://melies.co/cinematic-techniques/framing/video-portraits) |
| Wide Shot | Frame the gate, stair and approach in one view before handing the player control. [Méliès](https://melies.co/cinematic-techniques/framing/wide-shot) |

### Camera angles

| Technique | Application in DegenCity Rio |
| --- | --- |
| Eye Level | Match standing eye height on the balcony for a credible equal exchange. [Méliès](https://melies.co/cinematic-techniques/camera-angles/eye-level) |
| High Angle | Look down from the upper landing to give the spatial relation between Léo and the gate. [Méliès](https://melies.co/cinematic-techniques/camera-angles/high-angle) |
| Low Angle | Look up from the foot of the stairs to show how the upper bedroom overlooks the yard. [Méliès](https://melies.co/cinematic-techniques/camera-angles/low-angle) |
| Bird's-Eye View | Use a steep overhead view to orient the terrace, pool and yard in a planning still. [Méliès](https://melies.co/cinematic-techniques/camera-angles/birds-eye) |
| Worm's-Eye View | Look steeply upward from near the paving in an insert where vertical scale matters. [Méliès](https://melies.co/cinematic-techniques/camera-angles/worms-eye) |
| Overhead Top-Down | Point straight down at the table to map seats in private review. [Méliès](https://melies.co/cinematic-techniques/camera-angles/overhead) |
| Ground Level | Frame Farofa from his own height at the veranda opening. [Méliès](https://melies.co/cinematic-techniques/camera-angles/ground-level) |
| Dutch Angle | Hold a canted horizon for one subjective memory frame with a level counterpart. [Méliès](https://melies.co/cinematic-techniques/camera-angles/dutch-angle) |
| Point of View | Cut from Léo looking to the August photo framed from where he stands. [Méliès](https://melies.co/cinematic-techniques/camera-angles/pov) |
| Profile | Let the silhouette and distance between Luana and Léo read in a side-on two-shot. [Méliès](https://melies.co/cinematic-techniques/camera-angles/profile) |
| Three-Quarter Angle | See both eyes and the turn of Luana’s shoulder without flattening the face. [Méliès](https://melies.co/cinematic-techniques/camera-angles/three-quarter) |
| Reverse Angle | Answer the shot on Ferraz with Léo’s reaction from the other end of the same axis. [Méliès](https://melies.co/cinematic-techniques/camera-angles/reverse-angle) |
| Trunk Shot | Test a low enclosed view looking out past a lifted lid during a prop study. [Méliès](https://melies.co/cinematic-techniques/camera-angles/trunk-shot) |
| Hip Level | Hold the bag handover and hands in a camera set around waist height. [Méliès](https://melies.co/cinematic-techniques/camera-angles/hip-level) |
| Shoulder Level | Match shoulder height for grounded coverage on the stairs or in the interview room. [Méliès](https://melies.co/cinematic-techniques/camera-angles/shoulder-level) |
| First-Person | Use the playable eye position for the balcony call and orient the player before the handback. [Méliès](https://melies.co/cinematic-techniques/camera-angles/first-person) |
| Fourth Wall | Reserve direct-to-lens address for a private outtake or a deliberate presentation frame. [Méliès](https://melies.co/cinematic-techniques/camera-angles/fourth-wall) |
| Object POV | Put the lens at the bell or photo to test what a fixed object’s viewpoint shows of Léo. [Méliès](https://melies.co/cinematic-techniques/camera-angles/object-pov) |
| Incline | Test a small roll on the hillside approach to make the ground feel less settled. Keep a level take for comparison. [Méliès](https://melies.co/cinematic-techniques/camera-angles/incline) |

### Lighting

| Technique | Application in DegenCity Rio |
| --- | --- |
| Three-Point Lighting | Calibrate key, fill and separation on the face rig, then motivate their directions from the existing room. [Méliès](https://melies.co/cinematic-techniques/lighting/three-point-lighting) |
| Key Light | Let the Santa Marta kitchen spill set the direction of the main light on the balcony. [Méliès](https://melies.co/cinematic-techniques/lighting/key-light) |
| Fill Light | Lift the dark cheek just enough to keep a reply and facial animation visible. [Méliès](https://melies.co/cinematic-techniques/lighting/fill-light) |
| Backlight | Use a practical behind the group to separate their outline from the terrace. [Méliès](https://melies.co/cinematic-techniques/lighting/backlight) |
| Rim Light | Trace Farofa’s dark outline with a narrow edge so his ears read by the veranda. [Méliès](https://melies.co/cinematic-techniques/lighting/rim-light) |
| Kicker | Give the far edge of Tomé’s shoulder a small side-rear accent from the terrace light. [Méliès](https://melies.co/cinematic-techniques/lighting/kicker) |
| Hair Light | Let the bedroom lamp pick out the edge of Luana’s hair against the wall. [Méliès](https://melies.co/cinematic-techniques/lighting/hair-light) |
| Eye Light | Add a plausible catchlight that keeps the listener alive in a close reaction. [Méliès](https://melies.co/cinematic-techniques/lighting/eye-light) |
| High-Key Lighting | Use a bright, low-contrast private cast reference to check whether costume and face detail survive. [Méliès](https://melies.co/cinematic-techniques/lighting/high-key) |
| Low-Key Lighting | Keep most of the DOPA cell dark while a motivated patch holds Léo and Farofa legible. [Méliès](https://melies.co/cinematic-techniques/lighting/low-key) |
| Chiaroscuro | Shape the interview room with clear masses of light and shadow and place the evidence in a readable one. [Méliès](https://melies.co/cinematic-techniques/lighting/chiaroscuro) |
| Rembrandt Lighting | Test an angled key that leaves a small lit triangle below the far eye in an Aurélio portrait. [Méliès](https://melies.co/cinematic-techniques/lighting/rembrandt) |
| Butterfly Lighting | Try a centered high key in a private Luana portrait and check the small shadow under the nose. [Méliès](https://melies.co/cinematic-techniques/lighting/butterfly-lighting) |
| Loop Lighting | Move the key slightly off axis for a short nose shadow that stays separate from the cheek shadow. [Méliès](https://melies.co/cinematic-techniques/lighting/loop-lighting) |
| Split Lighting | Divide the face with a side key for a tense pause and retain enough detail on the darker half. [Méliès](https://melies.co/cinematic-techniques/lighting/split-lighting) |
| Short Lighting | Light the cheek turned away from camera to add depth to a three-quarter portrait. [Méliès](https://melies.co/cinematic-techniques/lighting/short-lighting) |
| Broad Lighting | Light the larger visible cheek for a more open look in a two-person conversation. [Méliès](https://melies.co/cinematic-techniques/lighting/broad-lighting) |
| Silhouette | Read Farofa by outline against the brighter veranda when his distance matters more than his expression. [Méliès](https://melies.co/cinematic-techniques/lighting/silhouette) |
| Motivated Lighting | Aim a soft fill or edge from the direction of a named lamp, window or open doorway. [Méliès](https://melies.co/cinematic-techniques/lighting/motivated-lighting) |
| Practical Lighting | Include the working kitchen lamp or gate fixture in frame so the player sees the apparent source. [Méliès](https://melies.co/cinematic-techniques/lighting/practical-lighting) |
| Available Light | Stage a draft with the scene’s existing daylight and fixtures to discover viable marks and coverage. [Méliès](https://melies.co/cinematic-techniques/lighting/available-light) |
| Naturalistic Ambient | Let plausible room or sky tone carry shadow detail across the whole room. [Méliès](https://melies.co/cinematic-techniques/lighting/naturalistic-ambient) |
| Bounce Light | Lift the shaded side of a face with light that appears to come off the pale tile or wall. [Méliès](https://melies.co/cinematic-techniques/lighting/bounce-light) |
| Hard Light | Use a defined shadow from a small street fixture to separate the kiosk threshold. [Méliès](https://melies.co/cinematic-techniques/lighting/hard-light) |
| Soft Light | Spread the balcony key so skin and wardrobe details hold through a turn. [Méliès](https://melies.co/cinematic-techniques/lighting/soft-light) |
| Side Lighting | Use window-side light in the interview room to show volume and facial shifts. [Méliès](https://melies.co/cinematic-techniques/lighting/side-lighting) |
| Top Light | Use the existing DOPA ceiling fixture direction and keep the eye sockets legible from the seat. [Méliès](https://melies.co/cinematic-techniques/lighting/top-light) |
| Underlighting | Test restrained pool bounce on a night face. Check that the eyes and chain remain legible. [Méliès](https://melies.co/cinematic-techniques/lighting/under-light) |
| Cross Lighting | Light opposing dialogue marks across the space so both speaking faces have shape from the master. [Méliès](https://melies.co/cinematic-techniques/lighting/cross-lighting) |
| Window Light | Let the window direction govern a face and frame it together with the actor when useful. [Méliès](https://melies.co/cinematic-techniques/lighting/window-light) |
| Candlelight | Use a small warm practical in a private table lighting study. Keep exposure on faces through any flicker. [Méliès](https://melies.co/cinematic-techniques/lighting/candlelight) |
| Neon Practicals | Let a visible venue sign color nearby glass and a small area of skin while preserving the face. [Méliès](https://melies.co/cinematic-techniques/lighting/neon-practical) |
| Golden Hour | Test low warm sun on an existing dawn or evening beat only where the campaign hour fits. [Méliès](https://melies.co/cinematic-techniques/lighting/golden-hour) |
| Blue Hour | Balance the opener’s cool sky and the warm Santa Marta interior while preserving roof silhouettes. [Méliès](https://melies.co/cinematic-techniques/lighting/blue-hour) |
| Dappled Light | Use broken shade on a quiet exterior. Keep clue text out of the moving patches. [Méliès](https://melies.co/cinematic-techniques/lighting/dappled-light) |
| Gobo Lighting | Use a patterned shadow from the DOPA grille or shutters to make the source’s direction tangible. [Méliès](https://melies.co/cinematic-techniques/lighting/gobo-lighting) |
| Volumetric Light | Reveal one shaft in light haze on the terrace and keep the view of faces and exits clear. [Méliès](https://melies.co/cinematic-techniques/lighting/volumetric-light) |
| Cameo Lighting | Put one face in a pool of light against dark surroundings for a private ending-card treatment. [Méliès](https://melies.co/cinematic-techniques/lighting/cameo-lighting) |
| Epiphany | Let a plausible doorway reveal or shift in exposure bring a face forward exactly when it reacts. [Méliès](https://melies.co/cinematic-techniques/lighting/epiphany) |
| Spotlight | Confine a practical pool of light to the ledger or speaker and keep surrounding geography in the master. [Méliès](https://melies.co/cinematic-techniques/lighting/spotlight) |
| Glam | Use a large soft key and eye catchlights in a private portrait pass, preserving the accepted likeness. [Méliès](https://melies.co/cinematic-techniques/lighting/glam) |

### Composition

| Technique | Application in DegenCity Rio |
| --- | --- |
| Rule of Thirds | Place Léo on one third and the gate or exit on the other when both carry story. [Méliès](https://melies.co/cinematic-techniques/composition/rule-of-thirds) |
| Golden Ratio | Test a proportional guide for sea, hillside and balcony in the opening frame. [Méliès](https://melies.co/cinematic-techniques/composition/golden-ratio) |
| Central Framing | Put the head chair on center so occupation and emptiness share the same reference. [Méliès](https://melies.co/cinematic-techniques/composition/central-framing) |
| Centered Composition | Set the main subject at center and use background lines to keep the surrounding scene balanced. [Méliès](https://melies.co/cinematic-techniques/composition/centered-composition) |
| Symmetry | Frame the table and chair against balanced architecture to make changes in the guests easy to compare. [Méliès](https://melies.co/cinematic-techniques/composition/symmetry) |
| Asymmetry | Weight the occupied side of the gate and reserve the other side for Farofa’s movement. [Méliès](https://melies.co/cinematic-techniques/composition/asymmetry) |
| Leading Lines | Let the stair rail and risers carry the eye to the upper landing. [Méliès](https://melies.co/cinematic-techniques/composition/leading-lines) |
| Frame within Frame | Use the DOPA bars or veranda opening to enclose the subject and keep the outside visible. [Méliès](https://melies.co/cinematic-techniques/composition/frame-in-frame) |
| Negative Space | Leave open chairs and empty terrace visible around Léo in the final hold. [Méliès](https://melies.co/cinematic-techniques/composition/negative-space) |
| Foreground Interest | Place a soft balcony rail or door edge up front to provide depth without hiding the point of the shot. [Méliès](https://melies.co/cinematic-techniques/composition/foreground-interest) |
| Layered Depth | Put the gate in front, actors in the middle, and stairs or hillside beyond. [Méliès](https://melies.co/cinematic-techniques/composition/layered-depth) |
| Diagonal Composition | Use a diagonal stair or tabletop to guide attention from one person to the next. [Méliès](https://melies.co/cinematic-techniques/composition/diagonal-composition) |
| Triangular Composition | Block Léo, Luana and Tomé into a clear triangle with room to show Luana stepping forward. [Méliès](https://melies.co/cinematic-techniques/composition/triangular-composition) |
| Headroom | Keep the eyes at a deliberate height and inspect crops of tall actors on narrow screens. [Méliès](https://melies.co/cinematic-techniques/composition/headroom) |
| Lead Room | Leave space ahead of Farofa so his movement toward Léo stays visible. [Méliès](https://melies.co/cinematic-techniques/composition/lead-room) |
| Short Siding | Give Léo less space in his look direction for a close reaction where confinement is the point. [Méliès](https://melies.co/cinematic-techniques/composition/short-siding) |
| Visual Weight | Balance a nearby dark shoulder against the bright distant face the audience should read. [Méliès](https://melies.co/cinematic-techniques/composition/visual-weight) |
| Repetition and Pattern | Use repeated table settings and paving waves to make a missing person or moving figure stand out. [Méliès](https://melies.co/cinematic-techniques/composition/repetition-pattern) |
| Figure-Ground | Adjust contrast or blocking until Farofa’s ears read against the floor and doorway. [Méliès](https://melies.co/cinematic-techniques/composition/figure-ground) |
| Tonal Contrast | Place a light envelope against Tomé’s darker costume for quick recognition. [Méliès](https://melies.co/cinematic-techniques/composition/contrast-composition) |
| One-Point Perspective | Align the DOPA corridor around a single central depth line to hold the cell approach. [Méliès](https://melies.co/cinematic-techniques/composition/one-point-perspective) |
| Vanishing Point | Place the destination near the converge point of curb or rails during a watched arrival. [Méliès](https://melies.co/cinematic-techniques/composition/vanishing-point) |
| Dirty Frame | Keep a soft shoulder or gate edge in the foreground when it tells us who is observing. [Méliès](https://melies.co/cinematic-techniques/composition/dirty-frame) |
| Clean Frame | Clear foreground clutter for the photo date, the envelope mark or the final expression. [Méliès](https://melies.co/cinematic-techniques/composition/clean-frame) |
| Look Space | Give Luana’s glance a destination and preserve that direction into the reverse shot. [Méliès](https://melies.co/cinematic-techniques/composition/look-space) |
| Architexture | Let tile, bars, stairs and railings dominate one place-setting frame so the location tells its own story. [Méliès](https://melies.co/cinematic-techniques/composition/architexture) |
| Reflections | Use the pool surface or glazed counter as a second plane. Check it for duplicate distractions. [Méliès](https://melies.co/cinematic-techniques/composition/reflections) |
| Screen in Screen | Keep Léo’s phone in the same frame as the listening actor when both the call and reaction matter. [Méliès](https://melies.co/cinematic-techniques/composition/screen-in-screen) |
| Tableau | Hold people and props in a composed wide at the end of a time jump and let the audience read the arrangement. [Méliès](https://melies.co/cinematic-techniques/composition/tableau) |
| Void | Test a private figure against plain dark or light for a fate-card mood study. [Méliès](https://melies.co/cinematic-techniques/composition/void) |
| Voyeur | Frame from behind a grille or glass for a deliberately concealed viewpoint when the story warrants it. [Méliès](https://melies.co/cinematic-techniques/composition/voyeur) |
| Windows | Use the interruption of window bars, clear panes and reflections to compose interior and exterior together. [Méliès](https://melies.co/cinematic-techniques/composition/windows) |

### Lenses and optics

| Technique | Application in DegenCity Rio |
| --- | --- |
| 14mm Ultra-Wide | Test a full-frame equivalent for the house layout and keep crucial faces away from the edges. [Méliès](https://melies.co/cinematic-techniques/lenses/ultra-wide-14mm) |
| 24mm Wide | Establish the bedroom geography with a wide lens and enough distance to avoid stretched faces. [Méliès](https://melies.co/cinematic-techniques/lenses/24mm-wide) |
| 35mm Moderate Wide | Keep Léo and the Santa Marta lane legible in one natural walking setup. [Méliès](https://melies.co/cinematic-techniques/lenses/35mm-moderate) |
| 50mm Normal | Start seated dialogue here and choose distance for a measured perspective. [Méliès](https://melies.co/cinematic-techniques/lenses/50mm-normal) |
| 85mm Portrait | Back the camera up for a close Luana portrait with controlled separation behind her. [Méliès](https://melies.co/cinematic-techniques/lenses/85mm-portrait) |
| 135mm Telephoto | Put distance between camera and figures and compare how the yacht party layers compress. [Méliès](https://melies.co/cinematic-techniques/lenses/135mm-telephoto) |
| 200mm Long Telephoto | Test a distant view from across the marina for a deliberately observed-from-afar image. [Méliès](https://melies.co/cinematic-techniques/lenses/200mm-long) |
| Anamorphic | Test a wide frame and restrained oval highlights in a private yacht study. Protect subtitle space. [Méliès](https://melies.co/cinematic-techniques/lenses/anamorphic) |
| Spherical | Use ordinary centered projection for dialogue coverage and insert matches in the default camera. [Méliès](https://melies.co/cinematic-techniques/lenses/spherical) |
| Fisheye | Confine strongly bowed lines to a private door-view experiment where source perspective makes sense. [Méliès](https://melies.co/cinematic-techniques/lenses/fisheye) |
| Tilt-Shift | Test a tilted plane of focus over an overhead layout as a private miniature study. [Méliès](https://melies.co/cinematic-techniques/lenses/tilt-shift) |
| Macro | Use a tight prop shot for the engraving or clasp and check readability with blur disabled. [Méliès](https://melies.co/cinematic-techniques/lenses/macro) |
| Probe Lens | Test a narrow low camera weaving beside table props to show Farofa’s floor-level path. [Méliès](https://melies.co/cinematic-techniques/lenses/probe-lens) |
| Split Diopter | Keep a foreground envelope and a separate distant character sharp together in a private focus test. [Méliès](https://melies.co/cinematic-techniques/lenses/split-diopter) |
| Vintage Cine Glass | Evaluate softer edges, lower contrast and restrained flare in a captured memory frame. [Méliès](https://melies.co/cinematic-techniques/lenses/vintage-cine) |
| Telephoto Compression | Move back and narrow FOV to bring distant background layers closer together in perspective. [Méliès](https://melies.co/cinematic-techniques/lenses/compression) |
| Magnification | Increase the size of the date or engraving in frame until it reads at ordinary playback size. [Méliès](https://melies.co/cinematic-techniques/lenses/magnification) |

### Color and film look

| Technique | Application in DegenCity Rio |
| --- | --- |
| Teal and Orange | Test cool bay shadows against warm room practicals while keeping skin and the actual gold tone believable. [Méliès](https://melies.co/cinematic-techniques/color/teal-orange) |
| Bleach Bypass | Try hard contrast and muted color in a private DOPA grade, checking faces and dark fabric. [Méliès](https://melies.co/cinematic-techniques/color/bleach-bypass) |
| Monochrome | Assess the cell-to-yacht match in grayscale to see which lines and faces carry across on value alone. [Méliès](https://melies.co/cinematic-techniques/color/monochrome) |
| Sepia | Test a restrained warm brown grade on a private memory frame around the August photo. [Méliès](https://melies.co/cinematic-techniques/color/sepia) |
| Desaturation | Take saturation down selectively in the cell so face, dog and grille stay distinct. [Méliès](https://melies.co/cinematic-techniques/color/desaturation) |
| Hyper-Saturation | Test concentrated color in a private pool party version and protect skin tone. [Méliès](https://melies.co/cinematic-techniques/color/hyper-saturation) |
| Cool Blue | Use cool exterior values for Santa Marta at blue hour while keeping the living room light recognizable. [Méliès](https://melies.co/cinematic-techniques/color/cool-blue) |
| Warm Amber | Let the kitchen or bar practical carry a warm hue across the cut. [Méliès](https://melies.co/cinematic-techniques/color/warm-amber) |
| Filmic Faded | Test softer black values and gentler color for a memory study while preserving caption contrast. [Méliès](https://melies.co/cinematic-techniques/color/filmic-faded) |
| Cross Process | Try a deliberate emulsion-like color cast in private editorial comparison. [Méliès](https://melies.co/cinematic-techniques/color/cross-process) |
| Day for Night | Compare a graded daytime reference against the real night rig. Match sky brightness and shadow behavior. [Méliès](https://melies.co/cinematic-techniques/color/day-for-night) |
| Tungsten Balance | Set the color reference for warm interior fixtures and check how the exterior reads through the window. [Méliès](https://melies.co/cinematic-techniques/color/tungsten-balance) |
| Moonlight Gel | Try a cool key suggested by night sky, with enough neutral fill to read faces. [Méliès](https://melies.co/cinematic-techniques/color/moonlight-gel) |
| Split Toning | Bias shadows and highlights separately in a pool-to-balcony comparison while keeping similar skin consistent. [Méliès](https://melies.co/cinematic-techniques/color/split-tone) |
| Natural Grade | Start route dialogue here with believable skin, practicals and street colors. [Méliès](https://melies.co/cinematic-techniques/color/natural-grade) |
| Color Shift | Move the palette intentionally at a time or place break and check viewer orientation across the cut. [Méliès](https://melies.co/cinematic-techniques/color/color-shift) |
| Vintage | Mock up a plausible aged treatment for the photo or a memory plate in private review. [Méliès](https://melies.co/cinematic-techniques/color/vintage) |
| Palette | Record the dominant, secondary and accent colors for each actual location before matching shots. [Méliès](https://melies.co/cinematic-techniques/color/palette) |
| Overexposed | Test soft highlight rolloff around bright windows while protecting faces and evidence. [Méliès](https://melies.co/cinematic-techniques/color/overexposed) |

### Time and motion

| Technique | Application in DegenCity Rio |
| --- | --- |
| Slow Motion | Give one expressive gesture more screen time in an action insert and keep audio timing deliberate. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/slow-motion) |
| Fast Motion | Compress routine activity in a private transition study and leave dialogue at its recorded rate. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/fast-motion) |
| Speed Ramp | Ease into and out of a short slowed action beat, with a full-speed version for comparison. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/speed-ramp) |
| Freeze Frame | Try a held image where a time card needs a stable frame, and keep the central story clue visible. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/freeze-frame) |
| Time-Lapse | Compress changing sky or exterior light around a fixed Santa Marta camera in an editorial test. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/time-lapse) |
| Step Printing | Repeat recorded frames in a private memory insert to make the cadence visibly uneven. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/step-printing) |
| Reverse Motion | Reverse an innocuous action in a private fragmented-memory study and check continuity at both edges. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/reverse-motion) |
| Bullet Time | Explore a shifted camera viewpoint around a single paused story instant in private previs. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/bullet-time) |
| Long Take | Let Luana finish a difficult reply in one sustained shot with readable listening and room tone. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/long-take) |
| Oner | Rehearse a complete gate exchange without cuts and cover all required actions with blocking. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/one-er) |
| Motion Blur | Give moving hands or foreground edges coherent blur in an action take and preserve the important contact frame. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/motion-blur) |
| Stutter / Stop-Stutter | Test an interrupted cadence in a short subjective insert and compare a steady cut. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/stutter) |
| Boomerang | Use one forward-and-reverse gesture loop in a private effect study away from plot evidence. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/boomerang) |
| Infinite Loop | Match start and end position and lighting on a menu-safe ambient study of the bay. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/infinite-loop) |
| Stop Motion | Test hand-placed incremental prop movement in a private paper-cutaway treatment. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/stop-motion) |
| Low Shutter | Use a short exposure for crisp moving edges in a private action study and assess its abrupt cadence at normal speed. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/low-shutter) |
| Timelapse Glam | Compress a stylistic wardrobe or makeup change around one locked portrait in private cast review. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/timelapse-glam) |
| Timelapse Human | Hold Léo at natural speed against rapidly interval-sampled movement around the terrace in a private study. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/timelapse-human) |
| Timelapse Landscape | Keep the camera fixed on the bay as clouds, tide impression and daylight change. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/timelapse-landscape) |
| Frozen in Motion | Hold figures mid-action while an element or camera position changes in private previs. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/frozen-in-motion) |
| Moonwalk | Study backward glide with forward-walk footwork for a stylized baile outtake. [Méliès](https://melies.co/cinematic-techniques/time-and-motion/moonwalk) |

### In-camera and optical effects

| Technique | Application in DegenCity Rio |
| --- | --- |
| Lens Flare | Let a visible kiosk or dock lamp graze the lens and check that loss of contrast leaves faces readable. [Méliès](https://melies.co/cinematic-techniques/effects/lens-flare) |
| Anamorphic Flare | Test a restrained horizontal streak from one yacht practical in a private lens comparison. [Méliès](https://melies.co/cinematic-techniques/effects/anamorphic-flare) |
| Halation | Try a warm fringe on bright practicals in a recorded night plate without washing out the lamp shape. [Méliès](https://melies.co/cinematic-techniques/effects/halation) |
| Film Grain | Compare fine moving texture with the clean in-engine frame at 720p and normal playback. [Méliès](https://melies.co/cinematic-techniques/effects/film-grain) |
| Bokeh | Use distant bay lights as recognizable soft points behind a stable close face. [Méliès](https://melies.co/cinematic-techniques/effects/bokeh) |
| Double Exposure | Layer the balcony and Léo’s face in a private deadline memory study. Keep each layer individually recognizable. [Méliès](https://melies.co/cinematic-techniques/effects/double-exposure) |
| Rack Focus | Hold one frame as attention travels from the foreground chain to Luana’s eyes. [Méliès](https://melies.co/cinematic-techniques/effects/rack-focus) |
| Shallow Focus | Isolate the pending reply with one sharp eye. Verify focus throughout the actor’s small moves. [Méliès](https://melies.co/cinematic-techniques/effects/shallow-focus) |
| Deep Focus | Let the gate exchange and Farofa’s path read together with near and far detail clear. [Méliès](https://melies.co/cinematic-techniques/effects/deep-focus) |
| Forced Perspective | Use a single-view composition to exaggerate the apparent size of the head chair for key art. [Méliès](https://melies.co/cinematic-techniques/effects/forced-perspective) |
| Light Leak | Test a brief warm edge wash as a private memory cue. Leave face and text clear. [Méliès](https://melies.co/cinematic-techniques/effects/light-leak) |
| Vignette | Add restrained edge falloff to a private portrait study and compare visibility of the door. [Méliès](https://melies.co/cinematic-techniques/effects/vignette) |
| Chromatic Aberration | Try subtle edge fringing in a private degraded-lens pass and check that date lettering stays crisp. [Méliès](https://melies.co/cinematic-techniques/effects/chromatic-aberration) |
| Infrared | Study pale foliage and a dark sky from reflected near-infrared in a private hillside variant. [Méliès](https://melies.co/cinematic-techniques/effects/infrared) |
| Night Vision | Use a source-identified intensified camera view in a private screen insert and keep its information readable. [Méliès](https://melies.co/cinematic-techniques/effects/night-vision) |
| Thermal | Use a private fictional sensor view with a clear heat-value scale for visual comparisons. [Méliès](https://melies.co/cinematic-techniques/effects/thermal) |
| Slit-Scan | Time-stretch passing quay lights along a slit axis in a private title-motion study. [Méliès](https://melies.co/cinematic-techniques/effects/slit-scan) |
| Kaleidoscope | Use repeated mirrored pool lights for a private music or credits study. [Méliès](https://melies.co/cinematic-techniques/effects/kaleidoscope) |
| Light Flash | Compare a low-intensity exposure transition with a plain cut for the deadline memory bridge. [Méliès](https://melies.co/cinematic-techniques/effects/light-flash) |
| Projections | Put a moving bay plate on a surface in a private projection study and distinguish its light from the room’s. [Méliès](https://melies.co/cinematic-techniques/effects/projection-mapping) |
| Morph | Align the pendant outline to another silhouette and animate the shape between them in a private transition study. [Méliès](https://melies.co/cinematic-techniques/effects/match-morph) |
| Altered State | Test one subjective change in motion, focus or color around a deadline memory and retain a readable anchor. [Méliès](https://melies.co/cinematic-techniques/effects/altered-state) |
| Anthropo | Give Farofa a matched eyeline and a reaction frame so his choice to stay at the threshold reads. [Méliès](https://melies.co/cinematic-techniques/effects/anthropo) |
| Cinemagraph | Hold the balcony still while steam or bay highlights loop in a private gallery option. [Méliès](https://melies.co/cinematic-techniques/effects/cinemagraph) |
| Collage | Compose original frames, time cards and paper layers together in a private route recap. [Méliès](https://melies.co/cinematic-techniques/effects/collage) |
| Datamosh | Test deliberate compression smear in a private in-world video study with a clean readable reference. [Méliès](https://melies.co/cinematic-techniques/effects/datamosh) |
| Diorama | Have a tabletop-scale private terrace model carry a single composition study of the chairs. [Méliès](https://melies.co/cinematic-techniques/effects/diorama) |
| Distortions | Reserve curved space for a private subjective lens pass and check vertical room lines against the clean frame. [Méliès](https://melies.co/cinematic-techniques/effects/distortions) |
| Duplication | Composite two versions of a seated figure for a private paired-ending graphic. [Méliès](https://melies.co/cinematic-techniques/effects/duplication) |
| Echo Print | Leave one offset afterimage of a turning head in a private memory frame. [Méliès](https://melies.co/cinematic-techniques/effects/echo-print) |
| Feedback | Build a recursive screen-in-screen study using the in-game TV and original source frames. [Méliès](https://melies.co/cinematic-techniques/effects/feedback) |
| Floating UI | Prototype a spatial clue annotation in private review and check it against normal phone and caption placement. [Méliès](https://melies.co/cinematic-techniques/effects/floating-ui) |
| Focal Shift | Transfer focus from the doorframe to Farofa when he decides where to stop. [Méliès](https://melies.co/cinematic-techniques/effects/focal-shift) |
| Generative | Use scene rules to scatter or grow motion for a private title layer, and record the seed for repeatability. [Méliès](https://melies.co/cinematic-techniques/effects/generative) |
| Levitation | Hold a keepsake unsupported above a static plate in a private dreamlike prop study. [Méliès](https://melies.co/cinematic-techniques/effects/levitation) |
| Masking | Limit a subjective view with the true railing gap or a motivated viewfinder shape. [Méliès](https://melies.co/cinematic-techniques/effects/masking) |
| Mixed Media | Layer an original drawing and a captured game plate in a private gallery treatment. [Méliès](https://melies.co/cinematic-techniques/effects/mixed-media) |
| Morphing | Animate a matched contour change from a rail to a drawn line in a private credits test. [Méliès](https://melies.co/cinematic-techniques/effects/morphing) |
| Object Portal | Use the August photo as the opening onto a private memory visualization of another place. [Méliès](https://melies.co/cinematic-techniques/effects/object-portal) |
| Photogrammetry | Study how a rights-cleared scanned surface holds from a new angle when evaluating a close reference. [Méliès](https://melies.co/cinematic-techniques/effects/photogrammetry) |
| Ratio Switch | Test a taller photo-shaped insert inside the wide bedroom frame and preserve captions on both sides. [Méliès](https://melies.co/cinematic-techniques/effects/ratio-switch) |
| Scale Shift | Enlarge a keepsake against the unchanged room in a private dream-effects study. [Méliès](https://melies.co/cinematic-techniques/effects/scale-shift) |
| Shadow Box | Stack cut silhouettes at distinct depths to study the hill, roofline and one small figure. [Méliès](https://melies.co/cinematic-techniques/effects/shadow-box) |
| Transformation | Change the room dressing in continuous view for a private design sketch of the terrace across years. [Méliès](https://melies.co/cinematic-techniques/effects/transformation) |
| Typography | Mock up spatial letters against the terrace in private review and compare readability with the existing title card. [Méliès](https://melies.co/cinematic-techniques/effects/typography) |
| Wigglegram | Alternate two very near viewpoints of a still terrace frame in a private stereoscopic test. [Méliès](https://melies.co/cinematic-techniques/effects/wigglegram) |
| X-Ray | Reveal the interior layers of a radio or bell in a private diagram-like prop study. [Méliès](https://melies.co/cinematic-techniques/effects/x-ray) |
| Zoetrope | Test sampled successive poses from Farofa’s run as a spinning private motion study. [Méliès](https://melies.co/cinematic-techniques/effects/zoetrope) |
| Focus Change | Settle a quick transfer of sharpness from the envelope to Ferraz and check the midpoint frame. [Méliès](https://melies.co/cinematic-techniques/effects/focus-change) |
| Floating Fall | Give a dropped photo a slow downward drift in a private memory image while it still lands. [Méliès](https://melies.co/cinematic-techniques/effects/floating-fall) |
| Smash and Grab | In a fictional action insert, use close urgent coverage and read the aftermath through the actor’s reaction. [Méliès](https://melies.co/cinematic-techniques/effects/smash-and-grab) |
| Cyclope | Try a close circular fisheye point of view from a fictional door viewer in private review. [Méliès](https://melies.co/cinematic-techniques/effects/cyclope) |
| Particles | Add countable motes where a light beam reveals the air and stop before they obscure eyes or captions. [Méliès](https://melies.co/cinematic-techniques/effects/particles) |
| Argus | Arrange repeating camera viewpoints in a private surveillance collage of the empty compound. [Méliès](https://melies.co/cinematic-techniques/effects/argus) |
| Sticker Peel | Test a curling illustrated layer that reveals a game plate beneath in private gallery motion. [Méliès](https://melies.co/cinematic-techniques/effects/sticker-peel) |
| Selfie Twin | Put a duplicate performer in a wide phone-arm frame for a private effect test. [Méliès](https://melies.co/cinematic-techniques/effects/selfie-twin) |
| Bubbles | Test refracted highlights through drifting soap bubbles in a private domestic memory image. [Méliès](https://melies.co/cinematic-techniques/effects/bubbles) |

### Editing and transitions

| Technique | Application in DegenCity Rio |
| --- | --- |
| Match Cut | Link the DOPA grille to the yacht rail with shared line placement at the cut. [Méliès](https://melies.co/cinematic-techniques/editing/match-cut) |
| Graphic Match | Align the pendant and an element in the August photo by shape and position for a visual echo. [Méliès](https://melies.co/cinematic-techniques/editing/graphic-match) |
| Match on Action | Begin a handover in the master and finish it in the detail with the same hand, pace and direction. [Méliès](https://melies.co/cinematic-techniques/editing/match-action) |
| Jump Cut | Omit elapsed ride time through an existing route edit and preserve passenger and travel direction. [Méliès](https://melies.co/cinematic-techniques/editing/jump-cut) |
| Smash Cut | Cut sharply from a quiet home memory back to the present promenade, landing on a familiar visual anchor. [Méliès](https://melies.co/cinematic-techniques/editing/smash-cut) |
| Dissolve | Overlap two near-matched balcony views for a private passage-of-time test and compare it with the existing card. [Méliès](https://melies.co/cinematic-techniques/editing/dissolve) |
| Fade In / Fade Out | Use a fade through black to punctuate the approved time break and leave a clean space for narration. [Méliès](https://melies.co/cinematic-techniques/editing/fade) |
| Wipe | Test an obvious moving boundary in a private illustration or recap, aligned to the composition. [Méliès](https://melies.co/cinematic-techniques/editing/wipe) |
| Iris | Test a shaped close around the necklace in a private edit. Keep the evidence visible before the aperture closes. [Méliès](https://melies.co/cinematic-techniques/editing/iris) |
| Cross-Cutting | Alternate action strands only when the timeline supports their simultaneity, and identify both locations first. [Méliès](https://melies.co/cinematic-techniques/editing/cross-cut) |
| Split Screen | Compare the rival table outcomes in two simultaneous review frames taken at the same story time. [Méliès](https://melies.co/cinematic-techniques/editing/split-screen) |
| Montage | Compress years in the rival endings through repeated terrace compositions and meaningful changes in the seats. [Méliès](https://melies.co/cinematic-techniques/editing/montage) |
| Axial Cut | Jump down the same lens axis to a tighter view of the ledger date with matching placement. [Méliès](https://melies.co/cinematic-techniques/editing/axial-cut) |
| Invisible Cut | Hide the join at a dark door edge if the incoming frame continues the same movement and room sound. [Méliès](https://melies.co/cinematic-techniques/editing/invisible-cut) |
| J-Cut / L-Cut (Visual Setup) | Start the baile ambience over black before the pool view, or leave Luana’s voice over Léo’s reaction after cutting from her. [Méliès](https://melies.co/cinematic-techniques/editing/l-cut-visual) |
| Crash Cut | Enter a test cut directly on a strong, already moving image, such as Farofa already running into a new frame. [Méliès](https://melies.co/cinematic-techniques/editing/crash-cut) |
| Flash Cut | Place a brief recognizable home image inside the deadline encounter and compare it with a longer held memory. [Méliès](https://melies.co/cinematic-techniques/editing/flash-cut) |
| Match Motion | Match the direction and apparent speed of a glance or gesture across a planned time break. [Méliès](https://melies.co/cinematic-techniques/editing/match-motion) |
| Match Split | Align the terrace table edge across two halves in a private side-by-side ending comparison. [Méliès](https://melies.co/cinematic-techniques/editing/match-split) |
| Quick Cuts | Compress consecutive neutral details in a short insert while keeping each clue’s separate read. [Méliès](https://melies.co/cinematic-techniques/editing/quick-cuts) |
| Set Transition | Change the dressing or architectural layer in a continuous private terrace time-jump study. [Méliès](https://melies.co/cinematic-techniques/editing/set-transition) |
| Transitions | Note the incoming and outgoing image, sound, and reason for every visible transition in a shot list. [Méliès](https://melies.co/cinematic-techniques/editing/transitions) |
| Fragments | Assemble a memory from Farofa, the ball and Luana’s smile so the viewer can infer the home moment. [Méliès](https://melies.co/cinematic-techniques/editing/fragments) |

### Atmosphere and weather

| Technique | Application in DegenCity Rio |
| --- | --- |
| Rain | Catch a small amount in exterior light and check the effects on wardrobe, sound and coverage continuity. [Méliès](https://melies.co/cinematic-techniques/atmosphere/rain) |
| Fog | Use believable depth falloff only where the authored weather calls for it and preserve the staircase or kerb. [Méliès](https://melies.co/cinematic-techniques/atmosphere/fog) |
| Mist | Give the bay a low, lightly veiled layer that stops short of hiding the balcony and faces. [Méliès](https://melies.co/cinematic-techniques/atmosphere/mist) |
| Atmospheric Haze | Separate Rio’s distant hills from the near architecture in the fly-in. [Méliès](https://melies.co/cinematic-techniques/atmosphere/haze) |
| Smoke | Hold a readable aftermath silhouette at the kiosk and match smoke direction between angles. [Méliès](https://melies.co/cinematic-techniques/atmosphere/smoke) |
| Dust Motes | Let a few motes reveal a shaft in the boteco or house without making the air uniformly busy. [Méliès](https://melies.co/cinematic-techniques/atmosphere/dust-motes) |
| Steam | Backlight bathroom steam selectively and preserve Luana’s face and the doorway in the live insert. [Méliès](https://melies.co/cinematic-techniques/atmosphere/steam) |
| Snow | Keep as a private weather or hypothetical plate study outside the campaign’s Rio weather. [Méliès](https://melies.co/cinematic-techniques/atmosphere/snow) |
| Wet-Down | Use a wet street state and the existing lamps to test reflections in the watched arrival. [Méliès](https://melies.co/cinematic-techniques/atmosphere/wet-down) |
| Sparks and Embers | Place any fictional aftermath particles where the key catches them and keep the focal action clear. [Méliès](https://melies.co/cinematic-techniques/atmosphere/sparks) |
| Dust and Sand | Let a thin low veil show beach or street wind where it can fit the preceding shot. [Méliès](https://melies.co/cinematic-techniques/atmosphere/dust-storm) |
| Underwater | Review a private pool view with reduced contrast, altered color and a clear waterline reference. [Méliès](https://melies.co/cinematic-techniques/atmosphere/underwater) |
| Ocean | Use the bay’s horizon, surface movement and sound to orient the opening and the yacht close. [Méliès](https://melies.co/cinematic-techniques/atmosphere/ocean) |

### Genre looks

| Technique | Application in DegenCity Rio |
| --- | --- |
| Film Noir | Test a hard, motivated key and a dark side of the face in DOPA. Keep Léo’s expression and the envelope readable. [Méliès](https://melies.co/cinematic-techniques/genre-looks/film-noir) |
| Neo-Noir | Let existing colored night practicals and wet reflections give depth to a morally uneasy street scene. [Méliès](https://melies.co/cinematic-techniques/genre-looks/neo-noir) |
| German Expressionism | Try exaggerated shadow and skewed room geometry in a private subjective study of the DOPA corridor. [Méliès](https://melies.co/cinematic-techniques/genre-looks/german-expressionism) |
| Giallo | Study saturated colored light and a precise zoom in a private tension pass, keeping wardrobe and the story object distinct. [Méliès](https://melies.co/cinematic-techniques/genre-looks/giallo-look) |
| Spaghetti Western | Borrow the alternation between a geography wide and eyes or hands for a tense silent wait at the gate. [Méliès](https://melies.co/cinematic-techniques/genre-looks/spaghetti-western) |
| Found Footage | Attribute any rough private insert to a specific in-world recorder and work with what that person could see. [Méliès](https://melies.co/cinematic-techniques/genre-looks/found-footage-look) |
| Cinéma Vérité | Rehearse Aurélio’s conversation under available light with the camera responding to the performance as it unfolds. [Méliès](https://melies.co/cinematic-techniques/genre-looks/cinema-verite) |
| French New Wave | Try an economical jump in a street transition and keep the route and passenger readable. [Méliès](https://melies.co/cinematic-techniques/genre-looks/french-new-wave) |
| Wuxia | Use a private movement study to see how clear silhouettes and wide geography help a choreographed action phrase. [Méliès](https://melies.co/cinematic-techniques/genre-looks/wuxia-look) |
| Tech Noir | Test hard shadows and cold screen light on a phone or radio for a private mood board. [Méliès](https://melies.co/cinematic-techniques/genre-looks/tech-noir) |
| Southern Gothic | Study humid depth, layered warm shade and worn materials for an atmosphere pass grounded in Rio’s actual buildings. [Méliès](https://melies.co/cinematic-techniques/genre-looks/southern-gothic) |
| Cosmic Horror | Make the person small against the bay or empty terrain for a private isolation study. [Méliès](https://melies.co/cinematic-techniques/genre-looks/cosmic-horror-look) |
| Vaporwave | Try pastel marina colors, flat contrast and soft video edges in a private gallery treatment. [Méliès](https://melies.co/cinematic-techniques/genre-looks/vaporwave-look) |
| Documentary | Use patient observation or a window-lit interview setup to test plainspoken coverage at the boteco. [Méliès](https://melies.co/cinematic-techniques/genre-looks/documentary-look) |
| Blockbuster Gloss | Prioritize a clear silhouette, shaped faces and readable geography over extra light effects on the helipad. [Méliès](https://melies.co/cinematic-techniques/genre-looks/blockbuster-gloss) |
| Arthouse | Hold a fixed, human-scale composition after dialogue so Farofa’s placement can replace another explanation. [Méliès](https://melies.co/cinematic-techniques/genre-looks/arthouse) |
| Animation | Use deliberately shaped light and keyed poses for an original storyboard or illustrated story beat. [Méliès](https://melies.co/cinematic-techniques/genre-looks/animation) |
| BTS | Show camera path, player route and actor marks in a private staging breakdown. [Méliès](https://melies.co/cinematic-techniques/genre-looks/bts) |
| Dreamcore | Test an empty pool glass reflection or soft corridor an actor remembers in a private memory plate. [Méliès](https://melies.co/cinematic-techniques/genre-looks/dreamcore) |
| Dystopian | Study how scale, sightlines and worn fictional signage at DOPA convey the institution before dialogue. [Méliès](https://melies.co/cinematic-techniques/genre-looks/dystopian) |
| Magical Realism | Give a private memory image ordinary room lighting and a single impossible detail governed by the composition. [Méliès](https://melies.co/cinematic-techniques/genre-looks/magical-realism) |
| Maximalism | Let the pool party fill multiple layers and reserve a clear patch for Luana’s look and the subtitles. [Méliès](https://melies.co/cinematic-techniques/genre-looks/maximalism) |
| Photography | Select one decisive still from the held ending image as the reference for the whole shot. [Méliès](https://melies.co/cinematic-techniques/genre-looks/photography) |
| Pixel Art | Reduce a captured street or arcade view to an intentional pixel grid in a private TV-screen study. [Méliès](https://melies.co/cinematic-techniques/genre-looks/pixel-art) |
| Stylistic Suck | Use hesitant framing and imperfect exposure only as properties of a specific in-world recorder in a private study. [Méliès](https://melies.co/cinematic-techniques/genre-looks/stylistic-suck) |
| Video Game | Use the player’s first-person eye line when the cut has to hand control back on an actionable view. [Méliès](https://melies.co/cinematic-techniques/genre-looks/video-game) |
| Weirdcore | Test an off-center, degraded phone still in a private uncanny-memory study. [Méliès](https://melies.co/cinematic-techniques/genre-looks/weirdcore) |

### Viral looks

| Technique | Application in DegenCity Rio |
| --- | --- |
| Agamemnon | Compare hard dusk light and bronze bounce on a still rooftop figure in a private grade. [Méliès](https://melies.co/cinematic-techniques/viral-looks/agamemnon) |
| Ink Riot | Wrap an otherwise steady original portrait in one moving ink layer for a private credits study. [Méliès](https://melies.co/cinematic-techniques/viral-looks/ink-riot) |
| Fallen Angel | Try an isolated figure under a high, dirty shaft of light in a private aftermath study. [Méliès](https://melies.co/cinematic-techniques/viral-looks/fallen-angel) |
| Fairytale Castle | Study how a small figure against a large gate changes scale using a private storybook composition. [Méliès](https://melies.co/cinematic-techniques/viral-looks/fairytale-castle) |
| Comic | Apply hard contours, halftone and limited accents to an original cutscene frame in private gallery review. [Méliès](https://melies.co/cinematic-techniques/viral-looks/comic) |
| Cold Vision | Test icy color or a source-identified thermal read in private. Pick one temperature logic for the entire shot. [Méliès](https://melies.co/cinematic-techniques/viral-looks/cold-vision) |
| Casual Monster Slayer | Study the deadpan contrast of an ordinary character and an impossible companion in a private effect sketch. [Méliès](https://melies.co/cinematic-techniques/viral-looks/casual-monster-slayer) |
| Mighty Fighter | Test a low three-quarter portrait, confident posture and sharp rim for original cast key art. [Méliès](https://melies.co/cinematic-techniques/viral-looks/mighty-fighter) |
| Canvas | Give a fixed private portrait canvas tooth and detectable paint direction while retaining the eyes. [Méliès](https://melies.co/cinematic-techniques/viral-looks/canvas) |
| Pigeons | Test a short lift-off across the promenade as a private motion accent, leaving the central figure visible. [Méliès](https://melies.co/cinematic-techniques/viral-looks/pigeons) |
| Superstar | Use a clean beauty key, steady eye line and a hint of crowd attention in a private party portrait. [Méliès](https://melies.co/cinematic-techniques/viral-looks/superstar) |
| Pearl Earring | Test a single soft window and one jewelry glint against a dark plane in a private Luana portrait. [Méliès](https://melies.co/cinematic-techniques/viral-looks/pearl-earring) |
| LSD | Test reframed light trails and saturated edges in a private subjective look, leaving one recognizable anchor. [Méliès](https://melies.co/cinematic-techniques/viral-looks/lsd) |
| Blue Depth | Separate a private bay composition into progressively cooler distance planes with a clear foreground. [Méliès](https://melies.co/cinematic-techniques/viral-looks/blue-depth) |
| Knight's Diary | Try gilt highlights, iron and textured cloth in a private illuminated-page ending illustration. [Méliès](https://melies.co/cinematic-techniques/viral-looks/knights-diary) |
| 2000s Paparazzi | Test a compact-camera viewpoint, cool balance and hard one-shot light at a private marina arrival. [Méliès](https://melies.co/cinematic-techniques/viral-looks/2000s-paparazzi) |
| Dolphin Ride | Study clean horizon and readable splashes in a private impossible-tourism vignette. [Méliès](https://melies.co/cinematic-techniques/viral-looks/dolphin-ride) |
| Multiverse | Keep Léo recognizable in a private two-pane treatment of both rival outcomes at the shared table. [Méliès](https://melies.co/cinematic-techniques/viral-looks/multiverse) |
| Skatedog | Study low, wide pavement perspective in a private projection of Farofa’s path through frame. [Méliès](https://melies.co/cinematic-techniques/viral-looks/skatedog) |
| Sketch | Use line and hatching for a private boarding panel while preserving eye lines and screen direction. [Méliès](https://melies.co/cinematic-techniques/viral-looks/sketch) |
| Monet Muse | Break the bay reflections into visible color dabs in a private memory illustration. [Méliès](https://melies.co/cinematic-techniques/viral-looks/monet-muse) |
| Akrill | Test thick acrylic texture and controlled high chroma over a private cast plate. [Méliès](https://melies.co/cinematic-techniques/viral-looks/akrill) |
| Magazine | Leave head space for a title and preserve a clear costume silhouette in a private editorial portrait. [Méliès](https://melies.co/cinematic-techniques/viral-looks/magazine) |
| Lost in a Book | Make the binding a threshold into a drawn Rio skyline in a private title experiment. [Méliès](https://melies.co/cinematic-techniques/viral-looks/lost-in-a-book) |
| Penguin Ride | Use honest horizon and plain observational framing in a private absurd-mount motion exercise. [Méliès](https://melies.co/cinematic-techniques/viral-looks/penguin-ride) |
| 3D Render | Compare cast and props in an even studio turntable to catch overly clean materials or weak contact shadows. [Méliès](https://melies.co/cinematic-techniques/viral-looks/3d-render) |
| Action Figure | Make a private toy-scale sculpture study of an original cast silhouette and inspect how wardrobe reads at small sizes. [Méliès](https://melies.co/cinematic-techniques/viral-looks/action-figure) |
| Orbital Presence | Test extreme scale contrast with a tiny figure above a planetary limb in a private title study. [Méliès](https://melies.co/cinematic-techniques/viral-looks/orbital-presence) |
| Acid | Try a distressed, chroma-shifted print of one private memory frame with the face intact. [Méliès](https://melies.co/cinematic-techniques/viral-looks/acid) |
| Noir | Pair a wet exterior and a motivated hard key in a private night treatment of the DOPA arrival. [Méliès](https://melies.co/cinematic-techniques/viral-looks/noir) |
| Race Track | Use a high angle or compressed straight to make the existing circuit legible in a private racing insert study. [Méliès](https://melies.co/cinematic-techniques/viral-looks/race-track) |
| Flash Comic | Try ink edges and one brief light accent in a private panel test and compare a stable frame. [Méliès](https://melies.co/cinematic-techniques/viral-looks/flash-comic) |
| Paper | Test visible fibers and cut edges on an original gallery image or title plate. [Méliès](https://melies.co/cinematic-techniques/viral-looks/paper) |
| Random Glow | Test wandering light leaks or orbs around the edge of a private nightlife plate with the face clear. [Méliès](https://melies.co/cinematic-techniques/viral-looks/random-glow) |
| Toxic | Study yellow-green backlit haze in a private fictional industrial plate and preserve the silhouette through it. [Méliès](https://melies.co/cinematic-techniques/viral-looks/toxic) |
| Broken Mirror | Give each shard a slightly different viewpoint in a private fractured-memory image. [Méliès](https://melies.co/cinematic-techniques/viral-looks/broken-mirror) |
| Hand Paint | Track a visible, wet-looking stroke onto a held original image in private gallery review. [Méliès](https://melies.co/cinematic-techniques/viral-looks/hand-paint) |
| Lava | Use emissive cracks and low orange light beneath dark forms in a private effects study. [Méliès](https://melies.co/cinematic-techniques/viral-looks/lava) |
| Marble | Test veined white stone and hard-to-soft polish on a sculptural cast or prop silhouette in private. [Méliès](https://melies.co/cinematic-techniques/viral-looks/marble) |
| Modern | Emphasize the yacht’s large glass planes, spare shapes and human scale in a private composition study. [Méliès](https://melies.co/cinematic-techniques/viral-looks/modern) |
| Puffin Ride | Study how a wide frame makes an impossible seabird ride legible in private motion reference. [Méliès](https://melies.co/cinematic-techniques/viral-looks/puffin-ride) |
| Origami | Build a paper-fold silhouette of the hillside in a private credits or title experiment. [Méliès](https://melies.co/cinematic-techniques/viral-looks/origami) |
| Two Color | Assign exactly two hue families to figure and ground in a private ending-card image. [Méliès](https://melies.co/cinematic-techniques/viral-looks/two-color) |
| Ultraviolet | Test black-light fluorescence on private venue materials and compare a frame with skin and captions readable. [Méliès](https://melies.co/cinematic-techniques/viral-looks/ultraviolet) |
