// Player settings kept in this browser. Advanced water is the full coastal pipeline (FFT ocean, breakers, underwater
// and the post chain with temporal anti-aliasing). It is off by default until frame times are stable; the map's
// footer toggles it, and ?water=advanced or ?water=simple overrides the stored choice for one visit.
const KEY="rio-water";
function stored(){try{return localStorage.getItem(KEY);}catch{return null;}}
export const advancedWater=(new URLSearchParams(location.search).get("water")??stored())==="advanced";
/** Store the choice. The renderer is built for one water path, so the page reloads to apply it. */
export function setAdvancedWater(on:boolean){try{localStorage.setItem(KEY,on?"advanced":"simple");}catch{}location.reload();}

// Chaos mode: the police response has teeth (src/client/heat.ts) and the game keeps a survival clock. Off by default;
// the map's footer toggles it at once, and ?chaos=1 or ?chaos=0 overrides the stored choice for one visit.
const CHAOS="rio-chaos";
function storedChaos(){try{return localStorage.getItem(CHAOS);}catch{return null;}}
export const chaos={
  on:(new URLSearchParams(location.search).get("chaos")??storedChaos())==="1",
  set(on:boolean){this.on=on;try{localStorage.setItem(CHAOS,on?"1":"0");}catch{}},
  /** Longest survival in seconds in this browser, and a new time to compare with it. */
  best(seconds=0){let best=0;try{best=Number(localStorage.getItem(CHAOS+"-best"))||0;if(seconds>best)localStorage.setItem(CHAOS+"-best",String(best=seconds));}catch{}return Math.max(best,seconds);},
};
