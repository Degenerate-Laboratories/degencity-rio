// make check-story-art PORT=4522 with the game running on that port.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const base = new URL(process.argv[2] || "http://127.0.0.1:4522/");
const offline = process.argv.includes("--offline");
const folder = new URL("../public/art/story/", import.meta.url);
const { pieces, ...extra } = JSON.parse(await readFile(new URL("manifest.json", folder)));
const stages = ["start", "prologue", "dawn", "police", "rival", "money", "compound",
  "ending-deadline", "ending-ransom", "ending-police", "ending-rival-kill", "ending-rival-spare"];
assert.deepEqual(extra, {});
assert.ok(Array.isArray(pieces) && pieces.length >= 36, "The complete gallery has at least 36 pieces");
assert.deepEqual([...new Set(pieces.map(p => p.stage))], stages);
assert.deepEqual((await readdir(folder)).sort(), ["manifest.json", ...pieces.map(p => p.id + ".webp")].sort());
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"] });
try {
  const page = await browser.newPage();
  if (offline) {
    await page.goto(base.href);
    await page.locator("#view[data-ready=true]").waitFor({ timeout: 150000 });
    await page.locator("#play").click();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 240000 });
    await page.context().setOffline(true);
    await page.reload();
    await page.locator("#view[data-ready=true]").waitFor({ timeout: 150000 });
    await page.locator("#play").click();
    assert.equal(await page.evaluate(() => navigator.onLine), false);
  } else {
    await page.goto(new URL("art/story/manifest.json", base).href);
  }
  const manifest = await page.evaluate(async url => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Manifest returned HTTP ${response.status}`);
    return response.json();
  }, new URL("art/story/manifest.json", base).href);
  assert.deepEqual(manifest, { pieces });
  const hashes = new Set();
  let bytes = 0;
  for (const [index, p] of pieces.entries()) {
    assert.deepEqual(Object.keys(p).sort(), ["caption", "id", "order", "src", "stage", "title"]);
    assert.match(p.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(p.src, "art/story/" + p.id + ".webp");
    assert.equal(p.order, (index + 1) * 10);
    for (const line of [p.title, p.caption]) assert.ok(line.trim() && !/[\r\n]/.test(line));
    const data = await readFile(new URL(p.id + ".webp", folder));
    assert.equal(data.toString("ascii", 0, 4), "RIFF");
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
    const digest = createHash("sha256").update(data).digest("hex");
    hashes.add(digest);
    bytes += data.length;
    const asset = await page.evaluate(async url => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Image returned HTTP ${response.status}`);
      const blob = await response.blob();
      const image = await createImageBitmap(blob);
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
      const result = {
        dims: [image.width, image.height],
        digest: Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join(""),
      };
      image.close();
      return result;
    }, new URL(p.src, base).href);
    assert.deepEqual(asset, { dims: [1920, 1080], digest }, p.id);
  }
  assert.equal(hashes.size, pieces.length, "Each illustration must be unique");
  console.log(`PASS ${pieces.length} unique 1920×1080 WebPs across ${stages.length} stages, ${(bytes / 1e6).toFixed(2)} MB. Manifest and all files decoded and matched SHA-256 in Chrome${offline ? " after an offline restart" : ""}.`);
} finally {
  await browser.close();
}
