import { defineConfig, type Plugin } from "vite";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
// @ts-expect-error a plain JS module shared with the edge worker
import { devRooms } from "./scripts/dev-rooms.mjs";
// @ts-expect-error the packager is also a standalone Node script
import { prepareOpenGame } from "./tools/opengame-unpack.mjs";

function coreOfflineFile(path:string){
  if(path.startsWith("assets/")){
    if(!path.endsWith(".rioped"))return true;
    // The opener and dawn ride need these rigs before the cache can start its idle work.
    return /^assets\/(?:leo|luana(?:-towel)?|dani|tome|nando|coruja-(?:rider|big|lieutenant|young))(?:\.face)?-[\w-]+\.rioped$/.test(path);
  }
  return path==="index.html"||path==="world-credits.txt"||path==="art/story/manifest.json"
    ||/^(?:loading\/|sound\/home\/|sound\/story\/0\.|film\/cutscenes\/(?:santa-marta-fly-in|p02|p04)\.mp4$)/.test(path);
}

function localPerformanceLog():Plugin {
  return {
    name:"rio-local-performance-log",apply:"serve",
    config(_config,env){
      if(env.isPreview)return;
      let commit:string|undefined;
      try{
        commit=execFileSync("git",["rev-parse","--short","HEAD"],{cwd:import.meta.dirname,encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
      }catch{/* A source archive may have no git metadata. */}
      return {define:{"import.meta.env.VITE_RIO_PERF_BUILD":JSON.stringify(process.env.VITE_RIO_PERF_BUILD||commit||"")}};
    },
    configureServer(server){
      const dir=resolve(server.config.root,"artifacts/perf-logs");
      server.middlewares.use("/__perf",async(req,res)=>{
        if(req.method!=="POST"){res.setHeader("Allow","POST");res.writeHead(405).end();return;}
        const origin=req.headers.origin;
        if(req.headers["sec-fetch-site"]==="cross-site"||
           origin&&origin!=="http://"+req.headers.host&&origin!=="https://"+req.headers.host){
          res.writeHead(403).end();return;
        }

        let size=0;
        const chunks:Buffer[]=[];
        try{
          for await(const chunk of req){
            size+=chunk.length;
            if(size>64*1024){
              res.writeHead(413).end();
              return;
            }
            chunks.push(chunk);
          }
        }catch{res.writeHead(400).end();return;}

        let lines:string[],sessionId:string;
        try{
          lines=Buffer.concat(chunks).toString("utf8").trim().split("\n");
          const rows=lines.map(line=>JSON.parse(line));
          sessionId=rows[0]?.sessionId;
          if(typeof sessionId!=="string"||!(/^[0-9a-f]{32}$|^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/).test(sessionId)||
             rows.some(row=>row?.sessionId!==sessionId||!["sample","event"].includes(row.type))){
            res.writeHead(400).end();return;
          }
        }catch{res.writeHead(400).end();return;}

        try{
          await mkdir(dir,{recursive:true});
          await appendFile(join(dir,sessionId+".jsonl"),lines.join("\n")+"\n");
          res.writeHead(204).end();
        }catch{res.writeHead(500).end();}
      });
    },
  };
}

export default defineConfig(({ mode, command }) => ({
  // The separate gym/review build and authoring server keep the full exhibit catalogue.
  resolve: {alias: command==="build"?[{
    find: "./combat-asset-files", replacement: resolve(import.meta.dirname,"src/gyms/combat/city-asset-files.ts"),
  }]:[]},
  base: "./",
  // Agent worktrees and their builds live under .claude/: their writes must not reload the open game tab.
  server: { watch: { ignored: ["**/.claude/**", "**/dist/**", "**/test-results/**", "**/artifacts/perf-logs/**"] } },
  build: { assetsInlineLimit: 0 },
  plugins: [devRooms(), localPerformanceLog(), {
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
      const coreFiles:string[]=[],deferredFiles:string[]=[];
      let coreBytes=0,deferredBytes=0;
      for (const path of entries.sort()){
        const contents=await readFile(join(out,path));
        hash.update(path+"\0").update(contents);
        if(coreOfflineFile(path)){coreFiles.push(path);coreBytes+=contents.byteLength;}
        else{deferredFiles.push(path);deferredBytes+=contents.byteLength;}
      }
      const worker = await readFile("scripts/offline-worker.js","utf8");
      const lists="const coreFiles = "+JSON.stringify(coreFiles)+";\nconst deferredFiles = "+JSON.stringify(deferredFiles)+";\n";
      hash.update(lists).update(worker);
      await writeFile(join(out,"sw.js"),"const revision = "+JSON.stringify(hash.digest("hex").slice(0,20))+";\n"+lists+worker);
      console.log(`Offline cache · ${coreFiles.length} core files (${(coreBytes/1048576).toFixed(1)} MiB) · ${deferredFiles.length} deferred (${(deferredBytes/1048576).toFixed(1)} MiB)`);
    },
  }],
}));
