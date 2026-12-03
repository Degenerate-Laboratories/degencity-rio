// The interiors used in the ending edits. All marks are stage-local and the camera faces -Z.
import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {VenueKit} from "../world/venue-kit";
import {plasticChair,fan,crate,wire} from "../client/casa-kit";
import {trafficModel} from "../world/traffic-model";
import type {BodyType} from "../world/traffic-fleet";
import couch from "../client/assets/home/settee.glb?url";
import street from "../world/assets/street/asphalt.webp?url";
import pavement from "../world/assets/street/calcada.webp?url";
import brick from "../world/assets/street/santa-hollow-brick.webp?url";
import tiles from "../world/assets/street/azulejos.webp?url";
import bays from "../world/assets/street/copa-bays.webp?url";
import stucco from "../world/assets/street/santa-turquoise.webp?url";
import concrete from "../world/assets/street/concrete.webp?url";
import shutter from "../world/assets/street/santa-shutter.webp?url";

export type RoomKind="street"|"courtyard"|"office"|"supper"|"rescue"|"home"|"cab"|"cell"|"booking";
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export async function endingRoom(kind:RoomKind) {
  const k=new VenueKit(), tasks:Promise<unknown>[]=[],release:(()=>void)[]=[];
  function surface(url:string,x:number,y:number,z:number,w:number,h:number,repeatX:number,repeatY:number,floor=false,color=0xffffff){
    const geometry=new T.PlaneGeometry(w,h);
    const material=new T.MeshStandardMaterial({color,roughness:.91});
    const mesh=k.custom(geometry,material,x,y,z);
    if(floor)mesh.rotation.x=-Math.PI/2;
    tasks.push(new T.TextureLoader().loadAsync(url).then(map=>{
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
      map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(repeatX,repeatY);material.map=map;material.needsUpdate=true;
      release.push(()=>map.dispose());
    }));
  }
  function vehicle(kind:BodyType,x:number,z:number,yaw:number,color:number){
    tasks.push(trafficModel(kind).then(parts=>{
      const vehicle=new T.Group();vehicle.position.set(x,0,z);vehicle.rotation.y=yaw;k.group.add(vehicle);
      for(const part of parts){const mat=part.material.clone();if(part.role==="coachwork"&&mat instanceof T.MeshStandardMaterial)mat.color.setHex(color);
        const mesh=new T.Mesh(part.geometry,mat);mesh.applyMatrix4(part.local);mesh.castShadow=mesh.receiveShadow=true;vehicle.add(mesh);release.push(()=>mat.dispose());}
    }));
  }
  function room(back:number,ground:number,trim:number){
    surface(concrete,0,-.009,0,14,13,4,4,true,ground);
    k.box(back,0,1.95,-3,12,3.9,.2);
    k.box(trim,0,.49,-2.88,12,.98,.045);
    for(const x of [-5.8,5.8])k.box(back,x,1.9,0,.2,3.8,6.2);
    k.box(trim,0,1.04,-2.85,12,.06,.05);
  }
  function lamp(x:number,z:number){
    k.beam(0x535854,[x,3.85,z],[x,3.14,z],.012);
    k.part("column","paint",0x335548,x,3.10,z,.62,.12,.62);
    k.part("ball","light",0xffe0a0,x,2.98,z,.18,.23,.18);
  }
  function table(x:number,z:number,w:number,d:number){
    k.box(0x97704e,x,.77,z,w,.10,d,"paint");
    for(const a of [-.42,.42])for(const b of [-.37,.37])k.box(0x5e5040,x+a*w,.36,z+b*d,.08,.73,.08);
  }
  function glass(x:number,z:number){k.part("column","glass",0xb4c4b6,x,.92,z,.096,.20,.096);}
  function bottle(x:number,y:number,z:number,color:number){
    k.part("column","glass",color,x,y+.13,z,.09,.26,.09);k.part("column","glass",color,x,y+.30,z,.043,.09,.043);
  }
  function windowBay(x:number,z:number){
    k.box(0x34494c,x,1.96,z,2.65,1.60,.085);
    k.box(0xa3bdba,x,1.96,z+.05,2.46,1.40,.02,"glass");
    for(const dx of [-.64,0,.64])k.box(0x4d6662,x+dx,1.96,z+.08,.05,1.42,.065);
    k.box(0x677a71,x,1.98,z+.09,2.6,.045,.06);
  }
  if(kind==="street"||kind==="rescue"){
    surface(street,0,-.017,0,62,38,11,7,true);
    surface(pavement,0,.005,-2.9,54,4.4,19,1.8,true);
    const paint=[0xcab994,0xf0d5af,0xb78c76,0x90a8a4,0xd2b89b];
    for(let i=0;i<11;i++){const x=(i-5)*4.7,h=6+(i*7%6);
      k.box(paint[i%5],x,h/2,-8.5,4.65,h,6.4);
      surface(bays,x,h/2+1,-5.27,4.37,h-2,1,2);
      k.box(0x574c47,x,1.58,-5.18,4.3,3.1,.08);
      surface(shutter,x,1.26,-5.11,3.65,2.45,1,1);
    }
    if(kind==="street"){
      k.box(0x5f7960,-2.4,.54,-2,2.55,1.08,1.34);k.box(0xbd9a66,-2.4,1.13,-2,2.85,.14,1.5);
      for(const x of [-3.54,-1.27])k.box(0x355643,x,1.85,-2,.09,1.44,.09);
      k.box(0xd79f66,-2.4,2.62,-2,3.35,.16,2);k.label("CALDO DE CANA",-2.4,2.38,-1.23,2.8,.37,"#3d6950");
      vehicle("bike",1.15,1.0,-1.06,0xb83e2e);
    }else vehicle("hatch",-.90,-.45,-.8,0x536858);
    for(const x of [-7,5,16]){k.part("column","mineral",0x898574,x,3.35,-4,.20,6.7,.20);k.box(0xffd99e,x,4.7,-3.2,.4,.12,.65,"light");}
    for(const y of [4.7,5.0,5.6])wire(k,[-7,y,-4],[5,y,-4],.42);
  } else if(kind==="supper"){
    room(0xccb991,0xe0d9c1,0x5c796e);surface(tiles,0,.52,-2.84,11,.97,9,1);
    k.label("BAR DO AURÉLIO",-.55,2.8,-2.86,4.2,.67,"#285449");k.label("FIADO SÓ AMANHÃ",3.31,1.8,-2.85,1.65,.42,"#994e3a");
    k.box(0x6c5545,-2.9,.6,-2.1,3.4,1.2,.9);k.box(0xd0a16c,-2.9,1.24,-2.1,3.55,.1,1.0);
    for(let i=0;i<14;i++)bottle(-4.25+(i%7)*.22,1.29,-2.25+(i>>3)*.24,i%2?0x5d785b:0x8e613d);
    table(0,-.25,2.35,1.15);
    for(const x of [-.78,.78])plasticChair(k,x,-1.25,0xf4e7c7);plasticChair(k,1.68,-.33,0x72896d);
    for(const x of [-.8,0,.8]){k.part("column","paint",0xffe7be,x,.835,-.25,.43,.025,.43);k.part("ball","paint",0xba8e56,x,.856,-.23,.26,.05,.13);glass(x+.22,-.27);}
    k.box(0x324657,-.18,.858,-.62,.33,.052,.25);lamp(.2,-.5);
  } else if(kind==="home"){
    room(0xe6dcc4,0xc5ae8d,0x83a99e);surface(stucco,0,.52,-2.845,11,.96,8,1);
    windowBay(1.85,-2.82);fan(k,-2.80,-1.60);crate(k,2.5,-1.25);
    k.box(0x805b3d,-1.22,2.12,-2.85,.70,.8,.08);k.box(0xe3b56c,-1.22,2.12,-2.78,.55,.66,.02);lamp(-1.5,-.6);
    tasks.push(loader.loadAsync(couch).then(g=>{g.scene.position.set(-.45,0,-1.01);k.group.add(g.scene);release.push(()=>disposeModel(g.scene));}));
  } else if(kind==="office"||kind==="courtyard"){
    surface(concrete,0,-.008,0,22,18,5,4,true,0xc8af98);
    if(kind==="courtyard"){
      surface(brick,-3,1.7,-3.5,11,3.4,6,2);
      for(const x of [-5.5,-2.7,.2]){k.box(0xf3d8ae,x,1.67,-3.2,.27,3.34,.40);k.box(0x735d49,x,3.37,-3.2,.50,.12,.52);}
      k.box(0xcab99e,3.4,1.6,-4.1,4.3,3.2,.25);
      k.box(0x546758,3.3,1.13,-3.91,1.74,2.26,.1);for(let i=0;i<8;i++)k.box(0x677b63,2.51+i*.221,1.13,-3.8,.08,2.20,.03);
    }else{
      room(0xcdbf9d,0xcfb39b,0x796958);
      k.box(0x474944,-2.93,1.09,-2.45,1.09,2.18,.78,"metal");k.box(0x576367,-2.93,1.18,-2.03,.85,.91,.06,"metal");
      k.part("column","metal",0xb3a681,-2.93,1.23,-1.98,.21,.05,.21,Math.PI/2);
      table(.3,-1.3,2.45,1.05);k.box(0xf0d8a6,.9,.85,-1.31,.38,.04,.20);
      windowBay(2.70,-2.85);lamp(.2,-1.3);
    }
    k.box(0x563c50,-.65,2.52,-2.71,1.25,.87,.045);
    for(const dx of [-.24,.24]){k.part("ball","paint",0xe9bb51,-.65+dx,2.55,-2.66,.40,.42,.07);k.part("ball","paint",0x493542,-.65+dx,2.55,-2.61,.14,.20,.04);}
  } else if(kind==="booking"||kind==="cell"){
    room(0xd9d8ce,0xc0c7bc,0x62797c);
    k.label(kind==="cell"?"CUSTÓDIA":"DELEGACIA • POSTO 6",-.9,2.53,-2.85,2.9,.42,"#334f61");
    k.box(0x90765e,.25,.48,-1.9,3.1,.13,.58);for(const x of [-1.1,1.5])k.box(0x526066,x,.22,-1.9,.08,.45,.38,"metal");
    k.box(0xe5efdd,.1,3.25,-1.6,1.9,.07,.29,"light");
    const x=kind==="cell"?2.45:-3.0;
    for(let i=0;i<9;i++)k.box(0x47555b,x,1.50,-2.3+i*.45,.05,3,.055,"metal");
    for(const y of [.18,1.15,2.83])k.box(0x47555b,x,y,-.49,.06,.07,3.75,"metal");
    if(kind==="booking"){table(-2.70,0,2.5,1.1);windowBay(2.87,-2.83);}
    else {k.box(0x48575b,2.9,1.53,1.45,1.05,3.06,.14); for(const a of [-2.32,-2.12,-1.92])k.box(0x41545b,a,1.54,1.55,.04,3.08,.05,"metal");}
  } else {
    // Detached studio cabin interior for the betrayal, with a distant coastal view through the windows.
    surface(concrete,0,-.01,0,7,5,3,2,true,0x748788);
    for(const z of [-1.95,1.92]){k.box(0x3a6970,0,.38,z,6,.76,.13);k.box(0xf2e3c0,0,2.50,z,6,.22,.15);
      for(const x of [-2.90,-1.45,0,1.45,2.90])k.box(0xb1c6c2,x,1.65,z,.075,1.63,.1,"metal");}
    k.box(0x688989,0,.48,-1.63,4.7,.16,.53);k.box(0xe7e4ce,0,2.68,-.14,6.15,.14,4.4);
    k.box(0x749aaa,0,-3.25,-26,100,1,85);
    for(let i=0;i<9;i++)k.part("ball","mineral",i%2?0x6c928a:0x788d84,(i-4)*4,-2.6,-37-(i%3)*2,9,4.1+i%4,11);
  }
  const built=k.finish({x:0,y:0,z:0,yaw:0});
  try { await Promise.all(tasks); }
  catch(err){built.dispose();release.forEach(fn=>fn());throw err;}
  return {group:built.group,update(_t:number,_p:number){},dispose(){built.dispose();release.forEach(fn=>fn());}};
}
function disposeModel(root:T.Object3D){
  root.traverse(o=>{if(!(o instanceof T.Mesh))return;o.geometry.dispose();
    for(const m of [o.material].flat()){for(const x of Object.values(m))if(x instanceof T.Texture)x.dispose();m.dispose();}});
}
