"""Fit the Night Detail command uniform to Ferraz's existing skin in its bind pose.

Usage: python3 tools/art/ferraz-uniform.py source.rioped destination.rioped
The original source mesh, textures, animation and VRM metadata pass through.
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np

source, destination = map(Path, sys.argv[1:])
original = gzip.decompress(source.read_bytes())
length = struct.unpack_from("<I", original, 12)[0]
doc = json.loads(original[20:20 + length])
binary = bytearray(original[28 + length:][:doc["buffers"][0]["byteLength"]])
primitives = doc["meshes"][0]["primitives"]
if len(primitives) != 1:
    raise ValueError("Use the original single-primitive Ferraz rig")
base = primitives[0]


def array(index, dtype, columns):
    accessor = doc["accessors"][index]
    view = doc["bufferViews"][accessor["bufferView"]]
    offset = view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    return np.frombuffer(bytes(binary), dtype=dtype, count=accessor["count"] * columns,
                         offset=offset).reshape(-1, columns)


attrs = base["attributes"]
points = array(attrs["POSITION"], "<f4", 3)
joints = array(attrs["JOINTS_0"], "u1", 4)
weights = array(attrs["WEIGHTS_0"], "<f4", 4)
faces = array(base["indices"], "<u2", 1).reshape(-1, 3)
faces = faces[(points[faces][:, :, 1].max(axis=1) > 1.18) &
              (points[faces][:, :, 1].min(axis=1) < 1.60)]
triangles = points[faces]
positions, colors, bones, influences, normals, indices = [], [], [], [], [], []
navy, gold, brass, enamel = (25, 43, 57), (237, 198, 111), (159, 116, 55), (34, 102, 105)


def fitted(u, v, lift, color, top):
    # Intersect the projected triangle and interpolate its actual skin weights.
    axes, depth = ((0, 2), 1) if top else ((0, 1), 2)
    a, b, c = triangles[:, 0, axes], triangles[:, 1, axes], triangles[:, 2, axes]
    ab, ac, ap = b - a, c - a, [u, v] - a
    def cross(l, r):
        return l[:, 0] * r[:, 1] - l[:, 1] * r[:, 0]
    det = cross(ab, ac)
    with np.errstate(divide="ignore", invalid="ignore"):
        s, t = cross(ap, ac) / det, cross(ab, ap) / det
    bary = np.column_stack((1 - s - t, s, t))
    hits = np.flatnonzero((abs(det) > 1e-10) & (bary.min(axis=1) >= -1e-5))
    # The source jacket has narrow gaps between sewn panels.
    if not len(hits):
        hits = np.flatnonzero((abs(det) > 1e-10) & (bary.min(axis=1) >= -.15))
        bary[hits] = np.maximum(bary[hits], 0)
        bary[hits] /= bary[hits].sum(axis=1)[:, None]
    if not len(hits):
        raise ValueError(f"Uniform extends outside the jacket at {u}, {v}")
    hit = hits[np.argmax((bary[hits] * triangles[hits, :, depth]).sum(axis=1))]
    p = bary[hit] @ triangles[hit]
    p[depth] += lift
    positions.append(p)
    normal = np.cross(triangles[hit, 1] - triangles[hit, 0], triangles[hit, 2] - triangles[hit, 0])
    normals.append(normal * np.sign(normal[depth]) / np.linalg.norm(normal))
    color_linear = (np.array(color) / 255 + .055) / 1.055
    colors.append(color_linear ** 2.4)
    vertex = faces[hit]
    blend = np.bincount(joints[vertex].ravel(), weights=(weights[vertex] * bary[hit, :, None]).ravel(),
                        minlength=4)
    select = np.argsort(blend)[-4:][::-1]
    bones.append(select)
    influences.append(blend[select] / blend[select].sum())


def strip(rows, color, lift, top=False):
    start = len(positions)
    for i, (left, right) in enumerate(rows):
        for u, v in [left, right]:
            fitted(u, v, lift, color, top)
        if i:
            a = start + i * 2
            indices.extend([a - 2, a - 1, a, a, a - 1, a + 1])


def panel(left, right, bottom, height, color, lift, top=False):
    strip([((x, bottom), (x, bottom + height)) for x in np.linspace(left, right, 9)],
          color, lift, top)


# Bound shoulder boards. Three transverse bands are a fictional Night Detail design.
for sign in [-1, 1]:
    for extent, half, finish, height in [(.214, .032, brass, .008), (.211, .027, navy, .010)]:
        panel(sign * .106, sign * extent, -.020 - half, 2 * half, finish, height, True)
    for x in [.154, .172, .190]:
        panel(sign * x, sign * (x + .009), -.045, .05, gold, .013, True)

# Two loops of dress cord sweep from the shoulder into the right breast fastening.
for loop in [0, 1]:
    rows = []
    for t in np.linspace(0, 1, 60):
        x = -.184 + .115 * t
        y = 1.485 - .112 * t - (.089 + .020 * loop) * np.sin(np.pi * t)
        rows.append(((x, y - .0034), (x, y + .0034)))
    strip(rows, gold if loop else brass, .006 + loop * .001)

# Enamel lozenge with a gold horizon, and the contrasting service ribbons.
def lozenge(x, y, width, height, color, lift):
    strip([((x + width * t, y - height * (1 - abs(t))),
            (x + width * t, y + height * (1 - abs(t)))) for t in np.linspace(-1, 1, 11)], color, lift)
lozenge(.102, 1.358, .032, .041, gold, .008)
lozenge(.102, 1.358, .023, .031, enamel, .010)
panel(.087, .117, 1.355, .005, gold, .012)
panel(.064, .14, 1.409, .014, brass, .006)
for i, hue in enumerate([enamel, (194, 175, 125), (130, 52, 49), navy]):
    panel(.066 + i * .018, .082 + i * .018, 1.411, .010, hue, .008)
for y in [1.228, 1.307, 1.388, 1.465]:
    lozenge(.008, y, .006, .006, brass, .006)


def append(data, dtype, kind, component, target, bounds=False):
    data = np.asarray(data, dtype=dtype)
    binary.extend(bytes(-len(binary) % 4))
    view = len(doc["bufferViews"])
    doc["bufferViews"].append(dict(buffer=0, byteOffset=len(binary), byteLength=data.nbytes, target=target))
    binary.extend(data.tobytes())
    acc = dict(bufferView=view, componentType=component, count=len(data), type=kind)
    if bounds:
        acc.update(min=data.min(axis=0).tolist(), max=data.max(axis=0).tolist())
    doc["accessors"].append(acc)
    return len(doc["accessors"]) - 1


material = len(doc["materials"])
doc["materials"].append(dict(name="Night Detail command embroidery", doubleSided=True,
                             pbrMetallicRoughness=dict(metallicFactor=.24, roughnessFactor=.55)))
primitives.append(dict(material=material, attributes={
    "POSITION": append(positions, "<f4", "VEC3", 5126, 34962, True),
    "NORMAL": append(normals, "<f4", "VEC3", 5126, 34962),
    "COLOR_0": append(colors, "<f4", "VEC3", 5126, 34962),
    "JOINTS_0": append(bones, "u1", "VEC4", 5121, 34962),
    "WEIGHTS_0": append(influences, "<f4", "VEC4", 5126, 34962)},
    indices=append(indices, "<u2", "SCALAR", 5123, 34963)))
doc["buffers"][0]["byteLength"] = len(binary)
binary.extend(bytes(-len(binary) % 4))
meta = json.dumps(doc, separators=(",", ":")).encode()
meta += b" " * (-len(meta) % 4)
glb = struct.pack("<4sII", b"glTF", 2, 28 + len(meta) + len(binary))
glb += struct.pack("<I4s", len(meta), b"JSON") + meta + struct.pack("<I4s", len(binary), b"BIN\0") + binary
destination.write_bytes(gzip.compress(glb, mtime=0))
