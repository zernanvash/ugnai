"""Step 7: Add asymmetric FSL-ready facial shape keys to Face, render expression sheet, and export GLB."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
EXPR_DIR = OUT_DIR / "expressions"
EXPR_DIR.mkdir(parents=True, exist_ok=True)
FINAL_BLEND = OUT_DIR / "UGNAI-Schoolboy.blend"
CKPT04 = OUT_DIR / "04_facial_rig.blend"
FINAL_GLB = OUT_DIR / "UGNAI-Schoolboy.glb"

bpy.ops.wm.open_mainfile(filepath=str(FINAL_BLEND))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
face = bpy.data.objects["Face"]

# Put rig in REST pose while building Face shape keys so world coords match rest cleanly
rig.data.pose_position = "REST"
bpy.context.view_layer.update()

# Apply Mirror modifier on Face AND Hair so both halves export cleanly to GLB and Face can articulate asymmetrically
if bpy.context.active_object and bpy.context.active_object.mode != "OBJECT":
    bpy.ops.object.mode_set(mode="OBJECT")
for target_obj in (face, bpy.data.objects["Hair"]):
    for o in bpy.data.objects:
        o.select_set(False)
    target_obj.select_set(True)
    bpy.context.view_layer.objects.active = target_obj
    for mod in list(target_obj.modifiers):
        if mod.type == "MIRROR":
            bpy.ops.object.modifier_apply(modifier=mod.name)

me = face.data
# Remove any pre-existing shape keys if re-running
if me.shape_keys:
    for kb in list(me.shape_keys.key_blocks):
        face.shape_key_remove(kb)

# Identify vertex groups/islands in Face mesh by world position
fw = face.matrix_world.copy()
fw_inv = fw.inverted()

brows_L, brows_R = [], []
eyes_L, eyes_R = [], []
mouth_verts = []

for v in me.vertices:
    w = fw @ v.co
    if w.z > 1.69:
        (brows_L if w.x >= 0 else brows_R).append(v.index)
    elif w.z > 1.61:
        (eyes_L if w.x >= 0 else eyes_R).append(v.index)
    else:
        mouth_verts.append(v.index)

print(f"Face islands after Mirror apply: brows_L={len(brows_L)}, brows_R={len(brows_R)}, eyes_L={len(eyes_L)}, eyes_R={len(eyes_R)}, mouth={len(mouth_verts)}")
assert len(brows_L) == 16 and len(brows_R) == 16
assert len(eyes_L) == 16 and len(eyes_R) == 16
assert len(mouth_verts) > 0

# Create Basis shape key
face.shape_key_add(name="Basis", from_mix=False)


def make_key(name, deform_fn):
    sk = face.shape_key_add(name=name, from_mix=False)
    for i, v in enumerate(me.vertices):
        w = fw @ v.co
        w_new = deform_fn(i, w.copy())
        sk.data[i].co = fw_inv @ w_new
    sk.value = 0.0
    return sk


def center_of(indices):
    pts = [fw @ me.vertices[i].co for i in indices]
    return sum(pts, Vector((0, 0, 0))) / len(pts)


eye_L_ctr = center_of(eyes_L)
eye_R_ctr = center_of(eyes_R)
mouth_ctr = center_of(mouth_verts)
mouth_max_x = max(abs((fw @ me.vertices[i].co).x) for i in mouth_verts)

# 1. Brow raises (independent L / R)
def brow_raise(indices):
    def fn(i, w):
        if i in indices:
            # Slight friendly arch (higher in middle of brow)
            arch = 1.0 - min(1.0, abs(abs(w.x) - 0.082) / 0.045) * 0.35
            w.z += 0.018 * arch
            w.y -= 0.002
        return w
    return fn

make_key("brow_raise_L", brow_raise(set(brows_L)))
make_key("brow_raise_R", brow_raise(set(brows_R)))

# 2. Brow furrows (independent L / R — inner brow down & inward)
def brow_furrow(indices, sign):
    def fn(i, w):
        if i in indices:
            # Inner side (smaller |x|) drops more than outer side
            inner_t = max(0.0, min(1.0, (0.115 - abs(w.x)) / 0.068))
            w.z -= 0.014 * (0.35 + 0.65 * inner_t)
            w.x -= sign * 0.006 * inner_t
            w.y -= 0.002
        return w
    return fn

make_key("brow_furrow_L", brow_furrow(set(brows_L), 1.0))
make_key("brow_furrow_R", brow_furrow(set(brows_R), -1.0))

# 3. Eye blinks (independent L / R — vertical squash around eye center)
def eye_blink(indices, ctr):
    def fn(i, w):
        if i in indices:
            w.z = ctr.z + (w.z - ctr.z) * 0.14
        return w
    return fn

make_key("eye_blink_L", eye_blink(set(eyes_L), eye_L_ctr))
make_key("eye_blink_R", eye_blink(set(eyes_R), eye_R_ctr))

# 4. Eye gaze left / right (shift horizontally while clearing the low-poly cheek bevel)
all_eyes = set(eyes_L) | set(eyes_R)
def gaze_shift(dx):
    def fn(i, w):
        if i in all_eyes:
            w.x += dx
            w.y -= 0.0055  # stay cleanly proud of angled cheek bevel (0 BVH head overlap)
        return w
    return fn

make_key("gaze_left", gaze_shift(0.011))
make_key("gaze_right", gaze_shift(-0.011))

# 5. Mouth open ("oh" / emphasis)
mouth_set = set(mouth_verts)
def mouth_open(i, w):
    if i in mouth_set:
        dz = w.z - mouth_ctr.z
        # Expand vertically and narrow width slightly for natural open mouth
        w.z = mouth_ctr.z + dz * 3.2 - 0.006
        w.x *= 0.82
        w.y -= 0.002
    return w

make_key("mouth_open", mouth_open)

# 6. Mouth warm smile (lift outer corners)
def mouth_smile(i, w):
    if i in mouth_set:
        t = (abs(w.x) / max(mouth_max_x, 1e-5)) ** 1.6
        w.z += 0.012 * t
        w.x *= 1.12
    return w

make_key("mouth_smile", mouth_smile)

# 7. Mouth flat / neutral
def mouth_flat(i, w):
    if i in mouth_set:
        w.z = mouth_ctr.z + (w.z - mouth_ctr.z) * 0.55
    return w

make_key("mouth_flat", mouth_flat)

# Restore pose mode and save Checkpoint 04 + updated UGNAI-Schoolboy.blend
rig.data.pose_position = "POSE"
scene.frame_set(20)
bpy.ops.wm.save_as_mainfile(filepath=str(CKPT04))
bpy.ops.wm.save_as_mainfile(filepath=str(FINAL_BLEND))
print("Saved Checkpoint 04 and updated UGNAI-Schoolboy.blend with 11 facial shape keys.")

# --- Export self-contained GLB (with packed texture, 65-bone rig, facial shape keys, and animations) ---
bpy.ops.export_scene.gltf(
    filepath=str(FINAL_GLB),
    export_format="GLB",
    export_animations=True,
    export_morph=True,
    export_skins=True,
    export_texcoords=True,
    export_materials="EXPORT",
    export_image_format="AUTO",
)
print(f"Exported self-contained GLB: {FINAL_GLB} ({FINAL_GLB.stat().st_size} bytes)")

# --- Render 8-panel Facial Expression Test Sheet ---
rig.data.pose_position = "REST"
bpy.context.view_layer.update()

cam = scene.camera
cam.data.type = "ORTHO"
cam.location = Vector((0.0, -2.5, 1.66))
cam.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
cam.data.ortho_scale = 0.52

scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = 420
scene.render.resolution_y = 420

EXPRESSIONS = [
    ("01_neutral", {}),
    ("02_brows_raised", {"brow_raise_L": 1.0, "brow_raise_R": 1.0}),
    ("03_brows_furrowed", {"brow_furrow_L": 1.0, "brow_furrow_R": 1.0}),
    ("04_blink", {"eye_blink_L": 1.0, "eye_blink_R": 1.0}),
    ("05_gaze_left", {"gaze_left": 1.0}),
    ("06_gaze_right", {"gaze_right": 1.0}),
    ("07_mouth_open", {"mouth_open": 1.0, "brow_raise_L": 0.5, "brow_raise_R": 0.5}),
    ("08_warm_smile", {"mouth_smile": 1.0, "brow_raise_L": 0.35, "brow_raise_R": 0.35}),
]

kbs = face.data.shape_keys.key_blocks
for fname, weights in EXPRESSIONS:
    for kb in kbs:
        if kb.name != "Basis":
            kb.value = weights.get(kb.name, 0.0)
    bpy.context.view_layer.update()
    scene.render.filepath = str(EXPR_DIR / f"{fname}.png")
    bpy.ops.render.render(write_still=True)

print("Rendered all 8 facial expression test stills.")
