import * as T from "three/webgpu";
import {quality} from "../client/settings";

// One low crown and one leaf palette for every forest tree, regional or inside a district.
// Distance within which the botanical renderer draws the forest, so the low crowns are not drawn twice. 0 = off.
export const botanyReach={value:0};
// Sunlit Atlantic Forest greens, matched to the aerial references.
export const mixers=[0x6f8f3a,0x5a8a3f,0x7da345,0x5f8f47,0x86a04a,0x548240];
/** Low graphics: one forest tree in six, and none within this many metres of a road. */
export const sparse=quality==="low"?{every:6,clear:60}:{every:1,clear:0};
export function broadleafCrown(){
  const g=new T.BufferGeometry(),xyz:number[]=[],rgb:number[]=[],indices:number[]=[];
  const count=7;
  for(const [height,radius,shade] of [[-.50,.44,.31],[-.21,.97,.53],[.18,.92,.84],[.46,.57,1]]){
    for(let i=0;i<count;i++){
      const t=i/count*Math.PI*2+(height>0?.23:0);
      const edge=radius*(1+.1*Math.sin(i*2.9+height*4));
      xyz.push(Math.cos(t)*edge,height+.065*Math.sin(i*5.3+height),Math.sin(t)*edge);
      rgb.push(shade*.95,shade,shade*.89);
    }
  }
  for(let layer=0;layer<3;layer++)for(let i=0;i<count;i++){
    const a=layer*count+i,b=layer*count+(i+1)%count;
    indices.push(a,a+count,b,b,a+count,b+count);
  }
  xyz.push(0,.59,0,0,-.55,0);rgb.push(1,1,.95,.3,.33,.28);
  for(let i=0;i<count;i++)indices.push(28,21+(i+1)%count,21+i,29,i,(i+1)%count);
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
