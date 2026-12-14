import assert from "node:assert/strict";
import { milestones } from "../src/content/milestones.ts";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8787/");
const firstPost = milestones.find(post => !post.legacyMilestone);
const article = "/devblog/" + firstPost.id + "/";

async function check(path, status, { method = "GET", destination } = {}) {
  const response = await fetch(new URL(path, base), { method, redirect: "manual" });
  const description = method + " " + path;
  assert.equal(response.status, status, description);
  if (destination) {
    const location = new URL(response.headers.get("location"), base);
    assert.equal(location.href, new URL(destination, base).href, description);
  } else {
    assert.equal(response.headers.get("location"), null, description);
  }
  if (status === 405) assert.equal(response.headers.get("allow"), "GET, HEAD", description);
  if (path === "/?from=bookmark") {
    const html = await response.text();
    assert.match(html, /rel="canonical" href="https:\/\/degencity\.ai\/"/);
    assert.match(html, /href="\/play\/\?start=1"/);
    assert.match(html, /href="\/fonts\/anton\.woff2"/);
  } else {
    await response.body?.cancel();
  }
}

await check("/?from=bookmark", 200);
for (const path of ["/", "/play/", "/devblog/", "/review/", "/gyms/combat/", "/gyms/combat/workshop/", article, "/play/loading/cast.json", "/play/sw.js", "/fonts/anton.woff2"]) {
  await check(path, 200, { method: "HEAD" });
}
for (const [legacy, destination] of [
  ["/rio", "/"], ["/rio/", "/"], ["/rio/play", "/play/"], ["/rio/devblog/", "/devblog/"],
  ["/rio" + article, article], ["/rio/review/", "/review/"], ["/rio/journal.css", "/journal.css"],
  ["/cities/rio/old-game", "/play/"], ["/play", "/play/"], ["/rio.html", "/play/"],
]) {
  await check(legacy + "?source=old", 307, { destination: destination + "?source=old" });
}
for (const path of ["/api/room/rio", "/missing-page", "/rio/missing-page", "/rio/play/assets/missing.js", "/DEVLOG.md"]) {
  await check(path, 404);
}
for (const path of ["/", "/play/", "/rio/review/", "/cities/rio"]) {
  await check(path, 405, { method: "POST" });
}
console.log("Root hosting, public entries, legacy bookmarks and error responses passed for " + base.origin);
