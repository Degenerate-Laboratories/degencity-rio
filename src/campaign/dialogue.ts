// Travel conversations leave the road controls live. Mission dialogue takes precedence over an idle call.
export const incoming = [
  {who:"Nando",ring:"Tell me you have a plan, irmão.", replies:[
    ["Ask about Ferraz","Nando","Posto 6. Let the capitão do the talking. You'll learn more from what he forgets to ask."],
    ["Ask about Aurélio","Nando","Tabajaras. The bar with the plastic chairs. He used to carry my avó's shopping up the hill."]]},
  {who:"Dani",ring:"Léo? I keep listening for his tags on the stairs.",replies:[
    ["Ask about Farofa","Dani","He stole an entire pão de queijo off my plate yesterday. Find him and I'll buy him six."],
    ["Ask to meet","Dani","Rua Duvivier, number sixty-four. Come yourself. Please."]]},
  {who:"Nando",ring:"Fuel gauge still lying to you?",replies:[
    ["Blame the mechanic","Nando","I am the mechanic! That bike has one speed: late for work."],
    ["Ask about the money","Nando","Duda pays on delivery. There's more work by the marina. Keep your own tally."]]},
  {who:"Duda",ring:"How fast do you know this city?",replies:[
    ["Ask about work","Duda","Farol do Lido. Bring wheels. I've got deliveries and customers who can read a clock."],
    ["Ask who is paying","Duda","You ask that after I put the money in your hand, beleza?"]]},
  {who:"Dona Bete",ring:"You on that noisy red bike again? I can hear you from my kitchen.",replies:[
    ["Ask what she heard","Dona Bete","A dog collar on the stairs. I know the sound. Farofa always shakes himself outside my door."],
    ["Promise to fix the exhaust","Dona Bete","Leave it! How else am I supposed to know my lunch is coming?"]]},
  {who:"Duda",ring:"Quick bet. First one to spot the ocean buys the mate.",replies:[
    ["Claim you saw it first","Duda","You can see half the Atlantic from that hill. Some bet I made."],
    ["Ask for a shortcut","Duda","Watch the yellow line on your map. Miss a turn and it will find you another. Save the racing for the straight."]]},
  {who:"Dani",ring:"Remember when Lu taught Farofa to fetch?",replies:[
    ["Tell the story","Dani","He brought back someone's flip-flop. Then the other one. Poor guy had to follow him all the way up."],
    ["Ask what Luana said","Dani","She said, look at him, Dani. First dog in Rio to collect a toll."]]},
  {who:"Nando",ring:"If you can talk and take this bend at the same time, answer me this.",replies:[
    ["Ask about his first bike","Nando","Blue tank, green mudguard, three keys. One for the ignition and nobody knew what the other two did."],
    ["Make him watch the road","Nando","Fine. My avó was my last passenger to complain this much. She brought her own helmet."]]},
  {who:"Ferraz",track:"police",ring:"Capitão Ferraz. Who else has seen that chain?",replies:[
    ["Ask why it matters","Ferraz","A receipt survives a lot longer than a witness's memory. Tell me when you find one."],
    ["Keep Dani out of it","Ferraz","Loyalty. Good. Stick with that answer when someone else asks."]]},
  {who:"Seu Aurélio",track:"rival",ring:"Léo. Listen to the room a second. Hear those dominoes?",replies:[
    ["Ask who’s winning","Seu Aurélio","Dona Bete. Forty years at the same table and they still think she'll blink."],
    ["Ask about Alto da Coruja","Seu Aurélio","From a distance that's one house. Up close it's a dozen people who've each got a reason to stay. Remember that."]]},
  {who:"Duda",track:"money",ring:"Got a minute, patrão? I’m adding up your end.",replies:[
    ["Ask how much a dispatch pays","Duda","Twenty-five thousand each. Four clean drops cover the whole hundred. You can mix in other work."],
    ["Ask about the final ride","Duda","When you’ve got it, ring Tomé. You can ride yourself or meet his driver. Leave enough time to reach the gate."]]},
] as const;
export type Ring = typeof incoming[number];
