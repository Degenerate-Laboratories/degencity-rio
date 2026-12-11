"""Pack the existing DegenQuest foundation male in shorts for Rio's street-cast loader.

Usage: python3 tools/cast/stage-swimwear.py <male.vrm> <characters checkout> <jog.glb>
"""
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
raw = Path(sys.argv[1]).read_bytes()
if hashlib.sha256(raw).hexdigest() != "cef08f8baabf2ab9274bfe2fd5f15039cb9824c5f1a118ffef28ac64cfc234f2":
    raise ValueError("Expected the accepted DegenQuest foundation-male VRM")
size = struct.unpack_from("<I", raw, 12)[0]
doc = json.loads(raw[20:20+size])
binary = raw[28+size:]
images = {image["bufferView"]: image for image in doc["images"]}
data = bytearray()
for i, view in enumerate(doc["bufferViews"]):
    at = view.get("byteOffset", 0)
    chunk = binary[at:at+view["byteLength"]]
    if i in images:
        img = Image.open(io.BytesIO(chunk)).convert("RGB")
        img.thumbnail((512, 512), Image.Resampling.LANCZOS)
        dest = io.BytesIO()
        img.save(dest, format="JPEG", quality=86, subsampling=0)
        chunk = dest.getvalue()
        images[i]["mimeType"] = "image/jpeg"
    view.update(byteOffset=len(data), byteLength=len(chunk))
    data.extend(chunk)
    data.extend(b"\0" * (-len(chunk) % 4))
doc["buffers"][0]["byteLength"] = len(data)
header = json.dumps(doc, separators=(",", ":")).encode()
header += b" " * (-len(header) % 4)
with tempfile.TemporaryDirectory() as tmp:
    temp = Path(tmp)
    staged = temp / "swim-trunks.glb"
    staged.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28+len(header)+len(data), len(header), 0x4e4f534a)
                       + header + struct.pack("<II", len(data), 0x004e4942) + data)
    subprocess.run(["node", str(root / "tools/cast/bake-street-motion.mjs"), sys.argv[2], tmp, sys.argv[3]], check=True)
    packed = gzip.compress(staged.with_suffix(".animated").read_bytes(), compresslevel=7, mtime=0)
    (root / "src/client/assets/crowd/swim-trunks.rioped").write_bytes(packed)
    print(f"swim-trunks.rioped {len(packed)} bytes")
