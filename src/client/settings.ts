// Player settings kept in this browser. Advanced water is the full coastal pipeline (FFT ocean, breakers, underwater
// and the post chain with temporal anti-aliasing). It is off by default until frame times are stable; the map's
// footer toggles it, and ?water=advanced or ?water=simple overrides the stored choice for one visit.
const KEY="rio-water";
function stored(){try{return localStorage.getItem(KEY);}catch{return null;}}
export const advancedWater=(new URLSearchParams(location.search).get("water")??stored())==="advanced";
/** Store the choice. The renderer is built for one water path, so the page reloads to apply it. */
export function setAdvancedWater(on:boolean){try{localStorage.setItem(KEY,on?"advanced":"simple");}catch{}location.reload();}
