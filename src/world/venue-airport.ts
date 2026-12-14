import type { VenueKit } from "./venue-kit";

// Local to the terminal. The boarding stairs and the clear roll-out share this apron.
export const airlineStand={x:81.3,z:7.9,apron:{x:0,z:-19,w:40,d:76}};

export function buildAirport(k: VenueKit) {
  const concrete=0xcec5b1, aluminum=0xa0aba7;
  k.box(0xc2b9a6,0,-.015,-6.4,69,.27,12.8);
  k.floor(0,-6.4,69,12.8,.12);
  k.box(0xd6ae5d,0,.131,-.16,69,.025,.24,"paint");
  k.wall(0x667c78,0,4.55,-13.32,69,9.1,.78,"glass");
  for(let j=0;j<22;j++) {
    const x=-33+j*3.12;
    k.box(j%5===2?0x658985:0x4a696b,x,4.52,-12.905,2.97,7.78,.08,"glass");
    k.box(aluminum,x+1.5,4.5,-12.76,.105,8.9,.19,"metal");
    for(const y of [1.63,3.24,5.19,6.99]) k.box(aluminum,x,y,-12.795,3.08,.052,.16,"metal");
    k.box(concrete,x,7.25,-12.2,.24,3.24,1.3);
  }
  k.box(concrete,0,9.03,-13.19,70,.36,3.16);
  k.box(0xe3d9c4,0,4.53,-7.84,69,.37,10.54);
  for(let j=0;j<9;j++) {
    const x=-31+j*7.77;
    k.part("column","mineral",concrete,x,2.24,-3.38,.46,4.27,.46); k.block(x,-3.38,.4,.4);
    k.box(0xffe0a9,x,4.33,-5.24,.19,.04,2.74,"light");
  }
  for(let x=-32;x<=32;x+=2) {
    k.part("column","metal",0x717b75,x,.54,-.69,.2,.84,.2);
    k.box(0xe8cf92,x,.84,-.69,.17,.09,.17);
    k.block(x,-.69,.17,.17);
  }
  for(const x of [-24,-8,8,24]) {
    k.wall(0x889590,x,.56,-8.65,3.34,.33,.68,"metal");
    k.box(0x71857c,x,.97,-8.96,3.34,.5,.11,"metal");
    for(let j=0;j<5;j++) k.box(aluminum,x-1.58+j*.79,.74,-8.65,.055,.12,.62,"metal");
  }
  k.label("SANTOS DUMONT",0,6.48,-11.48,14,1.45,"#465b57","#eee6ce");
  k.label("DESEMBARQUE",0,4.05,-3.46,5.2,.66);
  k.anchor("airport.curb.arrival",.8,.12,-1.51);
  k.anchor("airport.public.canopy",0,.12,-6.7);
}
