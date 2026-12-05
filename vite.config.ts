import { defineConfig } from "vite";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
// @ts-expect-error a plain JS module shared with the edge worker
import { devRooms } from "./scripts/dev-rooms.mjs";
// @ts-expect-error the packager is also a standalone Node script
import { prepareOpenGame } from "./tools/opengame-unpack.mjs";

export default defineConfig(({ mode, command }) => ({
  // The separate gym/review build and authoring server keep the full exhibit catalogue.
  resolve: {alias: command==="build"?[{
    find: "./combat-asset-files", replacement: resolve(import.meta.dirname,"src/gyms/combat/city-asset-files.ts"),
  }]:[]},
  base: "./",
  // Agent worktrees and their builds live under .claude/: their writes must not reload the open game tab.
  server: { watch: { ignored: ["**/.claude/**", "**/dist/**", "**/test-results/**"] } },
  build: { assetsInlineLimit: 0 },
  plugins: [devRooms(), {
    name: "rio-offline-world", apply: "build",
    async writeBundle(options) {
      const out = resolve(options.dir ?? "dist");
      if (mode === "opengame") await prepareOpenGame(out);
      const entries: string[] = [];
      async function scan(relative: string) {
        for (const entry of await readdir(join(out,relative),{withFileTypes:true})) {
          const path = relative ? relative + "/" + entry.name : entry.name;
          if (entry.isDirectory()) await scan(path);
          else if (entry.isFile() && path !== "sw.js") entries.push(path);
        }
      }
      await scan("");
      const hash = createHash("sha256");
      for (const path of entries.sort()) hash.update(path+"\0").update(await readFile(join(out,path)));
      const worker = await readFile("scripts/offline-worker.js","utf8");
      hash.update(worker);
      await writeFile(join(out,"sw.js"),"const revision = "+JSON.stringify(hash.digest("hex").slice(0,20))+";\nconst files = "+JSON.stringify(entries)+";\n"+worker);
    },
  }],
}));
