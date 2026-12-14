import {openingKerb,leadPlaces} from "../../campaign/clues";
import {dawn} from "../../campaign/save";
import {Step} from "../../campaign/police";
import {stationExit,muster,policePad} from "../../campaign/police-places";
import {aurelioBar,tunnel} from "../../campaign/rival";
import {vans,kitchen,radio,printer} from "../../world/copa-workplaces";
import {compoundGate} from "../../campaign/coruja-set";
import type {CampaignState,Place} from "../../campaign/types";

type Intent="where"|"next"|"help"|"money"|"luana"|"farofa"|"tome"|"hello";
type Replies=Partial<Record<Intent,string>> & {other:readonly string[]};
export type Person={
  name:string; role:string; color:string; known(s:CampaignState):boolean;
  place(s:CampaignState):Place; replies:Replies;
};
const always=()=>true;
const dani=leadPlaces.find(([id])=>id===4)![2];
const police=(s:CampaignState)=>s.steps.policeStep??0;
const rival=(s:CampaignState)=>s.track==="gang"?0:s.steps.rival??0;
const dopa=(s:CampaignState)=>police(s)>=Step.Assault?policePad:police(s)>=Step.Muster?muster:stationExit;
const crew=(s:CampaignState,place:Place)=>rival(s)===8?vans:place;
export const people:Person[]=[
  {name:"Nando",role:"Friend · mechanic",color:"#ffc21a",known:always,place:s=>s.opening==="bike"?dawn:openingKerb,replies:{
    where:"I’m near the bend on Oswaldo Seabra. You know the one that eats mirrors.",
    next:"One thing at a time, irmão. {objective} sounds like the next move.",
    help:"Send me where you're headed. I know which streets look wide on a map and aren't.",
    money:"Check the races on your map. A first win pays the posted prize.",
    luana:"I’m here, irmão. Tell me what you find and we’ll work out the next move.",
    farofa:"He can hear a bag of pão de queijo from the next building. Keep listening.",
    tome:"Let’s work with what we’ve got. Keep the names and places straight.",
    hello:"Fala, irmão. The bike behaving for you?",
    other:["Tô aqui. Leave the phone where you can hear it.","Tell me that again when you’re off the bike. I only caught half of it."],
  }},
  {name:"Dani",role:"Friend · Rua Duvivier",color:"#f18caf",known:always,place:()=>dani,replies:{
    where:"Duvivier, number sixty-four. Come yourself, please.",
    next:"Keep your head, Léo. If you need me, come by Duvivier.",
    help:"I’ll talk to you here. Just come by yourself.",
    money:"I don’t have that kind of money, Léo.",
    luana:"I keep reaching for my phone to ask her what she wants for lunch.",
    farofa:"Tell him I’ve forgiven him for the pão de queijo. I’ll buy him six.",
    tome:"Can we talk about that in person?",
    hello:"Oi, Léo. I’ve got my phone with me.",
    other:["I’m reading. Give me a minute.","Come to Duvivier when you can, tá?"],
  }},
  {name:"Tomé",role:"Os Corujas",color:"#fb776c",known:s=>s.opening==="routes"||!!(s.flags.ransomHeard||s.notes?.["Tomé · ransom"]),place:()=>compoundGate,replies:{
    where:"You have a gate and a bell. Come when we have an arrangement.",
    next:"You know the amount and you know the hour.",
    help:"I gave you my terms, Léo.",
    money:"One hundred thousand. Ten at night, tomorrow. Call when you have it.",
    luana:"You heard her voice. Now you have a clock to watch.",
    farofa:"The dog can wait. I suggest you don’t.",
    tome:"You have my number. Use it when the money’s ready.",
    hello:"What have you got for me, Léo?",
    other:["Save the typing for someone you can keep waiting.","I’ll hear you out when you call with the amount."],
  }},
  {name:"Ferraz",role:"DOPA · captain",color:"#80adc7",known:s=>s.track==="police"||police(s)>0||!!s.flags.travelPolice,place:dopa,replies:{
    where:"{place}. Ask for the capitão.",
    next:"Bring anything that can go on paper. Dates, names, a receipt.",
    help:"Come to the station. I want your account in your own words.",
    luana:"Any time or place you can put beside her name, I can put in a statement.",
    tome:"Get me something I can file with the name.",
    other:["We can discuss that at the desk.","Keep hold of whatever you found."],
  }},
  {name:"Pinho",role:"DOPA · officer",color:"#8ec6be",known:s=>police(s)>=Step.Search,place:dopa,replies:{
    where:"I’m at {place}.",
    next:"Take it in order. We’ll tell you when we need you.",
    help:"Come in and speak clearly. Leave the rest for the room.",
    other:["Received.","Put it in the statement when you get here."],
  }},
  {name:"Bastos",role:"DOPA · raid commander",color:"#93aba5",known:s=>!!s.flags.dealHeard||police(s)>Step.Deal,place:dopa,replies:{
    where:"Report to {place}.",
    next:"You have a job and a time. Keep both in mind.",
    help:"Follow the instructions you were given, Léo.",
    other:["I have your message.","We’ll speak when you report."],
  }},
  {name:"Seu Aurélio",role:"Tabajaras · bar owner",color:"#f3bb77",known:s=>s.track!=="gang"&&(s.track==="rival"||rival(s)>0||!!s.flags.travelRival),
    place:s=>rival(s)===5||rival(s)===6?tunnel:crew(s,aurelioBar),replies:{
    where:"I’m at {place}.",
    next:"Do the thing I asked. Then come sit down and we’ll talk.",
    help:"People have to know they can count on you, rapaz. Start there.",
    luana:"When I hear something worth saying, I’ll say it to your face.",
    tome:"Come by and we’ll talk where I can pour you something.",
    other:["One conversation at a time, rapaz.","Pass by when you’re able."],
  }},
  {name:"Luz",role:"Farol do Lido · kitchen",color:"#8ff59c",known:s=>rival(s)>=1,place:s=>crew(s,kitchen),replies:{
    where:"{place}. If I don’t hear you it’s the pans.",
    next:"Get to the next stop while the food’s still warm, tá?",
    money:"Check the flap before you throw it out. I don’t leave a runner unpaid.",
    other:["Got my hands full here.","If you’re passing the kitchen, knock twice."],
  }},
  {name:"Sabiá",role:"Nossa Senhora · radio repair",color:"#c8acfc",known:s=>rival(s)>=2,place:s=>crew(s,radio),replies:{
    where:"{place}. Give a shout over the radio.",
    next:"The frequency’s pinned above my bench. Read that before you touch the dial.",
    help:"Don’t twist the whole knob off. Bring it by if it sticks.",
    other:["One second. I’m holding a soldering iron.","Come by the bench if it needs fixing."],
  }},
  {name:"Dona Bete",role:"Aires Saldanha · print shop",color:"#ff976c",known:s=>rival(s)>=4,place:s=>s.flags.rivalSix?crew(s,printer):printer,replies:{
    where:"{place}. You can hear my press from outside.",
    next:"Read the proof twice. The numbers look alike when you’re in a hurry.",
    farofa:"I’d know those tags on the stairs with my eyes closed.",
    other:["I’ll put my glasses on and read that in a minute.","You can tell me over the counter. Speak up over the press."],
  }},

];

