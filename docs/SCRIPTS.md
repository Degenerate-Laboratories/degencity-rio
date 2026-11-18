# Campaign and radio scripts

The scene keys and phrases are the first production text. Use Brazilian Portuguese voices, intelligible localized subtitles and place names that read naturally in Rio. A player can skip scenes and interrupt radio lines. Information required for any objective stays on the phone with the relevant waypoint and speaker. Distinct audio buses keep club music and sirens from masking dialogue.

## Opening and onboarding

**Opening notice** · Fictional violence, coercion, drug references and strong language.

One **Play** action leads into M1 on first visit. Free Roam and Online sit on the same menu. The opening frames local work at eye level before the story shows how Davi’s world is financed.

### M1 · Last Delivery

**M1.01 · Posto Azul, near closing.** Cida counts the register as Lia walks in. Umbrellas and plastic chair stacks show normal closings along the beachfront. Entering the hatchback appears as a short prompt when the player approaches the door.

- Cida · “You’re late. The rain stopped before you thought of leaving.”
- Lia · “I was hoping you’d forgotten how clocks work.”
- Cida · “Pouch in the hatchback. Nando left it here. Maré Alta service bay.”
- Lia · “Since when am I running for Davi again?”
- Cida · “You’re running for Nando. He paid your petrol himself.”

Objective **Take the pouch to Maré Alta.** Show the coast and inland approaches when the car starts. Start checkpoint M1.02 on arrival.

**M1.02 · Maré Alta service bay.** A worker in a wet uniform asks for wages, sees the lookout and steps back. One crew member recognizes the hatchback. After the player regains control, begin the game pursuit.

- Worker · “He’s closed the office again. Tell him I’m owed three nights.”
- Lookout · “You can bring that up when you’re invited inside.”
- Lia · “He invite you to stand in the rain, too?”
- Lookout, after she leaves · “That’s the courier. Get Davi on the phone.”
- Cida, over phone · “Sol’s shutter is half up. Come back when the street’s clear.”

Objective **Clear the search and reach Oficina Sol.** Use **Reach Oficina Sol on foot** after a stall or wreck. The pouch stays with Lia. Retry from the service bay exit.

**M1.03 · Oficina Sol.** A mechanic works under a lamp and slides a printed voucher across a dry bench.

- Cida · “That first repair is on me. Bia will be upstairs for another hour.”
- Lia · “You already know what’s in the pouch?”
- Cida · “Nando asked me to keep it away from the club. That’s enough to know.”

### M2 · Dead Air

**M2.01 · Rádio Horizonte, upstairs booth.** Bia places the sealed card on the desk, verifies it, then plays an excerpt. The camera stays on the two people listening.

- Bia · “It’s Nando’s recording. He left a second piece beside it. The ledger dates line up.”
- Recorded Ferraz · “It goes through Maré Alta. Start with the shipment, settle my cut on Friday.”
- Recorded Davi · “Put the crew wages back first. They’ve started asking questions.”
- Lia · “The guy at the club said they owed him three fucking nights.”
- Bia · “They used his pay as leverage. I’m making an index I can read without putting names on air.”
- Lia · “Can you get any of this out?”
- Bia · “When I have a working relay. The spare battery is in the utility court.”

Objective **Recover the spare battery.** After pickup, highlight both return routes. The player can start at the service gate or take the public footpath.

**M2.02 · Radio stair and sound alcove.** On the way back from the court, Lia finds Bia outside the booth. Bia plays the excerpt once more at low volume so they can name the public issue without revealing the witness.

- Bia · “If I run this, I can talk about the money. We keep Nando out of the first broadcast.”
- Lia · “Good. Every time somebody says his name, he has to go back to work.”

**M2.03 · Return bench.** Bia shows a plain empty case beside a spare repair voucher. The queued option makes its effect clear before confirmation.

- Bia · “I can make a decoy, or put the rest of my petty cash toward the car. You’re the one who has to carry it.”
- Lia, Prepare a decoy · “Build the decoy. Somebody will want to see a case before they let us pass.”
- Lia, Take the repair voucher · “I need a car that starts when I turn the key.”
- Bia · “I’ll carry the verified card. Renata’s waiting at the marina.”

Record `decoyPrepared` after confirmation. The earlier M1 voucher stays valid. Checkpoint after the choice.

### M3 · Guest List

**M3.01 · Marina da Glória, public quay.** Yacht light ripples on wet water. A bouncer outside the authored yacht pocket checks an original guest-list design. Beyond the crowd, Renata walks up in street clothes.

- Renata · “He brings city money and private money on board the same boat.”
- Lia · “You bringing a warrant or just the raincoat?”
- Renata · “A notebook. I can show you what the detail does when it loses sight of you. Listen for the change in the radio.”

