// Very-low-triangle copies of the converted vehicles, for the city's ambient traffic and responders.
// Usage: node tools/cars/lod.mjs <converted folder> [...] <out folder>     (needs gltfpack on PATH)
// Reads each <id>.json the converter wrote, and packs <id>.glb to about 5,000 triangles and <id>_wheel.glb to about 500.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
const folders = process.argv.slice(2), out = folders.pop();
fs.mkdirSync(out, { recursive: true });
/** The same model with no images. Traffic is drawn in flat material colours, so its maps would be dead weight. */
function plain(file) {
  const glb = fs.readFileSync(file), size = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + size).toString("utf8"));
  delete gltf.images; delete gltf.textures; delete gltf.samplers;
  const strip = o => { for (const k of Object.keys(o ?? {})) if (/Texture$/.test(k)) delete o[k]; };
  for (const m of gltf.materials ?? []) {
    strip(m); strip(m.pbrMetallicRoughness); delete m.extensions;
    // A tyre that took its colour from a map would be left white.
    if (/wheel|tire|tyre|rubber/i.test(m.name ?? "")) (m.pbrMetallicRoughness ??= {}).baseColorFactor = [0.04, 0.04, 0.045, 1];
  }
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
  const head = Buffer.alloc(20), rest = glb.subarray(20 + size);
  head.write("glTF"); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + json.length + rest.length, 8); head.writeUInt32LE(json.length, 12); head.write("JSON", 16);
  const temp = `${out}/.plain.glb`;
  fs.writeFileSync(temp, Buffer.concat([head, json, rest]));
  return temp;
}
for (const folder of folders) for (const file of fs.readdirSync(folder).filter(f => f.endsWith(".json"))) {
  const m = JSON.parse(fs.readFileSync(`${folder}/${file}`, "utf8"));
  for (const [name, tris, budget] of [[m.id, m.tris, 5000], [m.id + "_wheel", m.wheelTris, 500]]) {
    if (!tris || !fs.existsSync(`${folder}/${name}.glb`)) continue;
    const r = spawnSync("gltfpack", ["-i", plain(`${folder}/${name}.glb`), "-o", `${out}/${name}.glb`, "-cc", "-kn", "-km", "-si", String(Math.min(1, budget / tris)), "-sa", "-v"], { encoding: "utf8" });
    console.log(name.padEnd(18), (r.stdout.match(/output: .*?\((\d+) triangles/)?.[1] ?? "failed").padStart(6), "triangles", String(Math.round(fs.statSync(`${out}/${name}.glb`).size / 1024)).padStart(5), "KB");
  }
}
fs.rmSync(`${out}/.plain.glb`, { force: true });
