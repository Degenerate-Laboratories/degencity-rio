import * as T from "three/webgpu";
import {streetTexture} from "./street-detail-materials";
import {region} from "./regional";
import {promenadeLevel} from "./beach-ground";
import data from "./data/waterfront.json";

type Point=[number,number];
class Pavement {
  private pos:number[]=[];private uvs:number[]=[];private index:number[]=[];
  ribbon(line:Point[],from:number,to:number,scale:number,elevation:number) {
    if(line.length<2)return;
    let travel=0;
    const normals=line.map((p,i)=>{
      const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)];
      const unit=(x:number,z:number)=>{const len=Math.hypot(x,z)||1;return [z/len,-x/len];};
      const n=i===0?unit(b[0]-p[0],b[1]-p[1]):unit(p[0]-a[0],p[1]-a[1]);
      const q=i===line.length-1?n:unit(b[0]-p[0],b[1]-p[1]);
      const sum=[n[0]+q[0],n[1]+q[1]],div=Math.max(.5,sum[0]*q[0]+sum[1]*q[1]);
      return [sum[0]/div,sum[1]/div];
    });
    const row=(a:Point,b:Point,n:number[],m:number[],t:number,d:number)=>{
      const x=(1-t)*a[0]+t*b[0],z=(1-t)*a[1]+t*b[1],j=this.pos.length/3;
      for(const offset of [from,to]){
        const px=x+(n[0]*(1-t)+m[0]*t)*offset,pz=z+(n[1]*(1-t)+m[1]*t)*offset;
        this.pos.push(px,region.terrainHeight(px,pz)+elevation,pz);
        this.uvs.push(offset/scale,d/scale);
      }
      return j;
    };
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.max(1,Math.ceil(length/4));
      let last=row(a,b,normals[i-1],normals[i],0,travel);
      for(let j=1;j<=steps;j++){
        const t=j/steps,k=row(a,b,normals[i-1],normals[i],t,travel+length*t);
        this.index.push(last,k,last+1,k,k+1,last+1);last=k;
      }
      travel+=length;
    }
  }
  mesh(mat:T.MeshStandardMaterial,name:string) {
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.pos,3));g.setAttribute("uv",new T.Float32BufferAttribute(this.uvs,2));
    g.setIndex(this.index);g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,mat);mesh.name=name;mesh.receiveShadow=true;return mesh;
  }
}

export function createPromenade() {
  const wave=new Pavement(),bike=new Pavement(),edge=new Pavement(),divider=new Pavement();
  for(const path of data.walks){
    const line=path.points as Point[];wave.ribbon(line,-4,4,4.5,promenadeLevel);
    edge.ribbon(line,3.92,4.16,2,promenadeLevel+.013);
  }
  for(const path of data.cycleways) {
    const line=path.points as Point[];
    bike.ribbon(line,-1.4,1.4,3,promenadeLevel+.004);
    divider.ribbon(line,-.038,.038,2,promenadeLevel+.016);
  }
  // The stone bands undulate along the beach, roughly three bands across the walk.
  const mosaic=streetTexture("shore");
  mosaic.rotation=Math.PI/2;mosaic.repeat.y=1.7;mosaic.offset.y=.5;mosaic.wrapS=T.MirroredRepeatWrapping;
  const waveMaterial=new T.MeshStandardMaterial({map:mosaic,roughness:.77,side:T.DoubleSide});
  const bikeMaterial=new T.MeshStandardMaterial({map:streetTexture("asphalt"),color:0xbc715c,roughness:.9,side:T.DoubleSide});
  const stone=new T.MeshStandardMaterial({color:0xbfbbaa,roughness:.9,side:T.DoubleSide});
  const yellow=new T.MeshStandardMaterial({color:0xdcc37c,roughness:.81,side:T.DoubleSide});
  const group=new T.Group();group.add(wave.mesh(waveMaterial,"Calçadões do Leme e de Copacabana"),bike.mesh(bikeMaterial,"Ciclovia"),
    edge.mesh(stone,"Promenade coping"),divider.mesh(yellow,"Cycle lane divider"));
  return group;
}
