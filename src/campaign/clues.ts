import {openingStop} from "./ride-stop";
import { casa, casaProps } from "../client/casa";
import { berthPoint, charterBerth } from "../world/marina-shore";
import { region } from "../world/regional";
import snapshotURL from "./assets/yacht-snapshot.jpg?url";
import { owlFlag } from "./coruja-set";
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
export const hardware = place("Ferragem Riachuelo",-302,-143);
export const dudaStand = place("Farol do Lido · Duda",520.8,5530.4);
const balcony = inHouse("Léo’s balcony landing",5.75,5.1);
const dani = place("Dani · Rua Duvivier 64",125.1,5573.1);
const tank = place("Dani’s roof tank",dani.x+3.1,dani.z+.3);
const beco = place("Beco da Coruja · east approach",-1771,3349);
const salonLocal=berthPoint(1.7,-24.9),marina=region.offset("marina");
const salon=place("Maré Branca · salon",marina.x+salonLocal.x,marina.z+salonLocal.z);
// The bottom of the frame sits on the stone counter in yacht.ts.
const photoBase=marina.y+1.35+1.04+.095/2-.04;
const has=(ctx:CampaignContext,id:string)=>ctx.state.clues.includes(id);
const night=(ctx:CampaignContext)=>{const hour=(6.2+ctx.state.minutes/60)%24;return hour>=18||hour<6;};
export const evidenceNotes:Record<string,string>={
 C1:"From the balcony, a white tower and an owl flag on the ridge. Alto da Coruja is above the house.",
 C2:"The courier’s cracked J.A. visor and the empty Joalheria Atlântica box came from Voluntários. Ask the jeweller on the orla.",
 C3:"Slip 7714 names Ferraz. An owl-stamped envelope paid for an L pendant months before Luana found the bag.",
 C4:"Dani brought the crew to the house after they threatened Bia. She hid their two kilos in her roof tank on Duvivier.",
 C5:"Dani’s sealed packages. Worth R$ 50,000 against the ransom, or leverage with one ally. Spend once.",
 C6:"The ledger lists Tomé’s runs, a 21:00 shift change and safe code 0417. A Sunday deposit is missing.",
 C7:"The cell tag connects Ferraz to the missing evidence. The copied payoff ledger gives the other half.",
 C8:"Aurélio’s ledger records F.’s regular payment and Sundays on the yacht.",
 C9:"The kennel light and generator can be seen from the east footway after dark.",
 C10:"Two owl eyes on Duda’s dispatch stamp. The man paying to move these parcels is Tomé.",
 C11:"On Maré Branca, Luana and Tomé on this same deck in September. His arm is around her."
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
  const visor=e.oval(0x36515c,.24,.17,.1,.28,.18,.26);visor.rotation.z=.48;
  e.sign(.22,.18,.352,.21,.10,"J.A.","#34505a","#e8d8a3");
  e.box(0x822c37,-.42,.105,-.15,.39,.17,.29);const lid=e.box(0xbd995d,-.42,.22,-.31,.4,.027,.31);lid.rotation.x=-.92;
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
  e.sign(0,.83,.201,.72,.17,"RIACHUELO","#364d4c","#f5d6a5");return e;
}
function photo(){
  const e=exhibit(); e.box(0x573f30,0,.25,0,.48,.42,.048);
  e.picture(0,.267,.026,.419,.31,snapshotURL);
  e.sign(0,.072,.027,.41,.052,"06 SET · MARÉ BRANCA","#ebd5a5","#594330");
  return e;
}
function clueActions(ctx:CampaignContext):MissionAction[]{
    if(ctx.state.ending || ctx.state.opening!=="routes")return [];
    const out:MissionAction[]=[];
    function offer(id:string,at:Place,label:string,use:(c:CampaignContext)=>void,radius=2.7){
      if(!has(ctx,id))out.push({at,label,radius,use:c=>{if(c.player.mode!=="foot"){c.say("Léo","Let me get a closer look on foot.");return;}use(c);}});
    }
    offer("C1",balcony,"Look up at the ridge",c=>{
      const eye={...balcony,y:casa.y+1.67};
      c.shot({x:owlFlag.x+(eye.x-owlFlag.x)*.2,y:owlFlag.y+(eye.y-owlFlag.y)*.2,z:owlFlag.z+(eye.z-owlFlag.z)*.2},owlFlag,4);
      store(c,"C1","Léo","White wall. Owl on the water tower. I used to watch that flag from our balcony.");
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
    offer("C11",salon,"Turn over the photo in the yacht salon",c=>{
      const yaw=charterBerth.yaw-Math.PI/2;
      c.shot({x:salon.x+.57*Math.sin(yaw),y:photoBase+.32,z:salon.z+.57*Math.cos(yaw)},{...salon,y:photoBase+.245},4.3);
      store(c,"C11","Léo","‘Domingo com Lu.’ September. Three months before she picked up that bag. That’s his hand on her shoulder.");
    },2.4);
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
    {at:hardware,build:ledger},
    {at:salon,build:photo,height:()=>photoBase,yaw:charterBerth.yaw-Math.PI/2},
    {at:beco,build:()=>{const e=exhibit();e.box(0x765e43,0,.94,0,.1,1.88,.1);e.sign(0,1.58,.08,.8,.23,"BECO DA CORUJA","#304b45","#e8d5ad");return e;}},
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

const leadPlaces:[number,string,Place][]=[
  [1,"Look back from Léo’s balcony",balcony],
  [2,"Inspect the broken visor",crashSite],
  [3,"Ask the jeweller about the empty box",jeweller],
  [4,"Meet Dani on Duvivier",dani],
  [5,"Search Dani’s roof tank",tank],
  [6,"Read the ledger at Ferragem Riachuelo",hardware],
  [9,"Scout the east approach after dark",beco],
  [11,"Visit the yacht at Marina da Glória",salon],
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
