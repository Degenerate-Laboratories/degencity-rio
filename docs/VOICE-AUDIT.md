# Voice audit

## 14 December 2026

The campaign extractor finds 233 lines, with 227 matching takes. Six still play as captions. They cover Nando on race prizes, earning the money and the vans, Léo choosing to raise the money, and the Pilot and Pinho identifying the revised marker colours. Both languages have captions. Run `make check-voices` to list the gaps. It returns a failure while any cast recording is missing.

Removed an unindexed file and 32 retired takes. The runtime looks up the exact speaker and caption. Some earlier takes remain as edit references. Check the ending review and original voice receipts before retiring those files.

## Historical inventory

Baseline at commit `cbd15e3` on 2026-12-03. Counts are distinct runtime lookup keys per voice bank. Ending cues count once per cut because each cut has its own audio mix. Two generated Duda captions count once per template. Farofa's call reaction is recorded dog foley (`src/campaign/call-foley.ts`). Wordless effects, UI notices and the dev-only Act I screenplay are outside the spoken-line total.

| Playback surface | Lines | Recorded and indexed | Missing |
| --- | ---: | ---: | ---: |
| Campaign and campaign phone | 248 | 248 | 0 |
| Prologue | 58 | 58 | 0 |
| Ending films | 49 | 46 | 3 |
| City phone | 11 | 10 | 1 |
| Street and venue dialogue | 18 | 15 | 3 |
| Ambient barks | 54 | 0 | 54 |
| **Total** | **438** | **377** | **61** |

The 248 campaign lookup keys include the ride calls, scheduled mission calls, phone conversations and their reply branches from `tools/voice/campaign-lines.mjs`. The city services use the caption-indexed Portuguese bank. At baseline the campaign City contacts screen passes bare Portuguese to this bank, so Beto's three clips and Dona Célia's clean response are silent through that entry point despite being indexed. The dedicated packed street encounter list in `public/campaign/index.json` is empty. The street sections cover the live jobs, Duda's venue, the witness call and the ambient bark catalog. The drag-off insert's embedded soundtrack had no recognized words in a transcription check.

## Missing at baseline

- **Service failure.** The earlier partial run shipped 210 of 236 campaign keys during the Pioneer 502 incident. Ferraz, Pinho and the Coruja lookout were affected. Commit `5333824` restored the ensemble with 233 of 248 keys. Commit `cbd15e3` brought the campaign to 248 of 248.
- **Speaker not cast.** The street witness, street crowd, beach crowd and patrol officers have no production voices. The ambient manifest in `public/sound/voice/manifest.json` is empty. Coronel Bastos, Pilot, Tank driver, Van driver and Beto were already cast at handoff.
- **Text changed since the take.** Dona Célia's wanted reply replaced the old lawyer responses, whose takes are still packaged. The current wanted reply has no exact take. Every prologue line matches the archived speaker and text.
- **Outside the campaign extractor.** Two distinct ending pickups were still marked `awaitingVoice` across three cues. Exploratory private previews exist. The productions use the film timeline and the complete audio mix.
- **Generated caption.** Duda's two legacy delivery offers include the assigned streets and exact payment. The Portuguese quest voice workflow intentionally leaves those captions unvoiced.

## Counts per speaker

| Speaker | Indexed at handoff | Missing at handoff | Indexed now | Missing now |
| --- | ---: | ---: | ---: | ---: |
| Beach crowd | 0 | 14 | 0 | 14 |
| Beatriz Rocha | 1 | 0 | 1 | 0 |
| Beto | 4 | 0 | 4 | 0 |
| Cacá | 2 | 0 | 2 | 0 |
| Collector | 1 | 0 | 1 | 0 |
| Coronel Bastos | 8 | 0 | 8 | 0 |
| Coruja lookout | 8 | 0 | 8 | 0 |
| Dani | 13 | 0 | 13 | 0 |
| Davi Vale | 1 | 0 | 1 | 0 |
| Disque-Bagunça | 1 | 0 | 1 | 0 |
| Dona Bete | 4 | 0 | 4 | 0 |
| Dona Célia | 1 | 1 | 2 | 0 |
| Duda | 16 | 0 | 16 | 0 |
| Ferraz | 15 | 1 | 16 | 0 |
| Gerente Duda | 3 | 2 | 3 | 2 |
| Kiosk owner | 1 | 0 | 1 | 0 |
| Lia Nascimento | 1 | 0 | 1 | 0 |
| Luana | 36 | 0 | 36 | 0 |
| Luz | 1 | 0 | 1 | 0 |
| Léo | 108 | 0 | 108 | 0 |
| Marcher | 1 | 0 | 1 | 0 |
| Mãe | 4 | 0 | 4 | 0 |
| Nando | 55 | 0 | 55 | 0 |
| Nando Lima | 1 | 0 | 1 | 0 |
| Patrol officer | 0 | 4 | 0 | 4 |
| Pilot | 3 | 0 | 3 | 0 |
| Pinho | 20 | 0 | 20 | 0 |
| Rider | 3 | 0 | 3 | 0 |
| Sabiá | 1 | 0 | 1 | 0 |
| Seu Aurélio | 20 | 2 | 22 | 0 |
| Seu Moacir | 2 | 0 | 2 | 0 |
| Street crowd | 0 | 36 | 0 | 36 |
| Street witness | 0 | 1 | 0 | 1 |
| Tank driver | 1 | 0 | 1 | 0 |
| Teo | 3 | 0 | 3 | 0 |
| Tomé | 32 | 0 | 32 | 0 |
| Táxi Mar Azul | 1 | 0 | 1 | 0 |
| Van driver | 2 | 0 | 2 | 0 |
| Ícaro | 2 | 0 | 2 | 0 |
| Ícaro’s voicemail | 1 | 0 | 1 | 0 |

## Exact lines

### Campaign and campaign phone

