"""Crop the raw shots from scripts/capture-portraits.mjs to square head portraits: public/art/portraits/<id>.webp.
   python3 tools/portraits.py <folder of raw shots> [raw-id=portrait-id ...]"""
import sys
from pathlib import Path
from PIL import Image
RAW=Path(sys.argv[1]);OUT=Path(__file__).resolve().parents[1]/"public/art/portraits";OUT.mkdir(parents=True,exist_ok=True)
names=dict(a.split("=") for a in sys.argv[2:])
for shot in sorted(RAW.glob("*.png")):
    im=Image.open(shot).convert("RGB");w,h=im.size;px=im.load();back=px[w//2,40]
    # The sitter is whatever differs from the backdrop card in the middle of the frame.
    figure=lambda x,y:sum(abs(a-b) for a,b in zip(px[x,y],back))>70
    rows=[[x for x in range(w//2-260,w//2+260,2) if figure(x,y)] for y in range(60,h)]
    top=next(i for i,r in enumerate(rows) if len(r)>=5)+60
    xs=[x for r in rows[top-60:top+70] for x in r];cx=sum(xs)//len(xs)
    side=250;box=(cx-side//2,top-34,cx+side//2,top-34+side)
    name=names.get(shot.stem,shot.stem)
    im.crop(box).resize((192,192),Image.LANCZOS).save(OUT/(name+".webp"),quality=82,method=6)
    print(name,box,(OUT/(name+".webp")).stat().st_size)
