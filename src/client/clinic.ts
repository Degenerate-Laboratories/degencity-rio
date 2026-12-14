import * as T from "three/webgpu";
import {hospital} from "../campaign/ridge-warning";
import {VenueKit, type Point} from "../world/venue-kit";
import {picture} from "./casa-kit";

// A cutaway above the street, seen from the pillow. The street and the playable
// hospital exit stay where they are. All fittings belong to this one short shot.
export function clinicShot(scene:T.Scene,camera:T.PerspectiveCamera,groundHeight:number){
  const kit=new VenueKit(), white=0xf1f4eb, chrome=0xb9cccf, teal=0x23665f, dark=0x233c42;
  const box=kit.box.bind(kit), beam=kit.beam.bind(kit);
  function rounded(color:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0){
    kit.part("rounded","paint",color,x,y,z,w,h,d,0,angle);
  }
  function face(x:number,y:number,z:number,w:number,h:number,map:T.Texture){
    return kit.custom(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}),x,y,z);
  }
  function tube(points:Point[],radius:number,color:number){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    kit.custom(new T.TubeGeometry(path,36,radius,8,false),new T.MeshBasicMaterial({color,toneMapped:false}));
  }

  // Washable 20 cm tile below the rail. The fluorescent fitting leaves a pool
  // on the upper wall and contact shade under the lettering and the service strip.
  const wall=picture(1400,700,(c,w,h)=>{
    c.fillStyle="#c2dbd2";c.fillRect(0,0,w,h);
    for(let j=7;j<14;j++)for(let i=0;i<28;i++){
      const l=87+(i*37+j*17)%4;
      c.fillStyle=`hsl(157,18%,${l}%)`;c.fillRect(i*50+1,j*50+1,49,49);
      c.fillStyle="#f5faf6";c.fillRect(i*50+1,j*50+1,48,1);
    }
    const g=c.createRadialGradient(710,95,50,710,95,695);
    g.addColorStop(0,"#fffff780");g.addColorStop(.65,"#536f7418");g.addColorStop(1,"#12393e90");
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.shadowColor="#142f36aa";c.shadowBlur=20;c.shadowOffsetY=8;c.fillStyle="#58756f";
    c.fillRect(432,188,536,122);c.fillRect(382,382,636,36);
  });
  face(0,1.4,-2.2,5.6,2.8,wall);
  box(0xbccbc6,0,2.84,0,5.7,.08,4.5);
  box(0x7d9995,0,-.04,0,5.7,.08,4.5);
  box(0xcedcd5,0,1.4,2.2,5.7,2.8,.08);
  for(const s of [-1,1])box(0xb1cbc0,s*2.84,1.4,0,.08,2.8,4.5);
  for(let i=-4;i<=4;i++)box(0x92a6a0,i*.6,2.799,0,.012,.005,4.4);
  for(let i=-3;i<=3;i++)box(0x92a6a0,0,2.799,i*.6,5.6,.005,.012);
  rounded(0x8a9d9e,0,2.756,-.58,1.28,.086,.65);
  for(const x of [-.295,.295])box(0xfffef2,x,2.708,-.58,.57,.016,.56,"light");
  // A frosted swing door at the far left.
  box(0x486964,-1.83,1.105,-2.17,1.1,2.21,.07);
  box(0x9bbeb1,-1.83,1.075,-2.13,1,2.15,.05);
  rounded(0x627d77,-1.83,1.63,-2.09,.68,.71,.04);
  box(0xe4f5ea,-1.83,1.63,-2.06,.61,.64,.02,"light");
  box(chrome,-1.83,.92,-2.08,.96,.13,.07);
  rounded(dark,-1.48,.96,-2.02,.055,.33,.074);
  beam(chrome,[-1.48,1,-2],[-1.48,1,-1.94],.023);
  beam(chrome,[-1.48,1,-1.94],[-1.68,1,-1.94],.023);
  rounded(0x30504d,0,1.805,-2.164,2.19,.52,.07);
  face(0,1.805,-2.126,2.14,.48,picture(1070,240,(c,w,h)=>{
    c.fillStyle="#185754";c.fillRect(0,0,w,h);
    c.fillStyle="#8dedbd";c.fillRect(52,94,142,52);c.fillRect(97,49,52,142);
    c.fillStyle="#fffef3";c.font="bold 93px sans-serif";c.fillText(hospital.name,238,122,790);
    c.fillStyle="#b9e4d3";c.font="bold 37px sans-serif";c.fillText("OBSERVAÇÃO    /    LEITO 03",243,186);
  }));
  box(0x78958f,0,1.2,-2.16,2.58,.17,.08);
  box(white,0,1.2,-2.112,2.53,.13,.024);
  for(const x of [-1,-.83,-.27,.27,.83,1]){
    rounded(0xbacbc4,x,1.2,-2.09,.12,.1,.03);
    kit.part("column","metal",Math.abs(x)===.27?0xdf9a39:teal,x,1.2,-2.06,.067,.047,.067,Math.PI/2);
    kit.part("column","metal",dark,x,1.2,-2.033,.026,.012,.026,Math.PI/2);
  }

  // Pleats run from hooks on the rail to a free weighted hem. Shade in the
  // folds is baked so the curtain stays lit on a night-time recovery.
  beam(chrome,[1.13,2.62,-1.6],[2.8,2.62,-1.6],.022);
  for(let i=0;i<=10;i++){
    const x=1.18+i*.16;
    beam(white,[x,2.62,-1.6],[x,2.46,-1.6],.012);
    rounded(white,x,2.61,-1.6,.052,.079,.067);
  }
  const cloth=new T.PlaneGeometry(1.68,2.29,160,24);
  const folds=cloth.getAttribute("position"), shades=[];
  for(let i=0;i<folds.count;i++){
    const x=folds.getX(i),v=folds.getY(i)/2.29+.5;
    const phase=(x+.8)*Math.PI/.08+.6*Math.sin(x*7+v*3)*(1-v);
    folds.setZ(i,(.047+.017*(1-v))*Math.sin(phase));
    folds.setX(i,x-.075*(1-v)**2);
    const tint=new T.Color(v>.84?0xcde6d9:v<.07?0x256762:0x66b2a2);
    tint.multiplyScalar(.65+.26*Math.cos(phase)+.09*Math.sin(phase)-.17*(1-v));
    shades.push(tint.r,tint.g,tint.b);
  }
  cloth.setAttribute("color",new T.Float32BufferAttribute(shades,3));
  kit.custom(cloth,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),1.98,1.33,-1.6);

  // Adjustable cot, side rails and a sheet draped over the patient's knees.
  rounded(white,0,.57,0,1.02,.21,2.1);
  rounded(0xd4e7de,0,.77,-1.02,1.08,.35,.077);
  rounded(teal,0,.835,-.975,.75,.081,.022);
  for(const s of [-1,1]){
    const x=.53*s;
    for(const z of [-.87,-.24,.38])beam(chrome,[x,.47,z],[x,.89,z],.022);
    for(const y of [.72,.87])beam(white,[x,y,-.94],[x,y,.43],.026);
    rounded(teal,x,.89,-.245,.071,.075,1.43);
  }
  const sheet=new T.PlaneGeometry(1.02,1.66,64,56), bed=sheet.getAttribute("position"), linen=[];
  for(let i=0;i<bed.count;i++){
    const x=bed.getX(i),z=bed.getY(i),ridge=Math.exp(-((Math.abs(x)-.144)**2)/.014);
    const crease=Math.sin(32*x+3*z)+.35*Math.cos(64*x-11*z);
    const y=.687+ridge*(.113+.09*Math.exp(-((z+.03)**2)/.087))+.013*crease;
    bed.setXYZ(i,x,y,-z);
    const tint=new T.Color(z>.66?0xddebe5:0x8fbed0).multiplyScalar(.66+.18*ridge+.11*crease);
    linen.push(tint.r,tint.g,tint.b);
  }
  sheet.setAttribute("color",new T.Float32BufferAttribute(linen,3));
  kit.custom(sheet,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),0,0,-.1);

  // Monitor on a bedside trolley. Its ECG and oximeter have their own coloured
  // traces and a small indicator that pulses with the patient's heartbeat.
  const mx=-.8,my=1.39,mz=-.49,angle=.38;
  beam(chrome,[mx,0,mz],[mx,my,mz],.044);
  rounded(white,mx,1.175,mz,.56,.055,.33,angle);
  rounded(white,mx,my,mz,.54,.38,.17,angle);
  rounded(dark,mx+.033,my,mz+.082,.49,.322,.022,angle);
  const display=picture(576,360,(c,w,h)=>{
    c.fillStyle="#07151c";c.fillRect(0,0,w,h);
    c.font="bold 26px monospace";
    for(const [y,tint,label,value] of [[50,"#64ff98","ECG","76"],[214,"#56d6fa","SpO₂","98"]] as const){
      c.fillStyle=c.strokeStyle=tint;c.fillText(label,22,y);
      c.font="bold 103px monospace";c.fillText(value,418,y+79);c.font="bold 26px monospace";
      c.lineWidth=5;c.beginPath();
      for(let x=0;x<365;x++){
        const f=(x%143)/143;
        const pulse=y===50?Math.exp(-((f-.43)**2)*900)-.4*Math.exp(-((f-.49)**2)*560)+.18*Math.exp(-((f-.68)**2)*150)
          :.68*Math.sin(Math.PI*f)**3*(1+.32*Math.sin(2*Math.PI*f));
        c.lineTo(22+x,y+76-71*pulse);
      }
      c.stroke();
    }
  });
  face(mx+.039,my,mz+.097,.466,.293,display).rotation.y=angle;
  const led=kit.custom(new T.SphereGeometry(.008,8,6),new T.MeshBasicMaterial({color:0x61ffac,toneMapped:false}),mx+.031,my-.176,mz+.087);
  tube([[-.61,1.28,-.56],[-.57,1.14,-.51],[-.64,.82,-.43],[-.56,.61,-.16]],.008,dark);
  // Suspended fluid bag, drip chamber and tubing clipped to the near rail.
  beam(chrome,[.89,0,-.7],[.89,2.13,-.7],.014);
  tube([[.89,2.12,-.7],[.86,2.16,-.7],[.73,2.16,-.7],[.69,2.13,-.7],[.7,2.1,-.7]],.009,chrome);
  rounded(white,.7,2.064,-.7,.044,.08,.025);
  rounded(0xd3e9e7,.7,1.906,-.7,.158,.265,.07);
  rounded(0xa5ccd2,.7,1.849,-.696,.157,.137,.073);
  face(.7,1.916,-.656,.126,.102,picture(198,160,c=>{
    c.fillStyle="#f6f7eb";c.fillRect(0,0,198,160);c.fillStyle="#21635b";c.fillRect(0,0,198,28);
    c.font="bold 38px sans-serif";c.fillText("500 ml",16,83);c.fillRect(16,104,150,4);c.fillRect(16,119,116,4);
  }));
  beam(white,[.7,1.79,-.7],[.7,1.664,-.7],.017);
  tube([[.7,1.665,-.7],[.675,1.5,-.67],[.73,1.12,-.57],[.64,.72,-.32],[.53,.75,-.24]],.005,0xc7e4ec);

  const room=kit.finish({x:hospital.x,y:groundHeight+220,z:hospital.z,yaw:0});
  // Fixed overhead fill for the instanced equipment. No per-shot light is
  // introduced into the rest of the city's render passes.
  for(const item of room.group.children){
    if(!(item instanceof T.InstancedMesh))continue;
    const normals=item.geometry.getAttribute("normal"),colors=[];
    const luminous=item.material.emissiveIntensity>1;
    for(let i=0;i<normals.count;i++){
      const l=luminous?1:.68+.24*normals.getY(i)+.11*normals.getZ(i)+.09*normals.getX(i);
      colors.push(l,l,l);
    }
    item.geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    item.material.dispose();
    item.material=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
    item.castShadow=item.receiveShadow=false;
  }
  scene.add(room.group);
  const origin=room.group.position,previous=camera.position.clone(),rotation=camera.rotation.clone(),fov=camera.fov;
  const hidden=camera.children.filter(o=>o.visible&&!(o instanceof T.Light));
  hidden.forEach(o=>o.visible=false);
  function update(t:number){
    const sit=T.MathUtils.smootherstep(t,.03,.74), blink=T.MathUtils.smootherstep(t,0,.25);
    const breath=Math.sin(t*8);
    camera.position.set(-.07*(1-sit)+.008*breath,.99+.33*sit+.009*breath,.89-.19*sit).add(origin);
    camera.rotation.set(.54*(1-sit)-.02*blink,.085*(1-sit),-.077*(1-sit)+.007*breath,"YXZ");
    // Leave the instruments in frame when a narrow window crops the sides.
    camera.fov=57+3*(1-blink)+T.MathUtils.clamp((1.6-camera.aspect)*45,0,12);
    camera.updateProjectionMatrix();
    led.visible=(t*4.43)%1<.3;
  }
  update(0);
  return {update,dispose(){
    room.dispose();
    hidden.forEach(o=>o.visible=true);
    camera.position.copy(previous);camera.rotation.copy(rotation);
    camera.fov=fov;camera.updateProjectionMatrix();
  }};
}
