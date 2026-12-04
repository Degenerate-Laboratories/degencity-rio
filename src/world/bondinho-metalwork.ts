// Fabricated sections in local metres. Each finish is baked into one indexed mesh.
import * as T from "three/webgpu";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
export type Point=[number,number,number];
export class Sections {
  private parts:T.BufferGeometry[]=[];
  add(g:T.BufferGeometry,color:number){
    const c=new T.Color(color),n=g.attributes.position.count,colors=new Float32Array(n*3);
    for(let i=0;i<n;i++)c.toArray(colors,3*i);
    g.setAttribute("color",new T.BufferAttribute(colors,3));this.parts.push(g);
  }
  box(at:Point,size:Point,color:number,rotation:Point=[0,0,0]){
    const g=new T.BoxGeometry(...size),uv=g.attributes.uv;
    for(let i=0;i<24;i++){
      const face=Math.floor(i/8);
      uv.setXY(i,uv.getX(i)*(face===0?size[2]:size[0]),uv.getY(i)*(face===1?size[2]:size[1]));
    }
    g.rotateZ(rotation[2]);g.rotateX(rotation[0]);g.rotateY(rotation[1]);g.translate(...at);this.add(g,color);
  }
  rod(a:Point,b:Point,r:number,color:number,sides=8){
    const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start),length=dir.length();
    const g=new T.CylinderGeometry(r,r,length,sides);
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2*Math.PI*r,uv.getY(i)*length);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
    g.translate(...start.lerp(end,.5).toArray());this.add(g,color);
  }
  face(points:Point[],uv:number[],color:number,indices=[0,1,2,0,2,3]){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points.flat(),3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();this.add(g,color);
  }
  finish(){
    const g=mergeGeometries(this.parts,false);
    for(const p of this.parts)p.dispose();this.parts.length=0;g.computeBoundingSphere();return g;
  }
}
