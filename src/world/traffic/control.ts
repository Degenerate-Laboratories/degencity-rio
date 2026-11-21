// Junction control on the compiled lane graph. A signalled intersection runs its plan from lanes.bin as a pure
// function of one shared clock: each phase is green, then amber, then all-red, and the plan's offset lines its lead
// phase up with its neighbours on the same road. Mid-block pedestrian signals stop traffic for part of their own
// cycle. Nothing is stored per intersection, so any reader with the clock sees the same light.
import type { LaneGraph } from "./lanes";

export const GREEN = 0, AMBER = 1, RED = 2;
export type LightState = typeof GREEN | typeof AMBER | typeof RED;
/** A light at one moment: its colour, seconds since it took that colour and seconds until it changes. */
export interface Light { state: LightState; since: number; left: number }
/** Metres before a mid-block crossing that its traffic stops: the painted crossing's half width and a gap. */
const PED_SETBACK = 2.5;
/** A lamp facing further than this from an approach's heading (cosine) is not taken to face it. */
const FACING = .5;
/** Metres: a signalled approach on a shorter link (the gap between two carriageways) cannot hold a car at its line
 * without the car's tail standing in the intersection behind it, so its traffic gives way there instead. */
const SHORT_APPROACH = 10;

export type Control = ReturnType<typeof createControl>;

export function createControl(graph: LaneGraph) {
  const { links, lanes, intersections: I, approaches: A, plans: P, signals: S, pedestrian: ped } = graph;
  const { amber, pedCycle, pedRed } = graph.header.timing;
  const controls = graph.header.controls;
  // The approach each link is, at the intersection it runs into.
  const approachOf = new Int32Array(links.road.length).fill(-1);
  for (let i = 0; i < I.kind.length; i++) for (let a = I.approachStart[i]; a < I.approachStart[i + 1]; a++) approachOf[A.link[a]] = a;
  const interOf = (a: number) => links.to[A.link[a]];
  // Mid-block pedestrian stop lines on every lane of their link, by lane.
  const pedLines = new Map<number, { s: number; signal: number }[]>();
  for (let k = 0; k < ped.link.length; k++) {
    const link = ped.link[k], first = links.firstLane[link];
    for (let lane = first; lane < first + links.lanes[link]; lane++) {
      const s = ped.s[k] / (links.length[link] || 1) * lanes.length[lane] - PED_SETBACK;
      if (s < 1) continue;
      const list = pedLines.get(lane) ?? [];
      list.push({ s, signal: k });
      list.sort((a, b) => a.s - b.s);
      pedLines.set(lane, list);
    }
  }
  const mod = (t: number, m: number) => ((t % m) + m) % m;
  const light = (state: LightState, since: number, left: number): Light => ({ state, since, left });
  /** Unit heading of a link where it reaches its intersection. */
  function heading(link: number) {
    const lane = links.firstLane[link], end = lanes.pointStart[lane + 1] - 1, p = graph.points;
    const dx = p[end * 2] - p[end * 2 - 2], dz = p[end * 2 + 1] - p[end * 2 - 1], d = Math.hypot(dx, dz) || 1;
    return { dx: dx / d, dz: dz / d };
  }
  /** The light an approach of a signalled intersection shows at time t. */
  function approachLight(a: number, t: number): Light {
    const plan = I.plan[interOf(a)], cycle = P.cycle[plan], phase = A.phase[a], allRed = graph.header.timing.allRed;
    let start = 0;
    for (let k = P.phaseStart[plan]; k < P.phaseStart[plan] + phase; k++) start += P.green[k] + amber + allRed;
    const green = P.green[P.phaseStart[plan] + phase], local = mod(t - P.offset[plan] - start, cycle);
    if (local < green) return light(GREEN, local, green - local);
    if (local < green + amber) return light(AMBER, local - green, green + amber - local);
    return light(RED, local - green - amber, cycle - local);
  }
  /** A mid-block pedestrian signal: green for traffic, then amber, then red while people cross. Each starts its
   * cycle at its own point, spread by its index, so they do not all change at once. */
  function pedLight(k: number, t: number): Light {
    const green = pedCycle - amber - pedRed, local = mod(t + k * 7.3, pedCycle);
    if (local < green) return light(GREEN, local, green - local);
    if (local < green + amber) return light(AMBER, local - green, green + amber - local);
    return light(RED, local - green - amber, pedCycle - local);
  }
  /** The approach a lane is at the intersection it runs into, or -1. */
  const approach = (lane: number) => approachOf[lanes.link[lane]];
  /** Whether the lane's traffic obeys a signal at the end of the lane. */
  const short = (a: number) => links.length[A.link[a]] < SHORT_APPROACH;
  const signalled = (lane: number) => { const a = approach(lane); return a >= 0 && A.control[a] === controls.signal && I.plan[interOf(a)] >= 0 && !short(a); };
  const osmIndex = new Map<number, number>();
  for (let k = 0; k < S.osm.length; k++) osmIndex.set(S.osm[k], k);
  const pedOf = new Map<number, number>();
  for (let k = 0; k < ped.signal.length; k++) pedOf.set(ped.signal[k], k);

  return {
    approach, signalled, approachLight, pedLight,
    /** The control at the end of a lane: one of the header's `controls` (signal, stop, yield, major, right) or none. */
    control: (lane: number) => { const a = approach(lane); return a < 0 ? controls.none : A.control[a] === controls.signal && short(a) ? controls.yield : A.control[a]; },
    /** The light at the end of a lane at time t, if its approach is signalled. */
    laneLight: (lane: number, t: number) => signalled(lane) ? approachLight(approach(lane), t) : undefined,
    /** Mid-block pedestrian stop lines along a lane, nearest its start first. */
    pedLines: (lane: number) => pedLines.get(lane),
    /**
     * What a mapped traffic light shows at time t to the traffic it faces. `fx, fz` is the way its lamps look; the
     * approach that drives toward them is the one heading the other way. A light that faces none of its
     * intersection's approaches shows the phase of the approach the compiler gave it. Undefined when the light is
     * not part of a signal plan or a pedestrian signal.
     */
    lamp(osm: number, fx: number, fz: number, t: number): LightState | undefined {
      const k = osmIndex.get(osm);
      if (k === undefined) return;
      const p = pedOf.get(k);
      if (p !== undefined) return pedLight(p, t).state;
      const inter = S.inter[k];
      if (inter < 0 || I.plan[inter] < 0) return;
      let best = S.approach[k] >= 0 ? approachOf[S.approach[k]] : -1, score = FACING;
      for (let a = I.approachStart[inter]; a < I.approachStart[inter + 1]; a++) {
        const h = heading(A.link[a]), dot = -(h.dx * fx + h.dz * fz);
        if (dot > score) { score = dot; best = a; }
      }
      if (best < 0) best = I.approachStart[inter];
      return approachLight(best, t).state;
    },
  };
}

/** The running traffic's control and its clock in seconds, for anything else that shows the lights. */
export const live: { control?: Control; clock: number } = { clock: 0 };
