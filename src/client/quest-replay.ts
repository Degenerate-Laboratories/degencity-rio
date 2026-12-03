// Keep entry snapshots outside the soft account, so restoring one never nests its own history.
const key="rio-qa-quest-entries";
type Entry={id:string;save:string};
function load():Entry[]{
  try{
    const value:unknown=JSON.parse(sessionStorage.getItem(key)??"[]");
    return Array.isArray(value)?value.filter(e=>e&&typeof e.id==="string"&&typeof e.save==="string"):[];
  }catch{return [];}
}
let entries=load();
function keep(){
  try{sessionStorage.setItem(key,JSON.stringify(entries));}catch{/* Still usable on this page. */}
}
export function rememberQuest(id:string,save:string){
  if(entries.some(e=>e.id===id))return;
  entries.push({id,save});keep();
}
export function hasQuestEntry(id:string){return entries.some(e=>e.id===id);}
export function questEntry(id:string){
  const entry=entries.find(e=>e.id===id);
  if(entry)try{return JSON.parse(entry.save);}catch{/* Fall back to the prepared mission. */}
}
export function rewindEntries(id?:string){
  const index=entries.findIndex(e=>e.id===id);
  entries=entries.slice(0,index+1);keep();
}

// Coverage survives rewinds, while the restored campaign carries only its own choices.
const coverageKey="rio-qa-tested-choices";
const tested = new Map<string,Set<string>>();
try{
  const data=JSON.parse(sessionStorage.getItem(coverageKey)??"{}");
  for(const [id,labels] of Object.entries(data))
    if(Array.isArray(labels))tested.set(id,new Set(labels.filter((v):v is string=>typeof v==="string")));
}catch{/* Start a new local coverage record. */}
export function recordChoices(choices:Record<string,string>|undefined){
  if(!choices)return;
  let changed=false;
  for(const [id,label] of Object.entries(choices)){
    const labels=tested.get(id)??new Set<string>();
    if(!labels.has(label)){labels.add(label);tested.set(id,labels);changed=true;}
  }
  if(changed)try{sessionStorage.setItem(coverageKey,JSON.stringify(Object.fromEntries([...tested].map(([id,labels])=>[id,[...labels]]))));}catch{}
}
export function testedChoices(id:string){return [...(tested.get(id)??[])];}
export function resetQuestHistory(){
  rewindEntries();tested.clear();
  try{sessionStorage.removeItem(coverageKey);}catch{}
}
