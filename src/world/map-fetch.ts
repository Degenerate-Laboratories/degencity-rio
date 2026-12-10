import districtsURL from "./data/districts.json?url";
import frontagesURL from "./data/frontage-plans.json?url";
import regionalURL from "./data/regional.json?url";

// The loading screen imports this before main, so the map files download beside the game's code instead of after it.
// No top-level await here: map-data.ts awaits the result. Node tools (SSR) read the JSON imports in map-data.ts instead.
const get=(url:string)=>fetch(url).then(r=>{if(!r.ok)throw Error("Map data "+r.status+" "+url);return r.json();});
export const mapData=import.meta.env.SSR?undefined:Promise.all([get(districtsURL),get(frontagesURL),get(regionalURL)]);
