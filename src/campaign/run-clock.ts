/** Seconds as 12:34.5, with hours only when there are any. */
export function runClock(seconds:number){
  const t=Math.floor(seconds*10),h=Math.floor(t/36000),m=Math.floor(t/600)%60,s=(t%600/10).toFixed(1).padStart(4,"0");
  return h?`${h}:${String(m).padStart(2,"0")}:${s}`:`${m}:${s}`;
}
