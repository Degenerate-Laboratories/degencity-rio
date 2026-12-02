// A resumed campaign at Posto 6. Advance only idle time and the deadline to exercise rare events.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base=process.argv[2]??'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(90000);
  await page.addInitScript(()=>{
    if(localStorage.getItem('rio-save'))return;
    localStorage.setItem('rio-save',JSON.stringify({cash:40,campaign:{
      opening:'routes',track:'money',flags:{nandoRang:true},steps:{rideBeat:5},clues:['C2'],notes:{C2:'Crash-site visor'},
      minutes:5,lastPlace:{x:-580,z:6262,yaw:0,name:'Posto 6'}
    }}));
  });
  await page.goto(base);await page.locator('canvas[data-ready="true"]').first().waitFor();
  if(await page.locator('#play').isVisible())await page.locator('#play').click();
  await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.opening==='routes');
  const phone=page.locator('.campaign-phone[open]');
  const ring=()=>page.evaluate(()=>{
    for(let i=0;i<200&&!__campaign.menuLabel().startsWith('Answer ');i++)__campaign.update(1,1);
    return __campaign.menuLabel();
  });
  const label=await ring();assert.match(label,/^Answer /);
  const badge=page.locator(".campaign-call");
  assert.equal(await badge.getAttribute('data-phase'),'ringing');
  assert.equal(await badge.locator('strong').innerText(),label.slice(7));
  await page.keyboard.down('Tab');await page.getByRole('button',{name:label,exact:true}).click({force:true});await page.keyboard.up('Tab');
  assert.equal(await badge.getAttribute('data-phase'),'connected');
  assert.equal(await phone.locator('div button').count(),2);
  await phone.locator('div button').first().click();
  await page.waitForFunction(()=>Object.keys(__campaign.ctx.state.notes).some(k=>k.startsWith('Last call · ')));
  assert.match(await ring(),/^Answer /);
  await page.evaluate(()=>{for(let i=0;i<19;i++)__campaign.update(1,1);});
  await page.keyboard.press('p');await phone.getByRole('button',{name:'Notes and clues'}).click();
  assert.ok(await phone.getByRole('button',{name:/Missed call/}).count());
  await phone.getByRole('button',{name:'Back to Rio'}).click();
  await page.keyboard.press('p');await phone.getByRole('button',{name:'Map',exact:true}).click();
  const pins=page.locator('#places [data-lead]');
  assert.ok(await pins.count()>1);await pins.filter({hasText:'Ask the jeweller about the empty box'}).click();assert.ok(await page.evaluate(()=>__campaign.ctx.state.steps.trackedClue>0));
  await page.locator('#resume').click();
  await page.keyboard.press('p');await phone.getByRole('button',{name:'Choose a lead'}).click();
  await phone.getByRole('button',{name:/Go to the police/}).click();
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.track),'police');
  // A saved police message survives a missed ring and a second visit after switching leads.
  await page.evaluate(()=>{
    __campaign.ctx.offerCall('convoy-left','Pinho','The convoy','The convoy left. You had the time and the place.');
    for(let i=0;i<20&&__campaign.menuLabel()!=='Answer Pinho';i++)__campaign.update(1,1);
  });
  assert.equal(await badge.locator('strong').innerText(),'Pinho');await page.keyboard.press('j');
  await page.reload();await page.locator('canvas[data-ready="true"]').first().waitFor();
  if(await page.locator('#play').isVisible())await page.locator('#play').click();
  await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.flags['phonePending:mission:convoy-left']);
  await page.keyboard.press('p');await phone.getByRole('button',{name:'Notes and clues'}).click();
  await phone.getByRole('button',{name:/Missed call · Pinho/}).click();
  await page.waitForFunction(()=>document.querySelector('#subtitles')?.textContent.includes('The convoy left'));
  assert.equal(await badge.getAttribute('data-phase'),'connected');
  await page.evaluate(()=>{for(let i=0;i<18;i++)__campaign.update(1,1);});
  assert.ok(await page.evaluate(()=>!__campaign.ctx.state.flags['phonePending:mission:convoy-left']));
  await page.evaluate(()=>{__campaign.ctx.state.minutes=2387.9;});
  await phone.getByRole('heading',{name:'The Courier'}).waitFor();
  await phone.getByRole('button',{name:'Start again at dawn'}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.opening==='bike'&&!document.querySelector('#hud[data-cinematic]'));
  assert.equal(await page.evaluate(()=>__money.wallet.cash),40);
  assert.deepEqual(await page.evaluate(()=>__campaign.ctx.state.clues),['C2']);
  assert.deepEqual(errors,[]);
  console.log('Passed incoming Tab answer, missed call in Notes, map clue selection, switch leads, saved return call after reload, Courier, dawn restart and retained evidence.');
}finally{await browser.close();}
