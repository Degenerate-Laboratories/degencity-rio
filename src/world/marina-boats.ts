import {PropMesh,type XYZ} from "./prop-mesh";

const stainless=0xc7ccc6,teak=0xb09469,glass=0x254956,ivory=0xe9e8de;
const sheers=[[0,.78],[.07,.91],[.23,1],[.48,.99],[.65,.91],[.81,.73],[.93,.39],[1,.018]];
function beamAt(t:number){
  let i=1;while(i<sheers.length-1 && t>sheers[i][0])i++;
  const [u,w]=sheers[i-1],[v,n]=sheers[i];return w+(n-w)*(t-u)/(v-u);
}
export function shell(g:PropMesh,L:number,W:number,H:number,hull:number,x0=0) {
  // Sections progressively round into a deep V below the waterline; above it the
  // bow flares and the sheer rises toward the foredeck. Coordinates are in metres.
  const sections=26,rings=[[-.40,0],[-.27,.35],[-.14,.66],[.04,.88],[.48,.98],[.91,1],[1,.98]];
  const point=(t:number,j:number,side:number):XYZ=>{
    const [y,b]=rings[j],bow=Math.max(0,(t-.61)/.39),sheer=.20*bow*bow+.025*Math.cos(t*Math.PI*2);
    return [x0+side*beamAt(t)*W*.5*b,H*(y+sheer),L*(t-.5)];
  };
  const quad=(a:XYZ,b:XYZ,c:XYZ,d:XYZ,co:number,rough=.4,metal=.14)=>g.surface([...a,...b,...d,...b,...c,...d],co,rough,metal);
  for(let i=0;i<sections;i++){
    const t=i/sections,u=(i+1)/sections;
    for(const s of [-1,1])for(let j=0;j<rings.length-1;j++){
      const a=point(t,j,s),b=point(u,j,s),c=point(u,j+1,s),d=point(t,j+1,s);
      if(s>0)quad(a,d,c,b,j<3?0x454e54:j===5?0x525b5c:hull);else quad(a,b,c,d,j<3?0x454e54:j===5?0x525b5c:hull);
    }
    quad(point(t,6,-1),point(u,6,-1),point(u,6,1),point(t,6,1),teak,.71,0);
  }
  for(let j=0;j<rings.length-1;j++)quad(point(0,j,1),point(0,j+1,1),point(0,j+1,-1),point(0,j,-1),hull);
}

