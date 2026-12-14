import * as T from "three/webgpu";
import {VenueKit,random,borrowVenueLights} from "./venue-kit";
import {raceStarts,type RaceStart} from "./circuits";
import {CastPerson,civilianId} from "../client/cast-person";
import {createShowCars,showDeck} from "./race-showcars";
import {raceStarter} from "../client/race-starter";
import type {Race} from "../drive/race";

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
  showDeck(k,race);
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
  // Two Posto Onda shops house fictional Banco Arara branches. Reuse
  // the shop walls and colliders, with a teller window facing the forecourt.
  if(race.id==="aterro"||race.id==="atlantica"){
    k.box(0x134b55,sx,2.1,.57,5.36,3.55,.2,"paint");
    k.box(0x95b7ac,sx,1.74,.695,4.72,1.85,.08,"glass");
    for(const i of [-1,0,1])k.box(GOLD,sx+i*2.3,1.74,.76,.075,1.98,.09,"metal");
    k.box(CREAM,sx,.83,.77,4.9,.14,.35);
    k.box(0x0d343f,sx,3.12,.82,5.55,.88,.48,"paint");
    k.label("BANCO ARARA",sx,3.12,1.08,5.37,.82,"#104853","#ffdf77",true);
    k.box(0xffd87b,sx,2.66,.97,4.92,.04,.1,"light");
  }
  // Price totem beside the road, facing the cars lining up
  const tx=out*(half+3.2);
  k.part("column","metal",0x8d9393,tx,3,-15,.34,6,.34);k.block(tx,-15,.34,.34);
  k.label("POSTO ONDA",tx,6.6,-14.8,3.4,1,"#1f8f8a","#fff6d8");
  k.label("LARGADA · "+race.name.toUpperCase(),tx,5.5,-14.8,3.4,.8,"#f2b632","#16171a");
  // Sound stage: truss, speaker stacks and a booth, behind the pumps
  const stage=cx+out*2;
  k.box(0x2b2c2f,stage,.35,9.5,9,.7,5);k.block(stage,9.5,9,5);k.floor(stage,9.5,9,5,.7);
  k.box(GOLD,stage,.58,6.98,8.95,.06,.04,"light");
  for(const x of [stage-4.3,stage+4.3]){
    k.beam(0x9a9fa0,[x,.7,7.2],[x,5.6,7.2],.09);k.beam(0x9a9fa0,[x,.7,11.8],[x,5.6,11.8],.09);
    const stack=x+(x<stage?-1.9:1.9);
    for(let i=0;i<3;i++){
      const y=.6+i*1.2;
      k.box(DARK,stack,y,8.6,1.3,1.15,1.1,"paint");
      k.part("column","metal",0x818999,stack,y,8.04,.91,.05,.91,Math.PI/2);
      k.part("column","paint",0x0c0d10,stack,y,8,.8,.06,.8,Math.PI/2);
      k.part("column","metal",0x323643,stack,y,7.96,.35,.04,.35,Math.PI/2);
    }
    k.block(stack,8.6,1.3,1.1);
  }
  k.beam(0x9a9fa0,[stage-4.3,5.6,7.2],[stage+4.3,5.6,7.2],.09);k.beam(0x9a9fa0,[stage-4.3,5.6,11.8],[stage+4.3,5.6,11.8],.09);
  for(let i=0;i<7;i++)k.box([0xff5fa2,0x59d6ff,0xffe07a][i%3],stage-3.6+i*1.2,5.35,7.2,.42,.3,.42,"light");
  k.box(0x3a3b3f,stage,1.25,8.2,3,.9,.9,"paint");
  k.box(0x191820,stage,1.72,8.2,2.35,.08,.77,"metal");
  for(const side of [-1,1])k.part("column","metal",0x6a6b70,stage+side*.73,1.78,8.2,.54,.055,.54);
  for(let i=0;i<13;i++){
    const h=.15+.48*Math.sin(i*1.13)**2;
    k.box(GOLD,stage+(i-6)*.19,.91+h/2,7.736,.11,h,.03,"light");
  }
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
  for(const x of [-half*.6,0,half*.6])k.box(CREAM,x,5.95,.02,1.15,.09,.42,"light");
  const squares=checker();squares.wrapS=T.RepeatWrapping;squares.repeat.x=Math.max(1,Math.round(half/3.2));
  k.custom(new T.PlaneGeometry(2*half+2.4,.74),new T.MeshBasicMaterial({map:squares}),0,6.45,.27);
  k.custom(new T.PlaneGeometry(2*half,1.6).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:squares,roughness:.8}),0,.03,0);
  for(const x of [-half*.6,0,half*.6])k.box(0xff4b3e,x,6.9,.3,.5,.18,.12,"light");
  // Grid slots on the road behind the line, for whoever lines the cars up
  for(let i=0;i<4;i++)k.anchor("race.grid."+i,(i%2?-1:1)*half*.45,0,5+7.5*Math.floor(i/2));
}

