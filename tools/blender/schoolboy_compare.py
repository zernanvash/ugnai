"""Step 6: 3-way side-by-side comparison (Boy 1 vs FBX Boy 2 vs Schoolboy) at frames 20 and 95."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
PREV_COMP = ROOT / "output/blender/UGNAI-Boy-Comparison.blend"
SCHOOLBOY = OUT_DIR / "UGNAI-Schoolboy.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "3-Way Boy Signing Comparison"
scene.frame_start = 1
scene.frame_end = 150
scene.render.fps = 24

# 1. Append the previous two boys from UGNAI-Boy-Comparison.blend (read-only)
with bpy.data.libraries.load(str(PREV_COMP), link=False) as (src, dst):
    dst.objects = [n for n in src.objects if n not in ("Camera", "Area", "Light")]
for obj in dst.objects:
    if obj:
        scene.collection.objects.link(obj)

# Position Boy 1 (DAE) on Left, Boy 2 (FBX) in Center — both normalized to ~1.45m visual height
boy1 = bpy.data.objects["Boy"]
boy1.location = Vector((-1.05, 0.0, 0.0))
# Boy 1 was scaled 0.04 -> height ~1.44m; scale to ~1.90m to match Schoolboy's 1.91m height
boy1.scale = (0.052, 0.052, 0.052)

boy2 = bpy.data.objects["Low poly boy"]
boy2.location = Vector((0.0, 0.0, 0.0))
# Boy 2 height is ~1.42m -> scale ~1.32x so heads & shoulders align cleanly side by side
boy2.scale = (1.32, 1.32, 1.32)

# 2. Append our new Schoolboy on Right
with bpy.data.libraries.load(str(SCHOOLBOY), link=False) as (src, dst):
    dst.objects = ["Armature", "Body", "Face", "Hair"]
for obj in dst.objects:
    if obj:
        scene.collection.objects.link(obj)

school_rig = bpy.data.objects["Armature"]
school_rig.name = "Schoolboy"
school_rig.location = Vector((1.05, 0.0, 0.0))

# Studio lighting & orthographic 3-way framing
world = bpy.data.worlds.new("Compare3WayWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.86, 0.91, 0.90, 1.0)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.60
scene.world = world

def add_light(name, loc, target, energy, size):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.size = size
    o = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()

add_light("Key", Vector((-1.2, -2.5, 2.8)), Vector((0.0, 0.0, 1.42)), 115.0, 2.2)
add_light("Fill", Vector((1.5, -2.0, 1.8)), Vector((0.0, 0.0, 1.42)), 55.0, 2.2)

cam_d = bpy.data.cameras.new("CompareCam")
cam = bpy.data.objects.new("CompareCam", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = 3.35
cam.location = Vector((0.0, -5.0, 1.38))
cam.rotation_euler = (math.pi / 2.0, 0.0, 0.0)

scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = 1440
scene.render.resolution_y = 620
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"

bpy.ops.wm.save_as_mainfile(filepath=str(OUT_DIR / "UGNAI-Schoolboy-Comparison.blend"))
for frame in (20, 95):
    scene.frame_set(frame)
    scene.render.filepath = str(OUT_DIR / f"comparison_3way_{frame}.png")
    bpy.ops.render.render(write_still=True)

print("3-way comparison renders complete.")
