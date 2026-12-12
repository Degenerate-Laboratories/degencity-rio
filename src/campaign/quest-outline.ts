// Stable mission IDs are shared by the map, the test save history and checkpoint starts.
import type {CampaignState,Ending} from "./types";
import {dispatches,runNumber} from "./duda-dispatch";
import {deadline} from "./save";
import {leadPlaces} from "./clues";
import {Step} from "./police";
import {yardSecured} from "./compound";
import {rivalLeft} from "./coruja-crew";

export const policeStages=["police","police:search","police:cell","police:deal","march","police:listen1","police:listen2","police:phone","police:choice","police:report","police:convoy","police:follow","police:raid"];
export const rivalStages=["rival","rival:envelope","rival:radio","rival:return","rival:tickets","rival:suv","rival:rescue","rival:ledger","rival:vans","assault","rival:decision"];
export const moneyStages=["dispatch","money:delivery","money:collector","money:envelope","money:pickup","money:gold"];
/** The gang lead, by state.steps.gang (campaign/gang.ts). The club scene (1) shows as the club; 6–9 are G4, the bucket
 *  (campaign/gang-bucket.ts); 10–14 are G5 (campaign/gang-boat.ts); 15–20 are G6 (campaign/gang-baile.ts). */
export const gangStages=["gang","gang","gang:drive","gang:climb","gang:vouch","gang:close",
  "gang:bucket","gang:bucket","gang:bucket","gang:rat","gang:boat","gang:boat","gang:boat","gang:escape","gang:escape","gang:baile","gang:baile","gang:party","gang:batismo","gang:batismo","gang:hospital","gang:hospital","gang:convoy","gang:gate","gang:assault"];
