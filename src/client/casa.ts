// Léo and Luana's house at the top of Santa Marta, where the game opens: a ten by nine metre floor built up over
// time on a brick base where the hill falls away. A living room and kitchen across the front, open to a balcony over
// the favela and the bay; behind them a bedroom, a wash corner and a bathroom; the front door at the east end onto a
// landing and a raised walk that runs back along the side wall to the alley up the hill. The frame is the room's:
// +z out over the view, the floor at 0. It replaces the mapped house there (geography.ts `opened`).
import * as T from "three/webgpu";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import type {VenueKit} from "../world/venue-kit";
import {streetTexture} from "../world/street-detail-materials";
import type {Room} from "./interiors";
import {Skins,basin,bed,crate,dish,fan,fridge,gasBottle,picture,plasticChair,rebar,shower,sink,sofa,stove,surfaces,tanque,toilet,turned,tvRack,
  wall,wardrobe,washer,washing,waterFilter,waterTank,wire,woodChair,type Coat,type Kit} from "./casa-kit";
import setteeUrl from "./assets/home/settee.glb?url";
import dogUrl from "./assets/home/dog.glb?url";
import dogBedUrl from "./assets/home/dog-bed.glb?url";
import bowlsUrl from "./assets/home/bowls.glb?url";
import ropeUrl from "./assets/home/rope.glb?url";
import shirtUrl from "./assets/home/shirt.glb?url";
import towelUrl from "./assets/home/towel.glb?url";
import curtainUrl from "./assets/home/curtain.glb?url";
import bananasUrl from "./assets/home/bananas.glb?url";

type Rect={x:number;z:number;w:number;d:number};
/**
 * What the prologue (src/story/stage/prologue.ts) moves in the house: the weekend's mess, each piece a group at its
 * place in the room's frame; Luana's bag on the kitchen table; the front door, which stands open unless a scene shuts
 * it; and `root`, the house's own group, which the cast stands in.
 */
export const casaProps:{mess:T.Object3D[];bag?:T.Object3D;bagChain?:T.Group;bagContents?:T.Group;root?:T.Group;setDoor(open:boolean):void;
  /** Running spray. Only Léo closes the door for his optional shower. */
  shower(on:boolean, closeDoor?:boolean):void;
  /** Farofa does his play bow, now. */
  pet():void;
  /** Farofa himself, for a scene that has him out of the room. */
  dog?:T.Object3D;
  loadDog():Promise<boolean>;
  ball?:T.Object3D;
  /** The television: the football, or Léo's game. */
  tv(game:boolean):void}={mess:[],setDoor(){},shower(){},pet(){},async loadDog(){return false;},tv(){}};

const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
function loadModel(url:string,root:T.Group,ready?:(scene:T.Object3D,clips:T.AnimationClip[])=>void){
  return loader.loadAsync(url).then(({scene,animations})=>{
    scene.traverse(n=>{
      const mesh=n as T.Mesh;if(!mesh.isMesh)return;
      mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=!(mesh as T.SkinnedMesh).isSkinnedMesh;
      for(const m of [mesh.material].flat() as T.MeshStandardMaterial[])m.envMapIntensity=.2;
    });
    ready?.(scene,animations);root.add(scene);
  });
}
/** A packed model in a group of its own at a place in the room, there once it has loaded. */
function model(url:string,parent:T.Object3D,x:number,y:number,z:number,yaw=0,ready?:(scene:T.Object3D,clips:T.AnimationClip[])=>void){
  const root=new T.Group();root.position.set(x,y,z);root.rotation.y=yaw;parent.add(root);
  void loadModel(url,root,ready);
  return root;
}
const flat=(color:number,roughness=.8)=>new T.MeshStandardMaterial({color,roughness});
const lit=(map:T.Texture)=>new T.MeshBasicMaterial({map,toneMapped:false});

// The television's game, drawn while it is on.
let gaming=false,race=(_t:number)=>{};
// The dog and the kites, which move.
let dog:{root:T.Group;mixer:T.AnimationMixer;idle:T.AnimationAction;play:T.AnimationAction;next:number}|undefined;
const kites:{mesh:T.Mesh;x:number;y:number;z:number;phase:number}[]=[];
let clock=0;

// Short falling highlights make the water visible against the bathroom tile.
let spray: T.LineSegments | undefined;
const drops = 126;
function updateSpray(t: number) {
  if (!spray?.visible) return;
  const pos = spray.geometry.getAttribute("position") as T.BufferAttribute;
  for (let i = 0; i < drops; i++) {
    const jet = i % 14, angle = jet * 2.39996, radial = Math.sqrt((jet + .5) / 14);
    const age = (t * (1.5 + .017 * jet) + Math.floor(i / 14) / 9 + jet * .171) % 1;
    for (let end = 0; end < 2; end++) {
      const fall = Math.min(1, age + end * .055) ** 1.55;
      const radius = radial * (.065 + .28 * Math.sqrt(fall));
      pos.setXYZ(i * 2 + end, Math.cos(angle) * radius, -1.8 * fall, Math.sin(angle) * radius + Math.sqrt(fall) * .31);
    }
  }
  pos.needsUpdate = true;
}