/** Start venues for every circuit, with a takeover crowd at whichever one the player is near: knots of people
 *  facing the stage and the line, a few of them grooving, and a row of tuned cars facing the road. */
export function createRaceVenues(){
  const group=new T.Group();group.name="Race start venues";
  const venues=raceStarts.map(race=>{
    const kit=new VenueKit();kit.group.name="Race start · "+race.name;
    build(kit,race);
    const venue=kit.finish({x:race.x,y:race.y,z:race.z,yaw:Math.atan2(-race.fx,-race.fz)});
    venue.group.visible=false;group.add(venue.group);
    return {race,venue};
  });
  const display=createShowCars(venues);
  type Crowd={people:CastPerson[];at:RaceStart};
  let crowd:Crowd|undefined;
  let meet:RaceStart|undefined,starter:ReturnType<typeof raceStarter>|undefined;
  let wash:ReturnType<typeof borrowVenueLights>|undefined;
  function gather(race:RaceStart){
    const made:Crowd={people:[],at:race};crowd=made;
    const seed=Math.abs(Math.round(race.x+race.z)),rnd=random(seed+13),yaw=Math.atan2(-race.fx,-race.fz);
    const guests=["city-motoboy","beach-volley","city-boteco","local-flanelinha","beach-lifeguard","city-busdriver",
      "city-student","beach-altinha","city-office","beach-tourist","local-arpoador-uncle","local-biscoito"];
    function guest(id:string,offset:number,lz:number,face:number,dance:boolean){
      const lx=race.side*(race.half+offset),x=race.x-race.fz*lx-race.fx*lz,z=race.z+race.fx*lx-race.fz*lz;
      const person=new CastPerson(id,"spectator",group,made.people.length+1);
      person.crowdLod=true;
      if(dance)person.pose="dance";else person.gesture="clap";
      person.root.position.set(x,venueHeight(race,x,z),z);
      person.root.rotation.y=yaw+face+(rnd()-.5)*.49;
      made.people.push(person);
    }
    // Frame the grid from the kerb, leaving a gap for the flag and the side-job contact.
    const road=-race.side*Math.PI/2;
    [-8.8,-7.1,-5.9,-3.9,1.2,3.4,5.9,7.8].forEach((z,i)=>{
      const outfit=i===2?1:i===5?2:i===7?3:0;
      guest(outfit?civilianId(seed+outfit,"bikini"):guests[i],2.54+rnd()*.59,z,road,i%3!==0);
    });
    // Dancers gather in front of the stage and along its road-facing edge,
    // well clear of the speaker stacks and the display cars.
    for(let i=0;i<15;i++){
      const offset=i<10?12.6+(i%5)*2.9:8.2+(i%2)*2.4;
      const z=i<10?2.2+Math.floor(i/5)*2.4:7.9+(i-10)*1.37;
      guest(guests[(seed+i)%guests.length],offset+rnd()*.8,z+rnd()*.55,i<10?0:-road,i%4!==0);
    }
    guest("city-motoboy",20,9.12,Math.PI,true);
    guest(civilianId(seed+4,"bikini"),17.1,8.24,Math.PI*1.2,true);
    guest("beach-volley",22.9,8.44,Math.PI,true);
  }
  function setMeet(next?:RaceStart){
    if(next===meet)return;
    starter?.dispose();wash?.release();
    starter=wash=undefined;meet=next;
    if(!next)return;
    starter=raceStarter(group,next);
    // Keep the shader light count fixed. Borrow the first two venue lamps
    // while the player is outside, leaving the station task lamp available.
    if(group.parent){
      const at=(x:number,y:number,z:number)=>({x:next.x-next.fz*x*next.side-next.fx*z,
        y:next.y+y,z:next.z+next.fx*x*next.side-next.fz*z});
      wash=borrowVenueLights(group.parent,[
        [at(next.half*.61,5.86,1.4),0xffe2b7,51,16],
        [at(next.half+14.2,4.95,6.1),0xff589a,45,17],
      ]);
    }
  }
  function venueHeight(race:RaceStart,x:number,z:number){
    for(const {race:other,venue} of venues)if(other===race){return venue.heightAt(x,z)??race.pad.y+.06;}
    return race.pad.y+.06;
  }
  function scatter(){setMeet();crowd?.people.forEach(p=>p.adopted||p.dispose());crowd=undefined;}
  return {
    group,
    update(dt:number,x:number,z:number,race?:Race,open=true){
      let near:RaceStart|undefined;
      for(const {race,venue} of venues){
        const d=Math.hypot(x-race.x,z-race.z);venue.group.visible=d<1100;
        if(d<(crowd?.at===race?340:280))near=race;
      }
      if(crowd && crowd.at!==near)scatter();
      if(near && !crowd)gather(near);
      if(crowd)for(const p of crowd.people)if(p.adopted&&p.gesture==="clap")p.gesture=undefined;
      setMeet(open&&near&&Math.hypot(x-near.x,z-near.z)<(near===meet?94:75)?near:undefined);
      if(starter&&meet){
        const gate=race?.gates[0];
        starter.update(dt,gate&&Math.hypot(gate.x-meet.x,gate.z-meet.z)<40?race:undefined,wash?.lamps[0]);
      }
    },
    blocks:(x:number,z:number,r:number)=>display.blocks(x,z,r)||venues.some(({race,venue})=>Math.hypot(x-race.x,z-race.z)<60 && venue.blocks(x,z,r)),
    /** Height of a venue's forecourt or floor under a point, where there is one. */
    heightAt:(x:number,z:number)=>{
      for(const {race,venue} of venues)if(Math.hypot(x-race.x,z-race.z)<60){const h=venue.heightAt(x,z);if(h!==undefined)return h;}
      return undefined;
    },
    /** The meet within earshot. Distant crowds can remain visible on approach. */
    nearVenue:()=>meet,
    /** Parked party cars placed so far, for checks. */
    parkedCount:()=>display.parkedCars.length, parkedCars:display.parkedCars,
    /** Where the near venue's crowd stands, for checks: position, feet and the way they face. */
    stats:()=>({at:crowd?.at.id,cast:crowd?.people.map(p=>p.id)??[],people:crowd?.people.map(p=>({
      x:+p.root.position.x.toFixed(1),y:+p.root.position.y.toFixed(2),z:+p.root.position.z.toFixed(1),yaw:+p.root.rotation.y.toFixed(2)}))??[],
      pelvis:crowd?.people.filter(p=>p.pose==="dance" && p.actor).slice(0,4).map(p=>p.actor!.bone("hips")!.position.y)??[]}),
    dispose(){display.dispose();scatter();venues.forEach(v=>v.venue.dispose());group.removeFromParent();},
  };
}
