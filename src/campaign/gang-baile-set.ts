// The baile dressing on the quadra (docs/GANG-ROUTE.md §3, §6 G6), on only when the route has the baile on: new
// triangle bunting, a projector throwing a face onto the whitewashed end wall, the DJ's booth with its lit LED sign, the
// LED speaker rig at the far end, a crowd on the court and emissive fixtures. At dawn the same court is the end of
// the night: the music off, the bunting half down, cans and cups on the slab, the crowd on the walls with phones out.
// In the quadra's frame (gang-places.ts quadraFrame): local +x along the court to the white end wall, −z the road side
// with the gate between x 1.5 and 6.5, +z the uphill wall with the crew's step.
import * as T from "three/webgpu";
import {CastPerson,sitLift} from "../client/cast-person";
import type {Pose} from "../client/cast-person";
import {VenueKit,borrowVenueLights,random,type VenueBatches} from "../world/venue-kit";
import {solid,type GangSet} from "./gang-compound";
import {frameMark,gangCompound,quadraFrame} from "./gang-places";
import type {CampaignContext} from "./types";

/** Street skins for a baile crowd: never the Corujas' (`coruja-*`), Aurélio's people (`crew-*`), `streetwalker-*` or
 *  `stripper-*` (GANG-ROUTE §5), and no named cast. */
export const baileSkins=["bikini-copacabana","bikini-leme","bikini-barra","bikini-ipanema","bikini-arpoador","beach-altinha",
  "beach-volley","city-student","city-motoboy","local-biscoito","local-flanelinha","protester-drummer","protester-resident"];
/** The face the projector throws on the end wall: a fictional MC in profile, magenta and cyan, the night's name under her. */
let faceCanvas:HTMLCanvasElement|undefined;
function projectedFace(){
  if(faceCanvas)return new T.CanvasTexture(faceCanvas);
  const cv=document.createElement("canvas");cv.width=1024;cv.height=640;
  const g=cv.getContext("2d")!,rnd=random(2207);
  const bg=g.createLinearGradient(0,0,1024,640);bg.addColorStop(0,"#1a0626");bg.addColorStop(1,"#03202c");
  g.fillStyle=bg;g.fillRect(0,0,1024,640);
  // Her hair: a big cloud of curls behind the head.
  g.fillStyle="#2a0a3a";
  for(let i=0;i<70;i++){const a=rnd()*Math.PI*2,r=60+rnd()*150;g.beginPath();g.arc(420+Math.cos(a)*r*.9,250+Math.sin(a)*r*.8,30+rnd()*40,0,Math.PI*2);g.fill();}
  // The profile, facing right: brow, nose, lips, chin, throat.
  const face=g.createLinearGradient(380,120,640,520);face.addColorStop(0,"#ff3fa0");face.addColorStop(.6,"#c02f8a");face.addColorStop(1,"#3fd0ff");
  g.fillStyle=face;g.beginPath();
  g.moveTo(430,110);g.bezierCurveTo(520,100,575,150,585,215);g.lineTo(588,240);g.lineTo(628,300);g.lineTo(600,312);
  g.bezierCurveTo(606,330,600,340,592,344);g.bezierCurveTo(610,352,606,368,590,372);g.bezierCurveTo(596,395,585,420,550,428);
  g.bezierCurveTo(520,432,505,440,500,470);g.lineTo(505,600);g.lineTo(360,600);g.bezierCurveTo(380,520,360,460,350,400);
  g.bezierCurveTo(330,300,350,140,430,110);g.fill();
  // Eye, lash, a hoop earring, light on the cheek.
  g.strokeStyle="#16061f";g.lineWidth=7;g.beginPath();g.moveTo(548,232);g.quadraticCurveTo(565,226,578,236);g.stroke();
  g.lineWidth=4;for(let i=0;i<4;i++){g.beginPath();g.moveTo(552+i*7,230);g.lineTo(548+i*9,218);g.stroke();}
  g.strokeStyle="#ffd23f";g.lineWidth=9;g.beginPath();g.arc(452,350,38,0,Math.PI*2);g.stroke();
  g.fillStyle="rgba(255,255,255,.18)";g.beginPath();g.ellipse(530,290,40,26,-.4,0,Math.PI*2);g.fill();
  // Halftone over everything, the way a cheap projector throws it.
  const tile=document.createElement("canvas");tile.width=9;tile.height=18;
  const dots=tile.getContext("2d")!;
  dots.fillStyle="rgba(0,0,0,.28)";
  for(const [x,y] of [[0,0],[9,0],[4.5,9],[0,18],[9,18]]){
    dots.beginPath();dots.arc(x,y,1.6,0,Math.PI*2);dots.fill();
  }
  g.fillStyle=g.createPattern(tile,"repeat")!;g.fillRect(0,0,cv.width,cv.height);
  g.font="900 82px Impact, 'Arial Black', sans-serif";g.textAlign="center";g.fillStyle="#ffd23f";
  g.fillText("BAILE DO MARIMBONDO",512,612);
  faceCanvas=cv;
  return new T.CanvasTexture(cv);
}
function bunting(k:VenueKit,hw:number,down:boolean){
  const colours=[0xff3fa0,0x3fd0ff,0xffd23f,0x45d16a,0xffffff,0xff7a2f],rnd=random(5469);
  const strands:[number,number,number,number][]=[[-hw,-6,hw,6],[-hw,6,hw,-6],[-hw,-2,hw,-2],[-hw,2.5,hw,2.5]];
  for(const [si,[ax,az,bx,bz]] of strands.entries()){
    const fallen=down&&si%2===1,n=Math.floor(Math.hypot(bx-ax,bz-az)/.5);
    for(let i=0;i<=n;i++){
      const t=i/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,sag=Math.sin(t*Math.PI)*.9;
      const y=fallen?.03+rnd()*.05:6.1-sag;
      if(fallen)k.part("blade","paint",colours[i%colours.length],x+rnd()*.3,y,z+rnd()*.3,.3,.03,.36,0,rnd()*3,0);
      else {
        k.part("blade","paint",colours[i%colours.length],x,y-.22,z,.3,.38,.02,0,Math.atan2(bx-ax,bz-az)+Math.PI/2,Math.PI);
        if(!down&&i%4===2)k.part("ball","light",0xffe9c5,x,y,z,.13,.17,.13);
      }
    }
    if(!fallen){
      let last:[number,number,number]=[ax,6.1,az];
      for(let j=1;j<=8;j++){
        const t=j/8,next:[number,number,number]=[ax+(bx-ax)*t,6.1-Math.sin(t*Math.PI)*.9,az+(bz-az)*t];
        k.beam(0x222222,last,next,.008);last=next;
      }
    }
  }
}

