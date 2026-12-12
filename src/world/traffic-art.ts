import {
  Box3,BoxGeometry,CanvasTexture,CircleGeometry,Color,Float32BufferAttribute,Group,InstancedBufferAttribute,InstancedMesh,Matrix4,MeshBasicMaterial,
  MeshStandardMaterial,Object3D,PlaneGeometry,Quaternion,Sphere,SphereGeometry,SRGBColorSpace,Vector3,type BufferAttribute,type BufferGeometry,
  type Material,
} from "three";
import {MeshBasicNodeMaterial,MeshStandardNodeMaterial} from "three/webgpu";
import {attribute,float,mix,positionLocal,select,vec3} from "three/tsl";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {cityNight,lampGlow} from "./city-materials";
import {dimensions,lorry,prepared,responders,type BodyType,type TrafficPose} from "./traffic-fleet";
import {proceduralModels} from "../gyms/driving/car-geometry";
import {CastPerson} from "../client/cast-person";
import {farBody,trafficModel} from "./traffic-model";
import {uploadFirst} from "./instance-upload";

const local=(x:number,y:number,z:number,w=1,h=1,d=1)=>new Matrix4().makeScale(w,h,d).setPosition(x,y,z);
const bodyTypes=Object.keys(dimensions) as BodyType[];
/** Lamp state bits, one float per car: brake, reverse, left and right indicator, the two beacon sides, after dark. */
const BRAKE=1,REVERSE=2,LEFT=4,RIGHT=8,BEACON=16,NIGHT=64;
// A body with a merged far model draws it beyond farOut metres from the camera, and its full parts again inside farIn.
// The far body casts too: the sun's shadow box (light.ts) reaches about 150 m ahead and 180 m to the side.
const farOut=120,farIn=105;
type Piece={local:Matrix4;wheel?:Vector3;front:boolean};
/** level: 0 at any range, 1 near only, 2 far only. paint: the attribute the car's paint goes into. state: lamp bits per car. */
type Batch={mesh:InstancedMesh;filter:(v:TrafficPose)=>boolean;pieces:Piece[];level:number;count:number;box:Box3;
  paint?:BufferAttribute;paints:number[];repaint:boolean;state?:BufferAttribute;bits:number;lit:boolean;restate:boolean};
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
  const ownedMaterials:Material[]=[];
  const box=new BoxGeometry(1,1,1),sphere=new SphereGeometry(1,12,8),board=new PlaneGeometry(1,1),ground=new PlaneGeometry(1,1).rotateX(-Math.PI/2);
  const shadowTex=contactShadow(),busDisplays=["CENTRO","COPACABANA","BOTAFOGO"].map(displayTexture);
  const shadow=new MeshBasicMaterial({transparent:true,map:shadowTex,depthWrite:false,toneMapped:false});
  const paint=new MeshStandardMaterial({roughness:.39,metalness:.33});
  const window=new MeshStandardMaterial({color:0x4b616b,roughness:.25,metalness:.39});
  const navy=new MeshStandardMaterial({color:0x20345e,roughness:.43});
  const taxiLamp=new MeshStandardMaterial({color:0xf6d893,roughness:.36});
  const frontLamp=new MeshStandardMaterial({color:0xe6e5d7,emissive:0xfff0d3,emissiveIntensity:.29,roughness:.17});
  // Every lamp that switches with the car (brake, reverse, indicators, beacons, the after-dark lenses) is one merged
  // geometry per body type, drawn once for all its cars: each lens carries its state bit and colour, each car its
  // lamp bits, and a lens whose bit is off collapses to a point. The after-dark lenses scale with the day clock
  // (lampGlow), so no real lights are involved; by day they are off with the NIGHT bit.
  const lamp=new MeshBasicNodeMaterial({toneMapped:false}),bit=attribute("lampBit","float");
  lamp.positionNode=positionLocal.mul(attribute("carState","float").div(bit).floor().mod(2));
  lamp.colorNode=attribute("color","vec3").mul(select(bit.greaterThan(BEACON*2),lampGlow,float(1)));
  // A distant car's merged body (traffic-model farBody): baked colours, the car's paint on its paintwork only.
  const far=new MeshStandardNodeMaterial(),finish=attribute("finish","vec3");
  far.colorNode=attribute("color","vec3").mul(mix(vec3(1),attribute("paint","vec3"),finish.x));
  far.roughnessNode=finish.y;far.metalnessNode=finish.z;
  ownedMaterials.push(lamp,far,paint,window,navy,taxiLamp,frontLamp,shadow);
  const ownedGeometries:BufferGeometry[]=[],farKinds=new Set<BodyType>(),distant=new WeakMap<TrafficPose,boolean>();
  const byKind=new Map<BodyType|"",Batch[]>();
  let disposed=false;

  const at=(m:Matrix4):Piece=>({local:m,front:false});
  function batch(kind:BodyType|"",name:string,geo:BufferGeometry,mat:Material,pieces:Piece[],filter:Batch["filter"],tint=false,level=0) {
    const mesh=new InstancedMesh(geo,mat,max*pieces.length);mesh.name=name;
    // Only the painted body casts (near parts or far body): the sun's shadow pass draws about one batch per body type.
    mesh.count=0;mesh.castShadow=tint;mesh.receiveShadow=geo!==ground&&mat!==lamp;
    // Culled as one sphere round the cars the batch draws, which update() refits each frame: a body type with no
    // car in view, or none inside the sun's shadow box, is skipped by that pass.
    mesh.boundingSphere=new Sphere();group.add(mesh);
    // Instances keep the order of the car list: reordering slots gives the anti-aliasing's motion vectors a bad frame.
    const b:Batch={mesh,filter,pieces,level,count:0,box:new Box3(),paints:[],repaint:false,bits:0,lit:false,restate:false};
    // Made before the first draw, so every pipeline built for the batch reads the paint.
    if(tint)b.paint=mesh.instanceColor=new InstancedBufferAttribute(new Float32Array(max*3).fill(1),3);
    if(!byKind.has(kind))byKind.set(kind,[]);
    byKind.get(kind)!.push(b);return b;
  }
  function remove(b:Batch,kind:BodyType){b.mesh.removeFromParent();b.mesh.dispose();byKind.get(kind)!.splice(byKind.get(kind)!.indexOf(b),1);}
  for(const kind of bodyTypes){
    const accepts=(v:TrafficPose)=>v.type===kind;
    const {width,length}=dimensions[kind],bike=kind==="bike",bus=kind==="bus",van=kind==="van";
    const proxies=[
      batch(kind,kind+" proxy body",box,paint,[at(local(0,bus?1.25:.54,0,width*.94,bus?2.3:.68,length*.96))],accepts,true),
      batch(kind,kind+" proxy glass",box,window,[at(local(0,bus?2.02:1.09,.03,width*.82,bus?.79:van?.88:.54,length*(bus?.95:.52)))],accepts),
    ];
    trafficModel(kind).then(parts=>{
      if(disposed)return;
      // Parts sharing a mesh (the wheels on a side) draw as one batch with an instance each.
      const shared=new Map<BufferGeometry,typeof parts>();
      for(const p of parts)shared.set(p.geometry,[...shared.get(p.geometry)??[],p]);
      for(const [geo,ps] of shared)batch(kind,kind+" "+ps[0].role,geo,ps[0].material,
        ps.map(p=>({local:p.local,wheel:p.pivot,front:p.role.startsWith("wheel-F")})),accepts,ps[0].role==="coachwork",1);
      const body=farBody(parts);
      if(body){
        body.setAttribute("paint",new InstancedBufferAttribute(new Float32Array(max*3).fill(1),3));ownedGeometries.push(body);
        const b=batch(kind,kind+" far",body,far,[at(new Matrix4())],accepts,false,2);
        b.paint=body.getAttribute("paint") as BufferAttribute;b.mesh.castShadow=true;
        farKinds.add(kind);
      }
      for(const proxy of proxies)remove(proxy,kind);
    }).catch(()=>{ /* The instance proxies keep the road populated during an asset error. */ });
    batch(kind,kind+" contact",ground,shadow,[at(local(0,.087,0,width*1.7,1,length*1.25))],accepts).mesh.renderOrder=1;
    const lamps:[Matrix4,number,number,number,boolean?][]=[];
    // A responding vehicle's roof beacons light in turn while it is on a call.
    if(responders.includes(kind))for(const [i,sign] of [-1,1].entries())
      lamps.push([local(sign*width*.22,dimensions[kind].height+.07,length*.08,width*.3,.13,.2),[0xff2a2a,0x2f6bff][i],1,BEACON<<i]);
    // Night lamps for every body: the +Z nose gets warm white lenses, the tail red ones, low on the body at the track
    // width. Code-modelled bodies already glow through their own lamp materials, so they skip these.
    if(bike){
      // The commuter's front tyre protrudes 40 cm past its round headlight.
      // Sit the lit faces on the actual lenses, never on the body bounds.
      lamps.push([local(0,.978,.652,.085,.085,1),0xfff0cf,2.4,NIGHT,true],
        [local(0,.818,-.925,.172,.033,.004),0xff1a0a,.8,NIGHT],
        [local(0,.818,-.929,.195,.043,.004),0xff3021,1.6,BRAKE]);
      for(const side of [-1,1]){
        const bit=side>0?LEFT:RIGHT;
        lamps.push([local(side*.172,.877,.596,.054,.032,.008),0xffb036,1,bit],
          [local(side*.168,.771,-.935,.06,.034,.005),0xffb036,1,bit]);
      }
    }else if(van){
      // Cargo van lamp clusters, including the high-mounted centre brake strip.
      lamps.push([local(0,2.179,-2.592,.342,.049,.008),0xff4027,1.2,BRAKE]);
      for(const side of [-1,1]){
        const bit=side>0?LEFT:RIGHT;
        lamps.push([local(side*.698,.874,2.555,.296,.126,.008),0xfff0cf,2.4,NIGHT],
          [local(side*.849,1.126,-2.606,.126,.15,.008),0xff1a0a,.8,NIGHT],
          [local(side*.849,1.24,-2.606,.126,.08,.008),0xff4027,1.4,BRAKE],
          [local(side*.849,.907,-2.606,.126,.063,.008),0xfff5e1,1,REVERSE],
          [local(side*.899,.874,2.555,.075,.126,.008),0xffb036,1,bit],
          [local(side*.849,.996,-2.606,.126,.082,.008),0xffb036,1,bit]);
      }
    }else if(!proceduralModels.has(kind)){
      const y=bus?.9:kind==="blindado"||lorry(kind)?.85:Math.max(.45,Math.min(.72,dimensions[kind].height*.4));
      const x=width*.34,w=lorry(kind)||bus?.3:.26;
      for(const sign of [-1,1]){
        lamps.push([local(x*sign,y,length/2-.02,w,.1,.1),0xfff0cf,2.4,NIGHT]);
        lamps.push([local(x*sign,y,-length/2+.02,w,.1,.1),0xff1a0a,1.5,NIGHT]);
      }
    }
    // Code-modelled bodies carry their own head/tail lamps, but their brake + reverse lamps must react to the driver.
    // Traffic space: the body faces +Z, so the tail is at −Z; the tail bar sits at y≈0.6.
    if(proceduralModels.has(kind)){
      // Proud of the tail (the body rear sits at −length/2): the bright bar reads over the dark resting tail.
      const tailZ=-(length/2+0.06);
      lamps.push([local(0,.6,tailZ,width*.56,.11,.05),0xff4027,1,BRAKE]);
      for(const sign of [-1,1])lamps.push([local(sign*width*.2,.49,tailZ,.13,.07,.05),0xf4f6ff,1,REVERSE]);
    // Prepared bodies carry their own lamps.
    }else if(!prepared(kind)&&!bike&&!van){
      const lampY=bus?.86:.57;
      const lampWidth=bus?.27:.22;
      const front=bus?5.968:length*.485;
      const heads:Piece[]=[];
      for(const sign of [-1,1]){
        heads.push(at(local(width*.346*sign,lampY,front,lampWidth,.065,.035)));
        lamps.push([local(width*.35*sign,lampY,-length*.491,lampWidth,.073,.027),0xff4027,1,BRAKE]);
      }
      batch(kind,kind+" headlamp",box,frontLamp,heads,accepts,false,1);
      for(const sign of [-1,1]){
        const x=-sign*width*.445,side=sign<0?LEFT:RIGHT;
        lamps.push([local(x,lampY,front,.087,.068,.037),0xffb036,1,side]);
        lamps.push([local(x,lampY,-length*.49,.087,.068,.037),0xffb036,1,side]);
      }
    }
    if(lamps.length){
      const geo=mergeGeometries(lamps.map(([where,hex,strength,state,round])=>{
        const g=(round?new CircleGeometry(1,16):box.clone()).applyMatrix4(where),n=g.getAttribute("position").count,c=new Color(hex).multiplyScalar(strength).toArray();
        g.deleteAttribute("uv");g.deleteAttribute("normal");
        g.setAttribute("color",new Float32BufferAttribute(new Float32Array(n*3).map((_,i)=>c[i%3]),3));
        g.setAttribute("lampBit",new Float32BufferAttribute(new Float32Array(n).fill(state),1));
        return g;
      }))!;
      geo.setAttribute("carState",new InstancedBufferAttribute(new Float32Array(max),1));ownedGeometries.push(geo);
      const b=batch(kind,kind+" lamps",geo,lamp,[at(new Matrix4())],accepts);
      b.state=geo.getAttribute("carState") as BufferAttribute;b.bits=lamps.reduce((bits,l)=>bits|l[3],0);
    }
  }
  const taxi=(v:TrafficPose)=>v.taxi;
  batch("","Taxi roof light",box,taxiLamp,[at(local(0,1.54,0,.47,.145,.22))],taxi,false,1);
  batch("","Taxi door stripe",box,navy,[-1,1].map(side=>at(local(side*.88,.78,-.03,.023,.072,2.24))),taxi,false,1);
  for(const [i,tex] of busDisplays.entries()){
    const mat=new MeshBasicMaterial({map:tex});ownedMaterials.push(mat);
    batch("bus","Destination "+i,board,mat,[at(local(0,2.71,5.963,1.65,.25,1))],v=>v.badge===i,false,1);
  }
  const riders=new Map<TrafficPose,CastPerson>();
  const transform=new Object3D(),wheel=new Object3D(),world=new Matrix4(),color=new Color();
  const yaw=new Quaternion(),spin=new Quaternion(),axisX=new Vector3(1,0,0),axisY=new Vector3(0,1,0);
  /** `eye`: the camera, for the near and far bodies. Without it every car draws its full parts. */
  return {group,update(cars:readonly TrafficPose[],eye?:{x:number;z:number}){
    const bikes=new Set(cars.filter(car=>car.type==="bike" && !car.driverTaken));
    for(const [car,rider] of riders)if(!bikes.has(car)){rider.dispose();riders.delete(car);}
    for(const list of byKind.values())for(const b of list){b.count=0;b.box.makeEmpty();b.lit=false;}
    const dark=cityNight.value>.1;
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
      let level=1;
      if(eye&&farKinds.has(car.type)){
        const d=Math.hypot(car.x-eye.x,car.z-eye.z),away=d>(distant.get(car)?farIn:farOut);
        distant.set(car,away);if(away)level=2;
      }
      const state=(car.braking?BRAKE:0)|(car.reversing?REVERSE:0)|(car.signal<0?LEFT:car.signal>0?RIGHT:0)|(car.flash?BEACON<<car.flash-1:0)|(dark?NIGHT:0);
      spin.setFromAxisAngle(axisX,car.wheelAngle);yaw.setFromAxisAngle(axisY,-car.steer);
      for(const kind of [car.type,""] as const)for(const b of byKind.get(kind)??[]){
        if(b.level&&b.level!==level||!b.filter(car))continue;
        for(const p of b.pieces){
          let local=p.local;
          if(p.wheel){
            wheel.position.copy(p.wheel);wheel.quaternion.copy(spin);if(p.front)wheel.quaternion.premultiply(yaw);
            wheel.updateMatrix();local=wheel.matrix;
          }
          b.mesh.setMatrixAt(b.count,world.multiplyMatrices(transform.matrix,local));
          // Paint and lamp bits are written only when they change for a slot.
          if(b.paint&&b.paints[b.count]!==car.paint){b.paints[b.count]=car.paint;color.setHex(car.paint).toArray(b.paint.array,b.count*3);b.repaint=true;}
          if(b.state){if(b.state.array[b.count]!==state){b.state.array[b.count]=state;b.restate=true;}b.lit||=(state&b.bits)>0;}
          b.count++;
        }
        b.box.expandByPoint(transform.position);
      }
    }
    for(const list of byKind.values())for(const b of list){
      // A lamp batch with no lens lit on any of its cars is skipped outright.
      b.mesh.count=b.count;b.mesh.visible=b.count>0&&(!b.state||b.lit);
      if(b.mesh.visible)uploadFirst(b.mesh.instanceMatrix,b.count);
      // 8 m covers the longest body (the bus) about any car centre.
      if(b.count){b.box.getBoundingSphere(b.mesh.boundingSphere!);b.mesh.boundingSphere!.radius+=8;}
      if(b.repaint){uploadFirst(b.paint!,b.count);b.repaint=false;}
      if(b.restate){uploadFirst(b.state!,b.count);b.restate=false;}
    }
  },dispose(){
    disposed=true;for(const rider of riders.values())rider.dispose();riders.clear();group.removeFromParent();
    for(const list of byKind.values())for(const b of list)b.mesh.dispose();
    for(const geo of [box,sphere,board,ground,...ownedGeometries])geo.dispose();
    for(const mat of ownedMaterials)mat.dispose();
    shadowTex.dispose();for(const tex of busDisplays)tex.dispose();
  }};
}
