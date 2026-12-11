import {eastApproach} from "../world/coruja-site";
import {compoundClueNote} from "./place-names";
import {openingStop} from "./ride-stop";
import { casa, casaProps } from "../client/casa";
import {photoNote,photoPlace} from "./pool-photo";
import {photoAction} from "./compound";
import { exhibit, exhibitStreet } from "./evidence-art";
import type { CampaignContext, MissionAction, MissionRoute, Place } from "./types";

export const place=(name:string,x:number,z:number):Place=>({name,x,z});
export function inHouse(name:string,x:number,z:number){
  const c=Math.cos(casa.yaw),s=Math.sin(casa.yaw);
  return place(name,casa.x+c*x+s*z,casa.z-s*x+c*z);
}
export {openingStop as openingKerb} from "./ride-stop";
export const crashSite = place("Voluntários · cracked visor",-1317.8,4306.7);
export const jeweller = place("Joalheria Atlântica",-922,6800);
// On the Siqueira Campos pavement at the foot of the Ladeira dos Tabajaras (it was in Lapa, 5.4 km from Aurélio’s bar).
export const hardware = place("Ferragem Tabajaras",-812,5694.2);
export const dudaStand = place("Farol do Lido · Duda",518.6,5525.7);
const balcony = inHouse("Léo’s balcony landing",5.75,5.1);
const dani = place("Dani · Rua Duvivier 64",125.1,5573.1);
const tank = place("Dani’s roof tank",dani.x+3.1,dani.z+.3);
const beco=eastApproach;
const has=(ctx:CampaignContext,id:string)=>ctx.state.clues.includes(id);
const night=(ctx:CampaignContext)=>{const hour=(6.2+ctx.state.minutes/60)%24;return hour>=18||hour<6;};
export const evidenceNotes:Record<string,string>={
 C1:compoundClueNote,
 C2:"The courier’s cracked J.A. visor and the empty Joalheria Atlântica box came from Voluntários. Ask the jeweller on the orla.",
 C3:"Slip 7714 names Ferraz. An owl-stamped envelope paid for an L pendant months before Luana found the bag.",
 C4:"Dani brought the crew to the house after they threatened Bia. She hid their two kilos in her roof tank on Duvivier.",
 C5:"Dani’s sealed packages. Worth R$ 50,000 against the ransom, or leverage with one ally. Spend once.",
 C6:"The ledger lists Tomé’s runs, a 21:00 shift change and safe code 0417. A Sunday deposit is missing.",
 C7:"The cell tag connects Ferraz to the missing evidence. The copied payoff ledger gives the other half.",
 C8:"Aurélio’s ledger records F.’s regular payment and Sundays on the yacht.",
 C9:"The kennel light and generator can be seen from the east footway after dark.",
 C10:"Two owl eyes on Duda’s dispatch stamp. The man paying to move these parcels is Tomé.",
 C11:photoNote
};
export function inspectCrash(ctx:CampaignContext){
  if(has(ctx,"C2"))return;
  ctx.clue("C2",evidenceNotes.C2);
  ctx.say("Léo","J.A. on the visor. Joalheria Atlântica on the box. He was carrying more than my charger, Nando.");
  ctx.save();
}
function store(ctx:CampaignContext,id:string,speaker:string,line:string){
  if(has(ctx,id))return;
  ctx.clue(id,evidenceNotes[id]);ctx.say(speaker,line);ctx.save();
}
const stairRun=3.2,roofHeight=2.15;
function roof(x:number,z:number){
  const dx=x-tank.x,dz=z-tank.z;
  if(Math.abs(dx)<1.35&&Math.abs(dz)<1.28)return roofHeight;
  if(Math.abs(dx)<.69&&dz>=1.28&&dz<1.28+stairRun)return roofHeight*(1-(dz-1.28)/stairRun);
  return undefined;
}
function crash(skidMarks=true){
  const e=exhibit();
  if(skidMarks)for(const x of [-.42,.34]){const mark=e.box(0x42413c,x,.017,.5,.12,.018,2.9);mark.rotation.y=.12;}
  // The courier's yellow helmet on its side, its smoked visor knocked off beside it, and the spilled velvet box.
  let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  e.oval(0xdfb21d,.0,.15,.0,.15,.14,.17);                       // shell
  e.oval(0x16181b,.1,.15,.0,.07,.1,.11);                         // the open face
  e.oval(0x2d2f33,.07,.15,.0,.095,.12,.125);                     // padding ring
  e.box(0x1c1d20,.17,.05,.0,.07,.05,.19);                        // chin bar
  e.oval(0xb88f16,-.1,.22,.07,.05,.02,.06);                      // scuffed crown
  e.oval(0x1c1d20,-.01,.285,0,.03,.016,.15);                     // racing stripe
  e.box(0x1c1d20,-.16,.2,0,.05,.05,.16).rotation.z=.5;           // rear lip
  e.box(0x1c1d20,.12,.2,.07,.07,.01,.012);e.box(0x1c1d20,.12,.2,-.07,.07,.01,.012); // visor hinge screws
  e.box(0x3b2d25,.08,.04,.15,.015,.015,.2);e.box(0x3b2d25,.08,.04,-.15,.015,.015,.2); // chin strap
  e.sign(-.02,.16,.152,.14,.06,"J.A.","#e8d8a3","#34505a");     // courier sticker
  for(const k of [-1,0,1]){const v=e.box(0x6c8794,.31+Math.abs(k)*.04,.012,-.34+k*.13,.12,.008,.13);v.rotation.y=k*.35;}  // visor
  for(let i=0;i<7;i++){const c=e.box(0xcfe0e6,.34,.019,-.34,.002,.002,.1+rnd()*.07);c.rotation.y=i*.45;}                  // its cracks
  e.sign(.31,.017,-.34,.09,.035,"J.A.","#34505a","#e8d8a3").rotation.x=-Math.PI/2;
  for(let i=0;i<16;i++){const g=e.box(0xdfeef2,.15+rnd()*.7,.006,-.55+rnd()*.7,.016+rnd()*.03,.003,.012+rnd()*.025);g.rotation.y=rnd()*3;} // glass
  e.box(0x1d2f63,-.45,.04,-.1,.19,.07,.15).rotation.y=.35;       // velvet box
  e.box(0xc9a04b,-.45,.078,-.1,.2,.008,.16).rotation.y=.35;       // gold lip
  e.box(0xf0e6d0,-.45,.084,-.1,.17,.004,.13).rotation.y=.35;       // satin
  e.box(0x1d2f63,-.52,.12,-.2,.19,.07,.012).rotation.set(-1.15,.35,0); // lid, thrown back
  for(let i=0;i<14;i++){const t=i/13;e.oval(0xd9b24a,-.34+t*.2,.011,.0+Math.sin(t*5)*.05+t*.22,.012,.008,.012);} // the chain
  e.oval(0xd9b24a,-.15,.014,.24,.03,.012,.022);                    // its pendant
  for(let i=0;i<10;i++){const t=i/9;e.cylinder(0xeeeeee,.55-t*.5,.008,.38+Math.sin(t*6)*.04,.004,.004,.07).rotation.z=Math.PI/2;}  // a phone cable
  e.box(0xf4f4f4,.58,.01,.39,.04,.02,.03);
  e.root.scale.setScalar(1.7); // seen close up on film, and from a doorstep when played
  return e;
}
function shop(){
  const e=exhibit();
  e.box(0x604034,0,.5,0,1.75,1,.76);e.box(0xb59e7c,0,1.03,0,1.86,.08,.82);
  e.box(0x274344,0,1.10,.08,.79,.065,.40);e.oval(0xffc44c,-.17,1.18,.08,.085,.035,.08);
  e.box(0xffe1ad,.18,1.157,.08,.22,.014,.18);e.sign(0,.72,.39,1.5,.29,"JOALHERIA ATLÂNTICA","#1a3a39","#ebc578");
  e.actor("local-mate-vendor",.16,-.77,0);
  return e;
}
function roofSet(){
  const e=exhibit();e.box(0xba855e,0,roofHeight/2,0,2.7,roofHeight,2.56);
  e.box(0xb5a595,0,roofHeight-.03,0,2.76,.06,2.61);
  for(let i=1;i<=12;i++){
    const h=roofHeight*i/12,z=1.28+stairRun*(1-(i-.5)/12);
    e.box(0xb3a59a,0,h/2,z,1.36,h,stairRun/12);
  }
  e.cylinder(0x345774,0,roofHeight+.39,-.35,.64,.56,.78);
  for(const y of [.11,.63,.77]) e.cylinder(0x263e52,0,roofHeight+y,-.35,.651,.651,.045);
  e.cylinder(0x628199,0,roofHeight+.84,-.35,.46,.68,.11);
  return e;
}
function ledger(){
  const e=exhibit();e.box(0x4b666a,0,.53,0,.94,1.06,.37);
  for(let i=0;i<6;i++)e.box(0x365359,0,.15+i*.145,.2,.80,.026,.035);
  e.box(0x685a41,0,1.12,.03,.44,.06,.33);e.box(0xf3d49c,0,1.163,.03,.405,.028,.303);
  e.sign(0,.83,.201,.72,.17,"TABAJARAS","#364d4c","#f5d6a5");return e;
}
function clueActions(ctx:CampaignContext):MissionAction[]{
    if(ctx.state.ending || ctx.state.opening!=="routes")return [];
    const out:MissionAction[]=[];
    function offer(id:string,at:Place,label:string,use:(c:CampaignContext)=>void,radius=2.7){
      if(!has(ctx,id))out.push({at,label,radius,use:c=>{if(c.player.mode!=="foot"){c.say("Léo","Let me get a closer look on foot.");return;}use(c);}});
    }
    offer("C1",balcony,"Remember the owl banner",c=>{
      store(c,"C1","Léo","White wall. Owl flag on the roof. I remember seeing it up in Babilônia.");

    },3);
    offer("C2",crashSite,"Inspect the visor and blue velvet box",inspectCrash);
    offer("C3",jeweller,"Ask Moacir about the workshop slip",c=>store(c,"C3","Seu Moacir","Número 7714. Ferraz paid in an owl envelope. The big fellow ordered the L pendant in September. I keep every slip."));
    offer("C4",dani,"Ask Dani about the night of the raid",c=>{
      if(has(c,"C2")||has(c,"C3"))store(c,"C4","Dani","I gave them your door. They had Bia’s school photo. The packages are on my roof, in the blue tank. I never even opened them.");
      else{c.say("Dani","Please, Léo. Look where the courier fell on Voluntários. Bring me something I can recognise.");c.state.flags.daniLead=true;c.save();}
    });
    if(has(ctx,"C4"))offer("C5",tank,"Open Dani’s blue tank",c=>store(c,"C5","Léo","Two sealed packages. Fifty thousand against Tomé’s price, if I give them up. I only get to spend these once."),1.15);
    offer("C6",hardware,"Open the ledger drawer with Nando’s pick",c=>store(c,"C6","Léo","Four, one, seven, with a zero in front. The gate changes watch at nine. Even the Sunday column has a name."),2.6);
    if(night(ctx))offer("C9",beco,"Watch the lights from the Beco",c=>store(c,"C9","Léo","One lamp by the kennel, two at the gate. Farofa! Easy, garoto. I heard you."),5);
    if(!ctx.state.flags.poolPhotoTaken)out.push(photoAction);
    return out;
  }

