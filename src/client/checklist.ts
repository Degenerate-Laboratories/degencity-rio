// The owner's verdict on each quest step and cutscene, kept in this browser across test sessions and new games.
// Claude's replies ship in verify-notes.json: a reply newer than a mark asks for that step to be played again.
import replies from "../campaign/verify-notes.json";
import {questGroups} from "../campaign/quest-outline";

export type Mark={state:"ok"|"bad";note?:string;at:string};
type Reply={date:string;note:string};
const key="rio-checklist";
let marks:Record<string,Mark>={};
try{
  const saved:unknown=JSON.parse(localStorage.getItem(key)??"{}");
  if(saved&&typeof saved==="object")marks=saved as Record<string,Mark>;
}catch{/* A fresh list. */}
export const markOf=(id:string):Mark|undefined=>marks[id];
export const replyTo=(id:string):Reply|undefined=>(replies as Record<string,Reply>)[id];
export const retest=(id:string)=>!!marks[id]&&!!replyTo(id)&&replyTo(id)!.date>marks[id].at;
/** No state clears the mark. A note alone counts as broken. */
export function setMark(id:string,state?:Mark["state"],note=marks[id]?.note){
  if(state)marks[id]={state,note:note||undefined,at:new Date().toISOString()};else delete marks[id];
  try{localStorage.setItem(key,JSON.stringify(marks));}catch{/* Kept for this page. */}
}
const rows=()=>questGroups.flatMap(group=>group.rows.map(([id,title])=>({id,title,group:group.name})));
export const stepTitle=(id:string)=>rows().find(row=>row.id===id)?.title??id;
export function tally(){
  const all=rows(),ok=all.filter(row=>marks[row.id]?.state==="ok"&&!retest(row.id)).length,bad=all.filter(row=>marks[row.id]?.state==="bad").length;
  return {ok,bad,open:all.length-ok-bad,total:all.length};
}
/** What the owner pastes back to Claude. */
export function report(){
  const {ok,bad,open}=tally(),all=rows();
  const list=(title:string,pick:(id:string)=>boolean)=>{
    const chosen=all.filter(row=>pick(row.id));
    return chosen.length?["","## "+title,...chosen.map(row=>"- `"+row.id+"` "+row.group+" · "+row.title+(marks[row.id]?.note?" — "+marks[row.id].note:""))]:[];
  };
  return ["# Rio checklist · "+new Date().toISOString().slice(0,16).replace("T"," "),ok+" working · "+bad+" broken · "+open+" to check",
    ...list("Broken",id=>marks[id]?.state==="bad"),
    ...list("Fixed, play again",id=>marks[id]?.state!=="bad"&&retest(id)),
    ...list("Working",id=>marks[id]?.state==="ok"&&!retest(id)),
    ...list("To check",id=>!marks[id]),
  ].join("\n")+"\n";
}
