import {photoTable} from "./pool-photo";
import {poolLanding,rearLanding} from "../world/coruja-site";
// The west house has one accessible upper level. Its lower storey is a closed
// foundation, so the bedroom, balcony and exterior staircase share a floor query.
import * as T from "three/webgpu";
import {VenueKit} from "../world/venue-kit";
import {streetTexture} from "../world/street-detail-materials";

export const suiteLevel=4.32;
export const suiteMarks={
  tome:{x:-22.8,z:-21.2},luana:{x:-22.1,z:-18.9},
  camera:{x:-33.6,z:-15.6},shot:{x:-26.2,z:-18.1},target:{x:-21.7,z:-20.1},
};
const ochre=0xc38a4a,ivory=0xf0e2ca,wood=0x624435,brass=0xb89a61,teal=0x396962;
function mural(k:VenueKit,x:number,y:number,z:number){
  const canvas=document.createElement("canvas");canvas.width=768;canvas.height=384;
  const c=canvas.getContext("2d")!;
  const palette=["#d59632","#258d92","#c75250","#495471","#dda666","#438366","#a94867","#eee0b7"];
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,b=(i+1)*Math.PI/16;
    c.fillStyle=palette[i%palette.length];c.beginPath();c.moveTo(372,224);
    c.lineTo(372+900*Math.cos(a),224+900*Math.sin(a));c.lineTo(372+900*Math.cos(b),224+900*Math.sin(b));c.fill();
  }
  // An original painted owl, built from overlapping feather shapes.
  const poly=(fill:string,points:number[][])=>{
    c.fillStyle=fill;c.beginPath();points.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.closePath();c.fill();
  };
  poly("#303b43",[[241,48],[335,96],[417,94],[508,39],[484,196],[445,299],[379,352],[301,297],[256,191]]);
  for(const side of [-1,1]){
    const cx=376+side*56;
    for(const [r,fill] of [[59,"#81908a"],[46,"#dad3b8"],[26,"#a77835"],[14,"#26343b"]] as const){
      c.fillStyle=fill;c.beginPath();c.arc(cx,164,r,0,2*Math.PI);c.fill();
    }
    poly("#45535a",[[376,150],[376+side*120,71],[376+side*90,129]]);
    for(let i=0;i<4;i++)poly("#9ca6a0",[[376+side*(17+i*9),298-i*20],[376+side*(50+i*8),257-i*18],[376+side*(20+i*10),273-i*16]]);
  }
  poly("#c9974f",[[360,198],[394,198],[377,234]]);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
  const mesh=k.custom(new T.PlaneGeometry(6.8,3.4),new T.MeshStandardMaterial({map:tex,roughness:.98}),x,y,z);
  mesh.name="Painted courtyard owl";
}

