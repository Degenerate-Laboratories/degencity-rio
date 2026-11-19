"""Pack five CC0 vehicle bodies, separating paint, glazing and rolling hardware.

The three original cars live in src/content/realistic/assets. Cache the two
extra sources in artifacts/traffic-sources with the URLs listed in README.md.
Requires Python with NumPy and gltfpack 0.25.
"""
from copy import deepcopy
from itertools import product
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import re
import struct
import subprocess

import numpy as np
from PIL import Image

OUT=Path(__file__).resolve().parent
SRC=OUT.parents[1]
CACHE=SRC.parent/'artifacts/traffic-sources'
CAR=SRC/'content/realistic/assets'
BODIES={
    'hatch':(CAR/'compact-hatchback.glb','paint'),
    'sedan':(CAR/'graphite-sedan.glb','paint'),
    'van':(CAR/'delivery-van.glb','white'),
    'bus':(CACHE/'city-bus-original.glb','white'),
    'bike':(CACHE/'motorcycle-original.glb','red'),
}
PALETTE={'chrome':'a5b2ba','steel':'67767c','rubber':'24272a','interior':'30383b','black':'252b30',
         'clearlens':'e8e6d5','redlens':'9b242a','white':'c3c7bf','glass':'536a75',
         'lamp':'f5e9b5','tail':'af3034','blue':'426e86','orange':'f48d35'}
HARDWARE=re.compile(r'alloy_five_spoke|center_cap|lug_\d|valve_stem|sculpted_tyre|(?:front|rear|wheel)[ _](?:tire|rim|spoke|hub|brake)',re.I)
TIRE=re.compile(r'sculpted_tyre|[ _]tire(?:\.\d+)?$',re.I)


def linear_rgb(value):
    srgb=[int(value[i:i+2],16)/255 for i in (0,2,4)]
    return bytes(round(255*(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4)) for x in srgb)


def node_matrix(node):
    if 'matrix' in node:
        return np.reshape(node['matrix'],(4,4),order='F')
    x,y,z,w=node.get('rotation',[0,0,0,1])
    mat=np.eye(4)
    mat[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],
                         [2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],
                         [2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]) @ np.diag(node.get('scale',[1,1,1]))
    mat[:3,3]=node.get('translation',[0,0,0])
    return mat


def mesh_centers(doc):
    centers={}
    def visit(index,parent):
        node=doc['nodes'][index]
        matrix=parent @ node_matrix(node)
        if 'mesh' in node:
            corners=[]
            for prim in doc['meshes'][node['mesh']]['primitives']:
                a=doc['accessors'][prim['attributes']['POSITION']]
                for point in product(*zip(a['min'],a['max'])):
                    corners.append((matrix @ [*point,1])[:3])
            centers[index]=(np.min(corners,axis=0)+np.max(corners,axis=0))/2
        for child in node.get('children',[]):visit(child,matrix)
    for root in doc['scenes'][0]['nodes']:visit(root,np.eye(4))
    return centers


def read_glb(path):
    data=path.read_bytes();size,=struct.unpack_from('<I',data,12)
    return json.loads(data[20:20+size]),bytearray(data[28+size:])


def write_glb(path,doc,binary):
    doc['buffers']=[{'byteLength':len(binary)}]
    binary.extend(b'\0'*((-len(binary))%4))
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*((-len(header))%4)
    path.write_bytes(struct.pack('<4sII',b'glTF',2,len(header)+len(binary)+28)+
                     struct.pack('<I4s',len(header),b'JSON')+header+struct.pack('<I4s',len(binary),b'BIN\0')+binary)


