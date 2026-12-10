// World rule 1 at the bake: a building the survey draws across a drivable street gives way to the street. Run after
// compile-region.py, prepare-frontages.py and the survey fills (prepare-babilonia.py, prepare-tabajaras.py), then
// prepare-lod.py so the far skyline loses them too. The test is check-grammar's G2 "through": over 1.5 m of a surface
// street's centreline inside the outline, tunnel mouths aside. Drops the block row, its frontage plan row and the count.
//   node tools/world/drop-street-buildings.mjs [--check]   (--check fails if any row would go; writes nothing)
import fs from "node:fs";
import {createServer} from "vite";

const check=process.argv.includes("--check"),DATA="src/world/data/";
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:"custom",logLevel:"error"});
try{
  const {region}=await server.ssrLoadModule("/src/world/regional.ts");
  const {insideShape}=await server.ssrLoadModule("/src/world/geography.ts");
  const {isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {mouthSide}=await server.ssrLoadModule("/src/world/ground.ts");
  const across=rings=>{
    const xs=rings[0].map(p=>p[0]),zs=rings[0].map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
    const seen=new Set();let inside=0;
    for(let i=Math.floor(x0/48);i<=Math.floor(x1/48);i++)for(let j=Math.floor(z0/48);j<=Math.floor(z1/48);j++)for(const s of region.segmentsAt(i*48,j*48)){
      if(seen.has(s)||!isSurfaceStreet(s.road))continue;seen.add(s);
      const n=Math.ceil(s.length/.5);
      for(let k=0;k<n;k++){const t=(k+.5)/n,x=s.a[0]+(s.b[0]-s.a[0])*t,z=s.a[1]+(s.b[1]-s.a[1])*t;
        if(x>x0&&x<x1&&z>z0&&z<z1&&insideShape(x,z,rings)&&mouthSide(x,z)!==1&&(inside+=s.length/n)>1.5)return true;}
    }
    return false;
  };
  // Rows are spliced as text: the Python writers keep floats such as 0.0 that a JSON round trip would rewrite.
  const rowsOf=text=>{const out=[];let depth=0,start=0;
    for(let i=0;i<text.length;i++){if(text[i]==="["){if(depth++===1)start=i;}else if(text[i]==="]"&&--depth===1)out.push(text.slice(start,i+1));}
    return out;};
  const plans=JSON.parse(fs.readFileSync(DATA+"frontage-plans.json","utf8")),cs=region.cellSize,changed=new Map();let dropped=0;
  for(const file of fs.readdirSync(DATA+"blocks").filter(f=>f.endsWith(".json")).sort()){
    const key=file.slice(0,-5),[i,j]=key.split("_").map(Number),text=fs.readFileSync(DATA+"blocks/"+file,"utf8"),gone=new Set();
    JSON.parse(text).forEach(([id,,...packed],k)=>{
      const rings=packed.map(r=>{const p=[];for(let q=0;q+1<r.length;q+=2)p.push([i*cs+r[q]/2,j*cs+r[q+1]/2]);return p;});
      if(rings[0]?.length>=3&&across(rings)){gone.add(k);console.log(`${key} row ${k} building ${id}`);}
    });
    if(!gone.size)continue;
    const rows=rowsOf(text);dropped+=gone.size;
    gone.forEach(k=>{if(plans[key]?.[k]?.[0]!==JSON.parse(rows[k])[0])throw new Error("Recompile frontage plans for "+key);});
    changed.set(key,"["+rows.filter((_,k)=>!gone.has(k)).join(",")+"]\n");
    plans[key]=plans[key].filter((_,k)=>!gone.has(k));
  }
  console.log(dropped,"buildings across a street");
  if(check){if(dropped)process.exitCode=1;}
  else if(dropped){
    for(const [key,text] of changed)fs.writeFileSync(DATA+"blocks/"+key+".json",text);
    fs.writeFileSync(DATA+"frontage-plans.json",JSON.stringify(plans)+"\n");
    const regional=fs.readFileSync(DATA+"regional.json","utf8");
    fs.writeFileSync(DATA+"regional.json",regional.replace(/"buildingCount":(\d+)/,(_,n)=>`"buildingCount":${n-dropped}`));
    console.log("now run prepare-lod.py for the skyline");
  }
}finally{await server.close();}