export function noteContact(title:string){
  if(title==="Three leads")return "Nando";
  return people.find(p=>title.startsWith(p.name+" · ")||title.startsWith(p.name+"’s "))?.name;
}

const intents:[Intent,RegExp][]=[
  ["where",/\b(where (?:are|r|can|to|should|is)|address|location|onde)\b/i],
  ["next",/\b(what (?:now|next|do i)|next (?:step|move)|where do i go|e agora)\b/i],
  ["help",/\b(help|ajuda|socorro)\b/i],["money",/\b(money|cash|ransom|dinheiro|pay|grana)\b/i],
  ["luana",/\bluana\b/i],["farofa",/\b(farofa|dog|cachorro)\b/i],["tome",/\btome\b/i],
  ["hello",/^(hi|hey|hello|oi|ola|fala)\b/i],
];
// The story call queue stops with the clock. These are ordinary phone replies after the credits.
export function afterCreditsCall(name:string):[string,string]{
  return name==="Nando"
    ? ["Irmão, sempre tem um bico em Copa. Dá uma olhada no Mapas.","Irmão, there’s always work in Copa. Take a look at Maps."]
    : ["Oi, Léo. Acabei de passar um café. Guardei uma xícara pra você.","Oi, Léo. I just made coffee. I saved you a cup."];
}
export function archivedThread(s:CampaignState,name:string){
  return s.ending==="rival-kill"&&(name==="Tomé"||name===(s.track==="gang"?"Neblina":"Seu Aurélio"));
}
export function answer(p:Person,s:CampaignState,input:string,objective:string){
  const words=input.normalize("NFD").replace(/\p{M}/gu,"");
  const intent=intents.find(([,test])=>test.test(words))?.[0];
  const pick=Array.from(words).reduce((sum,c)=>sum+c.charCodeAt(0),0)%p.replies.other.length;
  if(s.ending){
    if(p.name==="Nando"&&(intent==="next"||intent==="money"||intent==="help"))return afterCreditsCall(p.name)[1];
    if(p.name==="Dani"&&intent==="hello")return afterCreditsCall(p.name)[1];
    if(p.name==="Tomé")return "I got your message.";
    if(intent!=="where"&&intent!=="hello")return p.replies.other[pick];
  }
  let reply=(intent&&p.replies[intent])||p.replies.other[pick];
  if(intent==="money"&&p.name==="Nando"&&s.opening!=="routes")reply="Keep a little fuel money handy. The needle on that bike is an optimist.";
  if(intent==="money"&&p.name==="Tomé"){
    if(s.flags.paymentMeeting)reply="Bring it to the bell. The arrangement’s already made.";
    else if(s.minutes+372>=1440)reply="One hundred thousand. Tonight at ten. Call when you have it.";
  }
  if(intent==="where"&&p.name==="Tomé"&&!s.flags.paymentMeeting&&s.opening!=="routes")
    reply="When you have my money, I’ll tell you where to meet.";
  if(intent==="farofa"&&p.name==="Tomé"&&s.flags.farofaFree)reply="I heard you got to the kennel.";
  return reply.replace("{objective}",objective||"Check the route on your phone").replace("{place}",p.place(s).name);
}
