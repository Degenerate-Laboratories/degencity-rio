import * as T from "three/webgpu";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

export type XYZ=[number,number,number];
type Shape="box"|"roundBox"|"pole"|"sphere"|"cone"|"taper";
const primitives:Record<Shape,T.BufferGeometry>={
  box:new T.BoxGeometry(1,1,1),roundBox:new RoundedBoxGeometry(1,1,1,1,.09),
  pole:new T.CylinderGeometry(.5,.5,1,12),sphere:new T.SphereGeometry(.5,14,9),
  cone:new T.ConeGeometry(.5,1,16),taper:new T.CylinderGeometry(.47,.50,1,24)
};

/** Combines pieces with their baked vertex tint, roughness and metallic response.
 * One instancing draw can then represent the entire finished prop. */
export class PropMesh {
  private points:number[]=[];private normals:number[]=[];private colors:number[]=[];
  private finishes:number[]=[];private indices:number[]=[];
  private matrix=new T.Matrix4();private normalMatrix=new T.Matrix3();
  private vector=new T.Vector3();private color=new T.Color();
  part(shape:Shape,color:number,at:XYZ,size:XYZ,rot:XYZ=[0,0,0],roughness=.72,metalness=0) {
    this.matrix.compose(new T.Vector3(...at),new T.Quaternion().setFromEuler(new T.Euler(...rot)),new T.Vector3(...size));
    this.append(primitives[shape],color,roughness,metalness,this.matrix);
  }
  beam(a:XYZ,b:XYZ,r:number,color:number,roughness=.4,metalness=.52) {
    const from=new T.Vector3(...a),to=new T.Vector3(...b),dir=to.clone().sub(from);
    this.matrix.compose(from.add(to).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0,1,0),dir.clone().normalize()),new T.Vector3(2*r,dir.length(),2*r));
    this.append(primitives.pole,color,roughness,metalness,this.matrix);
  }
  append(source:T.BufferGeometry,tint:number,roughness=.72,metalness=0,matrix=new T.Matrix4()) {
    const xyz=source.getAttribute("position"),normal=source.getAttribute("normal"),offset=this.points.length/3;
    this.normalMatrix.getNormalMatrix(matrix);this.color.setHex(tint);
    for(let i=0;i<xyz.count;i++){
      const v=this.vector.fromBufferAttribute(xyz,i).applyMatrix4(matrix);this.points.push(v.x,v.y,v.z);
      v.fromBufferAttribute(normal,i).applyNormalMatrix(this.normalMatrix);this.normals.push(v.x,v.y,v.z);
      this.colors.push(this.color.r,this.color.g,this.color.b);this.finishes.push(roughness,metalness);
    }
    if(source.index)for(const i of source.index.array)this.indices.push(offset+i);
    else for(let i=0;i<xyz.count;i++)this.indices.push(offset+i);
  }
  surface(vertices:number[],color:number,roughness=.76,metalness=0) {
    const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));g.computeVertexNormals();
    this.append(g,color,roughness,metalness);g.dispose();
  }
  finish(name:string) {
    const g=new T.BufferGeometry();g.name=name;
    for(const [key,values,size] of [
      ["position",this.points,3],["normal",this.normals,3],["color",this.colors,3],["pbr",this.finishes,2],
    ] as const)g.setAttribute(key,new T.Float32BufferAttribute(values,size));
    g.setIndex(this.indices);g.computeBoundingSphere();return g;
  }
}
