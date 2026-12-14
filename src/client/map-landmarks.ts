import atlas from "../content/geography/rio-atlas-region.json";
import {aurelioBar} from "../campaign/rival-places";
import {compoundGate} from "../campaign/coruja-set";
import {muster,policeStation} from "../campaign/police-places";
import {hospital} from "../campaign/ridge-warning";
import {home} from "../campaign/save";
import {babilonia} from "../world/babilonia";
import {lunchKiosk,printer,radio} from "../world/copa-workplaces";
import type {Point} from "../world/geography";
import {stationKerb} from "../world/praia-vermelha";
import {projectRegion} from "../world/regional";
import {peaks} from "../world/regional-landscape-height";
import {airfieldStops} from "../world/aircraft-stands";
import type {MapLocation} from "./map";
import {privateRunway} from "./private-airstrip";

function atlasLandmark(id:string,description:string) {
  const {name,coordinates}=atlas.locations.find(place=>place.id===id)!;
  return {id,name,description,at:projectRegion(coordinates as Point)};
}

export const galeao:MapLocation={
  id:"galeao",name:"Base Aérea do Galeão (BAGL)",at:projectRegion([-43.2331875,-22.8238125]),
  description:"Galeão Air Base on Ilha do Governador, north of the playable area. Landmark only.",
};

const boardingDescriptions=[
  "Ram a fence with a vehicle, then board the Arara 06 on foot. Interceptors pursue on takeoff.",
  "Ram a fence with a vehicle, then board the Arara 23 on foot. Interceptors pursue on takeoff.",
  "Board the Maré 71 airliner at Santos Dumont.",
];

export const referenceLandmarks:MapLocation[]=[
  galeao,
  ...airfieldStops().map((at,i)=>({id:"air-"+i,name:at.name,at,description:boardingDescriptions[i]})),
  {id:"ilha-do-vento",name:privateRunway.name,at:privateRunway,description:"A private airstrip on a small island off the coast."},
  {id:"dopa",name:policeStation.name,at:policeStation,description:"The police station at Posto 6 in Copacabana."},
  {id:"muster",name:"Police raid muster",at:muster,description:"The raid column assembles on Rua Gustavo Sampaio in Leme, at the foot of Morro da Babilônia."},
  {id:"hospital",name:hospital.name,at:hospital,description:"The campaign hospital on Rua Gustavo Sampaio in Leme."},
  atlasLandmark("forte","The historic fort on the headland at the south end of Copacabana Beach."),
  atlasLandmark("leme","The north end of Copacabana Beach, below Morro da Babilônia."),
  {id:"babilonia",name:"Morro da Babilônia",at:babilonia,description:"The hillside neighborhood above Leme."},
  {id:"coruja",name:"Alto da Coruja",at:compoundGate,description:"Tomé’s compound on Morro da Babilônia. The main gate is on Rua Mário de Carvalho."},
  {id:"aurelio",name:"Bar do Aurélio",at:aurelioBar,description:"The bar in the walled yard at the top hairpin of Ladeira dos Tabajaras."},
  {id:"quiosque",name:"Quiosque da Volta",at:lunchKiosk,description:"The beachfront kiosk across Avenida Atlântica from Farol do Lido."},
  {id:"sabia",name:"Rádios Sabiá",at:radio,description:"The radio shop on Avenida Nossa Senhora de Copacabana."},
  {id:"bete",name:"Gráfica da Bete",at:printer,description:"Bete’s print shop on Rua Aires Saldanha."},
  {id:"home",name:home.name,at:home,description:"Léo’s home on the Santa Marta hillside."},
  {id:"praia-vermelha",name:"Bondinho · Praia Vermelha",at:{x:stationKerb[0],z:stationKerb[1]},description:"The lower cable-car station in Urca, on Avenida Pasteur."},
  {id:"christ",name:"Cristo Redentor",at:peaks.find(peak=>peak.name==="Corcovado")!,description:"The statue on Corcovado overlooking Rio."},
  {id:"morro-da-urca",name:"Morro da Urca",at:peaks.find(peak=>peak.name==="Morro da Urca")!,description:"The middle stop on the Bondinho cable-car route."},
  {id:"paodeacucar",name:"Pão de Açúcar",at:peaks.find(peak=>peak.name==="Pão de Açúcar")!,description:"Sugarloaf Mountain overlooks the entrance to Guanabara Bay."},
  atlasLandmark("botafogo","The bay between Flamengo and Urca."),
  atlasLandmark("flamengo","The waterfront park between Botafogo and Marina da Glória."),
];
