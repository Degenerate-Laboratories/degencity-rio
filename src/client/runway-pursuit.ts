import * as T from "three/webgpu";
import type {Runway} from "../world/runways";
import type {CastPerson} from "./cast-person";

type Vehicle={model:T.Group;heavy:boolean;height:number};
type Point={x:number;y:number;z:number};

// The boarding cut moves the jet to the threshold. Bring the same living
// responders along, leaving fallen actors and their injuries back at the stand.
// Local +x is right of centre, -z is distance along either strip.
export function runwayPursuit(parent:T.Group,r:Runway,officers:{actor:CastPerson}[],vehicles:Vehicle[]){
  const stage=new T.Group();
  stage.name=r.title+" · Runway pursuit";
  stage.position.set(r.x,r.y,r.z).sub(parent.position);
  stage.rotation.y=-r.heading;
  parent.add(stage);
  const restore:(()=>void)[]=[];
  function move(model:T.Group){
    const at=model.position.clone(),yaw=model.rotation.y;
    stage.add(model);
    restore.push(()=>{parent.add(model);model.position.copy(at);model.rotation.y=yaw;});
  }
  const edge=r.width/2,side=Math.sign(r.taxi);
  const runners=officers.flatMap(({actor},i)=>{
    if(actor.health<=0)return [];
    const {root,pose,speed}=actor;
    move(root);
    restore.push(()=>{actor.pose=pose;actor.speed=speed;});
    const sign=i%2?1:-1;
    const station=[52,71,126,158,177,246][Math.floor(i/2)]+(i%2)*5;
    root.position.set(sign*(edge+1.4),0,-station);
    return [{actor,sign,until:0}];
  });
  // Stagger the cross traffic. A prompt straight roll gets two close passes
  // and lifts over the van. Braking midway or turning into a car can cost hull.
  const lanes=vehicles.map((v,i)=>{
    move(v.model);
    const station=[123,234,84,147,198][i],sign=(i%2?-1:1)*side;
    const crossAt=[0,0,2.28,5.55,6.55][i];
    v.model.position.set(sign*(v.heavy?edge-1.7:edge),0,-station);
    v.model.rotation.y=v.heavy?0:-sign*Math.PI/2;
    return {...v,sign,crossAt,station,touched:false};
  });
  const fx=pulses(stage);
  const c=Math.cos(r.heading),s=Math.sin(r.heading);
  const jet=new T.Vector3(0,0,-33),previous=jet.clone();
  let clock=0,roll=0,next=.38,turn=0,escaped=false;
  function update(dt:number,p:Point,hit:(amount:number)=>void){
    clock+=dt;
    previous.copy(jet);
    const dx=p.x-r.x,dz=p.z-r.z;
    jet.set(c*dx+s*dz,p.y-r.y,c*dz-s*dx);
    if(roll>0||jet.z< -33.1)roll+=dt;
    if(jet.y>22||jet.z< -260||jet.z>8||Math.abs(jet.x)>68)escaped=true;
    for(const runner of runners){
      const a=runner.actor,root=a.root,at=root.position;
      if(a.health<=0||a.flinch>0)continue;
      const step=Math.min(3*dt,Math.max(0,Math.abs(at.x)-edge+3));
      at.x-=step*runner.sign;
      root.rotation.y=Math.atan2(jet.x-at.x,jet.z-at.z);
      a.pose=clock<runner.until?"fire":step>0?"jog":escaped?"idle":"aim";
      a.speed=1;
    }
    for(const lane of lanes){
      const at=lane.model.position,x=at.x,z=at.z;
      if(lane.heavy)at.z=-lane.station+Math.min(25,roll*4);
      else at.x=lane.sign*T.MathUtils.clamp((lane.crossAt-roll)*14,-edge,edge);
      if(!lane.model.visible||lane.touched||escaped||jet.y>2.5)continue;
      // Sweep the relative motion, so a dropped frame can't skip contact.
      // Damage once and let the jet through instead of trapping it in a wall.
      const ax=previous.x-x,az=previous.z-z;
      const vx=jet.x-at.x-ax,vz=jet.z-at.z-az;
      const t=T.MathUtils.clamp(-(ax*vx+az*vz)/(vx*vx+vz*vz||1),0,1);
      if(Math.abs(ax+t*vx)<(lane.heavy?5:7)&&Math.abs(az+t*vz)<(lane.heavy?6:4)){
        lane.touched=true;hit(12);
      }
    }

    // One shared rhythm. Alternate vehicles and officers, favouring the
    // visible stretch ahead. The first few streaks are warning passes.
    if(!escaped&&clock>=next){
      next+=.32;
      const seq=turn++,count=lanes.length+runners.length;
      for(let i=0;i<count;i++){
        const n=(seq*3+i)%count,lane=lanes[n],runner=runners[n-lanes.length];
        if(lane?!lane.model.visible||lane.touched:runner.actor.health<=0||runner.actor.flinch>0)continue;
        const at=lane?lane.model.position:runner.actor.root.position;
        if(at.z>jet.z+7||at.z<jet.z-78)continue;
        if(runner){runner.until=clock+.33;runner.actor.pose="fire";}
        fx.start(at,lane?lane.height:1.42,seq>=3&&seq%2===1);
        break;
      }
    }
    fx.update(dt,jet,escaped,hit);
    return escaped&&(jet.z< -355||jet.y>75||Math.abs(jet.x)>110||jet.z>60);
  }
  return {update,dispose(){
    fx.dispose();
    for(const reset of restore)reset();
    stage.removeFromParent();
  }};
}

