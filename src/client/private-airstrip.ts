import * as T from "three/webgpu";
import {VenueKit,random,type Point} from "../world/venue-kit";
import {surfaceColor} from "../world/surfaces";

const steel=0x737d87,ink=0x192330,white=0xf1f2e9;
export const privateRunway={name:"Ilha do Vento",x:3950,z:6040,y:3,halfWidth:18,halfLength:600};
const {halfWidth,halfLength}=privateRunway;
const landing=2*halfLength,width=halfWidth*2,apronZ=-48;
const peninsula=halfLength+74;

// Map metres, with the northern threshold at the top of the texture. Tyre
// tracks darken the touchdown bands and fade out into the long roll-out.
function runwayMaterial() {
  const sheet=document.createElement("canvas");
  sheet.width=384;sheet.height=4096;
  const ctx=sheet.getContext("2d",{willReadFrequently:true})!,rnd=random(72);
  ctx.scale(sheet.width/width,sheet.height/landing);
  ctx.fillStyle="#535354";ctx.fillRect(0,0,width,landing);
  for(let x=0;x<width;x+=4.5){
    ctx.fillStyle="rgba(25,20,19,"+(.06+.08*rnd())+")";
    ctx.fillRect(x,0,4.5,landing);
    ctx.fillStyle="#2929366a";ctx.fillRect(x,0,.095,landing);
  }
  for(let i=rnd()*26;i<landing;i+=28+rnd()*20) {
    const x=Math.floor(8*rnd())*4.5;
    ctx.fillStyle="#a29f9a20";ctx.fillRect(x,i,4.5,3+rnd()*5);
  }
  for(const side of [-1,1]){
    ctx.fillStyle="#827965";ctx.fillRect(side===-1?0:width-.6,0,.6,landing);
    ctx.fillStyle="#eee8d9";ctx.fillRect(halfWidth+side*17-.23,0,.46,landing);
  }
  for(let i=66;i<landing-57;i+=28) {
    if(Math.abs(i+8-(halfLength+apronZ))>34)ctx.fillRect(halfWidth-.38,i,.76,16);
  }
  for(let end=0;end<2;end++){
    ctx.fillStyle="#eee8d9";ctx.fillRect(1,4,width-2,1.3);
    for(const side of [-1,1]){
      for(let i=0;i<6;i++)ctx.fillRect(halfWidth+side*(2.3+2.38*i)-.72,9,1.44,19);
      for(const d of [87,265,352])for(let j=0;j<(d===87?3:d===265?2:1);j++)
        ctx.fillRect(halfWidth+side*(6.2+2.3*j)-.72,d,1.44,17);
      ctx.fillRect(halfWidth+side*8.6-1.7,158,3.4,32);
    }
    ctx.save();ctx.translate(halfWidth,39);ctx.scale(-1,-2.05);
    ctx.textAlign="center";ctx.font="900 11px sans-serif";
    ctx.fillText(end?"36":"18",0,0,15);ctx.restore();
    for(let i=0;i<108;i++){
      const y=52+122*rnd(),span=42+200*rnd(),offset=(rnd()-.5)*4;
      const streak=ctx.createLinearGradient(0,y,0,y+span);
      streak.addColorStop(0,"#16151b00");streak.addColorStop(.12,"#16151b29");streak.addColorStop(1,"#16151b00");
      ctx.fillStyle=streak;
      for(const side of [-1,1])ctx.fillRect(halfWidth+side*(2.4+rnd())+offset,y,.1+rnd()*.28,span);
    }
    ctx.translate(width,landing);ctx.rotate(Math.PI);
  }
  // Curved lead-ins to the apron. The west edge stripe breaks at the exit.
  ctx.fillStyle="#535354";ctx.fillRect(.5,halfLength+apronZ-12,1,24);
  ctx.strokeStyle="#e4aa3c";ctx.lineWidth=.32;
  for(const sign of [-1,1]){
    const y=halfLength+apronZ;
    ctx.beginPath();ctx.moveTo(0,y);ctx.quadraticCurveTo(halfWidth,y,halfWidth,y+sign*28);ctx.stroke();
  }
  const pixels=ctx.getImageData(0,0,sheet.width,sheet.height);
  for(let i=0;i<pixels.data.length;i+=4){
    const grain=(rnd()-.5)*30;
    pixels.data[i]+=grain;pixels.data[i+1]+=grain;pixels.data[i+2]+=grain;
  }
  ctx.putImageData(pixels,0,0);
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return new T.MeshStandardMaterial({map,roughness:.91});
}