| Speaker | Words | Baseline | Cue |
| --- | --- | --- | --- |
| Beto | Here. Tell Aunt Duda you found them under the crate? | Indexed |  |
| Collector | Twenty. Sealed. I played cavaquinho with her father. Every Sunday he tuned the thing a little sharp. Tell Duda I remember. | Indexed |  |
| Coronel Bastos | Column, this is Bastos. Hold fire until the tank opens the gate. | Indexed |  |
| Coronel Bastos | Coronel Bastos. I run the raid, Léo. Ferraz says you can give me a reason to go up that hill. | Indexed |  |
| Coronel Bastos | Forty grams. That’s eight years, Léo, if I write it down. | Indexed |  |
| Coronel Bastos | Tomorrow the kiosk owners march from Posto 4. The Marcha Maré Cheia. Forty people in red shirts behind a drum truck, shouting about licences. | Indexed |  |
| Coronel Bastos | Their organiser, Ícaro Salgueiro, keeps a blue folder. Who paid, who collected, which Sundays. I want to know what’s in it before the newspapers do. | Indexed |  |
| Coronel Bastos | Wear the shirt, walk with them, keep the recorder running. Bring me the folder and the packet goes back in the drawer. Then we go up that hill together. | Indexed |  |
| Coronel Bastos | Then you stay a man with forty grams in his pocket, and Tomé keeps the girl. Think it over. | Indexed |  |
| Coronel Bastos | Gate’s open. Léo, cover Pinho. | Indexed |  |
| Coruja lookout | Yard crew’s hit. Tomé? | Indexed |  |
| Coruja lookout | I see somebody in the yard! | Indexed |  |
| Coruja lookout | Alarme! Movement in the yard! | Indexed |  |
| Coruja lookout | Another four off the road. Nobody answers from the bell. | Indexed |  |
| Coruja lookout | More of ours on the road! Box him in! | Indexed |  |
| Coruja lookout | Boys on the lane! Push him to the pool! | Indexed |  |
| Coruja lookout | Tomé, that blue pickup just turned off Gustavo Sampaio. There’s a bird over it. | Indexed |  |
| Coruja lookout | Back down the road. The gate stays shut. Hands up if you're staying. | Indexed |  |
| Dani | I gave them your door. They had Bia’s school photo. The packages are on my roof, in the blue tank. I never even opened them. | Indexed |  |
| Dani | Please, Léo. Look where the courier fell on Voluntários. Bring me something I can recognise. | Indexed |  |
| Dani | Léo? I keep listening for his tags on the stairs. | Indexed |  |
| Dani | He stole an entire pão de queijo off my plate yesterday. Find him and I'll buy him six. | Indexed |  |
| Dani | Rua Duvivier, number sixty-four. Come yourself. Please. | Indexed |  |
| Dani | Remember when Lu taught Farofa to fetch? | Indexed |  |
| Dani | He brought back someone's flip-flop. Then the other one. Poor guy had to follow him all the way up. | Indexed |  |
| Dani | She said, look at him, Dani. First dog in Rio to collect a toll. | Indexed |  |
| Dani | Remember the owl banner up in Babilônia? That's Tomé's place. Alto da Coruja. A whole crew between the road and that gate. | Indexed |  |
| Dani | Then you know which hill. I'll put it on your map. If you go up there, call me when you're back down, yeah? | Indexed |  |
| Dona Bete | You on that noisy red bike again? I can hear you from my kitchen. | Indexed |  |
| Dona Bete | A dog collar on the stairs. I know the sound. Farofa always shakes himself outside my door. | Indexed |  |
| Dona Bete | Leave it! How else am I supposed to know my lunch is coming? | Indexed |  |
| Dona Bete | Your other fifteen hundred is under the tickets. Wait. That's Aurélio calling. Why can I hear his horn? | Indexed |  |
| Duda | How fast do you know this city? | Indexed |  |
| Duda | Farol do Lido. Bring wheels. I've got deliveries and customers who can read a clock. | Indexed |  |
| Duda | You ask that after I put the money in your hand, beleza? | Indexed |  |
| Duda | Quick bet. First one to spot the ocean buys the mate. | Indexed |  |
| Duda | You can see half the Atlantic from that hill. Some bet I made. | Indexed |  |
| Duda | Watch the yellow line on your map. Miss a turn and it will find you another. Save the racing for the straight. | Indexed |  |
| Duda | Got a minute, patrão? I’m adding up your end. | Indexed |  |
| Duda | Twenty-five thousand each. Four clean drops cover the whole hundred. You can mix in other work. | Indexed |  |
| Duda | When you’ve got it, ring Tomé. You can ride yourself or meet his driver. Leave enough time to reach the gate. | Indexed |  |
| Duda | Pull over. Nobody signs a receipt at forty an hour. | Indexed |  |
| Duda | That siren's in your key, maestro. Lose the stars before you knock on Duvivier. | Indexed |  |
| Duda | That's them! Sidearm in the drawer. Hold them off or grab your wheels. Bring the till home. | Indexed |  |
| Duda | Back door of the Farol. I have a box and an address for you. | Indexed |  |
| Duda | Belfort Roxo. My old door man has a pay envelope. Tell him the short count was mine. | Indexed |  |
| Duda | The armoured pickup stops on Atlântica at ten and at three. The payout is under police watch. | Indexed |  |
| Duda | Joalheria Atlântica. Carry the small piece you kept. Leave the necklace out of it. | Indexed |  |
| Ferraz | Capitão Ferraz. Who else has seen that chain? | Indexed |  |
| Ferraz | A receipt survives a lot longer than a witness's memory. Tell me when you find one. | Indexed |  |
| Ferraz | Loyalty. Good. Stick with that answer when someone else asks. | Indexed |  |
| Ferraz | I’ve got the window seat in the first van. Save me the walk up those stairs. | Indexed |  |
| Ferraz | You heard a crowd singing. I asked for evidence. Find another way up that hill. | Indexed |  |
| Ferraz | Rua Gustavo Sampaio, in Leme. Seventeen hundred on day two. Bastos leaves on the minute. | Indexed |  |
| Ferraz | Bom dia. It’s Sunday, so you get me. Capitão Ferraz. Sit if you want, the chairs don’t bite. | Indexed |  |
| Ferraz | Wait. I know you. Nando’s friend. The one with the motorcycle. You look like you slept in a ditch. | Indexed |  |
| Ferraz | Tomé doesn’t come to doors. Tomé sends boys. | Indexed |  |
| Ferraz | Heavy. Who gives a girl from the morro a chain like this? | Indexed |  |
| Ferraz | We’ll ask. First a statement, so it’s on paper. Pinho, take him in the back. Get him some water. | Indexed |  |
| Ferraz | Trafficking. In my station. On a Sunday. | Indexed |  |
| Ferraz | I watched you walk in. Pinho, put him in the cell. Let him think about what he carries. | Indexed |  |
| Kiosk owner | My licence says paid. My neighbour’s says paid. The man who collected both? Never wore a city badge. | Indexed |  |
| Luana | The champagne? He gave it to me. Put that key away, Léo. We've still got company. | Indexed |  |
| Luana | Léo? I'm here. Please listen. Farofa, no! Leave his collar alone! | Indexed |  |
| Luana | Don't come alone, Léo. Promise me that at least. | Indexed |  |
| Luz | Recebido, meu filho. That covers a hundred lunches. Aurélio owes you fifteen hundred. My radio’s with Sabiá upstairs. | Indexed |  |
| Léo | J.A. on the visor. Joalheria Atlântica on the box. He was carrying more than my charger, Nando. | Indexed |  |
| Léo | Let me get a closer look on foot. | Indexed |  |
| Léo | White wall. Owl flag on the roof. I remember seeing it up in Babilônia. | Indexed |  |
| Léo | Two sealed packages. Fifty thousand against Tomé’s price, if I give them up. I only get to spend these once. | Indexed |  |
| Léo | Four, one, seven, with a zero in front. The gate changes watch at nine. Even the Sunday column has a name. | Indexed |  |
| Léo | One lamp by the kennel, two at the gate. Farofa! Easy, garoto. I heard you. | Indexed |  |
| Léo | ‘Domingo com Lu.’ September. Three months before she picked up that bag. That’s his hand on her shoulder. | Indexed |  |
| Léo | Farofa! Easy, menino. I kept your bit of the sofa. | Indexed |  |
| Léo | The safe opens from inside the office. | Indexed |  |
| Léo | No code. This old dial’s got to catch eventually. Stay close. | Indexed |  |
| Léo | Hold on. I can feel the last tumbler. | Indexed |  |
| Léo | Two hundred and forty thousand. And there’s the rest of Moacir’s gold. | Indexed |  |
| Léo | The yard crew still holds the house. Get behind something. | Indexed |  |
| Léo | The yard’s gone quiet. Farofa can hear me now. | Indexed |  |
| Léo | There. I heard it. The dial’s free. | Indexed |  |
| Léo | He dropped his key and ran! Luana first. Then we go after him. | Indexed |  |
| Léo | Ten. Beto! I can see the other two under your arm! | Indexed |  |
| Léo | One more? You just brought it back. Tá bom. One more. | Indexed |  |
| Léo | I’m meeting the driver. The money stays with me until the gate. | Indexed |  |
| Léo | I’m taking my own way to Alto da Coruja. | Indexed |  |
| Léo | Leave the envelope here. I’m keeping my options open. | Indexed |  |
| Léo | I need to get off the bike for this. | Indexed |  |
| Léo | The whole avenue heard that alarm. | Indexed |  |
| Léo | One velvet box, a little lighter. | Indexed |  |
| Léo | She remembers the tuning too. | Indexed |  |
| Léo | I've got forty in my pocket. You heard me. Forty. Let me hear her. | Indexed |  |
| Léo | Hey! Don't you touch him! That's my dog! I'll get your money, just don't hurt my dog! | Indexed |  |
| Luana | No! Don't hurt him! Please, he's only a dog! Please! | Indexed |  |
| Léo | Mãe. You're on speaker. | Indexed |  |
| Léo | Save us a plate, Mãe. | Indexed |  |
| Léo | I know that banner. I’ve seen it plenty of times on my way through Leme. | Indexed |  |
| Léo | He still tries to get in. Sits there with one paw hanging out. | Indexed |  |
| Léo | She's been asking for those tubs back, you know. | Indexed |  |
| Léo | You ever been up that hill? | Indexed |  |
| Léo | I keep thinking I could just ride in and bring them home. | Indexed |  |
| Léo | The police have radios and cars. What if we just put the chain on Ferraz's desk? | Indexed |  |
| Léo | And if I pay? Who's paying me a hundred grand by tomorrow? | Indexed |  |
| Léo | I'll tell her you owe my mother a pineapple. | Indexed |  |
| Léo | The chain has a receipt somewhere. Let's see what the police say. | Indexed |  |
| Léo | Nando, give me Aurélio's name again. I want to hear what he asks for. | Indexed |  |
| Léo | My bike, my money. Duda first. | Indexed |  |
| Léo | Nando’s scanner fits the march recorder. Hear that second voice? That’s their channel. | Indexed |  |
| Léo | The organiser’s folder. Those figures in the margin, capitão. Why are they all Sundays? | Indexed |  |
| Léo | Bom dia. I need to report something. Is there someone I can talk to? | Indexed |  |
| Léo | I’ll stand. Thank you. | Indexed |  |
| Léo | I didn’t sleep. My girlfriend, my dog. Os Corujas took both last night. Tomé himself came to the door. | Indexed |  |
| Léo | He came to mine. Then this was in her bag. | Indexed |  |
| Léo | That’s what I want you to ask him. | Indexed |  |
| Léo | Santa Marta, the top row. Luana. And Farofa, my dog. | Indexed |  |
| Léo | I came here to report a kidnapping. | Indexed |  |
| Léo | Your hand was in that pocket before mine! | Indexed |  |
| Léo | Capitão. You watched me walk in with nothing but that box. | Indexed |  |
| Léo | Cabo Jair. Evidence 7714. Signed out by Ferraz. There's nothing on the hook. | Indexed |  |
| Léo | You won’t write it down. You want something. | Indexed |  |
| Léo | And if I say no? | Indexed |  |
| Léo | Give me the shirt. You can have it back when I’m done. I want my family. | Indexed |  |
| Léo | Two paid receipts, no licence. Got it. | Indexed |  |
| Léo | Lost him in the crowd. | Indexed |  |
| Léo | I've got it. Half the entries say F. A boat at the marina. Ferraz wants his own accounts back. | Indexed |  |
| Léo | Pinho. Your parcel’s in the van. I did what you asked. | Indexed |  |
| Léo | Keep the recorder. If this is your idea of help, open the door. | Indexed |  |
| Léo | I’m leaving him his phone. There’s a kid watching. | Indexed |  |
| Léo | Get your people out of that van, Ícaro. Whatever they find in it won't belong to you. | Indexed |  |
| Léo | That's my hand. All right. I'll make the calls. | Indexed |  |
| Léo | I need to get out and reach his door. | Indexed |  |
| Marcher | He's the one who spoke to Pinho. Get out of our march! | Indexed |  |
| Mãe | Leonardo, have you taken up swimming in your good trousers? They're dripping on the lady downstairs. | Indexed |  |
| Mãe | Nando! In that case bring them in before it rains. Léo, is Luana coming for lunch? I made her beans the way she likes. | Indexed |  |
| Mãe | I was joking about the trousers. Come for lunch, son. Bring Luana. I made enough. | Indexed |  |
| Mãe | Three plates, then. I can hear that boy smiling. Love you, filho. | Indexed |  |
| Nando | At night the kennel light gives it away. Come back after six. | Indexed |  |
| Nando | That gate squeaks louder than my aunt’s TV. Easy, irmão. | Indexed |  |
| Nando | Tell me you have a plan, irmão. | Indexed |  |
| Nando | Posto 6. Let the capitão do the talking. You'll learn more from what he forgets to ask. | Indexed |  |
| Nando | Tabajaras. The bar with the plastic chairs. He used to carry my avó's shopping up the hill. | Indexed |  |
| Nando | Fuel gauge still lying to you? | Indexed |  |
| Nando | I am the mechanic! That bike has one speed: late for work. | Indexed |  |
| Nando | Duda pays on delivery. There's more work by the marina. Keep your own tally. | Indexed |  |
| Nando | If you can talk and take this bend at the same time, answer me this. | Indexed |  |
| Nando | Blue tank, green mudguard, three keys. One for the ignition and nobody knew what the other two did. | Indexed |  |
| Nando | Fine. My avó was my last passenger to complain this much. She brought her own helmet. | Indexed |  |
| Nando | Four jobs, vinte e cinco mil each. Twenty for the collector. The pickup comes at ten and three. See? Even their secrets keep office hours. | Indexed |  |
| Nando | Two stops a day. From ten until eleven, then three until four. Duda has paying runs while you wait. | Indexed |  |
| Nando | Morning, dona. I'm the one who hung them up. You can blame me. | Indexed |  |
| Nando | I heard him too. Remember when Farofa could fit inside my helmet? You carried him all the way home like an egg. | Indexed |  |
| Nando | Course he does. That's his helmet. I'm just borrowing it. | Indexed |  |
| Nando | Three plates. Last time your mum said that I went home with six tubs and a whole pineapple. | Indexed |  |
| Nando | Ah. We'll have to go together, then. I can't face her alone. | Indexed |  |
| Nando | Played keeper against a kid from Babilônia. He could take a corner straight into the net. His uncle drives deliveries up there. That's how I know about that gate. | Indexed |  |
| Nando | If you want a look, I'm coming with you. If you want my honest opinion, let's get a name first. | Indexed |  |
| Nando | If we go to Ferraz, keep hold of the chain till he gives you a case number. I can introduce you to Aurélio instead. He grew up with half that hill. | Indexed |  |
| Nando | Duda at Farol do Lido pays cash per run. We can do the sums together. Whichever door you pick, you still get to call me. | Indexed |  |
| Nando | Hey. When Lu calls again, tell her about the plates. That's the kind of thing I'd want to hear from home. | Indexed |  |
| Nando | Now you sound like yourself again. | Indexed |  |
| Nando | Léo, it’s me. I found the courier’s visor on Voluntários. I left it by the first bend on your street. Come downstairs. I’ve got my helmet. | Indexed |  |
| Narrator | Down on the street, you could still hear the music. | Indexed in mix | ransom |
| Narrator | He paid a hundred thousand for a dog. He'd have paid it twice. Luana never came back down the hill. | Indexed in mix | ransom |
| Nando | One hour, Léo. Check the money. If we go now we can still make the gate. | Indexed |  |
| Nando | Hop on behind me, irmão. See the bend on our right? That's as far as we're going. | Indexed |  |
| Nando | Take the bars. It’s just to the bend on this street. I’ll show you where I left the visor. | Indexed |  |
| Nando | Gustavo Sampaio is in Notes. Early is good. Late is alone. | Indexed |  |
| Nando | Then forget Ferraz. I’ve still got Aurélio’s number. | Indexed |  |
| Nando | A drum truck and a kayak full of coconuts. Only Copa can make a traffic jam look like a holiday. | Indexed |  |
| Nando | One hour until Ferraz pulls out. Decide now, Léo. | Indexed |  |
| Nando | You can still raise the ransom. | Indexed |  |
| Nando | Ferraz’s station or the ransom. Pick one in your phone. | Indexed |  |
| Nando | Aurélio had to move. The vans have gone. | Indexed |  |
| Nando | The vans left Oswaldo Seabra at eight. | Indexed |  |
| Nando | I heard from the bar. Aurélio didn't make it out. | Indexed |  |
| Nando | The whole bairro knows that radio. Last time it broke, people followed the score by listening to the neighbours shout. | Indexed |  |
| Nando | Hey, did he really pick thirteen? Every raffle, same number. That's not luck. That's a subscription. | Indexed |  |
| Nando | Twenty-five minutes in the clinic. I'm keeping an eye on the time for you. | Indexed |  |
| Pilot | Yard’s clear. I’m putting you on the pad. | Indexed |  |
| Pilot | Feet on the step, Léo. That empty seat by the door is yours. | Indexed |  |
| Pilot | I’ll circle. Keep the yard in the door. | Indexed |  |
| Pinho | Gate’s open. Ferraz wants Tomé on his feet. | Indexed |  |
| Pinho | More coming out of the east lane. I count four. | Indexed |  |
| Pinho | Fire from the yard! Down in the back! | Indexed |  |
| Pinho | I can see your shoes from the pickup, Léo. Tie that left one. | Indexed |  |
| Pinho | Boots down. I’ve got Farofa’s side. Go find Luana. | Indexed |  |
| Pinho | This way, irmão. | Indexed |  |
| Pinho | Name, address, what they took. Slowly. I type with two fingers. | Indexed |  |
| Pinho | The dog goes in the statement? Fine. The dog goes in the statement. | Indexed |  |
| Pinho | Stand up. Arms out. Everybody gets searched. It’s not personal. | Indexed |  |
| Pinho | Funny place to keep forty grams, irmão. Your back pocket. | Indexed |  |
| Pinho | Chief wants to talk. Come to the bars. | Indexed |  |
| Pinho | First stop, coconut cart. Keep the recorder running. | Indexed |  |
| Pinho | Find the blue folder. Ícaro kept a copy on his phone. Your last chance to bring it in. | Indexed |  |
| Pinho | Blue van by the stage. Pick a side, Léo. | Indexed |  |
| Pinho | Ícaro Salgueiro, come with us. Turn that music off. | Indexed |  |
| Pinho | Walking out? We’ll find you before you find her. | Indexed |  |
| Pinho | Three hours later and still a comedian. Out. | Indexed |  |
| Pinho | Then take our parcel to the blue van. | Indexed |  |
| Pinho | We still have your statement, Léo! | Indexed |  |
| Pinho | The convoy left. You had the time and the place. | Indexed |  |
| Rider | Park that and get in. I’m paid for one fare. | Indexed |  |
| Rider | No fare. Boss covered it. Watch the sea till we turn uphill. Then it’s houses to the gate. | Indexed |  |
| Rider | Here. The bell does work. He just likes to make you wait. | Indexed |  |
| Sabiá | Put it in the boot or strap it to your bike. If the game goes to penalties, everybody wants to hear. | Indexed |  |
| Seu Aurélio | Léo. Listen to the room a second. Hear those dominoes? | Indexed |  |
| Seu Aurélio | Dona Bete. Forty years at the same table and they still think she'll blink. | Indexed |  |
| Seu Aurélio | From a distance that's one house. Up close it's a dozen people who've each got a reason to stay. Remember that. | Indexed |  |
| Seu Aurélio | You can buy my lunch. You can't buy my people. First, take this envelope to Luz. She feeds everybody after the last bus. | Indexed |  |
| Seu Aurélio | Bring your ride up to the bar. That battery weighs more than my nephew. | Indexed |  |
| Seu Aurélio | Two thousand for the ride. Last thing. The printer has my raffle tickets. Mine is number thirteen. Always is. | Indexed |  |
| Seu Aurélio | I took Rua Real Grandeza. They boxed me in at the tunnel. Léo, I could use a friend right about now. | Indexed |  |
| Seu Aurélio | The two Corujas are still here! I can't get the door open. | Indexed |  |
| Seu Aurélio | My boy. You could've left the old man. There's a blue book at the bar under my till. Read the Sundays. | Indexed |  |
| Seu Aurélio | Ferraz on the fifth. Maré Branca on Sundays. You find me a door, I give you five good people. The vans leave Oswaldo Seabra at eight tomorrow night. | Indexed |  |
| Seu Aurélio | Six of us. The beco, on foot. I promised you'd be first through the gate. | Indexed |  |
| Seu Aurélio | Five of us. The east gate. You go for that dog first, ouviram? | Indexed |  |
| Seu Aurélio | I opened after the last bus once. Forty people came in hungry. I've been late closing ever since. | Indexed |  |
| Seu Aurélio | That stash is your ransom money. Hand it over and I get a sixth seat. Are you sure? | Indexed |  |
| Seu Aurélio | Fechado. Six seats. You'll see all six of us at the vans. | Indexed |  |
| Seu Aurélio | There's one more coming. Léo! Get this door open! | Indexed |  |
| Seu Aurélio | Léo! At the tunnel! They're on both sides of the car— | Indexed |  |
| Seu Aurélio | Park at the end, rapaz. From here we walk. That dog knows you by the sound of your shoes. | Indexed |  |
| Seu Moacir | Número 7714. Ferraz paid in an owl envelope. The big fellow ordered the L pendant in September. I keep every slip. | Indexed |  |
| Seu Moacir | One piece. You walk with the cash, I keep the piece. Ask to sell again if we have a deal. | Indexed |  |
| Tank driver | Gate down. Tracks on tile. | Indexed |  |
| Teo | They make us renew a licence for the kiosk my mãe built with her own two hands. Today we all renew together. Bora! | Indexed |  |
| Teo | Ícaro’s got the original ledger. Sundays are circled. His folder goes to the stage with him. | Indexed |  |
| Teo | He came to talk about rent! Let him finish his speech. His menina is right here! | Indexed |  |
| Tomé | You climbed my hill. Now look me in the eye. | Indexed |  |
| Tomé | All right. Call your captain. Ask him what time our boat leaves. | Indexed |  |
| Tomé | You rang my bell without an invitation. Luana’s on her way to the marina. Come back when you have something to offer. | Indexed |  |
| Tomé | Four to the bell. Where’s my lookout? | Indexed |  |
| Tomé | Last crew, you’re all I’ve got. Somebody answer me. | Indexed |  |
| Tomé | Two owl eyes on the stamp. You’re working for me already. Don’t crush the corners. | Indexed |  |
| Tomé | You worked. Good. | Indexed |  |
| Tomé | Rua Mário de Carvalho, in Leme. Ring the gate bell. I count. My driver can take you, or you bring yourself. | Indexed |  |
| Tomé | Leave your motor outside. Come to the bell. | Indexed |  |
| Tomé | Count it again. Ring me when you have the whole price. | Indexed |  |
| Tomé | Can you hear me, Léo? Good. I want you to remember the number. One hundred thousand reais. Tomorrow night, ten o'clock. | Indexed |  |
| Tomé | You can spend tonight telling me what you haven't got, or you can use it to find my money. Luana, your man's on the phone. | Indexed |  |
| Tomé | He doesn't like me much. She asked for water for him before she'd take a glass herself. We'll take good care of her. I promise. | Indexed | Re-recorded 2026-12-05 with a mocking read |
| Tomé | When you've got the hundred thousand, call this number. I'll tell you where to meet. Until ten tomorrow, you have my word. | Indexed |  |
| Tomé | Get away from the gate. You’ll hear me better from the yard. | Indexed |  |
| Tomé | You rode all this way after she told you to stay away. Look at me, Léo. | Indexed |  |
| Tomé | This is your warning. Next time, you call. | Indexed |  |
| Van driver | My windscreen! We’re still here, Coronel. | Indexed |  |
| Van driver | Both vans with you, Coronel. I’ve got Pinho in the mirror. | Indexed |  |
| Ícaro | Looking for the press table? It’s by the drum truck, parceiro. | Indexed |  |
| Ícaro | I saw you with the phone. You called me by my name anyway. Obrigado. | Indexed |  |
| Ícaro’s voicemail | Pai, I kept your red cap. Vó says they'll bring you home for dinner. Should I put out a plate? | Indexed |  |

