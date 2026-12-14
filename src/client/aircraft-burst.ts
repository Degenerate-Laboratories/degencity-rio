import * as T from "three/webgpu";
import {burstTexture} from "./burst-texture";
import {random} from "../world/venue-kit";

type Pulse={at:number;point:T.Vector3;dir:T.Vector3;scale:number};
const {clamp,smoothstep}=T.MathUtils;

// Camera-facing quads with independent RGBA and atlas cells. Use normal
// blending for the opaque core and soot. Additive only for scattered light.
function sheets(parent:T.Group,map:T.Texture,limit:number,additive=false){
  const geometry=new T.BufferGeometry();
  function attribute(name:string,width:number){
    const attr=new T.BufferAttribute(new Float32Array(4*limit*width),width).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,attr);
    return attr;
  }
  const position=attribute("position",3),uv=attribute("uv",2),color=attribute("color",4);
  const indices=[];
  for(let i=0;i<4*limit;i+=4)indices.push(i,i+1,i+2,i,i+2,i+3);
  geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,vertexColors:true,
    toneMapped:false,fog:false,blending:additive?T.AdditiveBlending:T.NormalBlending});
  const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=additive?4:3;
  parent.add(mesh);
  const inverse=new T.Quaternion(),p=new T.Vector3();
  let count=0,eyeZ=Infinity,pitch=0;
  return {
    begin(camera?:T.Camera){
      if(camera)mesh.quaternion.copy(camera.quaternion);
      inverse.copy(mesh.quaternion).invert();count=0;
      p.set(0,1,0).applyQuaternion(inverse);
      pitch=Math.atan2(p.z,p.y);
      if(camera)eyeZ=p.subVectors(camera.position,parent.position).applyQuaternion(inverse).z;
    },
    put(center:T.Vector3,cell:number,width:number,height:number,roll:number,r:number,g:number,b:number,opacity:number,clearance?:number){
      if(opacity<.003||width<=0||height<=0)return;
      const {x,y,z}=p.copy(center).applyQuaternion(inverse);
      // Dissipate any cloud that rolls into the retreating camera.
      opacity*=smoothstep(eyeZ-z,1,Math.max(2,width*1.6));
      if(opacity<.003)return;
      const c=Math.cos(roll),s=Math.sin(roll);
      // At street height lean the cloud towards the pavement. An upright
      // billboard would intersect it in a sharp horizontal line.
      const lean=clearance===undefined?0:clamp(Math.acos(Math.min(1,clearance/(.46*Math.max(width,height))))-pitch,0,1.36);
      const up=Math.cos(lean),back=Math.sin(lean);
      for(let i=0;i<4;i++){
        const u=i===1||i===2?1:0,v=i>=2?1:0;
        const dx=(u-.5)*width,dy=(v-.5)*height;
        const high=dx*s+dy*c;
        position.setXYZ(count,x+dx*c-dy*s,y+high*up,z-high*back);
        uv.setXY(count,.5*((cell&1)+.01+.98*u),.5*((cell>>1)+.01+.98*v));
        color.setXYZW(count++,r,g,b,opacity);
      }
    },
    draw(){
      mesh.visible=count>0;geometry.setDrawRange(0,count/4*6);
      if(count)position.needsUpdate=uv.needsUpdate=color.needsUpdate=true;
    },
    dispose(){mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();}
  };
}

/** One crash on the flight clock. Three draws, independent of lot size.
 * No temporary lights, which would recompile the surrounding city's materials. */
