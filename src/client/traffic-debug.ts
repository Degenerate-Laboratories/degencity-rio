import type {createTraffic} from "../world/traffic";

/**
 * A toggleable on-screen readout of the ambient-traffic streaming, so the forward-bias tuning is judged from numbers,
 * not guesses. Off unless the page is opened with `?trafficdebug`; then it draws a small overlay (top-left) and logs one
 * compact line a second to the console, so the live spawn/despawn reach can be read off or pasted. Reads only the stats
 * the traffic already publishes to `group.userData` each frame — it never drives the sim.
 */
export function createTrafficDebug(traffic:ReturnType<typeof createTraffic>){
  const on=typeof location!=="undefined" && new URLSearchParams(location.search).has("trafficdebug");
  if(!on)return {update(){}};
  const box=document.createElement("output");
  box.className="traffic-debug";
  Object.assign(box.style,{position:"fixed",top:"8px",left:"8px",zIndex:"40",font:"11px/1.45 ui-monospace,monospace",
    background:"rgba(0,0,0,.62)",color:"#9fe9ff",padding:"6px 9px",borderRadius:"6px",whiteSpace:"pre",pointerEvents:"none"});
  document.body.append(box);
  let logged=0;
  return {update(now:number){
    const u=traffic.group.userData as Record<string,number>;
    const line=
      `spd ${u.streamSpeedKmh??0} km/h    cars ${u.activeCars??0} (${u.movingCars??0} moving)\n`+
      `reach   ahead ${u.reachAhead??0} m   behind ${u.reachBehind??0} m\n`+
      `present ahead ${u.aheadMax??0} m   behind ${u.behindMax??0} m\n`+
      `spawn-hide (fwd cone) ${u.hideAhead??0} m    retired ${u.retired??0}`;
    if(box.textContent!==line)box.textContent=line;
    if(now-logged>1000){logged=now;console.log("[traffic] "+line.replace(/\n/g," | "));}
  }};
}