### Prologue

| Speaker | Words | Baseline | Cue |
| --- | --- | --- | --- |
| Dani | Lu? Lu, it's me. Open up. Please. | Indexed | 0.06.01 |
| Dani | I'm sorry. I'm so sorry, Léo. | Indexed | 0.06.03 |
| Dani | I'm sorry. I'm so sorry, Léo. | Indexed | 0.08.01 |
| Luana | Amor, I'm leaving the pool. Twenty minutes. Is the house clean? | Indexed | 0.01.01 |
| Luana | Léo. | Indexed | 0.01.03 |
| Luana | I can hear the pizza box from here, gato. Twenty minutes. | Indexed | 0.01.05 |
| Luana | Léo. You told me it was clean. Put the controller down and look at this mess. | Indexed | 0.02.13 |
| Luana | Farofa! Oi, meu amor! Did he feed you, or did you two just watch football? | Indexed | 0.02.01 |
| Luana | Hmm. You smell like detergent. Did you clean for me, or did you fall in it? | Indexed | 0.02.03 |
| Luana | Vem cá. | Indexed | 0.02.05 |
| Luana | You were stupid before, amor. I just walk in. | Indexed | 0.02.07 |
| Luana | The landlord called again. Four hundred, Léo. Friday. | Indexed | 0.02.08 |
| Luana | And my mother's roof? It rained on Caio's bed again. | Indexed | 0.02.10 |
| Luana | She does like it. Okay. Shower. Don't touch my stuff. | Indexed | 0.02.12 |
| Luana | Don't look at me like that. | Indexed | 0.04.01 |
| Luana | Somebody threw the bag out of a car. On Voluntários. I picked it up. That's all. | Indexed | 0.04.03 |
| Luana | Rich people throw everything. | Indexed | 0.04.05 |
| Luana | It rains on my brother's bed, Léo. Tomorrow I sell this in the Saara and my mother has a roof. One day. | Indexed | 0.04.07 |
| Luana | You're scared. | Indexed | 0.04.09 |
| Luana | It does look good on me. | Indexed | 0.04.11 |
| Luana | With your one hammer. Tá bom. Tomorrow. Now come to bed, idiot. | Indexed | 0.04.14 |
| Luana | Léo. Léo, the door. | Indexed | 0.05.01 |
| Luana | There was jewellery. That's all that was in it. I swear on my mother— | Indexed | 0.07.03 |
| Luana | Léo! | Indexed | 0.07.12 |
| Léo | Define clean. | Indexed | 0.01.02 |
| Léo | It's clean. It's very clean. Take the long way home. | Indexed | 0.01.04 |
| Léo | Thirty-seven years old, watching the lane like the dog does. Nobody tell her. | Indexed | 0.01.06 |
| Léo | He ate before I did. He ate some of mine. | Indexed | 0.02.02 |
| Léo | I cleaned. With these hands. I want that remembered at Christmas. | Indexed | 0.02.04 |
| Léo | Three years, and I still go stupid when you walk in. | Indexed | 0.02.06 |
| Léo | Friday I get paid for the Botafogo job. We're fine. We're always fine by Friday. | Indexed | 0.02.09 |
| Léo | Then Saturday I'm on your mother's roof with a hammer, and she can shout at me from below, the way she likes. | Indexed | 0.02.11 |
| Léo | "Don't touch my stuff." My charger has been in that bag since March. | Indexed | 0.03.01 |
| Léo | Towel. Goggles. My charger. I knew it. | Indexed | 0.03.02 |
| Léo | And what are you? Joalheria Atlântica. A gold watch. Earrings. And a box with nothing in it. | Indexed | 0.03.03 |
| Léo | Lu? Lu, what was in the empty one? | Indexed | 0.03.04 |
| Léo | I'm not looking at you. I'm looking at a year of my salary, sitting on your neck. | Indexed | 0.04.02 |
| Léo | Lu. People throw cigarettes out of cars. Sometimes a husband. Not gold. | Indexed | 0.04.04 |
| Léo | And then they send somebody to pick it up. | Indexed | 0.04.06 |
| Léo | And the day after, somebody comes up this hill asking who sold it. I can't fix that with a hammer. | Indexed | 0.04.08 |
| Léo | Of course I'm scared. There's one thing in this house I can't replace, and she's wearing a stolen necklace. | Indexed | 0.04.10 |
| Léo | It looks incredible on you. That's what makes me so angry. | Indexed | 0.04.12 |
| Léo | Tomorrow we find out whose it is. If there's a reward, your mother gets her roof. If there isn't, I'm up there Saturday anyway. | Indexed | 0.04.13 |
| Léo | Dani? It's three in the morning. Who died? | Indexed | 0.06.02 |
| Léo | Take the gold. Take the television. Take whatever you want, there's nothing else here. | Indexed | 0.07.05 |
| Léo | A hundred thousand? Brother, look around. The sofa is two different sofas. | Indexed | 0.07.08 |
| Léo | Not her. Take me. I'm the one who— take me. | Indexed | 0.07.10 |
| Léo | Lu, look at me. Look at me. Tomorrow night. I'm coming. | Indexed | 0.07.13 |
| Léo | Go home, Dani. Lock your door. | Indexed | 0.08.02 |
| Léo | Forty reais and a phone. Okay. Okay. I'm coming, Lu. | Indexed | 0.08.03 |
| Tomé | Nice view. You can see the whole city from here. You could have seen us coming up, too, if anybody had looked. | Indexed | 0.07.01 |
| Tomé | Last night my courier comes off his bike on Voluntários. He's lying in the road, and a pretty girl picks up his bag and runs. | Indexed | 0.07.02 |
| Tomé | There was jewellery. And under the jewellery, two kilos. | Indexed | 0.07.04 |
| Tomé | I looked. The gold's here. My two kilos aren't. | Indexed | 0.07.06 |
| Tomé | Two kilos is a hundred thousand reais. You have until tomorrow night. | Indexed | 0.07.07 |
| Tomé | I'm looking. That's why she comes with me. And the dog. So you don't get ideas about moving. | Indexed | 0.07.09 |
| Tomé | You, I need working. | Indexed | 0.07.11 |
| Tomé | Tomorrow night. Not a minute later. Call the police and you never see either of them again. | Indexed | 0.07.14 |

