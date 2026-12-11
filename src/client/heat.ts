// Police heat and what answers it. Wrecking the street earns points, points make stars, and each star count has
// a response that only then turns out: patrol cars first, a fire engine once people are hurt at three stars, an
// armoured unit at four and the army's tank at five. Calm for long enough loses a star. Star caps and clear
// times follow docs/FUN-DAY.md §7. Only a crime the police see, or one a civilian in sight phones in, counts. Responders are traffic: they drive the road network toward the player, pull up
// short, and are as breakable as anything else on it. Officers stand by a stopped patrol car and fire; the tank
// fires its gun. The player has health, which comes back after a few quiet seconds.
import type { Ped, Street } from "../drive/street";
import type { TrafficCar } from "../world/traffic";
import type { BodyType } from "../world/traffic-fleet";

type V3 = { x: number; y: number; z: number };
/** Who can report a crime: police or a civilian in sight (`any`), police only, or no one needed (`known`). */
export type Witness = "any" | "police" | "known";
export interface Response {
  traffic: { near?(x: number, z: number, radius: number): TrafficCar[]; dispatch(type: BodyType, target: { x: number; z: number }, nearest?: number, farthest?: number): TrafficCar | undefined; recall(car: TrafficCar): void };
  street: Street;
  ground(x: number, z: number, from?: number): number;
  /** Buildings and walls, for line of sight. */
  solid(x: number, z: number, radius: number): boolean;
  /** Sight and sound of a round fired at the player, and of the tank's shell landing. */
  shot(from: V3, to: V3): void;
  boom(at: V3): void;
  /** `fist`: a walker's punch, which bruises and frightens no one. */
  wounded?(amount:number, remaining:number, from?:V3, kind?:"fist"):void;
  show(stars: number, health: number): void;
  /** The player has run out of health. */
  down(): void;
  /** Officers out of a car call to the player. */
  shout?(at: { x: number; z: number }): void;
  /** Chaos mode: a bigger turnout, crews that close in on foot, better aim, harder hits and slow recovery. */
  hard?(): boolean;
  /** Inside a building: the clock that loses stars stands still there, and officers follow in by the door. */
  indoors?(x: number, z: number): boolean;
  /** Walls too thin for `solid`'s samples: how far along a line it first meets one, if it does. */
  cut?(ax: number, az: number, bx: number, bz: number): number | undefined;
  /** Where to head for `t` from `f` when a doorway is in the way, if anywhere other than straight at it. */
  route?(fx: number, fz: number, tx: number, tz: number): { x: number; z: number } | undefined;
  /** Hand the scripted crowd within `radius` to the street sim, so anyone there can be a witness. */
  adopt?(x: number, z: number, radius: number): void;
  /** A civilian has started phoning the police about the player. */
  call?(at: { x: number; z: number }): void;
}
const starAt = [10, 25, 45, 70, 100], clearAfter = [12, 18, 26, 36, 50], cap = 110;
/** How many of each vehicle are out at 0 to 5 stars. */
const response: [BodyType, number[]][] = [["viatura", [0, 1, 2, 2, 3, 3]], ["bombeiro", [0, 0, 0, 1, 1, 1]], ["blindado", [0, 0, 0, 0, 1, 1]], ["tanque", [0, 0, 0, 0, 0, 1]]];
/** The same in Chaos mode: two cars at the first star, the armoured unit from three, the tank from four. */
const hardResponse: [BodyType, number[]][] = [["viatura", [0, 2, 3, 4, 4, 5]], ["bombeiro", [0, 0, 0, 1, 1, 1]], ["blindado", [0, 0, 0, 1, 2, 2]], ["tanque", [0, 0, 0, 0, 1, 1]]];
/** Marks an officer for the street view, which gives it a uniform. */
export const officerLook = -1;
/** Marks a soldier from the tank's crew, which the street view dresses as army. */
export const armyLook = -2;

