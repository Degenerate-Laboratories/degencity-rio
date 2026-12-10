import {
  Box3,BoxGeometry,CanvasTexture,Color,Group,InstancedMesh,Matrix4,MeshBasicMaterial,MeshStandardMaterial,
  Object3D,PlaneGeometry,Quaternion,Sphere,SphereGeometry,SRGBColorSpace,Vector3,type BufferGeometry,type Material,
} from "three";
import {MeshBasicNodeMaterial} from "three/webgpu";
import {color as colorNode} from "three/tsl";
import {cityNight,lampGlow} from "./city-materials";
import {dimensions,lorry,prepared,responders,type BodyType,type TrafficPose} from "./traffic-fleet";
import {proceduralModels} from "../gyms/driving/car-geometry";
import {CastPerson} from "../client/cast-person";
import {trafficModel} from "./traffic-model";
import {uploadFirst} from "./instance-upload";

const local=(x:number,y:number,z:number,w=1,h=1,d=1)=>new Matrix4().makeScale(w,h,d).setPosition(x,y,z);
const bodyTypes=Object.keys(dimensions) as BodyType[];
type Batch={mesh:InstancedMesh;filter:(v:TrafficPose)=>boolean;local:Matrix4;wheel?:Vector3;front:boolean;paint:boolean;count:number;box:Box3;paints:number[];repaint:boolean};
/** Coachwork within this many metres of the camera casts the sun's shadow. Nothing else in traffic casts. */
export function contactShadow() {
  const canvas=document.createElement("canvas");canvas.width=64;canvas.height=128;
  const ctx=canvas.getContext("2d")!;
  ctx.scale(32,64);ctx.translate(1,1);
  const gradient=ctx.createRadialGradient(0,0,.31,0,0,1);
  gradient.addColorStop(0,"rgba(23,23,24,.56)");gradient.addColorStop(.68,"rgba(26,26,28,.31)");gradient.addColorStop(1,"rgba(26,26,27,0)");
  ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);
  return new CanvasTexture(canvas);
}
function displayTexture(destination:string) {
  const c=document.createElement("canvas");c.width=256;c.height=38;
  const ctx=c.getContext("2d")!;
  ctx.fillStyle="#161c1a";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="#edb55c";ctx.font="bold 25px monospace";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(destination,128,20);
  for(let x=0;x<c.width;x+=3){ctx.fillStyle="rgba(21,25,22,.21)";ctx.fillRect(x,0,1,c.height);}
  const tex=new CanvasTexture(c);tex.colorSpace=SRGBColorSpace;return tex;
}

