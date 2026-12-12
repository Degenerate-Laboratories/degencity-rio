import {BoxGeometry,BufferGeometry,Color,CylinderGeometry,ExtrudeGeometry,Float32BufferAttribute,PlaneGeometry,Shape} from "three";

// Vehicle-local metres, +Z at the nose. These parts are baked into the model's
// existing vertex-colour batches once, including the distant traffic mesh.
function fittings(parts:BufferGeometry[]){
  function piece(geo:BufferGeometry,hex:number,x:number,y:number,z:number){
    const g=geo.index?geo.toNonIndexed():geo;
    if(g!==geo)geo.dispose();
    g.deleteAttribute("uv");
    const color=new Color(hex),colors=new Float32Array(g.getAttribute("position").count*3);
    for(let j=0;j<colors.length;j+=3)color.toArray(colors,j);
    g.setAttribute("color",new Float32BufferAttribute(colors,3));
    parts.push(g.translate(x,y,z));
  }
  function box(hex:number,x:number,y:number,z:number,w:number,h:number,d:number,pitch=0){
    piece(new BoxGeometry(w,h,d).rotateX(pitch),hex,x,y,z);
  }
  // Fictional RIO 021 plates, in one row on the van and two on the bike.
  function lettering(side:number,y:number,z:number,bike=false){
    const ink:number[]=[],u=bike?.008:.013;
    const rows=["110 010 111 111 111 011","101 010 101 101 001 001","110 010 101 101 111 001","101 010 101 101 100 001","101 010 111 111 111 001"];
    for(const [row,line] of rows.entries())for(const [i,glyph] of line.split(" ").entries()){
      for(const match of glyph.matchAll(/1+/g)){
        const x=((bike?i%3-1:i-2.5)*4+match.index!-1.5)*u,h=(2.5-row+(bike?(i<3?3.5:-3.5):0))*u;
        const w=match[0].length*u;
        ink.push(x,h,0,x,h-u,0,x+w,h,0,x+w,h,0,x,h-u,0,x+w,h-u,0);
      }
    }
    const geo=new BufferGeometry().setAttribute("position",new Float32BufferAttribute(ink,3));
    geo.computeVertexNormals();
    piece(geo.rotateY(side<0?Math.PI:0).rotateX(bike?.52:0),rubber,0,y,z);
  }
  return {box,piece,lettering};
}

const rubber=0x20252a,steel=0x818789,amber=0xee8a2a,red=0xb41e24,plate=0xe5e2cf;
export function bikeFittings(parts:BufferGeometry[]){
  const {box,piece,lettering}=fittings(parts);
  // Tail under the saddle, with a signal stalk and a plate raked over the mudguard.
  box(rubber,0,.775,-.887,.235,.056,.168);
  box(steel,0,.771,-.898,.334,.018,.024);
  box(rubber,0,.68,-1.003,.211,.173,.024,.52);
  box(plate,0,.687,-1.019,.188,.147,.009,.52);
  box(0x2f5498,0,.741,-.994,.188,.023,.01,.52);
  lettering(-1,.68,-1.032,true);
  for(const side of [-1,1]){
    box(rubber,side*.168,.771,-.897,.073,.049,.052);
    box(amber,side*.168,.771,-.927,.063,.037,.011);
    // The original pegs sit between the two pairs of feet. Support each shoe.
    box(rubber,side*.207,.402,.165,.148,.034,.06);
    box(rubber,side*.235,.402,-.236,.12,.034,.06);
    box(steel,side*.168,.422,-.225,.058,.144,.03,.44);
    // A rolled lip and a dark bore finish each of the flat-ended mufflers.
    piece(new CylinderGeometry(.061,.061,.039,10).rotateX(-1.33),steel,side*.25,.441,-.885);
    piece(new CylinderGeometry(.044,.044,.008,10).rotateX(-1.33),rubber,side*.25,.447,-.906);
  }
}

// A stamped cargo shell over the original van's rolling chassis. Build profiles
// in (longitudinal, vertical) coordinates, extruded across the width of the van.
type Profile=[number,number][];
function section(points:Profile,width:number,bevel=0){
  const shape=new Shape();
  shape.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)shape.lineTo(...points[i]);
  shape.closePath();
  return new ExtrudeGeometry(shape,{depth:width,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1})
    .translate(0,0,-width/2).rotateY(-Math.PI/2);
}

