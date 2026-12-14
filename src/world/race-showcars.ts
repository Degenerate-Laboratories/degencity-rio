import * as T from "three/webgpu";
import {attribute,mix,normalLocal,positionLocal,smoothstep,vec3} from "three/tsl";
import {lampGlow} from "./city-materials";
import {dimensions} from "./traffic-fleet";
import {farBody,trafficModel} from "./traffic-model";
import type {RaceStart} from "./circuits";
import type {VenueKit} from "./venue-kit";

// The imported fleet meshes are already cached by traffic. Bake their stationary wheels
// into each display body once and share it between all five meets.
const builds=[
  {type:"brasa",paint:0xff641b,neon:"#ff631f",head:.76,tail:.76},
  {type:"rubi",paint:0xf61a48,neon:"#ff2865",head:.54,tail:.65},
  {type:"relampago",paint:0x16d6f4,neon:"#33dfff",head:.51,tail:.56},
  {type:"onca",paint:0x8e46ff,neon:"#aa59ff",head:.64,tail:.75},
  {type:"vibora",paint:0xb6fa18,neon:"#aafb32",head:.53,tail:.65},
] as const;
type Build=typeof builds[number];
const deck=.18,offset=7.4;
const slotZ=(i:number)=>-8.45+3.3*i;
const lotX=(r:RaceStart)=>r.side*(r.half+offset);

// Stand above the tiled sidewalk. Leave the side-job contact at z=-11.8,
// the canopy columns at half+11 and the light standard at half+4 clear.
export function showDeck(k:VenueKit,race:RaceStart){
  const x=lotX(race);
  k.box(0x34333d,x,deck/2,-1.85,5.95,deck,16.5);
  k.floor(x,-1.85,5.95,16.5,deck);
  for(let i=0;i<=builds.length;i++)k.box(0xb3aba2,x,deck+.002,slotZ(i)-1.65,5.8,.004,.065,"paint");
}