### Ending films

| Speaker | Words | Baseline | Cue |
| --- | --- | --- | --- |
| Ferraz | Put them in the same cell. You can stay with your beloved dog. | Missing · extractor gap | police |
| Ferraz | You were right about me, Léo. Just a little late. | Indexed in mix | police |
| Ferraz | To Maré Branca. Another Sunday in paradise! | Indexed in mix | police |
| Luana | I know it. | Indexed in mix | deadline |
| Luana | I'm not coming, Léo. | Indexed in mix | ransom |
| Luana | He didn't take me. I opened the door. | Indexed in mix | ransom |
| Luana | He makes me laugh, Léo. And nobody here is afraid. | Indexed in mix | ransom |
| Luana | Take Farofa home. | Indexed in mix | ransom |
| Luana | I know your part, too. You come in late! | Indexed in mix | ransom |
| Luana | NO! | Indexed in mix | rival-kill |
| Luana | Look at me. I’m right here. | Indexed in mix | rival-kill |
| Luana | I want more money, Léo. You know what the other crew brings in. | Indexed in mix | rival-kill |
| Luana | Léo? Come do this clasp for me. | Indexed in mix | rival-kill |
| Luana | NO! | Indexed in mix | rival-spare |
| Luana | Look at me. I’m right here. | Indexed in mix | rival-spare |
| Luana | Leave it on. I like this one. | Indexed in mix | rival-spare |
| Luana | Oh, Léo. | Indexed in mix | police |
| Luana | Come on, Captain. Watch my feet. | Indexed in mix | police |
| Léo | I counted it three times, Nando. | Indexed in mix | deadline |
| Léo | Let me talk to Luana. One minute. | Indexed in mix | deadline |
| Léo | Ten bundles. Ten thousand in each. | Indexed in mix | ransom |
| Léo | It’s all there. Let him off that chain. | Indexed in mix | ransom |
| Léo | Come on, Lu. I parked down the hill. | Indexed in mix | ransom |
| Léo | He took you. | Indexed in mix | ransom |
| Léo | I’m going to kill you, Tomé. | Indexed in mix | rival-kill |
| Léo | Luana. Move. | Indexed in mix | rival-kill |
| Léo | You used to bring him the keys. Bring them to me. | Indexed in mix | rival-kill |
| Léo | I ate at their table yesterday. | Indexed in mix | rival-kill |
| Léo | I did, Nando. | Indexed in mix | rival-kill |
| Léo | Come on, Farofa. There’s room up here. | Indexed in mix | rival-kill |
| Léo | All right, boy. Stay there. | Indexed in mix | rival-kill |
| Léo | I’m going to kill you, Tomé. | Indexed in mix | rival-spare |
| Léo | Okay. He lives. Come on, Farofa. | Indexed in mix | rival-spare |
| Léo | You can have her side tonight. | Indexed in mix | rival-spare |
| Léo | You said we were taking her home. | Indexed in mix | police |
| Léo | Farofa. Here, boy. | Indexed in mix | police |
| Léo | Easy. It’s just the keys. I heard them too. | Indexed in mix | police |
| Nando | One hour, Léo. Check the money. If we go now we can still make the gate. | Indexed in mix | deadline |
| Nando | Tell me where you are. | Indexed in mix | deadline |
| Nando | Six months, Léo. Now you remember my number? | Indexed in mix | rival-kill |
| Nando | Aurélio and Valmir went up that hill with you. Tell me you didn’t kill them. | Indexed in mix | rival-kill |
| Nando | Then what are you calling me for? | Indexed in mix | rival-kill |
| Seu Aurélio | My boy. You could've left the old man. There's a blue book at the bar under my till. Read the Sundays. | Indexed in mix | rival-kill |
| Seu Aurélio | Valmir, slide over. He’s eating with us. | Missing · extractor gap | rival-kill |
| Seu Aurélio | My boy. You could've left the old man. There's a blue book at the bar under my till. Read the Sundays. | Indexed in mix | rival-spare |
| Seu Aurélio | Valmir, slide over. He’s eating with us. | Missing · extractor gap | rival-spare |
| Tomé | Time’s up, Léo. | Indexed in mix | deadline |
| Tomé | Lu! You know this one? | Indexed in mix | deadline |
| Tomé | You worked. Good. | Indexed in mix | ransom |
| Tomé | Lu! You know this one? | Indexed in mix | ransom |
| Tomé | You climbed my hill. Now look me in the eye. | Indexed in mix | rival-kill |
| Tomé | You climbed my hill. Now look me in the eye. | Indexed in mix | rival-spare |
| Tomé | Give him a little room! | Indexed in mix | police |

