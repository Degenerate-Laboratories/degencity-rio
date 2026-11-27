import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {VenueKit,random} from "./venue-kit";
import {raceStarts,type RaceStart} from "./circuits";
import {CastPerson,civilianId} from "../client/cast-person";
import sedanUrl from "./traffic-assets/sedan.glb?url";

const TEAL=0x1f8f8a,GOLD=0xf2b632,CREAM=0xece7d8,DARK=0x1d1e20;
function checker(){
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=32;
  const c=canvas.getContext("2d")!;
  for(let i=0;i<16;i++)for(let j=0;j<2;j++){c.fillStyle=(i+j)%2?"#16171a":"#f1eee4";c.fillRect(i*16,j*16,16,16);}
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}

/** A fictional filling station taken over for a street race: forecourt, canopy and pumps, a sound stage strung
 * with lights, and a start gantry over the road. Local +x is the venue side of the road, -z the way the race runs. */
function build(k:VenueKit,race:RaceStart){
  const half=race.half,cx=race.side*(half+18),out=race.side;
  // Forecourt and pump islands
  k.box(0x4c4f52,cx,.02,0,32,.06,30);
  // The lot is level with the road while the ground under it falls away to the beach. Stand people and cars on the slab.
  k.floor(cx,0,32,30,.05);
  k.box(0x8f8b82,cx,.05,-6,13,.08,9);
  for(const x of [cx-3.4,cx+3.4]){
    k.box(0xb9b5aa,x,.14,-6,1.3,.2,5.6);k.block(x,-6,1.3,5.6);
    for(const z of [-7.6,-4.4]){
      k.box(CREAM,x,1.05,z,.78,1.7,.5,"paint");k.box(TEAL,x,1.72,z,.82,.34,.54,"paint");k.box(0x20262a,x,1.2,z+.26,.5,.4,.02,"glass");
    }
  }
  // Canopy: four columns, a deep fascia in the station colours, light panels underneath
  for(const x of [cx-7,cx+7])for(const z of [-9.4,-2.6]){k.part("column","metal",0xd9d6cc,x,2.7,z,.5,5.4,.5);k.block(x,z,.5,.5);}
  k.box(CREAM,cx,5.75,-6,18,.7,10.4,"paint");
  k.box(TEAL,cx,5.75,-6,18.16,.34,10.56,"paint");k.box(GOLD,cx,5.44,-6,18.12,.1,10.52,"paint");
  for(const x of [cx-5,cx,cx+5])for(const z of [-8,-4])k.box(0xfff3d6,x,5.37,z,2.6,.05,1.1,"light");
  k.label("POSTO ONDA",cx,5.76,-.7,7.4,.56,"#1f8f8a","#fff6d8");
  // Shop at the back of the lot
  const sx=cx+out*12.6;
  k.wall(CREAM,sx,1.9,-6,5.4,3.8,13);k.box(TEAL,sx,3.95,-6,5.7,.34,13.3,"paint");
  k.box(0x8fc7c0,sx-out*2.72,1.6,-6,.06,2.5,11.4,"glass");k.box(0xfff3d6,sx-out*2.6,3.3,-6,.08,.12,11.4,"light");
  // Price totem beside the road, facing the cars lining up
  const tx=out*(half+3.2);
  k.part("column","metal",0x8d9393,tx,3,-15,.34,6,.34);k.block(tx,-15,.34,.34);
  k.label("POSTO ONDA",tx,6.6,-14.8,3.4,1,"#1f8f8a","#fff6d8");
  k.label("LARGADA · "+race.name.toUpperCase(),tx,5.5,-14.8,3.4,.8,"#f2b632","#16171a");
  // Sound stage: truss, speaker stacks and a booth, behind the pumps
  const stage=cx+out*2;
  k.box(0x2b2c2f,stage,.35,9.5,9,.7,5);k.block(stage,9.5,9,5);
  for(const x of [stage-4.3,stage+4.3]){
    k.beam(0x9a9fa0,[x,.7,7.2],[x,5.6,7.2],.09);k.beam(0x9a9fa0,[x,.7,11.8],[x,5.6,11.8],.09);
    for(let i=0;i<3;i++)k.box(DARK,x+(x<stage?-1.9:1.9),.6+i*1.2,8.6,1.3,1.15,1.1,"paint");
    k.block(x+(x<stage?-1.9:1.9),8.6,1.3,1.1);
  }
  k.beam(0x9a9fa0,[stage-4.3,5.6,7.2],[stage+4.3,5.6,7.2],.09);k.beam(0x9a9fa0,[stage-4.3,5.6,11.8],[stage+4.3,5.6,11.8],.09);
  for(let i=0;i<7;i++)k.box([0xff5fa2,0x59d6ff,0xffe07a][i%3],stage-3.6+i*1.2,5.35,7.2,.42,.3,.42,"light");
  k.box(0x3a3b3f,stage,1.25,8.2,3,.9,.9,"paint");
  // Festoon lights from pole to pole round the lot
  const poles:[number,number][]=[[cx-14,14.5],[cx,14.5],[cx+14,14.5],[cx+14,2],[cx-14,2]];
  for(const [x,z] of poles){k.part("column","metal",0x6f7576,x,2.6,z,.16,5.2,.16);k.block(x,z,.2,.2);}
  poles.forEach(([ax,az],i)=>{
    const [bx,bz]=poles[(i+1)%poles.length];
    for(let j=1;j<12;j++){const t=j/12;k.part("ball","light",0xfff0c8,ax+(bx-ax)*t,5.1-1.3*Math.sin(Math.PI*t),az+(bz-az)*t,.22,.22,.22);}
  });
  // Start gantry and a chequered line across the carriageway
  for(const x of [-half-1.1,half+1.1]){k.part("column","metal",0x30343a,x,3.3,0,.4,6.6,.4);k.block(x,0,.4,.4);}
  k.box(0x30343a,0,6.45,0,2*half+2.6,.9,.5,"metal");
  const squares=checker();squares.wrapS=T.RepeatWrapping;squares.repeat.x=Math.max(1,Math.round(half/3.2));
  k.custom(new T.PlaneGeometry(2*half+2.4,.74),new T.MeshBasicMaterial({map:squares}),0,6.45,.27);
  k.custom(new T.PlaneGeometry(2*half,1.6).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:squares,roughness:.8}),0,.03,0);
  for(const x of [-half*.6,0,half*.6])k.box(0xff4b3e,x,6.9,.3,.5,.18,.12,"light");
  // Grid slots on the road behind the line, for whoever lines the cars up
  for(let i=0;i<4;i++)k.anchor("race.grid."+i,(i%2?-1:1)*half*.45,0,5+7.5*Math.floor(i/2));
}