export function vanFittings(role:string,parts:BufferGeometry[]){
  const {box,piece,lettering}=fittings(parts);
  const white=0xffffff;
  if(role.startsWith("wheel-")){
    // Back the open spokes. Stay within the tyre to preserve its steering pivot.
    const side=role.endsWith("L")?1:-1,z=role.startsWith("wheel-F")?1.605:-1.645;
    piece(new CylinderGeometry(.22,.22,.07,12).rotateZ(Math.PI/2),steel,side*.957,.351,z);
    piece(new CylinderGeometry(.077,.077,.04,8).rotateZ(Math.PI/2),rubber,side,.351,z);
    return;
  }
  if(role==="coachwork"){
    const body:Profile=[[-2.50,.46]];
    for(const axle of [-1.645,1.605])for(let i=1;i<10;i++){
      const a=i*Math.PI/10;
      body.push([axle-.45*Math.cos(a),.35+.45*Math.sin(a)]);
    }
    body.push([2.46,.46],[2.46,.99],[1.85,1.16],[1.30,2.20],[1.10,2.34],[-2.36,2.34],[-2.50,2.22]);
    piece(section(body,1.942,.038),white,0,0,0);
    for(const s of [-1,1]){
      // Split rear doors and cargo side pressings.
      box(white,s*.377,1.384,-2.548,.738,1.47,.044);
      box(white,s*1.012,1.677,-1.038,.032,.804,2.36);
      box(0xeaeaea,s*1.015,2.256,-.665,.049,.046,3.56);
    }
    return;
  }
  if(role==="glazing"){
    box(white,0,1.68,1.657,1.73,1.035,.025,-.486);
    for(const s of [-1,1]){
      piece(section([[.439,1.215],[1.76,1.215],[1.283,2.115],[.439,2.115]],.02),white,s*1.046,0,0);
      box(white,s*.377,1.711,-2.592,.591,.611,.017);
    }
    return;
  }
  // Windscreen seal, grille, bumpers and number plates.
  box(rubber,0,1.68,1.615,1.826,1.128,.063,-.486);
  box(rubber,0,.835,2.516,1.914,.326,.044);
  for(const y of [.765,.846,.927])box(steel,0,y,2.544,.965,.026,.023);
  box(rubber,0,.423,0,1.54,.184,4.919);
  for(const s of [-1,1]){
    box(rubber,0,.52,s*2.538,2.047,.234,.273);
    box(plate,0,.538,s*2.682,.448,.135,.018);
    box(0x2f5498,0,.597,s*2.695,.448,.023,.012);
    lettering(s,.526,s*2.696);
  }
  box(rubber,0,1.394,-2.558,.018,1.526,.029);
  box(rubber,-.171,1.245,-2.593,.21,.069,.056);
  box(red,0,2.179,-2.562,.362,.063,.052);
  for(const s of [-1,1]){
    piece(new PlaneGeometry(.687,.026).rotateZ(.075).rotateX(-.486),rubber,s*.423,1.283,1.894);
    box(0xe7e8dd,s*.698,.874,2.544,.309,.137,.014);
    box(amber,s*.899,.874,2.544,.084,.137,.014);
    // Rear door seals, hinges and stacked lenses.
    box(rubber,s*.377,1.711,-2.577,.645,.664,.025);
    for(const y of [.775,1.99])box(steel,s*.759,y,-2.55,.095,.056,.09);
    box(rubber,s*.849,1.076,-2.56,.169,.477,.055);
    box(red,s*.849,1.173,-2.595,.137,.259,.015);
    box(amber,s*.849,.996,-2.595,.137,.087,.015);
    box(plate,s*.849,.907,-2.595,.137,.072,.015);
    // Cab and slider door seams, handles, rubbing strip and wing mirrors.
    piece(section([[.39,1.173],[1.82,1.173],[1.307,2.159],[.39,2.159]],.038),rubber,s*1.021,0,0);
    box(rubber,s*1.015,1.306,.271,.029,1.72,.017);
    box(rubber,s*1.015,.917,0,.04,.088,4.998);
    box(steel,s*1.019,1.151,-1.506,.034,.039,1.75);
    for(const z of [.076,.547])box(rubber,s*1.036,1.081,z,.063,.06,.211);
    box(rubber,s*1.112,1.315,1.533,.185,.057,.064);
    box(rubber,s*1.162,1.475,1.533,.151,.326,.156);
    box(steel,s*1.162,1.475,1.451,.12,.289,.011);
  }
}
