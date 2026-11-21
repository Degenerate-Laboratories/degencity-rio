# Prepare a downloaded car model for the Driving / Racing gym.
#
#   blender -b --disable-autoexec <source.blend> --python tools/cars/convert.py -- '<json config>'
#   blender -b --factory-startup --python tools/cars/convert.py -- '<json config with "import": "x.fbx">'
#
# Config: id, out (folder), length (metres), nose ("+x", "-x", "+y" or "-y" in the source), tris (body budget),
# and optional drop / paint / glass (regular expressions over object and material names; paint "auto" takes the
# material that covers the most bodywork), subsurf (levels kept on existing subdivision modifiers) and subdivide
# (levels added to a bare low-polygon cage). "textures": false exports plain surfaces, for a model whose maps
# the exporter cannot write. "wheels": false keeps the running gear on the body, for tracked vehicles. "root"
# takes one vehicle out of a file that holds several: only meshes under the top-level object of that name.
#
# The result is <id>.glb (body: nose toward -Z, wheels on y = 0, origin on the ground midway between the axles),
# <id>_wheel.glb (one right-hand wheel centred on its axle) and <id>.json (measurements for the car spec).
# Wheels are found by shape, not by name: loose parts that are round in side view, sit on the ground and stand
# at the car's flanks are tyres, and everything inside a tyre's cylinder turns with it.
import bpy, bmesh, json, math, os, re, sys
import numpy as np
from mathutils import Matrix, Vector

cfg = json.loads(sys.argv[sys.argv.index("--") + 1])
if cfg.get("import"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=cfg["import"])
drop = re.compile(cfg.get("drop", r"^$"), re.I)
scene, layer = bpy.context.scene, bpy.context.view_layer

# 1. Copy every visible mesh with its modifiers applied (subdivision off) into plain world-space meshes.
levels = cfg.get("subsurf", 0)
for o in scene.objects:
    if o.type != "MESH": continue
    for m in o.modifiers:
        if m.type in {"SUBSURF", "MULTIRES"}:
            m.show_viewport = levels > 0
            if levels: m.levels = min(levels, max(m.levels, 1))
    if cfg.get("subdivide") and len(o.data.polygons) < 20000 and not drop.search(o.name):
        o.modifiers.new("smooth", "SUBSURF").levels = cfg["subdivide"]
layer.update()
deps = bpy.context.evaluated_depsgraph_get()
work = bpy.data.collections.new("work")
scene.collection.children.link(work)
copies = []
def top(o):
    while o.parent: o = o.parent
    return o.name
for o in list(layer.objects):
    if o.type != "MESH" or not o.visible_get() or drop.search(o.name) or (cfg.get("root") and top(o) != cfg["root"]): continue
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(deps), preserve_all_data_layers=True, depsgraph=deps)
    if not len(mesh.polygons): continue
    mesh.transform(o.matrix_world)
    if o.matrix_world.determinant() < 0: mesh.flip_normals()
    copy = bpy.data.objects.new("part", mesh)
    work.objects.link(copy)
    copies.append(copy)
for o in list(scene.objects):
    if o.name not in work.objects: bpy.data.objects.remove(o, do_unlink=True)

def join(objects, name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objects: o.select_set(True)
    layer.objects.active = objects[0]
    if len(objects) > 1: bpy.ops.object.join()
    layer.objects.active.name = name
    return layer.objects.active

def bounds(objects):
    # From the vertices themselves: an object's cached bounding box goes stale when its mesh is edited in place.
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for o in objects:
        co = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
        o.data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        lo, hi = np.minimum(lo, co.min(0)), np.maximum(hi, co.max(0))
    return Vector(lo.tolist()), Vector(hi.tolist())

car = join(copies, "car")
# Drop faces that use a dropped material (badges, plates, ground).
doomed = {i for i, slot in enumerate(car.material_slots) if slot.material and drop.search(slot.material.name)}
if doomed:
    import bmesh
    bm = bmesh.new(); bm.from_mesh(car.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in doomed], context="FACES")
    bm.to_mesh(car.data); bm.free()

