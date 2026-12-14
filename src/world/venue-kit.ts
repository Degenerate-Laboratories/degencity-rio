import * as T from "three/webgpu";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

type Finish = "mineral" | "paint" | "metal" | "glass" | "light" | "leaf";
type Primitive = "box" | "column" | "ball" | "blade" | "rounded";
type Rect = { x: number; z: number; w: number; d: number };
export type Point = [number, number, number];
// The last lamp of the city's fixed indoor pool can serve a streamed room between venues.
export const venueTaskLamp = "Indoor venues · task lamp";
export const venueLamps = ["Indoor venues · key", "Indoor venues · fill", venueTaskLamp] as const;

/** Reuse the fixed indoor lights for remote sets without reparenting or reordering
 * them. Adding a light would rebuild every lit pipeline in the city. */
export function borrowVenueLights(scene:T.Object3D, cues:readonly [at:{x:number;y:number;z:number}, color:number, power:number, range:number][]){
  const lamps=cues.map(([at,color,power,range],i)=>{
    const lamp=scene.getObjectByName(venueLamps[i]) as T.PointLight|undefined;
    if(!lamp?.parent||lamp.userData.borrowed)return;
    lamp.userData.borrowed=true;
    lamp.parent.worldToLocal(lamp.position.set(at.x,at.y,at.z));
    lamp.color.setHex(color);lamp.intensity=power;lamp.distance=range;
    return lamp;
  });
  return {
    lamps,
    release(){for(const l of lamps)if(l){l.intensity=0;l.userData.borrowed=false;}},
  };
}
export type VenueAnchor = { id: string; x: number; y: number; z: number };
export type VenuePlacement = { x: number; y: number; z: number; yaw: number };
type Part = { matrix: T.Matrix4; color: number };
type Batch = { shape: Primitive; finish: Finish; parent: T.Group; shadow: boolean; parts: Part[] };
const shapes = {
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

function labelTexture(text: string, width: number, height: number, background: string, ink: string) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  ctx.font = "600 " + Math.round(height * .55) + "px sans-serif";
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, height * .53, width * .93);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/** Shared instances for a neighbourhood of stationary sets. Repack only when a set, variant or shadow range changes. */
export class VenueBatches {
  readonly group = new T.Group();
  private readonly sources = new Set<Batch & { root: T.Group; active: boolean; casts: boolean }>();
  private readonly meshes = new Map<string, T.InstancedMesh>();
  private readonly materials = new Map<Finish, T.MeshStandardMaterial>();
  private readonly geometries = new Map<Primitive, T.BufferGeometry>();
  private readonly labels = new Map<string, T.Texture>();
  private dirty = false;

  attach(root: T.Group, batches: Iterable<Batch>) {
    const sources = Array.from(batches, batch => ({ ...batch, root, active: false, casts: false }));
    for (const source of sources) {
      for (const part of source.parts) part.matrix.premultiply(source.parent.matrixWorld);
      this.sources.add(source);
    }
    return () => {
      for (const source of sources) this.sources.delete(source);
      this.dirty = true;
    };
  }

  label(text: string, aspect: number, background: string, ink: string) {
    const width = 256, height = Math.max(32, Math.round(width * aspect));
    const key = JSON.stringify([text, height, background, ink]);
    let map = this.labels.get(key);
    if (!map) {
      map = labelTexture(text, width, height, background, ink);
      this.labels.set(key, map);
    }
    return map;
  }

