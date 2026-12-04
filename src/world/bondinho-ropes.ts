import * as T from "three/webgpu";
import {attribute,cameraPosition,cameraProjectionMatrix,cameraViewMatrix,positionGeometry,screenSize,smoothstep,varying,vec4} from "three/tsl";
import {cableSpans} from "./bondinho";

/** A camera-facing strip retains a pixel of coverage at range. Its contrast falls as the
 * three ropes converge, so a distant track reads as one cable rather than three black wires. */
export function createRopes(){
  const xyz:number[]=[],tangents:number[]=[],widths:number[]=[],indices:number[]=[];
  for(const s of cableSpans)for(const offset of [-3.4,3.4])for(const across of [-.49,0,.49]){
    const start=xyz.length/3,steps=48;
    for(let j=0;j<=steps;j++){
      const t=j/steps,p=s.cable(t,offset+across),slope=(s.toY-s.fromY)/s.length-.168*(1-2*t);
      if(!across)p[1]-=.20;
      for(const side of [-1,1]){
        xyz.push(...p);tangents.push(s.ux,slope,s.uz);widths.push(side*(across?.038:.026));
      }
      const k=start+j*2;
      if(j<steps)indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(xyz,3));g.setAttribute("tangentAxis",new T.Float32BufferAttribute(tangents,3));
  g.setAttribute("ropeWidth",new T.Float32BufferAttribute(widths,1));g.setIndex(indices);g.computeBoundingSphere();
  const m=new T.MeshBasicNodeMaterial({color:0x263337,side:T.DoubleSide,transparent:true,depthWrite:false});
  m.forceSinglePass=true;
  const w=attribute("ropeWidth","float"),axis=attribute("tangentAxis","vec3");
  const view=cameraPosition.sub(positionGeometry),depth=cameraViewMatrix.mul(vec4(positionGeometry,1)).z.negate();
  const pixel=depth.max(0).mul(2).div(cameraProjectionMatrix.mul(vec4(0,1,0,0)).y.mul(screenSize.y));
  m.positionNode=positionGeometry.add(axis.cross(view).normalize().mul(w.sign()).mul(w.abs().max(pixel.mul(.70))));
  m.opacityNode=smoothstep(.015,.19,varying(w.abs().div(pixel.max(.001)))).mul(.57).add(.29);
  const mesh=new T.Mesh(g,m);mesh.name="Bondinho · paired track ropes and haul lines";return mesh;
}
