import {createHash} from "node:crypto";
import {cheatGroups} from "../src/client/cheats.ts";
import hashes from "../src/client/qa-console-hashes.json" with {type:"json"};

const seen=new Set(), reached=new Set();
const cheats=cheatGroups.flatMap(group=>group.items);
for(const {code} of cheats){
  // Match command() in src/client/qa-console.ts, including its handling of numbered codes.
  const normalized=code.trim().toUpperCase().replace(/\s+/g," ").replace(/^([A-Z]+)[\s-]+(\d{1,2})$/, "$1$2");
  if(seen.has(normalized)){
    console.error(`Duplicate cheat code: ${JSON.stringify(code)}`);
    process.exitCode=1;
  }
  seen.add(normalized);
  const digest=createHash("sha256").update(normalized).digest("hex");
  if(!Object.hasOwn(hashes,digest)){
    console.error(`Unrecognized cheat code: ${JSON.stringify(code)}`);
    process.exitCode=1;
  }else reached.add(hashes[digest]);
}
const unlisted=[...new Set(Object.values(hashes))].filter(id=>!reached.has(id)).sort();
console.log(`Checked ${cheats.length} cheat codes in ${cheatGroups.length} groups.`);
console.log(`IDs without a listed code (${unlisted.length}): ${unlisted.join(", ")||"none"}`);
