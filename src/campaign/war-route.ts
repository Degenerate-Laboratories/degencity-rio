import type {CampaignState} from "./types";

export const warRoute=(s:CampaignState)=>s.track==="rival"||s.track==="gang";
