// The small, inspectable props use the same scale as the player. They are built only by an approaching camera.
import * as T from "three/webgpu";
import { CastPerson } from "../client/cast-person";
import type { BodyType } from "../world/traffic-fleet";
import { trafficModel } from "../world/traffic-model";
import type { CampaignContext, Place } from "./types";

export type Exhibit = { root: T.Group; dispose(): void };
export function exhibit() {
  const root = new T.Group(), geometries: T.BufferGeometry[] = [], materials: T.Material[] = [], textures: T.Texture[] = [], actors: CastPerson[] = [];
  const coats = new Map<number,T.MeshStandardMaterial>();
  let disposed = false;
  function mesh(geometry:T.BufferGeometry,color:number,x:number,y:number,z:number) {
    let material = coats.get(color);
    if (!material) { material = new T.MeshStandardMaterial({color, roughness:.78}); coats.set(color,material); materials.push(material); }
    const object = new T.Mesh(geometry,material); object.position.set(x,y,z); object.castShadow=object.receiveShadow=true;
    geometries.push(geometry); root.add(object); return object;
  }
  const box=(color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>mesh(new T.BoxGeometry(w,h,d),color,x,y,z);
  const cylinder=(color:number,x:number,y:number,z:number,top:number,bottom:number,h:number)=>mesh(new T.CylinderGeometry(top,bottom,h,20),color,x,y,z);
  const oval=(color:number,x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const o=mesh(new T.SphereGeometry(1,16,10),color,x,y,z);o.scale.set(w,h,d);return o;
  };
  function panel(x:number,y:number,z:number,w:number,h:number,paint:(ctx:CanvasRenderingContext2D,width:number,height:number)=>void){
    const paper=document.createElement("canvas");paper.width=384;paper.height=Math.max(64,Math.min(512,Math.round(384*h/w)));
    paint(paper.getContext("2d")!,paper.width,paper.height);
    const map=new T.CanvasTexture(paper);map.colorSpace=T.SRGBColorSpace;textures.push(map);
    const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide, toneMapped:false});materials.push(mat);
    const geo=new T.PlaneGeometry(w,h);geometries.push(geo);const p=new T.Mesh(geo,mat);p.position.set(x,y,z);root.add(p);return p;
  }
  function picture(x:number,y:number,z:number,w:number,h:number,url:string){
    const map=new T.TextureLoader().load(url);map.colorSpace=T.SRGBColorSpace;textures.push(map);
    const mat=new T.MeshBasicMaterial({map,toneMapped:false});materials.push(mat);
    const geo=new T.PlaneGeometry(w,h);geometries.push(geo);const p=new T.Mesh(geo,mat);p.position.set(x,y,z);root.add(p);
  }
  function sign(x:number,y:number,z:number,w:number,h:number,words:string,bg:string,ink:string){
    return panel(x,y,z,w,h,(ctx,width,height)=>{
      ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);ctx.fillStyle=ink;ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.font='bold '+Math.min(height*.59,width/(words.length*.62))+'px sans-serif';ctx.fillText(words,width/2,height*.52);
    });
  }
  function actor(id:string,x:number,z:number,yaw:number){
    const p=new CastPerson(id,"campaign",root,13+actors.length*9);
    p.face=true;
    p.root.position.set(x,0,z);p.root.rotation.y=yaw;actors.push(p);return p;
  }
  function vehicle(kind:BodyType,color:number) {
    const group=new T.Group();root.add(group);
    void trafficModel(kind).then(parts=>{
      if(disposed)return;
      for(const part of parts){
        const mat=part.role==="coachwork"?part.material.clone():part.material;
        if(mat!==part.material){(mat as T.MeshStandardMaterial).color.setHex(color);materials.push(mat);}
        const piece=new T.Mesh(part.geometry,mat);
        piece.applyMatrix4(part.local);piece.castShadow=piece.receiveShadow=true;group.add(piece);
      }
    }).catch(()=>{}); // The encounter marker and interactions remain available during a failed vehicle fetch.
    return group;
  }
  function dispose(){disposed=true;for(const p of actors)p.dispose();root.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}
  return {root,mesh,box,cylinder,oval,panel,picture,sign,actor,vehicle,dispose};
}

export type ExhibitSlot = {
  at: Place; build:()=>Exhibit; yaw?: number; show?:(ctx:CampaignContext)=>boolean; height?:(ctx:CampaignContext)=>number;
};
export function exhibitStreet(slots: ExhibitSlot[]) {
  const built=new Map<ExhibitSlot,Exhibit>();let refresh=0;
  return {
    update(ctx:CampaignContext,dt:number){
      refresh-=dt;if(refresh>0)return;refresh=.25;
      for(const slot of slots){
        const d=Math.hypot(ctx.player.x-slot.at.x,ctx.player.z-slot.at.z);
        let prop=built.get(slot);
        const show=d<100&&(slot.show?.(ctx)??true);
        if(show){
          if(!prop){prop=slot.build();built.set(slot,prop);ctx.scene.add(prop.root);prop.root.name=slot.at.name;prop.root.rotation.y=slot.yaw??0;}
          prop.root.position.set(slot.at.x,slot.height?.(ctx)??ctx.ground(slot.at.x,slot.at.z),slot.at.z);prop.root.visible=true;
        }else if(prop){if(d>160){prop.dispose();built.delete(slot);}else prop.root.visible=false;}
      }
    },
    dispose(){for(const p of built.values())p.dispose();built.clear();}
  };
}
