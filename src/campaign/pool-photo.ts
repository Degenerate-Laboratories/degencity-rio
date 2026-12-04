// The same framed print is visible from the landing and in Léo’s pickup shot.
import {corujaSite,poolLanding} from "../world/coruja-site";
import {exhibit} from "./evidence-art";
import snapshot from "./assets/yacht-snapshot.jpg?url";

export const photoShotSeconds=3.2;
export const photoTable={x:-20.95,z:-5.05,top:1.25};
export const photoPlace={x:corujaSite.x+photoTable.x,z:corujaSite.z+photoTable.z+.78,name:"Tomé’s pool stair"};
export const photoNote="A framed photo from Tomé’s house. His arm is around Luana. The print is dated August.";

export function framedPhoto(){
  const e=exhibit();
  e.root.name="Luana and Tomé · August";
  e.box(0x593b2c,0,.215,0,.53,.43,.044);
  e.box(0xc59655,0,.215,.024,.504,.404,.008);
  e.box(0xf1dfbd,0,.215,.030,.489,.39,.008);
  e.picture(0,.238,.035,.453,.333,snapshot);
  e.sign(0,.047,.036,.30,.043,"AGOSTO","#efdebd","#423221");
  e.box(0x694739,0,.104,-.084,.09,.225,.018).rotation.x=.52;
  let elapsed=Infinity;
  e.root.position.set(photoTable.x,poolLanding+photoTable.top,photoTable.z);
  return {...e,lift(){elapsed=0;},update(taken:boolean,dt:number){
    elapsed+=dt;
    e.root.visible=!taken||elapsed<photoShotSeconds;
    const lift=taken?Math.min(1,elapsed/.5):0;
    e.root.position.y=poolLanding+photoTable.top+.27*lift*(2-lift);
  }};
}
