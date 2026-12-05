// OpenGame disallows nested archives, so the baked assets ship without their gzip; the client accepts either. The
// cast models are meshopt-compressed instead (opengame-pack.mjs), which keeps the build small enough to upload as
// one archive: past 200 MiB the OpenGame CLI sends files one by one, and every such upload has stopped in its scan.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { packGlb } from "./opengame-pack.mjs";

export async function prepareOpenGame(root) {
  rmSync(join(root, "geography/rio-map.zip"), { force: true });
  let files = 0, packed = 0, unpacked = 0;
  async function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isFile() && /\.(rioped|riomo|rio)$/.test(entry.name)) {
        const bytes = readFileSync(path);
        if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) continue;
        const raw = gunzipSync(bytes), out = entry.name.endsWith(".rioped") ? await packGlb(raw) : raw;
        writeFileSync(path, out);
        files++;
        packed += bytes.length;
        unpacked += out.length;
      }
    }
  }
  await walk(root);
  console.log(`Unpacked ${files} assets from ${(packed / 1048576).toFixed(1)} to ${(unpacked / 1048576).toFixed(1)} MiB`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await prepareOpenGame(process.argv[2] ?? "dist");
}
