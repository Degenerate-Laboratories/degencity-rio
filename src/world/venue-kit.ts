import * as T from "three/webgpu";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

type Finish = "mineral" | "paint" | "metal" | "glass" | "light" | "leaf";
type Primitive = "box" | "column" | "ball" | "blade" | "rounded";
type Rect = { x: number; z: number; w: number; d: number };
export type Point = [number, number, number];
export type VenueAnchor = { id: string; x: number; y: number; z: number };
export type VenuePlacement = { x: number; y: number; z: number; yaw: number };
type Part = { matrix: T.Matrix4; color: T.Color };

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function inRect(rect: Rect, x: number, z: number, r = 0) {
  const dx = Math.max(Math.abs(x - rect.x) - rect.w / 2, 0);
  const dz = Math.max(Math.abs(z - rect.z) - rect.d / 2, 0);
  return dx * dx + dz * dz <= r * r;
}

export class VenueKit {
  readonly group = new T.Group();
  /** Parts and meshes added while `inside` is set: a room's furnishings, in a group of their own its owner can hide. */
  readonly inner = new T.Group();
  inside = false;
  elevation = 0;
  readonly anchors: VenueAnchor[] = [];
  private readonly batches = new Map<string, { shape: Primitive; finish: Finish; inside: boolean; parts: Part[] }>();
  private readonly floors: (Rect & { height: number | ((x: number, z: number) => number) })[] = [];
  private readonly obstacles: Rect[] = [];
  private readonly solids: Rect[] = [];
  private readonly textures = new Set<T.Texture>();