export function furnishCorujaHouse(k:VenueKit){
  k.elevation=poolLanding;
  const y=suiteLevel;
  const deck=(x:number,z:number,w:number,d:number,top:number,color:number)=>{
    k.box(color,x,top-.085,z,w,.17,d);k.floor(x,z,w,d,top);
  };
  const plaster=new T.MeshStandardMaterial({map:streetTexture("concrete"),color:0xeccba5,roughness:.95});
  const render=k.custom(new T.BoxGeometry(14.2,y-.12,13.9),plaster,-28,(y-.12)/2,-19.6);
  render.name="West house · retained lower storey";
  deck(-28,-19.6,14.3,14,y,ivory);
  deck(-20.1,-19.6,1.65,14,y,0xbda88c);
  // Laid terracotta inside, narrow timber boards on the covered veranda.
  for(let row=0;row<15;row++)for(let col=0;col<15;col++){
    const shade=[0xd0b698,0xcdaf91,0xc3a68a,0xd8c0a4][(row*7+col*3+row*col)%4];
    k.box(shade,-34.59+col*.926,y+.009,-26.02+row*.908,.915,.016,.898);
  }
  for(let j=0;j<9;j++)k.box(j%2?0xa37b5a:0xb28d69,-20.84+j*.18,y+.013,-19.6,.172,.021,13.7);
  // Solid upper perimeter and balcony, with a clear stair landing at the south.
  k.wall(ochre,-35, y+2.25,-19.6,.24,4.5,14);
  k.wall(ochre,-28,y+2.25,-26.5,14.15,4.5,.24);
  k.wall(ochre,-29.45,y+2.25,-12.7,11.1,4.5,.24);
  k.wall(ochre,-21.3,y+2.25,-12.7,1,4.5,.24);
  k.box(0xcebd98,-27.2,y+4.52,-19.5,16.8,.24,14.9);
  for(let z=-26.4;z<-12.1;z+=1.65)k.box(wood,-27.2,y+4.35,z,16.4,.15,.13);
  for(const z of [-26.4,-22,-17.2,-12.7]){
    k.box(wood,-20.85,y+2.17,z,.16,4.34,.16);
    for(const side of [-1,1])for(let j=0;j<3;j++){
      k.part("rounded","mineral",j%2?0xe4d6ae:0xf5e9ce,-20.93+j*.038,y+2.12,z+side*(.08+j*.07),.12,4.1,.12);
    }
  }
  k.block(-19.31,-19.6,.11,13.9);
  k.box(ochre,-19.31,y+.14,-19.6,.17,.28,13.9);
  k.box(wood,-19.25,y+.66,-19.55,.11,.085,13.9);
  // The parapet has open rails above a low rendered curb.
  for(const z of [-26.45,-12.7])k.wall(wood,-20.07,y+.51,z,1.55,1.02,.10);
  // Posts and rails share the collision strip along the gallery edge.
  for(const z of [-26.4,-24.1,-21.8,-19.5,-17.2,-14.9,-12.7])
    k.box(wood,-19.25,y+.61,z,.13,1.22,.14);
  k.box(brass,-19.25,y+1.17,-19.55,.16,.09,13.9);
  // Exterior stair rises from the yard directly into the south door of the suite.
  const sx=-22.75,sz=-12.65,steps=24,run=.35,width=2.05;
  for(let i=0;i<steps;i++){
    const top=y*(steps-i)/steps,z=sz+(i+.5)*run;
    k.box(i%3?0xc6bfa9:0xbdb4a1,sx,top/2,z,width,top,run+.004);k.floor(sx,z,width,run+.008,top);
  }
  for(const side of [-1,1]){
    const x=sx+side*(width/2+.03);
    for(let i=0;i<=steps;i+=4){const z=sz+i*run,h=y*(1-i/steps);k.beam(wood,[x,h,z],[x,h+.95,z],.045);}
    k.beam(wood,[x,y+.95,sz],[x,.95,sz+steps*run],.053);
    k.block(x,sz+steps*run/2,.08,steps*run);
  }
  // A side table beside the last tread keeps the foot of the staircase clear.
  const {x:tx,z:tz,top}=photoTable;
  k.wall(wood,tx,top-.04,tz,.93,.08,.52,"paint");
  for(const dx of [-.38,.38])for(const dz of [-.19,.19])
    k.box(wood,tx+dx,(top-.08)/2,tz+dz,.055,top-.08,.055,"paint");
  // A broad four-poster faces the pool. Leave a playable aisle at its foot.
  k.wall(wood,-31.85,y+.24,-22.6,4.8,.48,4.5);
  k.part("rounded","mineral",0xe6dac2,-31.85,y+.56,-22.6,4.7,.43,4.38);
  k.part("rounded","mineral",0x467779,-31.1,y+.80,-22.6,2.96,.15,4.3);
  const quilt=new T.PlaneGeometry(3.18,4.45,40,50);
  quilt.rotateX(-Math.PI/2);
  const points=quilt.getAttribute("position"),woven:number[]=[];
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    const fold=.021*Math.sin(x*9+z*2)+.013*Math.cos(z*10+x*3);
    const hem=Math.max(0,Math.abs(z)-2.03)*1.45+Math.max(0,x-1.42)*1.7;
    points.setY(i,fold-hem);
    const thread=Math.cos(z*31+x*.25)>.5?.77:1;
    const edge=Math.abs(z)>1.73&&Math.abs(z)<1.94;
    const col=new T.Color(edge?0xc7aa78:0x467b7a).multiplyScalar(thread);
    woven.push(col.r,col.g,col.b);
  }
  quilt.computeVertexNormals();quilt.setAttribute("color",new T.Float32BufferAttribute(woven,3));
  k.custom(quilt,new T.MeshStandardMaterial({vertexColors:true,roughness:.97,side:T.DoubleSide}),-30.98,y+.91,-22.6);
  for(const z of [-24,-23.35,-22.7,-22.05,-21.4]){
    k.box(wood,-34.80,y+2.15,z,.10,2.95,.58);
    for(let j=0;j<4;j++)k.box(brass,-34.73,y+1.18+j*.59,z,.04,.055,.46);
  }
  k.box(wood,-34.15,y+1.05,-22.6,.16,2.05,4.6);
  for(const z of [-24.66,-20.54]){
    for(const x of [-34.14,-29.55])k.part("column","metal",brass,x,y+1.62,z,.09,3.24,.09);
    k.box(wood,-31.85,y+3.23,z,4.75,.12,.12);
  }
  for(const x of [-34.14,-29.55])k.box(wood,x,y+3.23,-22.6,.12,.12,4.22);
  for(const z of [-23.6,-21.62])k.part("rounded","mineral",ivory,-33.53,y+.86,z,.79,.26,1.72);
  for(const z of [-25.4,-19.8]){
    k.wall(wood,-33.6,y+.47,z,1.12,.94,.8);
    k.part("column","metal",brass,-33.65,y+1.15,z,.17,.45,.17);
    k.part("column","light",0xffdea3,-33.65,y+1.48,z,.54,.39,.54);
  }
  k.box(0x884c41,-26.5,y+.032,-19.4,4.4,.026,6.15);
  k.box(0xd1a264,-26.5,y+.048,-19.4,4.08,.012,5.83);
  k.box(0x965e4e,-26.5,y+.056,-19.4,3.88,.009,5.61);
  for(let i=0;i<5;i++)k.part("box","mineral",0xaf7d58,-26.5,y+.064,-21.35+i*.97,.62,.01,.62,0,.785);
  // Reading nook and writing table against the rear wall.
  k.wall(wood,-32.1,y+.74,-14.35,3.4,.17,1.03);
  for(const x of [-33.5,-30.7])k.box(wood,x,y+.36,-14.35,.15,.72,.87);
  k.box(0x5c7e78,-32.7,y+.87,-14.3,.66,.10,.42);
  k.part("rounded","mineral",0xddbe93,-27.2,y+.45,-24.8,2.4,.68,1.1);
  k.box(teal,-27.2,y+.93,-25.25,2.43,.62,.19);
  for(const [x,z,s] of [[-20.05,-26,1.1],[-24.9,-13.5,.92],[-16.2,-25.8,1.6],[10.6,-25.8,1.8]])k.plant(x,x<-19?y:.04,z,s,Math.round(-x*7));
  // Painted shutters and a stone sill break up the lower facade facing the pool.
  for(const z of [-24.1,-20.1,-16.1]){
    k.box(0xe6d5b4,-20.82,2.16,z,.18,1.81,2.16);
    k.box(0x37494c,-20.70,2.16,z,.09,1.59,1.94);
    for(const sign of [-1,1])for(let i=0;i<9;i++)
      k.box(teal,-20.61,1.49+i*.16,z+sign*.73,.10,.095,.43);
    k.box(ivory,-20.52,1.26,z,.55,.11,2.31);
    k.box(wood,-20.60,2.15,z,.09,1.59,.07);
  }
  // Narrow poolside houses share party walls but differ in roof height, windows
  // and balcony finish. Their upper galleries face south towards the water.
  k.elevation=rearLanding;
  for(const [i,x] of [-15.2,-7.6,0,7.6,15.2].entries()){
    const stories=[2,3,2,3,2][i],h=stories*2.8,front=-27.72;
    const paint=[0xc19a65,0xae7156,0x99a78c,0xb88959,0xbdb5a5][i];
    const foundation=rearLanding-poolLanding;
    k.box(0xa69983,x,-foundation/2,-30.3,7.53,foundation,5.12);
    k.box(paint,x,h/2,-30.3,7.53,h,5.12);k.block(x,-30.3,7.5,5.12);
    for(let j=1;j<stories;j++){
      const fy=j*2.8;
      k.box(0xbcb09c,x,fy-.1,front+.43,7.72,.22,1.15);
      for(const dx of [-2.1,1.7]){
        k.box(0x353c3c,x+dx,fy+1.09,front+.05,1.58,2.16,.08);
        k.box(0x778d8b,x+dx-.19,fy+1.30,front+.10,.89,1.33,.05,"glass");
        k.box(0xe0d7b9,x+dx,fy+1.24,front+.14,.055,1.86,.068);
      }
      for(const dx of [-3.6,-1.2,1.2,3.6])k.box(wood,x+dx,fy+.51,front+.96,.11,1.02,.10);
      for(const dy of [.43,.93])k.box(wood,x,fy+dy,front+.96,7.38,.12,.12);
      if(i%2===0)k.plant(x-2.9,fy,front+.51,.64,i+12);
    }
    k.box(0x6e7068,x,h+.11,-30.1,7.9,.21,5.9);
    if(i%2)k.part("column","paint",0x45535b,x+1.4,h+.66,-30.6,1.32,1.13,1.32);
  }
  for(const [i,x] of [-15.2,0,7.6,15.2].entries()){
    k.box(0x5b5245,x,1.28,-27.62,3.2,2.55,.12);
    for(let j=0;j<16;j++)k.box(i%2?0x878c82:0xac9d85,x,.14+j*.15,-27.52,3.05,.13,.05);
    k.part("box","metal",i%2?0x9d6047:0x8f8068,x,2.61,-27.13,3.65,.09,1.27,.17);
    k.box(0x686354,x+3.21,2.8,-27.57,.085,5.6,.10,"metal");
  }
  for(let strand=0;strand<3;strand++){
    const dz=strand*.11;
    k.beam(wood,[-18,6.6,-27+dz],[-1,5.83,-26.6+dz],.014);
    k.beam(wood,[-1,5.83,-26.6+dz],[17.6,6.77,-27+dz],.014);
  }
  k.elevation=poolLanding;
  mural(k,-7.6,1.76,-27.71);
  // Pool table in the covered games alcove at the water's east end.
  const bx=15.1,bz=-22;
  for(const x of [bx-1.1,bx+1.1])for(const z of [bz-.53,bz+.53])k.box(wood,x,.39,z,.18,.78,.19);
  k.wall(wood,bx,.83,bz,3.05,.19,1.69);k.box(0x28695c,bx,.936,bz,2.84,.045,1.49);
  for(const x of [bx-1.38,bx,bx+1.38])for(const z of [bz-.69,bz+.69])k.part("column","paint",0x242623,x,.963,z,.11,.015,.11);
  for(let i=0;i<5;i++)k.part("ball","paint",[ivory,brass,tileRed,teal,wood][i],bx-.9+i*.35,.996,bz+.24*Math.cos(i*2),.076,.076,.076);
  // Chaise lounges, slatted backs, cotton cushions and pool coping.
  for(const x of [-2.9,.25,3.4]){
    k.wall(wood,x,.23,-17.45,.91,.19,1.85);
    k.part("rounded","mineral",ivory,x,.38,-17.49,.86,.14,1.8);
    k.part("box","paint",teal,x,.64,-16.75,.87,.12,.85,-.67);
  }
}
const tileRed=0xae5841;