// One instanced batch. The air duel supplies the damage flash, sparks and sound.
function pulses(parent:T.Group){
  const geometry=new T.BoxGeometry(),material=new T.MeshBasicMaterial({toneMapped:false,fog:false});
  const batch=new T.InstancedMesh(geometry,material,4);
  batch.name="Runway · Warning streaks";
  batch.frustumCulled=false;batch.count=0;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const amber=new T.Color(0xffac2c),white=new T.Color(0xfffcce),red=new T.Color(0xff471a);
  batch.setColorAt(0,amber);
  parent.add(batch);
  const from=new T.Vector3(),to=new T.Vector3(),axis=new T.Vector3(0,0,1),dir=new T.Vector3();
  const mark=new T.Object3D();
  let age=1,damage=false;
  function draw(width:number,length:number,color:T.Color){
    mark.scale.set(width,width,length);mark.updateMatrix();
    batch.setMatrixAt(batch.count,mark.matrix);batch.setColorAt(batch.count++,color);
  }
  return {
    start(p:T.Vector3,height:number,hurt:boolean){
      from.copy(p);from.y+=height;age=0;damage=hurt;
    },
    update(dt:number,jet:T.Vector3,escaped:boolean,hit:(amount:number)=>void){
      batch.count=0;
      if(age>=.22||escaped)return;
      age+=dt;
      const f=Math.min(1,age/.22),tail=Math.max(0,f-.28);
      to.copy(jet);to.y+=damage?1.65:2.9;
      to.x+=Math.sign(from.x)*(damage?2.3:-7);
      dir.subVectors(to,from);
      const span=dir.length()*(f-tail);
      mark.quaternion.setFromUnitVectors(axis,dir.normalize());
      if(f<.5){
        mark.position.copy(from);
        draw(.72,.72,white);
      }
      mark.position.lerpVectors(from,to,(f+tail)*.5);
      draw(.12,span,damage?red:amber);
      mark.position.lerpVectors(from,to,f);
      draw(.19,.48,white);
      batch.instanceMatrix.needsUpdate=batch.instanceColor!.needsUpdate=true;
      if(f===1&&damage)hit(3);
    },
    dispose(){batch.removeFromParent();batch.dispose();geometry.dispose();material.dispose();}
  };
}
