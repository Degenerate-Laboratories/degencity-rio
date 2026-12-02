import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const base=process.argv[2]??'http://127.0.0.1:5173',dir=process.env.RIO_CAPTURES;
const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu']});
try{
 const page=await b.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(110000);
 await page.goto(base+'/?story=0.08');await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.ready==='true');
 await page.locator('#play').click();
 await page.waitForFunction(()=>document.body.dataset.storyScene);
 if(await page.locator('body').getAttribute('data-story-scene')==='0.01'){
   for(let i=1;i<=7;i++){
     await page.waitForFunction(id=>document.body.dataset.storyScene===id&&Number(document.body.dataset.storyRow)>=0,'0.0'+i);
     await page.keyboard.press('n');
   }
 }
 await page.waitForFunction(()=>document.body.dataset.storyScene==='0.08'&&Number(document.body.dataset.storyRow)>=1);
 await page.keyboard.press('n');
 await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.opening==='bike');
 await page.waitForTimeout(1200);
 const call=page.locator(".campaign-call");
 await call.locator("strong",{hasText:"Nando"}).waitFor();
 assert.equal(await call.getAttribute("data-phase"),"ringing");
 await page.keyboard.press("p");
 assert.equal(await call.getAttribute("data-phase"),"connected");
 const snapshot=()=>page.evaluate(()=>({mode:__controller.state.mode,canEnter:__controller.state.canEnter,x:__controller.state.x,z:__controller.state.z,bike:__fleet.bike,head:document.querySelector('#job')?.innerText,hint:document.querySelector('#hint')?.innerText,heat:__heat.stars,cash:__money.wallet.cash}));
 console.log('dawn',JSON.stringify(await snapshot()));
 if(dir)await page.screenshot({path:dir+'/dawn-motorcycle.jpg',quality:88});
 assert.match((await snapshot()).head,/motorcycle/i);
 await page.keyboard.down('w');await page.waitForTimeout(320);await page.keyboard.up('w');
 await page.waitForFunction(()=>__controller.state.canEnter);
 await page.keyboard.press('e');
 await page.getByRole('button',{name:/I’ll drive/}).click();
 await page.waitForFunction(()=>__campaign.ctx.state.opening==='crash'&&__controller.state.mode==='drive');
 assert.equal(await page.evaluate(()=>__fleet.current.car.spec.id),'bike'); assert.equal((await snapshot()).heat,0);
 const before=await snapshot();
 await page.keyboard.down('w');await page.waitForTimeout(2800);await page.keyboard.up('w');
 const after=await snapshot();console.log('ride',JSON.stringify(after));
 assert.ok(Math.hypot(before.x-after.x,before.z-after.z)>2,'bike actually travelled');
 if(dir)await page.screenshot({path:dir+'/first-ride.jpg',quality:88});
 await page.keyboard.down('Tab');
 await page.getByRole('button',{name:'Phone & clues'}).click({force:true});await page.keyboard.up('Tab');
 await page.getByRole('button',{name:'Notes and clues'}).click();
 assert.ok(await page.getByRole('button',{name:/Nando · dawn/}).isVisible());
 await page.getByRole('button',{name:'Back to Rio'}).click();
 await page.goto(base+'/?campaign');await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.ready==='true');
 await page.locator('#play').click();
 await page.waitForFunction(()=>__campaign.ctx.state.opening==='crash');
 assert.equal(await page.evaluate(()=>document.body.dataset.storyScene),undefined);
 console.log('resume',JSON.stringify(await snapshot()));
 assert.deepEqual(errors,[]);console.log('Dawn motorcycle, ride, Tab Notes and saved campaign resume passed');
}finally{await b.close();}
