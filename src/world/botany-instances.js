import {VegInstances} from '../../vendor/coast/world/vegetation/InstanceLOD.js';
import {UNDERSTORY} from '../../vendor/coast/world/vegetation/PlantGeometry.js';

export function botanicalSeed(id){let h=2166136261;for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);return (h>>>0)/4294967296;}

/** Encode each immutable geographic cell once. Native record values and matrix
 * construction stay identical when another resident cell is admitted. */
export function prepareBotanicalCell(plants){
 const palms=[],crowns=[],under=[];
 for(const p of plants){
  const seed=botanicalSeed(p.id),base={x:p.x,y:p.y,z:p.z,yaw:p.yaw,seed};
  if(p.species==='palm'){const s=p.scale??p.crownRadius/5;palms.push({...base,s,H:p.stemHeight??p.height-1.4*s,la:p.yaw,l:.08+seed*.15});}
  else if(['canopy','subcanopy','sapling','thicket'].includes(p.species)){
   const bush=p.species==='thicket',radius=bush?1.55:5.6,s=p.crownRadius/radius,sy=p.height/((bush?1.6:12.5)*s);
   crowns.push({...base,s,sy:bush?-sy:sy,H:p.height,la:p.yaw,l:bush?-sy:sy,qr:(bush?45:65)+14});
  }else if(p.species!=='tussock'){
   const kind=p.species==='fern'?UNDERSTORY.FERN:p.species==='young-palm'?UNDERSTORY.YOUNG:UNDERSTORY.BANANA,s=p.scale??p.height/(kind===UNDERSTORY.FERN?1.1:4),H=kind===UNDERSTORY.FERN?.05:kind===UNDERSTORY.YOUNG?.35*s:1.8*s*(.8+seed*.5);
   under.push({...base,s,H,la:p.yaw,l:.03,seed:kind+seed*.999,qr:kind===UNDERSTORY.FERN?66:150});
  }
 }
 return Object.fromEntries(Object.entries({palms,crowns,under}).map(([key,records])=>{
  const inst=new VegInstances(records);inst.packed=new Float32Array(inst.count*8);inst.bounds=[Infinity,Infinity,-Infinity,-Infinity];
  for(let i=0;i<inst.count;i++){for(let j=0;j<4;j++){inst.packed[i*8+j]=inst.iPos[i*4+j];inst.packed[i*8+j+4]=inst.iDat[i*4+j];}const b=inst.bounds;b[0]=Math.min(b[0],inst.px[i]);b[1]=Math.min(b[1],inst.pz[i]);b[2]=Math.max(b[2],inst.px[i]);b[3]=Math.max(b[3],inst.pz[i]);}
  return [key,inst];
 }));
}

const sizes={px:1,py:1,pz:1,height:1,qr2:1,matrices:16,iPos:4,iDat:4,packed:8};
/** Cell-resident instances: each prepared cell keeps its own 32 m lookup grid. Results
 * match one merged grid (cells in row order, prepared cells in list order within a cell). */
class MergedInstances extends VegInstances{
 queryNear(x,z,radius,out,y=null){
  const cs=this.cellSize,i0=Math.floor((x-radius)/cs),i1=Math.floor((x+radius)/cs),j0=Math.floor((z-radius)/cs),j1=Math.floor((z+radius)/cs),r2=radius*radius,{chunks,starts,px,py,pz,qr2,height}=this,near=this.near;
  let n=0,c=0;for(let k=0;k<chunks.length;k++){const b=chunks[k].bounds;if(b[0]<(i1+1)*cs&&b[2]>=i0*cs&&b[1]<(j1+1)*cs&&b[3]>=j0*cs)near[n++]=k;}
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   const key=this._key(i,j);
   for(let m=0;m<n;m++){
    const k=near[m],a=chunks[k].cells.get(key);if(!a)continue;const o=starts[k];
    for(let q=0;q<a.length;q++){const id=a[q]+o,dx=px[id]-x,dz=pz[id]-z,dy=y===null?0:Math.max(0,y-py[id]-height[id]);if(dx*dx+dz*dz+dy*dy<(qr2[id]||r2)&&c<out.length)out[c++]=id;}
   }
  }
  return c;
 }
}

/** Concatenate prepared cell buffers; do not recalculate seeded attributes,
 * matrices or a per-tree spatial index for unchanged resident cells. With the
 * previous result, its storage is reused and an unchanged leading run of cells
 * is not copied again. */
export function mergeBotanicalInstances(chunks,previous=null){
 const inst=Object.create(MergedInstances.prototype),count=chunks.reduce((n,c)=>n+c.count,0),starts=new Int32Array(chunks.length);
 let store=previous?.store,keep=0;
 if(store?.capacity>=count){const old=previous.chunks;while(keep<chunks.length&&keep<old.length&&chunks[keep]===old[keep])keep++;}
 else{store={capacity:2**Math.ceil(Math.log2(Math.max(1100,count)))};for(const [key,size]of Object.entries(sizes))store[key]=new Float32Array(store.capacity*size);}
 for(let k=1;k<chunks.length;k++)starts[k]=starts[k-1]+chunks[k-1].count;
 for(let k=keep;k<chunks.length;k++)for(const [key,size]of Object.entries(sizes))store[key].set(chunks[k][key],starts[k]*size);
 for(const [key,size]of Object.entries(sizes))inst[key]=store[key].subarray(0,count*size);
 Object.assign(inst,{count,cellSize:32,store,chunks,starts,near:new Int32Array(chunks.length)});
 return inst;
}
