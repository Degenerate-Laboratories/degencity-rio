// Os Marimbondos' compound on the Copacabana face of the Tabajaras (docs/GANG-ROUTE.md §3). World metres, +x east,
// +z south. Each set has its own frame (VenueKit, rival-boteco.ts style): local +x along the set, local +z out of it.
import type {CampaignState,Place} from "./types";
import {gangCompound} from "../world/geography";

export {gangCompound};
export type Frame={x:number;z:number;yaw:number};
/** A point in a set's frame, in world metres (the same turn as barMark in rival-places.ts). */
export function frameMark(f:Frame,x:number,z:number,name:string):Place{
  const c=Math.cos(f.yaw),s=Math.sin(f.yaw);
  return {x:f.x+x*c+z*s,z:f.z-x*s+z*c,name};
}
/** A heading (TrafficPose / controller yaw, forward = (sin, −cos)) that looks along a set's local +z. */
export const frameHeading=(f:Frame)=>Math.PI-f.yaw;

const {boca,quadra,casa,party,rehearsal,jurandir,stash,lookout}=gangCompound;
export const bocaFrame:Frame={x:boca.x,z:boca.z,yaw:boca.yaw};
export const quadraFrame:Frame={x:quadra.x,z:quadra.z,yaw:quadra.yaw};
export const casaFrame:Frame={x:casa.x,z:casa.z,yaw:casa.yaw};
export const partyFrame:Frame={x:party.x,z:party.z,yaw:party.yaw};
export const rehearsalFrame:Frame={x:rehearsal.x,z:rehearsal.z,yaw:rehearsal.yaw};
export const jurandirFrame:Frame={x:jurandir.x,z:jurandir.z,yaw:jurandir.yaw};
export const stashFrame:Frame={x:stash.x,z:stash.z,yaw:stash.yaw};
export const lookoutFrame:Frame={x:lookout.x,z:lookout.z,yaw:lookout.yaw};
/** Four storeys of bare brick: the pool laje's floor above the Casa's ground. */
export const casaRoof=12.4;

/** In front of the club door (interiors.ts `venus`: door 3.2 m along its east wall), facing it. */
export const plumaDoor={x:-1088.2,z:7082.6,name:"Pluma Dourada · Rua Djalma Ulrich",arrivalHeading:-1.362};
/** Where the sedan waits after the sit-down: on the Atlântica's beach carriageway just past the end of Djalma Ulrich
 *  (its last block is a pedestrian plaza), nose north-east up the beachfront, the sand on the right. */
export const plumaKerb={x:-1024,z:7062,yaw:.32,name:"Avenida Atlântica · outside Pluma Dourada"};
export const quadraGate=frameMark(quadraFrame,4,-9.6,"Quadra · gate on the Ladeira");
/** Where the car pulls in: on the court inside the gate, nose along the road. */
export const quadraKerb={...frameMark(quadraFrame,7,-4.5,"Quadra · inside the gate"),yaw:-1.95};
/** Where Léo stands to knock: on the beco 3 m out from the Casa's steel back gate, facing it, the brick wall and its
 *  windows above, the girls either side of the gate. */
export const casaGate={...frameMark(casaFrame,8,1.8,"Casa do Neblina · back gate"),arrivalHeading:-1.33};
export const lurdinha={x:-820,z:5640,name:"Tem de Tudo da Lurdinha"};
export const speedBump={x:-802.9,z:5645.6,name:"Ladeira dos Tabajaras · quebra-mola"};
/** The boca box: crossing it puts the car in the favela, and the police stop (GANG-ROUTE §6 G2). */
export const bocaBox={x:-808,z:5642,r:14};
/** The viatura held below the boca, facing uphill, lights on, pulled in to the right-hand kerb 20 m below the speed
 *  bump: off the line a car drives up. */
export const viaturaStop={x:-788.3,z:5663.6,yaw:-.62};

/** G2: the guided line from the club to the quadra gate (Atlântica, Figueiredo de Magalhães, Joseph Bloch, Siqueira
 *  Campos, the Ladeira). The car only has to reach the boca box, then the gate. */