// One bank profile for the grass mesh, the palms and the flight surface.
// Only the apron and the painted strip are perfectly level.
function shore(side:number,z:number){
  const inlet=z*side+86;
  const span=105+24*Math.sin(z*.026+side)+11*Math.cos(z*.06+side)
    -39*Math.exp(-inlet*inlet/5200);
  const broad=side<0?38*(1-T.MathUtils.smoothstep(Math.abs(z-apronZ),62,110)):0;
  const taper=Math.sqrt(Math.min(1,Math.max(0,(peninsula-Math.abs(z))/74)));
  return Math.max(60+broad,span)*taper;
}
export function privateStripHeight(x:number,z:number){
  const dx=x-privateRunway.x,dz=z-privateRunway.z,r=Math.abs(dx),d=Math.abs(dz);
  if(r>145||d>halfLength+34)return;
  if(d<=halfLength&&r<=halfWidth)return privateRunway.y;
  if(dx<=-halfWidth&&dx>=-84&&Math.abs(dz-apronZ)<=31.5)return privateRunway.y+.025;
  const edge=T.MathUtils.lerp(shore(Math.sign(dx),dz),halfWidth,T.MathUtils.smoothstep(d,halfLength,halfLength+34));
  if(r<=edge)return privateRunway.y-.14*Math.max(0,r-halfWidth)/Math.max(.01,edge-halfWidth);
}

function island(kit:VenueKit) {
  const grass=surfaceColor("leafy_grass"),sand=surfaceColor("coast_sand_01");
  const bank:number[]=[],inland:number[]=[];
  const stations=[-halfLength,halfLength,peninsula];
  for(let z=-peninsula;z<peninsula;z+=8)stations.push(z);
  let previous:Point[]|undefined;
  for(const z of stations.sort((a,b)=>a-b)) {
    const end=Math.sqrt(Math.max(0,Math.min(1,(peninsula-Math.abs(z))/74)));
    // Narrow the grass at the two headlands, leaving a crescent of sand.
    const tip=T.MathUtils.smoothstep(Math.abs(z),halfLength,halfLength+34);
    const left=-shore(-1,z),right=shore(1,z);
    const shoulder=halfWidth*end;
    const row:Point[]=[
      [left-22*end,-4,z],[left-10*end,-1.75,z],[T.MathUtils.lerp(left,-shoulder,tip),-.14,z],
      [-shoulder,0,z],[shoulder,0,z],
      [T.MathUtils.lerp(right,shoulder,tip),-.14,z],[right+10*end,-1.75,z],[right+22*end,-4,z],
    ];
    if(Math.abs(z)>halfLength+34)for(const point of row)point[1]=Math.max(-4,point[1]-(Math.abs(z)-halfLength-34)*.105);
    if(previous)for(let i=0;i<row.length-1;i++){
      if(i===3&&z<=halfLength&&z>-halfLength)continue;
      const target=i>=2&&i<=4&&Math.abs(z-4)<halfLength+38?inland:bank;
      target.push(...row[i],...row[i+1],...previous[i],...previous[i],...row[i+1],...previous[i+1]);
    }
    previous=row;
  }
  function ground(positions:number[],map:T.Texture,scale:number,color:number) {
    const geometry=new T.BufferGeometry();
    const uv:number[]=[];
    for(let i=0;i<positions.length;i+=3)uv.push(positions[i]/scale,positions[i+2]/scale);
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    geometry.computeVertexNormals();
    kit.custom(geometry,new T.MeshStandardMaterial({map,color,roughness:1}));
  }
  ground(inland,grass,18,0x8abd71);
  ground(bank,sand,13,0xffe7c0);
}

