"""Bake exposed stone and its large-scale weathering from IPP's CC BY 4.0 orthophoto.
The envelopes are in the photo's 880-pixel-wide review frame, north up. They
exclude city blocks and the bay. Inside them pale bare ground contributes
coverage and green canopy breaks up the rock faces and preserves wooded gullies.
"""
import base64
import json
import math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from pair import DATA, orthophoto

lon,lat=json.loads((DATA/"districts.json").read_text())["lapa"]["origin"]
east=111320*math.cos(math.radians(lat))
photo,(w,s,e,n)=orthophoto("babilonia_outcrop",lon+170/east,lat-5190/110760,
                           lon+1910/east,lat-4210/110760,1)
scale=photo.width/880
envelope=Image.new("L",photo.size)
pen=ImageDraw.Draw(envelope)
for ring in [
    [(145,214),(192,149),(268,136),(301,104),(391,99),(445,113),(407,131),(333,157),(273,183),(217,211),(186,258),(169,253)],
    [(187,211),(282,174),(391,153),(478,130),(529,140),(562,162),(648,180),(719,185),(754,206),(687,212),(593,204),(528,186),(476,185),(402,204),(338,209),(286,216),(228,234),(187,245)],
    [(757,219),(795,207),(879,202),(879,259),(812,260),(742,292),(750,257)]
]:
    pen.polygon([(round(x*scale),round(y*scale)) for x,y in ring],fill=255)
mask=Image.new("L",photo.size)
mask.putdata([min(255,max(0,round((r-g+9)*12)))*min(1,max(0,(r-19)/28)) for r,g,b in photo.getdata()])
mask=ImageChops.multiply(mask,envelope.filter(ImageFilter.GaussianBlur(3)))
# Four metres per texel is sufficient for individual gaps in the crowns.
bounds=[(w-lon)*east,(lat-n)*110760,(e-lon)*east,(lat-s)*110760]
width,height=round((bounds[2]-bounds[0])/4),round((bounds[3]-bounds[1])/4)
bounds=[round(k,3) for k in bounds]
mask=mask.resize((width,height),Image.Resampling.BOX)
# Crop empty margins to keep both the upload and CPU lookup small.
box=mask.getbbox()
bx,bz,ex,ez=bounds
bounds=[bx+(ex-bx)*box[0]/width,bz+(ez-bz)*box[1]/height,
        bx+(ex-bx)*box[2]/width,bz+(ez-bz)*box[3]/height]
mask=mask.crop(box)
luminance=photo.convert("L")
macro=luminance.crop((round(box[0]*photo.width/width),round(box[1]*photo.height/height),
                      round(box[2]*photo.width/width),round(box[3]*photo.height/height)))
macro.save(DATA/"babilonia-rock-weather.webp",quality=88,method=6)
width,height=mask.size
# Each row begins at its first affected column. Encode only the populated part of each row.
rows=[]
for z in range(height):
    line=mask.crop((0,z,width,z+1));span=line.getbbox()
    if not span:rows.append([0,""]);continue
    first,_,end,_=span
    values=bytearray()
    for x in range(first,end):
        v=mask.getpixel((x,z))
        values.append(v)
    rows.append([first,base64.b64encode(values).decode("ascii")])
(DATA/"babilonia-rock.json").write_text(json.dumps(dict(bounds=[round(k,3) for k in bounds],
    width=width,height=height,rows=rows),separators=(",",":"))+"\n")
print("exposed cells",sum(v>=110 for v in mask.getdata()),"of",width*height)
