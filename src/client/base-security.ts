import type * as T from "three/webgpu";
import type {Car} from "../drive/car";
import {bases,baseAt} from "../world/base-zones";
import {baseGates} from "./base-gates";
import {basePatrol} from "./base-patrol";

type Point={x:number;y:number;z:number};
type Response={alert:()=>void;fire:(from:Point,vehicle:boolean)=>void};
type Hit=(amount:number)=>void;
export function baseSecurity(scene:T.Scene,ground:(x:number,z:number)=>number){
  // A flyover later in the same flight must not restart the departure.
  let cleared=false;
  const fields=bases.map(site=>{
    let gates:ReturnType<typeof baseGates>|undefined,patrol:ReturnType<typeof basePatrol>|undefined;
    let active=false,alarm=0;
    function dispose(){
      gates?.dispose();patrol?.dispose();gates=patrol=undefined;alarm=0;active=false;
    }
    return {site,dispose,
      update(dt:number,p:Point,response?:Response,hit?:Hit){
        const distance=Math.hypot(p.x-site.x,p.z-site.z);
        if(distance>475){if(hit)cleared=true;if(gates)dispose();return;}
        if(!gates&&distance<350){
          gates=baseGates(site,ground);patrol=basePatrol(site,ground);
          scene.add(gates.group,patrol.group);
        }
        if(!gates||!patrol)return;
        if(hit){
          gates.update(dt,true);
          cleared=patrol.pursue(dt,p,hit);
          return;
        }
        if(response&&baseAt(p.x,p.z,-.15)===site)alarm=5;
        else alarm=Math.max(0,alarm-dt);
        const alert=!!response&&alarm>0&&baseAt(p.x,p.z,10)===site;
        if(alert&&!active)response.alert();
        active=alert;
        gates.update(dt,alert);
        patrol.update(dt,p,alert,response?.fire??idle);
      },
      blocks(x:number,z:number,r:number){return !!gates?.blocks(x,z,r)||!!patrol?.blocks(x,z,r);},
      ram(x:number,z:number,r:number){
        if(!gates?.ram(x,z,r))return false;
        alarm=5;return true;
      }
    };
  });
  function idle(){}
  return {
    update(dt:number,p:Point,response?:Response){
      cleared=false;
      for(const field of fields)field.update(dt,p,response);
    },
    pursue(dt:number,kind:typeof bases[number]["kind"],p:Point,hit:Hit){
      for(const field of fields)field.update(dt,p,undefined,!cleared&&field.site.kind===kind?hit:undefined);
    },
    blocks(x:number,z:number,r:number){
      if(!baseAt(x,z,r+2))return false;
      return fields.some(f=>f.blocks(x,z,r));
    },
    // Sample the actual moving bumper before the generic wall correction.
    // Queries for parking, NPCs and route clearance can never break a panel.
    impact(car:Car,dt:number){
      const {x,z}=car.pos;
      if(!baseAt(x,z,18)||Math.hypot(car.vel.x,car.vel.z)<20/3.6)return false;
      const nose=(car.vLong<0?-1:1)*car.spec.length*.5;
      const width=Math.max(.24,car.spec.width*.5-.22);
      const steps=Math.max(1,Math.ceil(dt*Math.hypot(car.vel.x,car.vel.z)/.4));
      let broke=false;
      for(let i=steps;i>=0;i--){
        const px=x+car.forward.x*nose-car.vel.x*dt*i/steps;
        const pz=z+car.forward.z*nose-car.vel.z*dt*i/steps;
        for(const f of fields)if(f.ram(px,pz,width))broke=true;
      }
      return broke;
    },
    dispose(){for(const field of fields)field.dispose();}
  };
}
