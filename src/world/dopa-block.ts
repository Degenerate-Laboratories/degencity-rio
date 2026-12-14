import * as T from "three/webgpu";
import {VenueKit,random} from "./venue-kit";
import {dopaSite,dopaBlock,dopaRoof} from "./dopa-site";
import {FacadePanels,streetTexture,shopSignAtlas} from "./street-detail-materials";
import {sidewalkTexture,facadeMaterial} from "./city-materials";

const ivory=0xe2d8c5, navy=0x223e50, teal=0x537c7d, brass=0xbd965b;
const metal=0x576468, stone=0xc2b7a1, sill=0xe9ddc8, charcoal=0x28373d;

// Original sunrise and wave mark for the fictional post, painted on enamel.
function fascia(k: VenueKit) {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 224;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#213d4d";
  g.fillRect(0, 0, 1536, 224);
  g.fillStyle = "#dbb468";
  g.beginPath();
  g.arc(123, 107, 47, Math.PI, 2 * Math.PI);
  g.fill();
  g.strokeStyle = "#ffefd4";
  g.lineWidth = 8;
  for (const y of [127, 147]) {
    g.beginPath();
    g.moveTo(58, y);
    g.bezierCurveTo(109, y - 31, 132, y + 25, 188, y - 7);
    g.stroke();
  }
  g.fillStyle = "#fff0d7";
  g.font = "bold 131px sans-serif";
  g.fillText("DOPA", 236, 134);
  g.font = "bold 37px sans-serif";
  g.fillText("DELEGACIA DE POLÍCIA", 245, 182);
  g.fillStyle = "#d7b77e";
  g.fillRect(1063, 46, 3, 132);
  g.font = "bold 53px sans-serif";
  g.fillText("POSTO 6", 1111, 112);
  g.font = "30px sans-serif";
  g.fillText("COPACABANA", 1114, 166);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  k.custom(new T.PlaneGeometry(8.4, 1.225), new T.MeshStandardMaterial({map, roughness: .65}), 0, 3.77, 5.19);
}

// The exterior stays with the city block when actors and furniture unload.
function storefront(k:VenueKit){
  for(const bay of [-3.5,3.5]){
    k.box(ivory,bay,.59,4.7,3.9,1.18,.18);
    k.box(ivory,bay,3.06,4.7,3.9,1.08,.18);
    for(const edge of [-1.72,1.72])k.box(ivory,bay+edge,1.85,4.7,.46,1.36,.18);
  }
  k.box(ivory, 0, 3.21, 4.7, 3.1, .78, .18);
  for (const x of [-3.5, 3.5]) {
    k.box(teal, x, .56, 4.81, 3.87, .98, .06, "paint");
    for(const y of [1.18,2.52])k.box(metal,x,y,4.84,3.02,.065,.13,"metal");
    for(const dx of [-1.48,-.49,.49,1.48])k.box(metal,x+dx,1.85,4.84,.055,1.36,.13,"metal");
    k.custom(new T.PlaneGeometry(2.95,1.32),new T.MeshPhysicalMaterial({
      color:0x86b7b5,transparent:true,opacity:.23,roughness:.18,side:T.DoubleSide,depthWrite:false
    }),x,1.85,4.87);
    for (const dx of [-.97, 0, .97]) {
      for (const y of [1.61, 1.91, 2.21])
        k.part("box", "metal", metal, x + dx, y, 5.00, .92, .055, .20, -.26);
    }
    k.box(stone, x, 1.12, 4.94, 3.20, .11, .33);
  }
  k.box(stone, 0, -.16, 5.22, 3.84, .52, .96);
  for (const x of [-1.55, 1.55])
    k.box(metal, x, 1.43, 4.80, .065, 2.8, .09, "metal");
  k.box(navy, 0, 3.77, 5.02, 8.55, 1.32, .32, "paint");
  fascia(k);
  k.box(stone, 0, 2.99, 5.38, 5.32, .17, 1.55);
  k.box(brass, 0, 3.02, 6.16, 5.32, .055, .04, "metal");
  for (const x of [-1.38, 1.38]) {
    k.box(0xffe6b7, x, 2.89, 5.64, .74, .035, .12, "light");
    k.beam(metal, [x, 3.25, 5.20], [x, 3.08, 5.93], .022);
  }
}