export function rail(g:PropMesh,L:number,W:number,h:number,shift=0) {
  for(const s of [-1,1]){
    const spots:XYZ[]=[];
    for(const t of [.035,.20,.38,.56,.73,.86,.96]){
      const x=shift+s*W*.5*beamAt(t)*.95,z=L*(t-.5),y=h+.17*Math.max(0,t-.6);
      g.beam([x,y,z],[x,y+.45,z],.014,stainless);spots.push([x,y+.45,z]);
    }
    for(let i=1;i<spots.length;i++)g.beam(spots[i-1],spots[i],.015,stainless);
  }
}
function sail(g:PropMesh,L:number,W:number,H:number,covered:boolean) {
  const mast:XYZ=[0,L*.98,L*.05],heel:XYZ=[0,H,L*.05],peak=L*.98;
  g.beam(heel,mast,.035,0xb6b9b2);
  g.beam([0,H+.96,-L*.26],[0,H+.96,L*.05],.049,stainless);
  if(covered)g.part("roundBox",0x476582,[0,H+1.04,-L*.105],[.19,.20,L*.32]);
  for(const side of [-1,1]) {
    const spoke:XYZ=[side*W*.27,peak*.60,L*.05];
    g.beam([0,peak*.60,L*.05],spoke,.021,stainless);
    g.beam([side*W*.46,H,0],spoke,.009,0x7f908f);g.beam(spoke,mast,.008,0x7f908f);
  }
  g.beam([0,H+.07,L*.48],mast,.011,0x9fada6);g.beam([0,H,-L*.44],mast,.009,0x879796);
  g.part("roundBox",ivory,[0,H+.19,-.08*L],[W*.58,.39,L*.34]);
  g.part("roundBox",glass,[0,H+.38,-.09*L],[W*.61,.23,L*.27],[0,0,0],.19,.32);
  g.part("roundBox",ivory,[0,H+.53,-.09*L],[W*.58,.085,L*.29]);
  const bow=covered?0x9e8565:0xaf8c66;
  for(const x of [-1,1])g.part("roundBox",bow,[x*W*.225,H+.14,-L*.32],[W*.13,.17,L*.17]);
  g.part("roundBox",0x4b6260,[0,H+.015,-L*.32],[W*.31,.06,L*.20]);
  for(const z of [-L*.29,L*.16])for(const s of [-1,1])g.part("sphere",0xd8d6c5,[s*W*.48,H*.42,z],[.22,.54,.22]);
}
export function boatGeometry(type:"sloop"|"launch"|"catamaran"|"fishing"|"speedboat",variant:number) {
  const g=new PropMesh(),colors=[0xe4e6dd,0x4c6c7e,0x658782,0xdbd3ba],color=colors[variant%colors.length];
  if(type==="speedboat"){
    shell(g,9.5,2.72,.76,0xd85031);
    // A long closed foredeck and a low wraparound screen leave the driver exposed.
    g.part("roundBox",0xe8e4d4,[0,.81,1.55],[2.13,.19,4.05]);
    g.part("roundBox",0xe8e4d4,[0,.82,-3.27],[2.05,.20,1.89]);
    g.part("roundBox",0x202b35,[0,.95,.18],[1.96,.22,.42]);
    for(const side of [-1,1]){
      g.beam([side*1.06,.89,-1.1],[side*.94,1.26,.25],.035,stainless);
      g.surface([side*1.05,.88,-1.1,side*.94,1.26,.25,side*.94,.9,.65],glass,.19,.31);
      g.part("roundBox",0x323b41,[side*.57,.99,-1.16],[.59,.41,.64]);
      g.part("roundBox",0x323b41,[side*.57,1.17,-1.47],[.59,.71,.18],[-.15,0,0]);
      g.part("roundBox",0x303539,[side*.56,.53,-4.79],[.62,.92,.59]);
      g.part("roundBox",0x383e46,[side*.56,.05,-4.8],[.16,.69,.23]);
    }
    g.surface([-.94,.9,.65,-.94,1.26,.25,.94,1.26,.25,-.94,.9,.65,.94,1.26,.25,.94,.9,.65],glass,.19,.31);
    g.part("roundBox",0x303438,[-.57,1.05,-.22],[.32,.13,.28]);
  }else if(type==="fishing"){
    shell(g,6.8,2.45,.65,color);
    for(const z of [-2.05,-.2,1.8])g.part("box",teak,[0,.73,z],[1.82,.12,.32]);
    g.part("roundBox",0x293039,[0,.46,-3.45],[.52,.96,.44]);
  }else if(type==="sloop"){
    shell(g,10.6,3.35,.85,color);rail(g,10.6,3.35,.87);sail(g,10.6,3.35,.88,variant%2===0);
  }else if(type==="catamaran"){
    for(const x of [-2.12,2.12])shell(g,12.9,1.48,.99,color,x);
    g.part("roundBox",ivory,[0,.89,-.65],[5.48,.42,8.5]);
    for(const s of [-1,1]){g.beam([s*2.1,1.04,3.7],[s*2.1,1.11,6.0],.045,stainless);g.beam([0,1.02,5.5],[s*2.1,1.11,5.97],.054,stainless);}
    for(let i=0;i<19;i++)g.beam([-1.48+i*.165,.98,3.43],[-1.48+i*.165,1.02,5.40],.014,0xd7d2c1,.86,0);
    g.part("roundBox",glass,[0,1.71,-1.12],[4.24,1.12,4.65],[0,0,0],.18,.34);
    g.part("roundBox",ivory,[0,2.36,-1.30],[4.89,.19,5.87]);sail(g,12.9,5.4,1.0,true);
  }else {
    shell(g,11.3,3.72,1.21,color);rail(g,11.3,3.72,1.24);
    g.part("roundBox",ivory,[0,1.43,.12],[2.77,.48,4.91]);
    for(const s of [-1,1]) {
      const x=s*1.25;
      g.surface([x,1.57,-2.15,x*.85,2.49,-1.74,x*.75,2.3,1.05,x,1.57,-2.15,x*.75,2.3,1.05,x*.90,1.62,2.18],glass,.18,.35);
    }
    g.surface([-1.13,1.62,2.18,-.936,2.3,1.05,.936,2.3,1.05,-1.13,1.62,2.18,.936,2.3,1.05,1.13,1.62,2.18],glass,.18,.35);
    g.part("roundBox",ivory,[0,2.46,-.49],[2.63,.15,3.01]);
    for(const s of [-1,1]){
      g.part("roundBox",0xd0c2a7,[s*1.24,1.51,-3.14],[.45,.51,2.14]);
      g.beam([s*1.14,1.62,-2.11],[s*1.01,2.45,-1.74],.032,stainless);
    }
    g.part("roundBox",0xa98d67,[0,.59,-5.81],[2.97,.15,.63]);
  }
  return g.finish(type+" "+variant);
}
