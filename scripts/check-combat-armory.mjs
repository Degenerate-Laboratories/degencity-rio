// Exercise every pack model through the court selector, including a disconnected static build.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

const base = process.argv[2] || "http://127.0.0.1:5173/gyms/combat/";
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu", "--mute-audio"] });
try {
  for (const backend of ["webgpu", "webgl2"]) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", error => errors.push(String(error)));
    const url = new URL(base);
    url.searchParams.set("renderer", backend);
    await page.goto(url.href);
    await page.waitForFunction(() => window.__gym, null, { timeout: 90000 });
    assert.equal(await page.locator("#renderer").textContent(), backend === "webgpu" ? "WebGPU" : "WebGL 2");
    await page.locator("#auto-reports").uncheck();
    await page.locator("#play").click();
    await page.evaluate(() => { document.exitPointerLock(); window.__gym.manual(); });
    await context.setOffline(true);
    const ids = await page.locator('#loadout optgroup').first().locator("option").evaluateAll(options => options.map(o => o.value));
    assert.equal(new Set(ids).size, 29);
    const geometry = new Set();
    for (const id of ids) {
      await page.locator("#loadout").selectOption(id);
      const equipped = await page.evaluate(async () => {
        const g = window.__gym;
        for (let i = 0; i < 3; i++) await g.tick(100);
        const fp = g.viewmodel.root.getObjectsByProperty("name", "court-muzzle").find(n => n.parent.visible);
        const shoulder = g.body.gun.getObjectsByProperty("name", "court-muzzle").find(n => n.parent.visible);
        const mesh = fp.parent.children[0];
        const before = g.sim.player.ammo;
        g.press("fire"); await g.tick(50);
        return { id: g.sim.selectedWeapon, delta: before - g.sim.player.ammo, geometry: mesh.geometry.uuid,
          indexed: mesh.geometry.index.count, sameGeometry: mesh.geometry === shoulder.parent.children[0].geometry,
          rotor: g.viewmodel.rotor?.rotation.z ?? 0, hp: g.sim.weapon.damage };
      });
      assert.equal(equipped.id, id);
      assert.equal(equipped.delta, 1, id + " fires");
      assert.ok(equipped.sameGeometry && equipped.indexed >= 300 && equipped.hp > 0, id + " art and damage");
      geometry.add(equipped.geometry);
      if (id === "minigun") assert.ok(equipped.rotor > 0);
    }
    assert.equal(geometry.size, ids.length, "each loadout has its own mesh");
    await page.keyboard.press("3");
    await page.keyboard.press("Enter");
    assert.deepEqual(await page.evaluate(() => [window.__gym.sim.selectedWeapon, window.__gym.sim.player.ammo, window.__gym.sim.opponentCount]), ["pump", 6, 10]);
    assert.deepEqual(errors, []);
    console.log(backend, "all 29 models equipped on both rigs and fired offline, rotor and retry passed");
    await context.close();
  }
} finally {
  await browser.close();
}
