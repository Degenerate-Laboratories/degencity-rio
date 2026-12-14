import * as T from "three/webgpu";

const size=160;
const {clamp,smoothstep}=T.MathUtils;

// The four quadrants are a bank of soot, incandescent gas, a soft light
// spill and a tapered, glowing streak. +v is up, all colours are sRGB.
// Seeded, so a re-board doesn't change the lighting or the noise field.
export function burstTexture(){
  const bytes=new Uint8ClampedArray(4*4*size*size);
  let seed=1356;
  const lattice=new Float32Array(65536);
  for(let i=0;i<lattice.length;i++){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    lattice[i]=seed/4294967296;
  }
  function noise(x:number,y:number){
    const ix=Math.floor(x),iy=Math.floor(y),dx=x-ix,dy=y-iy;
    const u=dx*dx*(3-2*dx),v=dy*dy*(3-2*dy),a=(ix+iy*256)&65535;
    return (lattice[a]*(1-u)+lattice[(a+1)&65535]*u)*(1-v)
      +(lattice[(a+256)&65535]*(1-u)+lattice[(a+257)&65535]*u)*v;
  }
  // Warp a rough density field before taking the slope, so the ridges
  // throw little self-shadows on the same curls that shape the silhouette.
  const depth=new Float32Array(size*size),heat=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,u=(2*x+1)/size-1,v=(2*y+1)/size-1;
    const r2=u*u+v*v;
    let a=u*4+noise(3*u,3*v)*.6+noise(8*u,8*v)*.18;
    let b=v*4+noise(8+3*u,3*v)*.6+noise(8+8*u,8*v)*.18;
    let density=0,wrinkle=0;
    for(let n=0,gain=1;n<6;n++,gain*=.575){
      const q=noise(a,b);
      density+=q*gain;wrinkle+=(.18-Math.abs(q))*gain;
      const prev=a;a=1.64*a+1.27*b+13;b=1.64*b-1.27*prev+8;
    }
    depth[i]=.45-r2+.46*density+.13*wrinkle;
    heat[i]=.62-r2*.96+density*.96+wrinkle*.83;
  }
  const stride=2*size*4,row=size*stride;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=y*size+x,u=(2*x+1)/size-1,v=(2*y+1)/size-1;
    const r2=u*u+v*v,r=Math.sqrt(r2),edge=1-smoothstep(r,.73,.98);
    const slope=x>=2&&x<size-2&&y>=3&&y<size-3?depth[i-size*3+2]-depth[i+size*3-2]:0;
    const facing=clamp(.5+slope*1.25,0,1);
    const light=85+75*facing+57*depth[i]+25*(v-u);
    let k=y*stride+x*4;
    bytes[k]=bytes[k+1]=bytes[k+2]=light;
    bytes[k+3]=255*edge*smoothstep(depth[i],-.19,.26);
    k+=size*4;
    const t=heat[i];
    bytes[k]=47+285*smoothstep(t,-.18,.55);
    bytes[k+1]=29+206*smoothstep(t,.08,1.16);
    bytes[k+2]=18+154*smoothstep(t,.57,1.46);
    bytes[k+3]=255*edge*smoothstep(depth[i],-.17,.1);
    k+=row;
    const head=smoothstep(u,-.98,.5)*(1-smoothstep(u,.48,.99));
    bytes[k]=bytes[k+1]=bytes[k+2]=255;
    bytes[k+3]=head*(216*Math.exp(-v*v*105)+100*Math.exp(-v*v*6));
    k-=size*4;
    bytes[k]=bytes[k+1]=bytes[k+2]=255;
    bytes[k+3]=255*edge*Math.exp(-4*r2);
  }
  // Quads range from subpixel sparks to close-ups. Keep the four cells
  // isolated even when a bright speck is smaller than the last mip level.
  const map=new T.DataTexture(new Uint8Array(bytes.buffer),2*size,2*size);
  map.colorSpace=T.SRGBColorSpace;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}
