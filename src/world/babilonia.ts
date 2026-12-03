import rows from "./data/babilonia-roof-mask.json";
import paving from "./data/babilonia-paving.json";
import access from "./data/babilonia-access-roads.json";
export const babiloniaRoadWidths:Readonly<Record<string,number>>=access;
export const babilonia={x:1212,z:5000};
export function inBabilonia(x:number,z:number){
  return Math.abs(x-babilonia.x)<210&&Math.abs(z-babilonia.z)<145;
}

function covered(occupied:Record<string,number[]>,x:number,z:number){
  const row=occupied[Math.floor(z/4)];if(!row)return false;
  const col=Math.floor(x/4);
  for(let i=0;i<row.length;i+=2)if(col>=row[i]&&col<=row[i+1])return true;
  return false;
}
export const underSurveyedRoof=(x:number,z:number)=>covered(rows,x,z);
export const settledBabilonia=(x:number,z:number)=>covered(paving,x,z);