export const driveRoute:{x:number;z:number;name:string}[]=[
  // 32 m up the Atlântica from the kerb: the road graph's nearest node to the kerb itself is the Djalma Ulrich plaza.
  {x:-1014,z:7032,name:"Atlântica"},
  {x:-564,z:6281,name:"Figueiredo corner"},
  {x:-1018,z:5700,name:"Joseph Bloch"},
  {x:-780,z:5698,name:"Ladeira foot"},
  {x:-879,z:5559,name:"Ladeira lower bend"},
  {x:quadraKerb.x,z:quadraKerb.z,name:"quadra gate"},
];
/** G3: from the quadra gate along the Ladeira, up stair 535846712 to the Casa's back gate. */
export const casaWalk:[number,number][]=[
  [quadraGate.x,quadraGate.z],[-1045.3,5475.5],[-1021,5487],[-1004,5496],[-981,5511],[-978,5508],[-955,5462],[-927,5407],[-933,5401],[casaGate.x,casaGate.z],
];
/** The back route (Neblina's way out): the Ladeira on the boca side up stair 535846707, a new beco west, then up
 *  stair 535846712 to the Casa's back gate. */
export const backRoute:[number,number][]=[[-932,5525],[-933,5492],[-955,5462],[-928,5407],[-938,5398]];

/** S2 · the wings. Where each is entered, and the walk to it from the quadra gate (stairs and becos, GANG-ROUTE §3). */
export const partyEdge={...frameMark(partyFrame,0,-4.6,"Party laje · Tabajaras"),arrivalHeading:Math.PI};
export const rehearsalEdge={...frameMark(rehearsalFrame,2.6,-.6,"Rehearsal roof · Tabajaras"),arrivalHeading:Math.PI/2};
export const jurandirDoor={...frameMark(jurandirFrame,0,-4.4,"Bar do Jurandir · Ladeira dos Tabajaras"),arrivalHeading:Math.PI-gangCompound.jurandir.yaw};
export const stashDoor={...frameMark(stashFrame,1,0,"Stash house · Tabajaras"),arrivalHeading:-Math.PI/2};
export const lookoutDeck={...frameMark(lookoutFrame,0,0,"Lookout · Tabajaras"),arrivalHeading:Math.PI*.8};
/** The short concrete ramps from a beco up onto a wing's floor, in the wing's frame: from `a` (on the slope) to `b`
 *  (the floor's edge), `half` metres either side of the line. The slope dips under each edge, so each wing has one. */
export const wingApproaches:Partial<Record<"party"|"rehearsal"|"stash",{a:[number,number];b:[number,number];half:number}>>={
  party:{a:[0,-8.5],b:[0,-5.5],half:2},
  rehearsal:{a:[7.5,-1.1],b:[4.5,-1.1],half:1.5},
  stash:{a:[4.7,0],b:[2.5,0],half:.8},
};
/** Neide's kiosk inside the quadra gate (gang-compound.ts buildQuadra): where the baile is skipped to its end. */
export const neideKiosk=frameMark(quadraFrame,9.5,.3,"Barraca da Neide");
export const neideSkewers=frameMark(quadraFrame,8,-3.6,"Barraca da Neide · churrasquinho");
/** The middle of the court, where the batismo is fought. */
export const quadraCentre=frameMark(quadraFrame,-1,0,"Quadra · Tabajaras");
const up:[number,number][]=[[quadraGate.x,quadraGate.z],[-1045.3,5475.5],[-1021,5487],[-1004,5496],[-981,5511],[-978,5508]];
export const wingWalks:Record<"jurandir"|"rehearsal"|"party"|"stash"|"lookout",[number,number][]>={
  jurandir:[[quadraGate.x,quadraGate.z],[-1045.3,5475.5],[-1021,5487],[-1004.4,5493.6],[jurandirDoor.x,jurandirDoor.z]],
  rehearsal:[...up,[-957.8,5468],[-968,5468],[rehearsalEdge.x,rehearsalEdge.z]],
  party:[...up,[-955,5462],[-939.7,5432],[-920,5438],[-905,5444],[partyEdge.x,partyEdge.z]],
  stash:[[quadraGate.x,quadraGate.z],[-1053.2,5470.7],[-1066,5465],[-1055,5444],[-1047,5421],[-1041.4,5414],[-1041.9,5410],[stashDoor.x,stashDoor.z]],
  lookout:[[-938,5398],[-925,5394],[-905,5385],[-889.5,5375],[lookoutDeck.x,lookoutDeck.z]],
};

export const gangLead="Pluma Dourada, Av. Atlântica at Djalma Ulrich, before the band packs up. Nando says no.";
export const gangLeadName="Find Neblina";

export function nearCompound(x:number,z:number){
  return x>-1120&&x<-780&&z>5360&&z<5700;
}
export const gangActive=(s:CampaignState)=>s.track==="gang"&&!s.flags.gangClosed&&!s.ending;
