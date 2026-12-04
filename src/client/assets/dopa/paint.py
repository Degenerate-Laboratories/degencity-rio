"""Original DOPA airframe finish. Regenerate alongside this file with Python and Pillow."""
from pathlib import Path
from random import Random
from math import cos, sin, pi
from PIL import Image, ImageDraw

out = Path(__file__).parent
random = Random(4515)
size = 256
atlas = Image.new("RGB", (1024, 1024))
orm = Image.new("RGB", atlas.size)
# A four-pixel gutter at every edge keeps adjacent finishes apart in the mip chain.
# sRGB finish, roughness, metalness
finishes = [
    ((222, 226, 221), 125, 32), ((33, 58, 79), 117, 42),
    ((66, 72, 75), 122, 166), ((49, 53, 52), 184, 50),
    ((33, 58, 79), 120, 42), ((33, 58, 79), 120, 42),
    ((33, 58, 79), 130, 38), ((36, 39, 42), 133, 170),
    ((127, 162, 168), 29, 38), ((72, 78, 69), 235, 0),
    ((38, 40, 42), 208, 0), ((43, 47, 50), 151, 150),
    ((43, 47, 50), 135, 55), ((219, 172, 66), 146, 40),
    ((216, 220, 217), 128, 32), ((49, 56, 60), 170, 75),
]
# Original monoline service stencils drawn on a 4 x 6 grid.
glyphs = {
    "D":[[(0,6),(0,0),(2.6,0),(4,1.4),(4,4.6),(2.6,6),(0,6)]],
    "O":[[(1,0),(3,0),(4,1),(4,5),(3,6),(1,6),(0,5),(0,1),(1,0)]],
    "P":[[(0,6),(0,0),(3,0),(4,1),(4,2.7),(3,3.5),(0,3.5)]],
    "A":[[(0,6),(1.6,0),(2.4,0),(4,6)],[(.7,4),(3.3,4)]],
    "R":[[(0,6),(0,0),(3,0),(4,1),(4,2.5),(3,3.3),(0,3.3)],[(2,3.3),(4,6)]],
    "I":[[(2,0),(2,6)]],"1":[[(1,1),(2.4,0),(2.4,6)]],
    "2":[[(0,1),(1,0),(3,0),(4,1),(4,2.4),(0,6),(4,6)]],
    "E":[[(4,0),(0,0),(0,6),(4,6)],[(0,3),(3,3)]],
}
def stencil(draw, word, x, y, w, h, ink, weight):
    step=w/(len(word)*5.6-1.6)
    for i, letter in enumerate(word):
        for line in glyphs.get(letter,[]):
            pts=[(x+(i*5.6+a)*step,y+b*h/6) for a,b in line]
            draw.line(pts,fill=ink,width=weight,joint="curve")
for index,(color,rough,metal) in enumerate(finishes):
    im=Image.new("RGB",(size,size))
    prop=Image.new("RGB",im.size)
    pixels=[]; data=[]
    for y in range(size):
        for x in range(size):
            grain=random.gauss(0,1.9)
            if index==9: grain+=((x%5<2)+(y%6<3))*8-6
            if index==10: grain-=9 if y%32 in (0,1,2) else 0
            if index==15: grain+=3*((x+y)%7<3)
            pixels.append(tuple(int(max(0,min(255,c+grain))) for c in color))
            data.append((255,int(max(0,min(255,rough+4*round(grain/3)))),metal))
    im.putdata(pixels);prop.putdata(data)
    d=ImageDraw.Draw(im);p=ImageDraw.Draw(prop)
    if index in (0,1,4,5,6,14):
        dark=tuple(round(c*.69) for c in color)
        light=tuple(min(255,c+21) for c in color)
        for x in (7,248):
            d.line((x,5,x,250),fill=dark,width=1)
            for y in range(16,249,19):
                d.ellipse((x+3,y,x+5,y+2),fill=dark)
                d.point((x+4,y),fill=light)
                p.point((x+4,y),fill=(255,99,104))
        d.line((8,246,248,246),fill=dark)
        for x in range(17,246,18):d.ellipse((x,242,x+2,244),fill=dark)
    if index==4:
        stencil(d,"DOPA",24,78,208,91,(236,235,222),10)
        stencil(d,"AER 12",72,184,112,24,(206,215,208),4)
    if index==5:
        stencil(d,"AER 12",55,48,146,134,(222,229,220),8)
        for y in (177,190):d.rectangle((29,y,221,y+3),fill=(152,175,179))
    if index==6:
        # Fictional squadron insignia: a gull above three ocean swells.
        d.polygon([(128,15),(211,47),(200,154),(171,197),(128,224),(85,197),(56,154),(45,47)],fill=(30,51,68))
        d.polygon([(61,69),(122,93),(149,68),(197,54),(155,93),(121,122)],fill=(223,185,93))
        for y in (135,154,173):d.line([(80,y),(101,y+6),(128,y),(155,y+6),(177,y)],fill=(212,225,220),width=4)
    if index==3:
        for y in range(12,248,25):
            for x in range(9+(y%2)*11,248,24):
                d.line((x,y,x+8,y-8), fill=(79,81,76),width=3)
                p.line((x,y,x+8,y-8),fill=(255,112,128),width=3)
    if index==7:
        for y in range(15,245,18):
            d.line((12,y,242,y),fill=(29,31,32),width=3)
            d.line((12,y+3,242,y+3),fill=(105,104,96))
    if index==11:
        for y in range(7,251,9):
            for x in range(9+(y%2)*4,247,10):
                d.ellipse((x,y,x+6,y+5),fill=(13,18,19))
                d.line((x+1,y+5,x+5,y+5),fill=(91,98,96))
    if index==12:
        for x in (53,125,197):
            for y in (58,139):
                d.ellipse((x-31,y-31,x+31,y+31),fill=(15,23,23),outline=(135,142,132),width=3)
                for tick in range(11):
                    a=pi*(.8+tick*.14);d.line((x+21*cos(a),y+21*sin(a),x+26*cos(a),y+26*sin(a)),fill=(213,215,187),width=2)
                d.line((x,y,x+16,y-12),fill=(227,222,189),width=3)
        for x in range(25,235,16):d.rectangle((x,201,x+7,211),fill=(170,135,72) if x%3 else (106,157,122))
    if index==13:
        for x in range(-260,260,40):d.polygon([(x,255),(x+19,255),(x+274,0),(x+255,0)],fill=(40,43,42))
    if index==14:
        for b,c in [(70,(49,76,94)),(82,(117,145,153)),(90,(33,58,79))]:d.rectangle((0,b,255,255),fill=c)
    xy=((index%4)*size,(index//4)*size)
    atlas.paste(im,xy);orm.paste(prop,xy)
atlas.save(out/"skin.jpg",quality=92,subsampling=0)
orm.convert("P", palette=Image.Palette.ADAPTIVE).save(out/"finish.png",optimize=True)
# Four feathered wakes, including a muted tip flash. Transparent between blades.
blur=Image.new("RGBA",(512,512));d=ImageDraw.Draw(blur)
for blade in range(4):
    for k in range(48):
        angle=blade*90+k
        for box,width,color in [((3,3,508,508),205,(63,73,76)),((3,3,508,508),7,(191,170,103))]:
            alpha=round(41*(1-k/48)**1.7)
            d.arc(box,angle,angle+1,fill=(*color,alpha),width=width)
blur.save(out/"rotor-wake.png")
