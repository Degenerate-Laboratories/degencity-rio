import type { VenueKit } from "./venue-kit";

const ivory=0xd9ccae, stone=0xb8a892, bronze=0x655846, oak=0x935e3b, teal=0x466d68;
function couch(k: VenueKit,x:number,z:number,w:number,back:number) {
  k.wall(0x796548,x,.59,z,w,.4,.99,"paint");
  for(let i=0;i<3;i++) k.box(0xdbcaad,x-w*.32+i*w*.32,.87,z,w*.316,.22,.95,"paint");
  k.box(0xcdba99,x,1.12,z+back*.43,w,.38,.17,"paint");
  for(const side of [-1,1]) k.box(oak,x+side*(w/2-.07),.97,z,.14,.46,1.06,"paint");
}

export function buildEstate(k: VenueKit) {
  // Keep the open axis between the arrival, reception and upper garden clear for groups of characters.
  for(let i=0;i<3;i++) {
    const z=-.64-i*.48, y=.12*(i+1);
    k.box(stone,0,y/2,z,6.2,y,.48);
    k.floor(0,z,6.2,.48,y);
  }
  k.box(0xa6957c,0,.09,-15.61,36,.54,27.53);
  k.floor(0,-15.61,36,27.53,.36);
  // Travertine joints at human scale reveal the dimensions of the terrace.
  for(let x=-17.4;x<18;x+=1.75) k.box(0xb1a18d,x,.363,-15.61,.018,.008,27.53);
  for(let z=-2.75;z>-29.3;z-=1.14) k.box(0xae9b84,0,.365,z,36,.008,.015);
  k.wall(0xa18b70,-17.79,.8,-16.6,.38,.9,25.5);
  k.wall(0xa18b70,17.79,.8,-16.6,.38,.9,25.5);
  // The party pavilion has a deep slab roof, timber lining, a kitchen bar and shaded open front.
  k.box(0x9a937f,-2,4.92,-21.3,30.7,.54,13.85);
  k.box(ivory,-2,5.19,-21.3,31,.14,14.14);
  k.box(0x936e50,-2,4.59,-21.3,29.82,.14,13.16,"paint");
  for(let x=-15.8;x<13;x+=.59) k.box(0x74543f,x,4.506,-21.3,.03,.025,13.08);
  for(const x of [-16.3,-5.8,11.96]) for(const z of [-27.8,-15.38]) {
    k.part("column","mineral",ivory,x,2.55,z,.45,4.38,.45);
    k.block(x,z,.35,.35);
  }
  // Hand-laid screen wall: pierced modules let the evening light through its breeze blocks.
  k.block(-16.24,-21.6,.4,11.8);
  for(let row=0;row<6;row++) {
    k.box(0xb88860,-16.24,.44+row*.6,-21.6,.32,.13,11.87);
    for(let j=0;j<18;j++) {
      const z=-27.1+j*.65+(row%2)*.12;
      k.part("box","mineral",0xc29167,-16.24,.77+row*.6,z,.32,.62,.105,.28);
    }
  }
  k.wall(0xb79b7e,-2.1,2.56,-27.8,27.8,4.4,.4);
  for(let row=0;row<11;row++) for(let i=0;i<24;i++) {
    const x=-15.4+i*1.16+(row%2)*.52;
    k.box([0x9f8673,0xb89c7e,0xa68b74,0x927d6e][(i*7+row*3)%4],x,.57+row*.36,-27.57,1.12,.32,.08);
  }
  k.wall(bronze,10.3,.92,-23.76,1.1,1.12,5.1,"paint");
  k.box(0xe1d6c5,10.3,1.53,-23.76,1.29,.13,5.27,"paint");
  for(let i=0;i<8;i++) k.part("column","glass",i%3?0x6c785a:0x92633c,10.43,1.73,-21.74-i*.53,.12,.27,.12);
  k.label("BAR",10.1,2.9,-27.52,1.8,.46,"#695744","#f6dfad");
  couch(k,-6.2,-22.6,3.73,-1); couch(k,-6.2,-19.13,3.73,1);
  k.wall(0x786350,-6.2,.63,-20.92,2.7,.51,1.05,"paint");
  for(const x of [-8,-6.2,-4.4,7.2,9.0,10.8]) {
    k.beam(bronze,[x,4.52,-22],[x,3.53,-22],.016);
    k.part("ball","light",0xffdb95,x,3.43,-22,.27,.2,.27);
  }
  // Pool, coping and edge planting form a second, open party area beside the covered reception.
  const px=10.5, pz=-8.7;
  k.box(0xd8ceba,px,.39,pz,10.6,.12,9.1);
  k.box(0x458784,px,.448,pz,9.82,.045,8.31,"glass");
  k.block(px,pz,9.82,8.31);
  for(let i=0;i<7;i++) {
    k.box(0x59948c,px-3.94+i*1.21,.475,pz, .036,.008,7.92,"glass");
    k.box(0x59948c,px,.477,pz-3.3+i*1.13,9.52,.008,.026,"glass");
  }
  for(let i=0;i<3;i++) {
    const z=-4.75-i*3.14;
    k.wall(0x8f7857,2.74,.58,z,1.07,.34,2.04,"paint");
    k.part("box","paint",0xe6d7b8,2.74,.79,z+.24,1.02,.12,1.58);
    k.part("box","paint",0xddccaa,2.74,1.02,z-.66,1.02,.13,.84,-.58);
  }
  for(let j=0;j<8;j++) k.box(oak,-10.17+j*1.32,3.43,-8.7,.145,.28,8.14,"paint");
  for(const x of [-10.42,-.92]) for(const z of [-4.87,-12.53]) {
    k.wall(bronze,x,1.85,z,.15,2.98,.15,"metal");
  }
  for(const z of [-4.87,-12.53]) k.box(oak,-5.68,3.25,z,9.68,.19,.17);
  for(const [x,z,s] of [[-13,-6,2.1],[-14.8,-9.1,1.6],[-12.9,-12.4,1.9],[14.7,-18.7,2.3],[15.2,-23,1.9],[6,-26,1.35]]) {
    k.plant(x,.37,z,s,Math.floor((x+21)*643+z*17)); k.block(x,z,s*.55,s*.55);
  }
  for(let i=0;i<4;i++) {
    k.part("column","mineral",stone,-14+i*3.5,.75,-3.02,.66,.79,.66);
    k.part("ball","light",0xffdeb6,-14+i*3.5,1.19,-3.02,.36,.25,.36);
  }
  // A back-lit abstract panel uses original geometric inlay.
  k.box(teal,-3.6,2.52,-27.44,5.74,2.59,.11,"paint");
  for(let i=0;i<9;i++) k.part("box","paint",i%2?ivory:oak,-6+i*.59,2.5,-27.365,.16,1.63,.04,0,0,-.46);
  k.anchor("estate.drive.arrival",0,0,.4);
  k.anchor("estate.terrace",-5,.36,-12);
  k.anchor("estate.reception",0,.36,-21);
  k.anchor("estate.bar",8.7,.36,-23.1);
}
