// OpenGame disallows nested archives. The client accepts either encoding of the baked assets.
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

export function prepareOpenGame(root) {
  rmSync(join(root, "geography/rio-map.zip"), { force: true });
  let files = 0, packed = 0, unpacked = 0;
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(path);
      } else if (entry.isFile() && /\.(rioped|riomo|rio)$/.test(entry.name)) {
        const bytes = readFileSync(path);
        if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) continue;
        const raw = gunzipSync(bytes);
        writeFileSync(path, raw);
        files++;
        packed += bytes.length;
        unpacked += raw.length;
      }
    }
  }
  walk(root);
  console.log(`Unpacked ${files} assets from ${(packed / 1048576).toFixed(1)} to ${(unpacked / 1048576).toFixed(1)} MiB`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  prepareOpenGame(process.argv[2] ?? "dist");
}