Objective **Find Nando on the yacht.** The worker landing and ordinary guest check-in are presented as authored choices. The public quay stays legible and separate from the boat’s pocket.

**M3.02 · Party deck and staff passage.** Iara Luz watches three guests film her in the same light. Nando is counting staff meal tickets beyond a closed interior door. The yacht stays moored.

- Iara · “If he asks who I came with, I came with my band.”
- Lia · “He’s got half the city in his guest list.”
- Iara · “Half the city owes him. He sends the photos every time one of them says no.”
- Nando · “They moved the afterparty to Casa Vidro. He wants the same workers there. I’m still short last week.”
- Lia, Warn Nando · “Get your people home early. Open the service door when you see me.”
- Nando, warned · “I can do that. I’ll stay for the contractor list.”
- Lia, Keep the shift ordinary · “Keep the shift running. I’ll come in through the foyer.”
- Nando, ordinary shift · “I’ll keep the crew close. Say something if the plan changes.”

Commit `warnedNando` before leaving the scene. The choice changes staffing and door state at Casa Vidro. Nando has his own reason to remain.

**M3.03 · Dock pickup.** Response lights arrive in the fictional lane. Use the search state page to cue the change from pursuit to search.

- Renata, over radio · “They’ve marked where they last saw you. The outline follows the report.”
- Lia · “I need one street without his people.”
- Renata · “You have a foot route back to the quay. Take the exit when you’re clear.”

Objective **Leave the marina after the search clears.** Exit checkpoint preserves the staff choice.

### M4 · Glass House

**M4.01 · Casa Vidro, driveway and terrace.** Valets wait under umbrellas. A long glass wall reveals party guests below a silhouette of Corcovado. Staff fold towels and pack a crate along the service edge.

- Nando, warned · “Last one’s off the clock. The service steps are yours.”
- Nando, ordinary shift · “The floor’s busy. Tell the foyer you’re here for Bia.”
- Bia, at the terrace · “Davi knows Nando’s the source. He’s smiling like this is a business meeting.”
- Lia, if decoy is ready · “The empty case can buy us enough time to cross the court.”
- Davi, to his guests · “Finish your drinks. The car downstairs is included.”

Objective **Find Bia and reach the departure court.** The decoy is an optional game interaction with a marked timing indicator. The two main paths converge at the departure court.

**M4.02 · Departure court.** Ferraz stops the group. Play this short scene after any decoy diversion ends. His people take hold of Nando off-camera. The closed door and sudden cut complete the beat. Bia hands over the verified card. Once Ferraz leaves, return to Lia’s view before starting the escape.

- Ferraz · “Put the card on the table.”
- Bia · “There are twenty guests who saw you come out here.”
- Ferraz · “There’s one worker I can make disappear from the payroll.”
- Nando · “Leave the others out of it.”
- Ferraz, after the card changes hands · “We’ll finish talking inside.”
- Lia, after the cut · “Bia, look at me. We’re getting the fuck out together.”

Objective **Escort Bia to the radio contact marker.** Bia asks Lia to wait if separated. Save her escape waypoint with the checkpoint and avoid replaying the seizure.

### M5 · Missing Hours

**M5.01 · Travessa do Cedro, food stall and clinic.** The market includes a cook closing her window, a delivery rider waiting out the rain and neighbors discussing a missed shift. A distant exchange establishes that drug money moves through the area. The foreground interaction remains the clinic.

- Cida · “They put his name on the clinic list. He never walked through the door.”
- Clinic worker · “I’ve got a bench and a blanket when you find him.”
- Renata, over radio · “The gray van’s in the loading yard. The card is still logged in it.”
- Lia · “I’m bringing him first. If I reach the van, I’m bringing the card too.”

Objective **Reach the loading yard and recover the card.** Both approaches use short authored street sections.

**M5.02 · Loading yard and covered pickup.** Nando is upright under an overhang. He moves slowly and gets a place to sit once the player reaches the pickup. Dialogue and a blanket show distress after off-screen coercion.

- Nando · “Ferraz hit me until I couldn’t hear him properly. Every time I answered, they asked for another name.”
- Lia · “You can sit. Cida’s here.”
- Nando · “Use what I recorded. Keep my voice out of it. Let the others decide on their own.”
- Cida · “All right. Put the blanket on him. We can talk at the clinic.”
- Renata · “Keep the card until morning. I can document a handoff in Flamengo.”

Objective **Get Nando to the covered pickup.** Award a repair voucher when both the card and Nando are safe. Resume from the yard approach if separated or caught. Grounded markers recover displaced evidence without repeating dialogue.

### M6 · High Ground

**M6.01 · Rádio Horizonte, stairs or fire escape.** The booth is lit. Electrical signage and roof tile stay legible through rain. Christ the Redeemer is a distant skyline reading where the roof orientation allows it.