def prepare(kind,path,paint_name,work):
    doc,binary=read_glb(path)
    if kind in ('hatch','sedan'):
        roots=doc['scenes'][0]['nodes']
        doc['scenes'][0]['nodes']=[len(doc['nodes'])]
        doc['nodes'].append({'children':roots,'rotation':[0,2**-.5,0,2**-.5]})
    centers=mesh_centers(doc)
    tires={index:pos for index,pos in centers.items() if TIRE.search(doc['nodes'][index].get('name',''))}
    assert len(tires)==(2 if kind=='bike' else 4),(kind,tires)
    # Use vehicle-space centers since several source wheels are parented and instanced.
    axles={}
    reference=np.mean(list(tires.values()),axis=0)
    for index,point in tires.items():
        side='' if kind=='bike' else ('L' if point[0]>reference[0] else 'R')
        axles[index]='wheel-'+('F' if point[2]>reference[2] else 'R')+side
    materials=[];mat_indices={};colors={};meshes=[]
    def material(role):
        if role in mat_indices:return mat_indices[role]
        roughness,metallic={'coachwork':(.26,.42),'glazing':(.17,.48)}.get(role,(.49,.25))
        pbr={'baseColorFactor':[.13,.21,.26,1] if role=='glazing' else [1,1,1,1],
             'metallicFactor':metallic,'roughnessFactor':roughness}
        index=len(materials);mat_indices[role]=index;materials.append({'name':role,'pbrMetallicRoughness':pbr})
        return index
    def add_colors(count,color):
        key=(count,color)
        if key in colors:return colors[key]
        binary.extend(b'\0'*((-len(binary))%4));offset=len(binary)
        binary.extend((linear_rgb(color)+b'\xff')*count)
        view=len(doc['bufferViews']);doc['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':count*4,'target':34962})
        acc=len(doc['accessors']);doc['accessors'].append({'bufferView':view,'componentType':5121,'normalized':True,'count':count,'type':'VEC4'})
        colors[key]=acc;return acc

    for index,point in centers.items():
        node=doc['nodes'][index];mesh=deepcopy(doc['meshes'][node['mesh']])
        wheel=None
        if HARDWARE.search(node.get('name','')):
            nearest=min(tires,key=lambda t:np.linalg.norm(tires[t]-point))
            if np.linalg.norm(tires[nearest]-point)<.55:wheel=axles[nearest]
        for prim in mesh['primitives']:
            old=doc['materials'][prim['material']]['name'].split('.')[0]
            role=wheel or ('coachwork' if old==paint_name else 'glazing' if old=='glass' else 'trim')
            prim['material']=material(role)
            attrs=prim['attributes']
            attrs.pop('TEXCOORD_0',None)
            if role not in ('coachwork','glazing'):
                attrs['COLOR_0']=add_colors(doc['accessors'][attrs['POSITION']]['count'],PALETTE[old])
        node['mesh']=len(meshes);meshes.append(mesh)
    doc['meshes']=meshes;doc['materials']=materials
    for name in ['textures','images','samplers','extensionsUsed','extensionsRequired']:doc.pop(name,None)
    source=work/(kind+'.glb')
    write_glb(source,doc,binary)
    ratio='0.10' if kind in ('bus','bike') else '0.055'
    subprocess.run(['gltfpack','-i',str(source),'-o',str(OUT/(kind+'.glb')),'-si',ratio,'-se','0.045','-sp','-sa','-km','-cc'],check=True)


def prepare_rider(work):
    doc,binary=read_glb(CACHE/'rider-original.glb')
    for node in doc['nodes']:
        # The full-face helmet replaces hair, eyelashes and eyebrows.
        name=node.get('name','').lower()
        if any(k in name for k in ('hair','afro','eyebrow','eyelash')):node.pop('mesh',None)
        node.pop('extras',None)
    for image in doc['images']:
        view=doc['bufferViews'][image['bufferView']];start=view.get('byteOffset',0)
        with Image.open(BytesIO(binary[start:start+view['byteLength']])) as im:
            im.thumbnail((384,384),Image.Resampling.LANCZOS);out=BytesIO()
            im.save(out,'WEBP',quality=75);raw=out.getvalue()
        binary.extend(b'\0'*((-len(binary))%4));offset=len(binary);binary.extend(raw)
        image['bufferView']=len(doc['bufferViews']);image['mimeType']='image/webp'
        doc['bufferViews'].append({'buffer':0,'byteOffset':offset,'byteLength':len(raw)})
    for tex in doc['textures']:
        tex['extensions']={'EXT_texture_webp':{'source':tex.pop('source')}}
    for key in ('extensionsUsed','extensionsRequired'):
        doc.setdefault(key,[]).append('EXT_texture_webp')
    path=work/'rider.glb';write_glb(path,doc,binary)
    subprocess.run(['gltfpack','-i',str(path),'-o',str(OUT/'rider.glb'),'-si','0.045','-se','0.04','-sp','-cc'],check=True)

if __name__=='__main__':
    with TemporaryDirectory() as folder:
        for kind,(source,paint) in BODIES.items():prepare(kind,source,paint,Path(folder))
        prepare_rider(Path(folder))
