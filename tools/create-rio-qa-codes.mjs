import {randomBytes,createHash} from "node:crypto";
import {existsSync,writeFileSync} from "node:fs";

const reference=".env.rio-cheats";
if(existsSync(reference))throw new Error("Save the current local QA reference before rotating the codes.");
const commands=[
  "exit","0.01","0.02","0.03","0.04","0.05","0.06","0.07","0.08","dawn","crash","leads",
  "police","march","rival","assault","dispatch","buyback","ridge","courier","cash","late",
  "weapon:sidearm","weapon:carbine","weapon:pump","weapon:compact","weapon:marksman","weapon:knife",
];
const hashes={},lines=[];
for(const command of commands){
  const code="RIO-"+randomBytes(8).toString("hex").toUpperCase();
  hashes[createHash("sha256").update(code).digest("hex")]=command;
  lines.push("RIO_"+command.toUpperCase().replaceAll(/[^A-Z0-9]/g,"_")+"="+code);
}
writeFileSync(reference,lines.join("\n")+"\n",{flag:"wx",mode:0o600});
writeFileSync("src/client/qa-console-hashes.json",JSON.stringify(hashes,null,2)+"\n");
console.log("Wrote",lines.length,"codes to",reference,"and their digests to the game manifest.");
