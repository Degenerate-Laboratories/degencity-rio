// Street grammar: rules that must hold everywhere on the regional map, measured headless and tagged favela or city.
//   G1 a road may not just end.  G2 a building may not stand in a street.
//   G3 a street has a sidewalk.  G4 a junction has traffic control.
// Report only, always exits 0: node scripts/check-grammar.mjs [--only=G1,G3] [--area=favela|city]
// Writes test-results/grammar/report.json and summary.md. Every finding carries a `shot` for scripts/shot-at.mjs.
import fs from "node:fs";
import {createServer} from "vite";

const started=Date.now(),flag=k=>process.argv.find(a=>a.startsWith(`--${k}=`))?.slice(k.length+3);
const only=new Set((flag("only")??"G1,G2,G3,G4").toUpperCase().split(",")),areaOnly=flag("area"),OUT="test-results/grammar/";
const DRIVE=new Set(["living_street","service","unclassified","residential","tertiary","secondary","primary","trunk","motorway"]);
const FOOT=new Set(["footway","steps","pedestrian","path","cycleway"]);
// living_street is measured but the deck bake (compile-streets.py URBAN) never gives it a sidewalk: a shared surface.
const WALKED=new Set(["residential","living_street","unclassified","tertiary","secondary","primary"]);
const RANK=["service","living_street","residential","unclassified","tertiary","secondary","primary","trunk","motorway"];
const rank=k=>RANK.indexOf(k),r1=v=>Math.round(v*10)/10,yawOf=(dx,dz)=>Math.atan2(dx,-dz),nameOf=r=>r.name||r.id;
const turn=(a,b)=>{const d=Math.abs(a-b)%(2*Math.PI);return Math.min(d,2*Math.PI-d);},DEG=Math.PI/180;
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:"custom",logLevel:"error"});
try{
  const {region,segmentProjection}=await server.ssrLoadModule("/src/world/regional.ts");
  const {readStreetPlan,streetTileSurface,isSurfaceStreet}=await server.ssrLoadModule("/src/world/street-plan.ts");
  const {insideShape,opened,districtNames,getDistrict}=await server.ssrLoadModule("/src/world/geography.ts");
  const {settledBabilonia,underSurveyedRoof}=await server.ssrLoadModule("/src/world/babilonia.ts");
  const {overlapsCorujaLot}=await server.ssrLoadModule("/src/world/coruja-site.ts");
  const {replacesStationBuilding}=await server.ssrLoadModule("/src/world/bondinho.ts");
  const {mouthSide}=await server.ssrLoadModule("/src/world/ground.ts");
  // The baked street deck, with the faces the game hides in tunnel hoods hidden (drawStreetTile). Heights stay zero.
  const packed=fs.readFileSync("src/world/data/street-deck.bin");
  const deck=readStreetPlan(packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength));
  for(const [key,tile] of deck.tiles)region.setStreetHeights(key,streetTileSurface(tile,deck.scale,deck.cell,()=>0,mouthSide).surface);
  const walk=(x,z)=>region.streetHeight(x,z,"walk")!==undefined,asphalt=(x,z)=>region.streetHeight(x,z,"road")!==undefined;

  // Favela is the surveyed Babilônia / Tabajaras / Cabritos housing within 15 m, or Santa Marta's district square.
  const RING=[[0,0]];for(const d of [7.5,15])for(let k=0;k<8;k++)RING.push([d*Math.cos(k*Math.PI/4),d*Math.sin(k*Math.PI/4)]);
  const area=(x,z)=>region.districtAt(x,z)==="hillside"||RING.some(([dx,dz])=>settledBabilonia(x+dx,z+dz)||underSurveyedRoof(x+dx,z+dz))?"favela":"city";
  const bairro=(x,z)=>region.bairro(x,z)??districtNames[region.districtAt(x,z)]??"";
  const findings=[];
  const add=(rule,x,z,yaw,detail)=>{const f={rule,area:area(x,z),bairro:bairro(x,z),x:r1(x),z:r1(z),yaw:Math.round(yaw*100)/100,...detail};findings.push(f);return f;};

  // Road segments within r of a point, any kind (the region's 48 m lookup pads each segment by half width + 8 m).
  const near=(x,z,r=0)=>{const out=new Set();
    for(let i=Math.floor((x-r)/48);i<=Math.floor((x+r)/48);i++)for(let j=Math.floor((z-r)/48);j<=Math.floor((z+r)/48);j++)
      for(const s of region.segmentsAt(i*48+1,j*48+1))out.add(s);
    return out;};
  const dist=(x,z,s)=>Math.sqrt(segmentProjection(x,z,s).d2);
  const lengthOf=new Map(region.roads.map(r=>[r,r.points.slice(1).reduce((s,p,i)=>s+Math.hypot(p[0]-r.points[i][0],p[1]-r.points[i][1]),0)]));

  // Drawn buildings: block rows minus the lots the game skips at runtime (regional-city.ts buildings()).
  const buildings=[],grid=new Map(),G=32,cs=region.cellSize;
  for(const file of fs.readdirSync("src/world/data/blocks").filter(f=>f.endsWith(".json"))){
    const [i,j]=file.slice(0,-5).split("_").map(Number);
    for(const [id,,...rows] of JSON.parse(fs.readFileSync("src/world/data/blocks/"+file,"utf8"))){
      const rings=rows.map(r=>{const p=[];for(let k=0;k+1<r.length;k+=2)p.push([i*cs+r[k]/2,j*cs+r[k+1]/2]);return p;}),o=rings[0];
      if(!o||o.length<3||overlapsCorujaLot(o)||replacesStationBuilding(o)||opened.has(String(id))||
        region.pads.some(p=>!p.level&&o.some(q=>Math.hypot(q[0]-p.x,q[1]-p.z)<p.r+3)))continue;
      const xs=o.map(p=>p[0]),zs=o.map(p=>p[1]),b={id,rings,minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs)};
      b.area=Math.abs(o.reduce((s,p,k)=>{const q=o[(k+1)%o.length];return s+p[0]*q[1]-q[0]*p[1];},0))/2;
      buildings.push(b);
      for(let a=Math.floor(b.minX/G);a<=Math.floor(b.maxX/G);a++)for(let c=Math.floor(b.minZ/G);c<=Math.floor(b.maxZ/G);c++){const k=a+","+c;(grid.get(k)??grid.set(k,[]).get(k)).push(b);}
    }
  }
  const edgeDist=(x,z,ring)=>{let d=Infinity;for(let k=0;k<ring.length;k++)d=Math.min(d,dist(x,z,{a:ring[k],b:ring[(k+1)%ring.length]}));return d;};
  const inBuilding=(x,z)=>{for(const b of grid.get(Math.floor(x/G)+","+Math.floor(z/G))??[])if(x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ&&insideShape(x,z,b.rings))return true;return false;};

  const tally={};const count=(rule,key,a,v=1)=>{const t=(tally[rule]??={})[key]??={city:0,favela:0};t[a]+=v;};

  if(only.has("G1")){
    // G1: both ends of every drivable road must meet another drivable road, a footpath, the map edge or a district square.
    // A short service lane joined at its other end is a driveway, tallied but not a finding.
    const vertices=new Map();
    for(const r of region.roads){let along=0;r.points.forEach((p,i)=>{if(i)along+=Math.hypot(p[0]-r.points[i-1][0],p[1]-r.points[i-1][1]);
      const k=Math.round(p[0]/2)+","+Math.round(p[1]/2);(vertices.get(k)??vertices.set(k,[]).get(k)).push({r,p,along});});}
    const B=region.boundary,squares=region.detailIds.map(id=>({...region.offset(id),r:getDistrict(id).map.extent}));
    for(const road of region.roads.filter(r=>DRIVE.has(r.kind))){
      const length=lengthOf.get(road),half=road.width/2;
      const own=[];{let along=0;for(let i=1;i<road.points.length;i++){const a=road.points[i-1],b=road.points[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);own.push({a,b,along,length:l});along+=l;}}
      const ends=[0,road.points.length-1].map(end=>{
        const [x,z]=road.points[end],step=end?-1:1;let k=end+step;
        while(road.points[k+step]&&Math.hypot(road.points[k][0]-x,road.points[k][1]-z)<.01)k+=step;
        const q=road.points[k];if(!q)return null;
        const l=Math.hypot(x-q[0],z-q[1])||1,ux=(x-q[0])/l,uz=(z-q[1])/l,endAlong=end?length:0;
        // A road may touch itself far along its own length (a loop), never at its own last metres.
        const far=(r,along)=>r!==road||Math.abs(along-endAlong)>20;
        const segs=[...near(x,z,16)];
        const vs=[];for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)vs.push(...vertices.get((Math.round(x/2)+a)+","+(Math.round(z/2)+c))??[]);
        // Joined when the carriageways touch: the other road's half width plus this road's own.
        const joined=vs.some(v=>DRIVE.has(v.r.kind)&&far(v.r,v.along)&&Math.hypot(v.p[0]-x,v.p[1]-z)<=1)||
          segs.some(s=>DRIVE.has(s.road.kind)&&far(s.road,s.along)&&far(s.road,s.along+s.length)&&dist(x,z,s)<=s.road.width/2+half);
        // On foot: a path at the end, or a path that ends on this road's centreline within its last 15 m (stairs up a hill).
        const onOwn=p=>{for(const s of own){const pr=segmentProjection(p[0],p[1],s);if(Math.sqrt(pr.d2)<=half&&Math.abs(s.along+pr.t*s.length-endAlong)<=15)return true;}return false;};
        const foot=segs.some(s=>FOOT.has(s.road.kind)&&(dist(x,z,s)<=half+s.road.width/2+1||
          s.along===0&&onOwn(s.a)||Math.abs(s.along+s.length-lengthOf.get(s.road))<.01&&onOwn(s.b)));
        return {x,z,ux,uz,end,joined,foot};});
      for(const e of ends){if(!e)continue;const {x,z,ux,uz,end}=e,other=ends.find(o=>o&&o!==e);
        const cls=e.joined?"joined":e.foot?"continues on foot":!region.inside(x+ux*25,z+uz*25)||edgeDist(x,z,B)<30?"map edge":
          squares.some(s=>Math.abs(Math.max(Math.abs(x-s.x),Math.abs(z-s.z))-s.r)<=3)?"district clip":
          road.kind==="service"&&other?.joined&&length<80?"driveway":"dead end";
        count("G1 ends",cls,area(x,z));
        if(cls==="dead end"){const f=add("G1",x,z,yawOf(ux,uz),{road:road.id,name:road.name||"",kind:road.kind,end:end?"end":"start",metres:r1(length)});
          count("G1",road.kind,f.area);}
      }
    }
  }

  if(only.has("G2")){
    // G2: no drawn building may cover a drivable street, by its centreline ("through") or by a real share of its drawn
    // carriageway ("encroach", usually a default-width road over a narrow lane). Tunnel hoods the game hides do not count.
    // "garage" marks a footprint that also holds a tunnel, bridge or layered drive: likely an untagged garage aisle.
    for(const b of buildings){
      const cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,reach=Math.hypot(b.maxX-b.minX,b.maxZ-b.minZ)/2;
      const around=[...near(cx,cz,reach)],segs=around.filter(s=>isSurfaceStreet(s.road)&&dist(cx,cz,s)<reach+s.road.width/2);
      if(!segs.length)continue;
      const inside=(x,z)=>x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ&&insideShape(x,z,b.rings);
      const hits=new Map(),hit=r=>hits.get(r)??hits.set(r,{inside:0,cover:0}).get(r);
      for(const s of segs){
        const n=Math.ceil(s.length/.5);
        for(let k=0;k<n;k++){const t=(k+.5)/n,x=s.a[0]+(s.b[0]-s.a[0])*t,z=s.a[1]+(s.b[1]-s.a[1])*t;
          if(inside(x,z)&&mouthSide(x,z)!==1)hit(s.road).inside+=s.length/n;}
      }
      // The covered share counts any street's drawn carriageway; the road named is the one deepest inside.
      const h=Math.max(.5,Math.min(2,Math.sqrt(b.area)/12));let total=0,covered=0;
      for(let x=b.minX+h/2;x<b.maxX;x+=h)for(let z=b.minZ+h/2;z<b.maxZ;z+=h){
        if(!insideShape(x,z,b.rings))continue;total++;
        const s=segs.find(s=>dist(x,z,s)<s.road.width/2-.3);if(s&&asphalt(x,z)){covered++;hit(s.road).cover++;}
      }
      const share=total?covered/total:0,[r,v]=[...hits].sort((a,c)=>c[1].inside-a[1].inside||c[1].cover-a[1].cover)[0]??[];
      if(!r||!(v.inside>1.5||share>.15))continue;
      const kind=v.inside>1.5?"through":"encroach";
      const garage=around.some(s=>{if(!DRIVE.has(s.road.kind)||!(s.road.tunnel||s.road.bridge||s.road.layer))return false;
        const n=Math.ceil(s.length);for(let k=0;k<n;k++){const t=(k+.5)/n;if(inside(s.a[0]+(s.b[0]-s.a[0])*t,s.a[1]+(s.b[1]-s.a[1])*t))return true;}return false;});
      const s=segs.filter(s=>s.road===r).sort((a,c)=>dist(cx,cz,a)-dist(cx,cz,c))[0];
      const f=add("G2",cx,cz,yawOf(s.b[0]-s.a[0],s.b[1]-s.a[1]),{building:b.id,survey:b.id<0,road:r.id,name:r.name||"",kind:r.kind,breach:kind,garage,overlap:r1(v.inside),share:Math.round(share*100)/100,footprint:Math.round(b.area)});
      count("G2",kind+(garage?", garage":"")+(b.id<0?", survey house":""),f.area);
    }
  }

  if(only.has("G3")){
    // G3: a surface street with buildings beside it has deck sidewalk on at least one side, searched from the drawn kerb.
    // Not measured: junction mouths (within 4 m of a crossing carriageway), tunnel hoods where the game hides the whole
    // deck, a building standing in the carriageway (G2's geometry: "encroached"), buildings within 1 m of both kerbs
    // ("no room": the road is wider than the gap), and sides with no building within 10 m of the kerb before another street.
    // Runs under 8 m are notches; living_street runs are shared surfaces by bake design and are kept apart.
    for(const road of region.roads.filter(r=>WALKED.has(r.kind)&&isSurfaceStreet(r))){
      const half=road.width/2;let run=null,along=0,next=2;
      const close=()=>{if(run){
        const label=run.metres<8?"notch":road.kind==="living_street"?"shared surface":"fail";
        for(const s of run.samples)count("G3 m",road.kind+" "+label,s.area,4);
        if(label!=="notch"){const m=run.samples[Math.floor(run.samples.length/2)];
          add("G3",m.x,m.z,m.yaw,{road:road.id,name:road.name||"",kind:road.kind,shared:label==="shared surface",metres:run.metres,from:[r1(run.samples[0].x),r1(run.samples[0].z)],to:[r1(run.samples.at(-1).x),r1(run.samples.at(-1).z)]});}}
        run=null;};
      for(let i=1;i<road.points.length;i++){
        const a=road.points[i-1],b=road.points[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<.01)continue;
        const ux=(b[0]-a[0])/l,uz=(b[1]-a[1])/l;
        for(;next<=along+l;next+=4){
          const x=a[0]+ux*(next-along),z=a[1]+uz*(next-along),here=area(x,z),around=[...near(x,z,22)];
          const mouth=around.some(s=>s.road!==road&&isSurfaceStreet(s.road)&&
            Math.abs(((s.b[0]-s.a[0])*ux+(s.b[1]-s.a[1])*uz)/(s.length||1))<.9&&dist(x,z,s)<=s.road.width/2+4);
          const others=around.filter(s=>s.road!==road&&isSurfaceStreet(s.road)&&DRIVE.has(s.road.kind));
          const side=(sd,fn)=>{const px=-uz*sd,pz=ux*sd;return fn((d)=>[x+px*d,z+pz*d]);};
          // The nearest building on each side out to 1 m past the kerb: inside the carriageway, or flush on both kerbs.
          const kerb=[1,-1].map(sd=>side(sd,at=>{for(let d=0;d<=half+1;d+=.25)if(inBuilding(...at(d)))return d;return null;}));
          let state;
          if(mouth)state="junction";
          else if(mouthSide(x,z)===1)state="tunnel hood";
          else if(kerb.some(d=>d!==null&&d<half-.25))state="encroached";
          else if([1,-1].some(sd=>side(sd,at=>{let d=half;while(d<half+12&&asphalt(...at(d)))d+=.25;
            for(let e=d;e<=d+3.5;e+=.25)if(walk(...at(e)))return true;return false;})))state="sidewalk";
          else if(kerb.every(d=>d!==null))state="no room";
          else state=[1,-1].some((sd,k)=>kerb[k]===null&&side(sd,at=>{for(let d=half;d<=half+10;d+=.5){const p=at(d);
            if(others.some(s=>dist(p[0],p[1],s)<s.road.width/2))return false;if(inBuilding(...p))return true;}return false;}))?"fail":"open road";
          if(state==="fail"){(run??={metres:0,samples:[]}).metres+=4;run.samples.push({x,z,yaw:yawOf(ux,uz),area:here});}
          else{count("G3 m",road.kind+" "+state,here,4);if(state!=="junction")close();}
        }
        along+=l;
      }
      close();
    }
    for(const f of findings)if(f.rule==="G3")count("G3",f.shared?"living_street (shared surface)":f.kind,f.area);
  }

  if(only.has("G4")){
    // G4: where three or more street arms meet, a signal, stop or give-way sign stands on one of its arms within 50 m
    // (60 m on primary and secondary). Not junctions: driveways (one street plus service lanes), diverges (one one-way
    // flow in, the rest out) and two carriageways of one street merging. Corners of one divided intersection report once.
    const nodes=new Map(),key=p=>Math.round(p[0]*10)+","+Math.round(p[1]*10);
    for(const road of region.roads){
      if(!isSurfaceStreet(road)||!(WALKED.has(road.kind)||road.kind==="service"))continue;
      road.points.forEach((p,i)=>{const k=key(p);
        const n=nodes.get(k)??nodes.set(k,{p,links:[],roads:new Set(),end:false}).get(k);n.roads.add(road);
        if(i===0||i===road.points.length-1)n.end=true;
        for(const j of [i-1,i+1])if(road.points[j])n.links.push({to:key(road.points[j]),road,i,step:j-i});});
    }
    // Merge within 2 m where one side is a road end or a shared node, so a curve's close vertices never chain.
    const parent=new Map(),find=k=>{while(parent.get(k)!==k){parent.set(k,parent.get(parent.get(k)));k=parent.get(k);}return k;};
    const cells=new Map();
    for(const [k,n] of nodes){parent.set(k,k);const c=Math.floor(n.p[0]/2)+","+Math.floor(n.p[1]/2);(cells.get(c)??cells.set(c,[]).get(c)).push(k);}
    for(const [k,n] of nodes){
      const hub=n.end||n.roads.size>1,cx=Math.floor(n.p[0]/2),cz=Math.floor(n.p[1]/2);
      for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)for(const o of cells.get((cx+a)+","+(cz+c))??[]){
        const m=nodes.get(o);if(o===k||!(hub||m.end||m.roads.size>1)||Math.hypot(m.p[0]-n.p[0],m.p[1]-n.p[1])>2)continue;
        parent.set(find(k),find(o));
      }
    }
    const clusters=new Map();for(const k of nodes.keys()){const r=find(k);(clusters.get(r)??clusters.set(r,[]).get(r)).push(k);}
    const junctions=[];
    for(const [root,keys] of clusters){
      const arms=[],links=[];let x=0,z=0;
      for(const k of keys){const n=nodes.get(k);x+=n.p[0]/keys.length;z+=n.p[1]/keys.length;
        for(const l of n.links){if(find(l.to)===root)continue;
          // The arm's bearing 6 m out, so a vertex 0.3 m away cannot turn it; arms within 20 degrees are one arm.
          const P=l.road.points;let m=l.i+l.step;while(P[m+l.step]&&Math.hypot(P[m][0]-n.p[0],P[m][1]-n.p[1])<6)m+=l.step;
          const b=Math.atan2(P[m][0]-n.p[0],P[m][1]-n.p[1]),into=!!l.road.oneway&&(l.step>0)!==(l.road.oneway>0);
          links.push({road:l.road,b,into});
          const arm=arms.find(a=>turn(a.b,b)<20*DEG);
          if(!arm)arms.push({b,road:l.road});else if(rank(l.road.kind)>rank(arm.road.kind))arm.road=l.road;}}
      if(arms.length<3)continue;
      const streets=arms.filter(a=>a.road.kind!=="service"),here=area(x,z),ins=links.filter(l=>l.into);
      let skip;
      if(streets.length<3&&new Set(streets.map(a=>nameOf(a.road))).size<2)skip="driveway";
      else if(links.every(l=>l.road.oneway)&&ins.length===1&&links.length-ins.length>=2)skip="diverge";
      else if(links.every(l=>l.road.oneway)&&ins.length===2&&links.length===3&&nameOf(ins[0].road)===nameOf(ins[1].road)&&turn(ins[0].b,ins[1].b)<30*DEG)skip="carriageway merge";
      if(skip){count("G4 junctions","not a junction: "+skip,here);continue;}
      junctions.push({x,z,arms:arms.length,kinds:arms.map(a=>a.road.kind).sort((a,b)=>rank(b)-rank(a)),
        ids:new Set(links.map(l=>l.road.id)),names:new Set(links.map(l=>nameOf(l.road))),armNames:[...new Set(arms.map(a=>nameOf(a.road)))],ctl:null});
    }
    // A control controls every junction within 15 m (the corners of one intersection), and otherwise only the nearest
    // junction that is within 20 m of it or has the control's own road (the nearest drivable roads, several at a shared
    // node) as an arm within 50 m (60 m on primary and secondary).
    const jcells=new Map();for(const j of junctions){const k=Math.floor(j.x/60)+","+Math.floor(j.z/60);(jcells.get(k)??jcells.set(k,[]).get(k)).push(j);}
    // Mapped controls, then the stop signs the city-walks bake stands where nothing is mapped (at their stop lines).
    const baked=JSON.parse(fs.readFileSync("src/world/data/stop-signs.json","utf8")).map(([,x,z])=>[0,x/10,z/10,"stop"]);
    for(const row of [...JSON.parse(fs.readFileSync("src/world/data/traffic-controls.json","utf8")),...baked]){
      const [,cx,cz,kind]=row,on=[...near(cx,cz)].filter(s=>DRIVE.has(s.road.kind)).map(s=>[dist(cx,cz,s),s.road]);
      const best=Math.min(...on.map(o=>o[0])),roads=on.filter(o=>o[0]<=best+1).map(o=>o[1]);
      const R=roads.some(r=>["primary","secondary","trunk"].includes(r.kind))?60:50;let owner,od=Infinity;
      for(let a=-1;a<=1;a++)for(let c=-1;c<=1;c++)for(const j of jcells.get((Math.floor(cx/60)+a)+","+(Math.floor(cz/60)+c))??[]){
        const d=Math.hypot(j.x-cx,j.z-cz);if(d<=15)j.ctl??=kind;
        if(d<od&&(d<=20||d<=R&&roads.some(r=>j.ids.has(r.id)||j.names.has(nameOf(r))))){od=d;owner=j;}}
      if(owner)owner.ctl??=kind;
    }
    // Corners of one divided intersection: within 20 m and sharing two street names.
    const up=new Map(junctions.map(j=>[j,j])),top=j=>{while(up.get(j)!==j)j=up.get(j);return j;};
    for(const a of junctions)for(let p=-1;p<=1;p++)for(let q=-1;q<=1;q++)for(const b of jcells.get((Math.floor(a.x/60)+p)+","+(Math.floor(a.z/60)+q))??[]){
      if(a===b||Math.hypot(a.x-b.x,a.z-b.z)>20)continue;
      let shared=0;for(const n of a.names)if(b.names.has(n))shared++;
      if(shared>=2)up.set(top(a),top(b));}
    const groups=new Map();for(const j of junctions){const r=top(j);(groups.get(r)??groups.set(r,[]).get(r)).push(j);}
    for(const list of groups.values()){
      const x=list.reduce((s,j)=>s+j.x,0)/list.length,z=list.reduce((s,j)=>s+j.z,0)/list.length,here=area(x,z);
      const ctl=list.find(j=>j.ctl)?.ctl,main=list.reduce((a,j)=>j.arms>a.arms||j.arms===a.arms&&rank(j.kinds[0])>rank(a.kinds[0])?j:a);
      count("G4 junctions",ctl?"controlled":"uncontrolled",here);
      if(ctl)continue;
      const pair=main.kinds[0]+" x "+main.kinds.at(-1);
      add("G4",x,z,0,{arms:main.arms,corners:list.length,pair,kinds:main.kinds,roads:[...new Set(list.flatMap(j=>j.armNames))]});
      count("G4",pair,here);count("G4 arms",main.arms>=4?"4+ arms":"3 arms",here);
    }
  }

  // Worst first: the bigger the road and the larger the breach, the higher.
  const score={G1:f=>rank(f.kind)*1e4+f.metres,G2:f=>(f.breach==="through"?1e4:0)+f.overlap+f.share*10,G3:f=>(f.shared?0:1e5)+f.metres*10+rank(f.kind),G4:f=>rank(f.kinds[0])*100+rank(f.kinds.at(-1))*10+f.arms};
  const shown=findings.filter(f=>!areaOnly||f.area===areaOnly).sort((a,b)=>a.rule<b.rule?-1:a.rule>b.rule?1:score[a.rule](b)-score[a.rule](a));
  const byRule={};for(const f of shown)(byRule[f.rule]??=[]).push(f);
  for(const [rule,list] of Object.entries(byRule)){list.sort((a,b)=>score[rule](b)-score[rule](a));
    list.forEach((f,n)=>f.shot=`g${rule.slice(1)}-${n+1}:${f.x.toFixed(1)},${f.z.toFixed(1)},${f.yaw.toFixed(2)},6,0.35,0`);}
  const areas=areaOnly?[areaOnly]:["city","favela"];
  const table=(title,t,unit="")=>{if(!t)return [];const rows=Object.entries(t).sort((a,b)=>areas.reduce((s,k)=>s+b[1][k]-a[1][k],0));
    return [`| ${title} | ${areas.join(" | ")} | total |`,`|---|${areas.map(()=>"--:|").join("")}--:|`,
      ...rows.map(([k,v])=>`| ${k} | ${areas.map(a=>v[a]+unit).join(" | ")} | ${areas.reduce((s,a)=>s+v[a],0)}${unit} |`),
      `| **all** | ${areas.map(a=>rows.reduce((s,[,v])=>s+v[a],0)+unit).join(" | ")} | ${rows.reduce((s,[,v])=>s+areas.reduce((q,a)=>q+v[a],0),0)}${unit} |`,""];};
  const headline=["| rule | "+areas.join(" | ")+" | total |","|---|"+areas.map(()=>"--:|").join("")+"--:|"];
  const n=(rule,a,pred=()=>true)=>shown.filter(f=>f.rule===rule&&f.area===a&&pred(f)).length;
  const row=(label,rule,pred)=>headline.push(`| ${label} | ${areas.map(a=>n(rule,a,pred)).join(" | ")} | ${areas.reduce((s,a)=>s+n(rule,a,pred),0)} |`);
  const metres=(suffix,label)=>{const m=a=>Object.entries(tally["G3 m"]??{}).filter(([k])=>k.endsWith(suffix)).reduce((s,[,v])=>s+v[a],0);
    headline.push(`| ${label} | ${areas.map(m).join(" | ")} | ${areas.reduce((s,a)=>s+m(a),0)} |`);};
  if(only.has("G1")){row("G1 dead ends (not service)","G1",f=>f.kind!=="service");row("G1 dead service ends (not driveways)","G1",f=>f.kind==="service");}
  if(only.has("G2")){row("G2 buildings across a street (through)","G2",f=>f.breach==="through");row("G2 buildings on a carriageway edge (encroach)","G2",f=>f.breach==="encroach");}
  if(only.has("G3")){row("G3 sidewalkless runs","G3",f=>!f.shared);row("G3 runs >= 20 m","G3",f=>!f.shared&&f.metres>=20);
    metres(" fail","G3 metres without sidewalk");row("G3 living_street runs (shared surface)","G3",f=>f.shared);metres(" shared surface","G3 living_street metres (shared surface)");}
  if(only.has("G4"))row("G4 uncontrolled junctions","G4");
  headline.push("");
  const secs=((Date.now()-started)/1000).toFixed(1);
  const sections=[["G1 road ends by class","G1 ends"],["G1 dead ends by kind","G1"],["G2 by breach","G2"],["G3 metres by kind and state","G3 m","m"],
    ["G3 runs by kind","G3"],["G4 junctions","G4 junctions"],["G4 uncontrolled by arms","G4 arms"],["G4 uncontrolled by highest x lowest kind","G4"]];
  const text=[...headline,...sections.flatMap(([t,k,u])=>table(t,tally[k],u?" "+u:""))].join("\n");
  console.log(text);
  const label={G1:f=>`${f.kind} ${f.name||f.road} (${f.end}, ${f.metres} m road)`,G2:f=>`building ${f.building} ${f.breach}${f.garage?" (garage)":""} on ${f.kind} ${f.name||f.road}: ${f.overlap} m centreline, ${Math.round(f.share*100)}% drawn carriageway`,
    G3:f=>`${f.kind}${f.shared?" (shared surface)":""} ${f.name||f.road}: ${f.metres} m, ${f.from} to ${f.to}`,G4:f=>`${f.pair}, ${f.arms} arms${f.corners>1?`, ${f.corners} corners`:""}: ${f.roads.slice(0,3).join(" / ")}`};
  const worst=Object.entries(byRule).sort().flatMap(([rule,list])=>[`## ${rule} worst 15`,"","| # | area | bairro | finding | shot |","|--:|---|---|---|---|",
    ...list.slice(0,15).map((f,i)=>`| ${i+1} | ${f.area} | ${f.bairro} | ${label[rule](f).replaceAll("|","/")} | \`${f.shot}\` |`),""]);
  const scope=["Scope: G3 judges only drivable WALKED kinds in region.roads; the favela footway and steps lanes (region.babiloniaLanes) carry no deck and are not checked.",
    `District roads ("@" ids) in region.roads: ${region.roads.filter(r=>r.id.includes("@")).length}. Not fixable here: compile-region.py keeps underground (layer<0) building outlines and drops access=private links, which leaves some G1 gaps and G2 outlines.`];
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(OUT+"report.json",JSON.stringify({date:new Date().toISOString(),rules:[...only],area:areaOnly??"all",seconds:+secs,tally,findings:shown},null,1)+"\n");
  fs.writeFileSync(OUT+"summary.md",`# Street grammar\n\n${new Date().toISOString().slice(0,16)}, ${secs} s. Shots: node scripts/shot-at.mjs <base> <dir> "<shot>"\n\n${scope.join("\n")}\n\n${text}\n\n${worst.join("\n")}\n`);
  console.log(`${shown.length} findings -> ${OUT}report.json, summary.md; ${secs} s`);
}catch(error){console.error(error);}
finally{await server.close();}
