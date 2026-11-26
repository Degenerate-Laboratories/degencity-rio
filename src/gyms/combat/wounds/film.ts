// Floor pooling: the workshop's floor film (blood-fluid.js createFloorFilm: deposit, face transfer with mobility and
// adhesion, ageing, flush, and its wet shading) on a few local patches the whole court shares. A patch is anchored where
// blood first lands away from the others and lent again, oldest first, once it has dried; its pool is then left as a
// stain decal. The court lends one patch more than it has bodies, and a body bleeding where no patch reaches takes one
// from a body holding two, so every bleeding body gets a pool; with no body waiting, a body bleeding in a second spot may
// take the spare. A lent pool keeps its exact shape as dried blood: its cells are copied to a dried slot of the atlas
// with no fresh coat, and only the oldest dried pool, when its slot is needed, is left as a stain decal. One RG8 atlas
// holds every patch and one mesh holds a quad per slot, so the film is a single draw, and one per-frame cell budget
// bounds its CPU time however many bleed.
// The workshop floor is one level plane; the court has steps, cover and props. A cell holds blood only where the court's
// floor lies at its patch's height, probed when blood first reaches it, so a pool on a barrier stops at its edges.
import * as THREE from "three/webgpu";
import type { V3 } from "../sim";
import { cameraPosition, dot, max, mix, normalize, positionWorld, pow, reflect, sin, smoothstep, texture, uv, vec2, vec3, vec4 } from "three/tsl";

type N = any; // TSL typings in @types/three 0.187 do not follow swizzles well.

/** Cells per side and cell size (m): 96 cells of 4 cm span 3.84 m. */
export const FILM_GRID = 96;
export const FILM_CELL = 0.04;
const SIZE = FILM_GRID * FILM_CELL, HALF = SIZE / 2, AREA = FILM_CELL * FILM_CELL, CELLS = FILM_GRID * FILM_GRID;
/** Atlas rows per patch: its cells start one row in, so two dry gutter rows part neighbouring patches and the shader's
 * gradient taps (a texel and a little jitter out) never filter in another patch's edge. */
const ROWS = FILM_GRID + 2;
/** 30 Hz steps per patch (the workshop steps its film every second 60 Hz tick); the film floats 1.5 mm over its floor. */
const DT = 1 / 30, LIFT = 0.0015;
/** Cells visited per frame by every patch together (about 0.16 ms); a patch past it waits for the next frame and catches
 * up. A large pool's transfer pass runs in bands of rows over several frames and is applied once it is complete. */
const BUDGET = 3500;
/** Deposits more than LEVEL (m) off a patch's floor belong to another patch or to the decals. */
const LEVEL = 0.03;
/** A patch is anchored only on floor that does not drop away within FLAT (m) of the landing point: blood on the edge
 * of cover or on a sloped barrier goes to the decals, while blood at the foot of a wall pools against it. */
const FLAT = 0.12;
/** A patch may be lent again once it has stopped spreading and has taken no blood for DRY_AFTER s; a body's own patch
 * may follow its blood elsewhere once it has taken none of it for MOVED s. */
const DRY_AFTER = 8, MOVED = 1.5;
/** Viscosity 1 (blood-settings.js): one substep, and a film pins below an 0.085 mm step per cell. The workshop moves 0.17
 * of a difference across each of 4 faces, which spreads a pool into a diamond; here 0.15 crosses each face and 0.075 each
 * corner (pinned at sqrt 2 the step), so pools round out to octagons and a donor never gives more than 0.9. A film
 * counts as still once no transfer moves STILL of the pin step. */
const MOBILITY = 0.15, CORNER = 0.075, PIN = AREA * 0.000085, STILL = 0.02, AGEING = 60;
/** Depth (m) past which a cell takes no more blood, only a fresh surface (a parcel holds more than a cell does, so a
 * cell short of it takes the whole parcel). A grade-3 outlet pours about 0.6 l/s for as long as the body has blood, far
 * more than a body holds; with the pin step the pool under one outlet stops growing at about 1-1.5 m across. */
const SATURATED = 0.0015;
/** A pool fed by several outlets would reach the patch's square border; from RIM (m) off the anchor it soaks away,
 * faster further out, and past REACH no cell holds blood, so it ends in a soft round edge inside the patch (and a step
 * of the largest pool visits at most 82 x 82 cells). */
