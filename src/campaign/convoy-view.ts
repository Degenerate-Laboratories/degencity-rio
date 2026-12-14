// Keep the aerial camera on a smooth curve through the street bends. The
// vehicles still travel on the original road, including the last gate turn.
type Path={at(distance:number):{x:number;z:number}};
type Ground=(x:number,z:number)=>number;

export function convoyView(path:Path,distance:number,ground:Ground,side=0){
  // Cubic B-spline in distance, so a pause or a checkpoint restores the same shot.
  const span=6,segment=Math.floor(distance/span),t=distance/span-segment,u=1-t;
  const weights=[u*u*u,4-6*t*t+3*t*t*t,4-6*u*u+3*u*u*u,t*t*t];
  const tangent=[-u*u,t*(3*t-4),u*(4-3*u),t*t];
  let x=0,y=0,z=0,dx=0,dz=0;
  for(let i=0;i<4;i++){
    const p=path.at((segment+i-1)*span),weight=weights[i]/6;
    x+=p.x*weight;z+=p.z*weight;y+=ground(p.x,p.z)*weight;
    dx+=p.x*tangent[i];dz+=p.z*tangent[i];
  }
  // Let the offset shrink with the tangent at a hairpin instead of
  // normalising a near-zero vector and flipping sides within one frame.
  const offset=side/(2*span);
  return {x:x+dz*offset,z:z-dx*offset,y};
}
