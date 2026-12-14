// Every model in the game on one floor, for review: each .glb and .rioped in src, plus the weapons built in code.
// Laid out by folder in rows, each scaled to fit a 2 m cell with its real size in the label. Click a label to fly to it.
import * as T from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { loadCastMember } from "../client/cast";
import { createWeaponArt } from "../gyms/combat/weapon-art";
import { weaponChoices } from "../gyms/combat/weapons";
import { createReviewRenderer } from "./renderer";

// Vite globs also find Git-ignored files. The driving references have no distribution licence.
const files = import.meta.glob<string>([
  "../**/*.glb", "../**/*.rioped", "!../gyms/driving/assets/ref/**",
], { query: "?url", import: "default" });
type Entry = { group: string; name: string; load: (signal: AbortSignal) => Promise<T.Object3D> };
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const entries: Entry[] = [
  ...Object.entries(files).map(([path, url]) => ({
    group: path.replace(/^\.\.\//, "").replace(/\/[^/]*$/, ""), name: path.split("/").pop()!,
    load: async (signal: AbortSignal) => path.endsWith(".rioped")
      ? (await loadCastMember(new URL(await url(), location.href), signal)).vrm.scene
      : (await gltf.loadAsync(await url())).scene,
  })),
  ...weaponChoices.map(([id, w]) => ({ group: "weapons (built in code)", name: `${id} · ${w.label}`, load: async () => createWeaponArt(id) })),
].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));

export function mountAllZoo(container: HTMLElement): () => void {
  container.innerHTML = `<section style="position:relative;height:calc(100vh - 120px)"><canvas style="width:100%;height:100%;display:block"></canvas>
    <ul data-list style="position:absolute;top:8px;left:8px;bottom:8px;width:300px;overflow:auto;margin:0;padding:8px 8px 8px 28px;background:#000a;color:#eee;font:12px system-ui"></ul></section>`;
  const canvas = container.querySelector("canvas")!, list = container.querySelector<HTMLElement>("[data-list]")!;
  const abort = new AbortController(), scene = new T.Scene(), camera = new T.PerspectiveCamera(45, 1, 0.05, 2000);
  scene.background = new T.Color(0x9fb3c4);
  scene.add(new T.HemisphereLight(0xffffff, 0x6b6250, 2.2));
  const sun = new T.DirectionalLight(0xffffff, 2.5); sun.position.set(30, 60, 20); scene.add(sun);
  const cell = 2.6, perRow = 12, groups = [...new Set(entries.map(e => e.group))];
  const floor = new T.GridHelper(400, 400 / cell, 0x445566, 0x667788); floor.position.set(perRow * cell / 2, 0, 0); scene.add(floor);
  let renderer: T.WebGPURenderer | undefined, controls: OrbitControls | undefined, z = 0;
  const flyTo = (x: number, zz: number) => { controls!.target.set(x, 0.8, zz); camera.position.set(x + 2.5, 2.2, zz + 4); };

  void (async () => {
    renderer = await createReviewRenderer(canvas);
    if (abort.signal.aborted) return renderer.dispose();
    controls = new OrbitControls(camera, canvas);
    const resize = () => { const r = canvas.getBoundingClientRect(); renderer!.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); };
    resize(); new ResizeObserver(resize).observe(canvas);
    flyTo(cell * 3, 0); camera.position.set(-10, 25, 25);
    renderer.setAnimationLoop(() => { controls!.update(); renderer!.render(scene, camera); });
    for (const group of groups) {
      list.insertAdjacentHTML("beforeend", `<li style="list-style:none;margin:10px 0 4px -20px;font-weight:600">${group}</li>`);
      entries.filter(e => e.group === group).forEach((e, i) => {
        const x = (i % perRow) * cell, at = z + Math.floor(i / perRow) * cell, li = document.createElement("li");
        li.textContent = e.name + " …"; li.style.cursor = "pointer"; li.onclick = () => flyTo(x, at); list.append(li);
        e.load(abort.signal).then(model => {
          if (abort.signal.aborted) return;
          const size = new T.Box3().setFromObject(model).getSize(new T.Vector3()), fit = Math.min(1, cell * 0.85 / Math.max(size.x, size.y, size.z, 0.01));
          // ponytail: big things (buses, boats) are shrunk to the cell; the label keeps their real size.
          model.scale.multiplyScalar(fit);
          const box = new T.Box3().setFromObject(model);
          model.position.set(x - (box.min.x + box.max.x) / 2, -box.min.y, at - (box.min.z + box.max.z) / 2);
          scene.add(model);
          li.textContent = `${e.name} · ${size.x.toFixed(1)}×${size.y.toFixed(1)}×${size.z.toFixed(1)} m${fit < 1 ? " (shrunk)" : ""}`;
        }, err => { li.textContent = `${e.name} · failed: ${err.message ?? err}`; li.style.color = "#f88"; });
      });
      z += Math.ceil(entries.filter(e => e.group === group).length / perRow) * cell + cell;
    }
  })();
  return () => { abort.abort(); renderer?.setAnimationLoop(null); controls?.dispose(); renderer?.dispose(); };
}