export type Baile=GangSet&{
  /** Night: the court is live. Dawn: the end of the night. */
  mode:"night"|"dawn";
  named:Record<"bruna"|"tiziu"|"neblina"|"thais"|"biel"|"neide"|"kaua",CastPerson>;
  crowd:CastPerson[];
  projector?:T.Mesh;
  /** Floodlight lenses on the uphill poles. */
  floods:T.Mesh[];
  pulse(dt:number):void;
};
type Spot=readonly [string,number,number,number,Pose,number?];

/** The baile on the quadra. `night` dresses the party; `dawn` the morning after, for the batismo. */
export function buildBaile(c:CampaignContext,mode:"night"|"dawn",batches:VenueBatches):Baile{
  const {w,d,y:base}=gangCompound.quadra,hw=w/2,hd=d/2,k=new VenueKit(batches),rnd=random(mode==="night"?2200:530);
  const night=mode==="night";
  bunting(k,hw,!night);
  // The LED speaker rig at the far (south-east, −x) end: two stacks, LED strips down their faces.
  for(const z of [-4.2,4.2]){
    for(let row=0;row<3;row++){k.box(0x111113,-hw+1.1,.5+row*.95,z,.9,.92,1.6,"paint");
      for(const dz of [-.4,.4])k.part("column","metal",0x2b2c30,-hw+1.57,.5+row*.95,z+dz,.62,.04,.62,0,0,Math.PI/2);}
    for(const dz of [-.86,.86])k.box(night?0x3fd0ff:0x1e2a30,-hw+1.58,1.45,z+dz,.03,2.8,.06,night?"light":"paint");
  }
  // The DJ's booth on the uphill side near the far end, with its LED sign.
  const bx=-7.6,bz=hd-2.6;
  k.box(0x18181a,bx,.55,bz,2.4,1.1,.9,"paint");k.box(0x2a2a2d,bx,1.12,bz,2.2,.06,.7,"metal");
  for(const dx of [-.6,.6])k.part("column","metal",0x111111,bx+dx,1.17,bz,.5,.03,.5);
  k.box(0x231425,bx,1.9,bz+.45,2.4,.5,.08,"paint");
  if(night)k.label("DJ TONINHO",bx,1.9,bz+.4,2.3,.42,"#32102e","#fff6ff",true).rotation.y=Math.PI;
  for(const dx of [-1.1,1.1])k.beam(0x9aa0a6,[bx+dx,0,bz+.45],[bx+dx,1.7,bz+.45],.03);
  // The projector on a scaffold tower in front of the rig, pointed at the white end wall.
  k.beam(0x9aa0a6,[-hw+3.2,0,0],[-hw+3.2,4.2,0],.05);k.box(0x2a2a2d,-hw+3.2,4.35,0,.5,.3,.4,"metal");
  k.part("column","glass",0xe8f6ff,-hw+3.48,4.35,0,.12,.04,.12,0,0,Math.PI/2);
  // Neide's grill out front of her kiosk, coals glowing, and her cool box.
  k.box(0x2c2c2c,9.5,.8,-3.9,1.1,.12,.45,"metal");
  for(const [a,b] of [[-.5,-.2],[.5,-.2],[.5,.2],[-.5,.2]])k.beam(0x2c2c2c,[9.5+a,0,-3.9+b],[9.5+a,.8,-3.9+b],.015);
  if(night)k.box(0xff6a2a,9.5,.88,-3.9,1,.04,.38,"light");
  k.box(0x2e8bd8,10.9,.25,-4.3,.7,.5,.45,"paint");
  // The litter of the end of the night.
  if(!night)for(let i=0;i<140;i++){
    const x=(rnd()-.5)*(w-2),z=(rnd()-.5)*(d-2.5);
    if(rnd()<.5)k.part("column","metal",[0xd8322a,0xc0c0c0,0x2e5fb1,0xf0c419][i%4],x,.06,z,.065,.12,.065,Math.PI/2,rnd()*3,0);
    else k.part("column","paint",0xf6f6f2,x,.05,z,.08,.1,.08,Math.PI/2*(rnd()<.6?1:0),rnd()*3,0);
  }
  k.block(9.5,-3.9,1.1,.45);
  const set=k.finish({x:quadraFrame.x,y:base,z:quadraFrame.z,yaw:quadraFrame.yaw});
  // The projection on the end wall: an unlit picture so it reads as light thrown on paint.
  let projector:T.Mesh|undefined;
  if(night){
    const map=projectedFace();map.colorSpace=T.SRGBColorSpace;
    const mat=new T.MeshBasicMaterial({map,toneMapped:false,transparent:true,opacity:.92});
    projector=k.custom(new T.PlaneGeometry(9.6,6),mat,hw-.02,3.4,0);
    projector.receiveShadow=false;projector.rotation.y=-Math.PI/2;
  }
  // The two floodlights on the uphill poles stay on through the batismo.
  const floods:T.Mesh[]=[];
  for(const fx of [-8,8]){
    const lens=new T.Mesh(new T.BoxGeometry(1.22,.38,.05),new T.MeshStandardMaterial({color:0xfff6d8,emissive:0xfff2c8,emissiveIntensity:night?1.2:2.4}));
    lens.position.set(fx,10.2,hd-1.95);set.group.add(lens);floods.push(lens);
  }
  // Warm string lights cross the dance floor. The speaker wall casts cyan, the
  // projection throws pink back at the dancers. At dawn only the floods stay on.
  const at=(x:number,y:number,z:number)=>({...frameMark(quadraFrame,x,z,""),y:base+y});
  const wash=borrowVenueLights(c.scene,night?[
    [at(1,5,-2),0xffe0bd,25,15],
    [at(-7,3.8,2.5),0x42caff,32,13],
    [at(8,4,1.5),0xff4b9b,35,14],
  ]:[
    [at(-8,9.5,5.8),0xffe3b5,44,24],
    [at(8,9.5,5.8),0xffe3b5,44,24],
    [at(1,5,-2),0xffe9da,14,12],
  ]);
  // Cross-fade the two coloured washes every four beats of the 150 BPM track.
  // Leave the overhead key steady so faces never disappear into a strobe.
  let phase=0;
  const pulse=(dt:number)=>{
    if(!night)return;
    phase+=dt*Math.PI*150/60/4;
    const mix=Math.sin(phase)*5;
    const [,blue,pink]=wash.lamps;
    if(blue)blue.intensity=29+mix;
    if(pink)pink.intensity=30-mix;
  };
  const person=(id:string,x:number,z:number,yaw:number,pose:Pose,y=0,seed=0)=>{
    const p=new CastPerson(id,"campaign",c.scene,seed),at=frameMark(quadraFrame,x,z,"");
    p.root.position.set(at.x,base+y+(pose==="seat"?sitLift:0),at.z);p.root.rotation.y=quadraFrame.yaw+yaw;p.pose=pose;
    return p;
  };
  const toward=(x:number,z:number,tx:number,tz:number)=>Math.atan2(tx-x,tz-z);
  const crew:Spot[]=night?[
    ["passista-gold",-1,-.5,0,"dance"],["serginho",-3,hd-.9,Math.PI,"idle",.5],["davi-19",-4.6,hd-.75,Math.PI,"seat",.5],
    ["carol",-5.4,hd-.9,Math.PI,"idle",.5],["gilvan-30",4,-hd+.9,0,"idle"],["protester-teacher",10.6,-3.6,0,"idle"],
    ["city-motoboy",bx+.2,bz-.8,Math.PI,"dance"],
  ]:[
    ["passista-gold",-6,hd-.9,Math.PI,"idle",.5],["serginho",3,2.5,Math.PI,"fight"],["davi-19",-4.2,hd-.9,Math.PI,"idle",.5],
    ["carol",-5,hd-.9,Math.PI,"idle",.5],["gilvan-30",-1,2.6,Math.PI,"fight"],["protester-teacher",10.2,-3.4,Math.PI*.8,"idle"],
    ["city-motoboy",2.4,hd-1.4,Math.PI,"film"],
  ];
  // The night's crowd dances in the middle of the court, the gate path and Neide's corner left clear.
  const crowd:CastPerson[]=[];
  if(night){
    for(let i=0;crowd.length<18&&i<400;i++){
      const x=-hw+4+rnd()*(w-9),z=-hd+1.4+rnd()*(d-4.4);
      if(x>0&&z<-2)continue;
      if(crowd.some(p=>{const a=frameMark(quadraFrame,x,z,"");return Math.hypot(p.root.position.x-a.x,p.root.position.z-a.z)<1.05;}))continue;
      const p=person(baileSkins[crowd.length%baileSkins.length],x,z,toward(x,z,hw,0)+(rnd()-.5)*1.6,"dance",0,300+crowd.length);
      p.speed=.85+rnd()*.35;p.crowdLod=true;crowd.push(p);
    }
  }else{
    // Morning: the last of the night on the walls and the step, phones out.
    const spots:[number,number][]=[];
    for(let x=-hw+2;x<hw-2;x+=1.3)spots.push([x,hd-1.35]);
    for(let z=-hd+1.6;z<hd-2;z+=1.2)spots.push([hw-.9,z]);
    for(let z=-hd+1.6;z<hd-2;z+=1.4)spots.push([-hw+2.4,z]);
    for(const [i,[x,z]] of spots.entries()){
      if(i%2&&crowd.length>24||crew.some(([,cx,cz])=>Math.hypot(cx-x,cz-z)<1.2))continue;
      const p=person(baileSkins[i%baileSkins.length],x,z,toward(x,z,-1,0),i%3?"film":"idle",x>-hw+2.5&&z>hd-2?.5:0,500+i);
      p.crowdLod=true;crowd.push(p);
    }
  }
  const [bruna,tiziu,neblina,thais,biel,neide,kaua]=crew.map(([id,x,z,yaw,pose,y],i)=>{const p=person(id,x,z,yaw,pose,y??0,700+i);p.forced=i<5;return p;});
  const colliders:(()=>void)[]=[];
  solid(c,quadraFrame,base,colliders,9.5,.44,-3.9,1.1,.88,.45);
  return {...set,release:wash.release,pulse,colliders,cast:[...crowd,bruna,tiziu,neblina,thais,biel,neide,kaua],mode,crowd,projector,floods,
    named:{bruna,tiziu,neblina,thais,biel,neide,kaua}};
}
