import * as T from "three/webgpu";
import type {PilotState} from "./sandbox-flight";
import {cityOutput} from "./audio-context";
import {aircraftBurst} from "./aircraft-burst";

export type DuelCue="miss"|"hit"|"warning"|"rising"|"urgent"|"incoming"|"damage"|"evade"|"down"|"flare";

// Short synthesized cues on the same effects bus as the turbine. Each sound
// has a fixed lifetime, and the whole group goes silent on an early exit.
function duelAudio(){
  const output=cityOutput(),ctx=output.context,master=ctx.createGain();
  master.gain.value=.64;master.connect(output);
  const sounds=new Map<DuelCue,AudioBuffer>();
  function clip(id:DuelCue,seconds:number,start:number,end:number,volume:number,noise=0){
    const buffer=ctx.createBuffer(1,Math.ceil(seconds*24000),24000),data=buffer.getChannelData(0);
    let phase=0,grain=0;
    for(let i=0;i<data.length;i++){
      const f=i/data.length;
      phase+=(end+(start-end)*(1-f)**4)*Math.PI*2/24000;
      grain=.78*grain+.22*(Math.random()*2-1);
      data[i]=(Math.sin(phase)+grain*noise)*volume*Math.min(1,i/80)*(1-f)**2;
    }
    sounds.set(id,buffer);
  }
  // A short, dry noise transient over a muted thump. A pitched sweep
  // here was easy to confuse with the alarm.
  for(const id of ["miss","hit"] as const){
    const buffer=ctx.createBuffer(1,2880,24000),data=buffer.getChannelData(0);
    let bass=0,mid=0;
    for(let i=0;i<data.length;i++){
      const t=i/24000,grain=Math.random()*2-1;
      mid+=.5*(grain-mid);bass+=.09*(mid-bass);
      const snap=(mid-bass)*.46*Math.exp(-t*92);
      const body=(bass*.55+.12*Math.sin(t*640))*Math.exp(-t*32);
      const tick=t>.036?mid*.13*Math.exp((.036-t)*132):0;
      data[i]=(snap+body+tick)*Math.min(1,i/5)*(id==="hit"?1.15:1);
    }
    sounds.set(id,buffer);
  }
  clip("warning",.16,515,515,.155);
  clip("rising",.15,690,690,.16);
  clip("urgent",.15,930,930,.17);
  clip("flare",.54,164,48,.12,4.6);
  clip("incoming",.42,320,130,.095,2.7);
  clip("evade",.23,145,260,.08);
  clip("damage",.4,178,45,.21,4);
  clip("down",.86,125,36,.28,5);
  const sound=document.getElementById("sound");
  return {
    play(id:DuelCue){
      if(document.hidden||sound?.getAttribute("aria-pressed")==="false")return;
      const src=ctx.createBufferSource();
      src.buffer=sounds.get(id)!;src.connect(master);src.start();
    },
    dispose(){master.disconnect();}
  };
}