const RIM = 1.2, REACH = 1.6;
/** Floor probes per frame for the whole court: a cell not yet probed stays closed until its turn. */
const PROBES = 32;
/** Cell support: not probed yet, floor at the patch's height, or no floor there (a wall, a drop, the inside of a prop). */
const UNKNOWN = 0, FLOOR = 1, CLOSED = 2;

/** Each cell's share soaked away per step by its distance from the anchor (0 inside RIM); -1 past REACH. */
const SOAK = new Float32Array(CELLS);
for (let i = 0; i < CELLS; i++) {
  const r = Math.hypot((i % FILM_GRID + 0.5) * FILM_CELL - HALF, (Math.floor(i / FILM_GRID) + 0.5) * FILM_CELL - HALF);
  SOAK[i] = r > REACH ? -1 : r > RIM ? 0.3 * ((r - RIM) / (REACH - RIM)) ** 2 : 0;
}

/** Where the oldest dried pool was, once its slot is needed again: a stain decal takes its place. */
export type Retire = (x: number, z: number, ground: number, radius: number) => void;

/** A lent patch's pool, left in place as dried blood: its atlas rows, where its quad lies, and its centre and the
 * radius holding nine tenths of its cells (for the decal it becomes). */
interface Dried { slot: number; used: boolean; x: number; z: number; ground: number; cx: number; cz: number; radius: number; at: number }

interface Patch {
  slot: number; anchored: boolean; x: number; z: number; ground: number;
  /** The body whose blood anchored the patch (undefined for blood poured with no body). */
  owner: object | undefined;
  /** Film time of the last deposit (a saturated cell's too), and the patch's own unstepped time. */
  last: number; bank: number;
  volume: Float64Array; fresh: Float64Array; change: Float64Array; freshChange: Float64Array; support: Uint8Array;
  /** Cells that may hold blood: x0..x1, z0..z1 inclusive (empty when x0 > x1). */
  x0: number; x1: number; z0: number; z1: number;
  moving: boolean; dirty: boolean; wetCells: number; ageing: number; ageTicks: number;
  /** Ageing of the fresh coat since the last flush, applied by the flush. */
  decay: number;
  /** An unfinished transfer pass: its next row (-1 between passes), its box and whether it has moved blood so far. */
  row: number; px0: number; px1: number; pz0: number; pz1: number; passMoving: boolean;
}

export class FloorFilm {
  readonly patches: Patch[] = [];
  readonly dried: Dried[] = [];
  /** Bodies that bleed now: one of them that holds no patch keeps the last free patch from a body that holds one. */
  bleeding: () => Iterable<object> = () => [];
  /** Side of a patch (m). */
  readonly size = SIZE;
  /** Every patch's quad; an unanchored patch's quad is collapsed to a point. */
  readonly mesh: THREE.Mesh;
  /** Volume (m^3) taken since the last clear, the part of it saturated cells and pool rims let soak away, and deposits
   * left to the decals (no patch at that height or free). */
  taken = 0;
  overflow = 0;
  refused = 0;
  private readonly bytes: Uint8Array;
  private readonly film: THREE.DataTexture;
  private time = 0;
  private turn = 0;
  private probes = 0;
  private floor: (at: V3) => number = () => 0;
  private readonly probe = { x: 0, y: 0, z: 0 };