# 2. Turn the nose to +Y (which exports as -Z), scale to length, stand on the ground, centre across.
turn = {"+y": 0, "-y": math.pi, "+x": math.pi / 2, "-x": -math.pi / 2}[cfg["nose"]]
car.data.transform(Matrix.Rotation(turn, 4, "Z"))
lo, hi = bounds([car])
car.data.transform(Matrix.Scale(cfg["length"] / (hi.y - lo.y), 4))
lo, hi = bounds([car])
car.data.transform(Matrix.Translation((-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)))
lo, hi = bounds([car])
width, height = hi.x - lo.x, hi.z

# 3. Find the wheels among the loose parts.
for o in bpy.context.selected_objects: o.select_set(False)
car.select_set(True); layer.objects.active = car
bpy.ops.mesh.separate(type="LOOSE")
parts = [o for o in work.objects]
boxes = {o.name: bounds([o]) for o in parts}
tyres = []
for o in parts:
    lo, hi = boxes[o.name]
    dx, dy, dz = hi - lo
    if 0.5 < dy < 0.98 and abs(dy - dz) < 0.12 * max(dy, dz) and lo.z < 0.09 and 0.12 < dx < 0.52 and abs((lo.x + hi.x) / 2) > width * 0.27 and len(o.data.polygons) > 40:
        tyres.append({"x": (lo.x + hi.x) / 2, "y": (lo.y + hi.y) / 2, "z": (lo.z + hi.z) / 2, "r": max(dy, dz) / 2, "lo": lo.x, "hi": hi.x})
# Keep the largest tyre at each corner.
corners = {}
for t in sorted(tyres, key=lambda t: t["r"]):
    corners[(t["x"] > 0, t["y"] > 0)] = t
metrics = {"id": cfg["id"], "length": round(cfg["length"], 3), "width": round(width, 3), "height": round(height, 3)}
wheel_parts = {}
if len(corners) == 4 and cfg.get("wheels", True):
    for key, t in corners.items():
        inner, outer = (t["lo"] - 0.14, t["hi"] + 0.06) if t["x"] > 0 else (t["lo"] - 0.06, t["hi"] + 0.14)
        mine = []
        for o in parts:
            lo, hi = boxes[o.name]
            reach = max(abs(lo.y - t["y"]), abs(hi.y - t["y"]), abs(lo.z - t["z"]), abs(hi.z - t["z"]))
            if lo.x >= inner and hi.x <= outer and reach <= t["r"] * 1.05: mine.append(o)
        wheel_parts[key] = mine
    front, rear = corners[(True, True)], corners[(True, False)]
    mid = (front["y"] + rear["y"]) / 2
    metrics.update(wheelR=round((front["r"] + rear["r"]) / 2, 3), wheelTrack=round(front["x"] - corners[(False, True)]["x"], 3),
                   wheelbase=round(front["y"] - rear["y"], 3), axleMid=round(mid, 3))
else:
    mid = 0
    metrics["wheels"] = f"not separated: {len(corners)} tyre corners found"
turning = {o.name for group in wheel_parts.values() for o in group}
body = join([o for o in parts if o.name not in turning], "body")
wheel = None
if wheel_parts:
    t = corners[(True, True)]
    wheel = join(wheel_parts[(True, True)], "wheel")
    wheel.data.transform(Matrix.Translation((-t["x"], -t["y"], -t["z"])))
    for key, group in wheel_parts.items():
        if key != (True, True):
            for o in group: bpy.data.objects.remove(o, do_unlink=True)
body.data.transform(Matrix.Translation((0, -mid, 0)))

# 4. Fit the triangle budget and keep creases crisp.
def slim(obj, budget):
    # Clean the mesh first: a mesh with bad faces can leave the decimator doing nothing. The modifier is read
    # back through the dependency graph instead of the apply operator, which can cancel without saying so.
    obj.data.validate()
    obj.data.update()
    # Second pass welds vertices half a millimetre apart: a mesh exported as unjoined faces cannot collapse at all.
    for weld in (0, 0.0005):
        tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        if tris <= budget * 1.1: break
        if weld:
            bm = bmesh.new(); bm.from_mesh(obj.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
            bm.to_mesh(obj.data); bm.free()
            tris = sum(len(p.vertices) - 2 for p in obj.data.polygons)
        mod = obj.modifiers.new("slim", "DECIMATE")
        mod.ratio = budget / tris
        layer.update()
        graph = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)
        obj.modifiers.clear()
        old, obj.data = obj.data, mesh
        bpy.data.meshes.remove(old)
    obj.data.set_sharp_from_angle(angle=math.radians(55))
    for p in obj.data.polygons: p.use_smooth = True
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)

