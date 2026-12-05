import farofaCall from "./assets/farofa-call.mp3?inline";

// The barking, the boot, the yelp and the whimper travel with the campaign code, even offline.
export const farofaSeconds=5.6;
let decoded:Promise<AudioBuffer>|undefined;

export function farofaBuffer(ctx:AudioContext) {
  if(!decoded){
    const base64=farofaCall.slice(farofaCall.indexOf(",")+1);
    const bytes=Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
    decoded=ctx.decodeAudioData(bytes.buffer).catch(error=>{decoded=undefined;throw error;});
  }
  return decoded;
}