  update(x: number, z: number) {
    for (const source of this.sources) {
      let active = source.root.visible;
      for (let parent: T.Object3D | null = source.parent; active && parent && parent !== source.root; parent = parent.parent) active = parent.visible;
      const dx = source.root.position.x - x, dz = source.root.position.z - z;
      const casts = active && source.shadow && dx * dx + dz * dz < 100 * 100;
      if (source.active !== active || source.casts !== casts) this.dirty = true;
      source.active = active;
      source.casts = casts;
    }
    if (!this.dirty) return;
    this.dirty = false;
    const buckets = new Map<string, { shape: Primitive; finish: Finish; casts: boolean; count: number; sources: Batch[] }>();
    for (const source of this.sources) {
      if (!source.active) continue;
      const { shape, finish, casts } = source, key = shape + finish + casts;
      let bucket = buckets.get(key);
      if (!bucket) buckets.set(key, bucket = { shape, finish, casts, count: 0, sources: [] });
      bucket.count += source.parts.length;
      bucket.sources.push(source);
    }
    const color = new T.Color();
    for (const mesh of this.meshes.values()) mesh.visible = false;
    for (const [key, { shape, finish, casts, count, sources }] of buckets) {
      let mesh = this.meshes.get(key);
      if (!mesh || mesh.instanceMatrix.count < count) {
        if (mesh) { mesh.removeFromParent(); mesh.dispose(); }
        let geometry = this.geometries.get(shape);
        if (!geometry) { geometry = shapes[shape](); this.geometries.set(shape, geometry); }
        let material = this.materials.get(finish);
        if (!material) { material = new T.MeshStandardMaterial(finishes[finish]); this.materials.set(finish, material); }
        mesh = new T.InstancedMesh(geometry, material, 2 ** Math.ceil(Math.log2(count)));
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.castShadow = casts;
        mesh.receiveShadow = true;
        this.meshes.set(key, mesh);
        this.group.add(mesh);
      }
      mesh.count = count;
      let index = 0;
      for (const source of sources) for (const part of source.parts) {
        mesh.setMatrixAt(index, part.matrix);
        mesh.setColorAt(index++, color.setHex(part.color));
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.visible = true;
    }
  }

  dispose() {
    for (const mesh of this.meshes.values()) mesh.dispose();
    for (const material of this.materials.values()) material.dispose();
    for (const geometry of this.geometries.values()) geometry.dispose();
    for (const label of this.labels.values()) label.dispose();
    this.meshes.clear();
    this.materials.clear();
    this.geometries.clear();
    this.labels.clear();
    this.sources.clear();
    this.group.clear();
    this.group.removeFromParent();
  }
}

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
  layer?: T.Group;
  elevation = 0;
  readonly anchors: VenueAnchor[] = [];
  private readonly batches = new Map<string, Batch>();
  private readonly meshes: T.Mesh[] = [];
  private readonly position = new T.Vector3();
  private readonly scale = new T.Vector3();
  private readonly rotation = new T.Quaternion();
  private readonly euler = new T.Euler();
  private readonly floors: (Rect & { height: number | ((x: number, z: number) => number) })[] = [];
  private readonly obstacles: Rect[] = [];
  private readonly solids: Rect[] = [];
  private readonly textures = new Set<T.Texture>();

