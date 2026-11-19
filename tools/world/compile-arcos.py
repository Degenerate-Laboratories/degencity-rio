"""Extract OSM arch members and square outlines from the original Lapa XML snapshot."""
import json
import math
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
from shapely.geometry import Polygon,LineString
from shapely.ops import unary_union

root=Path(__file__).resolve().parents[2]
dest=root/"src/world/data"
origin=json.loads((dest/"districts.json").read_text())["lapa"]["origin"]
doc=ET.parse(sys.argv[1])
east=111320*math.cos(math.radians(origin[1]))
nodes={n.get("id"):[round((float(n.get("lon"))-origin[0])*east,2),
                      round((origin[1]-float(n.get("lat")))*110760,2)] for n in doc.findall("node")}
ways={w.get("id"):w for w in doc.findall("way")}
def pts(w):return [nodes[n.get("ref")] for n in w.findall("nd")]
def tags(w):return {i.get("k"):i.get("v") for i in w.findall("tag")}
outline=pts(ways["154966398"])[:-1]
mask=Polygon(outline).buffer(1)
parts=[];plazas=[]
for ident,w in ways.items():
    t=tags(w);p=pts(w)
    if ident in {"1051292313","237169567","1051292314"}:
        plazas.append({"id":ident,"name":t["name"],"ring":p[:-1]})
    if t.get("building:part")!="yes" or len(p)<4 or p[0]!=p[-1]:continue
    shape=Polygon(p).buffer(0)
    if shape.area<=.1 or mask.intersection(shape).area/shape.area<.50:continue
    parts.append({"id":ident,"role":t.get("note",""),"ring":p[:-1],"minHeight":float(t.get("min_height",0)),
                  "height":float(t.get("height",0)),"ele":float(t.get("ele",0)),"topEle":float(t.get("top_ele",0))})
streets=[]
for w in ways.values():
    t=tags(w);p=pts(w)
    if t.get("highway") in {"residential","living_street","tertiary","secondary","primary","primary_link","trunk","service"}:
        width=float(t.get("lanes","1").split(";")[0])*3.1+1 if t.get("lanes","1").split(";")[0].isdigit() else 6.2
        streets.append(LineString(p).buffer(max(2.4,width*.5),cap_style="flat"))
surface=unary_union([Polygon(p["ring"]) for p in plazas]).union(Polygon(outline).buffer(1.8)).difference(unary_union(streets))
polys=surface.geoms if surface.geom_type=="MultiPolygon" else [surface]
def rounded(r):return [[round(x,2),round(z,2)] for x,z in list(r.coords)[:-1]]
paving=[[rounded(p.exterior),*[rounded(h) for h in p.interiors]] for p in polys if p.area>1]
out={"paving":paving,"centerline":pts(ways["59994150"]),"outline":outline,"parts":parts,"plazas":plazas}
(dest/"arcos.json").write_text(json.dumps(out,ensure_ascii=False,separators=(",",":"))+"\n")