export function createClues():MissionRoute{
  let roofBase:number|undefined;
  const street=exhibitStreet([
    {at:crashSite,build:crash,yaw:1.2},
    {at:openingStop,build:()=>crash(false),yaw:0},
    {at:jeweller,build:shop,yaw:.42},
    {at:dani,build:()=>{const e=exhibit();e.actor("dani",0,0,-1.3);return e;}},
    {at:tank,build:roofSet,height:ctx=>roofBase??ctx.ground(dani.x,dani.z)},
    {at:hardware,build:ledger,yaw:2.62},
  ]);
  return {objective:()=>undefined,actions:clueActions, update(ctx,dt){
    if(roofBase===undefined&&Math.hypot(ctx.player.x-tank.x,ctx.player.z-tank.z)<90)roofBase=ctx.ground(dani.x,dani.z);
    street.update(ctx,dt);
  },heightAt(x,z,from){
    if(roofBase===undefined)return;
    const offset=roof(x,z);if(offset===undefined)return;
    const y=roofBase+offset;
    if(from===undefined||y<=from+.48)return y;
  },blocks(x,z,r){
    // The stairs approach the front parapet through a break. Players cannot cross the roof from the street at its sides.
    return Math.abs(x-tank.x)<1.35+r&&Math.abs(z-tank.z)<1.28+r&&Math.abs(x-tank.x)>.69-r;
  },dispose(){street.dispose();}};
}

