import {uiText} from "./ui-text";
import * as T from "three/webgpu";

/**
 * Léo's phone in his right hand, in first person. It rides the boxing rig (fp-fists.ts): a held pose in place of the
 * guard, written in the bake's space (the eye at the origin, x right, y up, -z ahead), and the handset as a prop on the
 * hand's frame. `down` is out of sight under the frame, `look` holds the screen up to read, `ear` takes the call.
 */
type Hold = "down" | "look" | "ear";
export function createFpPhone(fists: { pose: Float32Array | undefined; carry(object?: T.Object3D): void }) {
  const canvas = document.createElement("canvas"); canvas.width = 180; canvas.height = 380;
  const c = canvas.getContext("2d")!, map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
  // The hand's frame: x along the fingers, y toward the index finger, z out of the back of the hand. The handset lies
  // on the curled fingers, its top toward the fingertips and its screen facing out of the palm.
  const phone = new T.Group(), set = new T.Group();
  set.position.set(.092, .004, -.05);
  set.add(new T.Mesh(new T.BoxGeometry(.15, .072, .009), new T.MeshStandardMaterial({ color: 0x14161a, roughness: .35, metalness: .5 })));
  const screen = new T.Mesh(new T.PlaneGeometry(.066, .141), new T.MeshBasicMaterial({ map, toneMapped: false }));
  screen.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -1)));
  screen.position.z = -.0062;
  set.add(screen); phone.add(set);

  function draw(kind: "ring" | "call", seconds = 0) {
    const w = canvas.width, h = canvas.height, disc = (x: number, y: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#27405a"); sky.addColorStop(1, "#0d1620");
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    c.fillStyle = "#fff"; c.textAlign = "center"; c.font = "600 32px sans-serif"; c.fillText("Luana", w / 2, 52);
    c.font = "17px sans-serif"; c.fillStyle = "#b9c8d6";
    c.fillText(kind === "ring" ? uiText("Calling…") : `0:${String(Math.floor(seconds)).padStart(2, "0")}`, w / 2, 78);
    disc(w / 2, 150, 46, "#e58a6a");
    c.fillStyle = "#fff"; c.font = "700 46px sans-serif"; c.fillText("L", w / 2, 167);
    if (kind === "ring") disc(w / 2 + 44, 318, 26, "#35c46a");
    disc(kind === "ring" ? w / 2 - 44 : w / 2, 318, 26, "#e0463c");
    map.needsUpdate = true;
  }

  // One side of a pose: the wrist, the forearm's direction into it, and the hand's frame from its finger line and the
  // way the back of the hand faces.
  const side = (wrist: number[], fore: number[], along: number[], back: number[]) => {
    const x = new T.Vector3(...along).normalize(), z = new T.Vector3(...back).normalize(), y = z.clone().cross(x).normalize();
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z.crossVectors(x, y)));
    return [...wrist, ...new T.Vector3(...fore).normalize().toArray(), q.x, q.y, q.z, q.w];
  };
  const left = side([-.3, -.75, -.2], [0, 1, 0], [0, 1, 0], [-1, 0, 0]);
  const poses: Record<Hold, Float32Array> = {
    down: Float32Array.from([...left, ...side([.2, -.62, -.3], [0, 1, -.3], [0, .9, -.4], [.14, -.28, -.95]), 0]),
    look: Float32Array.from([...left, ...side([.06, -.17, -.42], [-.2, .5, -.84], [-.05, .96, -.28], [.12, -.24, -.96]), 0]),
    ear: Float32Array.from([...left, ...side([.225, -.1, -.2], [.05, .95, -.3], [-.12, .9, .42], [1, 0, .1]), 0]),
  };
  const now = Float32Array.from(poses.down);
  let hold: Hold = "down", shown: "ring" | "call" = "ring", clock = 0, out = false;
  return {
    /** Where the phone is held, and what its screen shows. */
    show(next: Hold, kind: "ring" | "call" = shown) {
      hold = next;
      if (kind !== shown || !out) { shown = kind; clock = 0; draw(kind); }
    },
    update(dt: number) {
      const to = poses[hold], away = hold === "down" && Math.abs(now[11] - to[11]) < .01;
      if (away) { if (out) { out = false; fists.pose = undefined; fists.carry(); } return; }
      if (!out) { out = true; now.set(poses.down); fists.carry(phone); }
      // The two hand frames ease on the short way round.
      for (const o of [6, 16]) if (now[o] * to[o] + now[o + 1] * to[o + 1] + now[o + 2] * to[o + 2] + now[o + 3] * to[o + 3] < 0) for (let j = 0; j < 4; j++) now[o + j] = -now[o + j];
      const k = Math.min(1, dt * 7);
      for (let i = 0; i < now.length; i++) now[i] += (to[i] - now[i]) * k;
      fists.pose = now;
      if (shown === "call" && Math.floor(clock) !== Math.floor(clock += dt)) draw("call", clock);
    },
  };
}
