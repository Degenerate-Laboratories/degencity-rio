"""Download the public building survey for the Tabajaras box to artifacts/tabajaras/ and draw coverage.png (red: survey, blue: game)."""
import json,math,os
os.makedirs('artifacts/tabajaras',exist_ok=True)
from urllib.parse import urlencode
from urllib.request import Request,urlopen
D=json.load(open('src/world/data/districts.json'));lon,lat=D['lapa']['origin'];east=111320*math.cos(math.radians(lat))
S="https://services5.arcgis.com/mgrvZxGU0bSJbVld/arcgis/rest/services/Quadras_Lotes_Edificacoes/FeatureServer/0/query"
x0,x1,z0,z1=-1600,-850,4850,5800
q={"f":"geojson","where":"1=1","geometryType":"esriGeometryEnvelope","inSR":4326,"outSR":4326,"spatialRel":"esriSpatialRelIntersects",
 "geometry":f"{lon+x0/east},{lat-z1/110760},{lon+x1/east},{lat-z0/110760}","outFields":"FID,ALTURA","returnGeometry":"true","resultOffset":0}
feats=[]
while True:
    r=json.load(urlopen(Request(S,data=urlencode(q).encode(),headers={"User-Agent":"map-client"}),timeout=60))
    feats+=r["features"];q["resultOffset"]=len(feats)
    if not r["features"] or not (r.get("exceededTransferLimit") or r.get("properties",{}).get("exceededTransferLimit")):break
json.dump({"type":"FeatureCollection","features":feats},open('artifacts/tabajaras/survey.geojson','w'))
P=lambda c:((c[0]-lon)*east,(lat-c[1])*110760)
pts=[]
for f in feats:
    g=f["geometry"];ring=g["coordinates"][0] if g["type"]=="Polygon" else g["coordinates"][0][0]
    pts.append(P(ring[0]))
reg=json.load(open('src/world/data/regional.json'));C=reg['cellSize'];have=[]
for k in reg['buildingCells']:
    i,j=map(int,k.split('_'))
    for row in json.load(open(f'src/world/data/blocks/{k}.json')):
        a,b=row[2][0]/2+i*C,row[2][1]/2+j*C
        if x0<a<x1 and z0<b<z1:have.append((a,b))
print("survey",len(pts),"game",len(have))
from PIL import Image,ImageDraw
W,H=x1-x0,z1-z0;im=Image.new('RGB',(W,H),'white');d=ImageDraw.Draw(im)
for r in reg['roads']:
    p=[(x-x0,z-z0) for x,z in r['points']]
    if len(p)>1:d.line(p,fill=(120,120,120),width=3 if r.get('name') else 1)
for x,z in pts:d.ellipse((x-x0-3,z-z0-3,x-x0+3,z-z0+3),fill=(220,40,40))
for x,z in have:d.ellipse((x-x0-3,z-z0-3,x-x0+3,z-z0+3),fill=(0,90,220))
im.save('artifacts/tabajaras/coverage.png')
