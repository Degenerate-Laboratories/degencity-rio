// Who is on the line: the name a call or caption shows, a line saying who they are to Léo, and a portrait shot in the
// game (scripts/capture-portraits.mjs and tools/portraits.py write public/art/portraits). Speakers not listed show
// their name alone.
const cards:Record<string,{name?:string;title:string;face?:string}>={
  "Léo":{title:"You",face:"leo"},
  "Mãe":{name:"Mom",title:"Léo’s mother",face:"mae"},
  "Tomé":{title:"Mob boss",face:"tome"},
  "Luana":{title:"Léo’s girlfriend",face:"luana"},
  "Nando":{title:"Léo’s best friend",face:"nando"},
  "Dani":{title:"Luana’s friend",face:"dani"},
  "Farofa":{title:"Léo’s dog",face:"farofa"},
  "Ferraz":{title:"Police captain",face:"ferraz"},
  "Seu Aurélio":{title:"Bar owner · rival crew",face:"aurelio"},
  "Aurélio":{title:"Bar owner · rival crew",face:"aurelio"},
  "Dona Bete":{title:"Print shop owner",face:"dona-bete"},
  "Luz":{title:"Kitchen · Farol do Lido",face:"luz"},
  "Sabiá":{title:"Radio repair",face:"sabia"},
  "Duda":{title:"Dispatcher · Farol do Lido"},
  "Pinho":{title:"Police officer"},
  "Coronel Bastos":{title:"Raid commander"},
};
export function castCard(who:string){
  const card=cards[who];
  return {name:card?.name??who,title:card?.title??"",face:card?.face&&new URL("./art/portraits/"+card.face+".webp",document.baseURI).href};
}
/** Dresses a caption box with the speaker's portrait and title; the box's text stays the plain line. */
export function dressCaption(box:HTMLElement,who?:string){
  const card=who?castCard(who):undefined;
  if(card?.title)box.dataset.title=card.title;else delete box.dataset.title;
  if(card?.face)box.style.setProperty("--face",`url("${card.face}")`);else box.style.removeProperty("--face");
}
