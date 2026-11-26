"""Bake the supplied CGTrader OBJ into the court's hand-mounted, quantized render data."""
import argparse
import base64
import gzip
import hashlib
import math
import struct
from pathlib import Path

# Each entry is a loadout ID and the artist's grip position along the side silhouette.
MODELS = {
    "VSS_Sniper": ("vss", .36), "L115_Awp": ("marksman", .25), "Barett": ("barrett", .25),
    "M249": ("support", .29), "M60": ("m60", .31), "Minigun": ("minigun", .16),
    "Sten": ("sten", .31), "PPHS": ("ppsh", .34), "M1911": ("m1911", .18),
    "M1Garand": ("garand", .30), "LugerP08": ("luger", .19), "XM8": ("xm8", .31),
    "ScarH": ("scar", .31), "M16A4": ("carbine", .30), "G36": ("g36", .38),
    "AK47": ("ak", .30), "AA12": ("aa12", .31), "Uzi": ("machine", .37),
    "P90": ("p90", .68), "Mp5K": ("compact", .16), "Kriss_Vector": ("vector", .37),
    "FN2000": ("fn2000", .51), "Famas": ("famas", .40), "Spas-12": ("pump", .07),
    "SawedOff": ("sawedoff", .10), "Glock17": ("sidearm", .18), "Revolver": ("revolver", .12),
    "Deagle": ("heavy", .20), "Usp45-Silenced": ("usp", .10),
}
PART_OWNERS = {
    "StenMagazine": "Sten", "Pistol_Magazine": "M1911", "Pistol_Magazine_1": "Glock17",
    "Pistol_Magazine_2": "Deagle", "Pistol_Magazine_3": "Usp45-Silenced",
    "Minigun_Front": "Minigun", "SawedOff_Hold": "SawedOff", "SawedOff_Barrel": "SawedOff",
}
SOURCE_SHA256 = "04dd2fc2e1b0b0cabb3c0f79acda55e53933c1cb9ed451c084d648445e81adf6"


def bake(source):
    raw = source.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA256:
        raise ValueError("Expected the reviewed WeaponsOBJ.obj from CGTrader item 3596006")
    vertices, normals, objects = [], [], {}
    for line in raw.decode("ascii").splitlines():
        fields = line.split()
        if not fields:
            continue
        tag, data = fields[0], fields[1:]
        if tag == "v":
            vertices.append(tuple(map(float, data)))
        elif tag == "vn":
            normals.append(tuple(map(float, data)))
        elif tag == "o":
            part = data[0]
            owner = PART_OWNERS.get(part, part.split("_Magazine")[0].removesuffix("_Top"))
            faces = []
            objects.setdefault(owner, []).append((part, faces))
        elif tag == "f":
            face = [tuple(int(i) - 1 for i in field.split("/")[::2]) for field in data]
            for j in range(1, len(face) - 1):
                faces.extend((face[0], face[j], face[j + 1]))
    if objects.keys() != MODELS.keys():
        raise ValueError(f"Unexpected model groups: {objects.keys() ^ MODELS.keys()}")

    result = bytearray(b"DCA1" + bytes([len(objects)]))
    for root, (loadout, grip) in MODELS.items():
        parts = objects[root]
        coords = [vertices[i] for _, faces in parts for i, _ in faces]
        lo, hi = min(p[2] for p in coords), max(p[2] for p in coords)
        length = hi - lo
        tip = [p for p in coords if p[2] >= hi - length * .005]
        cx, cy = [(max(p[a] for p in tip) + min(p[a] for p in tip)) / 2 for a in (0, 1)]
        chunks = [[], []]  # rigid parts and rotating front assembly
        for part, faces in parts:
            shade = int("Magazine" in part or part.endswith("_Top"))
            chunks[int(part == "Minigun_Front")].extend((v, n, shade) for v, n in faces)
        chunks = [chunk for chunk in chunks if chunk]
        result.extend(bytes([len(loadout)]) + loadout.encode() + bytes([len(chunks)]))
        for chunk in chunks:
            keys = dict.fromkeys(chunk)
            indices = {key: i for i, key in enumerate(keys)}
            result.extend(struct.pack("<HI", len(keys), len(chunk)))
            for v, n, shade in keys:
                x, y, z = vertices[v]
                nx, ny, nz = normals[n]
                magnitude = math.hypot(nx, ny, nz) or 1
                pos = [(cx-x)/length, (y-cy)/length, grip - (z-lo)/length]
                normal = [-nx / magnitude, ny / magnitude, -nz / magnitude]
                result.extend(struct.pack("<3h3bB", *(round(c * 16384) for c in pos),
                                          *(round(c * 127) for c in normal), shade))
            result.extend(struct.pack(f"<{len(chunk)}H", *(indices[k] for k in chunk)))
    return base64.b64encode(gzip.compress(result, compresslevel=9, mtime=0))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("obj", type=Path)
    args = parser.parse_args()
    output = Path(__file__).resolve().parents[2] / "src/gyms/combat/court-armory.rio64"
    output.write_bytes(bake(args.obj))
    print(f"Packed {len(MODELS)} court models into {output.name} ({output.stat().st_size:,} bytes)")
