// What Nando and Dani say when Léo rings them from the phone. Nobody rings him for a chat: the idle calls were cut
// on 2026-12-05.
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
] as const;
export type Ring = typeof incoming[number];
