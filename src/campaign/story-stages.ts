import type {CampaignState, Ending, Track} from "./types";
import type {PrologueCheckpoint} from "../story/checkpoint";
import {isEndingCut, savedEnding} from "./ending-cuts";

export type StoryStage = "start" | "prologue" | "dawn" | Track | "compound" | `ending-${Ending}`;
export interface GallerySave {
  campaign?: Partial<CampaignState>;
  prologue?: Partial<PrologueCheckpoint>;
  seenEndings?: unknown;
}

export function seenEndings(save: GallerySave): Ending[] {
  const seen = new Set(Array.isArray(save.seenEndings) ? save.seenEndings.filter(isEndingCut) : []);
  const state = save.campaign;
  const ending=savedEnding(state?.ending);
  if (state?.flags?.endingWatched && ending) seen.add(ending);
  return [...seen];
}

// In unlock order, oldest first. Named travel stops remember leads after the player switches.
export function unlockedStages(save: GallerySave): StoryStage[] {
  const stages: StoryStage[] = ["start"];
  const state = save.campaign;
  // "Tomorrow" opens after the apartment story, before the player takes the motorcycle.
  if (save.prologue?.scene==="0.08" && !state?.opening) stages.push("prologue");
  if (state?.opening && ["bike","crash","briefing","routes"].includes(state.opening)) {
    stages.push("prologue","dawn");
    const f = state.flags ?? {}, steps = state.steps ?? {};
    // Ending-preview checkpoints and early saves can omit the route and gate flags.
    const outcome=savedEnding(state.ending);
    const routeByEnding:Partial<Record<Ending,Track>>={ransom:"money",police:"police","rival-kill":"rival","rival-spare":"rival"};
    const track=state.track??(outcome && routeByEnding[outcome]);
    const leads: Record<Track, boolean> = {
      police: !!(f.travelPolice || f.policeClosed || steps.policeStep),
      rival: !!(f.travelRival || f.rivalClosed || steps.rival),
      money: !!(f.travelMoney || steps.moneyJob || steps.runsDone || f.paymentMeeting),
      gang: !!(f.travelGang || f.gangClosed || steps.gang),
    };
    for (const lead of Object.keys(leads) as Track[]) {
      if (leads[lead] && lead !== track) stages.push(lead);
    }
    if (track && Object.hasOwn(leads,track)) stages.push(track);
    if (f.compoundReached || f.ridgeWarned || f.ridgeCaptured || f.paymentVisit || f.escortArrived ||
        f.poolPhotoTaken || f.ridgeFront || f.ridgeEast || f.gateCrushed || (steps.raidCheckpoint ?? 0) >= 2 ||
        f.ransomPaid || f.poolScene || (outcome && outcome!=="deadline")) stages.push("compound");
  }
  for (const ending of seenEndings(save)) stages.push(`ending-${ending}`);
  return stages;
}
