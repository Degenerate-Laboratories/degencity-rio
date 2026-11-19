"""Bake photographic terrain, summit corrections and the real shoreline beyond the playable area."""
import argparse
import gzip
import json
import math
import struct
from pathlib import Path

import numpy as np
import osmium
import rasterio
from PIL import Image
from rasterio import Affine
from rasterio.warp import reproject, Resampling
from scipy.ndimage import map_coordinates, percentile_filter
from scipy.spatial import Delaunay
from shapely import Polygon, Point, box, contains_xy, intersects_xy
from shapely.geometry import LineString, MultiPoint
from shapely.ops import polygonize, unary_union
from shapely.prepared import prep

from rio_frame import EAST, NORTH, ORIGIN, ROOT, project, read_locations

OUT = ROOT / "src/world/data"
BOUNDS = (-12480, -6000, 14400, 16320)
# Accurate relief for mountains which frame the city's public waterfront.
from rio_mountains import HILLS
# source OSM node, name, official/map altitude, longitude, latitude.
PEAKS = [
    (1551149888, "Corcovado", 704, -43.210579, -22.9519478),
    (34582421, "Pão de Açúcar", 396, -43.1561568, -22.9494891),
    (146396315, "Morro da Urca", 220, -43.1639861, -22.9508198),
    (1560126720, "Morro Cara de Cão", 80, -43.1529239, -22.940689),
    (146233428, "Irmão Menor", 439, -43.2385176, -22.989225),
    (1585221203, "Irmão Maior", 533, -43.23966, -22.9907709),
]

def grid_raster(files, step, bands):
    west, north, east, south = BOUNDS
    w, h = (east-west)//step, (south-north)//step
    transform = Affine(step/EAST, 0, ORIGIN[0]+west/EAST, 0, -step/NORTH, ORIGIN[1]-north/NORTH)
    dest = np.zeros((bands,h,w), dtype='uint8' if bands==3 else 'float32')
    for file in files:
        with rasterio.open(file) as src:
            for band in range(bands):
                reproject(rasterio.band(src,band+1), dest[band], src_transform=src.transform,
                          src_crs=src.crs, dst_transform=transform, dst_crs='EPSG:4326',
                          resampling=Resampling.bilinear, init_dest_nodata=False, num_threads=2)
    return dest

def field_at(grid, step, x, z):
    coords=np.broadcast_arrays((np.asarray(z)-BOUNDS[1])/step-.5,(np.asarray(x)-BOUNDS[0])/step-.5)
    shape=coords[0].shape
    return map_coordinates(grid,[a.reshape(-1) for a in coords],order=1,mode='nearest').reshape(shape)

def coast_land(path):
    bounds=box(*BOUNDS)
    lines=[]
    for obj in json.load(gzip.open(path))["features"]:
        coords=obj["geometry"]["coordinates"]
        line=LineString([project(lon,lat) for lon,lat in coords])
        if not bounds.intersects(line):continue
        clipped=line.intersection(bounds)
        lines.extend(clipped.geoms if clipped.geom_type=="MultiLineString" else [clipped])
    # OSM coastline direction has land to the left. In this east/south frame a
    # point slightly right of the segment normal in Cartesian coordinates is land.
    samples=[]
    for line in lines:
        pts=np.asarray(line.coords)
        for a,b in zip(pts[:-1],pts[1:]):
            dx,dz=b-a
            length=math.hypot(dx,dz)
            if length>2:samples.append((*(.5*(a+b)+np.array([dz,-dx])/length*.75),))
    bank=np.asarray(samples); areas=[]
    for poly in polygonize(unary_union([bounds.boundary,*lines])):
        if np.any(contains_xy(poly,bank[:,0],bank[:,1])):areas.append(poly)
    return unary_union(areas).buffer(0)

