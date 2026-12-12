// Fictional city block in the built-up part of Babilônia. The shared road
// meets the gate on its south side. Keep the neighboring houses outside it.
export const corujaSite={x:1078,z:4996};
export function siteDistance(x:number,z:number){
  const lx=x-corujaSite.x,lz=z-corujaSite.z;
  return Math.max(Math.abs(lx)-36.4,-33.2-lz,lz-28.45);
}
export function overlapsCorujaLot(ring:ReadonlyArray<readonly [number,number]>){
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const [x,z] of ring){minX=Math.min(x,minX);maxX=Math.max(x,maxX);minZ=Math.min(z,minZ);maxZ=Math.max(z,maxZ);}
  const stair=minX<corujaSite.x+eastStair.x+1.4&&maxX>corujaSite.x+eastWicket.x&&minZ<corujaSite.z+eastStair.apronZ&&maxZ>corujaSite.z+eastStair.streetZ;
  return stair || minX<corujaSite.x+36.6&&maxX>corujaSite.x-36.6&&minZ<corujaSite.z+28.6&&maxZ>corujaSite.z-33.4;
}

// Elevations above the gate sill. The west stair lane climbs to the pool.
// On the east the same contour passes below the office and the guest house.
export const poolLanding=12.6,officeLanding=6.3,annexLanding=10.5,kennelLanding=1.4,rearLanding=19.1;
const contours=[
  // local z, west lane, east lane
  [-33.2,rearLanding,rearLanding],[-30.3,rearLanding,rearLanding],[-27.75,poolLanding,poolLanding],
  [-20,poolLanding,poolLanding],[-17.25,poolLanding,annexLanding],[-10.55,poolLanding,annexLanding],
  [-9,poolLanding,officeLanding],[-3,poolLanding,officeLanding],[4.6,8.04,officeLanding],
  [6,7.2,kennelLanding],[11,4.2,kennelLanding],[14,4.2,kennelLanding],
  [20,0,-3.5],[28.45,0,-3.5],
];
export function parcelHeight(x:number,z:number){
  // The pool surround extends to the loungers. Immediately behind the
  // office the contour turns around its rear wall toward the annex.
  const poolSide=Math.max(0,Math.min(1,(-9-z)/1.0));
  const cross=Math.max(0,Math.min(1,(x+3.5-8.1*poolSide)/(6.5-poolSide)));

  function contour(row:number[]){return row[1]+(row[2]-row[1])*cross;}
  for(let i=1;i<contours.length;i++){
    const a=contours[i-1],b=contours[i];
    if(z<=b[0]){
      const t=Math.max(0,(z-a[0])/(b[0]-a[0]));
      const y=contour(a)+(contour(b)-contour(a))*t;
      // The wicket is cut through the uphill bank. Its stone retaining wall
      // covers the short transition where the upper yard ends at the passage.
      if(z<=eastWicket.northZ||z>=eastStair.landingZ||x<=31.5)return y;
      const along=Math.max(0,Math.min(1,(z-eastWicket.northZ)/.45));
      const across=Math.max(0,Math.min(1,(x-31.5)/2));
      return y+(kennelLanding-y)*along*across;
    }
  }
  return contour(contours[contours.length-1]);
}

// Local metres. The east wicket turns uphill onto Rua Dom Hélder Câmara.
export const eastWicket={x:36,northZ:4,southZ:8};
export const eastStair={x:40,streetZ:-2.8,headZ:-.35,width:2.5,landingZ:6,
  landingNorthZ:4.75,landingSouthZ:7.45,apronZ:11};
export const eastApproach={x:corujaSite.x+eastStair.x,z:corujaSite.z+eastStair.streetZ,yaw:Math.PI,name:"Rua Dom Hélder Câmara · east stair"};
export function gateOpening(x:number,z:number){
  const lx=x-corujaSite.x,lz=z-corujaSite.z;
  return (Math.abs(lx+29.5)<5.4 && lz>=27 && lz<=42)
    || (Math.abs(lx-eastStair.x)<2.2 && lz>=eastStair.streetZ-1 && lz<=7.5);
}

// The apron joins the existing node on Rua Doutor Vitorino.
export const gateRoadNode:[number,number]=[1047.6,5038.3];
export const gateBell:[number,number]=[corujaSite.x-30,corujaSite.z+30.2];
