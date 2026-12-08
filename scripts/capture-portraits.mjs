// Portraits for calls and captions, photographed in the game: each cast member stands in Léo's living room, facing
// the camera against the plain wall, and the head is cropped out of a screenshot. Run against the dev server:
//   node scripts/capture-portraits.mjs http://127.0.0.1:5173 <folder for raw shots> [id ...]
// then tools/portraits.py crops them to public/art/portraits/<id>.webp.
import {chromium} from "@playwright/test";
const base=process.argv[2]??"http://127.0.0.1:5173",out=process.argv[3]??"test-results/portraits";
const ids=process.argv.length>4?process.argv.slice(4):["leo","luana","tome","nando","dani","ferraz","aurelio","dona-bete","luz","sabia","chief","beach-grandma","farofa"];
const browser=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--ignore-gpu-blocklist","--enable-unsafe-webgpu","--mute-audio"]});
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}});page.setDefaultTimeout(120000);
  await page.goto(base+"/?review=dawn");await page.locator('#view[data-ready="true"]').waitFor();await page.locator("#play").click();
  await page.waitForFunction(()=>!!window.__campaign);await page.keyboard.press("j");await page.waitForTimeout(1500);
  // Mid-morning light, no HUD, no first-person arms, Léo turned to the back of the room.
  await page.evaluate(async()=>{
    const {casa,casaProps}=await import("/src/client/interiors.ts"),{CastPerson}=await import("/src/client/cast-person.ts");
    const c=Math.cos(casa.yaw),s=Math.sin(casa.yaw),room=(x,z)=>({x:casa.x+c*x+s*z,z:casa.z-s*x+c*z});
    __campaign.ctx.state.minutes=260;document.getElementById("hud").style.visibility="hidden";
    __controller.reset({...room(1.15,3.05),yaw:-casa.yaw},{x:-1431.6,z:3862.5,yaw:2.746});
    Object.assign(window,{__shot:{casaProps,CastPerson,person:undefined}});
    // The near plane clips Léo's own raised fists; a dark card behind the sitter (the door leaf's box, recoloured) is the backdrop.
    setInterval(()=>{if(__camera.near!==.6){__camera.near=.6;__camera.updateProjectionMatrix();}},30);
    let leaf;casaProps.root.traverse(o=>{const g=o.geometry?.parameters;if(o.isMesh&&g&&Math.abs(g.width-.9)<.01&&Math.abs(g.height-2.06)<.01)leaf=o;});
    const card=new leaf.constructor(leaf.geometry,new leaf.material.constructor({color:0x3b4a52,roughness:1,metalness:0}));
    card.scale.set(3.2,1.5,1);card.position.set(1.15,1.5,1.72);casaProps.root.add(card);
  });
  await page.waitForTimeout(1500);
  for(const id of ids){
    await page.evaluate(async id=>{
      const k=window.__shot;k.person?.dispose?.();if(k.dog)k.dog.visible=false;
      if(id==="farofa"){
        await k.casaProps.loadDog();k.dog=k.casaProps.dog;k.dog.visible=true;k.dog.position.set(1.15,1.12,2.05);k.dog.rotation.y=Math.PI;k.person=undefined;return;
      }
      const p=k.person=new k.CastPerson(id,"story",k.casaProps.root,7);
      p.root.position.set(1.15,0,2.2);p.root.rotation.y=0;p.pose="idle";p.face=p.forced=true;
    },id);
    await page.waitForTimeout(id==="farofa"?2500:3500);
    await page.screenshot({path:out+"/"+id+".png"});console.log("shot",id);
  }
}finally{await browser.close();}
