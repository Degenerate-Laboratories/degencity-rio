import type { Scene } from "three";
import type { DistrictId } from "../world/geography";
import type { DialogueChapter } from "../dialogue/player";
import type { loadCastMember } from "./cast";

interface Anchor { id:string; x:number; y:number; z:number }
interface Encounter { district:DistrictId; anchor:string; actor:string; chapter:string; line:string; yaw?:number }
const indexUrl = new URL("./campaign/index.json",document.baseURI);
function local(path:string) {
  const url = new URL(path,indexUrl);
  if (!url.href.startsWith(new URL(".",indexUrl).href)) throw Error("Campaign assets must be local to the campaign directory.");
  return url;
}

// The writer's ordered encounters refer to venue IDs and independently packed media.
export class Encounters {
  private readonly index:Promise<Encounter[]>;
  private loading?:AbortController;
  private playback?:AbortController;
  private member?:Awaited<ReturnType<typeof loadCastMember>>;
  private chapter?:DialogueChapter;
  private spot?:Anchor;
  private anchors:Anchor[]=[];
  private district?:DistrictId;
  private next=0;
  private pending=false;
  constructor(private scene:Scene, private caption:(s:string)=>void) {
    this.index = fetch(indexUrl).then(async response=>{
      if (!response.ok) throw Error("Campaign index is unavailable.");
      const data = await response.json();
      if (data.version!==1 || !Array.isArray(data.encounters)) throw Error("Unsupported campaign index.");
      return data.encounters;
    });
  }
  async arrive(district:DistrictId, anchors:Anchor[]) {
    this.clear();
    this.district=district; this.anchors=anchors;
    const request = this.loading=new AbortController();
    try {
      const e=(await this.index)[this.next];
      if (!e || request.signal.aborted || e.district!==district) return;
      const spot=anchors.find(a=>a.id===e.anchor);
      if (!spot) throw Error("Unknown character anchor "+e.anchor);
      const [cast,dialogue]=await Promise.all([import("./cast"),import("../dialogue/player")]);
      const chapter=await dialogue.loadChapter(local(e.chapter),request.signal);
      if (!chapter.lines.some(line=>line.id===e.line)) throw Error("Missing packed dialogue line.");
      const member=await cast.loadCastMember(local(e.actor),request.signal);
      if (request.signal.aborted) { member.dispose(); return; }
      this.member=member; this.spot=spot; this.chapter=chapter;
      member.vrm.scene.position.set(spot.x,spot.y,spot.z);
      member.vrm.scene.rotation.y=e.yaw??0;
      this.scene.add(member.vrm.scene);
    } catch(error) { if (!request.signal.aborted) { console.warn(error); this.caption("Character scene unavailable."); } }
  }
  near(x:number,z:number) { return !!this.spot && Math.hypot(this.spot.x-x,this.spot.z-z)<3.5; }
  async speak(x:number,z:number) {
    if (!this.near(x,z)||!this.member||!this.chapter||this.pending) return;
    this.pending=true;
    const signal=(this.playback=new AbortController()).signal;
    try {
      const entry=(await this.index)[this.next];
      const {playLine}=await import("../dialogue/player");
      if (signal.aborted || !this.member || !this.chapter) return;
      const line=await playLine(this.chapter,entry.line,{actor:this.member.vrm.scene,
        expressions:this.member.vrm.expressionManager,caption:this.caption,signal});
      const reason=await line.finished;
      if (reason==="ended" && !signal.aborted) {
        this.next++; void this.arrive(this.district!,this.anchors);
      } else if (reason==="error" && !signal.aborted) this.caption("Voice playback interrupted. Press F to replay.");
    } catch(error) { if (!signal.aborted) { console.warn(error); this.caption("Voice playback unavailable. Press F to retry."); } }
    finally { if (this.playback?.signal===signal) this.pending=false; }
  }
  update(dt:number) { this.member?.vrm.update(dt); }
  /** Playtest: cut the line being said and move on to the next encounter, as if it had ended. */
  skip() {
    if (!this.pending) return false;
    this.stop(); this.next++; void this.arrive(this.district!,this.anchors);
    return true;
  }
  stop() { this.playback?.abort(); this.playback=undefined; this.pending=false; this.caption(""); }
  clear() {
    this.stop(); this.loading?.abort(); this.member?.dispose(); this.member=undefined;
    this.spot=undefined; this.chapter=undefined;
  }
}
