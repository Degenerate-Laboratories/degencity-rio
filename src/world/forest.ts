import {exposedOutcrop} from "./babilonia-rock";
import {underSurveyedRoof,settledBabilonia} from "./babilonia";
import * as T from "three/webgpu";
import canopyFile from "./data/regional-canopy.bin?url";
import hillsideTrees from "./data/hillside-trees.json";
import streetTrees from "./data/street-trees.json";
import {walkLevel} from "./street-plan";
import {region,segmentProjection} from "./regional";
import {clearings,getDistrict} from "./geography";
import {createBotany,type Plant} from "./botany";
import {botanyReach} from "./forest-crown";

// Dense forest and street trees through the WaterPro v2 botanical renderer. Woodland seeds say where forest
// stands; this plans individual trees 4.6 m apart inside it, one 256 m cell at a time around the camera.
const CELL=256,STEP=4.6,REACH=1500,GRID=32;
const mix=(seed:number,k:number)=>{let h=(seed^Math.imul(k+1,0x9e3779b1))>>>0;h=Math.imul(h^h>>>16,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35);return ((h^h>>>16)>>>0)/4294967296;};

let active:ReturnType<typeof createForest>|undefined;
/** Trees a streamed district owns (street trees, palms). Null withdraws them. False when the botanical renderer is off. */
export function districtPlants(key:string,plants:Plant[]|null){active?.setExtra(key,plants);return !!active;}
export const forestActive=()=>!!active;

