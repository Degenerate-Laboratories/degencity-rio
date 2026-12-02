"""Bake the Maré Cheia shirts and Luana’s evening wrap from the shipped Meshy rigs.

Uses Python, Pillow, and NumPy. The teacher already wears a red shirt. Only
cloth inside the rest-pose garment is recoloured. Skin, face, signs, normal
maps and the street versions of all four people keep their original pixels.
Run from the Rio root after staging the original protester rigs.
"""
import gzip
import io
import json
from pathlib import Path
import struct

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

output = Path("src/campaign/police-art")
output.mkdir(parents=True, exist_ok=True)
for role in ("drummer", "resident", "retiree", "masked", "luana-evening"):
    skin = "luana-towel" if role == "luana-evening" else "protester-" + role
    raw = gzip.decompress(Path(f"src/client/assets/crowd/{skin}.rioped").read_bytes())
    length = struct.unpack_from("<I", raw, 12)[0]
    mesh = json.loads(raw[20:20+length])
    binary = raw[28+length:]
    prim = mesh["meshes"][0]["primitives"][0]
    def view(i):
        v = mesh["bufferViews"][i]
        start = v.get("byteOffset", 0)
        return binary[start:start+v["byteLength"]]
    def accessor(i, channels):
        a = mesh["accessors"][i]
        dtype = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]]
        return np.frombuffer(view(a["bufferView"]), dtype=dtype, offset=a.get("byteOffset",0),
                             count=a["count"]*channels).reshape((-1, channels))
    xyz = accessor(prim["attributes"]["POSITION"], 3)
    uv = accessor(prim["attributes"]["TEXCOORD_0"], 2)
    faces = accessor(prim["indices"], 1).reshape(-1, 3)
    tex = mesh["materials"][prim["material"]]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
    img = mesh["images"][mesh["textures"][tex]["source"]]
    original = Image.open(io.BytesIO(view(img["bufferView"]))).convert("RGB")
    w, h = original.size
    pixels = np.asarray(original, dtype=float) / 255
    red, green, blue = pixels.transpose(2, 0, 1)
    garment = Image.new("L", (w,h))
    draw = ImageDraw.Draw(garment)
    centers = xyz[faces].mean(axis=1)
    height = xyz[:,1].max()
    waist = {"masked":.46, "drummer":.43, "resident":.49, "retiree":.30, "luana-evening":.15}[role]
    for face,(x,y,z) in zip(faces,centers):
        if waist < y/height < (.83 if role == "luana-evening" else .875):
            draw.polygon([tuple(q) for q in uv[face]*[w,h]], fill=255)
    near = np.asarray(garment.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(.65)))/255
    if role=="luana-evening":
        colour=(blue>.19) & (blue>.72*red) & (green>.80*red) & (red>.9*green)
    elif role == "masked":
        colour = (np.max(pixels,axis=2)<.52) & (np.max(pixels,axis=2)-np.min(pixels,axis=2)<.115)
    elif role=="resident":
        colour = (red>.24) & (green>.20) & (blue<.80*green) & (green>.77*red)
    else:
        colour = (green>1.04*red) & (green>1.16*blue)
    lum = pixels @ [.23,.63,.14]
    value = np.clip(.07+lum*(1.75 if role=="masked" else 1.27), 0,1)
    dyed = np.stack([value*.93,value*.13,value*.19],axis=2)
    if role=="luana-evening":
        dyed = np.stack([value*.055,value*.30,value*.31],axis=2)
    blend = (near*colour)[:,:,None]
    painted = Image.fromarray(np.uint8(np.clip(pixels*(1-blend)+dyed*blend,0,1)*255))
    painted.save(output/f"{role}.webp", quality=88, method=6)
    print(role, original.size,round(np.mean(blend)*100,1),"% of atlas")
