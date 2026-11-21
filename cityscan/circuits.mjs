// Plan every race circuit on the road graph and report its length, the roads it uses, its tunnels and its worst steps.
// Usage: node cityscan/probe.mjs cityscan/circuits.mjs   (make -C cityscan circuits). Writes cityscan/out/circuits.json.
export default async({region,load,fs,root})=>{
  const {circuits,circuitCourse}=await load("/src/world/circuits.ts"),out={};
  for(const c of circuits){
    let plan;try{plan=circuitCourse(c.id);}catch(e){console.log(c.id,"FAILED:",e.message);continue;}
    const p=plan.points,n=p.length,names=new Map();let length=0,bored=0,step=0,crest=0,narrow=Infinity,worst=null;
    for(let i=0;i<(plan.closed?n:n-1);i++){
      const a=p[i],b=p[(i+1)%n],c2=p[(i+2)%n],d=Math.hypot(b.x-a.x,b.z-a.z);length+=d;narrow=Math.min(narrow,a.half);
      const near=region.nearbyRoad(a.x,a.z,true),name=near.s?.road.name||near.s?.road.kind;names.set(name,(names.get(name)??0)+d);
      if(near.s&&region.grade.piece(near.s.road,near.s.along+near.t*near.s.length).kind===1)bored+=d;
      const s=Math.abs(b.y-a.y)/d*2;if(s>step){step=s;worst=a;}
      // Change of grade between neighbouring 8 m stretches: what throws a car at a crest or slams it in a dip.
      if(plan.closed||i<n-2)crest=Math.max(crest,Math.abs((c2.y-b.y)/Math.hypot(c2.x-b.x,c2.z-b.z)-(b.y-a.y)/d));
    }
    console.log(`${c.name.padEnd(12)} ${(length/1000).toFixed(2)} km  tunnel ${Math.round(bored)} m  steepest ${(step/2*100).toFixed(1)}% (${step.toFixed(2)} m per 2 m at ${worst.x.toFixed(0)},${worst.z.toFixed(0)})  sharpest grade change ${(crest*100).toFixed(1)}%  narrowest ${(narrow*2).toFixed(1)} m`);
    const kinks=[];
    for(let i=0;i<n-2;i++){const a=p[i],b=p[i+1],c2=p[i+2];kinks.push([Math.abs((c2.y-b.y)/Math.hypot(c2.x-b.x,c2.z-b.z)-(b.y-a.y)/Math.hypot(b.x-a.x,b.z-a.z)),b]);}
    console.log("   sharpest: "+kinks.sort((a,b)=>b[0]-a[0]).slice(0,6).map(([k,b])=>`${(k*100).toFixed(0)}% at ${b.x.toFixed(0)},${b.z.toFixed(0)}`).join("  "));
    console.log("   "+[...names].filter(([,m])=>m>60).map(([k,m])=>`${k} ${Math.round(m)}`).join(" · "));
    out[c.id]={name:c.name,closed:plan.closed,km:+(length/1000).toFixed(2),points:p.map(q=>[Math.round(q.x),Math.round(q.z),+q.y.toFixed(1)])};
  }
  fs.writeFileSync(root+"cityscan/out/circuits.json",JSON.stringify(out));
};
