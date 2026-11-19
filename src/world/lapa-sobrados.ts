import {FacadePanels} from "./street-detail-materials";
import {VenueKit} from "./venue-kit";

// Original narrow shops occupy two fictional bays at the foot of Rua Manoel Carneiro.
// The centre of each aperture stays open to a three-metre floor with real wall returns.
export function buildLapaShop(k:VenueKit,shelves:FacadePanels,upper:FacadePanels,side:number){
  const x=side*4.44,w=3.59,depth=3.95,front=.015,back=front-depth;
  const ochre=side<0?0xc19961:0x9db2a8,trim=side<0?0xd7c3a2:0xc8c7b2;
  const shutter=side<0?0x476555:0x42757a,slats=side<0?0x324d43:0x2c5b60;
  const left=x-w/2,right=x+w/2;
  k.wall(ochre,x,2.66,back+.10,w,5.32,.20);
  for(const column of [left+.105,right-.105]){
    k.wall(ochre,column,2.57,-1.90,.21,5.14,3.85);
    k.box(trim,column,.28,front+.045,.26,.56,.20);
    k.box(trim,column,1.55,front+.005,.23,2.52,.14);
    k.box(trim,column,2.66,front+.07,.31,.16,.28);
  }
  // Wood-lined ceiling and a raised, chipped threshold frame the darker interior.
  k.box(0x877b69,x,.065,-1.87,w-.38,.13,3.69);
  k.floor(x,-1.78,w-.39,3.83,.13);
  k.box(0x9d927a,x,.075,front+.21,w+.12,.15,.44);k.floor(x,front+.21,w+.12,.44,.15);
  k.box(0x756045,x,2.77,-1.89,w-.18,.12,3.88);
  for(const z of [-.42,-1.56,-2.80])k.box(0x645540,x,2.68,z,w-.16,.10,.085);
  k.box(side<0?0x434d44:0x636b56,x,1.47,back+.215,w-.39,2.65,.09);
  // The rear shelf panel frames just the stock, preserving parallax against raised merchandise.
  shelves.panel(x,.84,back+.268,0,1,w-.44,1.48,
    side<0?[.178,.704,.121,.177]:[.601,.691,.249,.186]);
  for(const col of [-1,1])k.box(0x64563e,x+col*1.44,1.47,back+.30,.052,1.85,.14);
  for(let level=0;level<3;level++){
    const sy=.96+.48*level;
    k.box(0x8f7252,x,sy,back+.44,w-.49,.056,.48);
    for(let i=0;i<13;i++){
      const bx=x-1.31+i*.216;
      if(side<0){
        const tint=[0x4c6141,0x6c6c44,0x795c35,0x7f7362][(level+i)%4];
        k.part("column","glass",tint,bx,sy+.138,back+.48,.084,.217,.084);
        k.part("column","glass",tint,bx,sy+.286,back+.48,.038,.092,.038);
        if(i%3===0)k.part("column","paint",0xc0b699,bx,sy+.14,back+.48,.085,.079,.085);
      }else{
        const tint=[0xc59853,0xa26344,0x89915b,0xc1af78][(i+level)%4];
        k.box(tint,bx,sy+.14,back+.47,.159,.217,.155,"paint");
        k.box(0xd7cbb0,bx,sy+.15,back+.555,.114,.052,.016,"paint");
      }
    }
  }
  for(const wallX of [left+.15,right-.15]){
    k.box(0xb4ab94,wallX,1.28,-1.77,.035,.053,3.35);
    for(let i=0;i<8;i++)k.box(0x8e8f7e,wallX,.68,front-.22-i*.44,.038,1.04,.016);
  }
  // Two shutters fold against the jambs instead of filling the entrance as a decal.
  for(const dir of [-1,1]){
    const sx=x+dir*(w*.5-.32);
    k.part("box","paint",shutter,sx,1.43,front-.22,.26,2.49,.38,0,dir*.15);
    for(let i=0;i<12;i++)k.box(slats,sx, .37+i*.179,front-.030,.218,.038,.044,"paint");
    for(const y of [.55,2.31])k.box(0x4c4f46,sx+dir*.1,y,front-.018,.041,.090,.052,"metal");
  }
  const counter=x+side*.78;
  k.wall(side<0?0x79735e:0x776349,counter,.61,-1.63,1.54,.95,.70,"paint");
  k.box(0xb9b09c,counter,1.11,-1.63,1.63,.10,.80);
  k.box(0x554c3d,counter,.22,-1.258,1.49,.16,.035);
  if(side<0){
    for(let j=0;j<4;j++){
      const xx=counter-.45+j*.22;
      k.part("column","glass",0x69816b,xx,1.27,-1.55,.076,.22,.076);
      k.part("column","glass",0x7c8d77,xx,1.41,-1.55,.033,.074,.033);
    }
    k.box(0x5a716e,x-side*1.19,.89,back+.76,.65,1.49,.72);
    k.box(0x66868a,x-side*1.19,1.0,back+1.127,.53,1.09,.022,"glass");
    k.box(0xc6bca8,x-side*1.19,1.62,back+1.13,.55,.13,.035);
    k.part("column","metal",0x8c8979,x-side*.78,.35,-.64,.40,.044,.40);
    k.part("column","metal",0x7c7b6f,x-side*.78,.28,-.64,.055,.42,.055);
    k.part("column","paint",0x9d5743,x-side*.78,.55,-.64,.41,.10,.41);
  }else{
    for(let row=0;row<2;row++)for(let i=0;i<5;i++){
      const xx=counter-.57+i*.262,zz=-1.52-row*.28;
      k.part("ball","paint",[0xdca149,0xc88c3a,0x87924b,0xadb14f][(i+row)%4],xx,1.269,zz,.22,.21,.22);
    }
    for(const z of [-1.95,-1.29])k.box(0xa27a50,counter,1.27,z,1.51,.20,.045);
  }
  const lampZ=-1.12;
  k.beam(0x594f42,[x,2.72,lampZ],[x,2.45,lampZ],.010);
  k.part("ball","metal",0x6a736a,x,2.43,lampZ,.22,.10,.22);
  k.part("ball","light",0xf6d5a3,x,2.36,lampZ,.084,.10,.084);
  // Upper quarters sit on the spanning lintel. The projecting sills and deep cornice
  // remain visible at grazing angles on the street and from the first flight.
  const facadeH=side<0?5.63:5.26;
  k.box(ochre,x,(2.82+facadeH)/2,-1.95,w,facadeH-2.82,depth);
  upper.panel(x,3.13,front+.025,0,1,w-.065,facadeH-3.22);
  for(const win of [-.89,.89]){
    k.box(trim,x+win,3.29,front+.105,1.32,.102,.32);
    for(const dir of [-1,1])k.box(trim,x+win+dir*.615,4.14,front+.046,.09,1.61,.118);
    k.box(trim,x+win,4.99,front+.095,1.32,.112,.24);
    for(let j=0;j<7;j++)k.box(0x53544a,x+win-.47+j*.158,3.54,front+.19,.02,.49,.024,"metal");
    k.box(0x57584d,x+win,3.789,front+.19,1.01,.031,.031,"metal");
  }
  k.box(trim,x,3.00,front+.063,w+.15,.18,.28);
  k.box(trim,x,facadeH-.12,front+.11,w+.16,.14,.31);
  k.box(0xb99e7e,x,facadeH+.013,front+.13,w+.30,.14,.44);
  const cloth=side<0?0x466655:0xae5f46;
  for(let j=0;j<12;j++){
    const offset=-w/2+(j+.5)*w/12,tint=j%3?cloth:0xc9c4a7;
    k.part("box","paint",tint,x+offset,2.72,front+.43,w/12+.001,.056,.98,.13);
    k.box(tint,x+offset,2.58,front+.88,w/12+.002,.18,.033,"paint");
  }
  for(const dir of [-1,1])k.beam(0x60665b,[x+dir*w*.43,2.22,front+.04],[x+dir*w*.43,2.65,front+.88],.019);
  k.label(side<0?"BOTECO DO ARCO":"MERCEARIA",x,2.96,front+.228,w*.84,.29,side<0?"#365a4c":"#275668","#f3e5be");
  const cab=x-side*1.41;
  k.box(0x65675c,cab,1.48,front+.106,.22,.32,.12,"metal");
  k.beam(0x706f60,[cab,1.65,front+.107],[cab,3.04,front+.107],.014);
}