- Bia · “He gave permission to use the recording. His voice stays private.”
- Lia · “Good.”
- Bia · “Power the relay. I need sixty seconds of a clean reading, then I can present the choices.”
- Lia · “That’s a long minute to spend on a roof.”

Objective **Install the spare battery and hold the relay for 60 seconds.** Show the countdown on the phone and as a simple indicator on the housing. Maximum three pressure arrivals.

**M6.02 · Roof hold and return line.**

- Bia, halfway · “Thirty seconds. I still have you.”
- Bia, complete · “Ready. The original stays in your hand until you decide.”
- Renata, over radio · “I can receive the card at the covered Flamengo stop. You get a recorded receipt.”
- Davi, voicemail · “Public arrivals. I’ll be in the car. The money will go with you and the card will stay with me.”
- Lia · “Everyone knows the price when somebody else pays it.”

### M7 · Morning Tide

**M7.01 · Station, before dawn.** Put the three costs beside the options. Confirming a route creates the final checkpoint.

- Bia · “Give it here and the city hears a verified excerpt. We’ll both be here when they start calling.”
- Renata · “Meet me in Flamengo and it becomes evidence. I can get you out of the immediate cordon. The case will take time.”
- Davi, voicemail · “I close the club and you leave. Bring the original or I’ll keep my money.”
- Lia · “Play that last one again.”

Choice buttons read **Go live with Bia**, **Hand it to Renata** and **Take Davi’s deal**. Offer **Choose another ending** from the pause screen before the last objective succeeds.

**M7.A · Open Signal.** The two consoles use clear prompted interactions. Hold for 60 seconds in the authored radio pocket.

- Bia · “Levels, then the desk. If the voice drops out, I’ll tell you which side.”
- Lia · “You have a minute.”
- Bia, live · “Rádio Horizonte. It’s five-oh-six. An employee of Maré Alta documented an arrangement between its owner and Captain Ferraz. The names of workers have been withheld.”
- Bia, after air · “The calls are coming in. Some of them want to tell us what they saw.”
- Lia · “Write down what they’re willing to say. I’m here.”

**M7.B · On the Record.** Renata receives the evidence at a covered public-facing fictional stop. The last playable segment is an ordinary drive along marked streets to a turnout.

- Renata · “The receipt has the date, the witness reference and what you handed me. Read it before you sign.”
- Lia · “Put the staff account on the same record.”
- Renata · “I can do that. We’ll take the public road and stop at the turnout.”
- Renata, after arrival · “Ferraz has been relieved of the detail. They’ll open the inquiry at shift change.”
- Lia · “Keep my copy where I can reach it.”

**M7.C · Clean Exit.** Use public landside curb lighting, routine morning traffic and two people at a distinctly fictional vehicle. Leave the arrivals area by the marked public lane.

- Davi · “Envelope’s beside the seat.”
- Lia · “You got your whole damn club out of this. What did Nando get?”
- Davi · “He’s alive. I’m closing the club.”
- Lia · “That’s the first decent thing you’ve done all night. It still belongs on the bill.”
- Bia, after exit, by radio · “Nando is safe. Maré Alta’s sign is off. As of this morning, nobody has answered for what happened.”

**M7.02 · Baía Steps, dawn.** The shared coda follows each completed route as a short scene. It shows an open kiosk, municipal street cleaning and early foot traffic. Display the selected ending and staff callback.

- Nando, warned · “Everybody made it home before the cars came. Thanks for the call.”
- Nando, ordinary shift · “The crew waited outside the clinic with me. There’ll be questions when they go back for their pay.”
- Cida · “Coffee, Lia. I kept the first cup for you.”

After credits offer **Free Roam**, **Replay finale**, **New Night** and **Main Menu**.

## Ambient, side jobs and online lines

| Trigger | Line or on-screen copy |
| --- | --- |
| Posto Azul idle | Cida · “The chairs can wait five minutes. Somebody will want to sit with their coffee.” |
| Calçadão traffic | Driver · “There’s room by the curb. A little room.” |
| Station identifier | Bia · “Rádio Horizonte. Still here when the shops close.” |
| Shoreline Sprint | “Two laps. Follow the gates. Ready in three.” |
| Relay Check | Bia · “Battery to the roof. The rear stairs are open.” |
| Closing Run | Cida · “One box to each shop. Either order’s fine.” |
| Chaos starts | Bia · “Copa, give the corner some room. It’s a busy five minutes.” |
| Chaos ends | “Run complete.” Show event, block and search points. |
| Hold the Air | “Bring two batteries to the relay. Keep it active for one minute.” |
| Rejoin | “Rejoining round…” then “Back in the round” or “Return to lobby”. |
| Search clears | Lia · “I can breathe again.” Renata · “The search is over.” |
