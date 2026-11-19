"""Render our own transparent orthographic tree views from the original CC0 glTF meshes.
Use Blender in background mode. Source models and full-resolution rendering stay in the authoring cache.
"""
import bpy
import math
from mathutils import Vector
from pathlib import Path
import sys

cache=Path(sys.argv[sys.argv.index('--')+1])
ids=sys.argv[sys.argv.index('--')+2:] or ['island_tree_01','island_tree_02','jacaranda_tree']
for ident in ids:
    folder=cache/ident; bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(folder/(ident+'.gltf')))
    vertices=[]
    for obj in bpy.context.scene.objects:
        if obj.type=='MESH':vertices.extend(obj.matrix_world@Vector(p) for p in obj.bound_box)
    lo=Vector([min(p[i] for p in vertices) for i in range(3)])
    hi=Vector([max(p[i] for p in vertices) for i in range(3)])
    center=(lo+hi)/2;dim=hi-lo
    # Use the source's independent opacity channel (the diffuse glTF JPEG has no alpha).
    alpha=bpy.data.images.load(str(folder/'textures/leaves-alpha.png'));alpha.colorspace_settings.name='Non-Color'
    for mat in bpy.data.materials:
        if 'leaves' not in mat.name.lower() or not mat.node_tree:continue
        tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=alpha
        node=next((n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if node:mat.node_tree.links.new(tex.outputs['Color'],node.inputs['Alpha'])
    scene=bpy.context.scene; scene.render.engine='CYCLES'
    scene.cycles.samples=6;scene.cycles.max_bounces=4;scene.cycles.transparent_max_bounces=7
    scene.render.film_transparent=True;scene.render.threads_mode='FIXED';scene.render.threads=4
    scene.render.resolution_x=480;scene.render.resolution_y=480;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
    scene.view_settings.view_transform='Standard';scene.view_settings.exposure=.65
    world=bpy.data.worlds.new('Bright overcast daylight');scene.world=world;world.use_nodes=True
    world.node_tree.nodes['Background'].inputs[0].default_value=(.74,.81,.89,1)
    world.node_tree.nodes['Background'].inputs[1].default_value=.85
    def orient(obj,target): obj.rotation_euler=(target-obj.location).to_track_quat('-Z','Y').to_euler()
    lamp=bpy.data.lights.new('Daylight','SUN');lamp.energy=2.15;lamp.angle=math.radians(9)
    sun=bpy.data.objects.new('Daylight',lamp);scene.collection.objects.link(sun)
    sun.location=center+Vector((6,-8,11));orient(sun,center)
    cam=bpy.data.cameras.new('Impostor bake');obj=bpy.data.objects.new('Impostor bake',cam);scene.collection.objects.link(obj);scene.camera=obj
    cam.type='ORTHO';cam.ortho_scale=max(dim.x,dim.y,dim.z)*1.05;cam.clip_end=300
    for i,angle in enumerate([0,115]):
        yaw=math.radians(angle)
        obj.location=center+Vector((math.sin(yaw),-math.cos(yaw),.05))*max(dim)*2.1
        orient(obj,center)
        scene.render.filepath=str(folder/f'view-{i}.png');bpy.ops.render.render(write_still=True)
        print('Rendered',ident,i,flush=True)