metrics["tris"] = slim(body, cfg.get("tris", 60000))
if wheel: metrics["wheelTris"] = slim(wheel, cfg.get("wheelTris", 3000))

# 5. Materials the browser can read: a plain principled surface for anything procedural, and names the gym
# recognises for paint and glass.
glass = re.compile(cfg.get("glass", r"glass|window|windshield|windscreen"), re.I)
used = {slot.material for o in (body, wheel) if o for slot in o.material_slots if slot.material}
if cfg.get("paint") == "auto":
    area = {}
    for p in body.data.polygons:
        slot = body.material_slots[p.material_index].material if body.material_slots else None
        if slot and not glass.search(slot.name): area[slot.name] = area.get(slot.name, 0) + p.area
    paint = re.compile("^" + re.escape(max(area, key=area.get)) + "$")
else: paint = re.compile(cfg.get("paint", r"^$"), re.I)
for m in used:
    old = m.name
    principled = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m.use_nodes and m.node_tree else None
    if not principled:
        colour, metal, rough = tuple(m.diffuse_color), m.metallic, m.roughness
        m.use_nodes = True
        m.node_tree.nodes.clear()
        principled = m.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
        output = m.node_tree.nodes.new("ShaderNodeOutputMaterial")
        m.node_tree.links.new(principled.outputs[0], output.inputs[0])
        principled.inputs["Base Color"].default_value = colour
        principled.inputs["Metallic"].default_value = metal
        principled.inputs["Roughness"].default_value = rough
    if glass.search(old):
        principled.inputs["Alpha"].default_value = min(principled.inputs["Alpha"].default_value, 0.45)
        m.name = "glass_" + old
    elif paint.search(old): m.name = "paint_" + old
    # A texture whose image is missing, or greyscale (WebP cannot store one channel), would break the export.
    # Its surface falls back to the material's own values.
    for node in [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE"]:
        image = node.image
        if cfg.get("textures") is False or not image or not image.size[0] or image.channels < 3 or (not image.packed_file and not os.path.exists(bpy.path.abspath(image.filepath))):
            m.node_tree.nodes.remove(node)
metrics["materials"] = sorted(m.name for m in used)
for image in bpy.data.images:
    if image.size[0] > 1024: image.scale(1024, 1024)

# 6. Export, then a check render from the front right with the nose toward the camera.
os.makedirs(cfg["out"], exist_ok=True)
def export(obj, name):
    for o in bpy.context.selected_objects: o.select_set(False)
    obj.select_set(True); layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=os.path.join(cfg["out"], name), export_format="GLB", use_selection=True, export_apply=False,
                              export_image_format="WEBP", export_image_quality=82, export_cameras=False, export_lights=False,
                              export_animations=False, export_skins=False, export_morph=False, export_extras=False)
export(body, cfg["id"] + ".glb")
if wheel: export(wheel, cfg["id"] + "_wheel.glb")
json.dump(metrics, open(os.path.join(cfg["out"], cfg["id"] + ".json"), "w"), indent=1)
print("METRICS", json.dumps(metrics))

if wheel: wheel.location = (2.2, 1.2, 0.4)
camera = bpy.data.objects.new("check", bpy.data.cameras.new("check"))
scene.collection.objects.link(camera)
camera.location = (3.6, 5.4, 1.9)
camera.rotation_euler = (Vector((0, 0, 0.55)) - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"; scene.display.shading.color_type = "MATERIAL"
if hasattr(scene.render.image_settings, "media_type"): scene.render.image_settings.media_type = "IMAGE"
scene.render.image_settings.file_format = "PNG"
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 900, 500, 100
scene.render.filepath = os.path.join(cfg["out"], cfg["id"] + "_check.png")
bpy.ops.render.render(write_still=True)
