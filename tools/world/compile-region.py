"""Compile the complete selected Rio square from a Geofabrik PBF, Tilezen terrain and the local atlas.
Usage: python compile-region.py map.osm.pbf regional-dem [--node-index sparse-osmium.idx]
"""
import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import osmium
from source_rules import separate_structure
from rio_frame import ROOT, DISTRICTS, ORIGIN, EAST, NORTH, project, read_locations
from PIL import Image
from shapely.geometry import Point, Polygon, LineString, box, shape
from shapely.ops import unary_union
from shapely.prepared import prep

DEST=ROOT/"src/world/data"
DETAIL=DISTRICTS
ATLAS=json.loads((ROOT/"src/content/geography/rio-atlas-osm.json").read_text())
PROJ=json.loads((ROOT/"src/content/geography/rio-atlas-region.json").read_text())["projection"]
WALK={"steps","footway","pedestrian","path","cycleway"}
WIDTH={"steps":1.8, "footway":2.1, "pedestrian":4.8, "path":1.6, "cycleway":2.6,"living_street":4.8,
       "service":4.4,"unclassified":6.6,"residential":7.0,"tertiary":9,"secondary":11,"primary":13,
       "trunk":14,"motorway":14}
CELL=384
# Building values that are not a building you can walk around (Slop New York's build-osm.mjs list). Its "abandoned" and
# "disused" stay: here they tag standing shells, such as a 39 m tower (way 432964150).
SKIP={None,"no","roof","carport","canopy","construction","proposed","planned","demolished","destroyed","razed","ruins",
      "bridge","collapsed","tent","container","shelter"}

def from_atlas(p):
    x=p[0]-PROJ["originInSquare"][0];y=p[1]-PROJ["originInSquare"][1]
    ang=math.radians(PROJ["xAxisDegrees"]);c=math.cos(ang);s=math.sin(ang)
    lon=PROJ["origin"][0]+(x*c-y*s)/PROJ["metresPerDegree"][0]
    lat=PROJ["origin"][1]+(x*s+y*c)/PROJ["metresPerDegree"][1]
    return project(lon,lat)

def parts(g,kind):
    if g.geom_type==kind and not g.is_empty:yield g
    elif hasattr(g,"geoms"):
        for sub in g.geoms:yield from parts(sub,kind)

def points(coords):return [[round(x,1),round(y,1)] for x,y in coords]

def rings(p):return [points(p.exterior.coords[:-1])]+[points(i.coords[:-1]) for i in p.interiors]

def number(v,d=0):
    try:return float(str(v).split(";")[0].replace(" m","").strip())
    except ValueError:return d

def write(path,value):
    path.write_text(json.dumps(value,ensure_ascii=False,separators=(",",":"))+"\n")

SQUARE=Polygon([from_atlas(p) for p in [(0,0),(9300,0),(9300,9300),(0,9300)]])
rects=[]
for zone in DETAIL.values():
    x,z=project(*zone["origin"]);r=zone["extent"]
    rects.append(box(x-r,z-r,x+r,z+r))
DETAIL_BOUNDS=unary_union(rects)
# The atlas keeps a band of coast beyond the square: the Copacabana fort headland, Arpoador and the first
# kilometre of Ipanema beach, which the planning square sliced through. Same boxes as the atlas builder.
OVERHANGS=[(4090,-1100,5580,0)]
REGION=SQUARE.union(DETAIL_BOUNDS).union(box(-480,-610,240,40)).union(
    unary_union([Polygon([from_atlas(p) for p in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]) for x0,y0,x1,y1 in OVERHANGS]))
MINX,MINZ,MAXX,MAXZ=REGION.bounds

