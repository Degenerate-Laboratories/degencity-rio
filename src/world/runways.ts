// Fictional in-game layouts. Coordinates are the near threshold. Positive
// station runs down the centreline and positive lateral is to the right.
export type Runway={
  x:number; z:number; y:number; heading:number; length:number; width:number;
  near:string; far:string; taxi:number; title:string;
};
export const brisa:Runway={x:696,z:1855,y:3.48,heading:52*Math.PI/180,length:1120,width:36,near:"05",far:"23",taxi:53,title:"Brisa"};
export const bay:Runway={x:1664,z:200,y:3.82,heading:0,length:1380,width:46,near:"36",far:"18",taxi:-54,title:"Santos Dumont · Coral"};
export const runways=[brisa,bay];
export function runwayPoint(r:Runway,lateral:number,station:number){
  const c=Math.cos(r.heading),s=Math.sin(r.heading);
  return {x:r.x+c*lateral+s*station,z:r.z+s*lateral-c*station};
}
export const lineup=(r:Runway)=>({...runwayPoint(r,0,33),y:r.y,heading:r.heading});
export function distanceToRunway(r:Runway,x:number,z:number){
  const c=Math.cos(r.heading),s=Math.sin(r.heading),dx=x-r.x,dz=z-r.z;
  const station=s*dx-c*dz;
  return Math.hypot(c*dx+s*dz,Math.max(0,-station,station-r.length));
}

// These short taxi links start within the boarding slabs and meet an
// elevated runway. The surface sampler uses the very same ramp as the mesh.
export type Link={x:number;z:number;y:number;endX:number;endZ:number;width:number;strip:Runway};
export const links:Link[]=[
  {x:696,z:1892,y:3.08,endX:696,endZ:1855,width:18,strip:brisa},
  {x:1556,z:35,y:2.15,endX:bay.x+bay.taxi-10,endZ:-20,width:18,strip:bay},
  {x:1289,z:-438,y:2.68,endX:bay.x-141,endZ:-438,width:24,strip:bay}
];
export const operationsCenter=(r:Runway)=>r===bay?405:228;
export const exits=(r:Runway)=>r===bay?[84,220,638,1020,r.length-84]:[84,470,r.length-84];
export function fieldLevel(x:number,z:number){
  if(x<575||x>1730||z < -1230||z>1930)return;
  let surface:number|undefined;
  for(const r of runways){
    const c=Math.cos(r.heading),s=Math.sin(r.heading),dx=x-r.x,dz=z-r.z;
    const lateral=c*dx+s*dz,station=s*dx-c*dz;
    if(station< -15||station>r.length+15)continue;
    const side=Math.sign(r.taxi)*lateral;
    if(side>=67&&side<=143&&Math.abs(station-operationsCenter(r)-55)<=189){
      surface=r.y-.08;break;
    }
    if(side< -47||side>75)continue;
    if(Math.abs(lateral)<r.width/2+3)return r.y;
    if(Math.abs(lateral-r.taxi)<12&&station>=44&&station<=r.length-44)return r.y;
    if(side>0&&side<Math.abs(r.taxi)+12&&exits(r).some(t=>Math.abs(t-station)<12))return r.y-.01;
    surface=r.y-.32;break;
  }
  for(const l of links){
    const dx=l.endX-l.x,dz=l.endZ-l.z,sq=dx*dx+dz*dz;
    const t=((x-l.x)*dx+(z-l.z)*dz)/sq;
    if(t>=0&&t<=1&&Math.abs((x-l.x)*dz-(z-l.z)*dx)<=l.width/2*Math.sqrt(sq))
      return Math.max(surface??l.y,l.y+(l.strip.y-l.y)*t);
  }
  return surface;
}
