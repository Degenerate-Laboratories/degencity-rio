// The parked aircraft and the one the camera follows share one airframe. All dimensions
// in metres. Nose faces local -Z. The tyres sit at y=0 before gear retraction.
import * as T from "three/webgpu";
import {arara} from "./arara";

type V=[number,number,number];
type Station=[number,number,number,number]; // z, width radius, height radius, centre height
const black=0x19202a,gunmetal=0x374656,aluminium=0xb9c7cf,glass=0x163548;
const white=0xf4f0df,yellow=0xffb524;
export type AircraftKind="brisa"|"coral"|"azul";

class Skin {
  readonly points:number[]=[];
  readonly colors:number[]=[];
  private readonly color=new T.Color();
  quad(p:V,q:V,r:V,s:V,paint:number){
    this.points.push(...p,...q,...r,...p,...r,...s);
    const c=this.color.setHex(paint);
    for(let i=0;i<6;i++)this.colors.push(c.r,c.g,c.b);
  }
  // Loft successive oval sections along the length. The callback lets one paint the
  // belly and continue the cheatline around the taper without a translucent overlay.
  shell(cx:number,rings:Station[],paint:number|((angle:number,i:number)=>number),steps=20){
    let last:V[]=[];
    for(const [i,[z,w,h,y]] of rings.entries()){
      const row:V[]=[];
      for(let k=0;k<steps;k++){
        const a=2*Math.PI*k/steps;
        row.push([cx+w*Math.cos(a),y+h*Math.sin(a),z]);
      }
      if(i>0)for(let k=0;k<steps;k++){
        const n=(k+1)%steps;
        this.quad(last[k],last[n],row[n],row[k],typeof paint==="number"?paint:paint(Math.sin(2*Math.PI*(k+.5)/steps),i));
      }
      last=row;
    }
  }
  // A pair of ends with chord, taper and dihedral. Vertical fins use the same folded profile.
  wing(a:V,b:V,root:number,tip:number,t:number,paint:number,vertical=false){
    const section=([x,y,z]:V,chord:number,thick:number):V[]=>
      [[0,0],[.16,1],[.5,.74],[1,0],[.44,-.46],[.12,-.35]].map(([l,h])=>[x+(vertical?h*thick:0),y+(vertical?0:h*thick),z+l*chord]);
    const l=section(a,root,t),r=section(b,tip,t*.43);
    for(let i=0;i<l.length;i++){
      const j=(i+1)%l.length;
      this.quad(l[i],l[j],r[j],r[i],i===0?aluminium:i===3?gunmetal:paint);
      if(i>0&&j)this.quad(r[0],r[i],r[j],r[0],paint);
    }
  }
  mesh(){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(this.points,3));
    g.setAttribute("color",new T.Float32BufferAttribute(this.colors,3));g.computeVertexNormals();
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.38,metalness:.18}));
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
}