export function aircraftBurst(parent:T.Object3D,hit:T.Vector3,center:T.Vector3,radius:number,height:number,liner:boolean,pulses:readonly Pulse[]=[],airborne=false){
  const size=liner?1.1:.95,span=clamp(radius,3,50),dustSize=clamp(span*.48+height*.07,6,18);
  const root=new T.Group();root.name="Aircraft impact";root.position.copy(hit);parent.add(root);
  const ground=center.clone().sub(hit),outward=new T.Vector3(0,0,1);
  const point=new T.Vector3(),velocity=new T.Vector3(),cameraInverse=new T.Quaternion();
  const pose=new T.Object3D(),color=new T.Color();
  const map=burstTexture();
  // Taper and buckle a thin strip so each flip catches on a different facet.
  const strip=new T.BoxGeometry(1,1,1,1,1,2),vertices=strip.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    vertices.setXYZ(i,x*(.84+z*.54),y+Math.abs(z)*2.8+x*.65,z-x*.24);
  }
  strip.computeVertexNormals();
  const panels=new T.InstancedMesh(strip,new T.MeshStandardMaterial({roughness:.56,metalness:.18}),32);
  panels.frustumCulled=false;panels.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(panels);
  const rnd=random((hit.x*17+hit.y*29+hit.z*71)|0);
  // Keep each lobe's shape and trajectory stable through dropped frames.
  function seeds(count:number){
    return Array.from({length:count},(_,i)=>{
      const azimuth=i*2.4+rnd()*.43;
      return {dx:Math.cos(azimuth),dz:Math.sin(azimuth),a:rnd(),b:rnd(),c:rnd(),d:rnd()};
    });
  }
  const billows=seeds(28),flames=seeds(26),dust=seeds(110),sparks=seeds(140),chips=seeds(panels.count);
  const trails=8,knots=14,rims=8;
  const waves=pulses.map(({at,point,dir,scale})=>({
    at,origin:point.clone().sub(hit),dir,scale,lobes:seeds(5),cinders:seeds(14)
  }));
  // Each lobe contributes one illuminated curl and a larger trailing puff.
  const clouds=sheets(root,map,rims+billows.length+flames.length+dust.length*2+trails*knots+waves.length*10);
  const glow=sheets(root,map,2+sparks.length+trails+waves.length*16,true);
  const flash=2,streak=3,soot=0,fire=1;

  // Each cue follows the motion of a specific wall, so a passing camera sees
  // silhouettes peel away from the façade, then curl upward into the smoke.
  function ripple(time:number){
    for(const {at,origin,dir,scale,lobes,cinders} of waves){
      const age=time-at;
      if(age<=0||age>2.62)continue;
      const roll=1-Math.exp(-age*6),distance=scale*roll;
      const heat=1-smoothstep(age,.11,1.06);
      point.copy(origin).addScaledVector(dir,distance*.68+.45);
      const flashWidth=scale*(1.4+roll*1.85);
      glow.put(point,flash,flashWidth,flashWidth*.84,0,1,.36,.074,.36*heat);
      glow.put(point,streak,scale*(2+roll),scale*.45,0,1,.75,.34,.72*(1-smoothstep(age,.025,.25)));

      for(const {a,b,c,d,dx,dz} of lobes){
        const t=age-.05-a*.2;
        if(t<=0)continue;
        const puff=1-Math.exp(-t*2.85),w=scale*(.84+c)*puff;
        const side=dx*distance*.39;
        point.copy(origin).addScaledVector(dir,puff*scale*(.6+d*.62));
        point.x+=side*dir.z+t*t*.75;
        point.z-=side*dir.x;
        point.y+=scale*(puff*(.25+dz*.44)+t*(.44+b*.4));
        const shade=.21+b*.32,ember=heat*(.21+.54*c);
        clouds.put(point,soot,w,w*1.05,a*6+t*(b-.5),shade+ember,shade*.91+ember*.37,shade*.8+ember*.03,
          .9*(1-smoothstep(t,1.06,1.66+.7*d)));
      }
      for(const {a,b,c,d,dx,dz} of lobes){
        const t=age-a*.096;
        if(t<=0||t>1.3)continue;
        const puff=1-Math.exp(-t*8),w=scale*(.21+(.7+c*.57)*puff)*(1-t*.36);
        const side=dx*distance*.41;
        point.copy(origin).addScaledVector(dir,.4+distance*(.37+d*.61));
        point.x+=side*dir.z;
        point.z-=side*dir.x;
        point.y+=scale*(puff*dz*.28+t*(.17+b*.46));
        const cool=smoothstep(t,.08,.95);
        clouds.put(point,fire,w,w*(.86+puff*.35),b*5+(a-.5)*t*3,1.54-cool,1.6-cool*1.52,1.18-cool*1.08,
          1-smoothstep(t,.31,.78+.52*d));
      }
      for(const {a,b,c,d,dx,dz} of cinders){
        const t=age-a*.22;
        if(t<=0||t>1.4)continue;
        const reach=scale*(.97+c*1.64),speed=reach*2.6*Math.exp(-2.6*t);
        velocity.set(dir.x+dir.z*dx,dz+.29,dir.z-dir.x*dx);
        point.copy(origin).addScaledVector(velocity,reach-speed/2.6);
        point.y-=6.8*t*t;
        if(point.y<ground.y)continue;
        velocity.multiplyScalar(speed);velocity.y-=13.6*t;velocity.applyQuaternion(cameraInverse);
        const length=.18+(.019+.058*d)*Math.hypot(velocity.x,velocity.y);
        glow.put(point,streak,length,.19+c*.23,Math.atan2(velocity.y,velocity.x),1,.34+.56*d,.11,1-smoothstep(t,.25,.53+.87*b));
      }
    }
  }

  // The low leading cloud spreads along the street. A taller, darker
  // surge fills the void as the roof drops. The centre clears first.
  function rollingDust(time:number){
    for(let i=0;i<dust.length;i++){
      const {dx,dz,a,b,c,d}=dust[i],leading=i>=60,fall=i<32;
      const age=time-(fall?3.48:leading?3.17:1.49)-a*(fall?.5:leading?.74:.88);
      if(age<=0)continue;
      const roll=1-Math.exp(-age*(leading?1.68:fall?2.5:1.08));
      const out=fall?span*(.22+b*.67)*roll:leading?span*.8+dustSize*(1.07+d)*roll:span*(.57+b*.31)+dustSize*.53*roll;
      const w=dustSize*(leading?1.04+c*.76:fall?1.45+c:1+c*.52)*roll;
      const lift=leading?.18+.07*d:fall?.19+.2*d:.17+.14*d;
      point.copy(ground);
      point.x+=dx*out;point.z+=dz*out;
      point.y+=w*lift;
      const light=(fall?.76:leading?1.13:.89)+b*.48;
      const fade=1-smoothstep(time,(fall?4.1:leading?4.86:3.7)+a*.43,(fall?5.65:leading?6.04:5.63)+.32*c);
      const angle=(b-.5)*1.45+Math.sign(dx)*(.94*roll+.24*age);
      if(leading){
        point.y=ground.y+w*.055;
        clouds.put(point,soot,w*1.44,w*1.23,-angle,.57,.49,.41,.54*fade,w*.055);
        point.y=ground.y+w*lift;
      }
      clouds.put(point,soot,w,w*(leading?.85:1),angle,light,light*.86,light*.71,(leading?.82:.92)*fade,w*lift);
    }
  }

  function update(elapsed:number,camera?:T.Camera){
    if(camera){
      cameraInverse.copy(camera.quaternion).invert();
      // Anchor the plume on the visible side of the impact, even while
      // the chase camera retreats and swings up over the roof.
      if(elapsed===0)outward.subVectors(camera.position,hit).normalize();
    }
    clouds.begin(camera);glow.begin(camera);
    const fade=1-smoothstep(elapsed,2.35,4.65);
    const expansion=1-Math.exp(-elapsed*5);
    const blast=size*(2+6*expansion);
    const burn=1-smoothstep(elapsed,.35,2.2);

    // Gas rises fastest at the centre. Light the undersides amber at first,
    // then let the plume roll over into a dark, wind-sheared column.
    for(const {dx,dz,a,b,c,d} of billows){
      const age=elapsed-.48*a;
      if(age<0)continue;
      const t=1-Math.exp(-age*2),spread=(4+5*d)*size*t,w=size*(8+8*c)*t;
      point.set(dx*spread+age*1.9,size*(age*(4.8-2*d)+t*(b*9-2)),dz*spread);
      point.addScaledVector(outward,blast*.58);
      const heat=burn*(1-b)*.62,shade=.072+.26*c;
      clouds.put(point,soot,w,w*1.1,(b-.5)*(.85+age*.58),shade+heat,shade*.92+heat*.31,shade*.88+heat*.1,fade*.94);
    }

    // Larger tumbling shards drag short tapering soot trails. The same
    // time equation samples both the head and its previous positions.
    panels.count=0;
    for(let i=0;i<chips.length;i++){
      const {dx,dz,a,b,c,d}=chips[i],age=elapsed-a*.13;
      if(age<=0||age>4)continue;
      const marked=i<trails,launch=marked?17+12*c:7+14*c,lift=23*(b-.22);
      for(let j=marked?knots:0;j>=0;j--){
        const t=age-j*.022;
        if(t<0)continue;
        const distance=launch*(1-Math.exp(-t));
        point.set(dx*distance,t*(lift-9.8*t),dz*distance).addScaledVector(outward,distance*.48);
        if(point.y<ground.y)continue;
        if(j){
          const f=j/knots,w=(.86+f*2.2)*size;
          clouds.put(point,soot,w,w,j*2.4,.25,.19,.16,.84*(1-f*.83)*(1-smoothstep(t,.55,1.52)));
          continue;
        }
        if(marked)glow.put(point,flash,2.6,2.6,0,1,.38,.05,1-smoothstep(age,.19,1.31));
        pose.position.copy(point);
        pose.scale.set(.25+d*.73,.05+c*.12,.45+d*1.72).multiplyScalar(size*(1-smoothstep(age,3,4)));
        pose.rotation.set(a*8+age*7,b*9-age*5,c*5+age*3);pose.updateMatrix();
        color.setHex(i%4===0?0xb9c7cf:i%3===0?0x233340:liner?0x075378:0x434c4d);
        panels.setColorAt(panels.count,color);panels.setMatrixAt(panels.count++,pose.matrix);
      }
    }
    panels.visible=panels.count>0;
    if(panels.visible)panels.instanceMatrix.needsUpdate=panels.instanceColor!.needsUpdate=true;

    for(let i=0;i<flames.length;i++){
      const {dx,dz,a,b,c,d}=flames[i],core=i>=18;
      const initial=i===flames.length-1;
      const age=elapsed-(initial?0:a*(core?.64:.32));
      const t=age/(1.1+1.08*b);
      if(t<0||t>=1)continue;
      const roll=1-Math.exp(-age*5),spread=blast*(core?.35:.72+.25*d);
      const w=size*((initial?6:3)+(6+7*c)*roll)*(1-.51*t);
      if(initial)point.set(0,size*age*3.4,0);
      else point.set(dx*spread,size*(roll*(b*8-3)+age*3.4),dz*spread);
      point.addScaledVector(outward,blast*(core?.79:.6));
      const hot=1-smoothstep(t,.24,.98),light=core?1.45:.97;
      clouds.put(point,fire,w,w*(.95+t*.29),a*6+age*(d-.5)*2.3,.46+hot,light*(.14+hot),light*(.13+hot),1-smoothstep(t,.55,1));
    }
    // Cool, shaded edges advance in front of the flame as it dies out.
    for(let i=0;i<rims;i++){
      const {dx,dz,a,b,c,d}=billows[i];
      const age=elapsed-.18-.32*a;
      if(age<=0||age>2.6)continue;
      const w=size*(5+6*d)*(1-Math.exp(-age*2.4));
      point.set(dx*blast,size*(b*6-2+age*5),dz*blast).addScaledVector(outward,blast*.98);
      const rim=burn*(.16+c*.48);
      clouds.put(point,soot,w,w,(a-.5)*(1+age),.16+rim,.14+.25*rim,.13+.045*rim,
        .82*smoothstep(age,0,.64)*(1-smoothstep(age,1.53,2.6)));
    }
    // Keep a short bright centre distinct from the softer halo on the
    // façade. Its radius expands as its intensity drops.
    point.copy(outward).multiplyScalar(blast*1.16);
    glow.put(point,flash,blast*2.25,blast*2.25,0,1,.86,.51,1-smoothstep(elapsed,.035,.32));
    point.y+=elapsed*3;
    glow.put(point,flash,blast*4,blast*4,0,1,.28,.035,.46*burn);

    for(const {dx,dz,a,b,c,d} of sparks){
      const age=elapsed-a*a*.52;
      const t=age/(.48+1.55*b);
      if(t<0||t>=1)continue;
      const launch=size*(16+c*25),speed=launch*Math.exp(-age*1.54),distance=(launch-speed)/1.54;
      const lift=(b-.38)*1.74;
      point.set(dx*distance,lift*distance-6*age*age,dz*distance).addScaledVector(outward,distance*.54);
      if(point.y<ground.y)continue;
      velocity.set(dx,lift,dz).addScaledVector(outward,.54).multiplyScalar(speed);
      velocity.y-=12*age;velocity.applyQuaternion(cameraInverse);
      const length=.18+(.037+.052*d)*Math.hypot(velocity.x,velocity.y);
      glow.put(point,streak,length,.18+d*.31,Math.atan2(velocity.y,velocity.x),1,.28+.55*d,.06,1-smoothstep(t,.45,1));
    }

    ripple(elapsed);
    if(!airborne)rollingDust(elapsed);
    clouds.draw();glow.draw();
  }
  update(0);
  return {update,dispose(){
    root.removeFromParent();clouds.dispose();glow.dispose();map.dispose();
    panels.geometry.dispose();panels.material.dispose();panels.dispose();
  }};
}
