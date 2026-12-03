"""Sample mapped hillside roof colours from the licensed 2024 municipal orthophoto."""
import colorsys
import json
import math
from PIL import Image, ImageDraw, ImageStat
from pair import DATA, orthophoto

lon,lat=json.loads((DATA/"districts.json").read_text())["lapa"]["origin"]
east=111320*math.cos(math.radians(lat))
photo,(w,s,e,n)=orthophoto("babilonia_roofs",lon+390/east,lat-5260/110760,lon+1630/east,lat-4540/110760,.5)
colors={}
for tile in (DATA/"blocks").glob("*.json"):
    i,j=map(int,tile.stem.split("_"))
    for ident,_,outer,*holes in json.loads(tile.read_text()):
        if ident>=0:continue
        def points(r):
            return [((lon+(i*384+x/2)/east-w)/(e-w)*photo.width,
                     (n-lat+(j*384+z/2)/110760)/(n-s)*photo.height) for x,z in zip(r[::2],r[1::2])]
        exterior=points(outer)
        x0=math.floor(min(x for x,y in exterior));y0=math.floor(min(y for x,y in exterior))
        box=(x0,y0,math.ceil(max(x for x,y in exterior))+1,math.ceil(max(y for x,y in exterior))+1)
        patch=photo.crop(box);mask=Image.new("L",patch.size)
        for ring,fill in [(exterior,255),*((points(r),0) for r in holes)]:
            ImageDraw.Draw(mask).polygon([(x-x0,y-y0) for x,y in ring],fill=fill)
        rgb=ImageStat.Stat(patch,mask).median
        h,sat,v=colorsys.rgb_to_hsv(*(k/255 for k in rgb))
        r,g,b=colorsys.hsv_to_rgb(h,sat*.9,.43+.57*v)
        colors[ident]=(round(r*255)<<16)+(round(g*255)<<8)+round(b*255)
(DATA/"babilonia-roof-colors.json").write_text(json.dumps(colors,separators=(",",":"))+"\n")
print(len(colors),"roof colours")
