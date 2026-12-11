import * as T from "three/webgpu";
import {campaignShotCast,castInScene,nearCastDistance,needsCloseMissionRig,people} from "./cast-person";

const view=new T.Frustum(),matrix=new T.Matrix4(),body=new T.Sphere(new T.Vector3(),1.5),eye=new T.Vector3();

/** Check the cast the next camera frame would show, including parented actors on vehicles and sets. */
export function missingShotCast(scene:T.Scene,camera:T.PerspectiveCamera,closeOnly:boolean){
  camera.updateWorldMatrix(true,false);
  eye.setFromMatrixPosition(camera.matrixWorld);
  view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
  const limit=closeOnly?nearCastDistance:65;
  return Array.from(people).filter(person=>{
    if(!(closeOnly?needsCloseMissionRig(person):campaignShotCast.has(person.kind)))return false;
    if(person.hideBody||person.actor?.root.visible||!castInScene(person,scene))return false;
    body.center.copy(person.position);
    const near=body.center.distanceToSquared(eye)<=limit**2;
    body.center.y+=.85;
    return near&&view.intersectsSphere(body);
  });
}

export function recordCastWait(label:string,start:number){
  performance.measure("cast-wait:"+label,{start,end:performance.now()});
}
