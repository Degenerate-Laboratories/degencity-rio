// The deadline returns to the walkable Alto da Coruja at night. The southwest
// pool corner is the camera origin for the shot, in the same metres as play.
import * as T from "three/webgpu";
import {VenueKit} from "../world/venue-kit";
import {poolLanding,officeLanding} from "../world/coruja-site";
import {installStudyFurniture} from "./ending-backdrops";
import {suiteLevel} from "./coruja-house";
import {makeRidgeSet} from "./coruja-set";

export const partyCorner={x:-14,z:-5};

const frames={
  pool:[partyCorner.x,poolLanding,partyCorner.z,0],
  gate:[-30,0,24.5,0],
  terrace:[-10.3,poolLanding+.075,-23.65,0],
  entrance:[-19.25,poolLanding,-5.65,-.53],
  office:[6.17,officeLanding+.035,-3.05,0],
  suite:[-25.6,poolLanding+suiteLevel+.075,-19.80,-.93],
} as const;
export type CompoundFrame=keyof typeof frames;

export function endingCompound(){
  const set=makeRidgeSet(),group=new T.Group();
  set.openDoors(true,true,false,true);
  const up=new T.Vector3(0,1,0);
  group.add(set.group);
  // Temporary party dressing beneath the actual kitchen arcade. The booth,
  // festoon ends and speakers share the same floor as the dancers.
  const kit=new VenueKit(),deskX=-9.1,deskZ=-25.65;
  kit.box(0x3f3540,deskX,.58,deskZ,2.15,1.16,.76);
  kit.box(0x72615b,deskX,1.20,deskZ,2.24,.09,.84);
  for(const sign of [-1,1]){
    kit.part("column","metal",0x303435,deskX+sign*.66,1.27,deskZ,.51,.06,.51);
    kit.box(0x32313b,deskX+sign*1.85,.69,deskZ, .59,1.38,.49);
  }
  const strand=(x:number)=>3.55-.32*Math.sin((x+17)*Math.PI/25);
  for(let i=0;i<16;i++){
    const x=-17+i*25/15,y=strand(x),z=-24.38;
    if(i<15)kit.beam(0x3a3938,[x,y,z],[x+25/15,strand(x+25/15),z],.016);
    kit.part("ball","light",i%3?0xffcf83:0xffa274,x,y-.08,z,.12,.16,.12);
  }
  const dressing=kit.finish({x:-partyCorner.x,y:0,z:-partyCorner.z,yaw:0});group.add(dressing.group);
  const bounce=new T.PointLight(0x74c2c6,11,12,2);
  bounce.position.set(2,.9,-2.5);group.add(bounce);
  const djLight=new T.PointLight(0xffb46c,34,13,2);
  djLight.position.set(deskX-partyCorner.x,2.6,deskZ-partyCorner.z+1.6);group.add(djLight);
  // Short throw on the two near faces. Its falloff leaves the balcony at night.
  const faces=new T.PointLight(0xffdfb8,37,6,2);faces.position.set(1.3,2.18,2.95);group.add(faces);
  const farEdge=new T.PointLight(0xffca91,26,6.5,2);farEdge.position.set(8.0,2.9,-6.3);group.add(farEdge);
  let frame:CompoundFrame|undefined,study:ReturnType<VenueKit["finish"]>|undefined;
  let office:ReturnType<VenueKit["finish"]>|undefined;
  function install(area:CompoundFrame){
    const [x,y,z,yaw]=frames[area];
    set.group.rotation.y=-yaw;
    set.group.position.set(-x,-y,-z).applyAxisAngle(up,-yaw);
    set.lightYard(x,z,area!=="terrace"&&area!=="office");
    set.group.traverse(o=>{if(o instanceof T.PointLight)o.intensity*=.42;});
    const party=area==="pool";
    for(const object of [dressing.group,bounce,djLight,farEdge])object.visible=party;
    faces.position.set(party?1.3:1.6,party?2.18:2.58,party?2.95:2.2);
    faces.intensity=party?37:17;
    if(area==="suite"&&!study){
      const kit=new VenueKit();installStudyFurniture(kit);
      study=kit.finish({x:0,y:0,z:0,yaw:0});group.add(study.group);
    }
    if(study)study.group.visible=area==="suite";
    if(area==="office"&&!office){
      const kit=new VenueKit();
      kit.part("rounded","paint",0x564b41,-.62,.47,-2.12,.71,.14,.67);
      kit.part("rounded","paint",0x55463c,-.62,.90,-2.47,.72,.84,.13,-.06);
      for(const dx of [-.24,.24])for(const dz of [-.21,.21])kit.box(0x4e4338,-.62+dx,.22,-2.12+dz,.075,.44,.075);
      office=kit.finish({x:0,y:0,z:0,yaw:0});group.add(office.group);
    }
    if(office)office.group.visible=area==="office";
    frame=area;
  }
  let last=0;
  return {group,update(time:number,_p:number,area:CompoundFrame="pool"){
      if(frame!==area)install(area);
      set.updateWater(time-last,area==="pool");last=time;
    },
    dispose(){faces.dispose();farEdge.dispose();bounce.dispose();djLight.dispose();dressing.dispose();study?.dispose();office?.dispose();set.dispose();group.removeFromParent();}};
}