export function createTrafficArt(max:number) {
  const group=new Group();group.name="Ambient road traffic";
  const batches:Batch[]=[], ownedMaterials:Material[]=[];
  const box=new BoxGeometry(1,1,1),sphere=new SphereGeometry(1,12,8),board=new PlaneGeometry(1,1),ground=new PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const shadowTex=contactShadow(),busDisplays=["CENTRO","COPACABANA","BOTAFOGO"].map(displayTexture);
  const shadow=new MeshBasicMaterial({transparent:true,map:shadowTex,depthWrite:false,toneMapped:false});
  const paint=new MeshStandardMaterial({roughness:.39,metalness:.33});
  const window=new MeshStandardMaterial({color:0x4b616b,roughness:.25,metalness:.39});
  const navy=new MeshStandardMaterial({color:0x20345e,roughness:.43});
  const taxiLamp=new MeshStandardMaterial({color:0xf6d893,roughness:.36});
  const frontLamp=new MeshStandardMaterial({color:0xe6e5d7,emissive:0xfff0d3,emissiveIntensity:.29,roughness:.17});
  const stopLamp=new MeshBasicMaterial({color:0xff4027,toneMapped:false});
  const reverseLamp=new MeshBasicMaterial({color:0xf4f6ff,toneMapped:false});
  const amber=new MeshBasicMaterial({color:0xffb036,toneMapped:false});
  const beacons=[new MeshBasicMaterial({color:0xff2a2a,toneMapped:false}),new MeshBasicMaterial({color:0x2f6bff,toneMapped:false})];
  // After-dark lamp lenses, one pair of instanced quads per body type: unlit basic materials that scale with the day
  // clock (lampGlow), so no real lights are involved. Hidden outright by day (see update).
  const headGlow=new MeshBasicNodeMaterial({toneMapped:false}),tailGlow=new MeshBasicNodeMaterial({toneMapped:false});
  headGlow.colorNode=colorNode(0xfff0cf).mul(lampGlow.mul(2.4));
  tailGlow.colorNode=colorNode(0xff1a0a).mul(lampGlow.mul(1.5));
  const nightBatches:Batch[]=[];
  ownedMaterials.push(headGlow,tailGlow,paint,window,navy,taxiLamp,frontLamp,stopLamp,reverseLamp,amber,shadow,...beacons);
  let disposed=false;

  function batch(name:string,geo:BufferGeometry,mat:Material,at:Matrix4,filter:Batch["filter"],tint=false,wheel?:Vector3,front=false) {
    const mesh=new InstancedMesh(geo,mat,max);mesh.name=name;
    // Only the painted body casts: the sun's shadow pass draws about one batch per body type instead of 60-80.
    mesh.count=0;mesh.castShadow=tint;mesh.receiveShadow=geo!==ground;
    // Culled as one sphere round the cars the batch draws, which update() refits each frame: a body type with no
    // car in view, or none inside the sun's shadow box, is skipped by that pass.
    mesh.boundingSphere=new Sphere();group.add(mesh);
    // Instances keep the order of the car list: reordering slots gives the anti-aliasing's motion vectors a bad frame.
    const b={mesh,filter,local:at,wheel,front,paint:tint,count:0,box:new Box3(),paints:[],repaint:false};
    batches.push(b);return b;
  }
  for(const kind of bodyTypes){
    const accepts=(v:TrafficPose)=>v.type===kind;
    const {width,length}=dimensions[kind],bike=kind==="bike",bus=kind==="bus",van=kind==="van";
    const proxies=[
      batch(kind+" proxy body",box,paint,local(0,bus?1.25:.54,0,width*.94,bus?2.3:.68,length*.96),accepts,true),
      batch(kind+" proxy glass",box,window,local(0,bus?2.02:1.09,.03,width*.82,bus?.79:van?.88:.54,length*(bus?.95:.52)),accepts),
    ];
    trafficModel(kind).then(parts=>{
      if(disposed)return;
      for(const p of parts)batch(kind+" "+p.role,p.geometry,p.material,p.local,accepts,p.role==="coachwork",p.pivot,p.role.startsWith("wheel-F"));
      for(const proxy of proxies){proxy.mesh.removeFromParent();proxy.mesh.dispose();batches.splice(batches.indexOf(proxy),1);}
    }).catch(()=>{ /* The instance proxies keep the road populated during an asset error. */ });
    batch(kind+" contact",ground,shadow,local(0,.087,0,width*1.7,1,length*1.25),accepts).mesh.renderOrder=1;
    // A responding vehicle's roof beacons light in turn while it is on a call.
    if(responders.includes(kind))for(const [i,sign] of [-1,1].entries())
      batch(kind+" beacon",box,beacons[i],local(sign*width*.22,dimensions[kind].height+.07,length*.08,width*.3,.13,.2),v=>accepts(v)&&v.flash===i+1);
    // Night lamps for every body: the +Z nose gets warm white lenses, the tail red ones, low on the body at the track
    // width. Code-modelled bodies already glow through their own lamp materials, so they skip these.
    if(!proceduralModels.has(kind)){
      const y=bike?.93:bus?.9:kind==="van"||kind==="blindado"||lorry(kind)?.85:Math.max(.45,Math.min(.72,dimensions[kind].height*.4));
      const x=bike?0:width*.34,w=bike?.16:lorry(kind)||bus?.3:.26;
      for(const sign of bike?[0]:[-1,1]){
        nightBatches.push(batch(kind+" night headlight",box,headGlow,local(x*sign,y,length/2-.02,w,.1,.1),accepts));
        nightBatches.push(batch(kind+" night taillight",box,tailGlow,local(x*sign,bike?.73:y,-length/2+.02,w,.1,.1),accepts));
      }
    }
    // Code-modelled bodies carry their own head/tail lamps, but their brake + reverse lamps must react to the driver.
    // Traffic space: the body faces +Z, so the tail is at −Z; the tail bar sits at y≈0.6.
    if(proceduralModels.has(kind)){
      // Proud of the tail (the body rear sits at −length/2): the bright bar reads over the dark resting tail.
      const tailZ=-(length/2+0.06);
      batch(kind+" stop lamp",box,stopLamp,local(0,.6,tailZ,width*.56,.11,.05),v=>accepts(v)&&v.braking);
      for(const sign of [-1,1])
        batch(kind+" reverse lamp",box,reverseLamp,local(sign*width*.2,.49,tailZ,.13,.07,.05),v=>accepts(v)&&!!v.reversing);
      continue;
    }
    // Prepared bodies carry their own lamps.
    if(prepared(kind))continue;
    const lampY=bike?.93:bus?.86:van?.72:.57;
    const lampWidth=bike?.16:bus?.27:.22;
    const front=bike?.683:bus?5.968:length*.485;
    for(const sign of bike?[0]:[-1,1]){
      batch(kind+" headlamp",box,frontLamp,local(width*.346*sign,lampY,front,lampWidth,bike?.13:.065,.035),accepts);
      batch(kind+" stop lamp",box,stopLamp,local(width*.35*sign,bike?.73:lampY,-length*.491,lampWidth,.073,.027),v=>accepts(v)&&v.braking);
    }
    for(const sign of [-1,1]){
      const x=-sign*width*(bike?.32:.445),show=(v:TrafficPose)=>accepts(v)&&v.signal===sign;
      batch(kind+" front indicator",box,amber,local(x,lampY,front,bike?.055:.087,.068,.037),show);
      batch(kind+" rear indicator",box,amber,local(x,bike?.72:lampY,-length*.49,bike?.055:.087,.068,.037),show);
    }
  }
  const taxi=(v:TrafficPose)=>v.taxi;
  batch("Taxi roof light",box,taxiLamp,local(0,1.54,0,.47,.145,.22),taxi);
  for(const side of [-1,1])batch("Taxi door stripe",box,navy,local(side*.88,.78,-.03,.023,.072,2.24),taxi);
  for(const [i,tex] of busDisplays.entries()){
    const mat=new MeshBasicMaterial({map:tex});ownedMaterials.push(mat);
    batch("Destination "+i,board,mat,local(0,2.71,5.963,1.65,.25,1),v=>v.type==="bus"&&v.badge===i);
  }
  const riders=new Map<TrafficPose,CastPerson>();
  const transform=new Object3D(),wheel=new Object3D(),world=new Matrix4(),color=new Color();
  const yaw=new Quaternion(),spin=new Quaternion(),axisX=new Vector3(1,0,0),axisY=new Vector3(0,1,0);
  return {group,update(cars:readonly TrafficPose[]){
    const bikes=new Set(cars.filter(car=>car.type==="bike" && !car.driverTaken));
    for(const [car,rider] of riders)if(!bikes.has(car)){rider.dispose();riders.delete(car);}
    for(const b of batches){b.count=0;b.box.makeEmpty();}
    {
      for(const car of cars){
        transform.position.set(car.x,car.y+.026,car.z);
        transform.rotation.set(car.pitch,Math.PI-car.yaw,car.roll,"YXZ");transform.updateMatrix();
        if(car.type==="bike" && !car.driverTaken){
          let rider=riders.get(car);
          if(!rider){rider=new CastPerson(car.badge%2?"city-motoboy":"rafa","rider",group,car.badge);rider.pose="seat";rider.motorcycleClip="motorcycle";rider.root.userData.vehicle=car;riders.set(car,rider);}
          if(rider.health>0){
            rider.root.position.copy(transform.position);
            rider.root.quaternion.copy(transform.quaternion);
          }
        }
        spin.setFromAxisAngle(axisX,car.wheelAngle);yaw.setFromAxisAngle(axisY,-car.steer);
        for(const b of batches){
          if(!b.filter(car))continue;
          let local=b.local;
          if(b.wheel){
            wheel.position.copy(b.wheel);wheel.quaternion.copy(spin);if(b.front)wheel.quaternion.premultiply(yaw);
            wheel.updateMatrix();local=wheel.matrix;
          }
          b.mesh.setMatrixAt(b.count,world.multiplyMatrices(transform.matrix,local));
          // Paint is written only when a slot changes hands to a car of another colour.
          if(b.paint&&b.paints[b.count]!==car.paint){b.paints[b.count]=car.paint;b.mesh.setColorAt(b.count,color.setHex(car.paint));b.repaint=true;}
          b.count++;b.box.expandByPoint(transform.position);
        }
      }
    }
    const dark=cityNight.value>.1;
    for(const b of batches){
      b.mesh.count=b.count;b.mesh.visible=b.count>0&&(dark||!nightBatches.includes(b));uploadFirst(b.mesh.instanceMatrix,b.count);
      // 8 m covers the longest body (the bus) about any car centre.
      if(b.count){b.box.getBoundingSphere(b.mesh.boundingSphere!);b.mesh.boundingSphere!.radius+=8;}
      if(b.repaint&&b.mesh.instanceColor){uploadFirst(b.mesh.instanceColor,b.count);b.repaint=false;}
    }
  },dispose(){
    disposed=true;for(const rider of riders.values())rider.dispose();riders.clear();group.removeFromParent();
    for(const b of batches)b.mesh.dispose();
    for(const geo of [box,sphere,board,ground])geo.dispose();
    for(const mat of ownedMaterials)mat.dispose();
    shadowTex.dispose();for(const tex of busDisplays)tex.dispose();
  }};
}
