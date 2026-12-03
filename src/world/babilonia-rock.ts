// IPP Mosaico 2024, reduced to four-metre exposure texels.
// The forest planner and the terrain shader read the same cells.
import surveyText from "./data/babilonia-rock.json?raw";

type OutcropSurvey={bounds:[number,number,number,number];width:number;height:number;rows:[number,string][]};
const survey:OutcropSurvey=JSON.parse(surveyText);
export const {bounds:rockBounds,width:rockWidth,height:rockHeight}=survey;
export const rockCover=new Uint8Array(rockWidth*rockHeight);
for(const [z,[start,encoded]] of survey.rows.entries()){
  const bytes=atob(encoded);
  const offset=z*rockWidth+start;
  for(let i=0;i<bytes.length;i++)rockCover[offset+i]=bytes.charCodeAt(i);
}

export function exposedOutcrop(x:number,z:number){
  const [west,north,east,south]=rockBounds;
  if(x<west||x>=east||z<north||z>=south)return false;
  const i=Math.floor((x-west)*rockWidth/(east-west));
  const j=Math.floor((z-north)*rockHeight/(south-north));
  return rockCover[j*rockWidth+i]>=110;
}