export const endingNames:Record<Ending,string>={
  deadline:"Time runs out",ransom:"The ransom",police:"The police","rival-spare":"The long table","rival-kill":"The chair",
};
type Row = readonly [id:string,title:string,options?:string];
export const questGroups:{name:string;rows:Row[]}[]=[
  {name:"Santa Marta · Prologue",rows:[
    ["0.01","Sunday at home","Tidy the apartment, play the game or spend time with Farofa."],["0.02","Luana comes home"],
    ["0.03","The bag"],["0.04","The necklace"],["0.05","Lights out"],["0.06","Three knocks"],["0.07","The Owls"],["0.08","Tomorrow"],
  ]},
  {name:"At dawn",rows:[
    ["dawn","Meet Nando","Léo drives or Nando takes the bars."],["crash","Inspect the cracked visor"],
    ["leads","Choose a lead","Open Maps to switch between the police, paid work and Neblina. Paid work includes Aurélio and Duda."],
    ["ridge","Scout Alto da Coruja","Approach the gate on Rua Mário de Carvalho. Watch for Corujas behind you."],["courier","Last ten minutes","Beat the Day 2 deadline or reach the deadline ending."],
  ]},
  {name:"Evidence",rows:leadPlaces.map(([number,label])=>["clue:"+number,label])},
  {name:"Ferraz · Police",rows:[
    ["police","Bring Ferraz the evidence"],["police:search","Pinho’s search","Give a statement or walk out and close the police lead."],
    ["police:cell","Read the evidence hook"],["police:deal","Bastos’s deal","Hear Coronel Bastos at the bars, then accept his recorder or refuse and lose six hours."],
    ["march","Meet the march"],["police:listen1","Record the kiosk owners"],["police:listen2","Record the delegates"],
    ["police:phone","Ícaro’s folder","Copy the folder or leave his phone at the stage."],
    ["police:choice","Ferraz’s parcel","Frame Ícaro or warn him."],["police:report","Report to Pinho","Your evidence and choices determine whether the convoy accepts you."],
    ["police:convoy","Board the raid helicopter","Join on Rua Gustavo Sampaio in Leme by 17:00 on Day 2 or lose the lead."],["police:follow","Watch the column from the door"],
    ["police:raid","Cover the yard with the Batuque","Hold the trigger to spin up. Release to cool between bursts."],["police:yard","Land with Pinho"],
    ["police:boss","Confront Tomé on the terrace"],["police:terrace","Follow Luana to the helipad"],
  ]},
  {name:"Aurélio · Rival crew",rows:[
    ["rival","Meet Aurélio on the Ladeira dos Tabajaras"],["rival:envelope","Carry Luz’s lunches from the Farol to the calçadão"],["rival:radio","Tune the radio on Nossa Senhora"],
    ["rival:return","Ride the radio back to Farol do Lido"],["rival:tickets","Check Bete’s proof on Aires Saldanha"],["rival:suv","Find the stalled SUV"],
    ["rival:rescue","Rescue Aurélio","Save him before the riders finish the ambush or lose his lead."],["rival:ledger","Read the ledger at the Tabajaras bar"],
    ["legit:choice","Choose how to reach Tomé","Pay the ransom for Fetch or take Aurélio’s vans to the standoff."],
    ["rival:vans","Arm up at Valmir’s van","Spend the bar’s R$ 25,000 tab at Bete’s loading bay, then start the raid. The vans wait until the Day 2 deadline."],
    ["rival:climb","Fight up Morro da Babilônia"],["rival:climb-half","Push past the halfway point"],["rival:climb-top","Follow the lane around the compound"],
    ["assault","Open the east gate"],["rival:kennel","Free Farofa"],["rival:yard","Clear the courtyard"],["rival:boss","Face Tomé on the terrace"],
["rival:decision","Luana steps between you","Let Tomé live and take the hill, or fire and take the chair."],
  ]},
  {name:"Duda · Independent",rows:[
    ...dispatches.flatMap((job,i):Row[]=>[
      [i?"dispatch:"+(i+1):"dispatch","Duda · "+job.name],
      [i?"delivery:"+(i+1):"money:delivery",["Beat the closing bell","Catch Beto and complete the order","Lose the stars before the drop","Bring the till home"][i]],
    ]),
    ["money:collector","Meet the collector"],["money:envelope","Return the collector’s envelope"],["money:pickup","Armoured pickup"],
    ["money:gold","Appraise the gold","Confirm a sale or keep the evidence."],["buyback","Call Tomé with R$ 100,000"],
    ["money:meeting","Arrange the handoff","Ride to the gate to pay or cancel the meeting."],
  ]},
  {name:"Neblina · Os Marimbondos",rows:[
    ["gang","Find Neblina at Pluma Dourada","The club sit-down on Rua Djalma Ulrich. Neblina lends Léo a pistol and a car."],
    ["gang:drive","Drive Thaís and Bruna to the Tabajaras","Two Coruja bikes and a silver hatchback chase the sedan; the girls shoot from the windows. Then the police, until the boca."],
    ["gang:boca","Lose the police at the boca","Two stars on Siqueira Campos. The police stop at the speed bump on the Ladeira."],
    ["gang:climb","Climb the Ladeira to the quadra"],
    ["gang:vouch","Walk the girls up to Casa do Neblina","The vouch on the pool laje."],
    ["gang:close","Stay close","Neblina's table at 15:00, or hold F at the Casa's back gate to go up now."],
    ["gang:bucket","The bucket","Phones in the bucket at Neblina's table. Fabinho gets up for the bathroom. Stand, shoot or sit still."],
    ["gang:rat","Revenge on the rat","Sorriso brought the cop in. He is on the sand at Posto 5 with girls, and two cops watch the road: it's the boat."],
    ["gang:boat","Sorriso at Posto 5","Ride with Peixe, dive past the breakers and wait for Bruna."],
    ["gang:escape","The marina getaway","Lose the launches at the Forte, then take Peixe’s motorcycle to the marina garage."],
    ["gang:baile","The paredão at sundown","Up the beco to the party laje: the paredão goes up in the last light, then the MC at the boca."],
    ["gang:party","The baile on the quadra","Walk the court, buy a skewer, find Bruna; or hold F at Neide's kiosk to skip to dawn."],
    ["gang:batismo","Batismo","Twenty seconds of fists at dawn. A gun out starts the count again."],
    ["gang:hospital","Wake at Hospital do Leme","The later of the batismo plus six hours and Day 2 14:00; an hour more without Tiziu as an ally."],
    ["gang:convoy","Bonde","Man the Patroa in Biel's pickup and protect Neblina's lead truck."],
    ["gang:gate","Alto da Coruja","The convoy reaches the front gate."],
    ["gang:assault","Alto da Coruja","Take the compound, free Farofa and face Tomé and Luana."],
  ]},
  {name:"Endings",rows:(Object.entries(endingNames) as [Ending,string][]).map(([id,title])=>["film:"+id,title,{
    deadline:"Reach 22:00 on Day 2 before committing.",ransom:"Pay Tomé at the gate.",police:"Reach Luana on the terrace.",
    "rival-spare":"Let Tomé live","rival-kill":"Shove Luana and fire",
  }[id]])},
];