def encoded_relief(land,region,heights,road_base,road_samples):
    bounds=box(*BOUNDS)
    outside=land.difference(Polygon(region["boundary"])).intersection(bounds).simplify(3)
    interior=prep(outside)
    # Dense survey vertices on steep mountains, a much cheaper mesh on the horizon.
    pts=set()
    def add(x,z):pts.add((round(x),round(z)))
    def samples(x1,z1,x2,z2,spacing):
        for z in range(z1,z2,spacing):
            for x in range(x1,x2,spacing):
                if interior.covers(Point(x,z)):add(x,z)
    samples(*BOUNDS,168)
    for rect in HILLS:samples(*rect,32)
    for p in outside.geoms if outside.geom_type=="MultiPolygon" else [outside]:
        for ring in [p.exterior,*p.interiors]:
            for x,z in ring.coords:add(x,z)
    points=np.array(sorted(pts),dtype=np.int32)
    triangles=Delaunay(points).simplices
    center=points[triangles].mean(axis=1)
    triangles=triangles[contains_xy(outside,center[:,0],center[:,1])]
    # Every coastal concavity and the play-boundary seam follow the vector rings.
    # Intersect only edge crossings; flat inland cells stay indexed and shared.
    vertices=[];indices=[];idx={}
    def vi(x,z):
        key=round(x),round(z)
        if key not in idx:idx[key]=len(vertices);vertices.append(key)
        return idx[key]
    def emit(coords):
        a,b,c=coords
        if (b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]): b,c=c,b
        indices.extend([vi(*a),vi(*b),vi(*c)])
    for tri in triangles:
        coords=points[tri].tolist();poly=Polygon(coords)
        if interior.covers(poly):emit(coords);continue
        from shapely import constrained_delaunay_triangles
        for face in constrained_delaunay_triangles(poly.intersection(outside)).geoms:
            emit(list(face.exterior.coords)[:3])
    v=np.asarray(vertices);x,z=v[:,0],v[:,1]
    y=heights(x,z)
    # The neighboring playable DEM is sampled exactly on a shared boundary.
    boundary=Polygon(region["boundary"]).boundary
    near=boundary.buffer(170)
    inside=intersects_xy(near,x,z)
    for i in np.flatnonzero(inside):
        d=boundary.distance(Point(x[i],z[i])); mix=min(1,d/170)
        y[i]=road_samples(x[i],z[i])*(1-mix)+y[i]*mix
    y=np.maximum(.1,y)
    body=np.column_stack((x,np.round(y*4),z)).astype('<i2').tobytes()
    (OUT/"regional-relief.bin").write_bytes(struct.pack('<4sII',b'RIO2',len(v),len(indices))+body+np.asarray(indices,dtype='<u4').tobytes())
    return len(v),len(indices)//3,len(outside.geoms) if outside.geom_type=="MultiPolygon" else 1

