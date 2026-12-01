// The OpenGame build ships the packed game assets unpacked: OpenGame refuses archives inside a game, and these are
// gzip as baked. src/client/unpack.ts reads either form. Usage: node tools/opengame-unpack.mjs [build folder]
import {readdirSync,readFileSync,writeFileSync,statSync} from "node:fs";
import {join} from "node:path";
import {gunzipSync} from "node:zlib";
const root=process.argv[2]??"dist";let files=0,from=0,to=0;
const walk=dir=>{for(const name of readdirSync(dir)){
  const path=join(dir,name);
  if(statSync(path).isDirectory()){walk(path);continue;}
  if(!/\.(rioped|riomo|rio)$/.test(name))continue;
  const bytes=readFileSync(path);if(bytes[0]!==0x1f||bytes[1]!==0x8b)continue;
  const raw=gunzipSync(bytes);writeFileSync(path,raw);files++;from+=bytes.length;to+=raw.length;
}};
walk(root);
console.log(`unpacked ${files} assets: ${(from/1048576).toFixed(1)} -> ${(to/1048576).toFixed(1)} MiB`);