function hangar(kit:VenueKit,x:number,z:number) {
  const color=0x207973;
  const side=Math.sign(x),front=x-18*side;
  kit.box(0x99938c,side*51,-.09,z,66,.23,63);
  kit.box(0x99938c,x+12,-.09,z+33,8,.23,5);
  for(let seam=-30;seam<=30;seam+=6){
    kit.box(steel,side*51,.031,z+seam,66,.014,.055);
    kit.box(steel,side*51+seam,.031,z,.055,.014,63);
  }
  // Taxi lead-in and two compact parking bays clear of the hangar door.
  const yellow=0xf1b02f;
  kit.box(yellow,side*31.5,.046,z,27,.022,.32,"paint");
  for(const end of [-1,1]){
    kit.box(yellow,side*34,.05,z+end*19.5,12,.02,.18,"paint");
    for(const sign of [-1,1])kit.box(white,side*34,.05,z+end*19.5+sign*4.8,12,.02,.15,"paint");
    kit.box(yellow,side*38,.05,z+end*19.5,.3,.02,4.5,"paint");
    kit.box(ink,front-side*.74,.16,z+end*17,.17,.32,9.9);
    for(let i=0;i<17;i++)kit.box(0x348780,front-side*.67,7.56,z+end*(12.32+i*.59),.12,5.88,.075,"metal");
  }
  kit.wall(0xe0d7c4,x,5.9,z,36,12,44);
  const gable=new T.Shape();
  gable.moveTo(-22,11.65);
  gable.lineTo(0,14.54);
  gable.lineTo(22,11.65);
  gable.closePath();
  const roof=new T.ExtrudeGeometry(gable,{depth:36,bevelEnabled:false}).rotateY(Math.PI/2);
  kit.custom(roof,new T.MeshStandardMaterial({color:0xefe6d1}),x-18,0,z);
  for(const half of [-1,1]){
    kit.part("box","metal",color,x,13.13,z+half*11.25,38,.48,23.13,half*.125);
    kit.box(color,front-side*.12,5.25,z+half*17,1,10.75,10);
    for(let rib=0;rib<10;rib++){
      kit.part("box","metal",0x459e99,x+rib*4-18,13.41,z+half*11.25,.09,.15,23.13,half*.125);
    }
    kit.box(ink,front-side*.7,1.95,z+half*17,.2,3.9,2.3);
    kit.box(steel,front-side*.82,1.8,z+half*17,.1,3.6,2);
    kit.box(0x314e57,front-side*.9,2.4,z+half*17,.08,1.35,1.5,"glass");
    kit.box(0x93a59b,front-side*1.1,4,z+half*17,1.6,.21,3,"metal");
    for(let bay=0;bay<5;bay++)kit.box(0xc3e0eb,x+bay*6-12,7.8,z+half*22.1,5.62,2,.23,"glass");
  }
  kit.box(ink,front-side*.33,4.9,z,.74,10.05,24);
  for(let i=0;i<7;i++)kit.box(steel,front-side*.73,.85+1.34*i,z,.12,1.27,23.65,"metal");
  kit.box(0x1e3543,front-side*.8,7.1,z,.14,1.1,23.65,"glass");
  for(let i=-5;i<=5;i++)kit.box(steel,front-side*.9,7.1,z+2.16*i,.09,1.15,.09,"metal");
  kit.box(ink,front-side*.85,.13,z,.17,.23,23.7);
  kit.box(ink,front-side*.98,10.37,z,1.46,.33,24.81,"metal");
  kit.label("ILHA DO VENTO",front-side*.57,11.15,z,15,2.2,"#172f3e","#fff7d9",true).rotation.y=-side*Math.PI/2;
  for(const end of [-1,1]){
    kit.box(white,front-side,9.98,z+end*9,.35,.3,1.9,"light");
    for(let i=0;i<6;i++)kit.box(color,x+6.6*i-16.5,5.81,z+end*22.23,.35,11.87,.5,"metal");
    for(const dz of [12.6,19.5]){
      for(let band=0;band<5;band++)kit.part("column","paint",band%2?ink:0xffb322,front-side*2.65,.17+band*.32,z+end*dz,.25,.32,.25);
    }
  }
}

