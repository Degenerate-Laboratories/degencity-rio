// Surveyed frames. +z faces the pavement. Distances are metres from the middle of each footprint.
export const lidoSite={x:513.54,z:5513.7,yaw:.43};
export const lunchKiosk={id:1108187508,x:508.8,z:5590.3,yaw:-2.70227};
export const sabiaSite={way:"way/1048685261/0",x:-1073.35,z:6649.87,yaw:-1.9019,w:10.37,d:13.54};
export const beteSite={way:"way/1047272513/0",x:-1083.4,z:6869.65,yaw:1.3354,w:16.76,d:10.08};
export function workplaceMark(site:{x:number;z:number;yaw:number},x:number,z:number,name:string){
  const c=Math.cos(site.yaw),s=Math.sin(site.yaw);
  return {x:site.x+c*x+s*z,z:site.z-s*x+c*z,name,arrivalHeading:-site.yaw};
}
export const kitchen=workplaceMark(lidoSite,6.35,-3.08,"Farol do Lido · Luz’s kitchen pass");
export const lunchQueue=workplaceMark(lunchKiosk,.65,.7,"Quiosque da Volta · couriers’ lunch");
export const radio=workplaceMark(sabiaSite,0,1.3,"Rádios Sabiá · Av. Nossa Senhora de Copacabana");
export const printer=workplaceMark(beteSite,-3,1.3,"Gráfica da Bete · Rua Aires Saldanha");
export const vans=workplaceMark(beteSite,2.2,3.25,"Gráfica da Bete · Aires Saldanha loading bay");
export const lidoKerb={x:516,z:5532.3,arrivalHeading:-2,name:"Farol do Lido · Avenida Atlântica kerb"};
export const copaErrandNote="Luz packs the lunch tins at the Farol do Lido kitchen pass. Meet the couriers across Avenida Atlântica at Quiosque da Volta. Sabiá repairs the match radio on Avenida Nossa Senhora de Copacabana. Ride it back to the Farol’s kerb. Bete prints the kitchen raffle on Rua Aires Saldanha.";
export const vanMusterNote="Gráfica da Bete, Rua Aires Saldanha. Arm up at Valmir’s van and start the raid with Aurélio before 22:00 on Day 2.";