  private readonly shared?:VenueBatches;
  constructor(shared?:VenueBatches){this.shared=shared;}
  /** Use the layer as the destination for parts of a static variant. */
  addLayer() {
    const group = new T.Group();
    this.group.add(group);
    return group;
  }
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
    const parent = this.layer ?? (this.inside ? this.inner : this.group);
    const longest = Math.max(width, height, depth);
    const middle = width + height + depth - longest - Math.min(width, height, depth);
    const large = longest >= 2 && middle >= 1;
    const shadow = finish !== "light" && (!this.shared || large);
    const key = shape + finish + parent.id + ":" + shadow;
    let batch = this.batches.get(key);
    if (!batch) {
      batch = { shape, finish, parent, shadow, parts: [] };
      this.batches.set(key, batch);
    }
    const matrix = new T.Matrix4().compose(this.position.set(x, y+this.elevation, z),
      this.rotation.setFromEuler(this.euler.set(rx, ry, rz)), this.scale.set(width, height, depth));
    batch.parts.push({ matrix, color });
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
  custom(geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0, sharedMap?: T.Texture) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y+this.elevation, z);
    mesh.receiveShadow = true;
    (this.layer ?? (this.inside ? this.inner : this.group)).add(mesh);
    this.meshes.push(mesh);
    for(const value of Object.values(material))if(value instanceof T.Texture && value !== sharedMap)this.textures.add(value);
    return mesh;
  }
  label(text: string, x: number, y: number, z: number, w: number, h: number, background = "#23413e", ink = "#fff4ce", emissive = false) {
    const map = this.shared?.label(text, h / w, background, ink)
      ?? labelTexture(text, 768, Math.max(64, Math.round(768 * h / w)), background, ink);
    const material=emissive?new T.MeshBasicMaterial({map,toneMapped:false}):new T.MeshStandardMaterial({map,roughness:.78});
    return this.custom(new T.PlaneGeometry(w, h), material, x, y, z, this.shared ? map : undefined);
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
    const materials = new Map<Finish, T.MeshStandardMaterial>();
    const color = new T.Color();
    if (!this.shared) for (const { shape, finish, parent, parts, shadow } of this.batches.values()) {
      let material = materials.get(finish);
      if (!material) { material = new T.MeshStandardMaterial(finishes[finish]); materials.set(finish, material); }
      const batch = new T.InstancedMesh(shapes[shape](), material, parts.length);
      parts.forEach((part, i) => { batch.setMatrixAt(i, part.matrix); batch.setColorAt(i, color.setHex(part.color)); });
      batch.receiveShadow = true;
      batch.castShadow = shadow;
      batch.computeBoundingSphere();
      parent.add(batch);
      this.meshes.push(batch);
    }
    if (this.inner.children.length || [...this.batches.values()].some(batch => batch.parent === this.inner)) this.group.add(this.inner);
    this.group.position.set(placement.x, placement.y, placement.z);
    this.group.rotation.y = placement.yaw;
    this.group.updateMatrixWorld(true);
    const detach = this.shared?.attach(this.group, this.batches.values());
    this.batches.clear();
    const c = Math.cos(placement.yaw), s = Math.sin(placement.yaw);
    const heightAt = (x: number, z: number) => {
      const dx = x - placement.x, dz = z - placement.z;
      const lx = dx*c - dz*s, lz = dx*s + dz*c;
      for (let i = this.floors.length - 1; i >= 0; i--) {
        const surface = this.floors[i];
        if (inRect(surface, lx, lz)) return placement.y + (typeof surface.height === "number" ? surface.height : surface.height(lx, lz));
      }
    };
    const blocks = (x: number, z: number, radius = .32, _height?: number) => {
      const dx = x - placement.x, dz = z - placement.z;
      const lx = dx*c - dz*s, lz = dx*s + dz*c;
      for (const rect of this.obstacles) if (inRect(rect, lx, lz, radius)) return true;
      for (const rect of this.solids) if (inRect(rect, lx, lz)) return heightAt(x,z) === undefined;
      return false;
    };
    return {
      group: this.group,
      anchors: this.anchors.map(a => ({ id: a.id, x: placement.x + c*a.x + s*a.z,
        y: placement.y+a.y, z: placement.z - s*a.x + c*a.z })),
      heightAt, blocks,
      contains: (x: number, z: number) => heightAt(x,z) !== undefined || blocks(x,z),
      dispose: () => {
        detach?.();
        const meshes = new Set(this.meshes);
        for (const group of [this.group, this.inner]) {
          for (const child of group.children) if (child instanceof T.Mesh) meshes.add(child);
        }
        const disposed = new Set<T.Material>();
        for (const m of meshes) {
          m.geometry.dispose();
          m.dispose();
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) disposed.add(mat);
        }
        disposed.forEach(mat => mat.dispose());
        this.textures.forEach(texture => texture.dispose());
        this.group.clear();
        this.group.removeFromParent();
      },
    };
  }
}
