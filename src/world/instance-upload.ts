import type {BufferAttribute} from "three";

/** Uploads the first n items of an attribute that changed this frame. Keep such attributes on static usage:
 * three.js re-uploads a DynamicDrawUsage attribute whole on every render pass (shadow cascades and scene alike).
 * The mesh's count governs drawing, so slots past n never show stale data. */
export function uploadFirst(attr:BufferAttribute,n:number){
  if(n<=0)return;
  const want=n*attr.itemSize,r=attr.updateRanges;
  // A range the renderer has not consumed yet (mesh culled or hidden since) is widened, never narrowed.
  if(r.length===1&&r[0].start===0)r[0].count=Math.max(r[0].count,want);
  else{attr.clearUpdateRanges();attr.addUpdateRange(0,want);}
  attr.needsUpdate=true;
}