def compile_map(args):
    coords=read_locations(args.pbf,args.node_index,(MINX-2200,MINZ-2200,MAXX+2200,MAXZ+2200))
    print(f"{len(coords):,} source locations in clipping envelope",flush=True)
    selected=prep(REGION); detailed=prep(DETAIL_BOUNDS)
    roads=[]; buildings=defaultdict(list)
    roads_by_id={}
    rights={"no","private","military"}
    way_reader=osmium.FileProcessor(str(args.pbf),osmium.osm.WAY).with_filter(osmium.filter.KeyFilter("building","highway"))
    for w in way_reader:
        if separate_structure(w.id,w.tags):continue  # Arcos uses its surveyed piers and arches.
        ns=w.nodes
        if len(ns)<2:continue
        if ns[0].ref not in coords and ns[-1].ref not in coords and ns[len(ns)//2].ref not in coords:continue
        vertices=[coords[n.ref] for n in ns if n.ref in coords]
        if len(vertices)<2:continue
        shape=LineString(vertices)
        if not selected.intersects(shape):continue
        t=w.tags; hw=t.get("highway",""); kind=hw.removesuffix("_link")
        if kind in WIDTH and t.get("access") not in rights and t.get("area")!="yes" and t.get("indoor")!="yes" and t.get("motor_vehicle")!="private":
            lanes=int(number(t.get("lanes"),0));width=number(t.get("width"),(1+3.1*lanes) if lanes else WIDTH[kind])
            for j,segment in enumerate(parts(shape.intersection(REGION),"LineString")):
                if segment.length<.6:continue
                # All shared OSM junction coordinates survive. Simplification would
                # disconnect side streets which join inside a long way.
                r={"id":f"way/{w.id}/{j}","name":t.get("name",""),"kind":kind,"width":round(min(27,max(1,width)),1),"points":points(segment.coords)}
                if lanes:r["lanes"]=lanes
                oneway=t.get("oneway")
                if oneway in {"yes","1","true"} or t.get("junction")=="roundabout":r["oneway"]=1
                elif oneway=="-1":r["oneway"]=-1
                if t.get("layer"):r["layer"]=int(number(t["layer"]))
                if t.get("bridge") not in (None,"no"):r["bridge"]=True
                if t.get("tunnel") not in (None,"no"):r["tunnel"]=True
                roads.append(r)
                roads_by_id[w.id]=r
        if t.get("building") in SKIP or ns[0].ref!=ns[-1].ref:continue
        # Raised (overhangs, skybridges) or underground outlines are not buildings on the ground. layer<0 alone is not
        # enough: Rio maps hillside shops and flats below the street that way (a supermarket, a gym, apartment blocks).
        if number(t.get("min_height"))>0 or number(t.get("building:min_level"))>0 or t.get("location")=="underground":continue
        if len(vertices)<4:continue
        poly=Polygon(vertices)
        if not poly.is_valid:continue  # a self-intersecting ring is a mapping error, not a building
        if poly.is_empty:continue
        if detailed.intersects(poly):poly=poly.difference(DETAIL_BOUNDS)
        if not selected.contains(poly):poly=poly.intersection(REGION)
        if t.get("military") or t.get("aeroway"):continue
        for p in parts(poly,"Polygon"):
            if p.area<10:continue
            x,z=p.centroid.coords[0]; key=(math.floor(x/CELL),math.floor(z/CELL))
            height=number(t.get("height")) or number(t.get("building:levels"))*3.04
            out=p.simplify(.55,preserve_topology=True)
            # Packed source metre offsets. Each record is id, tagged height, exterior
            # ring and optional holes. Outlines are interpreted by the district grammar.
            ox,oz=key[0]*CELL,key[1]*CELL
            pack=lambda ring:[v for px,pz in ring.coords[:-1] for v in (round((px-ox)*2),round((pz-oz)*2))]
            buildings[key].append([w.id,round(min(height,170),1),pack(out.exterior),*[pack(h) for h in out.interiors if Polygon(h).area>12]])
    print(f"{len(roads):,} road ways, {sum(map(len,buildings.values())):,} background footprints",flush=True)
    return roads,buildings

def terrain(folder):
    stride=64
    x0=math.floor(MINX/stride)*stride;z0=math.floor(MINZ/stride)*stride
    width=math.ceil((MAXX-x0)/stride)+1;height=math.ceil((MAXZ-z0)/stride)+1
    tiles={};values=[]
    for j in range(height):
        for i in range(width):
            x=x0+i*stride;z=z0+j*stride
            lon=ORIGIN[0]+x/EAST;lat=ORIGIN[1]-z/NORTH
            px=(lon+180)/360*2**20-.5
            py=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)*.5*2**20-.5
            def sample(u,v):
                key=(u//256,v//256)
                if key not in tiles:tiles[key]=Image.open(folder/f"12-{key[0]}-{key[1]}.png")
                r,g,b=tiles[key].getpixel((u%256,v%256))[:3];return r*256+g+b/256-32768
            u,v=math.floor(px),math.floor(py);fx=px-u;fy=py-v
            values.append(round(sum(sample(u+dx,v+dy)*wx*wy for dx,wx in [(0,1-fx),(1,fx)] for dy,wy in [(0,1-fy),(1,fy)])))
    return {"stride":stride,"x":x0,"z":z0,"width":width,"height":height,"values":values},list(tiles)

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("pbf",type=Path);p.add_argument("dem",type=Path);p.add_argument("--node-index",type=Path)
    args=p.parse_args()
    roads,bldgs=compile_map(args)
    dem,tiles=terrain(args.dem)
    land=unary_union([Polygon([from_atlas(p) for p in ring]).buffer(0) for ring in ATLAS["land"]])
    water=REGION.difference(land.union(REGION.difference(SQUARE)))
    coast=[points([from_atlas(p) for p in line]) for line in ATLAS["coast"]]
    green=[[points([from_atlas(p) for p in ring]) for ring in poly] for poly in ATLAS["areas"]["green"]]
    out={"boundary":points(REGION.exterior.coords[:-1]),"water":[rings(p) for p in parts(water,"Polygon") if p.area>2],
         "coast":coast,"green":green,"roads":roads,"terrain":dem,"cellSize":CELL,"demTiles":tiles,
         "buildingCount":sum(map(len,bldgs.values())), "buildingCells":[f"{x}_{z}" for x,z in sorted(bldgs)]}
    write(DEST/"regional.json",out)
    folder=DEST/"blocks";folder.mkdir(exist_ok=True)
    for key,buildings in bldgs.items():write(folder/f"{key[0]}_{key[1]}.json",buildings)
    print("Wrote region and",len(bldgs),"building tiles",flush=True)
    # The game no longer drops buildings drawn across a street as tiles load: the bake does.
    print("These include buildings across streets: after prepare-frontages.py and the survey fills, run"
          " node tools/world/drop-street-buildings.mjs, then prepare-lod.py",flush=True)
