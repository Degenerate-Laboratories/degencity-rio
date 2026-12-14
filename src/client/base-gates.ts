import * as T from "three/webgpu";
import {random,VenueKit} from "../world/venue-kit";
import type {Stand} from "../world/aircraft-stands";
import {perimeter} from "../world/base-zones";

const {west,east,north,south,entry}=perimeter,opening=8;
const ink=0x20292d,metal=0x798185,ivory=0xe0d9c9,amber=0xffbc36;

// Painted Portuguese signs belong to the world. Control prompts use the HUD.
function panelSkin(gate:boolean,coral:boolean){
  const canvas=document.createElement("canvas");
  canvas.width=gate?1024:512;canvas.height=384;
  const c=canvas.getContext("2d")!,w=canvas.width;
  if(gate){
    const slat=c.createLinearGradient(0,0,0,384);
    slat.addColorStop(0,coral?"#3e6579":"#637e66");
    slat.addColorStop(1,coral?"#152e3d":"#21362b");
    c.fillStyle=slat;c.fillRect(0,0,w,384);
    for(let i=0;i<w;i+=22){
      c.fillStyle="#12191d99";c.fillRect(i,0,4,384);
      c.fillStyle="#ffffff35";c.fillRect(i+4,0,3,384);
    }
    for(const y of [35,305]){
      c.fillStyle="#161c1f";c.fillRect(0,y,w,44);
      c.fillStyle="#ffc243";
      for(let x=-75;x<w;x+=86){
        c.beginPath();c.moveTo(x,y);c.lineTo(x+39,y);c.lineTo(x+85,y+44);
        c.lineTo(x+46,y+44);c.fill();
      }
    }
    c.fillStyle="#131b1e";c.fillRect(508,0,8,384);
  }else{
    c.clearRect(0,0,w,384);
    for(const angle of [-1,1]){
      c.beginPath();
      for(let x=-384;x<w+384;x+=27){c.moveTo(x,0);c.lineTo(x+angle*312,384);}
      c.strokeStyle="#303737";c.lineWidth=3.4;c.stroke();
      c.strokeStyle="#aeb4b1";c.lineWidth=1.6;c.stroke();
    }
  }
  const sign=(x:number,label:string,width:number,height:number)=>{
    const y=193-height/2;
    c.fillStyle="#12191d";c.fillRect(x-width/2-6,y-6,width+12,height+12);
    c.fillStyle="#f1e4c8";c.fillRect(x-width/2,y,width,height);
    c.fillStyle="#9c251b";c.fillRect(x-width/2+4,y+4,width-8,height-8);
    c.fillStyle="#fffbea";c.textAlign="center";c.textBaseline="middle";
    c.font="900 "+Math.round(height*.57)+"px Arial, sans-serif";
    c.fillText(label,x,195,width-24);
    for(const dx of [-1,1])for(const dy of [-1,1]){
      c.fillStyle="#533e36";c.fillRect(x+dx*(width/2-10)-2,191+dy*(height/2-10),4,4);
    }
  };
  if(gate){sign(256,"PARE",238,112);sign(768,"ACESSO RESTRITO",402,86);}
  else sign(256,"NÃO ENTRE",148,48);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

function approach(k:VenueKit,level:(x:number,z:number)=>number){
  // One continuous strip from the public arrival to the original apron slab.
  const start=west-31,end=-14,length=end-start,width=7.86;
  const road=new T.PlaneGeometry(length,width,length,6).rotateX(-Math.PI/2);
  const pos=road.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+(end+start)/2,z=pos.getZ(i)+entry;
    pos.setXYZ(i,x,level(x,z)+.055,z);
  }
  road.computeVertexNormals();
  const canvas=document.createElement("canvas");
  canvas.width=1664;canvas.height=256;
  const c=canvas.getContext("2d")!,rnd=random(314),im=c.createImageData(canvas.width,canvas.height);
  for(let i=0;i<im.data.length;i+=4){
    const a=73+Math.floor(rnd()*35);
    im.data[i]=a;im.data[i+1]=a+1;im.data[i+2]=a+2;im.data[i+3]=255;
  }
  c.putImageData(im,0,0);
  c.translate(0,canvas.height/2);c.scale(canvas.width/length,canvas.height/width);
  for(const side of [-1,1]){
    c.fillStyle="#f7d454";c.fillRect(0,side*3.62-.09,length,.18);
    c.fillStyle="#c9c3af";c.fillRect(0,side*3.85-.07,length,.14);
    c.fillStyle="#11101026";
    for(let i=0;i<85;i++)c.fillRect(rnd()*length,side*(.65+rnd()*.58),rnd()*10,.07);
  }
  c.fillStyle="#dedbcb";
  for(let i=0;i<length;i+=4)if(i<21||i>32)c.fillRect(i,0,2.12,.15);
  c.fillRect(west-start-3,-3.46,.44,6.92);
  c.translate(west-start-5.35,0);c.rotate(Math.PI/2);
  c.textBaseline="middle";c.textAlign="center";c.font="900 2.1px Arial, sans-serif";
  c.fillText("PARE",0,0,5.8);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  k.custom(road,new T.MeshStandardMaterial({map,roughness:.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
}

export function baseGates(site:Stand,ground:(x:number,z:number)=>number){
  const k=new VenueKit(),coral=site.kind==="coral",paint=coral?0x254e68:0x435d49;
  const accent=coral?0xf68030:0xe7bd48;
  const level=(x:number,z:number)=>ground(site.x+x,site.z+z)-site.y;
  const floor=level(west,entry);
  k.group.name=site.name+" · perimeter";
  approach(k,level);

  // Twin booths with continuous wraparound glazing under a ribbed canopy.
  for(const side of [-1,1]){
    const x=west+1.125,z=entry+side*6.7,y=level(x,z);
    k.wall(0x8d8980,x,y+.04,z,4.75,.65,5.4);
    k.box(ivory,x,y+.82,z,4.39,1.07,5.02);
    k.box(paint,x,y+.66,z,4.43,.26,5.06,"paint");
    k.box(ink,x,y+1.4,z,4.58,.12,5.23,"metal");
    k.box(0x325464,x,y+2.17,z,4.29,1.45,4.98,"glass");
    for(const s of [-1,1]){
      k.box(paint,x+s*2.14,y+1.76,z+s*2.48,.2,2.97,.24,"paint");
      for(let j=0;j<5;j++){
        k.box(ink,x+s*2.15,y+2.16,z-2.46+j*1.23,.13,1.51,.08,"metal");
        k.box(ink,x-2.14+j*1.07,y+2.16,z+s*2.49,.08,1.51,.11,"metal");
      }
      k.box(metal,x+s*2.16,y+2.6,z,.14,.06,5,"metal");
      k.box(metal,x,y+2.6,z+s*2.48,4.4,.06,.15,"metal");
    }
    k.box(paint,x,y+3.02,z,4.56,.36,5.11,"paint");
    k.box(ink,x,y+3.21,z,5.49,.14,5.7,"metal");
    k.box(ivory,x,y+3.33,z,5.52,.17,5.74);
    for(let i=-6;i<=6;i++)k.box(0xbabbb8,x,y+3.44,z+i*.45,5.38,.06,.06,"metal");
    k.box(paint,x+2.21,y+1.56,z, .16,2.42,1.03,"paint");
    k.box(ink,x+2.3,y+1.98,z,.05,.67,.8,"glass");
    k.box(metal,x+2.35,y+1.44,z+.3,.12,.07,.22,"metal");
    k.box(ink,x-2.38,y+3.06,z,.1,.13,2.31,"metal");
    k.box(0xffefc1,x-2.44,y+3.05,z,.06,.08,2.18,"light");
    k.box(ink,x,y+3.6,z,.5,.36,.5,"metal");
    const dz=entry+side*4.29;
    k.box(paint,west,floor+2.4,dz,.53,4.95,.51,"paint");
    for(let i=0;i<7;i++)k.box(i%2?ink:amber,west,floor+.34+i*.24,dz,.56,.24,.54,"paint");
  }
  k.box(paint,west,floor+4.87,entry,.7,1.24,10.58,"paint");
  k.box(ink,west,floor+5.55,entry,1.18,.15,10.94,"metal");
  k.box(accent,west-.36,floor+4.36,entry,.05,.11,10.5,"paint");
  k.label("BASE AÉREA    /    "+(coral?"CORAL     23":"BRISA     06"),west-.363,floor+4.94,entry,10.42,.96,
    coral?"#173851":"#1b3e32","#fff4cf",true).rotation.y=-Math.PI/2;
  for(let i=-2;i<=2;i++)k.box(0xffefc1,west,floor+4.22,entry+1.8*i,.4,.1,.81,"light");
  const beacon=new T.MeshBasicMaterial({color:0xffbd30,toneMapped:false});
  for(const side of [-1,1])k.custom(new T.CylinderGeometry(.145,.18,.36,10),beacon,west+1.125,
    level(west+1.125,entry+side*6.7)+3.95,entry+side*6.7);

  // Panels use the same endpoints for the collision test and the hinged frame.
  type Panel={x:number;y:number;z:number;length:number;yaw:number;vertical:boolean;
    elapsed:number;bars:{id:number;matrix:T.Matrix4}[]};
  const panels:Panel[]=[];
  function span(vertical:boolean,line:number,lo:number,hi:number,yaw:number,sections=Math.ceil((hi-lo)/5)){
    const length=(hi-lo)/sections;
    for(let i=0;i<sections;i++){
      const mid=lo+(i+.5)*length,x=vertical?line:mid,z=vertical?mid:line;
      panels.push({x,y:level(x,z),z,length,yaw,vertical,elapsed:-1,bars:[]});
    }
  }
  span(true,west,entry-opening/2,entry+opening/2,-Math.PI/2,1);
  span(true,west,north,entry-9.4,-Math.PI/2);
  span(true,west,entry+9.4,south,-Math.PI/2);
  span(true,east,north,south,Math.PI/2);
  span(false,north,west,east,Math.PI);
  span(false,south,west,east,0);
  const booth=k.finish({...site,yaw:0});
  const wire=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({
    map:panelSkin(false,coral),side:T.DoubleSide,alphaTest:.36,roughness:.68}),panels.length-1);
  const gate=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({
    map:panelSkin(true,coral),side:T.DoubleSide,roughness:.69}),1);
  const bars=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.67,metalness:.27}),panels.length*7);
  for(const mesh of [wire,gate,bars]){mesh.frustumCulled=false;booth.group.add(mesh);}
  const pivot=new T.Object3D(),local=new T.Object3D(),matrix=new T.Matrix4();
  function pose(panel:Panel,index:number){
    const {x,y,z,length,yaw,elapsed}=panel,door=index===0,h=door?3.32:2.74;
    const f=T.MathUtils.clamp(elapsed/.46,0,1);
    const fold=1-(1-f)**3-.14*Math.sin(f*Math.PI*3)**2*(1-f);
    pivot.position.set(x,y+fold*.11,z);
    pivot.rotation.set(-fold*Math.PI*.5,yaw,0,"YXZ");pivot.updateMatrix();
    local.position.set(0,h/2,0);local.rotation.set(0,0,0);local.scale.set(length,h,1);local.updateMatrix();
    (door?gate:wire).setMatrixAt(door?0:index-1,matrix.multiplyMatrices(pivot.matrix,local.matrix));
    for(const b of panel.bars)bars.setMatrixAt(b.id,matrix.multiplyMatrices(pivot.matrix,b.matrix));
    bars.instanceMatrix.needsUpdate=true;(door?gate:wire).instanceMatrix.needsUpdate=true;
  }
  let parts=0;
  panels.forEach((p,i)=>{
    const door=i===0,h=door?3.32:2.74;
    function bar(color:number,x:number,y:number,w:number,height:number,d:number){
      local.position.set(x,y,0);local.scale.set(w,height,d);local.updateMatrix();
      p.bars.push({id:parts,matrix:local.matrix.clone()});bars.setColorAt(parts++,new T.Color(color));
    }
    for(const side of [-1,1])bar(ink,side*(p.length/2-.035),h*.5,.074,h+.2,.15);
    bar(ink,0,h,p.length,.13,.15);bar(metal,0,h-.24,p.length,.054,.08);
    bar(ink,0,.08,p.length,.33,.16);
    if(door)bar(ink,0,h/2,.12,h,.17);
    else bar(metal,0,h+.17,p.length,.026,.034);
    pose(p,i);
  });
  bars.count=parts;
  let clock=0;
  function contact(x:number,z:number,r:number,ram:boolean){
    x-=site.x;z-=site.z;
    if(x<west-r-1.25||x>east+r+.1||z<north-r-.1||z>south+r+.1)return false;
    if(booth.blocks(x+site.x,z+site.z,r))return !ram;
    let nearest:Panel|undefined,distance=Infinity;
    for(const p of panels){
      if(p.elapsed>=0)continue;
      const dx=Math.abs(x-p.x),dz=Math.abs(z-p.z);
      if((p.vertical?dx:dz)>r+.09||(p.vertical?dz:dx)>r+p.length/2)continue;
      if(!ram)return true;
      const d=dx*dx+dz*dz;
      if(d<distance){distance=d;nearest=p;}
    }
    if(!nearest)return false;
    nearest.elapsed=0;return true;
  }
  return {group:booth.group,
    blocks:(x:number,z:number,r:number)=>contact(x,z,r,false),
    ram:(x:number,z:number,r:number)=>contact(x,z,r,true),
    update(dt:number,alert:boolean){
      clock+=dt;
      beacon.color.setHex(alert?(Math.sin(clock*10)>0?0xff391c:0x7e1714):0xffbc26);
      for(let i=0;i<panels.length;i++){
        const p=panels[i];if(p.elapsed<0||p.elapsed>=.46)continue;
        p.elapsed+=dt;pose(p,i);
      }
    },
    dispose(){
      for(const mesh of [wire,gate,bars]){
        mesh.removeFromParent();mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();mesh.dispose();
      }
      booth.dispose();
    }
  };
}
