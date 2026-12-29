"""
Pictures of every street model by day and at night, a .blend file and a painted .glb for other programs.

  python assets/blender/renders.py OUTPUT_FOLDER [car_sedan,bus]

Without a list public/models/street.glb is written too, because street.py runs first. RENDER_SCALE=40 makes small fast pictures.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

OUT = os.path.abspath(sys.argv[1])
ONLY = sys.argv[2].split(",") if len(sys.argv) > 2 else []
sys.argv = sys.argv[:1]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
if ONLY:
    os.environ["STREET_KEEP"] = "1"  # several runs at once must not write the same file
import street  # noqa: E402

os.makedirs(OUT, exist_ok=True)
PAINT = {"car_sedan": (0.45, 0.03, 0.025), "car_hatch": (0.03, 0.12, 0.32), "car_suv": (0.75, 0.77, 0.8), "car_van": (0.07, 0.08, 0.09), "car_taxi": (0.9, 0.46, 0.02),
         "car_sport": (0.55, 0.02, 0.015), "car_super": (0.75, 0.42, 0.01), "car_pickup": (0.03, 0.1, 0.09), "car_police": (0.8, 0.81, 0.83), "car_ambulance": (0.82, 0.82, 0.82), "truck_fire": (0.55, 0.015, 0.01),
         "boat_motor": (0.02, 0.1, 0.3), "boat_ferry": (0.02, 0.2, 0.3), "truck_box": (0.03, 0.14, 0.3), "truck_far": (0.03, 0.14, 0.3), "bus": (0.015, 0.33, 0.26), "car_far": (0.45, 0.03, 0.025), "bus_far": (0.015, 0.33, 0.26)}
OUTFITS = [((0.03, 0.045, 0.08), (0.1, 0.12, 0.16)), ((0.045, 0.055, 0.085), (0.035, 0.04, 0.06)), ((0.12, 0.2, 0.17), (0.05, 0.05, 0.06)), ((0.6, 0.57, 0.5), (0.18, 0.14, 0.09)), ((0.2, 0.15, 0.1), (0.05, 0.05, 0.06)),
           ((0.5, 0.05, 0.04), (0.03, 0.04, 0.07)), ((0.25, 0.32, 0.42), (0.04, 0.05, 0.08)), ((0.05, 0.3, 0.34), (0.02, 0.02, 0.03)), ((0.42, 0.24, 0.16), (0.05, 0.05, 0.07)), ((0.7, 0.36, 0.05), (0.05, 0.08, 0.18)),
           ((0.65, 0.3, 0.36), (0.1, 0.16, 0.36)), ((0.09, 0.05, 0.13), (0.06, 0.09, 0.17)), ((0.1, 0.13, 0.18), (0.05, 0.07, 0.12)), ((0.03, 0.04, 0.08), (0.03, 0.04, 0.08)), ((0.05, 0.2, 0.26), (0.05, 0.06, 0.09))]
HAIRS = [(0.02, 0.012, 0.008), (0.06, 0.03, 0.015), (0.015, 0.01, 0.01), (0.12, 0.055, 0.02), (0.3, 0.3, 0.3), (0.13, 0.05, 0.02), (0.02, 0.012, 0.01), (0.42, 0.26, 0.1), (0.2, 0.06, 0.02), (0.2, 0.1, 0.04), (0.3, 0.17, 0.06), (0.025, 0.015, 0.01), (0.03, 0.02, 0.01), (0.02, 0.012, 0.01), (0.03, 0.02, 0.01)]
PEOPLE = [o.name for o in street.models if o.name.startswith("person")]
SKIN = (0.57, 0.24, 0.12)
scene = bpy.context.scene


def material():
    m = bpy.data.materials.new("street_painted")
    m.use_nodes = True
    nodes, links, shader = m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes["Principled BSDF"]
    for name, target in (("Color", "Base Color"), ("Glow", "Emission Color")):
        n = nodes.new("ShaderNodeVertexColor")
        n.layer_name = name
        links.new(n.outputs["Color"], shader.inputs[target])
    shader.inputs["Roughness"].default_value = 0.35
    return m


SHOW = material()
STRENGTH = SHOW.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]


def paint(source):
    """Copy with the colours that the game adds in its shader."""
    o = source.copy()
    o.data = source.data.copy()
    o.name = o.data.name = source.name + "_painted"
    o.data.materials.clear()
    o.data.materials.append(SHOW)
    glow = o.data.color_attributes.new("Glow", "FLOAT_COLOR", "CORNER")
    color, uv, name = o.data.color_attributes["Color"], o.data.uv_layers[0], source.name
    for i, c in enumerate(color.data):
        u, v = uv.data[i].uv[0], 1 - uv.data[i].uv[1]
        shine = (0, 0, 0)
        if name.startswith("person"):
            part, who = round(u * 5), PEOPLE.index(name)
            if part:
                tint = {1: HAIRS[who], 2: OUTFITS[who][0], 3: OUTFITS[who][1], 5: SKIN}[part]
                c.color = (*(a * b for a, b in zip(c.color, tint)), 1)
        elif name.startswith("tree"):
            pass
        else:
            if u > 0.5:
                c.color = (*PAINT[name], 1)
            if name == "signal":
                shine = tuple(c.color[:3]) if v > 0.9 else shine
            elif v > 0.75:
                shine = tuple(c.color[:3])
            elif v > 0.25:
                shine = (0.8, 0.01, 0.005)
            elif v > 0.05:
                shine = tuple(c.color[:3])
        glow.data[i].color = (*shine, 1)
    o.data.color_attributes.active_color_index = 0
    scene.collection.objects.link(o)
    return o


copies = [paint(o) for o in street.models]
for o in street.models:
    o.hide_render = o.hide_viewport = True

# A row for whoever opens the files
x = 0.0
for o in copies:
    half = 1.6 if o.name.startswith(("car", "bus", "truck", "boat")) else 0.6
    x += half
    o.location = (x, 0, 0)
    x += half + 0.4
bpy.ops.object.select_all(action="DESELECT")
for o in copies:
    o.select_set(True)
ONLY or bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "citymind-street-painted.glb"), export_format="GLB", use_selection=True, export_yup=True, export_vertex_color="ACTIVE", export_materials="EXPORT", export_animations=False)

bpy.ops.mesh.primitive_plane_add(size=300)
ground = bpy.context.object
ground.name = "ground"
floor = bpy.data.materials.new("asphalt")
floor.use_nodes = True
floor.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.17, 0.185, 1)
floor.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.8
ground.data.materials.append(floor)
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.rotation_euler = (0.75, 0.2, 0.6)
sun.data.angle = 0.06
scene.collection.objects.link(sun)
world = bpy.data.worlds.new("sky")
world.use_nodes = True
sky = world.node_tree.nodes["Background"].inputs
scene.world = world
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.lens = 60
scene.collection.objects.link(camera)
scene.camera = camera
scene.render.engine = "CYCLES"
SCALE = int(os.environ.get("RENDER_SCALE", 100))
scene.render.resolution_percentage = SCALE
scene.cycles.samples = 16 if SCALE < 100 else 24
scene.render.threads_mode = "FIXED"
scene.render.threads = 1 if ONLY else 4
scene.cycles.max_bounces = 4
scene.view_settings.view_transform = "Standard"
scene.render.resolution_x, scene.render.resolution_y = 960, 720
beams = []
for side in (-1, 1):
    lamp = bpy.data.objects.new("beam", bpy.data.lights.new("beam", "SPOT"))
    lamp.data.energy, lamp.data.spot_size, lamp.data.spot_blend, lamp.data.color = 4000, 0.95, 0.8, (1, 0.86, 0.62)
    scene.collection.objects.link(lamp)
    beams.append(lamp)


def light(night):
    sun.data.energy = 0.45 if night else 3.4
    sun.data.color = (0.55, 0.68, 1) if night else (1, 0.95, 0.88)
    sky[0].default_value = (0.02, 0.035, 0.08, 1) if night else (0.5, 0.66, 0.88, 1)
    sky[1].default_value = 1.1 if night else 0.8
    STRENGTH.default_value = 9 if night else 0.25


def shoot(o, night):
    for c in copies:
        c.hide_render = c is not o
    size, home = o.dimensions, o.location.copy()
    o.location = (0, 0, 0)
    vehicle = o.name.startswith(("car", "bus", "truck", "boat"))
    middle = Vector((0, 0, size.z * (0.48 if vehicle else 0.5)))
    away = size.length * 1.75 if vehicle else size.z * 2.7
    camera.location = middle + Vector((0.72, -0.86, 0.42 if vehicle else 0.16)).normalized() * away
    camera.rotation_euler = (middle - camera.location).to_track_quat("-Z", "Y").to_euler()
    for i, b in enumerate(beams):
        b.hide_render = not (night and (vehicle or i == 0))
        if vehicle:
            b.location = (size.x * 0.3 * (1 if i else -1), -size.y / 2 - 0.1, 0.65)
            b.rotation_euler = (math.radians(-80), 0, 0)
        else:
            # The light of a street lamp: from the lamp itself or from above and in front
            b.location = (0, -1.75, 6.5) if o.name.startswith("lamp") else (0.9, -2.6, 6.5)
            b.rotation_euler = (0, 0, 0) if o.name.startswith("lamp") else (Vector((0, 0, 1)) - b.location).to_track_quat("-Z", "Y").to_euler()
        b.data.energy = 1500 if vehicle else 700
    light(night)
    scene.render.filepath = os.path.join(OUT, f"{o.name.removesuffix('_painted')}-{'night' if night else 'day'}.png")
    bpy.ops.render.render(write_still=True)
    o.location = home


def face(o):
    """Portrait of a person."""
    for c in copies:
        c.hide_render = c is not o
    home = o.location.copy()
    o.location = (0, 0, 0)
    middle = Vector((0, 0, o.dimensions.z * 0.86))
    camera.location = middle + Vector((0.42, -1, 0.08)).normalized() * o.dimensions.z * 0.95
    camera.rotation_euler = (middle - camera.location).to_track_quat("-Z", "Y").to_euler()
    for b in beams:
        b.hide_render = True
    light(False)
    scene.render.filepath = os.path.join(OUT, f"{o.name.removesuffix('_painted')}-face.png")
    bpy.ops.render.render(write_still=True)
    o.location = home


light(False)
for c in copies:
    c.hide_render = False
for b in beams:
    b.hide_render = True
camera.location = (14, -34, 14)
camera.rotation_euler = (Vector((14, 0, 1)) - camera.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.preferences.filepaths.save_version = 0
ONLY or bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "citymind-street.blend"), compress=True)
for o in copies:
    # A second argument picks some of the models, so that several runs can share the work
    name = o.name.removesuffix("_painted")
    if not name.endswith("_far") and (not ONLY or name in ONLY):
        for night in (False, True):
            shoot(o, night)
        if name.startswith("person"):
            face(o)