/** Start venues for every circuit, with a takeover crowd at whichever one the player is near: knots of people
 *  facing the stage and the line, a few of them grooving, and a row of borrowed cars parked nose-in. */
export function createRaceVenues(){
  const group=new T.Group();group.name="Race start venues";
  const venues=raceStarts.map(race=>{
    const kit=new VenueKit();kit.group.name="Race start · "+race.name;
    build(kit,race);
    const venue=kit.finish({x:race.x,y:race.y,z:race.z,yaw:Math.atan2(-race.fx,-race.fz)});
    venue.group.visible=false;group.add(venue.group);
    return {race,venue};
  });
  // The park-up: one borrowed car per grid-free slot along the forecourt, cloned from the traffic sedan and
  // angled as if parked in a hurry. Loaded once; the venues show it while the player is near.
  let parked=0;
  const parkedCars:{x:number;y:number;z:number;yaw:number;paint:number;node:T.Object3D}[]=[];
  const paints=[0x8c1622,0x20262a,0xd9d3bf,0x1f8f8a,0x2b3a55];
  const carPlace=(race:RaceStart,venue:ReturnType<VenueKit["finish"]>)=>{
    const half=race.half,cx=race.side*(half+18),out=race.side;
    for(let i=0;i<5;i++){
      parked++;
      const car=source!.scene.clone(true);
      // The fleet bakes paintwork white so each car takes its own colour.
      car.traverse(node=>{
        const mesh=node as T.Mesh;if(!mesh.isMesh)return;
        const tint=(m:T.Material):T.Material=>{
          if(!m.name.startsWith("paint_"))return m;
          let painted=shirts.get(m);
          if(!painted){const c=(m as T.MeshStandardMaterial).clone();c.color.setHex(paints[i%paints.length]);shirts.set(m,painted=c);}
          return painted;
        };
        mesh.material=Array.isArray(mesh.material)?mesh.material.map(tint):tint(mesh.material);
      });
      const lx=cx-out*(6.2+(i%3)*3.4),lz=-10.5+i*3.15+((i*7)%3)*.5;
      const yaw=Math.atan2(-race.fx,-race.fz)+out*(Math.PI/2+((i%2)?.22:-.13));
      const local=new T.Object3D();local.position.set(lx,0,lz);local.rotation.y=yaw;
      car.position.set(0,.02,0);local.add(car);venue.group.add(local);
      const centre=local.getWorldPosition(new T.Vector3());
      const nose=new T.Vector3(0,0,1).transformDirection(local.matrixWorld);
      parkedCars.push({...centre,yaw:Math.atan2(nose.x,-nose.z),paint:paints[i%paints.length],node:local});
    }
  };
  const shirts=new Map<T.Material,T.Material>();
  let source:Awaited<ReturnType<typeof loadSedan>>|undefined;
  function loadSedan(){return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(sedanUrl);}
  void loadSedan().then(loaded=>{source=loaded;for(const {race,venue} of venues)carPlace(race,venue);}).catch(()=>{});
  type Crowd={people:CastPerson[];at:RaceStart};
  let crowd:Crowd|undefined;
  function gather(race:RaceStart){
    const made:Crowd={people:[],at:race};crowd=made;
      const rnd=random(race.name.length*977+13),yaw=Math.atan2(-race.fx,-race.fz),c=Math.cos(yaw),s=Math.sin(yaw);
      for(let i=0;i<26;i++){
        // Knots of four round the stage, a few along the road watching the line, and every third one dancing.
        const knot=i<18,road=!knot;
        const kx=knot?(i%6)*3.4-8.5:0,kz=knot?2+Math.floor(i/6)*2.2:0;
        const lx=road?race.side*(race.half+2.4+rnd()*1.4):race.side*(race.half+11+rnd()*13)+kx*.5;
        const lz=road?-9+i*.9+rnd():4+kz+rnd()*1.6;
        const person=new CastPerson(civilianId(i+race.name.length*3),"spectator",group,i);
        person.pose=i%3?"dance":"idle";
        // Feet on the venue's own floor where it has one, so nobody stands in it or under it.
        const x=race.x+c*lx+s*lz,z=race.z-s*lx+c*lz;
        person.root.position.set(x,venueHeight(race,x,z),z);
        // Faces: the watchers face the stage or the line, the knots face each other, nobody a clean rank.
        person.root.rotation.y=road?yaw-race.side*Math.PI/2+(rnd()-.5)*.9:yaw+Math.PI+(rnd()-.5)*(knot?2.2:.7);
        made.people.push(person);
      }
  }
  function venueHeight(race:RaceStart,x:number,z:number){
    for(const {race:other,venue} of venues)if(other===race){return venue.heightAt(x,z)??race.pad.y+.06;}
    return race.pad.y+.06;
  }
  function scatter(){crowd?.people.forEach(p=>p.adopted||p.dispose());crowd=undefined;}
  return {
    group,
    update(dt:number,x:number,z:number){
      let near:RaceStart|undefined;
      for(const {race,venue} of venues){
        const d=Math.hypot(x-race.x,z-race.z);venue.group.visible=d<1100;
        if(d<(crowd?.at===race?340:280))near=race;
      }
      if(crowd && crowd.at!==near)scatter();
      if(near && !crowd)gather(near);
    },
    blocks:(x:number,z:number,r:number)=>venues.some(({race,venue})=>Math.hypot(x-race.x,z-race.z)<60 && venue.blocks(x,z,r)),
    /** Height of a venue's forecourt or floor under a point, where there is one. */
    heightAt:(x:number,z:number)=>{
      for(const {race,venue} of venues)if(Math.hypot(x-race.x,z-race.z)<60){const h=venue.heightAt(x,z);if(h!==undefined)return h;}
      return undefined;
    },
    /** The race start the crowd is gathered at, or nothing. The party soundsystem plays from here. */
    nearVenue:()=>crowd?.at,
    /** Parked party cars placed so far, for checks. */
    parkedCount:()=>parked, parkedCars,
    /** Where the near venue's crowd stands, for checks: position, feet and the way they face. */
    stats:()=>({at:crowd?.at.id,cast:crowd?.people.map(p=>p.id)??[],people:crowd?.people.map(p=>({
      x:+p.root.position.x.toFixed(1),y:+p.root.position.y.toFixed(2),z:+p.root.position.z.toFixed(1),yaw:+p.root.rotation.y.toFixed(2)}))??[],
      pelvis:crowd?.people.filter(p=>p.pose==="dance" && p.actor).slice(0,4).map(p=>p.actor!.bone("hips")!.position.y)??[]}),
    dispose(){scatter();venues.forEach(v=>v.venue.dispose());group.removeFromParent();},
  };
}
