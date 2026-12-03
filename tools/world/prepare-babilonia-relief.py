"""Resample IPP's 5 m 2019 bare-earth LiDAR tile cache to the game's 8 m grid.
Run with numpy and pylerc. Elevations are metres above the survey datum.
The 257 x 257 LERC tile vertices have a shared border on the 256-cell tile.
"""
import base64
import json
from pathlib import Path
import numpy as np
from ipp_terrain import dtm_grid,ITEM

DATA = Path(__file__).resolve().parents[2] / "src/world/data"
x0,z0,stride,width,height = 368,4256,8,185,135
dtm,checksums=dtm_grid(DATA,x0,z0,stride,width,height)
Z,X=np.mgrid[z0:z0+height*stride:stride, x0:x0+width*stride:stride]
# Reserve coast/water outside the available LiDAR survey for the existing sea floor.
deci=np.round(np.nan_to_num(dtm,nan=-3276.8)*10).astype("<i2")
# The optional review-scale boost is confined to undeveloped high relief.
# Distances are to building bounds and all driveable street segments.
clearance=np.full(X.shape,100.0)
def near(ax,az,bx,bz):
    return (X>=min(ax,bx)-100)&(X<=max(ax,bx)+100)&(Z>=min(az,bz)-100)&(Z<=max(az,bz)+100)
def reserve_bounds(ax,az,bx,bz):
    m=near(ax,az,bx,bz)
    if m.any():
        d=np.hypot(np.maximum(np.maximum(ax-X[m],X[m]-bx),0),np.maximum(np.maximum(az-Z[m],Z[m]-bz),0))
        clearance[m]=np.minimum(clearance[m],d)
region=json.loads((DATA/"regional.json").read_text())
for p in (DATA/"blocks").glob("*.json"):
    cx,cz=map(int,p.stem.split("_"));cell=region["cellSize"]
    if not near(cx*cell,cz*cell,(cx+1)*cell,(cz+1)*cell).any():continue
    for _,_,ring,*holes in json.loads(p.read_text()):
        reserve_bounds(cx*cell+min(ring[::2])/2,cz*cell+min(ring[1::2])/2,cx*cell+max(ring[::2])/2,cz*cell+max(ring[1::2])/2)
for road in region["roads"]:
    if road["kind"] in ("footway","steps","pedestrian","path","cycleway"):continue
    for (ax,az),(bx,bz) in zip(road["points"],road["points"][1:]):
        if max(ax,bx)<x0-100 or min(ax,bx)>X[0,-1]+100 or max(az,bz)<z0-100 or min(az,bz)>Z[-1,0]+100:continue
        m=near(ax,az,bx,bz);dx,dz=bx-ax,bz-az
        t=np.clip(((X[m]-ax)*dx+(Z[m]-az)*dz)/max(1e-6,dx*dx+dz*dz),0,1)
        clearance[m]=np.minimum(clearance[m],np.hypot(X[m]-ax-t*dx,Z[m]-az-t*dz)-road["width"]/2)
weight=np.rint(255*np.clip((clearance-28)/42,0,1)).astype("u1")
def pack(v):return base64.b64encode(v.tobytes()).decode()
out=dict(x=x0,z=z0,stride=stride,width=width,height=height,decimetres=pack(deci),clearance=pack(weight))
(DATA/"babilonia-relief.json").write_text(json.dumps(out,separators=(",",":"))+"\n")
print(ITEM,checksums, "range",np.nanmin(dtm),np.nanmax(dtm),"metres")
