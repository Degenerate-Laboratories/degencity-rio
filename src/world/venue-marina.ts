import * as T from "three/webgpu";
import {quayHeight, dockHeight, yachtDeckHeight as deck} from "./marina-shore";
import {pbrSurface} from "./surfaces";
import { VenueKit } from "./venue-kit";

// Each station gives distance from the stern and half-beam at deck level.
const stations = [[0,2.72],[1.3,3.4],[4,3.85],[13,3.88],[17,3.67],[20,3.08],[23,1.93],[25.6,.14]];
const stern = -12;

function skin(width: number, height: number, length: number, waterline: number, color: number, k: VenueKit, x: number, z: number) {
  const pos: number[] = [], colors: number[] = [];
  const boards:number[]=[],boardUV:number[]=[],boardColor:number[]=[];
  const ring = (dist: number, beam: number, tier: number): [number,number,number] => {
    const widths = [0,.72,1,.975,0], heights = [-.54,-.14,1,1.06,1.06];
    const bow = Math.pow(Math.max(0,(dist-17)/8.6),2)*.23;
    return [x + widths[tier]*beam*width, waterline + (heights[tier]+bow)*height, z-dist*length];
  };
  const col = new T.Color();
  for (let i=0;i<stations.length-1;i++) for(let j=0;j<4;j++) for(const sign of [-1,1]) {
    const a=ring(stations[i][0],stations[i][1]*sign,j), b=ring(stations[i+1][0],stations[i+1][1]*sign,j);
    const c=ring(stations[i+1][0],stations[i+1][1]*sign,j+1), d=ring(stations[i][0],stations[i][1]*sign,j+1);
    col.setHex(j===3 ? 0x665947 : j===2 ? 0x293e42 : color);
    for (const v of [a,b,c,a,c,d]) { pos.push(...v); colors.push(col.r,col.g,col.b); }
    if(j===3) {
      // Edged teak planks follow the curved sheer. The narrow gaps expose the caulking below.
      const strips=23;
      for(let strip=0;strip<strips;strip++) {
        const low=(strip+.025)/strips,high=(strip+.975)/strips;
        const shade=.82+.17*Math.abs(Math.sin((strip+sign*.31)*43.12));
        for(const [edge,middle,t] of [[a,d,low],[b,c,low],[b,c,high],[a,d,low],[b,c,high],[a,d,high]] as const){
          const px=middle[0]+(edge[0]-middle[0])*t,py=middle[1]+.006,pz=middle[2];
          boards.push(px,py,pz);boardColor.push(shade,shade,shade);
          boardUV.push(px*.87+strip*.23,pz*.40+Math.sin(strip*2.3)*.64);
        }
      }
    }
  }
  const aft = stations[0];
  const c = new T.Color(color);
  for (let j=0;j<3;j++) {
    const a=ring(0,-aft[1],j), b=ring(0,aft[1],j), d=ring(0,-aft[1],j+1), e=ring(0,aft[1],j+1);
    for (const p of [a,b,e,a,e,d]) { pos.push(...p); colors.push(c.r,c.g,c.b); }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3)); geometry.computeVertexNormals();
  k.custom(geometry,new T.MeshStandardMaterial({ vertexColors:true, side:T.DoubleSide, roughness:.37, metalness:.09 }));
  const teak=new T.BufferGeometry();
  teak.setAttribute("position",new T.Float32BufferAttribute(boards,3));
  teak.setAttribute("uv",new T.Float32BufferAttribute(boardUV,2));
  teak.setAttribute("color",new T.Float32BufferAttribute(boardColor,3));teak.computeVertexNormals();
  const finish=pbrSurface("teak_veneer",0xe2cfac,.42);
  finish.side=T.DoubleSide;finish.vertexColors=true;
  k.custom(teak,finish).name="Fitted teak yacht deck";
}

function plankDeck(k: VenueKit, x:number,z:number,w:number,d:number,y:number) {
  k.box(0x9d7e5b,x,y-.14,z,w,.28,d,"paint");
  const n=Math.floor(w/.19);
  for(let i=1;i<=n;i++) k.box(0x756349,x-w/2+i*.19,y+.003,z,.012,.007,d);
  k.floor(x,z,w,d,y);
}