export function createHeat(world: Response) {
  let points = 0, calm = 0, stars = 0, next = 0, health = 100, sinceHurt = 9, shown = "", look = 0, seen = false, unseen = 0, spotted = false, eyes = false, quiet = 0, hot = Infinity;
  // The player's chest as of the last update; a civilian's call under way; the spot of a lie-low; gunfire already reported.
  const me = { x: 0, y: 0, z: 0 }, shots: { x: number; z: number; t: number }[] = [];
  let call: { ped: Ped; x: number; z: number; left: number; points: number; t: number } | undefined, hiding: { x: number; z: number } | undefined;
  // Where responders are sent: the player's last known position, which only moves while someone can see them.
  const target = { x: 0, z: 0 }, units: TrafficCar[] = [], crews = new Map<TrafficCar, number[]>(), cannon = new Map<TrafficCar, number>();
  // How close each unit has come, and when it last got closer, to replace one that circles at a distance.
  const closing = new Map<TrafficCar, { best: number; since: number }>();
  /**
   * An officer or soldier on foot. `spot` is where it is going or holding; `behind` when that is behind a vehicle,
   * where it ducks and comes up to fire, else it kneels in the open. `k` is its place in its crew, whose members
   * move one at a time while the rest cover (a SWAT crew moves as a stack behind its leader instead).
   */
  type Officer = { ped: number; wait: number; unit: TrafficCar; k: number; swat: boolean; spot?: { x: number; z: number }; moving: boolean; behind: boolean; up: boolean; peek: number; fire: number; shelled?: boolean };
  const officers: Officer[] = [];
  const bound = new Map<TrafficCar, number>();
  let clock = 0, backup = -1;
  const lead = (o: Officer) => officers.find(m => m.unit === o.unit && m.k === 0);
  /** Somewhere to hold near `want`: just behind the nearest vehicle there on the far side from the player, else `want` itself. */
  function coverAt(want: { x: number; z: number }, k: number) {
    const car = (world.traffic.near?.(want.x, want.z, 7) ?? []).sort((a, b) => Math.hypot(a.x - want.x, a.z - want.z) - Math.hypot(b.x - want.x, b.z - want.z))[0];
    if (car) {
      const ax = car.x - target.x, az = car.z - target.z, d = Math.hypot(ax, az) || 1, off = ((k % 4) - 1.5) * 0.9;
      const back = car.type === "tanque" ? 3.6 : car.type === "blindado" ? 2.6 : 2.1;
      const x = car.x + ax / d * back - az / d * off, z = car.z + az / d * back + ax / d * off;
      if (!world.solid(x, z, 0.3)) return { spot: { x, z }, behind: true };
    }
    return { spot: { ...want }, behind: false };
  }
  /** Run toward a point, by a doorway when one is in the way and round a post or a corner. True on arrival or when blocked. */
  function run(o: Officer, tx: number, tz: number, speed: number, dt: number) {
    const ped = world.street.peds[o.ped];
    if (Math.hypot(tx - ped.x, tz - ped.z) < 0.4) return true;
    const way = world.route?.(ped.x, ped.z, tx, tz) ?? { x: tx, z: tz }, s = Math.min(Math.hypot(way.x - ped.x, way.z - ped.z), speed * dt);
    const turn = [0, 0.6, -0.6, 1.25, -1.25].find(t => { const a = Math.atan2(way.x - ped.x, way.z - ped.z) + t; return !world.solid(ped.x + Math.sin(a) * s, ped.z + Math.cos(a) * s, 0.3); });
    if (turn === undefined) return true;
    const a = Math.atan2(way.x - ped.x, way.z - ped.z) + turn, nx = ped.x + Math.sin(a) * s, nz = ped.z + Math.cos(a) * s;
    ped.heading = Math.atan2(nx - ped.x, -(nz - ped.z));
    ped.x = nx; ped.z = nz; ped.y = world.ground(nx, nz, ped.y + 1); ped.spawn.ax = ped.spawn.bx = nx; ped.spawn.az = ped.spawn.bz = nz;
    ped.pace = speed; ped.phase += s * 2.4;
    return false;
  }
  const sees = (from: V3, to: V3) => {
    const span = Math.hypot(to.x - from.x, to.z - from.z);
    if (world.cut?.(from.x, from.z, to.x, to.z) !== undefined) return false;
    for (let d = 2; d < span - 1; d += 1.5) if (world.solid(from.x + (to.x - from.x) * d / span, from.z + (to.z - from.z) * d / span, 0.05)) return false;
    return true;
  };
  let immortal = false;
  function hurt(amount: number, from?:V3, kind?:"fist") {
    if (health <= 0 || immortal) return;
    health = Math.max(0, health - amount); sinceHurt = 0;
    world.wounded?.(amount, health, from, kind);
    if (health === 0) world.down();
  }
  function wipe() { points = stars = 0; calm = unseen = 0; call = hiding = undefined; hot = Infinity; shots.length = 0; for (const u of units) world.traffic.recall(u); units.length = 0; closing.clear(); standDown(); }
  function standDown() {
    for (const o of officers) if (world.street.peds[o.ped].state === "walk") world.street.peds[o.ped].state = "gone";
    officers.length = 0; crews.clear(); cannon.clear(); bound.clear(); backup = -1;
  }
  function add(n: number) { if (n > 0) { points = Math.min(points + n * (world.hard?.() ? 1.5 : 1), cap); calm = quiet = 0; spotted = true; hiding = undefined; } }
  /** The nearest civilian within 25 m of the player with nothing in between. */
  function witness() {
    world.adopt?.(me.x, me.z, 25);
    let best: Ped | undefined, near = 25;
    for (const p of world.street.peds) {
      if (p.state !== "walk" || p.external || p.spawn.look < 0 || p.mood === "handsUp" || p.ground === "ko" || p.ground === "getUp") continue;
      const d = Math.hypot(p.x - me.x, p.z - me.z);
      if (d < near && sees({ x: p.x, y: p.y + 1.6, z: p.z }, me)) { best = p; near = d; }
    }
    return best;
  }
  /** A crime: police who see the player count it at once; else a civilian in sight phones it in. True when someone will. */
  function report(n: number, who: Witness = "any") {
    if (n <= 0) return false;
    if (who === "known" || eyes || spotted) { add(n); return true; }
    if (who === "police") return false;
    if (call) { call.points += n; return true; }
    const ped = witness();
    if (!ped) return false;
    call = { ped, x: me.x, z: me.z, left: 6, points: n, t: clock };
    world.call?.(ped);
    return true;
  }
  /** The call is off: gunfire it was to report goes unheard, so the next round can be reported. */
  function drop() { for (let i = shots.length; i--;) if (shots[i].t >= call!.t) shots.splice(i, 1); call = undefined; }
  return {
    get stars() { return stars; },
    /** For browser checks: the points behind the stars, and whether a civilian is on the phone. */
    get points() { return points; },
    get calling() { return !!call; },
    /** The civilian on the phone, if any. */
    get caller() { return call?.ped; },
    /** A gun pointed at the caller, even one lying flat: the call is off. */
    hush() { if (call) drop(); },
    /** Police (or the helicopter) have the player in sight. */
    get seen() { return eyes; },
    get health() { return health; },
    /** For browser checks only: the player takes no damage, so a response can be watched to the end. */
    set immortal(on: boolean) { immortal = on; },
    get units() { return units.length; },
    get officers() { return officers.length; },
    /** The vehicles on a call, for the radar and the sirens. */
    get unitList(): readonly TrafficCar[] { return units; },
    /** Stars on, and nobody has seen the player for a couple of seconds: the strip flashes while they search. */
    get searching() { return stars > 0 && unseen > 2; },
    /** Seconds of not being seen left before a star is lost. */
    get clearing() { return stars ? Math.max(0, clearAfter[stars - 1] - calm) : 0; },
    /** The player fired near here: officers behind cover within 25 m duck for a moment. */
    suppress(x: number, z: number) {
      for (const o of officers) {
        const p = world.street.peds[o.ped];
        if (o.behind && !o.moving && Math.hypot(p.x - x, p.z - z) < 25) { o.up = false; o.peek = 0.8 + Math.random() * 0.6; }
      }
    },
    /** Someone else's sighting this frame, such as the helicopter's. */
    spot() { spotted = true; },
    hurt,
    /** Points the police know of already, such as an officer hurt or the helicopter downed. */
    add,
    report,
    /** A round fired: one report per 10 s within 50 m, once someone has heard it. */
    gunfire(at: V3) {
      if (shots.some(s => clock - s.t < 10 && Math.hypot(s.x - at.x, s.z - at.z) < 50)) return;
      if (report(3)) shots.push({ x: at.x, z: at.z, t: clock });
    },
    /** A car taken: unless police saw it, it is reported missing 90 s on (a civilian's call is cut off, but the caller
     * has the plate), and police who see the player in it then add 4. Each theft sets this for the car just taken. */
    stole(driver: boolean) { const known = eyes || spotted; report(driver ? 8 : 4); hot = known ? Infinity : clock + 90; },
    /** Lie low here: only out of sight and at two stars or fewer. The clock that loses stars runs three times as fast while the player stays put unseen. */
    hide() { if (!stars || stars > 2 || eyes) return false; hiding = { x: me.x, z: me.z }; return true; },
    /** Start again clean: no stars, full health, every unit sent home. */
    clear() { wipe(); health = 100; },
    /** A meal: health back to full, unless already down. */
    heal() { if (health > 0) health = 100; },
    recover(amount: number) { if (health > 0 && sinceHurt >= 5) health = Math.min(100, health + amount); },
    /** Back from a save with police on the player's tail: the points for that many stars. */
    restore(n: number) { if (n > 0) { stars = Math.min(n, 5); points = starAt[stars - 1]; calm = quiet = 0; spotted = true; } },
    /** The paint booth: no stars and every unit sent home, health as it is. */
    wipe,
    /** `at` is the player's chest; `speed` and `inCar` make them harder to hit. `stolen`: the car is one taken off the street. */
    update(dt: number, at: V3, speed: number, inCar: boolean, stolen = false) {
      const hard = world.hard?.() ?? false;
      me.x = at.x; me.y = at.y; me.z = at.z;
      // A unit or officer within sight resets the search; out of sight, the clock that loses stars runs.
      if ((look -= dt) <= 0) {
        look = 0.4;
        seen = units.some(u => !u.seized && !u.done && Math.hypot(u.x - at.x, u.z - at.z) < 60 && sees({ x: u.x, y: u.y + 1.5, z: u.z }, at))
          || officers.some(o => { const p = world.street.peds[o.ped]; return Math.hypot(p.x - at.x, p.z - at.z) < 70 && sees({ x: p.x, y: p.y + 1.5, z: p.z }, at); });
      }
      eyes = seen || spotted;
      if (seen || spotted || !stars) { target.x = at.x; target.z = at.z; unseen = 0; if (stars) calm = 0; }
      else unseen += dt;
      spotted = false;
      clock += dt;
      // A civilian's call goes through after 6 s, unless the caller is made to put their hands up, is knocked down,
      // or the player gets 40 m from where it began. A caller struck down in front of another witness only passes the
      // call on, and its clock starts again. A stolen car reported missing counts once police see it.
      if (call && (call.ped.state !== "walk" || call.ped.ground === "ko")) { const n = call.points; call = undefined; report(n); }
      else if (call && (call.ped.mood === "handsUp" || Math.hypot(at.x - call.x, at.z - call.z) > 40)) drop();
      else if (call && (call.left -= dt) <= 0) { const n = call.points; call = undefined; add(n); }
      if (stolen && inCar && clock > hot && seen) { hot = Infinity; add(4); }
      for (let i = shots.length; i--;) if (clock - shots[i].t >= 10) shots.splice(i, 1);
      if (hiding && (eyes || !stars || Math.hypot(at.x - hiding.x, at.z - hiding.z) > 4)) hiding = undefined;
      // Indoors the clock stands still: a room is no place to wait out the police. Lying low runs it three times as fast.
      calm += hiding ? dt * 3 : stars && world.indoors?.(at.x, at.z) ? 0 : dt;
      sinceHurt += dt;
      if (health > 0 && health < 50 && sinceHurt > (hard ? 9 : 6)) health = Math.min(50, health + (hard ? 4 : 5) * dt);
      // Points short of the next star fade, a point a second, 5 s after the last report.
      if ((quiet += dt) > 5) points = Math.max(stars ? starAt[stars - 1] : 0, points - dt);
      if (stars && calm > clearAfter[stars - 1] * (hard ? 1.5 : 1)) { points = stars > 1 ? starAt[stars - 2] : 0; calm = 0; }
      stars = starAt.filter(t => points >= t).length;
      const state = stars + " " + Math.round(health);
      if (state !== shown) { shown = state; world.show(stars, health); }
      if (!stars && officers.length) standDown();

      // Officers run to cover, duck and come up to fire. In Chaos mode, or once they have lost sight of the player,
      // a crew closes in one member at a time while the rest cover it; a SWAT crew moves as a stack behind its leader.
      for (let i = officers.length - 1; i >= 0; i--) {
        const o = officers[i], ped = world.street.peds[o.ped], far = Math.hypot(ped.x - at.x, ped.z - at.z);
        if (ped.state !== "walk") {
          // A fallen officer calls for backup: an extra unit for the next 45 s, and more heat unless the tank's shell did it.
          if (ped.state !== "gone") { backup = clock + 45; if (!o.shelled) add(25); world.shout?.(ped); }
          officers.splice(i, 1); continue;
        }
        if (far > 110) { ped.state = "gone"; officers.splice(i, 1); continue; }
        ped.pace = 0; o.fire -= dt;
        const leader = lead(o);
        if (o.swat && o.k > 0 && leader && leader !== o && leader.moving) {
          // In the stack: a step and a bit behind the one ahead, rifle up, not firing.
          const lp = world.street.peds[leader.ped], h = lp.heading;
          run(o, lp.x - Math.sin(h) * 1.15 * o.k, lp.z + Math.cos(h) * 1.15 * o.k, 3.4, dt);
          ped.stance = "runGun"; o.moving = true; o.spot = undefined; continue;
        }
        if (o.swat && o.k > 0 && o.moving && leader && !leader.moving && leader.spot && !o.spot) {
          // The stack has arrived: fan out to either side of the leader.
          const lp = world.street.peds[leader.ped], ax = lp.x - at.x, az = lp.z - at.z, d = Math.hypot(ax, az) || 1, side = (o.k % 2 ? 1 : -1) * Math.ceil(o.k / 2) * 1.6;
          o.spot = { x: leader.spot.x - az / d * side, z: leader.spot.z + ax / d * side }; o.behind = leader.behind;
        }
        if (o.moving && o.spot) {
          if (run(o, o.spot.x, o.spot.z, 3.4, dt)) { o.moving = false; o.up = false; o.peek = 0.6 + Math.random(); }
          else { ped.stance = "runGun"; continue; }
        }
        if (o.moving) { o.moving = false; o.up = false; o.peek = 0.6; }
        ped.heading = Math.atan2(at.x - ped.x, -(at.z - ped.z));
        if (o.behind && (o.peek -= dt) <= 0) { o.up = !o.up; o.peek = o.up ? 1.8 + Math.random() * 1.6 : 0.9 + Math.random() * 1.2; }
        const exposed = !o.behind || o.up;
        ped.stance = !exposed ? "cover" : o.fire > 0 ? "fire" : o.behind ? "aim" : "kneel";
        if (!exposed || (o.wait -= dt) > 0 || far > 70 || health <= 0) continue;
        o.wait = (0.7 + Math.random() * 0.9) / (hard ? 1 + 0.3 * stars : 1);
        const muzzle = { x: ped.x, y: ped.y + (o.behind ? 1.4 : 1.0), z: ped.z };
        if (!sees(muzzle, at)) continue;
        o.fire = 0.35;
        const aim = hard ? Math.max(0.12, Math.min(0.75, 0.6 + 0.04 * stars - far / 160)) : Math.max(0.06, Math.min(0.55, 0.6 - far / 140));
        const hit = Math.random() < aim * (speed > 8 ? 0.55 : 1) * (inCar ? 0.8 : 1);
        world.shot(muzzle, hit ? at : { x: at.x + (Math.random() - 0.5) * 3, y: at.y + Math.random() * 1.5, z: at.z + (Math.random() - 0.5) * 3 });
        if (hit) hurt(hard ? (inCar ? 4 + 2 * stars : 10 + 3 * stars) : inCar ? 7 : 11,muzzle);
      }
      // Each crew sends its next member forward every few seconds, the rest holding; a SWAT crew sends its leader.
      if (health > 0) for (const u of crews.keys()) {
        if ((bound.get(u) ?? 0) > clock) continue;
        bound.set(u, clock + 3.5 + Math.random() * 2);
        const mine = officers.filter(o => o.unit === u);
        if (!mine.length || mine.some(o => o.moving) || !(hard || unseen > 4)) continue;
        const swat = mine[0].swat, turn = swat ? mine.find(o => o.k === 0) ?? mine[0] : mine[Math.floor(clock / 4) % mine.length];
        const ped = world.street.peds[turn.ped], far = Math.hypot(ped.x - target.x, ped.z - target.z);
        // The player has gone indoors out of sight: this one goes in after them, through the door (or, already in,
        // round the inner wall between them).
        const inside = !!world.indoors?.(target.x, target.z) && (!world.indoors?.(ped.x, ped.z) || world.cut?.(ped.x, ped.z, target.x, target.z) !== undefined);
        if (far < 13 && !inside) continue;
        const dx = (target.x - ped.x) / far, dz = (target.z - ped.z) / far, go = Math.min(9, far - 12), side = (turn.k % 2 ? 1 : -1) * 2.5;
        // Two metres short of them, if that is still indoors with no wall between it and them; else where they stand.
        const short = { x: target.x - dx * 2, z: target.z - dz * 2 };
        const c = inside ? { spot: world.indoors?.(short.x, short.z) && world.cut?.(short.x, short.z, target.x, target.z) === undefined ? short : { x: target.x, z: target.z }, behind: false } : coverAt({ x: ped.x + dx * go - dz * side, z: ped.z + dz * go + dx * side }, turn.k);
        Object.assign(turn, { spot: c.spot, behind: c.behind, moving: true });
        if (swat) for (const o of mine) if (o !== turn) { o.spot = undefined; o.moving = true; }
      }
      for (const u of units) {
        const far = Math.hypot(u.x - at.x, u.z - at.z), stopped = !u.seized && !u.done && u.speed < 1 && far < (hard ? 80 : 34);
        // A patrol car or the armoured unit that has pulled up puts two officers on the street beside it. In Chaos
        // mode a crew held up in traffic gets out further off and comes the rest of the way on foot.
        // The tank brings four soldiers, who hold behind it; in Chaos mode the armoured unit is a four-strong SWAT crew.
        if (stopped && (u.type === "viatura" || u.type === "blindado" || u.type === "tanque" && hard) && !crews.has(u)) {
          world.shout?.(u);
          const rx = Math.cos(u.yaw), rz = Math.sin(u.yaw), crew: number[] = [], swat = hard && u.type === "blindado", army = u.type === "tanque";
          const sides = swat || army ? [-1, 1, -1.9, 1.9] : [-1, 1];
          sides.forEach((side, k) => {
            const x = u.x + rx * side * (army ? 2.2 : 1.7), z = u.z + rz * side * (army ? 2.2 : 1.7);
            crew.push(world.street.addPed({ ax: x, az: z, bx: x, bz: z, y: world.ground(x, z, u.y + 1), speed: 0, look: army ? armyLook : officerLook }));
            const c = coverAt({ x: u.x, z: u.z }, k);
            officers.push({ ped: crew[crew.length - 1], wait: 0.8 + Math.random(), unit: u, k, swat, spot: swat && k > 0 ? undefined : c.spot, behind: c.behind, moving: true, up: false, peek: 1, fire: 0 });
          });
          crews.set(u, crew);
        }
        // The tank fires every few seconds at wherever the player is. The shell lands near, not on, a moving target.
        if (u.type === "tanque" && !u.seized && !u.done && far < 80 && health > 0) {
          const wait = (cannon.get(u) ?? 3) - dt;
          cannon.set(u, wait);
          if (wait <= 0 && sees({ x: u.x, y: u.y + 2.4, z: u.z }, at)) {
            cannon.set(u, 4.5);
            const miss = 2 + Math.min(8, speed * 0.5), land = { x: at.x + (Math.random() - 0.5) * miss, y: world.ground(at.x, at.z, at.y), z: at.z + (Math.random() - 0.5) * miss };
            world.shot({ x: u.x, y: u.y + 2.4, z: u.z }, land);
            for (const o of officers) { const p = world.street.peds[o.ped]; if (Math.hypot(p.x - land.x, p.z - land.z) < 7) o.shelled = true; }
            world.boom(land);
            const near = Math.hypot(land.x - at.x, land.z - at.z);
            if (near < 7) hurt((inCar ? 22 : 45) * (1 - near / 7),land);
          }
        }
      }

      if ((next -= dt) > 0) return;
      next = 1.5;
      // Units that were wrecked or left behind no longer count, so replacements turn out.
      for (let i = units.length - 1; i >= 0; i--) {
        const u = units[i], far = Math.hypot(u.x - target.x, u.z - target.z), track = closing.get(u) ?? { best: far, since: 0 };
        if (far < track.best - 3) { track.best = far; track.since = 0; } else track.since += 1.5;
        closing.set(u, track);
        // One that has stopped closing in while still far off is circling on the lane network: retire it and send
        // a replacement from nearer by.
        if (far > 40 && track.since > 7 && !crews.has(u)) u.done = true;
        if (u.done || u.seized) { units.splice(i, 1); closing.delete(u); }
      }
      for (const [type, out] of hard ? hardResponse : response) {
        const mine = units.filter(u => u.type === type);
        const want = out[stars] + (backup > clock && (type === "viatura" || type === "blindado" && stars >= 3) ? 1 : 0);
        if (mine.length < want) { const car = world.traffic.dispatch(type, target, stars > 1 ? 45 : 75, stars > 1 ? 140 : 190); if (car) units.push(car); }
        else if (mine.length > want) { world.traffic.recall(mine[0]); units.splice(units.indexOf(mine[0]), 1); }
      }
    },
  };
}
