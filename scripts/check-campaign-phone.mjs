// A resumed campaign at Posto 6. Schedule story calls and advance their timers and the deadline.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const base=process.argv[2]??'http://127.0.0.1:4198/';
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-webgpu','--mute-audio']});
try {
  const page=await browser.newPage({locale:'en-US'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000);
  await page.addInitScript(()=>{
    if(localStorage.getItem('rio-save'))return;
    localStorage.setItem('rio-quality','low');
    localStorage.setItem('rio-save',JSON.stringify({cash:540,campaign:{
      opening:'routes',track:'money',flags:{nandoRang:true},steps:{rideBeat:5},clues:['C2','C10'],notes:{C2:'Crash-site visor',C10:'Dispatch stamp'},
      minutes:5,lastPlace:{x:-580,z:6262,yaw:0,name:'Posto 6'}
    }}));
  });
  const play=async()=>{
    await page.locator('#view[data-ready="true"]').waitFor({timeout:90000});
    await page.locator('#play').click();
    await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.opening==='routes',undefined,{timeout:90000});
  };
  await page.goto(base,{waitUntil:'domcontentloaded'});await play();
  const phone=page.locator('.campaign-phone[open]');
  const handset=page.locator("#phone.up");
  const openThread=async name=>{
    await page.keyboard.press("p");
    await handset.getByRole("button",{name:new RegExp("^"+name+"(?: |$)")}).click();
  };
  const badge=page.locator(".campaign-call");
  const ring=async(id,who,subject,line)=>{
    await page.evaluate(call=>__campaign.ctx.offerCall(...call),[id,who,subject,line]);
    await page.waitForFunction(who=>__campaign.menuLabel()==='Answer '+who,who);
    assert.equal(await badge.getAttribute('data-phase'),'ringing');
    assert.equal(await badge.locator('strong').textContent(),who);
    return 'Answer '+who;
  };
  const finishCall=async()=>{
    await page.evaluate(()=>{for(let i=0;i<30&&__campaign.inCall;i++)__campaign.update(1,1);});
    await badge.waitFor({state:'hidden'});
  };
  // Only story events ring now. Nando's two reply options belong to a call Léo initiates.
  const label=await ring('convoy-warning','Nando','Gustavo Sampaio','One hour until Ferraz pulls out. Decide now, Léo.');
  await page.keyboard.down('Tab');await page.getByRole('button',{name:label,exact:true}).click({force:true});await page.keyboard.up('Tab');
  assert.equal(await badge.getAttribute('data-phase'),'connected');
  await page.waitForFunction(()=>document.querySelector('#subtitles')?.textContent.includes('One hour until Ferraz'));
  await finishCall();
  assert.ok(await page.evaluate(()=>!__campaign.ctx.state.flags['phonePending:mission:convoy-warning']));
  await openThread('Nando');
  await handset.getByRole('button',{name:'Call',exact:true}).click();
  assert.deepEqual(await phone.locator('div button').allTextContents(),['Ask about Ferraz','Ask about Aurélio']);
  await phone.getByRole('button',{name:'Ask about Ferraz'}).click();
  assert.match(await page.evaluate(()=>__campaign.ctx.state.notes['Last call · Nando']),/^Posto 6/);
  await finishCall();
  const missed=await ring('icaro-voicemail','Ícaro’s voicemail','From the rally',"Pai, I kept your red cap. Vó says they'll bring you home for dinner. Should I put out a plate?");
  await page.evaluate(()=>{for(let i=0;i<19;i++)__campaign.update(1,1);});
  await openThread(missed.slice(7));
  await handset.getByText(/^Missed call · Ícaro’s voicemail/).waitFor();
  await handset.getByRole('button',{name:'Return call',exact:true}).click();
  assert.equal(await badge.getAttribute('data-phase'),'connected');
  await finishCall();
  await handset.getByRole("button",{name:"Home",exact:true}).click();
  await handset.getByRole("button",{name:"Maps",exact:true}).click();
  const maps=page.locator('#phone.up[data-page="maps"]');
  await maps.getByRole("button",{name:"Open full map",exact:true}).click();
  await page.locator('#map[open]').waitFor();
  assert.deepEqual(await page.locator('#map-leads [data-path]').evaluateAll(nodes=>nodes.map(b=>b.dataset.path).sort()),['gang','money','police','rival']);
  const pins=page.locator('#places [data-lead]');
  assert.ok(await pins.count()>1);await pins.filter({hasText:'Ask the jeweller about the empty box'}).click();assert.ok(await page.evaluate(()=>__campaign.ctx.state.steps.trackedClue>0));
  await page.locator('#resume').click();
  await openThread("Nando");
  await handset.getByRole('button',{name:'Open Maps',exact:true}).click();
  await maps.locator('[data-path="police"]').click();
  assert.ok(await maps.isVisible());
  await page.keyboard.press("Escape");
  await handset.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.track),'police');
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.steps.trackedClue),undefined);
  // A saved police message survives a missed ring and a second visit after switching leads.
  await ring('convoy-left','Pinho','The convoy','The convoy left. You had the time and the place.');
  await page.keyboard.press('j');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('rio-save')).campaign.notes['Missed call · Pinho · The convoy']);
  await page.reload({waitUntil:'domcontentloaded'});await play();
  await page.waitForFunction(()=>globalThis.__campaign?.ctx.state.flags['phonePending:mission:convoy-left']);
  await openThread("Pinho");
  await handset.getByText(/^Missed call · Pinho/).waitFor();
  await handset.getByRole('button',{name:'Return call',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('#subtitles')?.textContent.includes('The convoy left'));
  assert.equal(await badge.getAttribute('data-phase'),'connected');
  await finishCall();
  assert.ok(await page.evaluate(()=>!__campaign.ctx.state.flags['phonePending:mission:convoy-left']));
  await handset.getByRole('button',{name:'Return call',exact:true}).waitFor({state:'hidden'});
  await page.keyboard.press('Escape');
  // Skip replaying the film but let the running deadline trigger the results and the real restart.
  await page.evaluate(()=>{const s=__campaign.ctx.state;s.flags.endingWatched=true;s.minutes=2387.9;});
  await phone.getByRole('heading',{name:'Time runs out'}).waitFor();
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.ending),'deadline');
  await phone.getByRole('button',{name:'Start again at dawn'}).click();
  await page.waitForFunction(()=>__campaign.ctx.state.opening==='routes'&&__campaign.ctx.state.flags.copaBreakfast);
  assert.equal(await page.evaluate(()=>__campaign.ctx.cash()),40);
  assert.deepEqual(await page.evaluate(()=>__campaign.ctx.state.clues),['C2','C10']);
  assert.equal(await page.evaluate(()=>__campaign.ctx.state.notes.C10),'Dispatch stamp');
  assert.deepEqual(errors,[]);
  console.log('Passed incoming Tab answer, Nando replies, missed calls, map clue selection, lead switch, saved return call after reload, deadline, dawn restart and retained evidence.');
}finally{await browser.close();}