// Dark stone piers and the residents' lobby flank the open police bay.
function podium(k:VenueKit){
  const {left,right,front,back,base}=dopaBlock, width=right-left, mid=(left+right)/2;
  const shops=new FacadePanels(),signs=new FacadePanels();
  k.box(stone,mid,1.55,(back-4.85)/2,width,4.1,-4.85-back);
  k.box(0x847d71,mid,(base+3.56)/2,(back+front)/2,width,base-3.56,front-back);
  k.box(navy,0,3.74,4.89,11,1.32,.15,"paint");
  k.box(brass,0,3.09,4.98,11,.035,.042,"metal");
  for(const [lo,hi,bays] of [[left,-5.5,1],[5.5,right,5]]){
    const n=hi-lo, pitch=n/bays;
    k.box(charcoal,(lo+hi)/2,1.54,0,n,4.1,9.7);
    k.box(0x494541,(lo+hi)/2,3.86,4.91,n,.97,.18);
    for(let i=0;i<bays;i++){
      const x=lo+pitch*(i+.5),lobby=lo<0||i===1;
      if(lobby){
        // Street reflections in bronze framed double doors.
        for(const side of [-1,1]){
          const cx=x+pitch*.21*side;
          shops.panel(cx,.31,4.91,0,1,pitch*.41,2.94,[side<0?.696:.817,.216,.118,.239]);
          k.box(metal,cx,2.68,4.972,pitch*.42,.047,.06,"metal");
          k.box(brass,x+.126*side,1.3,4.99,.055,1.25,.08,"metal");
          k.box(0x413c38,cx,.22,4.97,pitch*.42,.29,.1);
        }
        k.label(lo<0?"PORTARIA":"EDIFÍCIO MAR ALTO",x,3.76,5.014,3.1,.55,"#443f3a","#f1d5a1");
      }else{
        const id=[1,0,3,0,1][i],sign=[1,0,5,0,2][i];
        shops.store(x,.06,4.88,0,1,pitch-.44,3.25,id);
        signs.panel(x,3.4,5.03,0,1,pitch-.43,.89,[(sign%2)*.5,.75-Math.floor(sign/2)*.25,.5,.25]);
        k.box(0x544b41,x,3.31,5.05,pitch-.3,.05,.48,"metal");
      }
    }
    for(let i=0;i<=bays;i++){
      const x=lo+i*pitch+(i===0?.14:i===bays?-.14:0);
      k.box(0x9c8c75,x,2.05,4.99,.38,4.64,.34);
      k.box(0x584f46,x,.28,5,.43,.8,.4);
      k.box(0x70685a,x,3.41,5,.43,.13,.4);
    }
  }
  k.custom(shops.geometry(),new T.MeshStandardMaterial({map:streetTexture("storefront"),roughness:.55}));
  k.custom(signs.geometry(),new T.MeshStandardMaterial({map:shopSignAtlas(),roughness:.72}));
  // The stone landing ends before the mapped avenue footpath.
  k.box(stone,mid,-.16,6.23,width,.46,2.86);
  const g=new T.PlaneGeometry(width,2.86).rotateX(-Math.PI/2),uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width/1.8,uv.getY(i)*2.86/1.8);
  k.custom(g,new T.MeshStandardMaterial({map:sidewalkTexture(),roughness:.8}),mid,.072,6.23);
  storefront(k);
}

export function createDopaBlock(y:number){
  const k=new VenueKit(),rnd=random(624);
  k.group.name="Avenida Atlântica · Edifício Mar Alto / Posto 6";
  const {left,right,front,back,base,storey,floors}=dopaBlock;
  const width=right-left, mid=(left+right)/2, depth=front-back;
  podium(k);
  k.box(0xc2b39c,mid,(dopaRoof+base)/2,(back+front)/2,width,dopaRoof-base,depth);
  const glazing=new FacadePanels(),shutters=new FacadePanels(),walls=new FacadePanels();
  // Recessed apartments behind continuous projecting balcony slabs. Each
  // household has its own blinds, glass and occasional planter.
  const bays=8, pitch=width/bays;
  for(let i=0;i<=floors;i++){
    const h=base+i*storey;
    k.box(sill,mid,h-.07,5.48,width+.18,.38,1.56);
    k.box(0xa5927c,mid,h-.28,5.84,width,.065,.8);
    if(i===floors)break;
    k.box(charcoal,mid,h+1.47,4.828,width-.32,2.62,.08);
    for(let j=0;j<bays;j++){
      const x=left+pitch*(j+.5);
      for(const side of [-1,1]){
        const cx=x+side*pitch*.24;
        glazing.panel(cx,h+.17,4.9,0,1,pitch*.474,2.59,[rnd()<.5?.045:.545,.247,.41,.514]);
        const drop=.11+rnd()**2*2.05;
        shutters.panel(cx,h+2.76-drop,4.985,0,1,pitch*.48,drop,[.575,.827-drop*.14,.35,drop*.14]);
        k.box(0x635f57,cx,h+2.76-drop,5.01,pitch*.48,.045,.087,"metal");
      }
      k.box(0x948875,x,h+1.49,4.95,.05,2.57,.1,"metal");
      k.box(0x4c6262,x,h+.45,6.05,pitch-.23,.56,.055,"glass");
      for(const dx of [-1.25,0,1.25])k.box(metal,x+dx,h+.63,6.09,.048,.96,.06,"metal");
      if(rnd()<.17)k.plant(x+1.4,h+.14,5.62,.97,i*10+j);
    }
    k.box(charcoal,mid,h+1.11,6.09,width,.075,.096,"metal");
  }
  k.custom(glazing.geometry(),new T.MeshStandardMaterial({map:streetTexture("copa"),roughness:.33}));
  k.custom(shutters.geometry(),new T.MeshStandardMaterial({map:streetTexture("flamengo"),roughness:.61}));
  for(const side of [-1,1])walls.panel(mid+side*(width/2+.025),base,(back+front)/2,side,0,depth,storey*floors,[0,0,5,floors]);
  walls.panel(mid,base,back-.025,0,-1,width,storey*floors,[0,0,6,floors]);
  const sides=walls.geometry();
  sides.setAttribute("color",new T.Float32BufferAttribute(new Array(walls.xyz.length).fill(1),3));
  k.custom(sides,facadeMaterial(3));
  for(let j=0;j<=bays;j++)k.box(ivory,left+pitch*j,(base+dopaRoof)/2,5.44,.23,dopaRoof-base,1.37);
  k.box(stone,mid,dopaRoof-.22,5.37,width,.44,1.46);
  return k.finish({...dopaSite,y});
}