// A single camera-facing batch for the flashes, tracers and sparks.
// These are purely visual. The game resolves only the current rival and player.
export function duelEffects(parent:T.Object3D,camera:T.PerspectiveCamera){
  const audio=duelAudio(),geometry=new T.BufferGeometry();
  const canvas=document.createElement("canvas");canvas.width=canvas.height=64;
  const ctx=canvas.getContext("2d")!,gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,"#fff");gradient.addColorStop(.16,"#fffffff0");
  gradient.addColorStop(.52,"#ffffff52");gradient.addColorStop(1,"#ffffff00");
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const atlas=new T.CanvasTexture(canvas);
  const limit=160,indices=[],uv=[];
  for(let i=0;i<4*limit;i+=4){
    indices.push(i,i+1,i+2,i,i+2,i+3);uv.push(0,0,1,0,1,1,0,1);
  }
  const xyz=new T.BufferAttribute(new Float32Array(limit*12),3).setUsage(T.DynamicDrawUsage);
  const rgb=new T.BufferAttribute(new Float32Array(limit*12),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",xyz);geometry.setAttribute("color",rgb);
  geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({
    map:atlas,toneMapped:false,vertexColors:true,transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,fog:false,blending:T.AdditiveBlending,
  }));
  mesh.name="Arara · tracers";mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=4;
  parent.add(mesh);
  const dart=new T.Mesh(new T.CapsuleGeometry(.14,1.06,2,8),new T.MeshBasicMaterial({vertexColors:true}));
  const surface=dart.geometry.getAttribute("position"),shades:number[]=[];
  for(let i=0;i<surface.count;i++){
    const height=surface.getY(i),light=.58+surface.getZ(i)*2;
    const tint=new T.Color(height>.535?0xef5721:height<-.535?0x393432:0xf5f4e9);
    shades.push(tint.r*light,tint.g*light,tint.b*light);
  }
  dart.geometry.setAttribute("color",new T.Float32BufferAttribute(shades,3));
  dart.name="Arara · incoming missile";dart.visible=false;parent.add(dart);
  const smoke=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:atlas,color:0xf2e7d5,transparent:true,opacity:.27,depthWrite:false,toneMapped:false,
  }),36+14*6);
  smoke.frustumCulled=false;smoke.visible=false;smoke.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(smoke);
  const puff=new T.Object3D(),up=new T.Vector3(0,1,0),tangent=new T.Vector3();
  const x=new T.Vector3(),y=new T.Vector3(),normal=new T.Vector3();
  const from=new T.Vector3(),to=new T.Vector3(),head=new T.Vector3(),tail=new T.Vector3(),axis=new T.Vector3();
  const red=new T.Color(0xff3e14),gold=new T.Color(0xffa42f),white=new T.Color(0xfff2cd);
  let n=0;
  function ribbon(a:T.Vector3,b:T.Vector3,width:number,color:T.Color,intensity=1){
    if(n>=limit*4)return;
    axis.subVectors(b,a).cross(normal).normalize().multiplyScalar(width);
    xyz.setXYZ(n,a.x+axis.x,a.y+axis.y,a.z+axis.z);
    xyz.setXYZ(n+1,b.x+axis.x,b.y+axis.y,b.z+axis.z);
    xyz.setXYZ(n+2,b.x-axis.x,b.y-axis.y,b.z-axis.z);
    xyz.setXYZ(n+3,a.x-axis.x,a.y-axis.y,a.z-axis.z);
    for(let j=0;j<4;j++)rgb.setXYZ(n++,color.r*intensity,color.g*intensity,color.b*intensity);
  }
  function glow(p:T.Vector3,size:number,color:T.Color,strength:number){
    ribbon(tail.copy(p).addScaledVector(y,size),head.copy(p).addScaledVector(y,-size),size,color,strength);
  }
  // Only a few pulses can coexist at the fixed firing cadence.
  const pulses=Array.from({length:7},()=>({time:-10,incoming:false,hit:false}));
  let next=0,blast:ReturnType<typeof aircraftBurst>|undefined,exploded=-10;
  let hurt=-10,scored=-10,evaded=-10,flare=-10,interrupted=0,previous=0;
  function update(time:number,s:PilotState,rival:T.Vector3,cues:DuelCue[],flightTime:number,missile:number){
    for(const cue of cues){
      audio.play(cue);
      if(cue==="damage")hurt=time;
      if(cue==="evade")evaded=time;
      if(cue==="flare"){flare=time;interrupted=previous;}
      if(cue==="down"){
        exploded=time;
        const at=rival.clone();
        blast=aircraftBurst(parent,at,at.clone().setY(at.y-140),4,6,false,[],true);
      }
      if(cue==="hit"||cue==="miss"||cue==="incoming"){
        if(cue==="hit")scored=time;
        const p=pulses[next++%pulses.length];
        p.time=time;p.incoming=cue==="incoming";p.hit=cue==="hit";
      }
    }
    if(blast){
      const t=(time-exploded)*4.2;
      if(t>=4.65){blast.dispose();blast=undefined;}
      else blast.update(t,camera);
    }
    n=0;
    x.set(1,0,0).applyQuaternion(camera.quaternion);
    y.set(0,1,0).applyQuaternion(camera.quaternion);
    normal.set(0,0,1).applyQuaternion(camera.quaternion);
    const p=s.position,sin=Math.sin(s.heading),cos=Math.cos(s.heading);
    for(const pulse of pulses){
      const incoming=pulse.incoming,age=time-pulse.time;
      if(age>(incoming?flightTime:.22))continue;
      const color=incoming?red:gold;
      for(const side of [-1,1]){
        const t=age/(incoming?flightTime:.22);
        const span=side*3.05*Math.cos(s.bank);
        from.set(p.x+cos*span+sin*.76,p.y+1.64+side*3.05*Math.sin(s.bank),p.z+sin*span-cos*.76);
        if(incoming||pulse.hit){to.copy(rival);to.y+=1.55;}
        else to.set(p.x+sin*250,p.y+2+s.climb*2,p.z-cos*250);
        if(incoming){
          from.addScaledVector(x,side*(.5+t)*2);
          to.addScaledVector(x,side*6);
        }
        for(let i=0;i<3;i++){
          const f=(incoming?1-t:t)+(incoming?1:-1)*(i*.086+side*.012);
          if(f<0||f>1)continue;
          const curve=incoming?side*12:side*.18*i;
          head.lerpVectors(from,to,f).addScaledVector(x,curve*Math.sin(Math.PI*f));
          const back=T.MathUtils.clamp(f+(incoming?.032:-.023),0,1);
          tail.lerpVectors(from,to,back).addScaledVector(x,curve*Math.sin(Math.PI*back));
          const size=.025+.0026*camera.position.distanceTo(head);
          ribbon(tail,head,size*(incoming?2:1.5),color,2.8);
          ribbon(tail,head,size*.5,white,1.6);
        }
        if(!incoming&&age<.045){
          const k=1-age/.045;
          glow(from,.58*k,gold,2.9);
          glow(from,.25*k,white,3);
        }
      }
    }
    // A clock-driven near miss that curls away on an X press. Use the same
    // view-relative path to draw the smoke even when animation frames drop.
    const elapsed=time-flare,deflected=elapsed<.62&&interrupted>0;
    previous=missile;
    dart.visible=missile>0||deflected;
    smoke.count=0;puff.quaternion.copy(camera.quaternion);
    if(dart.visible){
      const t=deflected?interrupted:missile;
      const slip=deflected?elapsed:0;
      const path=(v:T.Vector3,f:number,d:number)=>v.copy(p).addScaledVector(y,2.1+Math.sin(6*f)*.85-2.6*f+d*8)
        .addScaledVector(x,(1-f)*8.5+1.2*Math.sin(8*f)+d*26)
        .addScaledVector(normal,7.3-f*5.2-d*3);
      path(dart.position,t,slip);
      path(from,t-.012,slip>0?slip-.023:0);
      tangent.subVectors(dart.position,from).normalize();
      dart.quaternion.setFromUnitVectors(up,tangent);
      from.copy(dart.position).addScaledVector(tangent,-.7);
      glow(from,.87,red,4);glow(from,.34,white,3.4);
      to.copy(from).addScaledVector(tangent,-1.7);
      ribbon(from,to,.28,gold,3.3);
      for(let i=0;i<36;i++){
        const f=i/36;
        puff.position.copy(dart.position).addScaledVector(tangent,-.77-f*7)
          .addScaledVector(x,.28*f*Math.cos(i*3.1+t*7)).addScaledVector(y,f*(.21*Math.sin(i*8.3+t*9)-1.5*f));
        puff.scale.setScalar(.4+f*1.5);
        puff.updateMatrix();smoke.setMatrixAt(smoke.count++,puff.matrix);
      }
    }
    if(elapsed<1.3){
      for(let i=0;i<14;i++){
        const f=(elapsed-(i%5)*.018)/1.3;
        if(f<0)continue;
        const place=(v:T.Vector3,t:number)=>{
          const spread=t*(1.8-.8*t);
          return v.copy(p).addScaledVector(normal,2+3*t)
            .addScaledVector(x,(i%2?-1:1)*(1.85+(9+Math.sin(i*7.5)*2)*spread))
            .addScaledVector(y,1.2+(i*1.03-5.5)*spread-5*t*t);
        };
        place(from,f);place(to,Math.max(0,f-.17));
        ribbon(from,to,.11,gold,2.3*(1-f));
        glow(from,.41,gold,3.6*(1-f));glow(from,.16,white,3*(1-f));
        for(let j=1;j<=6&&f>.021*j;j++){
          place(puff.position,f-.021*j);
          puff.scale.setScalar(.12+.075*j);puff.updateMatrix();smoke.setMatrixAt(smoke.count++,puff.matrix);
        }
      }
    }
    smoke.visible=smoke.count>0;
    if(smoke.visible)smoke.instanceMatrix.needsUpdate=true;
    if(time-scored<.12){
      to.copy(rival);to.y+=1.55;
      glow(to,8*(1-(time-scored)/.12),gold,2.7);
    }
    if(time-hurt<.4){
      const f=(time-hurt)/.4;
      from.copy(p).addScaledVector(y,2.45).addScaledVector(normal,4.3);
      for(let i=0;i<14;i++){
        const a=i*2.4;
        to.copy(from).addScaledVector(x,Math.cos(a)*7).addScaledVector(y,Math.sin(a)*4);
        ribbon(head.lerpVectors(from,to,f),tail.lerpVectors(from,to,Math.max(0,f-.34)),.22,gold,3*(1-f));
      }
    }
    mesh.visible=n>0;geometry.setDrawRange(0,n/4*6);
    if(n)xyz.needsUpdate=rgb.needsUpdate=true;
    return {damage:time-hurt<.44,score:time-scored<.23,evade:time-evaded<.42,flare:elapsed<1.3};
  }
  return {update,dispose(){
    blast?.dispose();audio.dispose();mesh.removeFromParent();geometry.dispose();mesh.material.dispose();atlas.dispose();
    dart.removeFromParent();dart.geometry.dispose();dart.material.dispose();
    smoke.removeFromParent();smoke.dispose();smoke.geometry.dispose();smoke.material.dispose();
  }};
}
