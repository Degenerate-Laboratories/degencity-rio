"""Extract mapped road controls inside the shipped playable perimeter (OpenStreetMap ODbL)."""
import argparse
import json
from collections import Counter
from pathlib import Path

import osmium
from shapely.geometry import Point, Polygon
from shapely.prepared import prep
from rio_frame import ROOT, project


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pbf',type=Path)
    args=parser.parse_args()
    region=json.loads((ROOT/'src/world/data/regional.json').read_text())
    geom=Polygon(region['boundary'])
    west,north,east,south=geom.bounds
    border=prep(geom)
    out=[]
    kinds=('traffic_signals','stop','give_way')
    stream=osmium.FileProcessor(str(args.pbf),osmium.osm.NODE).with_filter(osmium.filter.KeyFilter('highway'))
    for node in stream:
        kind=node.tags.get('highway')
        if kind not in kinds or not node.location.valid():continue
        x,z=project(node.location.lon,node.location.lat)
        if not(west<=x<=east and north<=z<=south and border.covers(Point(x,z))):continue
        direction=node.tags.get('traffic_signals:direction') or node.tags.get('direction')
        out.append([node.id,round(x,1),round(z,1),kind,{'forward':1,'backward':-1}.get(direction,0)])
    out.sort()
    (ROOT/'src/world/data/traffic-controls.json').write_text(json.dumps(out,separators=(',',':'))+'\n')
    print(dict(Counter(item[3] for item in out)))

if __name__=='__main__':main()
