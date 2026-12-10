// Screenshot from a helicopter over Ladeira dos Tabajaras. Needs `make dev PORT=4410`.
import {chromium} from "../node_modules/@playwright/test/index.mjs";
const b=await chromium.launch({channel:"chrome",args:["--use-angle=metal","--enable-gpu","--mute-audio"]});
const p=await b.newPage({viewport:{width:1280,height:800}});
const yaw=Math.atan2(-1285+879,5559-5037);
await p.goto(`http://127.0.0.1:4410/?pos=-879,5559,${yaw.toFixed(2)}`);
await p.locator("#play:not([disabled])").click({timeout:120000});await p.waitForTimeout(8000);
await p.keyboard.press("Slash");await p.keyboard.press("KeyX");await p.locator('[aria-label="Test code"]').fill("heli1");await p.keyboard.press("Enter");
await p.locator(".heli-hud").waitFor({timeout:60000});await p.waitForTimeout(2000);
await p.keyboard.down("Space");await p.waitForTimeout(16000);await p.keyboard.up("Space");
await p.screenshot({path:"artifacts/tabajaras/after.png"});console.log("flying");
await b.close();
