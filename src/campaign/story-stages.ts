import type {CampaignState, Ending, Track} from "./types";
import type {PrologueCheckpoint} from "../story/checkpoint";
import {isEndingCut} from "./ending-cuts";

export type StoryStage = "start" | "prologue" | "dawn" | Track | "compound" | `ending-${Ending}`;
export interface GallerySave {
  campaign?: Partial<CampaignState>;
  prologue?: Partial<PrologueCheckpoint>;
  seenEndings?: unknown;
}

export function seenEndings(save: GallerySave): Ending[] {
  const seen = new Set(Array.isArray(save.seenEndings) ? save.seenEndings.filter(isEndingCut) : []);
  const state = save.campaign;
  if (state?.flags?.endingWatched && isEndingCut(state.ending)) seen.add(state.ending);
  return [...seen];
}

// In unlock order, oldest first. Named travel stops remember leads after the player switches.
export function unlockedStages(save: GallerySave): StoryStage[] {
  const stages: StoryStage[] = ["start"];
  const state = save.campaign;
  if (state?.opening || /^0\.0[1-8]$/.test(save.prologue?.scene ?? "")) stages.push("prologue");
  if (state?.opening && ["bike","crash","briefing","routes"].includes(state.opening)) {
    stages.push("dawn");
    const f = state.flags ?? {}, steps = state.steps ?? {};
    const leads: Record<Track, boolean> = {
      police: !!(f.travelPolice || f.policeClosed || steps.policeStep),
      rival: !!(f.travelRival || f.rivalClosed || steps.rival),
      money: !!(f.travelMoney || steps.moneyJob || steps.runsDone || f.paymentMeeting),
    };
    for (const lead of Object.keys(leads) as Track[]) {
      if (leads[lead] && lead !== state.track) stages.push(lead);
    }
    if (state.track && Object.hasOwn(leads,state.track)) stages.push(state.track);
    if (f.compoundReached || f.ridgeWarned || f.ridgeCaptured || f.paymentVisit || f.escortArrived ||
        f.poolPhotoTaken || f.ridgeFront || f.ridgeEast || f.gateCrushed || (steps.raidCheckpoint ?? 0) >= 2 ||
        f.ransomPaid || f.poolScene) stages.push("compound");
  }
  for (const ending of seenEndings(save)) stages.push(`ending-${ending}`);
  return stages;
}