  anchor(id: string, x: number, y: number, z: number) {
    this.anchors.push({ id, x, y:y+this.elevation, z });
  }
  floor(x: number, z: number, w: number, d: number, height: number | ((x: number, z: number) => number)) {
    const base=this.elevation;
    this.floors.push({ x, z, w, d, height:typeof height==="number"?height+base:(lx,lz)=>height(lx,lz)+base });
  }
  block(x: number, z: number, w: number, d: number) {
    this.obstacles.push({ x, z, w, d });
  }
  // An explicit boundary stops pedestrians stepping off a raised dock into the bay.
  water(x: number, z: number, w: number, d: number) {
    this.solids.push({ x, z, w, d });
  }
  part(shape: Primitive, finish: Finish, color: number, x: number, y: number, z: number,
    width: number, height: number, depth: number, rx = 0, ry = 0, rz = 0) {
    const key = shape + finish + (this.inside ? " inside" : "");
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { shape, finish, inside: this.inside, parts: [] };
      this.batches.set(key, batch);
    }
    const matrix = new T.Matrix4().compose(new T.Vector3(x, y+this.elevation, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(width, height, depth));
    batch.parts.push({ matrix, color: new T.Color(color) });
  }
  box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish = "mineral") {
    this.part("box", finish, color, x, y, z, w, h, d);
  }
  wall(color: number, x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish = "mineral") {
    this.box(color, x, y, z, w, h, d, finish);
    this.block(x, z, w, d);
  }
  beam(color: number, a: Point, b: Point, r: number, finish: Finish = "metal") {
    const start = new T.Vector3(...a), end = new T.Vector3(...b);
    const axis = end.clone().sub(start);
    const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.clone().normalize());
    const euler = new T.Euler().setFromQuaternion(rotation);
    const mid = start.add(end).multiplyScalar(.5);
    this.part("column", finish, color, mid.x, mid.y, mid.z, r * 2, axis.length(), r * 2, euler.x, euler.y, euler.z);
  }
  custom(geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y+this.elevation, z);
    mesh.receiveShadow = true;
    (this.inside ? this.inner : this.group).add(mesh);
    for(const value of Object.values(material))if(value instanceof T.Texture)this.textures.add(value);
    return mesh;
  }
  label(text: string, x: number, y: number, z: number, w: number, h: number, background = "#23413e", ink = "#fff4ce", emissive = false) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = Math.max(64, Math.round(768 * h / w));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = "600 " + Math.round(canvas.height * .55) + "px sans-serif";
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height * .53, canvas.width * .93);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material=emissive?new T.MeshBasicMaterial({map,toneMapped:false}):new T.MeshStandardMaterial({map,roughness:.78});
    return this.custom(new T.PlaneGeometry(w, h), material, x, y, z);
  }
  plant(x: number, y: number, z: number, s: number, seed: number) {
    const rnd = random(seed);
    this.part("column", "mineral", 0x995e44, x, y + s * .24, z, .65*s, .48*s, .65*s);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + rnd() * .3, r = (.16 + rnd() * .2) * s;
      this.part("blade", "leaf", [0x315c3e,0x55744a,0x386948,0x65804a][i % 4],
        x + Math.sin(a)*r, y + (.62 + rnd()*.18)*s, z + Math.cos(a)*r,
        .19*s, (.76+rnd()*.62)*s, .07*s, .62+rnd()*.38, a);
    }
  }
  finish(placement: VenuePlacement) {
    const shape = {
      box: () => new T.BoxGeometry(1, 1, 1),
      rounded: () => new RoundedBoxGeometry(1,1,1,2,.09),
      column: () => new T.CylinderGeometry(.5, .5, 1, 12),
      ball: () => new T.SphereGeometry(.5, 12, 8),
      blade: () => new T.SphereGeometry(.5, 7, 4),
    };
    const finishes: Record<Finish, T.MeshStandardMaterialParameters> = {
      mineral: { roughness: .88 }, paint: { roughness: .44 },
      metal: { metalness: .57, roughness: .34 },
      glass: { metalness: .23, roughness: .19 }, leaf: { roughness: .81 },
      light: { emissive: 0xffbc72, emissiveIntensity: 1.15, roughness: .22 },
    };
    for (const { shape: key, finish, inside, parts } of this.batches.values()) {
      const batch = new T.InstancedMesh(shape[key](), new T.MeshStandardMaterial(finishes[finish]), parts.length);
      parts.forEach((part, i) => { batch.setMatrixAt(i, part.matrix); batch.setColorAt(i, part.color); });
      batch.receiveShadow = true;
      batch.castShadow = finish !== "light";
      batch.computeBoundingSphere();
      (inside ? this.inner : this.group).add(batch);
    }
    if (this.inner.children.length) this.group.add(this.inner);
    this.batches.clear();
    this.group.position.set(placement.x, placement.y, placement.z);
    this.group.rotation.y = placement.yaw;
    this.group.updateMatrixWorld(true);
    const c = Math.cos(placement.yaw), s = Math.sin(placement.yaw);
    const local = (x: number, z: number) => {
      const dx = x - placement.x, dz = z - placement.z;
      return [dx*c - dz*s, dx*s + dz*c];
    };
    const heightAt = (x: number, z: number) => {
      const [lx,lz] = local(x,z);
      const surface = this.floors.findLast(rect => inRect(rect, lx, lz));
      if (surface) return placement.y + (typeof surface.height === "number" ? surface.height : surface.height(lx, lz));
    };
    const blocks = (x: number, z: number, radius = .32, _height?: number) => {
      const [lx,lz] = local(x,z);
      if (this.obstacles.some(rect => inRect(rect, lx,lz,radius))) return true;
      return this.solids.some(rect => inRect(rect,lx,lz)) && heightAt(x,z) === undefined;
    };
    return {
      group: this.group,
      anchors: this.anchors.map(a => ({ id: a.id, x: placement.x + c*a.x + s*a.z,
        y: placement.y+a.y, z: placement.z - s*a.x + c*a.z })),
      heightAt, blocks,
      contains: (x: number, z: number) => heightAt(x,z) !== undefined || blocks(x,z),
      dispose: () => {
        const meshes = [...this.group.children, ...this.inner.children].filter((child): child is T.Mesh => child instanceof T.Mesh);
        const materials = new Set<T.Material>();
        for (const m of meshes) {
          m.geometry.dispose();
          m.dispose();
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) materials.add(mat);
        }
        materials.forEach(mat => mat.dispose());
        this.textures.forEach(texture => texture.dispose());
        this.group.clear();
        this.group.removeFromParent();
      },
    };
  }
}