def cableways(path,index):
    bounds=(720,3000,2830,4680); coords=read_locations(path,index,bounds); links=[]
    ways=osmium.FileProcessor(str(path),osmium.osm.WAY).with_filter(osmium.filter.TagFilter(("aerialway","cable_car")))
    for way in ways:
        line=[coords[n.ref] for n in way.nodes if n.ref in coords]
        if len(line)<2:continue
        links.append({"id":"way/"+str(way.id),"points":[[round(x,1),round(z,1)] for x,z in line]})
    return links

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--north-dem",required=True,type=Path);ap.add_argument("--south-dem",required=True,type=Path)
    ap.add_argument("--photo",required=True,type=Path);ap.add_argument("--coast",required=True,type=Path)
    ap.add_argument("--pbf",required=True,type=Path);ap.add_argument("--index",type=Path)
    args=ap.parse_args()
    region=json.loads((OUT/"regional.json").read_text());core=region["terrain"]
    photostep=12;step=24
    dem=grid_raster([args.north_dem,args.south_dem],step,1)[0]
    original=dem.copy()
    # The radar footprint averages narrow summits into their adjacent slopes.
    # Local smooth corrections are constrained by published summit spot heights.
    px=BOUNDS[0]+(np.arange(dem.shape[1])+.5)*step
    pz=BOUNDS[1]+(np.arange(dem.shape[0])+.5)*step
    features=[];targets=[];influences=[]
    for ident,name,alt,lon,lat in PEAKS:
        x,z=project(lon,lat);targets.append((x,z,alt))
        measured=float(field_at(original,step,x,z))
        sigma=60 if name in ["Morro da Urca","Morro Cara de Cão"] else 90
        weights=np.exp(-((px[None,:]-x)**2+(pz[:,None]-z)**2)/(2*sigma**2))
        influences.append(weights)
        features.append({"id":"node/"+str(ident),"name":name,"x":round(x,1),"z":round(z,1),
                         "elevation":alt,"survey":round(measured,1)})
    system=[[float(field_at(weight,step,x,z)) for weight in influences] for x,z,_ in targets]
    residual=[alt-float(field_at(original,step,x,z)) for x,z,alt in targets]
    for offset,weight in zip(np.linalg.solve(system,residual),influences):
        dem+=offset*weight
    def heights(x,z):return field_at(dem,step,x,z)
    core_values=np.asarray(core["values"],dtype="float32").reshape(core["height"],core["width"])
    def old(x,z):
        return float(map_coordinates(core_values,
                     [[(z-core["z"])/core["stride"]],[(x-core["x"])/core["stride"]]],order=1,mode='nearest')[0])
    patches=[]
    for west,north,east,south in HILLS:
        pz,px=np.mgrid[north:south+1:32,west:east+1:32]
        patches.append({"x":west,"z":north,"width":px.shape[1],"height":px.shape[0],
                        "stride":32,"values":heights(px,pz).round().astype(int).ravel().tolist()})
    def effective_height(x,z):
        base=old(x,z)
        for west,north,east,south in HILLS:
            edge=min(x-west,z-north,east-x,south-z)
            if edge<0:continue
            fade=min(1,edge/80)*max(0,min(1,(base-35)/48))
            return base*(1-fade)+float(heights(x,z))*fade
        return base
    land=coast_land(args.coast)
    counts=encoded_relief(land,region,heights,core,effective_height)
    photo=grid_raster([args.photo],photostep,3).transpose(1,2,0).astype('float32')/255
    y,x=np.mgrid[0:photo.shape[0],0:photo.shape[1]]
    y=BOUNDS[1]+(y+.5)*photostep;x=BOUNDS[0]+(x+.5)*photostep
    h=heights(x,z=y)
    r,g,b=np.moveaxis(photo,2,0)
    # Preserve vegetation clusters, lithology and the brighter granite runs.
    # Quarter-power shadow lift compensates satellite winter illumination before
    # dynamic game lighting. Homogenize mapped urban ground at street scale.
    lum=.3*r+.59*g+.11*b
    vegetation=np.clip((g-(r+b)*.5+.008)*7,0,1)
    green=np.clip((vegetation-.04)*3.5,0,1)
    terrain=np.stack([.34+.26*lum,.33+.24*lum,.31+.22*lum],axis=2)
    forest=np.stack([.17+.31*lum,.245+.35*lum,.145+.24*lum],axis=2)
    terrain=forest*green[:,:,None]+terrain*(1-green[:,:,None])
    urban=np.clip((75-h)/38,0,1)*(1-green)
    street=np.stack([.63+.22*lum,.605+.20*lum,.53+.20*lum],axis=2)
    city=contains_xy(Polygon(region["boundary"]),x,y)
    terrain=terrain*(1-(urban*city)[:,:,None])+street*(urban*city)[:,:,None]
    # Keep measured urban/woodland variations outside playable districts, where
    # the imagery is seen at a distance; all actual road and building meshes win nearby.
    distant=.72*np.clip(1-h/80,0,1)*(1-city)
    scenecolor=np.clip(np.sqrt(photo)*.82+.11,0,1)
    terrain=terrain*(1-distant[:,:,None])+scenecolor*distant[:,:,None]
    Image.fromarray((np.clip(terrain,0,1)*255).astype('uint8')).save(OUT/"regional-landscape.webp",quality=88,method=6)
    # Keep crown anchors off bare rock, road cuttings and settlements. Scattered
    # crowns are deterministic samples of vegetated pixels, not surveyed trees.
    rng=np.random.default_rng(419)
    forest_points=[]
    populated=Polygon(region["boundary"]).buffer(1400)
    for west,north,east,south in HILLS:
        xx,zz=np.meshgrid(np.arange(west,east,22),np.arange(north,south,22))
        xx=xx.ravel()+rng.integers(-7,8,xx.size);zz=zz.ravel()+rng.integers(-7,8,zz.size)
        row=np.clip(((zz-BOUNDS[1])/photostep).astype(int),0,green.shape[0]-1)
        col=np.clip(((xx-BOUNDS[0])/photostep).astype(int),0,green.shape[1]-1)
        yy=heights(xx,zz)
        yes=(green[row,col]>.62)&(yy>62)&contains_xy(populated,xx,zz)
        for dx,dz,dy in zip(xx[yes],zz[yes],yy[yes]):forest_points.append((dx,round(dy),dz))
    (OUT/"regional-canopy.bin").write_bytes(np.asarray(forest_points,dtype='<i2').tobytes())
    data={"bounds":BOUNDS,"peaks":features,"patches":patches,"cableways":cableways(args.pbf,args.index)}
    (OUT/"regional-landforms.json").write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
    print("Relief mesh / shore polygons:",counts,"canopy samples:",len(forest_points),"cableways:",len(data["cableways"]))
    print("Radar vs surveyed spot heights:",[(f["name"],f["survey"],f["elevation"]) for f in features])

if __name__=="__main__":main()