  /** count: patches the court lends out (one more than it has bodies, so a bleeding body always finds one); as many
   * dried pools as it has bodies stay in place after their patch is lent again. */
  constructor(scene: THREE.Scene, private readonly retire: Retire, count: number) {
    const dry = Math.max(1, count - 1), slots = count + dry, height = slots * ROWS;
    this.bytes = new Uint8Array(FILM_GRID * height * 2);
    const film = this.film = new THREE.DataTexture(this.bytes, FILM_GRID, height, THREE.RGFormat);
    film.magFilter = film.minFilter = THREE.LinearFilter;
    film.needsUpdate = true;
    const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    material.name = "Blood floor film";
    const texel: N = vec2(1 / FILM_GRID, 1 / height), world: N = positionWorld;
    // Subcell roughness breaks up the smooth contact line of small splashes.
    const at: N = (uv() as N).add(sin(world.zx.mul(83).add(sin(world.xz.mul(51)))).mul(texel.mul(0.12)));
    const coat: N = texture(film, at), depth: N = coat.r, wet: N = coat.g;
    const depthAt = (dx: number, dy: number) => (texture(film, at.add(texel.mul(vec2(dx, dy)))) as N).r;
    const east = depthAt(1, 0), west = depthAt(-1, 0), north = depthAt(0, 1), south = depthAt(0, -1);
    const normal: N = normalize(vec3(east.sub(west).mul(-0.7), 1, north.sub(south).mul(-0.7)));
    // The contact line follows the depth blurred with the gradient taps: a lone 4 cm cell reads as a drop, not a tile.
    const edge: N = depth.mul(0.5).add(east.add(west).add(north).add(south).mul(0.125));
    const view: N = normalize((cameraPosition as N).sub(world));
    const glancing = pow(max(0, dot(normal, view)).oneMinus(), 4);
    const skylight = smoothstep(-0.12, 0.5, (reflect(view.negate(), normal) as N).y);
    const highlight = pow(max(0, dot(normal, normalize(view.add(vec3(3, 7, 6).normalize())))), mix(22, 85, wet));
    const dense = smoothstep(0.1, 0.78, depth);
    const fresh = mix(vec3(0.43, 0.012, 0.033), vec3(0.057, 0.002, 0.012), dense);
    const old = mix(vec3(0.105, 0.02, 0.013), vec3(0.035, 0.005, 0.007), dense);
    const liquid: N = mix(old, fresh, wet)
      .add(vec3(0.29, 0.3, 0.34).mul(wet.mul(glancing.mul(0.7).add(0.065)).add(0.015)).mul(skylight))
      .add(vec3(0.82, 0.68, 0.63).mul(highlight).mul(wet.mul(0.965).add(0.035)));
    material.colorNode = vec4(liquid, 1);
    material.opacityNode = smoothstep(0.026, 0.085, edge);
    material.maskNode = edge.greaterThanEqual(0.026);
    // Corners (-x -z, +x -z, -x +z, +x +z) of each quad, facing up; its uv covers the slot's own rows of the atlas (u
    // runs with x, v with z, one texel per cell). Patches take the first slots, dried pools the rest; the dried quads
    // come first in the index, so a fresh pool spreading over an old one is drawn over it.
    const geometry = new THREE.BufferGeometry(), coords = new Float32Array(slots * 8), index: number[] = [];
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(slots * 12), 3).setUsage(THREE.DynamicDrawUsage));
    for (let slot = 0; slot < slots; slot++) for (let v = 0; v < 4; v++) coords.set([v & 1, (slot * ROWS + 1 + (v >> 1) * FILM_GRID) / height], slot * 8 + v * 2);
    for (let k = 0; k < slots; k++) {
      const slot = (k + count) % slots;
      index.push(4 * slot, 4 * slot + 2, 4 * slot + 1, 4 * slot + 1, 4 * slot + 2, 4 * slot + 3);
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(coords, 2));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = "Blood floor film";
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    for (let slot = 0; slot < count; slot++) {
      this.patches.push({ slot, anchored: false, x: 0, z: 0, ground: 0, owner: undefined, last: 0, bank: 0,
        volume: new Float64Array(CELLS), fresh: new Float64Array(CELLS), change: new Float64Array(CELLS), freshChange: new Float64Array(CELLS),
        support: new Uint8Array(CELLS), x0: FILM_GRID, x1: -1, z0: FILM_GRID, z1: -1, moving: false, dirty: false, wetCells: 0, ageing: 0, ageTicks: 0, decay: 1,
        row: -1, px0: 0, px1: -1, pz0: 0, pz1: -1, passMoving: false });
    }
    for (let k = 0; k < dry; k++) this.dried.push({ slot: count + k, used: false, x: 0, z: 0, ground: 0, cx: 0, cz: 0, radius: 0, at: 0 });
  }

  /** Blood of owner (the bleeding body) that reached the floor at (x, z) over a floor at height ground; false leaves it
   * to the stain decals. */
  deposit(x: number, z: number, ground: number, amount: number, owner?: object) {
    // A parcel reads its floor before it lands, so its height may be off where a patch has already probed the cell.
    let patch: Patch | undefined, index = -1;
    for (const p of this.patches) {
      const i = p.anchored ? this.cell(p, x, z) : -1;
      if (i >= 0 && (Math.abs(ground - p.ground) <= LEVEL || p.support[i] === FLOOR || (p.support[i] === UNKNOWN && this.open(p, i)))) { patch = p; index = i; break; }
    }
    if (!patch && (patch = this.lend(x, z, ground, owner))) index = this.cell(patch, x, z);
    if (!patch) { this.refused++; return false; }
    const kept = patch.volume[index] < SATURATED * AREA ? amount : 0;
    this.taken += amount;
    this.overflow += amount - kept;
    patch.ageing = AGEING;
    patch.dirty = true;
    patch.last = this.time;
    // A saturated cell's blood soaks away, but it keeps the surface fresh.
    patch.fresh[index] = Math.min(patch.volume[index] + kept, patch.fresh[index] + amount);
    if (!kept) return true;
    const cx = index % FILM_GRID, cz = Math.floor(index / FILM_GRID);
    patch.support[index] = FLOOR;
    patch.volume[index] += kept;
    patch.x0 = Math.min(patch.x0, cx); patch.x1 = Math.max(patch.x1, cx);
    patch.z0 = Math.min(patch.z0, cz); patch.z1 = Math.max(patch.z1, cz);
    patch.moving = true;
    return true;
  }

  /** floor: the court's floor height under a point (CombatSim.floorBelow), for the cells blood spreads into and the
   * landing points of new patches. Call before the frame's deposits. */
  update(dt: number, floor: (at: V3) => number) {
    this.time += dt;
    this.floor = floor;
    this.probes = 0;
    // Patches take turns starting the frame; past the budget the rest keep their time for the next frame. A patch is
    // written to the atlas (which applies the ageing) once on a frame it completed a step, so a pour landing every frame
    // costs one write per step; a write costs about a quarter of a transfer per cell.
    const count = this.patches.length;
    let work = 0, upload = false;
    this.turn = (this.turn + 1) % count;
    for (let k = 0; k < count; k++) {
      const patch = this.patches[(this.turn + k) % count];
      if (!patch.anchored) continue;
      patch.bank = Math.min(patch.bank + dt, 4 * DT);
      let stepped = false;
      while (patch.bank >= DT && work < BUDGET) {
        work += this.step(patch, BUDGET - work);
        if (patch.row >= 0) break;
        patch.bank -= DT;
        stepped = true;
      }
      if (stepped && patch.dirty) { work += this.flush(patch) / 4; upload = true; }
    }
    if (upload) this.film.needsUpdate = true;
  }

  /** Boot draws the film once (an empty film draws nothing) so its pipelines exist before Play. */
  warm(on: boolean) {
    this.mesh.visible = on || this.shown();
  }

  clear() {
    for (const patch of this.patches) this.empty(patch);
    for (const pool of this.dried) { pool.used = false; this.quad(pool.slot); }
    this.bytes.fill(0);
    this.film.needsUpdate = true;
    this.time = this.taken = this.overflow = this.refused = 0;
  }

  stats() {
    let volume = 0, wetCells = 0;
    for (const patch of this.patches) {
      wetCells += patch.wetCells;
      for (let z = patch.z0; z <= patch.z1; z++) for (let x = patch.x0, i = z * FILM_GRID + x; x <= patch.x1; x++, i++) volume += patch.volume[i];
    }
    return { patches: this.patches.filter(p => p.anchored).length, wetCells, volume, taken: this.taken, overflow: this.overflow, refused: this.refused,
      dried: this.dried.filter(pool => pool.used).length };
  }

  /** The cell of patch p under (x, z), or -1 past its reach. */
  private cell(p: Patch, x: number, z: number) {
    const cx = Math.floor((x - p.x + HALF) / FILM_CELL), cz = Math.floor((z - p.z + HALF) / FILM_CELL);
    if (cx < 0 || cz < 0 || cx >= FILM_GRID || cz >= FILM_GRID) return -1;
    const index = cz * FILM_GRID + cx;
    return SOAK[index] < 0 ? -1 : index;
  }

  /** A patch for blood landing away from every patch: a free one (a body that holds a patch leaves the last free one
   * to a bleeding body that holds none, and takes it while none waits), else the one that dried longest ago, else, for
   * a body that holds none, the least recently fed pool of a body that holds two, else the body's own pool its blood no
   * longer reaches. A lent pool stays as dried blood. None while the floor drops away by the landing point. */
  private lend(x: number, z: number, ground: number, owner?: object) {
    const held = owner ? this.patches.filter(p => p.anchored && p.owner === owner).length : 0;
    const free = this.patches.filter(p => !p.anchored);
    let waiting = false;
    if (held && free.length === 1) for (const body of this.bleeding()) if (body !== owner && !this.patches.some(p => p.anchored && p.owner === body)) waiting = true;
    let patch = free.length > (waiting ? 1 : 0) ? free[0] : undefined;
    if (!patch) for (const p of this.patches) if (p.anchored && !p.moving && this.time - p.last >= DRY_AFTER && (!patch || p.last < patch.last)) patch = p;
    if (!patch && owner && !held) for (const p of this.patches) {
      const spare = !p.owner || this.patches.filter(q => q.anchored && q.owner === p.owner).length > 1;
      if (p.anchored && spare && (!patch || p.last < patch.last)) patch = p;
    }
    if (!patch && owner) for (const p of this.patches) if (p.owner === owner && this.time - p.last >= MOVED && (!patch || p.last < patch.last)) patch = p;
    if (!patch || !this.anchorable(x, z, ground)) return undefined;
    if (patch.anchored) {
      this.dry(patch);
      this.empty(patch);
    }
    Object.assign(patch, { anchored: true, x, z, ground, owner, last: this.time, bank: 0 });
    this.place(patch);
    return patch;
  }

  /** The floor at the landing point lies at ground (blood inside cover reads the cover's top) and nowhere within FLAT
   * drops below it; a wall rising beside it is fine. */
  private anchorable(x: number, z: number, ground: number) {
    if (Math.abs(this.height(x, z, ground) - ground) > LEVEL) return false;
    for (const [dx, dz] of [[FLAT, 0], [-FLAT, 0], [0, FLAT], [0, -FLAT]]) if (this.height(x + dx, z + dz, ground) < ground - LEVEL) return false;
    return true;
  }

  private empty(patch: Patch) {
    patch.volume.fill(0); patch.fresh.fill(0); patch.change.fill(0); patch.freshChange.fill(0); patch.support.fill(UNKNOWN);
    this.bytes.fill(0, patch.slot * ROWS * FILM_GRID * 2, (patch.slot + 1) * ROWS * FILM_GRID * 2);
    Object.assign(patch, { anchored: false, owner: undefined, x0: FILM_GRID, x1: -1, z0: FILM_GRID, z1: -1, moving: false, dirty: false, wetCells: 0, ageing: 0, ageTicks: 0, decay: 1, row: -1 });
    this.place(patch);
    this.film.needsUpdate = true;
  }

  /** The patch's quad over its floor, or collapsed while it is free; the film is drawn while any pool is wet or dried. */
  private place(patch: Patch) {
    if (patch.anchored) this.quad(patch.slot, patch.x, patch.ground + LIFT, patch.z); else this.quad(patch.slot);
  }

  /** A slot's quad centred at (x, y, z), or collapsed to a point with no centre. */
  private quad(slot: number, x?: number, y = 0, z = 0) {
    const position = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let v = 0; v < 4; v++) {
      if (x !== undefined) position.setXYZ(4 * slot + v, x + (v & 1 ? HALF : -HALF), y, z + (v & 2 ? HALF : -HALF));
      else position.setXYZ(4 * slot + v, 0, 0, 0);
    }
    position.needsUpdate = true;
    this.mesh.visible = this.shown();
  }

  private shown() {
    return this.patches.some(p => p.wetCells > 0) || this.dried.some(pool => pool.used);
  }

  /** A lent patch's pool stays where it lies, cell for cell, as dried blood: its atlas rows are copied to a dried slot
   * with the fresh coat wiped. With every dried slot taken, the oldest dried pool is left as a stain decal. */
  private dry(patch: Patch) {
    let volume = 0, mx = 0, mz = 0;
    for (let cz = patch.z0; cz <= patch.z1; cz++) for (let cx = patch.x0; cx <= patch.x1; cx++) {
      const v = patch.volume[cz * FILM_GRID + cx];
      volume += v; mx += v * cx; mz += v * cz;
    }
    if (volume <= 0 || !patch.wetCells) return;
    const cx = patch.x - HALF + (mx / volume + 0.5) * FILM_CELL, cz = patch.z - HALF + (mz / volume + 0.5) * FILM_CELL;
    // The decal that may replace it later covers nine tenths of its drawn cells.
    const reach: number[] = [], bytes = this.bytes, source = patch.slot * ROWS * FILM_GRID * 2;
    for (let z = patch.z0; z <= patch.z1; z++) for (let x = patch.x0; x <= patch.x1; x++)
      if (bytes[source + 2 * ((z + 1) * FILM_GRID + x)] > 6) reach.push(Math.hypot(patch.x - HALF + (x + 0.5) * FILM_CELL - cx, patch.z - HALF + (z + 0.5) * FILM_CELL - cz));
    reach.sort((a, b) => a - b);
    const radius = (reach[Math.floor(reach.length * 0.9)] ?? 0) + FILM_CELL / 2;
    const pool = this.dried.find(d => !d.used) ?? this.dried.reduce((a, b) => a.at <= b.at ? a : b);
    if (pool.used) this.retire(pool.cx, pool.cz, pool.ground, pool.radius);
    const target = pool.slot * ROWS * FILM_GRID * 2, size = ROWS * FILM_GRID * 2;
    bytes.copyWithin(target, source, source + size);
    for (let k = target + 1; k < target + size; k += 2) bytes[k] = 0;
    Object.assign(pool, { used: true, x: patch.x, z: patch.z, ground: patch.ground, cx, cz, radius, at: this.time });
    // A hair below the live film, so a fresh pool over it never fights it.
    this.quad(pool.slot, patch.x, patch.ground + LIFT * 0.6, patch.z);
    this.film.needsUpdate = true;
  }

  /** One 30 Hz step, or as much of it as limit cells allow: transfers while the film still moves, then ageing of its
   * fresh coat (applied by the next flush). Returns the cells visited. */
  private step(patch: Patch, limit: number) {
    const cells = patch.row >= 0 || (patch.moving && patch.x0 <= patch.x1) ? this.advance(patch, limit) : 0;
    if (patch.row < 0 && patch.ageing > 0 && ++patch.ageTicks >= 8) {
      const dt = patch.ageTicks * DT;
      patch.ageing -= dt;
      patch.ageTicks = 0;
      patch.decay *= patch.ageing > 0 ? Math.exp(-dt * 0.15) : 0;
      patch.dirty = true;
    }
    return cells;
  }

  /** Equal and opposite transfers preserve volume; a thin film pins once its step to a neighbour falls below the
   * adhesion threshold. Only the wet box and a ring of one cell around it can change; past RIM some soaks away. The
   * transfers of a pass are gathered over as many rows as limit cells allow and applied once the last row is done, so
   * a pass spread over frames still conserves volume. Returns the cells visited. */
  private advance(patch: Patch, limit: number) {
    const { volume, fresh, change, freshChange, support } = patch;
    if (patch.row < 0) {
      patch.px0 = Math.max(0, patch.x0 - 1); patch.px1 = Math.min(FILM_GRID - 1, patch.x1 + 1);
      patch.pz0 = Math.max(0, patch.z0 - 1); patch.pz1 = Math.min(FILM_GRID - 1, patch.z1 + 1);
      patch.row = patch.pz0; patch.passMoving = false;
    }
    const { px0: x0, px1: x1, pz0: z0, pz1: z1, row } = patch, width = x1 - x0 + 1;
    const end = Math.min(z1, row + Math.max(1, Math.floor(limit / width)) - 1);
    const corner = PIN * Math.SQRT2, still = PIN * STILL;
    let moving = patch.passMoving, soaked = 0;
    // One pair of cells: true when blood moved more than STILL of the pin, or waits on a cell's probe.
    const pair = (i: number, j: number, pin: number, mobility: number) => {
      const difference = volume[i] - volume[j];
      if (difference <= pin && difference >= -pin) return false;
      // The receiving cell must be floor; one still waiting for its probe keeps the film moving.
      const into = difference > 0 ? j : i;
      if (support[into] !== FLOOR && !this.open(patch, into)) return support[into] === UNKNOWN;
      const flux = mobility * (difference > 0 ? difference - pin : difference + pin), donor = flux > 0 ? i : j;
      const freshFlux = flux * fresh[donor] / volume[donor];
      change[i] -= flux; change[j] += flux;
      freshChange[i] -= freshFlux; freshChange[j] += freshFlux;
      return flux > still || flux < -still;
    };
    // East, south, south-east and south-west neighbours: each pair is visited once.
    for (let z = row; z <= end; z++) for (let x = x0, i = z * FILM_GRID + x; x <= x1; x++, i++) {
      if (x < x1 && pair(i, i + 1, PIN, MOBILITY)) moving = true;
      if (z === z1) continue;
      if (pair(i, i + FILM_GRID, PIN, MOBILITY)) moving = true;
      if (x < x1 && pair(i, i + FILM_GRID + 1, corner, CORNER)) moving = true;
      if (x > x0 && pair(i, i + FILM_GRID - 1, corner, CORNER)) moving = true;
    }
    patch.passMoving = moving;
    if (end < z1) { patch.row = end + 1; return (end - row + 1) * width; }
    // Blood deposited during the pass may lie outside its box; the new wet box keeps it.
    const { x0: bx0, x1: bx1, z0: bz0, z1: bz1 } = patch;
    patch.x0 = patch.z0 = FILM_GRID; patch.x1 = patch.z1 = -1;
    for (let z = z0; z <= z1; z++) for (let x = x0, i = z * FILM_GRID + x; x <= x1; x++, i++) {
      volume[i] += change[i]; fresh[i] += freshChange[i];
      change[i] = freshChange[i] = 0;
      if (volume[i] <= 0) continue;
      const soak = SOAK[i];
      if (soak > 0) { soaked += volume[i] * soak; volume[i] -= volume[i] * soak; fresh[i] -= fresh[i] * soak; }
      if (x < patch.x0) patch.x0 = x;
      if (x > patch.x1) patch.x1 = x;
      if (z < patch.z0) patch.z0 = z;
      patch.z1 = z;
    }
    if (bx0 < x0 || bx1 > x1 || bz0 < z0 || bz1 > z1) {
      patch.x0 = Math.min(patch.x0, bx0); patch.x1 = Math.max(patch.x1, bx1);
      patch.z0 = Math.min(patch.z0, bz0); patch.z1 = Math.max(patch.z1, bz1);
    }
    this.overflow += soaked;
    patch.moving = moving;
    patch.dirty = true;
    patch.row = -1;
    return (end - row + 1) * width + width * (z1 - z0 + 1) / 4;
  }

  /** Whether a cell lies on floor at its patch's height, probing it once while this frame's probes last. */
  private open(patch: Patch, index: number) {
    if (patch.support[index] === CLOSED) return false;
    if (SOAK[index] < 0) { patch.support[index] = CLOSED; return false; }
    if (this.probes >= PROBES) return false;
    this.probes++;
    const x = patch.x - HALF + (index % FILM_GRID + 0.5) * FILM_CELL, z = patch.z - HALF + (Math.floor(index / FILM_GRID) + 0.5) * FILM_CELL;
    const floor = Math.abs(this.height(x, z, patch.ground) - patch.ground) <= LEVEL;
    patch.support[index] = floor ? FLOOR : CLOSED;
    return floor;
  }

  /** The court's floor under (x, z), cast from just above ground (inside a solid it reads the solid's top). */
  private height(x: number, z: number, ground: number) {
    const at = this.probe;
    at.x = x; at.y = ground; at.z = z;
    return this.floor(at);
  }

  /** Depth (R: 255 sqrt(depth / 4 mm)) and fresh wetness (G) of the wet box into the patch's atlas rows, ageing the
   * fresh coat on the way. */
  private flush(patch: Patch) {
    const { volume, fresh } = patch, bytes = this.bytes, row = patch.slot * ROWS + 1, decay = patch.decay;
    let wetCells = 0;
    for (let z = patch.z0; z <= patch.z1; z++) for (let x = patch.x0, i = z * FILM_GRID + x; x <= patch.x1; x++, i++) {
      if (decay !== 1) fresh[i] *= decay;
      const k = 2 * ((row + z) * FILM_GRID + x), depth = volume[i] / AREA;
      bytes[k] = Math.min(255, Math.round(255 * Math.sqrt(depth / 0.004)));
      // The surface coat of a deep pool can be rewetted by a fresh, shallow track.
      bytes[k + 1] = volume[i] > 0 ? Math.round(255 * THREE.MathUtils.clamp(fresh[i] / Math.min(volume[i], AREA * 0.00036), 0, 1)) : 0;
      if (bytes[k] > 6) wetCells++;
    }
    patch.decay = 1;
    patch.wetCells = wetCells;
    this.mesh.visible = this.shown();
    patch.dirty = false;
    return Math.max(0, patch.x1 - patch.x0 + 1) * Math.max(0, patch.z1 - patch.z0 + 1);
  }
}
