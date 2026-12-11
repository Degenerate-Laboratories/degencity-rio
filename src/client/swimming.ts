import * as T from "three/webgpu";
import {uploadFirst} from "../world/instance-upload";
import wardrobe from "./assets/crowd/swimwear.json";

export const swimwear=new Set([...wardrobe.trunks,...wardrobe.women]);
export function swimwearId(seed:number,trunks:boolean){
  const choices=trunks?wardrobe.trunks:wardrobe.women;
  return choices[Math.abs(Math.floor(seed))%choices.length];
}

export const swimDuration={swim:1.6,tread:3,waterDive:.9} as const;
export type WaterPose=keyof typeof swimDuration;
export const isWaterPose=(pose:string):pose is WaterPose=>Object.hasOwn(swimDuration,pose);
export const swimRate=(speed:number)=>T.MathUtils.clamp(speed/.73,.55,1.85);
export const swimCycle=(pose:WaterPose,time:number)=>time/swimDuration[pose];

export function placeSwimmer(root:T.Object3D,pose:WaterPose,time:number,x:number,z:number,yaw:number,water:number,depth=0){
  const a=swimCycle(pose,time)*2*Math.PI;
  const diving=pose==="waterDive",tread=pose==="tread";
  const height=diving?T.MathUtils.lerp(.66,-.72,T.MathUtils.smoothstep(time,0,swimDuration.waterDive)):
    tread?-1.32+.022*Math.sin(a*2):-.72+.023*Math.sin(a*2);
  root.position.set(x,water+height-depth,z);
  root.rotation.set(diving?0:tread?.018*Math.cos(a):.024*Math.sin(a*2),yaw,diving?0:.033*Math.sin(a),"YXZ");
}

/** Two short ripple fronts, batched for the surf and shared by the pool scenes. */
export function swimmerRipples(parent:T.Object3D){
  const material=new T.MeshBasicMaterial({color:0xd5f8ef,transparent:true,opacity:.66,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending});
  const geo=new T.RingGeometry(.93,1,24,1,Math.PI*.25,Math.PI*1.5);
  geo.rotateX(-Math.PI/2);
  const transform=new T.Object3D(),shade=new T.Color();
  let mesh:T.InstancedMesh,count=0;
  function grow(capacity:number){
    const old=mesh;
    mesh=new T.InstancedMesh(geo,material,capacity);mesh.name="Swimmer ripples";mesh.frustumCulled=false;
    mesh.renderOrder=7;mesh.count=0;mesh.visible=false;
    if(old){
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      if(old.instanceColor){mesh.setColorAt(0,shade);mesh.instanceColor!.array.set(old.instanceColor.array);}
      old.removeFromParent();old.dispose();
    }
    parent.add(mesh);
  }
  grow(64);
  return {
    add(x:number,water:number,z:number,yaw:number,pose:WaterPose,time:number){
      if(pose==="waterDive")return;
      const moving=pose==="swim",phase=swimCycle(pose,time)*(moving?2:3);
      for(const i of [0,1]){
        const age=T.MathUtils.euclideanModulo((phase-i)*.5,1);
        const reach=.24+age*.79,behind=moving?(.20+age*.83):0;
        transform.position.set(x-behind*Math.sin(yaw),water+.035+i*.004,z-behind*Math.cos(yaw));
        transform.rotation.y=yaw+(moving?0:i*Math.PI);
        transform.scale.set(reach,1,reach*(moving?1.45:1));transform.updateMatrix();
        shade.setScalar((1-age)**2*(moving?.31:.19));
        if(count===mesh.instanceMatrix.count)grow(count*2);
        mesh.setMatrixAt(count,transform.matrix);mesh.setColorAt(count++,shade);
      }
    },
    draw(waterPass=false){
      mesh.layers.set(waterPass?2:0);mesh.count=count;mesh.visible=count>0;
      uploadFirst(mesh.instanceMatrix,count);
      if(mesh.instanceColor)uploadFirst(mesh.instanceColor,count);
      count=0;
    },
    dispose(){mesh.removeFromParent();mesh.dispose();geo.dispose();material.dispose();},
  };
}