const H=2.6;
export const casa:Room={name:"Casa do Léo",bare:true,x:-1580.06,z:3400.59,yaw:1.141,y:188,w:10,d:9,door:4.15,wide:.9,shell:0,seed:0x1e0a,dot:"#ff7a59",zone:"hillside",
  // The living-room bulb, the kitchen's strip light and the wash corner; past the partition the bedroom and bathroom bulbs take two of them.
  lights:[[-2.2,2.2,1.9,0xffc48a,9,7],[2.8,2.3,1.9,0xe9eed8,7,6.5],[1.1,2.2,-2.3,0xffd6a2,4,4.5]],
  back:[-.4,[[-2.6,2.2,-2.4,0xffcf9c,7,5.5],null,[3.5,2.2,-2.5,0xeef2ff,6,4.5]]],
  spots:{},guests:[],
  build(k:VenueKit,low:(r:Rect)=>void){
    const S=surfaces(streetTexture("tiles"),streetTexture("hollowBrick")),out=new Skins(),inn=new Skins(),shade=new Skins();
    const concrete=0x9c968a,iron=0x4d5048,wood=0x6a4b32;
    const sala:Coat=[S.aqua,1.02,S.cream],tiled:Coat=[S.bath,1.62,S.white];
    const O=(coat:Coat)=>({skins:out,coat}),I=(coat:Coat)=>({skins:inn,coat});
    /** A picture hung flat, facing +z turned by `yaw`. */
    const hang=(material:T.Material,x:number,y:number,z:number,w:number,h:number,yaw=0)=>{const mesh=k.custom(new T.PlaneGeometry(w,h),material,x,y,z);mesh.rotation.y=yaw;return mesh;};

    // ---- The base it stands on, the floor slab and the roof slab ----
    k.box(0x8a5a44,0,-4.2,0,10,8,9);k.box(concrete,0,-.12,0,10.3,.24,9.3);k.floor(0,0,10,9,0);
    out.quad(S.facade,[-5,-6.4,4.506],[10,0,0],[0,6.2,0]);out.quad(S.facade,[5.006,-6.4,4.5],[0,0,-9],[0,6.2,0]);out.quad(S.facade,[-5.006,-6.4,-4.5],[0,0,9],[0,6.2,0]);
    k.box(concrete,0,H+.12,0,10.5,.24,9.5);out.floor(S.cement,-5.25,-4.75,5.25,4.75,H+.245);
    for(const [x,z] of [[-4.9,-4.4],[4.9,-4.4],[-4.9,4.4],[4.9,4.4],[0,-4.4],[.3,4.4]])k.box(concrete,x,H/2,z,.26,H,.26);

    // ---- Outer walls: painted render to the view, bare block to the sides and back ----
    wall(k,"x",4.4,-5,5,.2,H,[[-3.4,-.4,0,2.15],[1,2.7,.95,2.05],[3.7,4.6,0,2.08]],O(S.rose),I(sala));
    wall(k,"x",-4.4,-5,0,.2,H,[[-2,-.8,1,2.05]],I(S.brick),O(S.brick));
    wall(k,"x",-4.4,0,2.2,.2,H,[],I(S.brick),O(S.brick));
    wall(k,"x",-4.4,2.2,5,.2,H,[],I(tiled),O(S.brick));
    wall(k,"z",-4.9,-.4,4.5,.2,H,[],I(sala),O(S.brick));
    wall(k,"z",-4.9,-4.5,-.4,.2,H,[],I(S.yellow),O(S.brick));
    wall(k,"z",4.9,-.4,4.5,.2,H,[[1.4,2.6,1,2]],O(S.brick),I(sala));
    wall(k,"z",4.9,-4.5,-.4,.2,H,[[-3.3,-2.5,1.75,2.2]],O(S.brick),I(tiled));
    // ---- Partitions: bedroom, wash corner and bathroom behind the front room ----
    wall(k,"x",-.4,-4.8,0,.12,H,[[-1.15,-.25,0,2.05]],I(sala),I([S.ochre,1.02,S.yellow]));
    wall(k,"x",-.4,0,2.2,.12,H,[[.3,1.90,0,2.15]],I(sala),I(S.brick));
    wall(k,"x",-.4,2.2,4.8,.12,H,[],I(sala),I(tiled));
    wall(k,"z",0,-4.3,-.46,.12,H,[],I(S.raw),I([S.ochre,1.02,S.yellow]));
    wall(k,"z",2.2,-4.3,-.46,.12,H,[[-1.8,-1,0,2.05]],I(tiled),I(S.brick));
    // The kitchen's patterned tiles over the counter, saved from three other jobs.
    inn.quad(S.azulejo,[1.94,.9,-.33],[2.86,0,0],[0,.6,0],0,0);

    // ---- Floors and the underside of the slab ----
    inn.floor(S.ceramic,-4.8,-.34,4.8,4.3,.004);inn.floor(S.oxide,-4.8,-4.3,-.06,-.46,.004);inn.floor(S.cement,.06,-4.3,2.14,-.46,.004);inn.floor(S.bath,2.26,-4.3,4.8,-.46,.004);
    inn.ceiling(S.laje,-4.8,-4.3,4.8,4.3,H-.002);
    const dusk=new Skins();
    for(const [x0,z0,x1,z1] of [[-4.8,-.34,4.8,4.3],[-4.8,-4.3,-.06,-.46],[.06,-4.3,2.14,-.46],[2.26,-4.3,4.8,-.46]])dusk.room(S.edge,x0,z0,x1,z1,.009,H-.008);
    /** Shade on the floor under something standing on it. */
    const under=(x:number,z:number,w:number,d:number,y=.012)=>dusk.fit(S.pool,[x-w/2,y,z-d/2],[w,0,0],[0,0,d]);
    for(const [x,z,w,d] of [[-2.55,.15,3.1,1.5],[-4.36,1.9,1.5,2.1],[-2.5,1.45,.9,.8],[-4.2,4.06,1.5,.9],[4.42,.05,1.2,1.2],[3.68,.02,1.1,1.1],[2.38,.02,1.9,1.1],[2.75,2.25,1.7,1.7],
      [-3.3,-3.31,2.2,2.7],[-.4,-2.9,1.1,2.1],[.6,-4,1.1,1],[1.62,-4,1,1],[.5,3.8,1.5,1.1]])under(x,z,w,d);
    under(-3.38,5.42,2.4,1.1,.012);

    // ---- The balcony: a slab out over the drop on three legs, a brick upstand and an iron rail, a sheet roof over half ----
    k.box(concrete,-1,-.12,5.55,7.8,.24,2.1);k.floor(-1,5.55,7.8,2.1,0);out.floor(S.cement,-4.9,4.5,2.9,6.6,.004);
    for(const x of [-4.7,-1,2.7])k.box(concrete,x,-4.2,6.45,.22,8,.22);
    k.box(concrete,-1,-.38,6.45,7.8,.28,.2);
    const guard=(x:number,z:number,w:number,d:number)=>{
      out.block(S.brick,x,0,z,w,.5,d,S.cement);k.block(x,z,w,d);
      const along=w>d,len=along?w:d,n=Math.round(len/.13);
      k.beam(iron,along?[x-w/2,1.05,z]:[x,1.05,z-d/2],along?[x+w/2,1.05,z]:[x,1.05,z+d/2],.022);
      for(let i=0;i<=n;i++)k.part("column","metal",iron,along?x-w/2+w*i/n:x,.78,along?z:z-d/2+d*i/n,.014,.56,.014);
    };
    guard(-1,6.54,7.8,.12);guard(-4.84,5.55,.12,2.1);guard(2.84,5.55,.12,2.1);
    shade.quad(S.sheet,[-5.1,2.16,6.95],[5.6,0,0],[0,.34,-2.45]);shade.quad(S.sheet,[-5.1,2.49,4.5],[5.6,0,0],[0,-.34,2.45]);
    for(const x of [-4.84,.4]){k.box(wood,x,1.63,6.54,.07,1.16,.07,"paint");k.beam(wood,[x,2.46,4.52],[x,2.13,6.9],.035,"paint");}
    for(const x of [-3.1,-1.3])k.beam(wood,[x,2.46,4.52],[x,2.13,6.9],.03,"paint");
    k.box(wood,-2.22,2.17,6.54,5.3,.07,.06,"paint");

    // ---- The landing at the door and the walk back along the side to the alley up the hill ----
    k.box(concrete,4.7,-.12,5.2,3.4,.24,1.5);k.box(concrete,5.7,-.12,-1.85,1.4,.24,12.7);k.floor(4.7,5.2,3.4,1.5,0);k.floor(5.7,-1.85,1.4,12.7,0);
    out.floor(S.cement,3,4.5,6.4,5.95,.004);out.floor(S.cement,5,-8.2,6.4,4.5,.004);
    for(const z of [5.8,2.4,-1])k.box(concrete,6.28,-3.2,z,.2,6,.2);
    k.box(0x8a5a44,5.7,-1.3,-5.3,1.4,2.2,5.8);out.quad(S.brick,[6.406,-2.4,-2.4],[0,0,-5.8],[0,2.2,0]);
    const rail=(a:[number,number],b:[number,number])=>{
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(len/1.3));
      for(const y of [.55,1.05])k.beam(iron,[a[0],y,a[1]],[b[0],y,b[1]],.018);
      for(let i=0;i<=n;i++)k.part("column","metal",iron,a[0]+(b[0]-a[0])*i/n,.53,a[1]+(b[1]-a[1])*i/n,.03,1.06,.03);
      k.block((a[0]+b[0])/2,(a[1]+b[1])/2,Math.abs(b[0]-a[0])+.06,Math.abs(b[1]-a[1])+.06);
    };
    rail([3,5.9],[6.35,5.9]);rail([6.35,5.9],[6.35,-7.6]);rail([5.05,-4.56],[5.05,-7.6]);
    // The light meter by the door and the service drop to it.
    k.box(0x8d9296,3.3,1.5,4.54,.3,.42,.1,"metal");k.box(0x24262a,3.3,1.55,4.595,.16,.12,.01,"glass");

    // ---- The front door, hinged on its east jamb ----
    const way={x:4.15,z:4.4,w:.9,d:.2};low(way);
    const door=new T.Group(),leaf=new T.Mesh(new T.BoxGeometry(.9,2.06,.045),new T.MeshStandardMaterial({roughness:.6,map:picture(128,256,(c,w,h)=>{
      c.fillStyle="#2f6f78";c.fillRect(0,0,w,h);
      for(let i=0;i<5;i++){c.fillStyle="rgba(0,0,0,.22)";c.fillRect(i*w/5,0,2,h);}
      for(let i=0;i<60;i++){c.fillStyle=i%3?"rgba(210,200,180,.5)":"rgba(20,40,44,.4)";c.fillRect(Math.random()*w,Math.random()*h,2+Math.random()*7,1+Math.random()*4);}
    })}));
    leaf.position.set(-.45,1.03,0);leaf.castShadow=leaf.receiveShadow=true;door.add(leaf);
    const knob=new T.Mesh(new T.SphereGeometry(.03,10,8),new T.MeshStandardMaterial({color:0xb9a36a,metalness:.6,roughness:.35}));knob.position.set(-.82,1,-.05);door.add(knob);
    door.position.set(4.6,0,4.4);k.group.add(door);
    casaProps.setDoor=open=>{door.rotation.y=open?-1.75:0;way.x=open?1e6:4.15;};casaProps.setDoor(true);
    casaProps.root=k.group;

    // ---- Windows: aluminium sliders with a grille on the two a hand could reach from outside ----
    const glass=new T.MeshStandardMaterial({color:0xa8c8cc,transparent:true,opacity:.14,roughness:.05,metalness:.2,depthWrite:false,side:T.DoubleSide});
    const alu=0xc9ccc9;
    const pane=(axis:"x"|"z",c:number,a0:number,a1:number,y0:number,y1:number,bars:number)=>{
      const P=(a:number,y:number,off=0):[number,number,number]=>axis==="x"?[a,y,c+off]:[c+off,y,a],mid=(a0+a1)/2,w=a1-a0,h=y1-y0;
      const g=k.custom(new T.BoxGeometry(axis==="x"?w:.012,h,axis==="x"?.012:w),glass,...P(mid,(y0+y1)/2));g.receiveShadow=false;
      for(const a of [a0+.02,mid,a1-.02])k.part("box","metal",alu,...P(a,(y0+y1)/2),axis==="x"?.04:.06,h,axis==="x"?.06:.04);
      for(const y of [y0+.02,y1-.02])k.part("box","metal",alu,...P(mid,y),axis==="x"?w:.06,.04,axis==="x"?.06:w);
      if(bars){const n=Math.round(w/.12);for(let i=1;i<n;i++)k.beam(iron,P(a0+w*i/n,y0,bars*.09),P(a0+w*i/n,y1,bars*.09),.008);
        for(const y of [y0+h*.33,y0+h*.67])k.beam(iron,P(a0,y,bars*.09),P(a1,y,bars*.09),.008);}
    };
    pane("x",4.4,1,2.7,.95,2.05,0);pane("z",4.9,1.4,2.6,1,2,1);pane("x",-4.4,-2,-.8,1,2.05,-1);
    // The bathroom's vent: a panel of hollow blocks.
    for(let i=0;i<=5;i++)k.box(concrete,4.9,1.975,-3.3+i*.16,.2,.45,.03);for(let j=0;j<=3;j++)k.box(concrete,4.9,1.75+j*.15,-2.9,.2,.03,.8);

    // ---- On the roof: the tank, the dish, an aerial, the start of a floor that was never finished ----
    const top=H+.24;
    waterTank(k,-2.6,top,-2.4);dish(k,3.6,top,-3.3,2.3);
    for(const [x,z,seed] of [[-4.9,-4.4,1],[4.9,-4.4,2],[-4.9,4.4,3],[4.9,4.4,4],[0,-4.4,5]])rebar(k,x,top-.1,z,seed,.9);
    out.block(S.brick,-2.4,top,-4.62,5,1,.14,S.raw);out.block(S.brick,-4.98,top,-2.6,.14,.8,4,S.raw);
    k.beam(0x8a8d8f,[1.2,top,1.6],[1.2,top+2.6,1.6],.018);for(let i=0;i<5;i++)k.beam(0x8a8d8f,[1.2-.3+i*.03,top+1.7+i*.2,1.6],[1.2+.3-i*.03,top+1.7+i*.2,1.6],.008);

    // ---- The pole on the slope below, and the wires everybody's light comes down ----
    const pole:[number,number,number]=[8.2,3.3,8.9];
    k.part("column","mineral",0x8f8b82,pole[0],-1.4,pole[2],.26,9.6,.26);k.box(0x5a4a3a,pole[0],3.1,pole[2],1.5,.09,.09);
    k.part("column","paint",0x6f7478,pole[0]+.05,2.3,pole[2]+.32,.42,.62,.42);k.beam(0x8a8d8f,[pole[0],3,pole[2]],[pole[0]-1.3,3.25,pole[2]-.5],.02);
    k.box(0x9aa0a2,pole[0]-1.4,3.22,pole[2]-.54,.34,.07,.16,"paint");
    const far:[number,number,number,number][]=[[5.1,2.75,4.62,.12],[5.1,2.6,4.62,.2],[-8.9,1.7,6.4,1.1],[-8.9,1.55,6.2,.8],[-6.2,-3.3,9.4,1],[3.6,-2.9,21.5,1.4],[3.6,-3.05,21.5,1.9],[19.5,4.2,.6,1.2],[19.5,4,.6,1.6],[-18,-4.6,22,2.4]];
    far.forEach(([x,y,z,sag],i)=>wire(k,[pole[0]+((i%5)-2)*.28,3.16-(i%3)*.12,pole[2]],[x,y,z],sag));
    for(let i=0;i<9;i++){const a=i*.7;wire(k,[pole[0]+Math.cos(a)*.16,2.75+(i%4)*.1,pole[2]+Math.sin(a)*.16],[pole[0]+Math.cos(a+2.2)*.2,2.65+(i%3)*.14,pole[2]+Math.sin(a+2.2)*.2],.22+.05*(i%3),.006);}
    k.part("column","mineral",0x8f8b82,3.6,-6.6,21.5,.24,7.6,.24);k.box(0x5a4a3a,3.6,-3,21.5,1.3,.08,.08);
    k.part("column","mineral",0x8f8b82,19.5,.6,.6,.24,7.6,.24);k.box(0x5a4a3a,19.5,4.1,.6,.08,.08,1.3);

    // ---- The neighbours' roofs: what the balcony looks out on before it looks at the bay ----
    waterTank(k,-11.6,.85,4.9,.9);dish(k,-9.3,.85,3.1,2.6);washing(k,[-13.2,2.5,4],[-9.2,2.5,6.3],7,6);
    for(const [x,z] of [[-13.2,4],[-9.2,6.3]])k.part("column","metal",iron,x,1.7,z,.04,1.7,.04);
    rebar(k,-8.8,.8,2.8,11,.7);rebar(k,-8.8,.8,6.4,12,.8);plasticChair(turned(k,-10.6,3.1,.6),-10.6,3.1);
    waterTank(k,-9.3,-3.85,10.6,.85);dish(k,-6.1,-3.85,9.2,2);washing(k,[-10.8,-2.2,9.2],[-6.6,-2.2,11.6],8,5);
    for(const [x,z] of [[-10.8,9.2],[-6.6,11.6]])k.part("column","metal",iron,x,-3,z,.04,1.7,.04);
    rebar(k,-5.4,-3.9,8.8,13,.8);rebar(k,-11.2,-3.9,11.6,14,.7);
    shade.quad(S.sheet,[-8.6,-2.3,12.4],[2.6,0,0],[0,.3,-2]);

    // ---- Kites over the hill at the end of the day ----
    for(const [x,y,z,color] of [[-6,16,58,0xd8382e],[14,11,74,0xf2c230],[26,19,52,0x2f8fd0]] as [number,number,number,number][]){
      const shape=new T.BufferGeometry();
      shape.setAttribute("position",new T.Float32BufferAttribute([0,.5,0,-.36,0,0,0,-.62,0,0,.5,0,0,-.62,0,.36,0,0,0,-.62,0,-.05,-1.5,0,.05,-1.5,0],3));
      const mesh=k.custom(shape,new T.MeshBasicMaterial({color,side:T.DoubleSide}),x,y,z);mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.scale.setScalar(2.4);
      kites.push({mesh,x,y,z,phase:x});
    }
    out.flush(k);shade.flush(k,true);

    // =================== Inside ===================
    k.inside=true;
    const put=(yaw:number,x:number,z:number,recipe:(kit:Kit,x:number,z:number)=>void)=>recipe(turned(k,x,z,yaw),x,z);
    // Bare bulbs on their flex, the kitchen's strip, and grey conduit run over the wall to each.
    for(const [x,z] of [[-2.2,1.9],[1.1,-2.3],[-2.6,-2.4],[3.5,-2.5]]){k.beam(0x1b1b1c,[x,H,z],[x,2.3,z],.004,"paint");k.part("column","paint",0x2a2a2c,x,2.29,z,.035,.05,.035);k.part("ball","light",0xfff0c8,x,2.22,z,.065,.09,.065);}
    k.box(0xd8dad4,2.8,2.5,1.9,1.26,.05,.09,"paint");k.part("column","light",0xf2ffe8,2.8,2.46,1.9,.03,1.2,.03,0,0,Math.PI/2);
    for(const [a,b] of [[[-2.2,2.57,1.9],[-2.2,2.57,-.33]],[[-2.2,2.57,-.3],[2.8,2.57,-.3]],[[2.8,2.57,-.3],[2.8,2.57,1.9]],[[-.14,2.57,-.3],[-.14,1.2,-.3]],[[3.55,2.57,4.26],[3.55,1.2,4.26]]] as [[number,number,number],[number,number,number]][])k.beam(0xb4b4aa,a,b,.011,"paint");
    k.box(0xe9e9e2,-.14,1.15,-.3,.08,.12,.03,"paint");k.box(0xe9e9e2,3.55,1.15,4.27,.08,.12,.03,"paint");

    // ---- Living room ----
    model(setteeUrl,k.inner,-2.55,0,.12);low({x:-2.55,z:.1,w:2.45,d:.8});
    put(Math.PI/2,-4.36,1.9,sofa);
    crate(k,-2.5,1.45);low({x:-2.5,z:1.45,w:.44,d:.33});
    const football=(c:CanvasRenderingContext2D,w:number,h:number)=>{
      for(let i=0;i<8;i++){c.fillStyle=i%2?"#2a7334":"#33853f";c.fillRect(i*w/8,0,w/8,h);}
      c.strokeStyle="#e8f2e8";c.lineWidth=2;c.strokeRect(10,14,w-20,h-28);c.beginPath();c.moveTo(w/2,14);c.lineTo(w/2,h-14);c.stroke();c.beginPath();c.arc(w/2,h/2,18,0,6.3);c.stroke();
      c.fillStyle="#10202a";c.fillRect(8,6,74,16);c.fillStyle="#fff";c.font="700 11px sans-serif";c.fillText("MAR 1 × 0 SER",12,18);
    };
    const telly=picture(256,144,football),match=lit(telly),tube=telly.image as HTMLCanvasElement,pen=tube.getContext("2d")!;
    // Léo's game: a night road, his yellow car weaving through the traffic coming down it.
    race=t=>{
      const w=tube.width,h=tube.height,lane=(i:number)=>w/2+(i-1)*44;
      pen.fillStyle="#141a2a";pen.fillRect(0,0,w,h);pen.fillStyle="#2b2f3a";pen.fillRect(w/2-70,0,140,h);
      pen.fillStyle="#d8d2b0";for(const x of [-23,21])for(let y=(t*150)%36-36;y<h;y+=36)pen.fillRect(w/2+x,y,3,18);
      for(let i=0;i<5;i++){const y=((t*(70+i*9)+i*61)%(h+60))-40;pen.fillStyle=["#c0392b","#3d7fd0","#e7e7e7","#3fa55a","#b05ad0"][i];pen.fillRect(lane(i*7%3)-9,y,18,30);}
      pen.fillStyle="#f2c230";pen.fillRect(lane(1)+Math.sin(t*1.7)*44-9,h-42,18,30);
      pen.fillStyle="#fff";pen.font="700 11px sans-serif";pen.fillText("RIO TURBO   "+String(Math.floor(t*37)).padStart(5,"0"),8,14);
      telly.needsUpdate=true;
    };
    casaProps.tv=on=>{gaming=on;if(!on){football(pen,tube.width,tube.height);telly.needsUpdate=true;}};
    {const kit=turned(k,-4.2,4.06,Math.PI);tvRack(kit,-4.2,4.06,(x,y,z,w,h)=>hang(match,x,y,4.06-(z-4.06),w,h,Math.PI));}
    put(.5,.02,.22,fan);low({x:.02,z:.22,w:.4,d:.4});
    // The club's flag over the sofa (a crest of nobody's), a calendar from the corner shop, two photographs.
    hang(new T.MeshStandardMaterial({roughness:.9,map:picture(192,128,(c,w,h)=>{for(let i=0;i<6;i++){c.fillStyle=i%2?"#f3efe4":"#1f5f4a";c.fillRect(0,i*h/6,w,h/6);}
      c.fillStyle="#f3efe4";c.beginPath();c.arc(w/2,h/2,34,0,6.3);c.fill();c.fillStyle="#1f5f4a";c.font="800 30px sans-serif";c.textAlign="center";c.fillText("MFC",w/2,h/2+11);})}),-4.79,1.72,1.9,1.05,.7,Math.PI/2);
    hang(new T.MeshStandardMaterial({roughness:.9,map:picture(128,192,(c,w,h)=>{c.fillStyle="#f4f1e6";c.fillRect(0,0,w,h);c.fillStyle="#c8452c";c.fillRect(0,0,w,58);c.fillStyle="#fff";c.font="800 13px sans-serif";c.textAlign="center";
      c.fillText("MERCADINHO",w/2,24);c.fillText("BOA ESPERANÇA",w/2,42);c.fillStyle="#222";c.font="700 12px sans-serif";c.fillText("DEZEMBRO",w/2,78);
      c.font="10px sans-serif";for(let d=1;d<=31;d++)c.fillText(String(d),14+((d+1)%7)*17,98+Math.floor((d+1)/7)*17);})}),4.79,1.55,.75,.3,.45,-Math.PI/2);
    for(const [x,c] of [[-3.3,0x8a6a4a],[-2.9,0x3a3a3c]])k.box(c,x,1.6,-.325,.2,.26,.02,"paint");

    // The party speaker, the curtain tied back at the balcony door, their flip-flops where they were stepped out of.
    k.part("rounded","paint",0x18191b,-4.45,.36,3.25,.34,.72,.3);for(const y of [.2,.5])k.part("column","paint",0x3a3d42,-4.29,y,3.25,.2,.02,.2,0,0,Math.PI/2);
    inn.quad(S.chita,[-.42,.04,4.268],[-.46,0,0],[0,2.14,0]);k.beam(0x8a8d8f,[-3.6,2.2,4.26],[-.2,2.2,4.26],.012);
    const flops=(x:number,z:number,yaw:number,color:number)=>{for(const s of [-1,1]){const dx=Math.cos(yaw)*s*.07,dz=-Math.sin(yaw)*s*.07;
      k.part("rounded","mineral",color,x+dx,.012,z+dz,.1,.02,.26,0,yaw+s*.08);k.part("box","mineral",0xf1f1ec,x+dx+Math.sin(yaw)*.05,.03,z+dz+Math.cos(yaw)*.05,.07,.012,.012,0,yaw);}};
    flops(3.3,3.9,2.9,0x2d6fb0);flops(-2.3,-1.9,.4,0xd84a7a);
    hang(new T.MeshStandardMaterial({roughness:.6,map:picture(128,128,(c,w,h)=>{c.fillStyle="#2a2a2c";c.beginPath();c.arc(w/2,h/2,62,0,6.3);c.fill();c.fillStyle="#f4f1e6";c.beginPath();c.arc(w/2,h/2,54,0,6.3);c.fill();
      c.strokeStyle="#222";c.lineWidth=5;c.beginPath();c.moveTo(w/2,h/2);c.lineTo(w/2+22,h/2-26);c.moveTo(w/2,h/2);c.lineTo(w/2-34,h/2+6);c.stroke();}),transparent:true}),4.79,2.25,2,.3,.3,-Math.PI/2);

    // ---- The dog's corner, by the balcony door where he can see everyone come and go ----
    model(dogBedUrl,k.inner,.5,0,3.8,Math.PI);model(bowlsUrl,k.inner,1.75,0,4.08);model(ropeUrl,k.inner,-.1,0,3.3,.8);
    casaProps.ball=k.custom(new T.SphereGeometry(.052,14,10),flat(0xbbad55),1.05,.052,3.25);
    casaProps.ball.name="Farofa’s tennis ball";
    const hound=new T.Group();hound.position.set(.45,0,3.2);hound.rotation.y=-2.3;k.inner.add(hound);
    let loadingDog:Promise<boolean>|undefined;
    casaProps.loadDog=()=>loadingDog??=loadModel(dogUrl,hound,(scene,clips)=>{
      const mixer=new T.AnimationMixer(scene),clip=(name:string)=>mixer.clipAction(clips.find(c=>c.name===name)??clips[0]);
      const idle=clip("idle-breathing"),play=clip("idle-playing");play.setLoop(T.LoopOnce,1);idle.play();
      dog={root:hound,mixer,idle,play,next:9};
      casaProps.pet=()=>{dog!.next=14+Math.random()*10;idle.fadeOut(.3);play.reset().fadeIn(.3).play();};
      mixer.addEventListener("finished",()=>{idle.reset().fadeIn(.4).play();});
    }).then(()=>true,()=>{loadingDog=undefined;return false;});
    casaProps.dog=hound;
    void casaProps.loadDog();

    // ---- Kitchen ----
    fridge(k,4.42,-.02);stove(k,3.68,-.05);gasBottle(k,3.18,-.12);
    sink(k,2.38,-.03,(x,y,z,w,h)=>inn.quad(S.chita,[x-w/2,y-h/2,z],[w,0,0],[0,h,0]));
    waterFilter(k,2.1,.896,-.18);
    k.box(wood,2.7,1.74,-.22,1.7,.03,.22,"paint");for(const x of [2.05,3.3])k.box(iron,x,1.66,-.24,.02,.14,.2,"metal");
    for(const [x,d,h,c] of [[2.1,.22,.14,0xb9bcba],[2.42,.18,.2,0x9a2f2a],[2.7,.26,.1,0xb9bcba],[3.05,.16,.16,0xd9d4c4],[3.32,.2,.12,0x2d5fa8]])k.part("column",c===0xb9bcba?"metal":"paint",c,x,1.755+h/2,-.22,d,h,d);
    // The table under the side window, an oilcloth on it, two chairs.
    k.custom(new T.BoxGeometry(.84,.035,.84),S.check,2.75,.765,2.25).castShadow=true;
    for(const [dx,dz] of [[-.36,-.36],[.36,-.36],[-.36,.36],[.36,.36]])k.box(0x5c4030,2.75+dx,.375,2.25+dz,.05,.75,.05,"paint");
    low({x:2.75,z:2.25,w:.84,d:.84});
    put(Math.PI/2,2.02,2.25,woodChair);put(-Math.PI/2,3.48,2.25,woodChair);low({x:2.02,z:2.25,w:.4,d:.4});low({x:3.48,z:2.25,w:.4,d:.4});
    model(bananasUrl,k.inner,2.95,.785,2.05,.6);
    // Luana's handbag, on the table once she is home: coral leather, a flap with a gold clasp, two handles.
    const bag=new T.Group();bag.position.set(2.6,.783,2.38);bag.rotation.y=.3;bag.scale.setScalar(.66);k.inner.add(bag);
    const leather=new T.MeshStandardMaterial({color:0xd4486a,roughness:.42}),trim=new T.MeshStandardMaterial({color:0xa8324f,roughness:.42}),gold=new T.MeshStandardMaterial({color:0xd9b24c,roughness:.3,metalness:.9});
    // A four-sided frustum turned square to the table: wider at the foot than at the mouth.
    const body=new T.Mesh(new T.CylinderGeometry(.19,.235,.25,4,1).rotateY(Math.PI/4),leather);body.scale.z=.42;body.position.y=.125;body.castShadow=true;
    const flap=new T.Mesh(new T.BoxGeometry(.28,.11,.012),trim);flap.position.set(0,.2,.075);flap.rotation.x=-.12;
    const clasp=new T.Mesh(new T.BoxGeometry(.04,.03,.012),gold);clasp.position.set(0,.15,.088);
    bag.add(body,flap,clasp);
    for(const z of [-.05,.05]){const handle=new T.Mesh(new T.TorusGeometry(.085,.009,6,16,Math.PI),trim);handle.position.set(0,.245,z);handle.rotation.x=z*4;bag.add(handle);
      for(const x of [-.085,.085]){const ring=new T.Mesh(new T.TorusGeometry(.012,.004,5,10),gold);ring.position.set(x,.245,z);ring.rotation.y=Math.PI/2;bag.add(ring);}}
    // A folded length of the curb chain hangs over the flap until Luana takes it to the bathroom.
    const chain=new T.Group();bag.add(chain);casaProps.bagChain=chain;
    const link=new T.TorusGeometry(.016,.0045,6,14);
    for(let i=0;i<19;i++){
      const t=i/18,ring=new T.Mesh(link,gold);
      ring.scale.y=.7;ring.rotation.y=i%2?.85:-.22;ring.rotation.z=(t-.5)*1.8;
      ring.position.set(-.118+.228*t,.253-.126*Math.sin(Math.PI*t),.095+.013*Math.sin(Math.PI*t));
      chain.add(ring);
    }
    const pendantGold=new T.MeshStandardMaterial({color:0xe2b756,metalness:.65,roughness:.32});
    const pendant=new T.Mesh(new T.BoxGeometry(.057,.064,.014),pendantGold);
    pendant.position.set(-.005,.097,.110);chain.add(pendant);
    for(const [w,h,x,y] of [[.005,.032,-.008,0],[.019,.005,-.001,-.014]]){
      const stamp=new T.Mesh(new T.BoxGeometry(w,h,.002),gold);
      stamp.position.set(x,y,.008);pendant.add(stamp);
    }
    // Léo lays the pieces beside the handbag. The empty velvet box is pendant-sized.
    const contents = new T.Group();
    contents.position.set(2.46, .783, 2.53); k.inner.add(contents);
    const velvet = flat(0x342235), lining = flat(0xdbcbb4);
    const mount = (geometry:T.BufferGeometry, material:T.Material, x:number, y:number, z:number) => {
      const mesh = new T.Mesh(geometry, material);
      mesh.position.set(x,y,z); contents.add(mesh); return mesh;
    };
    mount(new T.BoxGeometry(.102,.021,.082),velvet,0,.01,0);
    mount(new T.BoxGeometry(.091,.005,.071),lining,0,.023,0);
    mount(new T.BoxGeometry(.102,.073,.013),velvet,0,.054,-.043).rotation.x=-.18;
    mount(new T.BoxGeometry(.091,.061,.004),lining,0,.054,-.035).rotation.x=-.18;
    mount(new T.BoxGeometry(.022,.006,.115),gold,-.083,.004,.016);
    mount(new T.CylinderGeometry(.019,.019,.009,16),gold,-.083,.010,.016);
    mount(new T.CylinderGeometry(.014,.014,.002,16),flat(0x24201b),-.083,.016,.016);
    for (const x of [.066,.091]) mount(new T.TorusGeometry(.009,.0018,5,16),gold,x,.004,.025).rotation.x=Math.PI/2;
    contents.visible=false; casaProps.bagContents=contents;
    bag.visible=false;casaProps.bag=bag;

    // ---- Bedroom ----
    bed(k,-3.3,-3.31);put(-Math.PI/2,-.33,-2.9,wardrobe);
    crate(k,-4.45,-4,0,0x2d5fa8);low({x:-4.45,z:-4,w:.44,d:.33});
    inn.quad(S.chita,[-2.1,.88,-4.268],[.75,0,0],[0,1.25,0]);k.beam(0x8a8d8f,[-2.15,2.12,-4.26],[-.65,2.12,-4.26],.01);
    // A lamp on the crate, and a rail of pegs with what is worn most.
    k.part("column","paint",0x8a6a4a,-4.45,.36,-4,.1,.12,.1);k.part("column","light",0xffe2b0,-4.45,.5,-4,.2,.18,.2);
    k.box(wood,-4.76,1.72,-.95,.03,.07,.9,"paint");
    for(const [z,c] of [[-1.25,0x2d5fa8],[-.72,0xe9e4d0]]){k.box(c,-4.73,1.4,z,.03,.56,.4);for(const e of [-1,1])k.part("box","mineral",c,-4.73,1.56,z+e*.26,.03,.16,.2,e*.5);}
    k.part("rounded","mineral",0x7a4f2c,-4.7,1.25,-1.0,.1,.3,.26);k.beam(0x5a3a20,[-4.74,1.7,-1.0],[-4.72,1.4,-1.0],.008,"paint");
    // A saint on her shelf, a candle by her.
    k.box(wood,-4.72,1.5,-1.9,.16,.02,.4,"paint");k.part("column","paint",0x3566a8,-4.72,1.6,-1.95,.07,.18,.07);k.part("ball","paint",0xc9a07c,-4.72,1.72,-1.95,.05,.06,.05);
    k.part("column","paint",0xf2efe2,-4.72,1.55,-1.78,.035,.08,.035);k.part("ball","light",0xffd27a,-4.72,1.6,-1.78,.02,.03,.02);
    hang(new T.MeshStandardMaterial({roughness:.9,map:picture(128,180,(c,w,h)=>{c.fillStyle="#1a1433";c.fillRect(0,0,w,h);c.fillStyle="#ff3d8b";c.font="800 22px sans-serif";c.textAlign="center";c.fillText("BAILE",w/2,40);
      c.fillStyle="#ffe14a";c.fillText("DO",w/2,66);c.fillText("MIRANTE",w/2,92);c.fillStyle="#fff";c.font="700 11px sans-serif";c.fillText("SÁBADO · 22H",w/2,126);c.fillText("DJ CORUJÃO",w/2,146);})}),-2.6,1.55,-.47,.42,.6,Math.PI);

    // ---- Wash corner ----
    tanque(k,.6,-4.03);washer(k,1.62,-4.05);washing(k,[.1,2.15,-3.1],[2.1,2.15,-3.1],21,3);
    k.part("column","paint",0x2d5fa8,1.86,.15,-3.3,.28,.3,.28);k.beam(0xb89364,[.2,0,-.62],[.14,1.35,-.56],.014,"paint");k.box(0xc8a24a,.2,.06,-.66,.26,.12,.05,"paint");

    // Hinge on the near jamb so the open leaf clears the sightline from the wash corner.
    const bathDoor=new T.Group();bathDoor.position.set(2.2,0,-1);k.inner.add(bathDoor);
    const bathLeaf=new T.Mesh(new T.BoxGeometry(.035,2.03,.8),flat(0x6d8f93,.8));bathLeaf.position.set(0,1.015,-.4);bathLeaf.castShadow=true;bathDoor.add(bathLeaf);
    const bathKnob=new T.Mesh(new T.SphereGeometry(.028,10,8),new T.MeshStandardMaterial({color:0xc9c9c9,roughness:.3,metalness:.9}));bathKnob.position.set(-.04,1,-.72);bathDoor.add(bathKnob);
    const glow=new T.Mesh(new T.PlaneGeometry(.8,.05),new T.MeshBasicMaterial({color:0xffd9a0,toneMapped:false}));glow.position.set(2.17,.012,-1.4);glow.rotation.set(-Math.PI/2,0,Math.PI/2);k.inner.add(glow);
    const jets = new T.BufferGeometry();
    jets.setAttribute("position", new T.BufferAttribute(new Float32Array(drops * 6), 3).setUsage(T.DynamicDrawUsage));
    spray = new T.LineSegments(jets, new T.LineBasicMaterial({color:0xc9edff, transparent:true, opacity:.76, depthWrite:false}));
    spray.position.set(3.9, 1.81, -4.04);
    spray.frustumCulled = false;
    k.inner.add(spray);
    const waterJets = spray;
    casaProps.shower=(on,closeDoor=false)=>{waterJets.visible=on;bathDoor.rotation.y=closeDoor?0:-Math.PI / 2;glow.visible=on && closeDoor;};casaProps.shower(false);

    // ---- Bathroom ----
    shower(k,3.9,-4.3,1.5,1.25);
    model(curtainUrl,k.inner,3.86,0,-3.03,0,scene=>{
      // Draw the pleats and rings to the far end of the full-width rail.
      for(const part of scene.children){
        if(part.name.startsWith("Pleated") || part.name.startsWith("Curtain_ring")){
          part.scale.x*=.19;
          part.position.x+=.69;
        }
      }
    });
    put(-Math.PI/2,4.8,-1.6,(kit,x,z)=>toilet(kit,x,z));put(Math.PI,3.5,-.46,(kit,x,z)=>basin(kit,x,z));
    k.part("column","metal",0xa9acab,2.33,1.45,-2.6,.05,.013,.05,0,0,Math.PI/2);k.box(0x2d6fb0,2.36,1.12,-2.6,.03,.62,.34);

    // ---- The weekend's mess, a cluster where each was left ----
    const pile=(x:number,y:number,z:number)=>{const g=new T.Group();g.position.set(x,y,z);k.inner.add(g);return g;};
    const add=(g:T.Group,geo:T.BufferGeometry,material:T.Material,x=0,y=0,z=0,yaw=0)=>{const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.rotation.y=yaw;m.castShadow=m.receiveShadow=true;g.add(m);return m;};
    const can=new T.CylinderGeometry(.033,.033,.12,10),tin=new T.MeshStandardMaterial({color:0xc9342c,metalness:.5,roughness:.4}),china=flat(0xf1efe8,.35);
    // A pizza box on the crate, cans round it.
    const pizza=pile(-2.5,.3,1.45);
    add(pizza,new T.BoxGeometry(.36,.045,.36),new T.MeshStandardMaterial({roughness:.9,map:picture(128,128,(c,w,h)=>{c.fillStyle="#d8c7a0";c.fillRect(0,0,w,h);c.fillStyle="#b8322c";c.beginPath();c.arc(w/2,h/2,40,0,6.3);c.fill();
      c.fillStyle="#fff";c.font="800 15px sans-serif";c.textAlign="center";c.fillText("PIZZA",w/2,h/2-2);c.fillText("DO MORRO",w/2,h/2+16);})}),0,.022,0,.35);
    const cans=pile(-1.9,0,1.75);add(cans,can,tin,0,.06,0);add(cans,can,tin,.14,.033,.08).rotation.z=Math.PI/2;add(cans,can,tin,-.1,.06,.16);
    // Dishes by the sink, a pan on top.
    const dishes=pile(1.9,.9,.13);
    for(let i=0;i<4;i++)add(dishes,new T.CylinderGeometry(.12,.1,.022,16),china,(i%2)*.012,.011+i*.024,0);
    add(dishes,new T.CylinderGeometry(.1,.09,.07,14),new T.MeshStandardMaterial({color:0x8d9092,metalness:.6,roughness:.4}),.26,.035,.04);
    // A shirt on the bedroom floor, a towel over the sofa's arm, his shorts at the foot of the bed.
    const shirt=pile(-1.75,.004,-1.9);model(shirtUrl,shirt,0,0,0,.6);
    const towel=pile(-3.3,.47,.28);model(towelUrl,towel,0,0,0,1.2);
    const shorts=pile(-2.35,.004,-2.55);add(shorts,new T.BoxGeometry(.4,.03,.3),flat(0x26364f,.95),0,.015,0,.4);add(shorts,new T.BoxGeometry(.18,.03,.24),flat(0x26364f,.95),-.14,.02,.2,.9);
    const clutter = {pizza,cans,dishes,shirt,towel,shorts};
    for (const [name, piece] of Object.entries(clutter)) piece.name = name;
    casaProps.mess=Object.values(clutter);
    inn.flush(k);dusk.flush(k);
    k.inside=false;

    // ---- Out on the balcony: two chairs and a crate between them, plants in what there was to plant them in, the washing ----
    put(.25,-4,5.35,plasticChair);put(-.3,-2.75,5.3,plasticChair);crate(k,-3.38,5.5,0,0xd9b02c);
    low({x:-4,z:5.35,w:.44,d:.44});low({x:-2.75,z:5.3,w:.44,d:.44});low({x:-3.38,z:5.5,w:.44,d:.33});
    for(const [x,z] of [[-3.45,5.45],[-3.3,5.58]])k.part("column","glass",0x5a3a1c,x,.41,z,.06,.22,.06);
    k.plant(2.45,0,6.15,.8,31);k.plant(1.85,0,6.2,.55,32);k.plant(2.5,0,4.85,.65,33);k.plant(-.1,0,6.2,.5,34);
    washing(k,[.6,2.05,6.45],[2.78,2.05,4.75],5,4);k.part("column","metal",iron,.6,1.03,6.45,.03,2.06,.03);
  },
  tick(dt,s){
    clock+=dt;
    updateSpray(clock);
    for(const kite of kites){
      const t=clock*.5+kite.phase;
      kite.mesh.position.set(kite.x+Math.sin(t)*3.2,kite.y+Math.sin(t*1.7)*1.4,kite.z+Math.cos(t*.8)*2);kite.mesh.rotation.set(0,Math.sin(t*.6)*.5,Math.sin(t)*.35);
    }
    if(gaming)race(clock);
    if(!dog)return;
    dog.mixer.update(dt);
    // He turns to whoever is near, and every so often does his play bow.
    const c=Math.cos(casa.yaw),n=Math.sin(casa.yaw),dx=s.x-casa.x,dz=s.z-casa.z,x=dx*c-dz*n-dog.root.position.x,z=dx*n+dz*c-dog.root.position.z;
    if(Math.hypot(x,z)<4.5&&Math.hypot(x,z)>.6){const e=Math.atan2(x,z)-dog.root.rotation.y;dog.root.rotation.y+=Math.atan2(Math.sin(e),Math.cos(e))*Math.min(1,dt*2.2);}
    if((dog.next-=dt)<0){dog.next=14+Math.random()*10;dog.idle.fadeOut(.3);dog.play.reset().fadeIn(.3).play();}
  },
};
