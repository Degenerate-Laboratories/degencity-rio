import rigUrl from "./kinemiq-mannequin.glb?url";
import idle from "./idle.glb?url";
import walk from "./walk.glb?url";
import jog from "./jog.glb?url";
import sprint from "./sprint.glb?url";
import crouch from "./crouch.glb?url";
import crouchWalk from "./crouch-walk.glb?url";
import interact from "./interact.glb?url";

export { rigUrl };
export const previewActions = {
  idle: { label: "Idle", url: idle, once: false },
  walk: { label: "Walk", url: walk, once: false },
  jog: { label: "Jog", url: jog, once: false },
  sprint: { label: "Sprint", url: sprint, once: false },
  crouch: { label: "Crouch idle", url: crouch, once: false },
  "crouch-walk": { label: "Crouch walk", url: crouchWalk, once: false },
  interact: { label: "Interact", url: interact, once: true },
} as const;

export type PreviewAction = keyof typeof previewActions;