export function buildMarina(k: VenueKit) {
  // Gangways meet the surveyed bank and floating pontoon at their actual endpoint heights.
  const xWidth=2.10,zLand=1.15,zDock=-5.45;
  const shoreRamp=(z:number)=>dockHeight+(quayHeight-dockHeight)*Math.min(1,Math.max(0,(z-zDock)/(zLand-zDock)));
  const slope=quayHeight-dockHeight,run=zLand-zDock;
  k.part("box","metal",0xa8a393,0,(quayHeight+dockHeight)/2-.075,(zLand+zDock)/2,
    xWidth,.15,Math.hypot(run,slope),-Math.atan2(slope,run));
  k.floor(0,(zLand+zDock)/2,xWidth,run+.025,(_x,z)=>shoreRamp(z));
  for(const side of [-1,1]){
    for(const z of [zDock,(zLand+zDock)/2,zLand])k.beam(0x8c9290,[side,shoreRamp(z),z],[side,shoreRamp(z)+.86,z],.032);
    k.beam(0xbac0bc,[side,dockHeight+.86,zDock],[side,quayHeight+.86,zLand],.04);
  }
  plankDeck(k,0,-7.16,3.8,3.56,dockHeight);
  // A low telescoping gangway boards the stern. The physical surface and draw angle share both endpoints.
  const start=-8.92,length=start-stern,lift=deck-dockHeight,mid=(start+stern)/2;
  k.part("box","metal",0xa4a499,0,(deck+dockHeight)/2-.07,mid,1.8,.14,Math.hypot(length,lift),Math.atan2(lift,length));
  k.floor(0,mid,1.8,length+.025,(_x,z)=>dockHeight+Math.max(0,Math.min(1,(start-z)/length))*lift);
  for(const side of [-1,1]) {
    k.beam(0xc1c6c0,[side*.86,dockHeight+.82,start],[side*.86,deck+.82,stern],.032);
    for(let i=0;i<=3;i++){
      const t=i/3,y=dockHeight+t*lift,z=start-t*length;
      k.beam(0xbec3bb,[side*.86,y,z],[side*.86,y+.82,z],.021);
    }
  }
  skin(1,1.22,1,.06,0xe4e1d4,k,0,stern);
  for(let i=0;i<stations.length-1;i++) {
    const [d,w]=stations[i], [next,wn]=stations[i+1];
    k.floor(0,stern-(next+d)/2,Math.min(w,wn)*1.91,next-d+.002,deck);
    for(const side of [-1,1]) {
      const h=deck+.82;
      const p=side*w*.97, n=side*wn*.97;
      k.beam(0xc5cfc8,[p,deck,stern-d],[p,h,stern-d],.03);
      k.beam(0xc5cfc8,[p,h,stern-d],[n,h,stern-next],.035);
      k.beam(0xabb8b3,[p,h-.36,stern-d],[n,h-.36,stern-next],.018);
    }
  }
  for(const side of [-1,1]) {
    k.beam(0xaeb3a5,[side*.95,deck+.82,stern],[side*2.65,deck+.82,stern],.028);
    k.wall(0xd2c4ae,side*2.79,deck+.23,-17.5,1,.46,3.35,"paint");
    k.box(0xf1e4c7,side*3.15,deck+.61,-17.5,.32,.43,3.4,"paint");
    k.box(0x7b9a95,side*2.8,deck+.49,-17.5,.78,.1,3.07,"paint");
    for(const z of [-20,-22,-24,-26,-28]) {
      k.box(0xe5e1d1,side*2.56,deck+1.16,z,.14,2.32,.1,"paint");
      k.box(0x30585f,side*2.56,deck+1.63,z-1,.085,1.02,1.86,"glass");
      k.box(0xe5e1d1,side*2.56,deck+.51,z-1,.11,1.02,1.98,"paint");
    }
    k.block(side*2.56,-25,.16,10);
    for(let i=0;i<4;i++) k.part("ball","glass",0x28454e,side*3.72,.66,-18.5-i*2.23,.09,.25,.76);
    k.beam(0xcccfc1,[side*2.84,deck,-15.3],[side*2.42,3.82,-16.5],.055);
    for(let j=0;j<4;j++) k.box(0xf8d8a0,side*2.19,3.84,-17-j*3.1,.07,.045,1.21,"light");
  }
  k.wall(0xdedaca,0,2.5,-30,5.1,2.29,.14,"paint");
  k.box(0xdedbc8,0,3.96,-22.8,6.35,.23,15.6,"paint");
  k.box(0x2e4b4e,0,4.42,-25.26,4.09,.73,5.6,"glass");
  k.box(0xf2eddf,0,4.86,-25.45,4.51,.16,6,"paint");
  k.part("ball","paint",0xf0ede3,0,5.28,-24,.83,.81,.83);
  k.beam(0xa9aba2,[.5,4.78,-24],[.62,6.7,-24.4],.024);
  k.wall(0x916d4c,1.75,deck+.5,-25.5,.76,1,3.1,"paint");
  k.box(0xd6d0bf,1.75,deck+1.04,-25.5,.89,.1,3.26);
  for(let i=0;i<6;i++) k.part("column","glass",i%2?0x71673e:0x467667,1.77,deck+1.28,-24.45-i*.34,.1,.36,.1);
  k.anchor("marina.quay.arrival",0,quayHeight,1.15);
  k.anchor("marina.yacht.reception",0,deck,-16.5);
  k.anchor("marina.yacht.salon",0,deck,-24);
}
