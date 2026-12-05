import {Skins,type surfaces} from "../client/casa-kit";
import {poolLanding,rearLanding} from "../world/coruja-site";
// The west house has one accessible upper level. Its lower storey is a closed
// foundation, so the bedroom, balcony and exterior staircase share a floor query.
import * as T from "three/webgpu";
import {VenueKit} from "../world/venue-kit";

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

export function furnishCorujaHouse(k:VenueKit,skin:Skins,m:ReturnType<typeof surfaces>){
  k.elevation=poolLanding;
  skin.elevation=poolLanding;
  const y=suiteLevel;
  const deck=(x:number,z:number,w:number,d:number,top:number,color:number)=>{
    k.box(color,x,top-.085,z,w,.17,d);k.floor(x,z,w,d,top);
  };
  skin.block(m.cream,-28,0,-19.6,14.2,y-.12,13.9);
  deck(-28,-19.6,14.3,14,y,ivory);
  deck(-20.23,-19.6,1.24,14,y,0xbda88c);
  skin.floor(m.ceramic,-35.0,-26.55,-20.9,-12.6,y+.012);
  for(let j=0;j<7;j++)k.box(j%2?0xa37b5a:0xb28d69,-20.76+j*.175,y+.013,-19.6,.169,.021,13.7);
  // Cream limewash above an ochre dado. The break in the south wall aligns with both rails.
  const sx=-22.75,sz=-12.6,steps=24,run=.35,width=2.66;
  const upperWall=(x:number,z:number,w:number,d:number)=>{
    skin.block(m.ochre,x,y,z,w,.91,d);
    skin.block(m.cream,x,y+.91,z,w,3.59,d);k.block(x,z,w,d);
    k.box(wood,x,y+.105,z,w+.025,.20,d+.025,"paint");
    k.box(ivory,x,y+.925,z,w+.032,.048,d+.032);
  };
  upperWall(-35,-19.6,.24,14);upperWall(-28,-26.5,14.15,.24);
  const left=sx-width/2,right=sx+width/2;
  upperWall((-35+left)/2,-12.7,left+35,.24);upperWall((right-20.8)/2,-12.7,-20.8-right,.24);
  k.box(0xcebd98,-27.2,y+4.52,-19.5,16.8,.24,14.9);
  for(let z=-26.4;z<-12.1;z+=1.65)k.box(wood,-27.2,y+4.35,z,16.4,.15,.13);
  for(const z of [-26.4,-22,-17.2,-12.7]){
    k.box(wood,-20.85,y+2.17,z,.16,4.34,.16);
    k.box(ivory,-20.85,y+.13,z,.23,.26,.23);
    k.box(ivory,-20.85,y+4.18,z,.24,.22,.24);
  }
  const railX=-19.68;
  k.wall(ochre,railX,y+.14,-19.6,.14,.28,13.9);
  for(const z of [-26.45,-12.7]){
    k.block(-20.27,z,1.24,.10);
    for(const h of [.48,.75,1.14])k.box(wood,-20.27,y+h,z,1.24,.064,.09,"paint");
  }
  for(const z of [-26.4,-24.1,-21.8,-19.5,-17.2,-14.9,-12.7])
    k.box(wood,railX,y+.58,z,.105,1.16,.11,"paint");
  for(const h of [.48,.75])k.box(teal,railX,y+h,-19.55,.046,.052,13.86,"paint");
  k.box(wood,railX,y+1.14,-19.55,.13,.08,13.94,"paint");
  // Poured risers and honed stone treads. Each cap is the surface under the player's foot.
  for(let i=0;i<steps;i++){
    const top=y*(steps-i)/steps,z=sz+(i+.5)*run;
    skin.block(m.cement,sx,0,z,width,top-.036,run);
    skin.block(m.ceramic,sx,top-.036,z+.011,width+.024,.036,run+.022,m.cement);
    k.floor(sx,z,width,run+.001,top);
  }
  for(const side of [-1,1]){
    const x=sx+side*(width/2-.055);
    for(let i=0;i<steps;i+=4){
      const z=sz+(i+.5)*run,h=y*(1-i/steps);
      k.box(0x48544e,x,h+.024,z,.13,.048,.13,"metal");
      k.beam(teal,[x,h,z],[x,h+.94,z],.027);
    }
    for(const [h,r,color] of [[.51,.018,teal],[.97,.041,wood]])
      k.beam(color,[x,y+h,sz+.5*run],[x,y/steps+h,sz+(steps-.5)*run],r);
    const end=sz+(steps-.5)*run;
    k.beam(teal,[x,y/steps,end],[x,y/steps+.97,end],.027);
    k.block(x,sz+steps*run/2,.082,steps*run);
  }
  // A freestanding casal bed, with a turned-down quilt and recessed feet.
  const bx=-33.52,bz=-22.6;
  for(const dx of [-.86,.86])for(const dz of [-.79,.79])
    k.box(wood,bx+dx,y+.12,bz+dz,.12,.24,.12,"paint");
  k.wall(wood,bx,y+.29,bz,2.18,.20,1.98,"paint");
  k.part("rounded","mineral",0xe6dac2,bx,y+.49,bz,2.10,.24,1.91);
  const quilt=new T.PlaneGeometry(1.64,2.00,26,34);
  quilt.rotateX(-Math.PI/2);
  const points=quilt.getAttribute("position"),woven:number[]=[];
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    const fold=.021*Math.sin(x*9+z*2)+.013*Math.cos(z*10+x*3);
    const hem=Math.max(0,Math.abs(z)-.95)*3.3+Math.max(0,x-.75)*1.7;
    points.setY(i,fold-hem);
    const thread=Math.cos(z*31+x*.25)>.5?.77:1;
    const edge=Math.abs(z)>.74&&Math.abs(z)<.83;
    const col=new T.Color(edge?0xc7aa78:0x467b7a).multiplyScalar(thread);
    woven.push(col.r,col.g,col.b);
  }
  quilt.computeVertexNormals();quilt.setAttribute("color",new T.Float32BufferAttribute(woven,3));
  k.custom(quilt,new T.MeshStandardMaterial({vertexColors:true,roughness:.97,side:T.DoubleSide}),bx+.30,y+.657,bz);
  k.box(wood,bx-1.05,y+.70,bz,.10,1.08,2.04,"paint");
  for(const z of [bz-.94,bz+.94]){
    for(const x of [bx-1.05,bx+1.05])k.part("column","metal",brass,x,y+1.08,z,.053,2.16,.053);
    k.box(wood,bx,y+2.16,z,2.16,.065,.065,"paint");
  }
  for(const x of [bx-1.05,bx+1.05])k.box(wood,x,y+2.16,bz,.065,.065,1.89,"paint");
  for(const z of [bz-.46,bz+.46])k.part("rounded","mineral",ivory,bx-.72,y+.68,z,.48,.16,.78);
  for(const z of [bz-1.4,bz+1.4]){
    k.box(0x4d3c32,bx-.84,y+.058,z,.42,.116,.45,"paint");
    k.wall(wood,bx-.84,y+.34,z,.50,.51,.54,"paint");
    k.box(0x966c4b,bx-.58,y+.41,z,.026,.205,.48,"paint");
    k.box(brass,bx-.55,y+.43,z,.035,.025,.10,"metal");
    k.part("column","metal",brass,bx-.84,y+.72,z,.05,.28,.05);
    k.part("column","light",0xffdea3,bx-.84,y+.92,z,.27,.20,.27);
  }
  // A woven rug, a writing desk and a settee with a visible frame under its cushions.
  k.box(0x884c41,-28.4,y+.020,-20.3,3.10,.014,4.36);
  k.box(0xd1a264,-28.4,y+.029,-20.3,2.92,.006,4.18);
  k.box(0x965e4e,-28.4,y+.035,-20.3,2.78,.005,4.04);
  for(let i=0;i<4;i++)k.part("box","mineral",0xaf7d58,-28.4,y+.041,-21.8+i,.48,.005,.48,0,.785);
  k.wall(wood,-32.1,y+.75,-14.35,1.48,.055,.69,"paint");
  for(const x of [-32.75,-31.45])for(const z of [-14.61,-14.09])k.box(wood,x,y+.36,z,.055,.72,.055,"paint");
  k.box(wood,-32.1,y+.65,-14.35,1.33,.15,.55,"paint");
  k.box(brass,-32.1,y+.65,-14.64,.12,.024,.032,"metal");
  k.box(0x5c7e78,-32.46,y+.802,-14.32,.32,.049,.23);
  const seatX=-28.1,seatZ=-25.74;
  for(const dx of [-.83,.83])for(const dz of [-.28,.28])
    k.box(wood,seatX+dx,y+.165,seatZ+dz,.065,.33,.065,"paint");
  k.wall(wood,seatX,y+.31,seatZ,1.85,.12,.74,"paint");
  for(const dx of [-.435,.435])k.part("rounded","mineral",0xb9a07c,seatX+dx,y+.44,seatZ,.85,.16,.67);
  k.part("box","paint",teal,seatX,y+.66,seatZ-.32,1.84,.59,.09,-.10);
  for(const [x,z,s] of [[-20.4,-26, .72],[-16.2,-26.6,1],[10.6,-26.6,1]])
    k.plant(x,x<-19?y:.04,z,s,Math.round(-x*7));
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
  k.elevation=rearLanding;skin.elevation=rearLanding;
  for(const [i,x] of [-15.2,-7.6,0,7.6,15.2].entries()){
    const stories=[2,3,2,3,2][i],h=stories*2.8,front=-27.72;
    const paint=[m.ochre,m.brick,m.aqua,m.rose,m.cream][i];
    const foundation=rearLanding-poolLanding;
    skin.block(m.cement,x,-foundation,-30.3,7.53,foundation,5.12);
    skin.block(paint,x,0,-30.3,7.53,h,5.12);k.block(x,-30.3,7.5,5.12);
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
  const gx=15.1,gz=-22;
  for(const x of [gx-1.1,gx+1.1])for(const z of [gz-.53,gz+.53])k.box(wood,x,.39,z,.18,.78,.19);
  k.wall(wood,gx,.83,gz,3.05,.19,1.69);k.box(0x28695c,gx,.936,gz,2.84,.045,1.49);
  for(const sign of [-1,1]){
    for(const dx of [-.70,.70])k.box(wood,gx+dx,.966,gz+sign*.775,1.27,.093,.13,"paint");
    k.box(wood,gx+sign*1.45,.966,gz,.13,.093,1.40,"paint");
  }
  for(const x of [gx-1.38,gx,gx+1.38])for(const z of [gz-.69,gz+.69])k.part("column","paint",0x242623,x,.963,z,.11,.015,.11);
  for(let i=0;i<5;i++)k.part("ball","paint",[ivory,brass,tileRed,teal,wood][i],gx-.9+i*.35,.996,gz+.24*Math.cos(i*2),.076,.076,.076);
  // A single iroko chaise stays on the level north terrace, outside the escort line.
  const x=4.3,z=-21.35;
  for(const dx of [-.31,.31])for(const dz of [-.78,.78])
    k.box(wood,x+dx,.17,z+dz,.075,.34,.075,"paint");
  k.wall(wood,x,.30,z,.79,.11,1.96,"paint");
  for(let j=0;j<8;j++)k.box(0xb18c64,x,.37,z-.85+j*.127,.75,.038,.108,"paint");
  k.part("rounded","mineral",ivory,x,.416,z-.37,.71,.10,1.16);
  k.part("box","paint",wood,x,.58,z+.53,.77,.075,.87,-.51);
  k.part("rounded","mineral",teal,x,.63,z+.50,.70,.103,.85,-.51);
}
const tileRed=0xae5841;
