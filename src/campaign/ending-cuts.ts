// The ending films by id. Kept apart from ending-film.ts so the save can check an id without loading the film
// player (which reads the QA console, which builds saves: a cycle).
const cuts = ["deadline", "ransom", "rival-kill", "rival-spare", "police"] as const;
export type EndingCutId = typeof cuts[number];
export function isEndingCut(value: unknown): value is EndingCutId {
  return cuts.some(id => id === value);
}
