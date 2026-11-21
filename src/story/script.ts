// The compiled screenplay. `make story` writes the act files from game-content/story/screenplay.md.
import act1 from "./acts/act-1.json";
import type { ActScript, SceneScript } from "./types";

export const acts = [act1] as ActScript[];

const scenes = acts.flatMap((act) => act.scenes);

export function findScene(id: string): SceneScript | undefined {
  return scenes.find((scene) => scene.id === id);
}

/** The scene that follows `id`, across act boundaries. Undefined after the last scene and for an unknown id. */
export function nextScene(id: string): SceneScript | undefined {
  const index = scenes.findIndex((scene) => scene.id === id);
  return index < 0 ? undefined : scenes[index + 1];
}
