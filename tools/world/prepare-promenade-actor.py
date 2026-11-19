"""Reduce the independently licensed walk/jog figure for the offline promenade."""
import io
from PIL import Image
import hashlib
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
original=Path(sys.argv[1]).read_bytes()
if hashlib.sha256(original).hexdigest()!="b29700eeba1607d879f85f0a93a58ad458d5397ec509226826b0868b2ce40777":
    raise ValueError("Use the reviewed Innerscene locomotion collection asset.")
size=struct.unpack_from("<I",original,12)[0]
doc=json.loads(original[20:20+size])
doc["animations"]=[a for a in doc["animations"] if a["name"] in {"Walk_Relaxed","Jog","Idle_Standing"}]
# The collection's handheld prop belongs to its original carry clip.
for node in doc["nodes"]:
    if "mesh" in node and doc["meshes"][node["mesh"]].get("name") in {"Original held accessory","teeth_base","Hairline | fine scalp roots"}:
        del node["mesh"]
        node.pop("skin",None)
for material in doc["materials"]:
    if material.get("name")=="Sam | original top": material["name"]="Shirt"
    if material.get("name")=="Sam | original bottom": material["name"]="Trousers"
text=json.dumps(doc,separators=(",",":")).encode()
text+=b" "*(-len(text)%4)
chunk=struct.pack("<I4s",len(text),b"JSON")+text+original[20+size:]
with tempfile.TemporaryDirectory() as scratch:
    temp=Path(scratch)/"source.glb"
    temp.write_bytes(struct.pack("<4sII",b"glTF",2,12+len(chunk))+chunk)
    out=ROOT/"src/world/assets/people/promenade.glb"
    simplified=Path(scratch)/"geometry.glb"
    subprocess.run(["gltfpack","-i",str(temp),"-o",str(simplified),"-si","0.12","-sa","-sp","-af","20","-km"],check=True)
    packed=simplified.read_bytes()
    header=struct.unpack_from("<I",packed,12)[0]
    result=json.loads(packed[20:20+header]);binary=packed[28+header:]
    by_view={im["bufferView"]:im for im in result.get("images",[])}
    output=bytearray()
    for index,view in enumerate(result["bufferViews"]):
        offset=view.get("byteOffset",0)
        contents=binary[offset:offset+view["byteLength"]]
        if index in by_view:
            im=Image.open(io.BytesIO(contents)).convert("RGBA")
            im.thumbnail((512,512),Image.Resampling.LANCZOS)
            stream=io.BytesIO();im.save(stream,format="WEBP",quality=80,method=6)
            contents=stream.getvalue()
            by_view[index]["mimeType"]="image/webp"
        output.extend(bytes((-len(output))%4))
        view["byteOffset"],view["byteLength"]=len(output),len(contents)
        output.extend(contents)
    for tex in result["textures"]:
        tex.setdefault("extensions",{})["EXT_texture_webp"]={"source":tex.pop("source")}
    for key in ("extensionsRequired","extensionsUsed"):
        result.setdefault(key,[]).append("EXT_texture_webp")
    result["buffers"][0]["byteLength"]=len(output)
    output.extend(bytes((-len(output))%4))
    meta=json.dumps(result,separators=(",",":")).encode();meta+=b" "*(-len(meta)%4)
    chunks=struct.pack("<I4s",len(meta),b"JSON")+meta+struct.pack("<I4s",len(output),b"BIN\0")+output
    out.write_bytes(struct.pack("<4sII",b"glTF",2,len(chunks)+12)+chunks)
    print(out.name,out.stat().st_size)
