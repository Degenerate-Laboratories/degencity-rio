// The compiled screenplay. `make story` writes the act files from game-content/story/screenplay.md.
import act0 from "./acts/act-0.json";
import act1 from "./acts/act-1.json";
import act5 from "./acts/act-5.json";
import type { ActScript, SceneScript } from "./types";

/** The prologue (act 0) is the campaign's opening. Act I is the earlier draft's, kept playable by `?story=1.xx`. Act V is
 *  the gang lead's, played mid-campaign through the story bridge (client/main.ts playStory). */
export const acts = [act0, act1, act5] as ActScript[];

const scenes = acts.flatMap((act) => act.scenes);
const actOf = (id: string) => id.split(".")[0];

export function findScene(id: string): SceneScript | undefined {
  return scenes.find((scene) => scene.id === id);
}

/** The scene that follows `id` in the same act. Undefined after an act's last scene and for an unknown id. */
export function nextScene(id: string): SceneScript | undefined {
  const index = scenes.findIndex((scene) => scene.id === id), next = scenes[index + 1];
  return index < 0 || !next || actOf(next.id) !== actOf(id) ? undefined : next;
}
