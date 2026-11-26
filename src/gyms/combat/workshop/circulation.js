// A closed, fictional two-channel circuit for the workshop. Pressure, pulse,
// conduit resistance and pump drive are dimensionless art controls. The only
// dimensional quantity in storage is volume, shared with the floor-film grid.
import { normalizeBloodSettings } from './blood-settings.js';

const clamp01 = value => Math.max(0, Math.min(1, value));
// The same bound controls local fluid outlet admission and wall-shader marks.
export const MAX_CHANNEL_TEARS = 8;
export const REGULAR_OUTLET_LIMIT = 28;
const SUPPLY_SHARE = 0.38;
const CYCLE_RATE = 1.55;

// The graph follows the same removable joints that bind the daemon frames.
// Orient its edges away from the pump; the animated hierarchy starts at pelvis.
export function createCirculation(ragdoll) {
  const nodes = new Map();
  const edges = [];
  const baseCapacity = ragdoll.bodyVolume * 0.011;
  let capacity = baseCapacity, volumeMultiplier = 1, pressureMultiplier = 1;
  let weights = 0;
  for (const seg of ragdoll.segs.values()) weights += seg.volume;
  for (const [key, seg] of ragdoll.segs) {
    const share = capacity * seg.volume / weights;
    nodes.set(key, {
      key, share, supply: 0, return: 0, supplyRef: share * SUPPLY_SHARE,
      returnRef: share * (1 - SUPPLY_SHARE), depth: 0, energy: 1, connected: true,
      links: [], crest: 0, supplyFlow: 0, returnFlow: 0,
    });
  }
  for (const [key, seg] of ragdoll.segs) {
    if (!seg.parent) continue;
    nodes.get(key).links.push({to: nodes.get(seg.parent), joint: key});
    nodes.get(seg.parent).links.push({to: nodes.get(key), joint: key});
  }
  const pump = nodes.get('torso');
  const ordered = [pump];
  for (const node of ordered) {
    for (const link of node.links) {
      if (ordered.includes(link.to)) continue;
      link.to.depth = node.depth + 1;
      ordered.push(link.to);
      edges.push({from: node, to: link.to, joint: link.joint});
    }
  }
  let phase = 0;
  let pumpDrive = 1;
  let withdrawn = 0;
  let spentFraction = 0;
  const crestAt = depth => {
    const t = (phase - depth * 0.031 + 1) % 1;
    // Periodic pressure wave, with continuous value and slope at the wrap.
    return ((1 + Math.cos((t - 0.18) * Math.PI * 2)) / 2) ** 4;
  };
  const nativeCount = ordered.length;
  const originalParents = edges.map(edge => edge.from);

  function split(key, distalKey, fraction, distalChildren) {
    const proximal = nodes.get(key);
    const distal = { ...proximal, key: distalKey, connected: false, links: [] };
    for (const quantity of ['share', 'supply', 'return', 'supplyRef', 'returnRef']) {
      distal[quantity] = proximal[quantity] * fraction;
      proximal[quantity] -= distal[quantity];
    }
    nodes.set(distalKey, distal);
    ordered.push(distal);
    for (const edge of edges) {
      if (edge.from === proximal && distalChildren.includes(edge.joint)) edge.from = distal;
    }
  }

  function pressureAt(node, kind) {
    if (kind === 'return') {
      return (node.return / node.returnRef) * (0.075 + (0.088 + node.depth * 0.019) * node.energy);
    }
    const head = Math.max(0.46, 0.91 - 0.075 * node.depth);
    return (node.supply / node.supplyRef) * (0.05 + node.energy * head * (0.24 + 0.78 * node.crest));
  }

  function outletPressure(node, kind) {
    return pressureMultiplier * clamp01(pressureAt(node, kind));
  }

  function setTuning(changes = {}) {
    const tuning = normalizeBloodSettings({volume: volumeMultiplier, pressure: pressureMultiplier, ...changes});
    pressureMultiplier = tuning.pressure;
    if (tuning.volume === volumeMultiplier) return;
    const ratio = tuning.volume / volumeMultiplier;
    volumeMultiplier = tuning.volume;
    capacity = baseCapacity * volumeMultiplier;
    // Resize the fluid still in each branch, including detached branches.
    // Its fill fraction and pressure survive the edit. Emitted parcels retain
    // their own volumes in the room and are independent of this reservoir.
    for (const node of ordered) {
      node.supply *= ratio;
      node.return *= ratio;
      node.share *= ratio;
      node.supplyRef = node.share * SUPPLY_SHARE;
      node.returnRef = node.share * (1 - SUPPLY_SHARE);
    }
  }

  // A link exchanges equal volumes. Its donor cannot go negative and its
  // receiver has a finite compliance limit. Negative flux reverses direction.
  function move(a, aKind, b, bKind, requested) {
    const amount = requested >= 0
      ? Math.min(requested, a[aKind], Math.max(0, 2.35 * b[bKind + 'Ref'] - b[bKind]))
      : -Math.min(-requested, b[bKind], Math.max(0, 2.35 * a[aKind + 'Ref'] - a[aKind]));
    a[aKind] -= amount;
    b[bKind] += amount;
    a[aKind + 'Flow'] += Math.abs(amount);
    b[bKind + 'Flow'] += Math.abs(amount);
  }

  function reset() {
    phase = withdrawn = spentFraction = 0;
    pumpDrive = 1;
    for (const n of ordered.splice(nativeCount)) nodes.delete(n.key);
    edges.forEach((edge, i) => { edge.from = originalParents[i]; });
    for (const n of ordered) {
      n.share = capacity * ragdoll.segs.get(n.key).volume / weights;
      n.supplyRef = n.share * SUPPLY_SHARE;
      n.returnRef = n.share * (1 - SUPPLY_SHARE);
      n.supply = n.supplyRef;
      n.return = n.returnRef;
      n.supplyFlow = n.returnFlow = 0;
      n.crest = crestAt(n.depth);
      n.energy = 1;
      n.connected = true;
    }
  }

  function step(dt) {
    phase = (phase + dt * CYCLE_RATE) % 1;
    for (const edge of edges) edge.to.connected = edge.from.connected && !!ragdoll.joints[edge.joint];
    let connectedVolume = 0, connectedCapacity = 0;
    for (const n of ordered) {
      if (!n.connected) continue;
      connectedVolume += n.supply + n.return;
      connectedCapacity += n.share;
    }
    const drive = pumpDrive * clamp01(connectedVolume / connectedCapacity);
    const relaxation = 1 - Math.exp(-dt * 4);
    for (const n of ordered) {
      n.energy += ((n.connected ? drive : 0) - n.energy) * relaxation;
      n.crest = crestAt(n.depth);
      n.supplyFlow = n.returnFlow = 0;
    }

    // The driver lifts existing return volume into the supply. It cannot
    // create volume even at maximum drive or when a detached part is dry.
    const flowTime = dt * pressureMultiplier;
    const headroom = clamp01(1.85 - pump.supply / pump.supplyRef);
    move(pump, 'return', pump, 'supply', capacity * flowTime * drive * headroom * (0.019 + 0.17 * pump.crest));
    for (const edge of edges) {
      if (!ragdoll.joints[edge.joint]) continue;
      const {from, to} = edge;
      const conductance = flowTime * Math.min(from.share, to.share);
      move(from, 'supply', to, 'supply', (pressureAt(from,'supply') - pressureAt(to,'supply')) * conductance * 2.4);
      move(to, 'return', from, 'return', (pressureAt(to,'return') - pressureAt(from,'return')) * conductance * 3.2);
    }
    for (const n of ordered) {
      move(n, 'supply', n, 'return', flowTime * n.share * 0.15 * Math.max(0, pressureAt(n,'supply') - pressureAt(n,'return')));
      n.supplyFlow = clamp01(n.supplyFlow / (dt * n.share));
      n.returnFlow = clamp01(n.returnFlow / (dt * n.share));
    }
  }

  function withdraw(seg, kind, requested) {
    const n = nodes.get(seg);
    if (!n || !(kind === 'supply' || kind === 'return') || !Number.isFinite(requested) || requested <= 0) return 0;
    const amount = Math.min(n[kind], requested);
    n[kind] -= amount;
    withdrawn += amount;
    spentFraction += amount / capacity;
    return amount;
  }

  reset();
  return {
    step, reset, split, withdraw, setTuning,
    get reserve() { return clamp01(1 - spentFraction); },
    get volumeMultiplier() { return volumeMultiplier; },
    get pressureMultiplier() { return pressureMultiplier; },
    get pulse() { return pump.crest * pump.energy; },
    connected(seg) { return nodes.get(seg)?.connected ?? false; },
    setPumpDrive(value) { if (Number.isFinite(value)) pumpDrive = clamp01(value); },
    pressure(seg, kind = 'supply') { return nodes.has(seg) ? outletPressure(nodes.get(seg), kind) : 0; },
    fill(seg, kind = 'supply') {
      const n = nodes.get(seg);
      return n ? clamp01(n[kind] / n[kind + 'Ref']) : 0;
    },
    flow(seg, kind = 'supply') { return nodes.get(seg)?.[kind + 'Flow'] ?? 0; },
    stats() {
      const branches = {};
      let storedVolume = 0;
      for (const n of ordered) {
        storedVolume += n.supply + n.return;
        branches[n.key] = {
          supplyVolume:n.supply, returnVolume:n.return, supplyPressure:outletPressure(n,'supply'),
          returnPressure:outletPressure(n,'return'), connected:n.connected,
          supplyFlow:n.supplyFlow, returnFlow:n.returnFlow,
        };
      }
      // The total available in this run is the resized reserve plus all
      // historical withdrawals. Compare it against measured storage + air + floor.
      const inventoryVolume = capacity * (1 - spentFraction) + withdrawn;
      return { capacity, inventoryVolume, storedVolume, lostVolume:withdrawn, pulse:pump.crest * pump.energy,
        pressure:outletPressure(pump,'supply'), drive:pumpDrive, branches };
    },
  };
}