export function questStage(s:CampaignState|undefined,cash:number,scene="0.01"):string{
  if(!s)return scene;
  if(s.ending)return "film:"+s.ending;
  if(s.opening==="bike")return "dawn";
  if(s.opening==="crash")return "crash";
  if(s.opening==="briefing")return "leads";
  if(s.flags.corujasPinned&&!s.flags.ridgeCommitted&&!s.flags.paymentMeeting)return "ridge";
  const clue=s.steps.trackedClue;
  if(clue&&!s.clues.includes("C"+clue)&&!s.flags.ridgeCommitted&&!s.flags.ransomPaid&&!s.flags.policeDetained)
    return "clue:"+clue;
  if(s.track==="police"){
    const step=s.steps.policeStep??0;
    if(s.flags.gondolaChase||step>Step.Assault)return "police:terrace";
    if(step===Step.Convoy&&s.flags.airRaid)return "police:raid";
    if(step===Step.Assault&&s.flags.ridgeFront){
      if(!s.flags.poolPhotoTaken&&(s.flags.tomeYielded||yardSecured(s.steps)))return "clue:11";
      if(s.flags.tomeYielded)return "police:terrace";
      if(s.steps.raidCheckpoint===3)return "police:yard";
      return yardSecured(s.steps)?"police:boss":"police:yard";
    }
    return policeStages[step]??"police";
  }
  if(s.track==="rival"){
    if(s.steps.rival===9){
      if(s.flags.rivalClimbing)return ["rival:climb","rival:climb-half","rival:climb-top"][s.steps.rivalClimbStop??0]??"rival:climb";
      if(s.flags.luanaFree&&s.flags.farofaFree)return s.flags.poolPhotoTaken?"rival:boss":"clue:11";
      if(s.flags.ridgeEast){
        if(!s.flags.farofaFree)return "rival:kennel";
        if(rivalLeft(s)>0)return "rival:yard";
        return s.flags.poolPhotoTaken?"rival:boss":"clue:11";
      }
    }
    return rivalStages[s.steps.rival??0]??"rival:decision";
  }
  if(s.track==="money"){
    if(s.flags.paymentMeeting&&s.flags.paymentVisit&&!s.flags.poolPhotoTaken)return "clue:11";
    if(s.flags.paymentMeeting||s.flags.ransomPaid)return "money:meeting";
    if(cash>=100000)return "buyback";
    const job=s.steps.moneyJob??0,parcel=runNumber(s)%dispatches.length+1;
    if(parcel>1&&(job===0||job===1))return (job===1?"delivery:":"dispatch:")+parcel;
    return moneyStages[job]??"dispatch";
  }
  if(s.track==="gang")return s.steps.gang===2&&(s.steps.gangCheckpoint??0)>=2?"gang:boca":gangStages[s.steps.gang??0]??"gang:close";
  return s.minutes>=deadline-10?"courier":"leads";
}
