// A preview lap: the hatchback driven round a race circuit on rails, at the speed its corners allow.
// It stands in for the race car in the world controller, so the chase camera, HUD and map follow it. /?lap=<circuit id>
import type {Object3D} from "three/webgpu";
import {circuitCourse} from "../world/circuits";
import type {RaceCar} from "../world/controller";
import {createCarArt} from "../world/driving-art";

const TOP=42,GRIP=8.5,BRAKE=7,PULL=4.2;

export function createPreviewLap(scene:Object3D,id:string):RaceCar {
  const {points,closed}=circuitCourse(id),n=points.length,art=createCarArt();
  scene.add(art.group);
  const at=(i:number)=>points[closed?(i%n+n)%n:Math.max(0,Math.min(n-1,i))];
  const gap=(i:number)=>Math.hypot(at(i+1).x-at(i).x,at(i+1).z-at(i).z)||1;
  const heading=(i:number)=>Math.atan2(at(i+1).x-at(i-1).x,-(at(i+1).z-at(i-1).z));
  const turn=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  // The fastest each point allows, then what braking and the engine allow between points.
  const limit=points.map((_,i)=>Math.min(TOP,Math.sqrt(GRIP/Math.max(1e-4,Math.abs(turn(heading(i-2),heading(i+2)))/(gap(i-2)+gap(i-1)+gap(i)+gap(i+1))))));
  if(!closed)limit[n-1]=0;
  for(let pass=0;pass<2;pass++){
    for(let i=n-(closed?1:2);i>=0;i--)limit[i]=Math.min(limit[i],Math.sqrt(limit[(i+1)%n]**2+2*BRAKE*gap(i)));
    for(let i=closed?0:1;i<n;i++)limit[i]=Math.min(limit[i],Math.sqrt(limit[(i-1+n)%n]**2+2*PULL*gap(i-1)));
  }
  // &from=<x>,<z> starts the lap at the nearest point of the circuit, to review one stretch.
  const from=new URLSearchParams(location.search).get("from")?.split(",").map(Number);
  const first=from?points.reduce((best,p,i)=>Math.hypot(p.x-from[0],p.z-from[1])<Math.hypot(points[best].x-from[0],points[best].z-from[1])?i:best,0):0;
  let index=first,part=0,speed=0,wait=0;
  const motion={x:points[first].x,z:points[first].z,yaw:heading(first),vx:0,vz:0,yawRate:0,steerAngle:0,forwardSpeed:0,distance:0,lateralAcceleration:0,longitudinalAcceleration:0};
  let y=points[first].y;
  return {
    place() {index=first;part=speed=0;},
    drive() {},
    update(dt,_blocked,ground) {
      // A sprint waits three seconds at the finish, then lines up again.
      if(!closed && index>=n-1){wait+=dt;if(wait>3){index=part=speed=wait=0;}}
      const target=limit[Math.min(n-1,index)]+(limit[(index+1)%n]-limit[Math.min(n-1,index)])*part,before=speed,was=motion.yaw;
      speed=Math.min(target,speed+PULL*dt);if(target<speed)speed=Math.max(target,speed-BRAKE*dt);
      part+=Math.max(speed,index>=n-1&&!closed?0:1.5)*dt/gap(index);
      while(part>=1 && (closed||index<n-1)){part-=1;index=closed?(index+1)%n:index+1;}
      if(!closed && index>=n-1)part=0;
      const a=at(index),b=at(index+1);
      motion.x=a.x+(b.x-a.x)*part;motion.z=a.z+(b.z-a.z)*part;y=a.y+(b.y-a.y)*part;
      motion.yaw=heading(index)+turn(heading(index),heading(index+1))*part;
      motion.yawRate=dt?turn(was,motion.yaw)/dt:0;motion.steerAngle=Math.max(-.5,Math.min(.5,motion.yawRate*2.6/Math.max(speed,4)));
      motion.vx=Math.sin(motion.yaw)*speed;motion.vz=-Math.cos(motion.yaw)*speed;motion.forwardSpeed=speed;motion.distance+=speed*dt;
      motion.lateralAcceleration=motion.yawRate*speed;motion.longitudinalAcceleration=dt?(speed-before)/dt:0;
      art.update(motion,{groundHeight:(x,z)=>ground(x,z,y),canMove:()=>true},dt);
    },
    get pose() {return {x:motion.x,y:y+.5,z:motion.z,yaw:motion.yaw,vx:motion.vx,vz:motion.vz,forwardSpeed:motion.forwardSpeed};},
  };
}
