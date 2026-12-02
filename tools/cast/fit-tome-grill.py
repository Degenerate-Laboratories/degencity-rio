"""Re-cut Tomé's speaking seam between the two gold rows on his original Meshy texture.
blender -b -P tools/cast/fit-tome-grill.py -- CHARACTER_CHECKOUT WORK_DIRECTORY
"""
import json
import shutil
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

repo, work = map(Path, sys.argv[sys.argv.index('--') + 1:])
source = repo / 'cache/degencity-rio/cast-v05/tome'
face = work / 'face'
face.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(repo / 'tools'))
# Import the shared Blender loaders without starting a batch.
sys.argv = ['blender', '--', 'cast-v05', 'rig']
import rio_line
import rio_rig_stage as rig

lm = json.loads((source / 'face/landmarks.json').read_text())
if rio_line.sha(source / 'polished.glb') != '6614ff5d277e080da02bf0684e6a8ab1b69d1a6358e8eb1b2365f195b7d5d5e4':
    raise ValueError('The grill trace is calibrated to the cast-v05 polished Tomé mesh')
shutil.copyfile(source / 'polished.glb', work / 'polished.glb')
mesh, arm = rio_line.load(str(work))
tree = BVHTree.FromObject(mesh, bpy.context.evaluated_depsgraph_get())
cx, cy, cz = lm['render']['center']
scale = lm['render']['span'] / lm['render']['res']
# Pixels in face/front-flat.png, from one corner of the painted grill to the other.
edge = [(201,221), (209,218), (221,217), (234,216), (246,216), (257,216),
        (269,216), (281,216), (290,217), (298,219), (305,222)]
for (x, y), upper, lower in zip(edge, rig.LIP_U, rig.LIP_L):
    start = Vector((cx + (x - 256) * scale, cy - 1, cz - (y - 256) * scale))
    hit = tree.ray_cast(start, Vector((0, 1, 0)))[0]
    assert hit is not None
    lm['points'][upper] = lm['points'][lower] = list(hit)
lm['metrics']['mouthWidth'] = (edge[-1][0] - edge[0][0]) * scale
(face / 'landmarks.json').write_text(json.dumps(lm))
# The skin already paints both dental arches. Leave the dark cavity behind them.
# Keep vertex order intact because the shared builder adds jaw shapes afterwards.
original_new_object = rig.new_object
def make_object(name, bm, arm, materials, group):
    if name == 'DQ_MOUTH':
        faces = [f for f in bm.faces if materials[f.material_index].name in {'DQ_TEETH', 'DQ_GUMS', 'DQ_TONGUE'}]
        bmesh.ops.delete(bm, geom=faces, context='FACES_ONLY')
    return original_new_object(name, bm, arm, materials, group)

rig.new_object = make_object
gate, why = rig.rig(str(work), rio_line.load, rio_line.sha)
if gate != 'pass':
    raise RuntimeError(why)
