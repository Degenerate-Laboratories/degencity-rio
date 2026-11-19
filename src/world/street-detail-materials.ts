import * as T from "three/webgpu";
import storefront from "./assets/street/storefronts.webp?url";
import copa from "./assets/street/copa-bays.webp?url";
import lapa from "./assets/street/lapa-bays.webp?url";
import brick from "./assets/street/brick-bays.webp?url";
import flamengo from "./assets/street/flamengo-bays.webp?url";
import asphalt from "./assets/street/asphalt.webp?url";
import calcada from "./assets/street/calcada.webp?url";
import concrete from "./assets/street/concrete.webp?url";
import shore from "./assets/street/shore-mosaic.webp?url";
import red from "./assets/street/red-shards.webp?url";
import turquoise from "./assets/street/santa-turquoise.webp?url";
import hollowBrick from "./assets/street/santa-hollow-brick.webp?url";
import salmon from "./assets/street/santa-salmon.webp?url";
import shutter from "./assets/street/santa-shutter.webp?url";
import tiles from "./assets/street/azulejos.webp?url";

const urls = { storefront, copa, lapa, brick, flamengo, asphalt, calcada, concrete, shore, red, tiles, turquoise, hollowBrick, salmon, shutter };
function sandGrain() {
  const canvas=document.createElement("canvas");canvas.width=256;canvas.height=256;
  const c=canvas.getContext("2d")!,image=c.createImageData(256,256);
  let seed=192;
  for(let i=0;i<image.data.length;i+=4) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const n=((seed>>>22)/1024-.5)*30;
    image.data.set([231+n,221+n,194+n,255],i);
  }
  c.putImageData(image,0,0);const texture=new T.CanvasTexture(canvas);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=T.SRGBColorSpace;
  texture.repeat.set(4,4);return texture;
}

export function streetTexture(type: keyof typeof urls|"sand") {
  if(type==="sand")return sandGrain();
  const texture = new T.TextureLoader().load(urls[type]);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=type==="storefront"?T.ClampToEdgeWrapping:T.RepeatWrapping;
  texture.anisotropy=4;
  texture.name=type;
  return texture;
}

// One batch per material keeps all of a district's display windows in one draw.
export class FacadePanels {
  readonly xyz:number[]=[];
  private uv:number[]=[];
  panel(x:number,y:number,z:number,nx:number,nz:number,w:number,h:number,region:[number,number,number,number]=[0,0,1,1]) {
    const rx=nz*w/2, rz=-nx*w/2;
    const left=[x-rx,y,z-rz],right=[x+rx,y,z+rz];
    this.xyz.push(...left,...right,right[0],y+h,right[2],...left,right[0],y+h,right[2],left[0],y+h,left[2]);
    const [u,v,uw,vh]=region;
    this.uv.push(u,v,u+uw,v,u+uw,v+vh,u,v,u+uw,v+vh,u,v+vh);
  }
  store(x:number,y:number,z:number,nx:number,nz:number,w:number,h:number,id:number) {
    this.panel(x,y,z,nx,nz,w,h,[(id%2)*.5+.001,.5-Math.floor(id/2)*.5+.001,.498,.498]);
  }
  geometry() {
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(this.xyz,3)); geo.setAttribute("uv",new T.Float32BufferAttribute(this.uv,2));
    geo.computeVertexNormals(); geo.computeBoundingSphere(); return geo;
  }
}

const shopNames = [
  ["CALDO DE CANA","suco da casa","#43745b"],["ARMAZÉM DA ESQUINA","frutas e secos","#486468"],
  ["CASA DE FERRAGENS","ferramentas","#9d5840"],["CAFÉ DA ORLA","café • pão de queijo","#344f51"],
  ["FLORISTA","flores do dia","#815f70"],["PADARIA","pães e café","#8b6948"],
  ["LIVROS USADOS","sebo","#6c6651"],["ATELIÊ","oficina de arte","#6a7368"],
];
export function shopSignAtlas() {
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=512;
  const c=canvas.getContext("2d")!;
  for(const [i,[name,sub,bg]] of shopNames.entries()){
    const x=i%2*512,y=Math.floor(i/2)*128;
    c.fillStyle=bg;c.fillRect(x,y,512,128);
    c.strokeStyle="#c8b999";c.lineWidth=2;c.strokeRect(x+8,y+8,496,112);
    c.fillStyle="#f4e9cf";c.textAlign="center";c.textBaseline="middle";
    c.font='bold 49px Georgia,serif';c.fillText(name,x+256,y+51,475);
    c.font='23px sans-serif';c.fillText(sub,x+256,y+94,470);
    c.fillStyle="#726657";for(const dx of [5,505])for(const dy of [5,121])c.fillRect(x+dx,y+dy,3,3);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
