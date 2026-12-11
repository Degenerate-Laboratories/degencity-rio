import * as T from "three/webgpu";
import {garageLocal,marinaGarage as plan} from "./marina-garage-plan";
import {VenueKit} from "./venue-kit";

export function createMarinaGarage(offset:{x:number;y:number;z:number}){
  const k=new VenueKit(),front=-plan.d/2,side=plan.w/2,rear=plan.d/2;
  const base=0x9b9e91,metal=0x455557,trim=0x525750,concrete=0x858278;
  k.group.name="Oficina · Marina da Glória";
  k.floor(0,0,plan.w,plan.d,0);
  k.floor(0,front-.7,plan.doorWidth,1.4,(_x,z)=>Math.min(0,(z-front)*.17));
  k.box(concrete,0,-.09,0,plan.w,.18,plan.d);
  k.part("box","mineral",concrete,0,-.18,front-.69,plan.doorWidth,.125,1.41,.168);
  for(const x of [-side+.10,side-.10]){
    k.wall(base,x,1.62,0,.2,3.24,plan.d);
    k.box(trim,x,.16,0,.23,.32,plan.d);
    k.box(0xd5c9ab,x,1.08,0,.206,.055,plan.d);
  }
  k.wall(base,0,1.62,rear-.1,plan.w,3.24,.2);
  const post=(plan.w-plan.doorWidth)/2;
  const header=plan.height-plan.doorHeight;
  for(const x of [-(side-post/2),side-post/2]){
    k.wall(base,x,1.62,front+.10,post,3.24,.20);
    k.box(metal,Math.sign(x)*(plan.doorWidth/2+.045),1.38,front+.06,.082,2.76,.14,"metal");
    k.part("column","paint",0xc39137,x,.47,front-.47,.16,.94,.16);
    k.part("column","paint",trim,x,.65,front-.47,.17,.12,.17);
  }
  k.box(base,0,plan.doorHeight+header/2,front+.10,plan.doorWidth,header,.20);
  k.box(metal,0,plan.doorHeight+.12,front+.29,plan.doorWidth+.17,.26,.39,"metal");
  k.box(0x676b65,0,plan.height-.09,0,plan.w+.24,.18,plan.d+.32,"metal");
  k.label("OFICINA",0,3.02,front-.021,2.5,.29,"#4b5753","#e4d8b8").rotation.y=Math.PI;
  const shutter=new T.InstancedMesh(new T.BoxGeometry(1,.088,.072),new T.MeshStandardMaterial({color:metal,metalness:.35,roughness:.56}),30);
  shutter.frustumCulled=false;
  shutter.name="Rolling steel shutter";
  k.group.add(shutter);
  let opening=0;
  const slat=new T.Object3D();
  function renderDoor(open:number){
    opening=open;
    for(let i=0;i<shutter.count;i++){
      const y=(i+.5)*plan.doorHeight/shutter.count+opening*plan.doorHeight;
      slat.position.set(0,y,front+.14);slat.scale.set(plan.doorWidth,y>plan.doorHeight?0:1,1);
      slat.updateMatrix();shutter.setMatrixAt(i,slat.matrix);
    }
    shutter.instanceMatrix.needsUpdate=true;
  }
  renderDoor(0);
  for(const z of [-3,2.4]){
    k.box(0x616961,0,3.13,z,2.55,.13,.21,"metal");
    k.box(0xffebca,0,3.052,z,2.37,.035,.14,"light");
  }
  k.wall(0x56514a,-2.99,.54,2.7,.66,1.08,2.5,"paint");
  k.box(0x967b60,-2.95,1.12,2.7,.78,.085,2.63,"paint");
  for(const z of [1.93,2.32,2.71,3.1,3.49])k.box(0x928a71,-2.62,.65,z,.024,.066,.22,"metal");
  for(const x of [-2.95,2.82]){
    for(let i=0;i<3;i++)k.part("column","paint",0x373c3a,x,.14+i*.24,4.86,.72,.22,.72);
  }
  const shell=k.finish({x:plan.x-offset.x,y:plan.y-offset.y,z:plan.z-offset.z,yaw:plan.yaw});
  return {...shell,
    update(dt:number,open:boolean){
      const target=Number(open);
      if(opening!==target)renderDoor(target>opening?Math.min(target,opening+dt*.96):Math.max(target,opening-dt*.96));
    },
    blocks(x:number,z:number,r:number){
      if(shell.blocks(x,z,r))return true;
      const p=garageLocal(x+offset.x,z+offset.z);
      return opening<.96&&Math.abs(p.x)<plan.doorWidth/2+r&&Math.abs(p.z-front-.14)<.08+r;
    },
  };
}
