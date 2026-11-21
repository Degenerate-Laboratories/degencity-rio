import packed from "./data/boulevard-islands.json";

export interface BoulevardBed {x:number;z:number;dx:number;dz:number;half:number;radius:number;seed:number}
export const boulevardBeds:BoulevardBed[] = packed.map(([x,z,dx,dz,half,radius,seed])=>({x,z,dx,dz,half,radius,seed}));

// Include adjacent buckets so an actor cannot enter the end cap through a cell edge.
const nearby=new Map<string,BoulevardBed[]>();
for(const bed of boulevardBeds){
  const reach=bed.half+bed.radius+5;
  for(let i=Math.floor((bed.x-reach)/48);i<=Math.floor((bed.x+reach)/48);i++){
    for(let j=Math.floor((bed.z-reach)/48);j<=Math.floor((bed.z+reach)/48);j++){
      const key=i+","+j,rows=nearby.get(key)??[];rows.push(bed);nearby.set(key,rows);
    }
  }
}
export function blocksBoulevardBed(x:number,z:number,radius:number){
  const rows=nearby.get(Math.floor(x/48)+","+Math.floor(z/48));
  if(!rows)return false;
  return rows.some(b=>{
    const dx=x-b.x,dz=z-b.z;
    const along=Math.max(-b.half,Math.min(b.half,dx*b.dx+dz*b.dz));
    return (dx-along*b.dx)**2+(dz-along*b.dz)**2<(b.radius+radius)**2;
  });
}

/** A bed is a planted island 0.18 m above the road. A car hops onto it; only the tree in its middle is solid. */
export const bedHeight=.18;
export function inBoulevardBed(x:number,z:number){return blocksBoulevardBed(x,z,0);}
export function blocksBedTree(x:number,z:number,radius:number){
  return nearby.get(Math.floor(x/48)+","+Math.floor(z/48))?.some(b=>(x-b.x)**2+(z-b.z)**2<(.3+radius)**2)??false;
}
