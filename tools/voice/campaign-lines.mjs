// Extract literal dialogue for recording. Runtime lookup uses the exact speaker and caption.
import {parseSync} from "rolldown/utils";
import fs from "node:fs";
const result=new Map();
function add(who,text){if(who&&who!=="Farofa"&&text)result.set(who+"|"+text,{who,text});}
function values(n){
  if(n?.type==="Identifier"&&n.name==="leader")return ["Seu Aurélio"];
  if(n?.type==="Literal"&&typeof n.value==="string")return [n.value];
  if(n?.type==="MemberExpression"&&n.object?.type==="ArrayExpression")return n.object.elements.flatMap(values);
  if(n?.type==="ConditionalExpression")return [...values(n.consequent),...values(n.alternate)];
  return [];
}
const files=fs.readdirSync("src/campaign").filter(f=>f.endsWith(".ts"));
files.push("../client/main.ts"); // The clinic discharges Léo through the city host.
for(const file of files){
  const {program}=parseSync(file,fs.readFileSync("src/campaign/"+file,"utf8"));
  function visit(n){
    if(!n||typeof n!=="object")return;
    if(n.type==="CallExpression"&&(["say","speak"].includes(n.callee?.name)||["say","sayNow"].includes(n.callee?.property?.name)||n.callee?.expression?.left?.property?.name==="sayNow"))
      for(const who of values(n.arguments[0]))for(const line of values(n.arguments[1]))add(who,line);
    if(n.type==="CallExpression"&&n.callee?.property?.name==="offerCall")
      for(const who of values(n.arguments[1]))for(const arg of n.arguments.slice(3))for(const line of values(arg))add(who,line);
    if(file==="rival.ts"&&n.type==="VariableDeclarator"&&n.id?.name==="alternatives")
      for(const line of values(n.init))add("Nando",line);
    if(n.type==="CallExpression" && n.callee.type==="Identifier"){
      if(n.callee.name==="closeRoute")for(const line of values(n.arguments[1]))add("Nando",line);
      if(n.callee.name==="setJob")for(const l of values(n.arguments[2]))add("Duda",l);
      if(n.callee.name==="claim")for(const l of values(n.arguments[3]))add("Léo",l);
      const i=({next:2,store:2})[n.callee.name];
      if(i!==undefined)for(const who of values(n.arguments[i]))for(const line of values(n.arguments[i+1]))add(who,line);
    }
    if(file==="dialogue.ts"&&n.type==="ObjectExpression"){
      const literal=key=>n.properties.find(p=>p.key?.name===key)?.value?.value;
      add(literal("who"),literal("ring"));
    }
    if(file==="dialogue.ts"&&n.type==="ArrayExpression"&&n.elements.length===3)
      for(const who of values(n.elements[1]))for(const line of values(n.elements[2]))add(who,line);
    for(const child of Object.values(n))if(Array.isArray(child))child.forEach(visit);else if(child&&typeof child==="object")visit(child);
  }
  visit(program);
}
console.log(JSON.stringify([...result.values()]));