export function createForest(scene:T.Scene,renderer:T.WebGPURenderer,reach=REACH){
  const group=new T.Group();group.name="Botanical forest and street trees";scene.add(group);
  const botany=createBotany(group,renderer),ctrl=new AbortController();
  // Woodland seeds on a 32 m grid: x, z, radius², ground height.
  const seeds=new Map<string,number[]>(),woodedCells=new Set<string>();
  function seed(x:number,z:number,r:number,y:number){
    const key=Math.floor(x/GRID)+","+Math.floor(z/GRID);let cell=seeds.get(key);if(!cell)seeds.set(key,cell=[]);cell.push(x,z,r*r,y);
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)woodedCells.add(Math.floor((x+i*r)/CELL)+","+Math.floor((z+j*r)/CELL));
  }
  /** Ground height of the woodland covering this point, or NaN outside woodland. */
  function wooded(x:number,z:number){
    const i0=Math.floor((x-14)/GRID),i1=Math.floor((x+14)/GRID),j0=Math.floor((z-14)/GRID),j1=Math.floor((z+14)/GRID);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
      const cell=seeds.get(i+","+j);if(!cell)continue;
      for(let k=0;k<cell.length;k+=4)if((cell[k]-x)**2+(cell[k+1]-z)**2<cell[k+2])return cell[k+3];
    }
    return NaN;
  }
  function blocked(x:number,z:number,radius:number){
    if(exposedOutcrop(x,z)||settledBabilonia(x,z)||underSurveyedRoof(x,z)||region.isOcean(x,z)||clearings.some(c=>Math.hypot(x-c.x,z-c.z)<c.r+radius*.6))return true;
    if(region.segmentsAt(x,z).some(s=>segmentProjection(x,z,s).d2<(s.road.width*.5+Math.min(6,radius*.6)+1.5)**2))return true;
    const id=region.districtAt(x,z);if(!id)return false;
    // Inside a detailed district the trunk also stays clear of its buildings, lanes and reserved ground.
    const o=region.offset(id),d=getDistrict(id),lx=x-o.x,lz=z-o.z,near=d.nearestRoad(lx,lz);
    return !d.canMove(lx,lz,1,false,true) || d.isReserved(lx,lz) || (!!near.road && near.distance<near.road.width*.5+2);
  }
  function* plan(ix:number,iz:number):Generator<void,Plant[]>{
    const x0=ix*CELL,z0=iz*CELL,x1=x0+CELL,z1=z0+CELL,plants:Plant[]=[];
    for(let gz=Math.floor(z0/STEP);gz<Math.ceil(z1/STEP);gz++){
      for(let gx=Math.floor(x0/STEP);gx<Math.ceil(x1/STEP);gx++){
        const s=(Math.imul(gx,73856093)^Math.imul(gz,19349663))>>>0,x=(gx+.2+mix(s,0)*.6)*STEP,z=(gz+.2+mix(s,1)*.6)*STEP;
        if(x<x0||x>=x1||z<z0||z>=z1||mix(s,2)>.9)continue;
        const ground=wooded(x,z);if(Number.isNaN(ground))continue;
        // Proportions of the source forest: overlapping 8 to 18 m trees with a subcanopy and occasional emergents.
        const sub=mix(s,4)>=.72,scale=(sub?.55+mix(s,5)*.2:.8+mix(s,5)*.5)*(mix(s,10)<.08?1.3:1),sy=.78+mix(s,11)*.34+(mix(s,12)<.1?.25:0);
        if(blocked(x,z,5.6*scale))continue;
        plants.push({id:"forest:"+gx+":"+gz,species:sub?"subcanopy":"canopy",x,y:region.inside(x,z)?region.terrainHeight(x,z):ground,z,
          yaw:mix(s,8)*Math.PI*2,scale,height:12.5*scale*sy,crownRadius:5.6*scale});
      }
      yield;
    }
    return plants;
  }
  const cells=new Map<string,Plant[]|null>(),extras=new Map<string,Plant[]>();
  let wanted:{key:string;x:number;z:number}[]=[],home="",job:{key:string;steps:Generator<void,Plant[]>}|null=null;
  let changes=0,frame=0,published=-Infinity,ready=false;
  void (async()=>{
    const response=await fetch(canopyFile,{signal:ctrl.signal});
    if(!response.ok)throw new Error("Missing regional canopy");
    const source=new Int16Array(await response.arrayBuffer());
    for(let i=0;i<source.length;i+=3)seed(source[i],source[i+2],13,source[i+1]);
    // The favela's surrounding forest comes from the aerial photo (cityscan/trees.py), in district coordinates.
    const o=region.offset("hillside");
    for(const [x,z,r] of hillsideTrees)seed(x+o.x,z+o.z,Math.max(8,r+2),0);
    // Street trees of the city outside the districts (tools/world/prepare-city-walks.mjs): 7 to 10 m, in pits at the kerb.
    // The trunk model tapers to a point at its foot, so it stands 0.45 m into its pit (street-deck.ts draws the pit).
    extras.set("city streets",(streetTrees as number[][]).flatMap(([east,south],i)=>{
      const x=east/10,z=south/10,r=mix(i,20),scale=.56+r*.22;
      if(region.grade.hood(x,z)||region.grade.mouth(x,z,10,true))return [];
      return [{id:"street:"+i,species:"canopy" as const,x,y:region.terrainHeight(x,z)+walkLevel-.45,z,yaw:mix(i,21)*Math.PI*2,scale,height:12.5*scale,crownRadius:5.6*scale*.8}];
    }));
    ready=true;home="";changes++;
  })().catch(e=>{if(!ctrl.signal.aborted)console.warn("Forest unavailable",e);});
  botanyReach.value=reach;
  return {group,
    setReach(value:number){if(reach===value)return;reach=value;botanyReach.value=value;home="";},
    setExtra(key:string,plants:Plant[]|null){if(plants?.length)extras.set(key,plants);else extras.delete(key);changes++;},
    update(camera:T.Camera,dt:number){
      frame++;
      const p=camera.position,cx=Math.floor(p.x/CELL),cz=Math.floor(p.z/CELL),here=cx+","+cz;
      if(ready && here!==home){
        home=here;wanted=[];const n=Math.ceil(reach/CELL);
        for(let z=cz-n;z<=cz+n;z++)for(let x=cx-n;x<=cx+n;x++)
          if(Math.hypot(x-cx,z-cz)*CELL<reach && woodedCells.has(x+","+z))wanted.push({key:x+","+z,x,z});
        wanted.sort((a,b)=>(a.x-cx)**2+(a.z-cz)**2-(b.x-cx)**2-(b.z-cz)**2);
        const keep=new Set(wanted.map(c=>c.key));
        for(const key of cells.keys())if(!keep.has(key)){if(cells.get(key))changes++;cells.delete(key);}
        job=null; // nearest cells first after a move
      }
      // Planning is sliced: a cell never has to finish inside one frame.
      const deadline=performance.now()+(cells.size?3:12);
      do{
        if(!job){const next=wanted.find(c=>!cells.has(c.key));if(!next)break;job={key:next.key,steps:plan(next.x,next.z)};}
        const step=job.steps.next();if(!step.done)continue;
        cells.set(job.key,step.value.length?step.value:null);
        if(step.value.length){botany.prepare(step.value);changes++;}
        job=null;
      }while(performance.now()<deadline);
      const pending=wanted.some(c=>!cells.has(c.key));
      // Publish cells in batches, so sliced planning does not become one full instance copy per cell.
      if(changes && (published===-Infinity || !pending || (changes>=8 && frame-published>=6))){
        botany.setCells([...cells.values()].filter((c):c is Plant[]=>!!c).concat([...extras.values()]));changes=0;published=frame;
      }
      botany.update(camera,dt);
    },
    get ready(){return botany.ready;},
    get stats(){return {...botany.stats,cells:cells.size,pending:wanted.filter(c=>!cells.has(c.key)).length};},
    dispose(){ctrl.abort();botanyReach.value=0;botany.dispose();group.removeFromParent();active=undefined;}
  };
}
/** Start the botanical forest for this session. Districts created afterwards hand it their trees. */
export function startForest(scene:T.Scene,renderer:T.WebGPURenderer,reach:number){return active=createForest(scene,renderer,reach);}
