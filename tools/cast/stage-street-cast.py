"""Prepare a tested cast's LODs and bake the checked motions onto their original joints, adding it to the roster.
Usage: stage-street-cast.py <characters checkout> <pinned jog glb> [cast, default v03] [face ids, comma separated]
With face ids it packs only those actors' face rigs (full mesh, morph targets and expressions) as <id>.face.rioped
and leaves the roster and every street file alone. For the corrected prologue rigs pass intro and the
private pair fixture directory instead of the cast version and face list (make stage-intro-faces)."""
import gzip
import hashlib
import io
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
source = Path(sys.argv[1]).resolve()
cast = sys.argv[3] if len(sys.argv) > 3 else "v03"
cache = source / f"cache/degencity-rio/cast-{cast}"
target = root / "src/client/assets/crowd"

def glb(raw):
    n = struct.unpack_from("<I", raw, 12)[0]
    return json.loads(raw[20:20+n]), raw[28+n:]

def padded(data, fill=b"\0"):
    return data + fill * (-len(data) % 4)

def checked(path, digest):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Source hash differs for {path}")
    return raw

def graded(key):
    grade = json.loads((cache / key / "audit-polished.json").read_text())["grade"]
    if grade not in ("acceptable", "polished"):
        raise ValueError(f"Unreviewed art for {key}")
    return grade

def passed(folder):
    reports = {}
    for file in sorted(folder.glob("*-check.json")):
        report = json.loads(file.read_text())
        if report["states"]["testsPassed"] and report["corruptRejected"] and report["abortedRejected"]:
            reports.update(dict.fromkeys(report["result"], report))
    return reports

def prepare(actor, report, temp, pins):
    key = actor["id"]
    folder = cache / key
    grade = graded(key)
    rig, _ = glb(checked(folder / "actor.vrm", report["inputHashes"][key]))
    lod = key + "/actor-lod2.glb"
    doc, data = glb(checked(cache / lod, pins[lod]))
    if [(n.get("name"), n.get("children")) for n in doc["nodes"]] != [(n.get("name"), n.get("children")) for n in rig["nodes"]]:
        raise ValueError(f"LOD changed rig for {key}")
    doc["extensions"] = rig["extensions"]
    doc["extensionsUsed"] = rig["extensionsUsed"]
    write(doc, data, temp / (key+".glb"))
    return {"id":key, "grade":grade, "group":actor["group"]}

def write(doc, data, path, large=None, large_side=1024):
    """Images become JPEG of 512 px at most, `large_side` px for the image `large`."""
    out = bytearray()
    images = {img["bufferView"]: img for img in doc["images"]}
    for i, view in enumerate(doc["bufferViews"]):
        off = view.get("byteOffset", 0)
        chunk = data[off:off+view["byteLength"]]
        if i in images:
            img = Image.open(io.BytesIO(chunk)).convert("RGB")
            side = large_side if images[i] is large else 512
            img.thumbnail((side, side), Image.Resampling.LANCZOS)
            dest = io.BytesIO()
            img.save(dest, format="JPEG", quality=85, subsampling=0)
            chunk = dest.getvalue()
            images[i]["mimeType"] = "image/jpeg"
        view.update(byteOffset=len(out), byteLength=len(chunk))
        out.extend(padded(chunk))
    doc["buffers"] = [{"byteLength": len(out)}]
    header = padded(json.dumps(doc, separators=(",", ":")).encode(), b" ")
    path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28+len(header)+len(out), len(header), 0x4e4f534a) + header + struct.pack("<II", len(out), 0x004e4942) + out)

def bake(temp):
    subprocess.run(["node", str(root / "tools/cast/bake-street-motion.mjs"), str(source), str(temp), sys.argv[2]], check=True)

# The two prologue close-ups use a full-size colour atlas. The small towel fallback
# keeps the bathroom costume even when the speaking rig fails to load.
if cast == "intro":
    work = Path(sys.argv[4])
    report = json.loads((work / "rig-towel-grill-check.json").read_text())
    if not (report["states"]["testsPassed"] and report["corruptRejected"] and report["abortedRejected"]):
        raise ValueError("Intro loader checks failed")
    with tempfile.TemporaryDirectory() as tmp:
        temp = Path(tmp)
        for key in ("luana-towel", "tome"):
            doc, data = glb(checked(work / key / "actor.vrm", report["inputHashes"][key]))
            pbr = next(m for m in doc["materials"] if m["name"] == "Material_0")["pbrMetallicRoughness"]
            colour = doc["textures"][pbr["baseColorTexture"]["index"]]["source"]
            write(doc, data, temp / (key + ".face.glb"), doc["images"][colour], 2048)
        doc, data = glb((work / "luana-towel-low.vrm").read_bytes())
        write(doc, data, temp / "luana-towel.glb")
        bake(temp)
        for file in temp.glob("*.animated"):
            (target / (file.stem + ".rioped")).write_bytes(gzip.compress(file.read_bytes(), compresslevel=7, mtime=0))
    sys.exit()

if len(sys.argv) > 4:
    # A face rig is its own rig and mesh, tested by its own loader check; the art grade is the body's.
    faces = source / f"cache/degencity-rio/cast-{cast}-face"
    reports = passed(faces / "loader-checks")
    with tempfile.TemporaryDirectory() as tmp:
        temp = Path(tmp)
        for key in sys.argv[4].split(","):
            graded(key)
            doc, data = glb(checked(faces / key / "actor.vrm", reports[key]["inputHashes"][key]))
            body = next(m for m in doc["materials"] if m["name"] == "Material_0")["pbrMetallicRoughness"]["baseColorTexture"]["index"]
            write(doc, data, temp / (key+".glb"), doc["images"][doc["textures"][body]["source"]])
        bake(temp)
        for key in sys.argv[4].split(","):
            packed = gzip.compress((temp / (key+".animated")).read_bytes(), compresslevel=7, mtime=0)
            (target / (key+".face.rioped")).write_bytes(packed)
            print(f"{key}.face.rioped {len(packed)} bytes")
    sys.exit()

reports = passed(cache / "loader-checks")
pins = {name:digest for digest, name in (line.split() for line in (cache / "lod-sha256.txt").read_text().splitlines())}
actors = json.loads((source / f"data/rio-cast-{cast}.json").read_text())["actors"]
target.mkdir(exist_ok=True, parents=True)
with tempfile.TemporaryDirectory() as tmp:
    temp = Path(tmp)
    roster = [prepare(actor, reports[actor["id"]], temp, pins) for actor in actors if actor["id"] in reports]
    bake(temp)
    for row in roster:
        raw = (temp / (row["id"]+".animated")).read_bytes()
        (target / (row["id"]+".rioped")).write_bytes(gzip.compress(raw, compresslevel=7, mtime=0))
    # Casts staged earlier stay; one staged again replaces its own rows.
    staged = {row["id"] for row in roster}
    kept = [row for row in json.loads((target / "roster.json").read_text()) if row["id"] not in staged] if (target / "roster.json").exists() else []
    (target / "roster.json").write_text(json.dumps(kept + roster, indent=2)+"\n")
    print(f"{len(roster)} ready actors staged")