### City phone

| Speaker | Words | Baseline | Cue |
| --- | --- | --- | --- |
| Beatriz Rocha | Caixa postal de Beatriz Rocha. Deixe seu recado após o sinal. | Indexed | City phone · free roam |
| Beto | Você já tá no carro, parceiro. | Indexed | City phone · campaign lookup misses the speaker prefix |
| Beto | Teu carro tá aí do lado. Cuida dele. | Indexed | City phone · campaign lookup misses the speaker prefix |
| Beto | Não consigo chegar aí. Vai pra rua que eu levo. | Indexed | City phone · campaign lookup misses the speaker prefix |
| Davi Vale | Caixa postal de Davi Vale. Deixe seu recado após o sinal. | Indexed | City phone · free roam |
| Disque-Bagunça | Quer barulho? Já liguei pra eles. | Indexed | City phone · free roam |
| Dona Célia | Tá tudo limpo, querido. Me liga quando precisar. | Indexed | City phone · campaign lookup misses the speaker prefix |
| Dona Célia | Com a polícia em cima de você agora? Não posso fazer nada, querido. Some primeiro. | Missing · text changed | City phone |
| Lia Nascimento | Caixa postal de Lia Nascimento. Deixe seu recado após o sinal. | Indexed | City phone · free roam |
| Nando Lima | Caixa postal de Nando Lima. Deixe seu recado após o sinal. | Indexed | City phone · free roam |
| Táxi Mar Azul | Pra onde, chefe? Escolhe no mapa. | Indexed | City phone · free roam |

