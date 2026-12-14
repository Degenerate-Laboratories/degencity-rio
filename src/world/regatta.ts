import {shell,rail} from "./marina-boats";
import {PropMesh,type XYZ} from "./prop-mesh";

const cream=0xfff4da,steel=0xb6c6c5,smoke=0x153848,teak=0xc08b53;
export const partyBoats={
  yacht:{length:24,width:7.4,deck:1.83,spots:[[-2.55,-8.8],[-1.3,-9.7],[.25,-8.6],[1.6,-9.8],[2.6,-8.2],[-1.67,5.5],[1.4,6.1]]},
  catamaran:{length:17,width:7.9,deck:1.3,spots:[[-2.85,-5.55],[-1.6,-5.68],[.32,-5.85],[2,-5.48],[2.94,-4.71],[-2.65,3.82],[2.63,3.82]]},
};

function flags(g:PropMesh,a:XYZ,b:XYZ,accent:number){
  g.beam(a,b,.021,steel);
  for(let i=0;i<12;i++){
    const at=(t:number)=>a.map((v,j)=>v+(b[j]-v)*t) as XYZ;
    const tip=at((i+.5)/12);
    tip[0]+=.24;tip[1]-=.54;
    g.surface([...at(i/12),...at((i+.85)/12),...tip],[accent,cream,0xffb424,0x04abb1][i%4]);
  }
}

/** One baked hull per silhouette and livery. The bridge windows wrap around a raked foredeck. */
export function partyGeometry(kind:keyof typeof partyBoats,variant:number){
  const g=new PropMesh(),{length:L,width:W,deck:h}=partyBoats[kind];
  const accent=variant?0xf45b36:0x0c9b99,paint=variant?0x203458:cream;
  const box=(co:number,x:number,y:number,z:number,w:number,height:number,length:number)=>
    g.part("box",co,[x,y,z],[w,height,length]);
  if(kind==="yacht"){
    shell(g,L,W,h,paint);rail(g,L,W,h+.04);
    // Aft swim steps with strips of teak and a covered stern lounge.
    for(let i=0;i<4;i++){
      box(cream,0,1.54-i*.32,-11.98-i*.29,5.4-i*.35,.29,.62);
      box(teak,0,1.7-i*.32,-12.08-i*.29,5.25-i*.35,.05,.43);
    }
    box(teak,0,h,-8.5,6.02,.12,5.9);
    for(let i=-11;i<=11;i++)box(0x896340,i*.253,h+.063,-8.5,.016,.01,5.85);
    for(const s of [-1,1]){
      for(let i=0;i<6;i++)g.part("roundBox",smoke,[s*3.64,1.08,-6.3+i*1.81],[.12,.41,1.29]);
      g.part("roundBox",accent,[s*2.7,h+.36,-6.37],[.72,.67,2.2]);
      g.part("roundBox",cream,[s*2.68,h+.67,-6.37],[.61,.15,2.1]);
      g.beam([s*2.79,h,-8],[s*2.45,4.32,-6.9],.09,steel);
      g.beam([s*1.93,4.18,-4.1],[s*1.64,6.33,-3.3],.075,steel);
    }
    for(let tier=0;tier<2;tier++){
      const y=h+tier*2.43,z=tier?-1.48:-.66,w=tier?4.59:5.92,d=tier?5.49:10.4,height=tier?1.69:2.16;
      g.part("roundBox",cream,[0,y+.35,z],[w,.75,d]);
      g.part("roundBox",smoke,[0,y+(height+.55)/2,z-.62],[w-.14,height-.55,d-1.26]);
      for(const side of [-1,1]){
        const x=side*(w*.5-.065);
        for(let k=0;k<(tier?3:6);k++){
          const f=z-d*.5+.49+k*1.54;
          g.beam([x,y+.62,f],[x,y+height,f-.5],.072,cream);
        }
      }
      box(smoke,0,y+height-.48,z+d*.5-.84,w-.25,.14,.42);
      g.part("roundBox",cream,[0,y+height+.11,z-1.32],[w+.49,.28,d+.85]);
      box(accent,0,y+height+.25,z-1.22,w+.23,.053,d+.26);
    }
    for(const side of [-1,1])g.part("sphere",cream,[side*.91,6.53,-2.46],[.88,.89,.88]);
    g.beam([0,6.2,-2.2],[0,8.73,-2.65],.06,steel);
    flags(g,[0,8.6,-2.65],[0,2,-11.5],accent);
    g.part("roundBox",cream,[0,2.09,7.91],[2.6,.43,2.85]);
    for(const s of [-1,1])box(accent,s*.74,2.32,7.88,.55,.036,2.72);
  }else{
    for(const s of [-1,1]){
      shell(g,L,1.87,1.24,paint,s*3);rail(g,L,1.87,1.27,s*3);
      for(let i=0;i<5;i++)box(smoke,s*3.92,.77,-4.75+i*1.37,.08,.26,.76);
      g.beam([s*3,1.32,-5.92],[s*2.84,3.84,-4.26],.078,steel);
      g.beam([s*3.76,1.32,-1.28],[0,14.94,1.46],.019,steel);
    }
    box(cream,0,1.12,-1.13,W-.37,.32,11.1);
    box(teak,0,1.28,-5.18,W-.64,.044,2.81);
    for(let i=-10;i<=10;i++)box(cream,i*.195,1.1,5.89,.075,.044,3.3);
    g.part("roundBox",cream,[0,1.7,-.55],[5.83,.94,6.82]);
    g.part("roundBox",smoke,[0,2.68,-.91],[5.72,1.44,5.89]);
    for(const s of [-1,1])for(let i=0;i<4;i++)box(cream,2.85*s,2.73,-3.18+i*1.51,.118,1.42,.106);
    g.part("roundBox",cream,[0,3.48,-1.57],[6.54,.3,8.2]);
    box(accent,0,3.68,-1.6,6.18,.12,7.97);
    g.beam([0,h,1.46],[0,16,1.46],.086,steel);
    flags(g,[0,15.8,1.46],[0,3.64,-5.59],accent);
    // A striped, wind-filled foresail with a curved leech.
    const point=(v:number,u:number):XYZ=>[1.33*Math.sin(u*Math.PI)*(1-v),4.11+11.35*v,1.53+5.51*u*(1-v)];
    for(let i=0;i<10;i++)for(let j=0;j<6;j++){
      const a=point(i/10,j/6),b=point(i/10,(j+1)/6),c=point((i+1)/10,(j+1)/6),d=point((i+1)/10,j/6);
      g.surface([...a,...b,...c,...a,...c,...d],i===1||i===7||j===0?accent:cream);
    }
  }
  // Lifebuoys, fenders, stainless posts and the national colours at the stern.
  for(const s of [-1,1])for(const z of [-4.1,1.3]){
    g.part("sphere",cream,[s*W*.51,h-.38,z],[.39,1.14,.39]);
    g.beam([s*W*.51,h,z],[s*W*.47,h+.51,z],.024,steel);
  }
  const stern=kind==="yacht"?-10.8:-6.27;
  g.beam([2.51,h,stern],[2.51,h+2.51,stern],.035,steel);
  box(0x00844e,2.51,h+2.03,stern-.71,.055,.94,1.42);
  g.part("box",0xffcd29,[2.51,h+2.03,stern-.71],[.074,.57,.57],[Math.PI/4,0,0]);
  g.part("sphere",0x25396a,[2.51,h+2.03,stern-.71],[.098,.44,.44]);
  return g.finish(kind+" party "+variant);
}
