import {createHash} from "node:crypto";
import {chmodSync, existsSync, readFileSync, writeFileSync} from "node:fs";

const reference=".env.rio-cheats", guide="RIO-CHEATS.md", manifest="src/client/qa-console-hashes.json";
const sections=[
  ["Play the endings", "Jump into the last playable beat of each ending.", [
    ["end1","ending:yacht","The Yacht · Watch the betrayal, helicopter departure and yacht."],
    ["end2","ending:chair","The Chair · Sit with Aurélio and Luana, then follow the table prompts."],
    ["end3","ending:fetch","Fetch · Play the paid ransom ending through the last shot at home."],
    ["end4","ending:courier","The Courier · Watch the deadline ending immediately."],
  ]],
  ["Police route · The Yacht", "Follow Ferraz from the station to the ridge.", [
    ["cop1","police","Enter the station and show Ferraz the gold."],
    ["cop2","police:cell","Read the empty evidence hook in the holding cell."],
    ["cop3","march","Report to the drum truck at the march."],
    ["cop4","police:choice","Decide what to do with Ferraz’s parcel at the support van."],
    ["cop5","police:convoy","Board the helicopter above the raid column on Rua Gustavo Sampaio."],
    ["cop6","police:raid","Watch the tank cross the gate and cover the yard with the door gun."],
  ]],
  ["Rival crew · The Chair", "Pick up Aurélio’s story at a specific job.", [
    ["gang1","rival","Meet Seu Aurélio at his bar."],
    ["gang2","rival:suv","Reach Aurélio’s stalled SUV and start the rescue."],
    ["gang3","rival:ledger","Read the blue ledger after the rescue."],
    ["gang4","rival:vans","Meet the crew vans before the assault."],
    ["gang5","assault","Unhook the east gate and enter the compound."],
  ]],
  ["Independent route · Fetch", "Earn freely, call Tomé or jump to the handoff.", [
    ["pay1","dispatch","Start independent free roam."],
    ["pay2","money:last-run","Start independent free roam with R$75,040."],
    ["pay3","buyback","Call Tomé from the phone with the full ransom available."],
    ["pay4","money:meeting","Meet Tomé at the gate and confirm payment."],
    ["pay5","money:departure","Watch the gate handoff and Luana’s answer after payment."],
  ]],
  ["Opening ride and ridge", "Use these to test who drives, inspect the clue or choose a lead.", [
    ["ride1","dawn","Meet Nando at Léo’s motorcycle and choose the driver."],
    ["ride2","crash","Inspect the visor and box at the first bend."],
    ["ride3","leads","Choose one of the four leads at the bend."],
    ["hill1","ridge","Approach Alto da Coruja before committing to a route."],
    ["clock1","courier","Play the last ten game minutes before the deadline."],
  ]],
  ["Apartment and prologue", "The number is the scene number.", [
    ["skip1","breakfast","Start the morning ride to Farol do Lido."],
    ["skip2","lunch","Meet Nando at the table in Copacabana."],
    ["skip3","breakfast:choice","Choose a lead at Farol do Lido after the meal with Nando."],
    ["skip4","finale","Jump to your current route’s finale."],
    ["intro1","0.01","Sunday · balcony call and apartment cleanup."],
    ["intro2","0.02","Home · Luana arrives."],
    ["intro3","0.03","Don’t Touch My Stuff · the shower and the bag."],
    ["intro4","0.04","Thrown From a Car · the necklace conversation."],
    ["intro5","0.05","Lights Out."],["intro6","0.06","Three Knocks."],
    ["intro7","0.07","The Owls · Tomé and his crew."],["intro8","0.08","Tomorrow · the handoff to dawn."],
  ]],
  ["Test utilities", "These change the current test session.", [
    ["playtest","playtest","Start the game again at dawn, past the accepted prologue, in the test save. Space does the marked step (travel, the interaction, the fight). V marks the step working, Z marks it broken with a note. Map → Quest progression is the checklist."],
    ["toolazytodrive","travel-assist","Skip any trip: Space (Enter while driving) takes you to the current mission objective in your test save. The map's fast travel stops come back."],
    ["gamedev","travel-assist","Same as toolazytodrive, for testing: skip any trip to the objective."],
    ["godmode","god","Léo takes no damage, carries every weapon and never runs out of rounds, in this test session."],
    ["replaygod","quest-replay","Open Map → Quest progression and replay any mission or ending."],
    ["heli1","helicopter","Board a helicopter above your current position. Space lifts off. C descends. F exits after landing. Esc returns to where you boarded."],
    ["back0","exit","Return to your regular campaign."],
    ["ehtiro","action:gunfire","Fire a burst of the distant night gunfire right now, wherever you are, to hear it on demand."],
    ["cash1","cash","Set the test wallet to R$100,040."],
    ["late1","late","Move the current test campaign to eight game minutes before the deadline."],
  ]],
  ["Weapons", "Add one weapon to the test loadout.", [
    ["gun1","weapon:sidearm","Sidearm."],["gun2","weapon:carbine","Carbine."],
    ["gun3","weapon:pump","Pump shotgun."],["gun4","weapon:compact","Compact firearm."],
    ["gun5","weapon:marksman","Marksman rifle."],["knife1","weapon:knife","Knife."],
  ]],
  ["Car shop", "Customise a code-modelled car, then spawn it. Replaces the old per-car spawn codes.", [
    ["carshop","action:carshop","Open the car shop: pick a model, wheels, accessories, lamps and paint on a turntable, then spawn it."],
  ]],
];

// Retain previously issued digests so an existing note or bookmark keeps working.
const hashes=JSON.parse(readFileSync(manifest,"utf8"));
const env=[],seen=new Set(),md=["# Rio quest jumps", "", "Press **/** then **X**, type a code and press **Enter**. Uppercase and lowercase both work. Each jump uses a separate test save in this tab. Use `back0` to return to your regular campaign.", ""];
for(const [title,intro,rows] of sections){
  md.push("## "+title,"",intro,"","| Code | Where it takes you |","| --- | --- |");
  for(const [code,command,description] of rows){
    const hash=createHash("sha256").update(code.toUpperCase()).digest("hex");
    // A command may have more than one code (toolazytodrive and gamedev); each code names one command.
    if(seen.has(code)||!/^[a-z]+(?: [a-z]+)*[0-9]*$/.test(code)||hashes[hash]&&hashes[hash]!==command)throw Error("Conflicting QA command: "+command);
    const key="RIO_"+command.toUpperCase().replaceAll(/[^A-Z0-9]/g,"_"),alias=env.some(line=>line.startsWith(key+"="));
    seen.add(code);hashes[hash]=command;
    env.push(key+(alias?"_"+code.toUpperCase().replaceAll(/[^A-Z0-9]/g,"_"):"")+"="+(code.includes(" ")?JSON.stringify(code):code));
    md.push("| `"+code+"` | "+description+" |");
  }
  md.push("");
}
for(const [file,body] of [[reference,env.join("\n")+"\n"],[guide,md.join("\n")]]){
  if(!existsSync(file)||readFileSync(file,"utf8")!==body)writeFileSync(file,body,{mode:0o600});
  chmodSync(file,0o600);
}
writeFileSync(manifest,JSON.stringify(hashes,null,2)+"\n");
console.log("Prepared "+seen.size+" shortcuts and their private Markdown reference.");