### Street and venue dialogue

| Speaker | Words | Baseline | Cue |
| --- | --- | --- | --- |
| Cacá | Tá maluco? Vem com a polícia atrás de você? Some primeiro. | Indexed | Job response |
| Cacá | Valeu. Fala pro Nando que tá tudo certo. | Indexed | Job response |
| Gerente Duda | Você já tá com uma entrega. Anda! | Indexed | Job response |
| Gerente Duda | Calma. Daqui a pouco tem mais. | Indexed | Job response |
| Gerente Duda | Agora não tenho nada pra você. Passa mais tarde. | Indexed | Job response |
| Gerente Duda | Pega um pacote na ${a} e leva pra ${b}. ${reais(pay)} se chegar no tempo. | Missing · dynamic caption | Generated delivery |
| Gerente Duda | Tem um produto lacrado na ${a}. Leva pra ${b} sem abrir. Vai chamar a polícia, mas paga ${reais(pay)}. | Missing · dynamic caption | Generated delivery |
| Nando | Ô, tu é novo por aqui? Tenho um trampo fácil. | Indexed | nando-1 |
| Nando | Leva um açaí pro Cacá, lá na barbearia. Ele tá me devendo um favor. | Indexed | nando-1 |
| Nando | O Cacá gostou? Beleza. Toma aqui, pelo corre. | Indexed | nando-1 |
| Nando | Tem um envelope me esperando no Largo da Lapa. | Indexed | nando-2 |
| Nando | Mas ninguém vai lá de mão vazia. Compra um ferro na Armaria. | Indexed | nando-2 |
| Nando | Envelope inteiro. Tu é de confiança. | Indexed | nando-2 |
| Nando | Um cliente quer um carro. Qualquer um, desde que chegue rodando. | Indexed | nando-3 |
| Nando | Pega uma chave mixa na Ferragem Riachuelo, rouba um na Mem de Sá e leva pra garagem. | Indexed | nando-3 |
| Nando | Chegou inteiro? Quase. Tá pago. | Indexed | nando-3 |
| Nando | Tá maluco? Vem com a polícia atrás de você? Some primeiro. | Indexed | Job response |
| Street witness | Alô, polícia? Tem um maluco aqui! | Missing · speaker not cast | Witness call |

