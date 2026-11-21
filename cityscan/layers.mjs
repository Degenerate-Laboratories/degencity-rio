// Which drawn surfaces lie under a point: the street deck's ground and every bridge, tunnel or apron strip.
// Usage: AT='[[x,z],...]' node cityscan/probe.mjs cityscan/layers.mjs      or  CIRCUIT=tuneis for a whole circuit,
// which lists every course point where a strip lies between 0.25 m and 2.5 m above the course or no strip or street carries it.
export default async({region,load})=>{
  const {structureStrips}=await load("/src/world/road-strips.ts"),{circuitCourse}=await load("/src/world/circuits.ts"),{mouthSide}=await load("/src/world/ground.ts");
  const {roadLevel,isSurfaceStreet}=await load("/src/world/street-plan.ts");
  const cache=new Map(),strips=key=>{let s=cache.get(key);if(!s)cache.set(key,s=structureStrips(key));return s;};
  const hits=(x,z)=>{
    const out=[],cx=Math.floor(x/region.cellSize),cz=Math.floor(z/region.cellSize);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
      const {positions:p,indices:n}=strips(i+"_"+j);
      for(let k=0;k<n.length;k+=3){
        const [a,b,c]=[n[k],n[k+1],n[k+2]].map(v=>v*3),bx=p[b]-p[a],bz=p[b+2]-p[a+2],qx=p[c]-p[a],qz=p[c+2]-p[a+2],det=bx*qz-bz*qx;if(!det)continue;
        const u=((x-p[a])*qz-(z-p[a+2])*qx)/det,v=(bx*(z-p[a+2])-bz*(x-p[a]))/det;
        if(u>=0&&v>=0&&u+v<=1)out.push(+(p[a+1]+u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1])).toFixed(2));
      }
    }
    return [...new Set(out)].sort((a,b)=>a-b);
  };
  // A street tile carries the point if a surface street's asphalt is there and the deck is not left out at a mouth.
  const street=(x,z)=>{const near=region.nearbyRoad(x,z,true);
    return near.s&&isSurfaceStreet(near.s.road)&&near.distance<near.s.road.width/2&&mouthSide(x,z)!==1?+(region.terrainHeight(x,z)+roadLevel).toFixed(2):null;};
  if(process.env.AT)for(const [x,z] of JSON.parse(process.env.AT))console.log(x,z,"mouthSide",mouthSide(x,z),"street",street(x,z),"strips",hits(x,z).join(" "),"terrain",region.terrainHeight(x,z).toFixed(2));
  for(const id of (process.env.CIRCUIT??"").split(",").filter(Boolean)){
    const p=circuitCourse(id).points;let bad=0;
    for(let i=0;i<p.length;i++){
      const a=p[i],b=p[(i+1)%p.length];
      for(const f of [0,.5]){
        const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f,y=a.y+(b.y-a.y)*f,s=hits(x,z),st=street(x,z);
        const all=[...s,...(st===null?[]:[st])],carried=all.some(h=>Math.abs(h-y)<.25),over=all.filter(h=>h-y>=.25&&h-y<2.5);
        if(!carried||over.length){bad++;if(bad<=14)console.log(`  ${id} ${x.toFixed(0)},${z.toFixed(0)} course ${y.toFixed(2)} street ${st} strips ${s.join(" ")} ${carried?"":"NOT CARRIED"} ${over.length?"OVER "+over.join(" "):""}`);}
      }
    }
    console.log(id,"faulty samples:",bad,"of",p.length*2);
  }
};
