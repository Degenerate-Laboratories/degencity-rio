"""Assign finish and animation regions on the game's existing, grip-relative display meshes."""
import base64
import gzip
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "src/gyms/combat"
# Connected islands ranked by triangle count on the existing render meshes. Blue steel is the default.
# p: painted receiver, g: textured grip, w: oiled hardwood, s: satin hardware, r: ribbed rubber, o: optics.
FINISHES = {
    "vss": {"w": [0], "o": [1, 4, 17], "p": [14], "r": [15]},
    "marksman": {"p": [0], "r": [4], "o": [1, 5, 19], "s": [3, 6, 10, 11, 12, 13, 14, 15, 16, 17, 18]},
    "barrett": {"g": [7], "p": [3, 17], "o": [4, 5, 8, 21], "r": [6], "s": [12, 13, 18]},
    "support": {"p": [6, 8], "g": [1, 2, 7], "r": [0], "s": [5, 9, 13]},
    "m60": {"w": [7], "g": [0, 3], "p": [2, 5, 9], "r": [11], "s": [1, 4, 12]},
    "sten": {"p": [0], "g": [3], "s": [1, 10, 11]},
    "ppsh": {"w": [1], "s": [0, 4, 6], "r": [13]},
    "m1911": {"w": [3], "s": [2, 4, 9, 14], "r": [6]},
    "garand": {"w": [0, 6, 9], "s": [2, 5], "r": [4]},
    "luger": {"w": [0], "s": [1, 3, 4, 6, 10], "r": [11]},
    "xm8": {"p": [0, 8, 13], "g": [4, 6], "r": [5, 7], "o": [1], "s": [9]},
    "scar": {"p": [2, 4, 8, 13, 14], "g": [1], "r": [11], "s": [9]},
    "carbine": {"p": [7, 9], "g": [0, 1], "r": [8], "s": [2, 6, 11]},
    "g36": {"p": [0, 3, 8], "g": [4, 10, 13], "s": [1, 6, 12]},
    "ak": {"w": [3, 5, 14], "g": [2], "s": [1, 7, 9]},
    "aa12": {"p": [0], "g": [1], "s": [2, 4, 12]},
    "machine": {"p": [0], "g": [1, 8], "r": [4], "s": [5, 6, 7, 14]},
    "p90": {"p": [0, 4, 10], "g": [3], "r": [5], "s": [2, 8]},
    "compact": {"p": [6], "g": [1, 4], "s": [5, 10, 12]},
    "vector": {"p": [0, 3, 14], "g": [2, 13], "r": [8], "s": [1, 4, 12]},
    "fn2000": {"p": [0, 2, 11], "g": [8], "r": [3], "o": [10], "s": [1, 9]},
    "famas": {"p": [2, 5], "g": [1, 6], "r": [3], "s": [4, 8, 10]},
    "pump": {"p": [6], "g": [3, 11], "s": [1, 7, 8], "r": [2]},
    "sawedoff": {"w": [1, 6], "s": [0, 2, 3, 4]},
    "sidearm": {"g": [0], "s": [1, 7], "r": [4]},
    "revolver": {"w": [1], "s": [0, 2, 3, 6, 8]},
    "heavy": {"g": [3], "s": [1, 4, 7, 8], "r": [6]},
    "usp": {"g": [0], "s": [1, 9, 14], "r": [2, 7]},
}
# Sockets stay fixed. Only the selected visible hardware moves.
MOTION = {
    "sidearm": {"slide": [1, 3, 8], "magazine": [4]},
    "marksman": {"optic": [1], "bolt": [3]},
}


def regions(vertices, indices):
    positions = [v[:3] for v in vertices]
    parent = {v: v for v in positions}

    def root(point):
        while point != parent[point]:
            parent[point] = parent[parent[point]]
            point = parent[point]
        return point

    for i in range(0, len(indices), 3):
        a, b, c = (root(positions[j]) for j in indices[i:i + 3])
        parent[b] = parent[c] = a
    counts = {}
    for i in indices[::3]:
        k = root(positions[i])
        counts[k] = counts.get(k, 0) + 1
    ranks = {k: i for i, k in enumerate(sorted(counts, key=counts.get, reverse=True))}
    return [ranks[root(v)] for v in positions]


def runs(values, default):
    result = []
    last = default
    for i, value in enumerate(values):
        if value != last:
            result.extend((i, value))
            last = value
    return result


def main():
    data = memoryview(gzip.decompress(base64.b64decode((ROOT / "court-armory.rio64").read_bytes())))
    assert data[:4] == b"DCA1"
    cursor = 5
    output = {}
    for _ in range(data[4]):
        length = data[cursor]
        weapon = bytes(data[cursor + 1:cursor + 1 + length]).decode()
        cursor += 1 + length
        count = data[cursor]
        cursor += 1
        for _ in range(count):
            nv, ni = struct.unpack_from("<HI", data, cursor)
            cursor += 6
            vertex_data = data[cursor:cursor + nv * 10]
            cursor += nv * 10
            index_data = data[cursor:cursor + ni * 2]
            cursor += ni * 2
            if weapon not in FINISHES:
                continue
            vertices = list(struct.iter_unpack("<hhhbbbB", vertex_data))
            faces = struct.unpack(f"<{ni}H", index_data)
            islands = regions(vertices, faces)
            finishes = {i: name for name, parts in FINISHES[weapon].items() for i in parts}
            moving = {i: name for name, parts in MOTION.get(weapon, {}).items() for i in parts}
            roles = [finishes.get(island, "b") for island in islands]
            groups = [moving.get(islands[v], "body") for v in faces[::3]]
            output[weapon] = {"finish": runs(roles, "b"), "motion": runs(groups, "body")}
    assert output.keys() == FINISHES.keys()
    content = "{\n" + ",\n".join(f'  "{k}": ' + json.dumps(v, separators=(",", ":")) for k, v in output.items()) + "\n}\n"
    (ROOT / "weapon-regions.json").write_text(content)


if __name__ == "__main__":
    main()