### Ambient barks

| Speaker | Words | Baseline | Trigger |
| --- | --- | --- | --- |
| Street crowd | Ei! | Missing · speaker not cast | near |
| Street crowd | Cuidado! | Missing · speaker not cast | near |
| Street crowd | Tá maluco? | Missing · speaker not cast | near |
| Street crowd | Olha o carro! | Missing · speaker not cast | near |
| Street crowd | Devagar! | Missing · speaker not cast | near |
| Street crowd | Opa! | Missing · speaker not cast | near |
| Street crowd | Ai! | Missing · speaker not cast | hit |
| Street crowd | Socorro! | Missing · speaker not cast | hit |
| Street crowd | Me ajuda! | Missing · speaker not cast | hit |
| Street crowd | Ai, minha perna! | Missing · speaker not cast | hit |
| Street crowd | Ele tá armado! | Missing · speaker not cast | gun |
| Street crowd | Corre! | Missing · speaker not cast | gun |
| Street crowd | Socorro! | Missing · speaker not cast | gun |
| Street crowd | Abaixa! | Missing · speaker not cast | gun |
| Street crowd | Sai daí! | Missing · speaker not cast | gun |
| Street crowd | Corre, corre! | Missing · speaker not cast | run |
| Street crowd | Sai da frente! | Missing · speaker not cast | run |
| Street crowd | Vai, vai! | Missing · speaker not cast | run |
| Street crowd | Tão atirando! | Missing · speaker not cast | run |
| Street crowd | Abaixa atrás do carro! | Missing · speaker not cast | hide |
| Street crowd | Se esconde! | Missing · speaker not cast | hide |
| Street crowd | Aqui, atrás! | Missing · speaker not cast | hide |
| Street crowd | Meu Deus… | Missing · speaker not cast | cower |
| Street crowd | Não, não, não… | Missing · speaker not cast | cower |
| Street crowd | Pelo amor de Deus! | Missing · speaker not cast | cower |
| Street crowd | Calma, calma! | Missing · speaker not cast | beg |
| Street crowd | Não atira! | Missing · speaker not cast | beg |
| Street crowd | Tô com as mãos pra cima! | Missing · speaker not cast | beg |
| Street crowd | Não fiz nada! | Missing · speaker not cast | beg |
| Street crowd | Tá gravando? | Missing · speaker not cast | film |
| Street crowd | Filma, filma! | Missing · speaker not cast | film |
| Street crowd | Olha isso! | Missing · speaker not cast | film |
| Street crowd | Vai viralizar… | Missing · speaker not cast | film |
| Street crowd | Chama a ambulância! | Missing · speaker not cast | body |
| Street crowd | Tem gente caída! | Missing · speaker not cast | body |
| Street crowd | Ele não tá respirando! | Missing · speaker not cast | body |
| Beach crowd | Sai da areia! | Missing · speaker not cast | run |
| Beach crowd | Corre pro calçadão! | Missing · speaker not cast | run |
| Beach crowd | Larga a cadeira e corre! | Missing · speaker not cast | run |
| Beach crowd | Atrás do quiosque! | Missing · speaker not cast | hide |
| Beach crowd | Abaixa na areia! | Missing · speaker not cast | hide |
| Beach crowd | Ai, meu Deus, meu Deus… | Missing · speaker not cast | cower |
| Beach crowd | Socorro, gente! | Missing · speaker not cast | cower |
| Beach crowd | Calma, moço! | Missing · speaker not cast | beg |
| Beach crowd | Tô só tomando sol! | Missing · speaker not cast | beg |
| Beach crowd | Não atira! | Missing · speaker not cast | beg |
| Beach crowd | Filma daqui! | Missing · speaker not cast | film |
| Beach crowd | Gente, olha isso! | Missing · speaker not cast | film |
| Beach crowd | Salva-vidas! Alguém! | Missing · speaker not cast | body |
| Beach crowd | Tem um cara caído na areia! | Missing · speaker not cast | body |
| Patrol officer | Parado! | Missing · speaker not cast | cop |
| Patrol officer | Mão na cabeça! | Missing · speaker not cast | cop |
| Patrol officer | Larga a arma! | Missing · speaker not cast | cop |
| Patrol officer | Polícia! Parado! | Missing · speaker not cast | cop |