function groundCrewCart(kit:VenueKit,x:number,z:number) {
  // Tow tractor, drawbar and covered luggage trolley.
  kit.block(x,z+1.95,2.04,6.87);
  for(const trailer of [false,true]){
    const cz=z+(trailer?3.9:0);
    kit.box(ink,x,.11,cz,1.46,.16,2.1);
    for(const side of [-1,1])for(const end of [-1,1]){
      const axleZ=cz+end*.86;
      kit.part("column","mineral",0x212023,x+side*.83,.43,axleZ,.73,.34,.73,0,0,Math.PI/2);
      kit.part("column","metal",steel,x+side*1.01,.43,axleZ,.45,.04,.45,0,0,Math.PI/2);
    }
    kit.box(white,x,.72,cz,1.93,.32,2.97,"paint");
  }
  kit.box(0xe59c24,x,1.1,z,1.88,.58,2.91,"paint");
  kit.box(0x273e4a,x,1.81,z-.38,1.72,.96,1.46,"glass");
  kit.box(white,x,2.29,z-.38,1.88,.12,1.62,"paint");
  kit.box(0xf46a21,x,2.49,z,.39,.27,.39,"light");
  for(const s of [-1,1]){
    for(const t of [-1,1])kit.box(white,x+s*.86,1.8,z-.38+t*.71,.09,.97,.1);
    kit.box(white,x+s*.69,1.07,z-1.47,.36,.2,.06,"light");
  }
  kit.box(steel,x,.6,z+2,.16,.16,1.23,"metal");
  kit.box(0xb3c4c2,x,1.68,z+3.9,1.9,1.6,2.82,"metal");
  for(const s of [-1,1]){
    kit.box(0x225651,x+s*.95,1.68,z+3.9,.07,1.42,2.59);
    for(let j=-1;j<=1;j++)kit.box(steel,x+s*.99,1.69,z+3.9+1.15*j,.06,1.43,.07,"metal");
  }
}