export const leadPlaces:[number,string,Place][]=[
  [1,"Look back from Léo’s balcony",balcony],
  [2,"Inspect the broken visor",crashSite],
  [3,"Ask the jeweller about the empty box",jeweller],
  [4,"Meet Dani on Duvivier",dani],
  [5,"Search Dani’s roof tank",tank],
  [6,"Read the ledger at Ferragem Tabajaras",hardware],
  [9,"Scout the east approach after dark",beco],
  [11,"Inspect the framed photo on Tomé’s bedroom wall",photoPlace],
];
export function clueLeads(ctx:CampaignContext){
  return leadPlaces.filter(([n])=>!has(ctx,"C"+n) && (n!==3||has(ctx,"C2")||ctx.state.flags.daniLead) &&
    (n!==5||has(ctx,"C4")) && (n!==9||has(ctx,"C1")||has(ctx,"C6")) && (n!==11||has(ctx,"C8")||has(ctx,"C6")))
    .map(([id,label,at])=>({id,label,at}));
}
export function trackedEvidence(ctx:CampaignContext):MissionAction|undefined{
  const lead=clueLeads(ctx).find(a=>a.id===ctx.state.steps.trackedClue);
  if(!lead||ctx.state.flags.ridgeCommitted||ctx.state.flags.ransomPaid)return;
  const action=clueActions(ctx).find(a=>a.at===lead.at);
  if(action)return action;
  if(lead.id===9)return {at:beco,label:"Return to the Beco after dark",radius:5,use:c=>c.say("Nando","At night the kennel light gives it away. Come back after six.")};
}