Four additional police variants are defined for triggers that currently route to civilians or beachgoers. They are outside the playable total.

| Patrol trigger | Words |
| --- | --- |
| body | Civil ferido! |
| body | Manda o resgate! |
| run | Cerca ele! |
| run | Vai pela esquerda! |

## Pioneer incident

Pioneer's Speech and Face API describes HTTP 502 as a speech or face backend that could not complete the request. It uses HTTP 400 for unknown voice IDs and bad input. The accessible service checkout did not contain the speech handler or logs for the incident. The 502s stopped after the owner's restart. The gateway status and recovery point to an upstream availability failure. The exact worker fault is unverified.

After the restart, each of the three affected voices and one working control received the same short request (`Bom dia.`, 62 JSON bytes including the voice ID, spaced at least one second apart). Each returned mono 48 kHz WAV via the same endpoint. All four requests used the locked candidate IDs already selected in `ROLES`.

| Speaker | Locked candidate | HTTP | Response bytes | Seconds |
| --- | --- | ---: | ---: | ---: |
| Ferraz | `ferraz/A` | 200 | 76,844 | 0.80 |
| Pinho | `beto/A` | 200 | 76,844 | 0.80 |
| Coruja lookout | `caio/A` | 200 | 92,204 | 0.96 |
| Duda (control) | `duda/A` | 200 | 107,564 | 1.12 |

## After the recording pass

| Playback surface | Indexed at handoff | Indexed now | Remaining |
| --- | ---: | ---: | ---: |
| Campaign and campaign phone | 248 | 248 | 0 |
| Prologue | 58 | 58 | 0 |
| Ending films | 46 | 49 | 0 |
| City phone | 10 | 11 | 0 |
| Street and venue dialogue | 15 | 15 | 3 |
| Ambient barks | 0 | 0 | 54 |
| **Total** | **377** | **381** | **57** |

Ferraz's police-ending pickup uses `ferraz/A`. Both rival cuts share Seu Aurélio's new `gilvan/A` pickup. The takes fit the original silent windows, and the new mixes retain the original cue times and lengths. The editorial screenplay, cue sheet and full source stems were unavailable in this worktree, so the pickups were mixed over the shipped cuts using the existing ending tool's cast verification, private receipts and loudness settings. Keep those pickups when rebuilding the full editorial mixes. The master receipts are in the private `voices/ending-review/masters/` bank.

Dona Célia's current wanted reply now uses the established `celia/A` voice. The campaign City contacts screen now sends the full speaker-and-caption key, as the free-roam phone already did. Beto's career and city-services recordings keep their respective cast selections. The campaign run returned `248 / 248` and the prologue reused all 58 takes. The wanted reply receipt is in the private `voices/street-pickups/` folder. Add that cue to the private line sheet before rebuilding the full Portuguese bank.

The remaining 57 entries are the 54 uncast ambient barks, the uncast street witness, and two variable Duda offers. The owner can review the two ending performances and Dona Célia's new reply at `artifacts/voice-audit/index.html` in this worktree. The new takes have pitch, drift and transcription checks. A listening pass is still due, especially for the pronunciation of Valmir. The ensemble audition sheet is at `artifacts/private-authoring/voices/index.html`.

Run `make check-voices` for the current per-speaker counts. It checks the exact caption keys and media headers, compares the prologue manifest's speaker and words to the compiled scenes, and checks for gaps in each film. The check reported 380 of 438 with a nonzero exit when Ferraz's counter clip was temporarily removed, then passed at 381 of 438 after it was restored.
