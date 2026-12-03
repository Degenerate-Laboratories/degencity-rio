"""Read the municipal 2019 5 m bare-earth survey in Rio game coordinates."""
import hashlib
import json
import math
from pathlib import Path
from urllib.request import urlopen

import lerc
import numpy as np

SERVICE = "https://tiles.arcgis.com/tiles/OlP4dGNtIcnD3RYf/arcgis/rest/services/Painel_de_Monitoramento_3D_Reviver_Centro__23032022__WEL/ImageServer"
ITEM = "https://www.arcgis.com/home/item.html?id=4dd8af31ff8f4486802613a8d1a22f33"

def dtm_grid(data,x0,z0,stride,width,height):
    lon,lat=json.loads((data/"districts.json").read_text())["lapa"]["origin"]
    east=111320*math.cos(math.radians(lat))
    Z,X=np.mgrid[z0:z0+height*stride:stride, x0:x0+width*stride:stride]
    meta=json.load(urlopen(SERVICE+"?f=json", timeout=30))
    info=meta["tileInfo"]
    level=15
    res=next(lod["resolution"] for lod in info["lods"] if lod["level"]==level)
    mx=np.radians(lon+X/east)*6378137
    my=6378137*np.arcsinh(np.tan(np.radians(lat-Z/110760)))
    u=(mx-info["origin"]["x"])/res
    v=(info["origin"]["y"]-my)/res
    cols,rows=np.floor(u/256).astype(int),np.floor(v/256).astype(int)
    dtm=np.full(X.shape,np.nan)
    checksums={}
    for col,row in sorted(set(zip(cols.ravel(),rows.ravel()))):
        name=f"tile/{level}/{row}/{col}"
        raw=urlopen(f"{SERVICE}/{name}",timeout=45).read()
        checksums[name]=hashlib.sha256(raw).hexdigest()
        err,img,mask=lerc.decode(raw)
        if err or img.shape!=(257,257):
            raise ValueError(f"Unexpected IPP tile {name}: {err} {img.shape}")
        selected=(cols==col)&(rows==row)
        sx,sy=u[selected]-col*256,v[selected]-row*256
        i,j=sx.astype(int),sy.astype(int)
        fx,fy=sx-i,sy-j
        h=img[j,i]*(1-fx)*(1-fy)+img[j,i+1]*fx*(1-fy)+img[j+1,i]*(1-fx)*fy+img[j+1,i+1]*fx*fy
        if mask is not None:
            h=np.where(mask[j,i]&mask[j,i+1]&mask[j+1,i]&mask[j+1,i+1],h,np.nan)
        dtm[selected]=h

    return dtm,checksums
