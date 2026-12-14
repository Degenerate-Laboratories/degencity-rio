import assert from "node:assert/strict";

// The first code, later codes, quest replays and leaving QA should all keep
// the original canvas. A stale handle also catches a reload to the same URL.
export async function applyInPlace(page,submit){
  const canvas=await page.locator("#view").elementHandle();
  try{
    await submit();
    await page.waitForFunction(()=>document.querySelector('#view[data-ready="true"]')&&
      !document.querySelector('dialog[aria-label="QA console"][open], #map[open], dialog[aria-label="Load game"][open], #entry:not([hidden]), #arrival-loading:not([hidden])'));
    assert.ok(await canvas.evaluate(view=>view===document.querySelector("#view")),"The game canvas changed during a QA jump");
  }finally{await canvas.dispose();}
}

// The running save may be newer than the one chosen by the player.
export async function loadManualSave(page){
  const watch=await page.evaluateHandle(()=>{
    const cover=document.getElementById("arrival-loading");
    let appeared=!cover.hidden;
    const observer=new MutationObserver(entries=>{
      if(!cover.hidden||entries.some(e=>e.oldValue!==null))appeared=true;
    });
    observer.observe(cover,{attributes:true,attributeOldValue:true,attributeFilter:["hidden"]});
    return ()=>{observer.disconnect();return appeared;};
  });
  await applyInPlace(page,()=>page.locator(".save-slot[data-kind=manual] .save-load").first().click());
  assert.equal(await watch.evaluate(stop=>stop()),false,"manual load showed the arrival cover");
  await watch.dispose();
}
