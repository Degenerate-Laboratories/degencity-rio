// Meshopt-compresses the buffer views of a .rioped (a VRM GLB) in place: same JSON, same accessors, smaller file.
// The cast loader already decodes EXT_meshopt_compression. Indices, joints and animation stay exact; positions,
// normals, UVs, skin weights and face shapes keep `bits` of mantissa (the EXPONENTIAL filter), still plain floats.
import { MeshoptEncoder } from "meshoptimizer";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const EXT = "EXT_meshopt_compression";
const copy = view => new Uint8Array(view).buffer; // a Buffer's own slice() is a view of the whole file
const elements = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const widths = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
// Skin weights are renormalised by the loader, so their rounding cannot pull a vertex.
export const bits = { POSITION: 16, NORMAL: 8, TANGENT: 8, TEXCOORD: 13, WEIGHTS: 10, morph: 16 };

export async function packGlb(bytes, tally) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (data.getUint32(0, true) !== 0x46546c67) return bytes; // not a GLB
  const jsonLength = data.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const bin = new Uint8Array(bytes.subarray(28 + jsonLength, 28 + jsonLength + data.getUint32(20 + jsonLength, true))); // a copy: vertices move
  if (json.buffers?.length !== 1 || json.extensionsUsed?.includes(EXT)) return bytes;

  // What each view holds: its element size, whether it is an index list, and how many mantissa bits it may keep.
  const use = new Map(), times = new Map();
  const note = (accessor, kind) => {
    const a = json.accessors[accessor];
    times.set(accessor, (times.get(accessor) ?? 0) + 1);
    if (a?.bufferView === undefined) return;
    const size = elements[a.type] * widths[a.componentType], u = use.get(a.bufferView) ?? { size, kind, ok: true };
    if (u.size !== size || u.kind !== kind || a.byteOffset || a.sparse) u.ok = false;
    u.accessors = (u.accessors ?? 0) + 1;
    use.set(a.bufferView, u);
  };
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) {
    if (p.indices !== undefined) note(p.indices, (p.mode ?? 4) === 4 ? "TRIANGLES" : "INDICES");
    for (const [name, a] of Object.entries(p.attributes)) note(a, name.replace(/_\d+$/, ""));
    for (const target of p.targets ?? []) for (const a of Object.values(target)) note(a, "morph");
  }
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) note(skin.inverseBindMatrices, "exact");
  for (const clip of json.animations ?? []) for (const s of clip.samplers) { note(s.input, "exact"); note(s.output, "exact"); }
  for (const a of json.accessors) if (a.sparse) for (const v of [a.sparse.indices.bufferView, a.sparse.values.bufferView]) use.set(v, { ok: false });

  // Put each primitive's triangles in vertex-cache order and renumber its vertices in the order they are first used:
  // the same triangles with the same data, but neighbours sit together and the index list runs near-sequential, which
  // is what both codecs compress. Only where the primitive owns its index list and every vertex stream outright.
  // Triangle order shows only through blended materials, so a file with one keeps its order.
  const sortTriangles = !json.materials?.some(m => m.alphaMode === "BLEND");
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) {
    const streams = [...Object.values(p.attributes), ...(p.targets ?? []).flatMap(t => Object.values(t))];
    const own = a => times.get(a) === 1 && use.get(json.accessors[a].bufferView)?.ok && use.get(json.accessors[a].bufferView).accessors === 1 && !json.bufferViews[json.accessors[a].bufferView].byteStride;
    if (p.indices === undefined || (p.mode ?? 4) !== 4 || ![p.indices, ...streams].every(own)) continue;
    const at = a => { const v = json.bufferViews[json.accessors[a].bufferView]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
    const list = at(p.indices), wide = json.accessors[p.indices].componentType === 5125, vertices = json.accessors[streams[0]].count;
    if (!wide && json.accessors[p.indices].componentType !== 5123 || streams.some(a => json.accessors[a].count !== vertices)) continue;
    const before = wide ? new Uint32Array(copy(list)) : Uint32Array.from(new Uint16Array(copy(list))), after = before.slice();
    const [remap] = MeshoptEncoder.reorderMesh(after, sortTriangles, false);
    const to = new Uint32Array(vertices).fill(0xffffffff);
    let next = 0;
    for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) { to[v] = remap[v]; next++; }
    for (let v = 0; v < vertices; v++) if (to[v] === 0xffffffff) to[v] = next++; // vertices no triangle uses keep a slot at the end
    // Mapped back to the old numbering, the new list holds exactly the old triangles (any order, corners rotated).
    const from = new Uint32Array(vertices);
    for (let v = 0; v < vertices; v++) from[to[v]] = v;
    const triangles = (ids, name) => { const out = []; for (let k = 0; k < ids.length; k += 3) { const t = [name(ids[k]), name(ids[k + 1]), name(ids[k + 2])], low = t.indexOf(Math.min(...t)); out.push(`${t[low]},${t[(low + 1) % 3]},${t[(low + 2) % 3]}`); } return out.sort().join(";"); };
    if (triangles(before, v => v) !== triangles(after, v => from[v])) throw Error("a triangle changed in the reorder");
    for (const a of streams) {
      const view = at(a), size = view.length / vertices, old = view.slice();
      for (let v = 0; v < vertices; v++) view.set(old.subarray(v * size, v * size + size), to[v] * size);
      for (let v = 0; v < vertices; v++) for (let c = 0; c < size; c++) if (old[v * size + c] !== view[to[v] * size + c]) throw Error("a vertex moved to the wrong slot");
    }
    list.set(new Uint8Array((wide ? after : Uint16Array.from(after)).buffer));
  }

  const parts = [];
  let length = 0, fallback = 0;
  const put = chunk => { const at = length; parts.push(chunk); length += chunk.length; const pad = -length & 3; if (pad) { parts.push(new Uint8Array(pad)); length += pad; } return at; };
  json.bufferViews.forEach((view, i) => {
    const source = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength), u = use.get(i);
    const index = u?.kind === "TRIANGLES" || u?.kind === "INDICES";
    if (!u?.ok || view.byteStride && view.byteStride !== u.size || (index ? u.size < 2 : u.size % 4) || view.byteLength % u.size) {
      view.byteOffset = put(source); tally?.(u?.kind ?? "other", source.length, source.length); return;
    }
    const count = view.byteLength / u.size, keep = bits[u.kind];
    const mode = index ? (u.kind === "TRIANGLES" && count % 3 === 0 ? "TRIANGLES" : "INDICES") : "ATTRIBUTES";
    const filtered = keep ? MeshoptEncoder.encodeFilterExp(new Float32Array(copy(source)), count, u.size, keep) : source;
    const packed = MeshoptEncoder.encodeGltfBuffer(filtered, count, u.size, mode, 0);
    // The game's own decoder must give back what went in: exactly, or within the kept mantissa.
    const back = new Uint8Array(view.byteLength);
    MeshoptDecoder.decodeGltfBuffer(back, count, u.size, packed, mode, keep ? "EXPONENTIAL" : "NONE");
    if (keep) {
      // The filter steps every value under 1 by 2^(1-bits): at 16 bits 0.03 mm on a body or a face shape in metres,
      // 0.06 of a texel on a 2048 map; larger values keep the same share of their size.
      const a = new Float32Array(copy(source)), b = new Float32Array(back.buffer), n = u.size / 4, slack = 2 ** (1 - keep);
      for (let k = 0; k < a.length; k += n) {
        let top = 0, off = 0;
        for (let c = 0; c < n; c++) { top = Math.max(top, Math.abs(a[k + c])); off = Math.max(off, Math.abs(a[k + c] - b[k + c])); }
        if (!(off <= slack * Math.max(top, 1))) throw Error(`view ${i} (${u.kind}) drifted by ${off} on a vector of size ${top}`);
      }
    } else if (mode === "TRIANGLES") { // the index codec may rotate a triangle's corners, never reorder or reverse them
      const read = u.size === 2 ? new Uint16Array(copy(source)) : new Uint32Array(copy(source)), got = u.size === 2 ? new Uint16Array(back.buffer) : new Uint32Array(back.buffer);
      for (let k = 0; k < count; k += 3) { const r = [0, 1, 2].find(r => [0, 1, 2].every(c => read[k + c] === got[k + (c + r) % 3])); if (r === undefined) throw Error(`view ${i} triangle ${k / 3} changed`); }
    } else if (Buffer.compare(back, source)) throw Error(`view ${i} (${u.kind}) did not round-trip`);
    view.extensions = { ...view.extensions, [EXT]: { buffer: 0, byteOffset: put(packed), byteLength: packed.length, byteStride: u.size, count, mode, ...(keep ? { filter: "EXPONENTIAL" } : {}) } };
    tally?.(u.kind, source.length, packed.length);
    view.buffer = 1; view.byteOffset = fallback; fallback += view.byteLength + (-view.byteLength & 3);
    delete view.byteStride;
  });
  if (!fallback) return bytes;
  json.buffers = [{ byteLength: length }, { byteLength: fallback, extensions: { [EXT]: { fallback: true } } }];
  for (const list of ["extensionsUsed", "extensionsRequired"]) json[list] = [...new Set([...(json[list] ?? []), EXT])];
  let text = new TextEncoder().encode(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc(-text.length & 3, 0x20)]);
  const out = Buffer.alloc(28 + text.length + length);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(text.length, 12); out.writeUInt32LE(0x4e4f534a, 16); out.set(text, 20);
  out.writeUInt32LE(length, 20 + text.length); out.writeUInt32LE(0x004e4942, 24 + text.length);
  Buffer.concat(parts).copy(out, 28 + text.length);
  return out;
}