function palms(kit:VenueKit) {
  const rnd=random(81);
  const leaves:number[]=[],colors:number[]=[];
  for(const side of [-1,1])for(let i=0;i<52;i++){
    const z=(rnd()-.5)*(landing-64),x=side*(43+Math.max(0,shore(side,z)-61)*rnd());
    if(side<0&&Math.abs(z-apronZ)<68||Math.abs(Math.abs(z)-halfLength+130)<18)continue;
    const height=5+rnd()*7,angle=rnd()*Math.PI*2;
    const dx=Math.sin(angle)*height*.18,dz=Math.cos(angle)*height*.18;
    kit.beam(0x675138,[x,-.26,z],[x+dx*.23,height*.52,z+dz*.23],.24);
    kit.beam(0x947054,[x+dx*.23,height*.51,z+dz*.23],[x+dx,height,z+dz],.18);
    for(let leaf=0;leaf<12;leaf++){
      const yaw=angle+2.4*leaf,s=Math.sin(yaw),c=Math.cos(yaw);
      const color=new T.Color([0x27603b,0x6c983e,0x427542][leaf%3]);
      const length=3.8+leaf*.16;
      const edge=(along:number,width:number):Point=>[
        x+dx+s*along*length+c*width,
        height+6*along*(1-along)-along*(leaf%4)*.55,
        z+dz+c*along*length-s*width
      ];
      const base=edge(0,0),left=edge(.48,-.69),right=edge(.48,.69),tip=edge(1,0);
      leaves.push(...base,...left,...right,...right,...left,...tip);
      for(let j=0;j<6;j++)colors.push(color.r,color.g,color.b);
    }
    if(i%3===0){
      for(let j=0;j<5;j++)kit.part("blade","leaf",j%2?0x4d7536:0x335c36,x+side*rnd()*9,0,z-9+j*4,4+rnd()*7,3+rnd()*6,7+rnd()*6);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(leaves,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  kit.custom(geometry,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.85}));
}

// A short ladder of approach lamps on low piers reads from the water.
// Lenses, including the inset taxiway lights, share one unlit colour batch.
function lighting(kit:VenueKit){
  const lenses:{x:number;y:number;z:number;w:number;h:number;d:number;color:number}[]=[];
  const add=(x:number,y:number,z:number,color:number,w=.53,h=.22,d=.48)=>lenses.push({x,y,z,w,h,d,color});
  const warm=0xffefd3;
  for(const side of [-1,1]){
    for(let z=-halfLength+12;z<halfLength;z+=24){
      if(side<0&&Math.abs(z-apronZ)<14)continue;
      const x=side*(halfWidth+.65);
      kit.box(ink,x,.09,z,.53,.26,.5);
      add(x,.32,z,warm);
    }
    for(let i=-7;i<=7;i++){
      const z=side*(halfLength-1),x=i*2.34;
      add(x,.036,z+side*.22,0x51ffae,.98,.072,.41);
      add(x,.036,z-side*.22,0xff4032,.98,.072,.41);
    }
    for(let i=1;i<=6;i++){
      const z=side*(halfLength+18*i),span=i===4?6:1;
      kit.box(ink,0,1,z,span*2.8+.94,.18,.45,"metal");
      for(const x of [-1,1])kit.box(0xc46331,x*span,.93-3.25,z,.25,6.5,.24);
      for(let j=-span;j<=span;j++)add(j*1.4,1.25,z,warm,.67,.34,.38);
    }
    for(let i=1;i<=5;i++)add(-halfWidth-i*4.5,.17,apronZ+side*14,0x419cee,.31,.27,.31);
  }
  const bulb=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),lenses.length);
  const matrix=new T.Matrix4(),color=new T.Color();
  lenses.forEach(({x,y,z,w,h,d,color:tint},i)=>{
    bulb.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
    bulb.setColorAt(i,color.setHex(tint));
  });
  kit.group.add(bulb);

  // A shared vertical halo is broadside to both ends of the flight path.
  const c=document.createElement("canvas");c.width=c.height=64;
  const ctx=c.getContext("2d")!,halo=ctx.createRadialGradient(32,32,0,32,32,32);
  halo.addColorStop(0,"#ffffffe0");halo.addColorStop(.16,"#ffffff40");
  halo.addColorStop(.39,"#ffffff0e");halo.addColorStop(.68,"#ffffff03");halo.addColorStop(1,"#ffffff00");
  ctx.fillStyle=halo;ctx.fillRect(0,0,64,64);
  const texture=new T.CanvasTexture(c);
  const geometry=new T.BufferGeometry(),positions:number[]=[],uv:number[]=[],colors:number[]=[];
  for(const lamp of lenses){
    if(lamp.color===0xff4032)continue;
    const r=lamp.w*2.65;
    color.setHex(lamp.color);
    for(const [u,v] of [[0,0],[1,0],[1,1],[1,1],[0,1],[0,0]]){
      positions.push(lamp.x+(u-.5)*r*2,lamp.y+(v-.5)*r*2,lamp.z);
      uv.push(u,v);colors.push(color.r,color.g,color.b);
    }
  }
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  const glow=kit.custom(geometry,new T.MeshBasicMaterial({map:texture,vertexColors:true,transparent:true,depthWrite:false,
    toneMapped:false,blending:T.AdditiveBlending,side:T.DoubleSide}));
  glow.material.forceSinglePass=true;
}

function windsocks(kit:VenueKit){
  const orange=0xe85b20;
  const positions:number[]=[],colors:number[]=[],color=new T.Color();
  for(const side of [-1,1]){
    const x=side*35,z=side*(halfLength-130);
    kit.wall(steel,x,.07,z,1.6,.41,1.6);
    for(let band=0;band<6;band++)kit.part("column","paint",band%2?white:orange,x,.85+band*1.5,z,.17,1.5,.17);
    for(const y of [-1,1])kit.beam(steel,[x,8.74,z],[x+1.2,8.74+y*.62,z],.045);
    const rim=(i:number,j:number):Point=>{
      const radius=.62-i*.082,angle=j*Math.PI/6;
      return [x+1.2+i*1.1,8.74-i*i*.054+Math.cos(angle)*radius,z+Math.sin(angle)*radius];
    };
    for(let i=0;i<5;i++)for(let j=0;j<12;j++){
      color.setHex(i%2?white:orange);
      positions.push(...rim(i,j),...rim(i,j+1),...rim(i+1,j),...rim(i,j+1),...rim(i+1,j+1),...rim(i+1,j));
      for(let n=0;n<6;n++)colors.push(color.r,color.g,color.b);
    }
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  shape.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  shape.computeVertexNormals();
  kit.custom(shape,new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide})).castShadow=true;
}