function airline(s:Skin){
  const ocean=0x075378,blue=0x0cb5ae;
  s.shell(0,[[-14,.01,.01,2.55],[-13.65,.52,.57,2.62],[-12.75,1.05,1,2.74],[-11.35,1.41,1.36,2.96],[-10.1,1.55,1.55,3],
    [7,1.55,1.55,3],[9,1.39,1.42,3.06],[11,.99,.95,3.29],[13,.51,.46,3.54],[14.2,.03,.05,3.66]],
    (y,i)=>y<-.42?ocean:y<-.22?blue:y<0?yellow:i>=8?blue:white,24);
  s.wing([0,3.98,7.2],[0,8.39,11.96],6.05,1.87,.29,ocean,true);
  s.wing([0,8.39,11.96],[0,8.77,12.3],1.87,1.72,.13,yellow,true);
  for(const sign of [-1,1]){
    const x=sign*4.74;
    // Maré's curling wave is repeated on both faces of the tail.
    const a=sign*.275;
    s.quad([a,5,9.79],[a,5.29,9.8],[a,7.18,12.63],[a,7.52,13.42],blue);
    s.quad([a,5.66,10.33],[a,5.86,10.55],[a,7.74,13.07],[a,7.91,13.58],yellow);
    // Wraparound cockpit panes with a narrow windscreen pillar.
    s.quad([.05*sign,3.1,-13.54],[.94*sign,3.1,-12.94],[.84*sign,3.64,-12.42],[.05*sign,3.68,-12.89],glass);
    s.quad([.97*sign,3.1,-12.9],[1.46*sign,3.18,-11.23],[1.39*sign,3.69,-11.09],[.9*sign,3.64,-12.39],glass);
    // One uninterrupted cabin row on each side with inset portholes, frames and two doors.
    for(const z of [-9.34,7.68]){
      s.shell(sign*(z>0?1.48:1.55),[[z-.49,0,0,3],[z-.38,.047,.92,3],[z+.38,.047,.92,3],[z+.49,0,0,3]],aluminium,10);
    }
    for(let i=0;i<23;i++){
      const z=-8.36+i*.659;
      s.shell(1.53*sign,[[z-.17,0,0,3.3],[z-.11,.055,.21,3.3],[z+.11,.055,.21,3.3],[z+.17,0,0,3.3]],glass,8);
    }
    s.wing([.8*sign,2.33,-3.82],[12.46*sign,3.23,3.62],7.63,1.55,.4,white);
    s.wing([12.46*sign,3.23,3.62],[12.97*sign,4.62,4.25],1.55,.66,.1,blue,true);
    s.wing([.27*sign,3.31,9.36],[5.13*sign,4.16,12.17],3.21,1.14,.19,white);
    // Dark intake recess with silver lip, fan hub, tapered nacelle and rear nozzle.
    s.wing([x,1.7,-3.18],[x,2.95,-1.46],3.3,2.8,.21,aluminium,true);
    s.shell(x,[[-2.78,.02,.02,1.55],[-2.94,.78,.78,1.55],[-3.46,.85,.85,1.55],[-3.5,.95,.95,1.55],
      [-3.29,1,1,1.55],[-2.84,1,1,1.55],[-.68,.89,.89,1.55],[-.53,.72,.72,1.55],[.03,.61,.61,1.55],[.1,0,0,1.55]],
      (_,i)=>[0,black,gunmetal,aluminium,aluminium,yellow,blue,aluminium,gunmetal,black][i]);
    for(let i=0;i<14;i++){
      const p=(k:number,r:number):V=>[x+Math.cos(k*.449)*r,1.55+Math.sin(k*.449)*r,-3.05];
      s.quad(p(i,.16),p(i+.24,.16),p(i+.68,.8),p(i+.57,.8),gunmetal);
    }
    s.shell(x,[[-3.32,0,0,1.55],[-3.08,.2,.2,1.55]],aluminium,10);
  }
}

function wheels(s:Skin){
  const wheel=(x:number,z:number,r:number,y:number)=>{
    for(const offset of [-.045,.045])s.shell(x+offset,[[z-.05,.06,0,y*.5],[z,.06,y*.5,y*.5],[z+.05,.06,0,y*.5]],aluminium,8);
    for(const side of [-1,1]){
      for(let k=0;k<12;k++){
        const p=(i:number,u:number,d=1):V=>[x+r*u*side,r+Math.cos(i*Math.PI/6)*r*d,z+Math.sin(i*Math.PI/6)*r*d];
        s.quad(p(k,.15),p(k,.55),p(k+1,.55),p(k+1,.15),black);
        for(const u of [.15,.55]){
          s.quad(p(k,u),p(k,u,.52),p(k+1,u,.52),p(k+1,u),black);
          s.quad(p(k,u,.52),p(k,u,0),p(k+1,u,0),p(k+1,u,.52),aluminium);
        }
      }
    }
  };
  wheel(0,-9,.33,2);
  for(const sign of [-1,1]){
    const x=sign*2.39;
    wheel(x,1.76,.445,2.5);
    wheel(x,2.75,.445,2.5);
  }
}

export function aircraftModel(kind:AircraftKind){
  if(kind!=="azul")return arara(kind==="coral");
  const skin=new Skin(),undercarriage=new Skin();
  airline(skin);wheels(undercarriage);
  const root=new T.Group(),body=skin.mesh(),gear=undercarriage.mesh();
  root.name="Maré · airliner";root.add(body,gear);
  return {root,gear,dispose(){
    root.removeFromParent();
    for(const m of [body,gear]){m.geometry.dispose();m.material.dispose();m.dispose();}
  }};
}