// A single soft decal per car carries tyre shade, neon spill and both lamp pools.
// Local +Z is the nose in the traffic kit, corresponding to the bottom of the canvas.
function spill({neon}:Build){
  const c=document.createElement("canvas");c.width=128;c.height=256;
  const ctx=c.getContext("2d")!;
  function pool(x:number,z:number,w:number,h:number,color:string){
    ctx.save();ctx.translate(x,z);ctx.scale(w,h);
    const g=ctx.createRadialGradient(0,0,.22,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,"transparent");ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  pool(64,128,64,128,neon+"96");
  for(const side of [-1,1]){
    pool(64+side*35,128,24,86,neon+"ba");
    pool(64+side*24,226,24,30,"#ffecbe9a");
    pool(64+side*24,27,19,24,"#ff25257a");
  }
  pool(64,128,46,108,"#050413f0");
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}

function displayBody(parts:Awaited<ReturnType<typeof trafficModel>>,build:Build){
  const body=farBody(parts)!;
  // The traffic LOD of the Víbora includes white tyre surfaces, and the
  // Rubi packs its bright glass into trim. Finish only the display copy.
  const colors=body.getAttribute("color"),positions=body.getAttribute("position");
  const {radius}=dimensions[build.type];
  let start=0;
  for(const {role,geometry,pivot} of parts){
    const end=start+(geometry.index?.count??geometry.getAttribute("position").count);
    if(pivot){
      for(let i=start;i<end;i++){
        const d=Math.hypot(positions.getY(i)-pivot.y,positions.getZ(i)-pivot.z);
        if(d>radius*.79)colors.setXYZ(i,.012,.013,.017);
        else if(colors.getX(i)+colors.getY(i)+colors.getZ(i)>.15)colors.setXYZ(i,.57,.52,.45);
      }
    }else if(role==="trim"&&build.type==="rubi"){
      for(let i=start;i<end;i++)if(positions.getY(i)>.58&&colors.getX(i)>.65)colors.setXYZ(i,.019,.034,.053);
    }
    start=end;
  }
  return body;
}

// A pair of racing stripes runs over the actual bonnet, roof and boot. The lens
// bands follow the curved bodywork at the original lamps' heights.
function displayPaint(build:Build){
  const mat=new T.MeshStandardNodeMaterial(),finish=attribute("finish","vec3");
  const x=positionLocal.x.abs(),y=positionLocal.y,z=positionLocal.z;
  const stripe=smoothstep(.087,.096,x.sub(.128).abs());
  const paint=new T.Color(build.paint);
  const coat=mix(vec3(.013,.019,.03),vec3(paint.r,paint.g,paint.b),stripe);
  const albedo=attribute("color","vec3").mul(mix(vec3(1),coat,finish.x));
  mat.colorNode=albedo;
  mat.roughnessNode=finish.y;mat.metalnessNode=finish.z.mul(.65);
  const across=smoothstep(.46,.49,x).mul(smoothstep(.78,.81,x).oneMinus());
  const end=dimensions[build.type].length*.34;
  const head=smoothstep(.021,.033,y.sub(build.head).abs()).oneMinus().mul(z.greaterThan(end).select(1,0));
  const tail=smoothstep(.026,.042,y.sub(build.tail).abs()).oneMinus().mul(z.lessThan(-end).select(1,0));
  const lens=vec3(1,.94,.76).mul(head).add(vec3(1,.035,.012).mul(tail)).mul(across).mul(normalLocal.z.abs());
  mat.emissiveNode=albedo.mul(normalLocal.y.mul(.12).add(.22)).mul(lampGlow).add(lens.mul(2.8));
  return mat;
}

export function createShowCars(venues:{race:RaceStart;venue:ReturnType<VenueKit["finish"]>}[]){
  const parkedCars:{type:Build["type"];paint:number;x:number;y:number;z:number;yaw:number;node:T.Group}[]=[];
  const resources:{dispose():void}[]=[];
  let disposed=false;
  const ground=new T.PlaneGeometry(3.2,5.9).rotateX(-Math.PI/2);
  resources.push(ground);
  builds.forEach((build,index)=>{
    void trafficModel(build.type).then(parts=>{
      if(disposed)return;
      const body=displayBody(parts,build),paint=displayPaint(build),map=spill(build);
      const glow=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
      resources.push(body,paint,map,glow);
      venues.forEach(({race,venue},n)=>{
        const slot=(index+n)%builds.length;
        const node=new T.Group();
        node.name="Posto Onda · "+build.type;
        node.position.set(lotX(race),deck,slotZ(slot));
        // Only the toe angle belongs here. The venue already supplies the street rotation.
        node.rotation.y=race.side*(-Math.PI/2+[.12,.07,-.15,-.08,.16][slot]);
        const shade=new T.Mesh(ground,glow);
        shade.position.y=.008;
        node.add(new T.Mesh(body,paint),shade);
        venue.group.add(node);
        const centre=node.getWorldPosition(new T.Vector3());
        const nose=new T.Vector3(0,0,1).transformDirection(node.matrixWorld);
        parkedCars.push({...centre,type:build.type,paint:build.paint,yaw:Math.atan2(nose.x,-nose.z),node});
      });
    }).catch(error=>console.warn("Race display unavailable",build.type,error));
  });
  return {parkedCars,
    blocks(x:number,z:number,r:number){
      for(const v of parkedCars){
        const dx=x-v.x,dz=z-v.z;
        if(!v.node.visible||Math.abs(dx)>3+r||Math.abs(dz)>3+r)continue;
        const d=dimensions[v.type],c=Math.cos(v.yaw),s=Math.sin(v.yaw);
        if(Math.abs(c*dx+s*dz)<d.width*.5+r&&Math.abs(s*dx-c*dz)<d.length*.5+r)return true;
      }
      return false;
    },
    dispose(){disposed=true;for(const item of resources)item.dispose();}
  };
}