// The observation room faces the runway above the apron office.
function dispatch(kit:VenueKit,x:number,z:number){
  const green=0x256061;
  kit.box(0xbab29e,x,.02,z,15,.3,16);
  kit.wall(0xe9dfc6,x,4.77,z,8,9.44,8);
  for(const side of [-1,1]){
    kit.box(green,x+side*3.54,4.8,z,1.14,9.6,8.4,"paint");
    kit.box(ink,x+side*4.14,1.58,z,.13,3.15,1.78);
    kit.box(steel,x+side*4.23,1.55,z,.09,2.97,1.59,"metal");
    kit.box(green,x+side*4.65,3.33,z,2.6,.16,2.68,"metal");
    for(const y of [2,5.12,7.48]){
      kit.box(0x2a414b,x,y,z+side*4.04,5.65,1.45,.15,"glass");
      kit.box(white,x,y-.8,z+side*4.12,5.81,.12,.35);
      for(const u of [-1,0,1])kit.box(steel,x+u*1.4,y,z+side*4.13,.065,1.48,.07,"metal");
      if(y>2)kit.box(0x2a414b,x+side*4.13,y,z,.12,1.45,4.2,"glass");
    }
  }
  kit.box(ink,x,9.36,z,10.74,.94,10.74,"metal");
  kit.box(0xe3ded3,x,9.76,z,12,.38,12);
  kit.box(ink,x,10.22,z,9,.56,9);
  kit.box(0xe3ded3,x,13.25,z,11.84,.48,11.84);
  kit.box(green,x,13.61,z,12.56,.27,12.56,"metal");
  for(const side of [-1,1]){
    for(let i=-2;i<=2;i++){
      const glass=i%2?0x265163:0x335965;
      kit.part("box","glass",glass,x+i*1.85,11.7,z+side*4.63,1.8,2.76,.12,side*.17);
      kit.part("box","glass",glass,x+side*4.63,11.7,z+i*1.85,.12,2.76,1.8,0,0,-side*.17);
    }
    for(let i=-2.5;i<=2.5;i++){
      kit.part("box","metal",ink,x+i*1.85,11.7,z+side*4.63,.12,2.76,.24,side*.17);
      kit.part("box","metal",ink,x+side*4.63,11.7,z+i*1.85,.24,2.76,.12,0,0,-side*.17);
      kit.box(steel,x+side*5.8,10.45,z+i*2.32,.075,1.1,.075,"metal");
      kit.box(steel,x+i*2.32,10.45,z+side*5.8,.075,1.1,.075,"metal");
    }
    for(const y of [10.38,10.96]){
      kit.box(steel,x+side*5.8,y,z,.09,.09,11.68,"metal");
      kit.box(steel,x,y,z+side*5.8,11.68,.09,.09,"metal");
    }
  }
  kit.part("column","metal",steel,x,16.3,z,.21,5.8,.21);
  kit.box(0xff6e35,x,19.26,z,.32,.33,.32,"light");
  kit.box(steel,x+2.55,14.2,z-2.25,2.2,1,1.3,"metal");
}

/** The runway centre is the local origin. The finished surface is at y = 0. */
export function createPrivateAirstrip() {
  const kit=new VenueKit();
  island(kit);
  kit.custom(new T.PlaneGeometry(privateRunway.halfWidth*2,privateRunway.halfLength*2).rotateX(-Math.PI/2),runwayMaterial());
  hangar(kit,-64,apronZ);
  groundCrewCart(kit,-34,apronZ-21);
  dispatch(kit,-52,apronZ+43);
  windsocks(kit);
  palms(kit);
  lighting(kit);
  const strip=kit.finish({...privateRunway,yaw:0});
  strip.group.name=privateRunway.name;
  return strip;
}
