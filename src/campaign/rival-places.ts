// World metres. Rua Jupira bends across the foot of Santa Marta at district-local (19, 143.3).
// The fictional shop opens north onto the apron between the street and the next row of homes.
export const aurelioBar={x:-1483.86,z:3741.59,name:"Bar do Aurélio · Santa Marta"};
export function barMark(x:number,z:number,name:string){
  return {x:aurelioBar.x-x,z:aurelioBar.z-z,name};
}
export const barCounter=barMark(-1,-2.2,"Bar do Aurélio · balcão");
export const ledgerDesk=barMark(4,-3.2,"Bar do Aurélio · escritório");
export const barKerb=barMark(-6,6.35,"Rua Jupira · radio delivery");
export const barParking={...barMark(-5.8,4.15,"Rua Jupira · kerb"),yaw:1.95};
export function nearBoteco(x:number,z:number){
  return Math.abs(x-aurelioBar.x)<8 && Math.abs(z-aurelioBar.z)<7;
}
