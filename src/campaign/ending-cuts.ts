// The ending films by id. Kept apart from ending-film.ts so the save can check an id without loading the film
// player (which reads the QA console, which builds saves: a cycle).
export const endingCutIds = ["deadline", "ransom", "rival-kill", "rival-spare", "police"] as const;
export type EndingCutId = typeof endingCutIds[number];
export function isEndingCut(value: unknown): value is EndingCutId {
  return endingCutIds.some(id => id === value);
}

const legacyEndings:Record<string,EndingCutId>={"Fetch":"ransom","The Yacht":"police","The Chair":"rival-kill","The Courier":"deadline"};
export function savedEnding(value:unknown):EndingCutId|undefined {
  if(isEndingCut(value))return value;
  if(typeof value==="string" && Object.hasOwn(legacyEndings,value))return legacyEndings[value];
}
