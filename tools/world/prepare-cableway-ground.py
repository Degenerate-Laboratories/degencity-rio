"""Refresh the small 8 m IPP LiDAR ground windows around the two upper-line stations."""
import json
from pathlib import Path
import numpy as np
from ipp_terrain import dtm_grid

data=Path(__file__).resolve().parents[2]/"src/world/data"
surveys=[]
for x,z in [(1440,3824),(2160,3664)]:
    stride,width,height=8,37,37
    dtm,_=dtm_grid(data,x,z,stride,width,height)
    if not np.isfinite(dtm).all():
        raise ValueError("Missing terrain around a mountain station")
    surveys.append(dict(x=x,z=z,stride=stride,width=width,height=height,
                        values=np.round(dtm,1).ravel().tolist()))
(data/"cableway-ground.json").write_text(json.dumps(surveys,separators=(",",":"))+"\n")
