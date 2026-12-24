"""Step 3: Exercise both hands separately across all 8 rig poses and render a labeled hand pose sheet."""
import math
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
POSE_DIR = OUT_DIR / "poses"
POSE_DIR.mkdir(parents=True, exist_ok=True)
CKPT02 = OUT_DIR / "02_five_finger_rig.blend"

bpy.ops.wm.open_mainfile(filepath=str(CKPT02))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
rig.data.pose_position = "POSE"

# Clear any existing active action on pose bones
if rig.animation_data:
    rig.animation_data.action = None

for pb in rig.pose.bones:
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = Quaternion()
    pb.location = Vector((0, 0, 0))
    pb.scale = Vector((1, 1, 1))

# Helper: rotate a bone in its local rest frame:
# Because we aligned bone rolls to dorsal (+Z local), +X is across (or -X), +Y is along bone:
# Let's compute exact local curl axis (flexion toward palm = rotating +Y toward -Z_local)
# Right-hand rule: rotating around +X moves +Y toward +Z; rotating around -X moves +Y toward -Z (palmar curl)!
def curl_digit(side, digit, a1_deg, a2_deg, a3_deg, splay_deg=0.0):
    """Curl a finger toward the palm (-X local) and splay around dorsal (+Z local)."""
    # Note: verify exact local axes from bone.matrix_local!
    for j, (ang_deg, sp_deg) in enumerate([(a1_deg, splay_deg), (a2_deg, 0.0), (a3_deg, 0.0)], 1):
        pb = rig.pose.bones[f"mixamorig:{side}{digit}{j}"]
        q_curl = Quaternion((1, 0, 0), -math.radians(ang_deg))
        q_splay = Quaternion((0, 0, 1), math.radians(sp_deg))
        pb.rotation_quaternion = q_splay @ q_curl


def pose_thumb(side, yaw_deg, pitch_deg, j2_deg, j3_deg):
    """Pose opposable thumb: yaw opposes across palm (+Z), pitch flexes palmar (-X)."""
    sign = 1.0 if side == "Left" else -1.0
    pb1 = rig.pose.bones[f"mixamorig:{side}HandThumb1"]
    pb2 = rig.pose.bones[f"mixamorig:{side}HandThumb2"]
    pb3 = rig.pose.bones[f"mixamorig:{side}HandThumb3"]
    # Align opposition direction cleanly for both Left and Right sides
    q1 = Quaternion((0, 0, 1), math.radians(yaw_deg * sign)) @ Quaternion((1, 0, 0), -math.radians(pitch_deg))
    pb1.rotation_quaternion = q1
    pb2.rotation_quaternion = Quaternion((1, 0, 0), -math.radians(j2_deg))
    pb3.rotation_quaternion = Quaternion((1, 0, 0), -math.radians(j3_deg))


def reset_pose():
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion()


# Setup clean lighting & camera
world = bpy.data.worlds.new("PoseWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.87, 0.91, 0.90, 1.0)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.65
scene.world = world

for obj in list(bpy.data.objects):
    if obj.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(obj, do_unlink=True)

def add_light(name, loc, target, energy, size):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.size = size
    o = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()

add_light("Key", Vector((-0.8, -1.6, 2.2)), Vector((0.0, 0.0, 1.0)), 95.0, 1.4)
add_light("Fill", Vector((1.2, -1.2, 1.4)), Vector((0.0, 0.0, 1.0)), 50.0, 1.6)
add_light("Back", Vector((0.0, 1.6, 1.8)), Vector((0.0, 0.0, 1.0)), 60.0, 1.5)

cam_d = bpy.data.cameras.new("PoseCam")
cam = bpy.data.objects.new("PoseCam", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"
cam.data.clip_start = 0.01

scene.render.engine = "CYCLES"
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = 480
scene.render.resolution_y = 480
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"

# Raise a given arm slightly outward so both palm & dorsal cameras have 100% unobstructed view
def lift_arm_for_inspection(side, wrist_twist_deg=0.0, wrist_flex_deg=0.0):
    sign = 1.0 if side == "Left" else -1.0
    # Lift arm ~35 deg up from A-pose toward horizontal T-pose so hand is completely clear of torso/legs
    arm_pb = rig.pose.bones[f"mixamorig:{side}Arm"]
    arm_pb.rotation_quaternion = Quaternion((0, 0, 1), math.radians(-35.0 * sign))
    fore_pb = rig.pose.bones[f"mixamorig:{side}ForeArm"]
    fore_pb.rotation_quaternion = Quaternion((0, 1, 0), math.radians(wrist_twist_deg * sign))
    hand_pb = rig.pose.bones[f"mixamorig:{side}Hand"]
    hand_pb.rotation_quaternion = Quaternion((1, 0, 0), math.radians(wrist_flex_deg))


def shoot_hand(side, view_mode, filename):
    """Frame the posed hand from palm, dorsal, or 3/4 view using evaluated bone transforms."""
    bpy.context.view_layer.update()
    hb = rig.pose.bones[f"mixamorig:{side}Hand"]
    mid_pb = rig.pose.bones[f"mixamorig:{side}HandMiddle1"]
    m_world = rig.matrix_world @ hb.matrix
    center = rig.matrix_world @ ((hb.head + mid_pb.tail) * 0.5)
    # Bone local +Z is dorsal, +Y is along hand
    dorsal = (m_world.to_3x3() @ Vector((0, 0, 1))).normalized()
    fwd = (m_world.to_3x3() @ Vector((0, 1, 0))).normalized()
    side_v = (m_world.to_3x3() @ Vector((1, 0, 0))).normalized()

    if view_mode == "palm":
        cam_loc = center - dorsal * 0.45 - fwd * 0.02
    elif view_mode == "dorsal":
        cam_loc = center + dorsal * 0.45 - fwd * 0.02
    else:  # 3/4 palmar-side
        cam_loc = center - dorsal * 0.36 + side_v * 0.24 + fwd * 0.08

    cam.location = cam_loc
    cam.rotation_euler = (center - cam_loc).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = 0.23
    scene.render.filepath = str(POSE_DIR / filename)
    bpy.ops.render.render(write_still=True)


def tip_distance(side, digit):
    bpy.context.view_layer.update()
    t_tip = rig.matrix_world @ rig.pose.bones[f"mixamorig:{side}HandThumb3"].tail
    f_tip = rig.matrix_world @ rig.pose.bones[f"mixamorig:{side}{digit}3"].tail
    return (t_tip - f_tip).length


POSES = [
    ("01_spread", "palm", lambda s: (
        curl_digit(s, "HandIndex",  0, 0, 0, splay_deg=-14 if s == "Left" else 14),
        curl_digit(s, "HandMiddle", 0, 0, 0, splay_deg=-4 if s == "Left" else 4),
        curl_digit(s, "HandRing",   0, 0, 0, splay_deg=6 if s == "Left" else -6),
        curl_digit(s, "HandPinky",  0, 0, 0, splay_deg=16 if s == "Left" else -16),
        pose_thumb(s, -12, 0, 0, 0),
    )),
    ("02_closed_dorsal", "dorsal", lambda s: (
        curl_digit(s, "HandIndex",  0, 0, 0, splay_deg=4 if s == "Left" else -4),
        curl_digit(s, "HandMiddle", 0, 0, 0, splay_deg=1 if s == "Left" else -1),
        curl_digit(s, "HandRing",   0, 0, 0, splay_deg=-2 if s == "Left" else 2),
        curl_digit(s, "HandPinky",  0, 0, 0, splay_deg=-6 if s == "Left" else 6),
        pose_thumb(s, 18, 8, 5, 0),
    )),
    ("03_fist", "three_quarter", lambda s: (
        curl_digit(s, "HandIndex",  82, 88, 65),
        curl_digit(s, "HandMiddle", 84, 90, 68),
        curl_digit(s, "HandRing",   84, 90, 68),
        curl_digit(s, "HandPinky",  80, 86, 65),
        pose_thumb(s, 42, 35, 38, 28),
    )),
    ("04_index_only", "palm", lambda s: (
        curl_digit(s, "HandIndex",  0, 0, 0),
        curl_digit(s, "HandMiddle", 85, 88, 65),
        curl_digit(s, "HandRing",   85, 88, 65),
        curl_digit(s, "HandPinky",  82, 85, 62),
        pose_thumb(s, 38, 32, 30, 22),
    )),
    ("05_pinky_only", "palm", lambda s: (
        curl_digit(s, "HandIndex",  85, 88, 65),
        curl_digit(s, "HandMiddle", 85, 88, 65),
        curl_digit(s, "HandRing",   85, 88, 65),
        curl_digit(s, "HandPinky",  0, 0, 0),
        pose_thumb(s, 36, 30, 30, 20),
    )),
    ("06_thumb_index_contact", "three_quarter", lambda s: (
        curl_digit(s, "HandIndex",  48, 52, 35),
        curl_digit(s, "HandMiddle", 10, 10, 8),
        curl_digit(s, "HandRing",   12, 12, 8),
        curl_digit(s, "HandPinky",  15, 14, 10),
        pose_thumb(s, 32, 34, 24, 20),
    )),
    ("07_thumb_pinky_contact", "palm", lambda s: (
        curl_digit(s, "HandIndex",  10, 8, 6),
        curl_digit(s, "HandMiddle", 12, 10, 6),
        curl_digit(s, "HandRing",   18, 15, 10),
        curl_digit(s, "HandPinky",  58, 52, 34),
        pose_thumb(s, 58, 42, 32, 24),
    )),
    ("08_wrist_reversal", "palm", lambda s: (
        lift_arm_for_inspection(s, wrist_twist_deg=155.0, wrist_flex_deg=25.0),
        curl_digit(s, "HandIndex",  12, 10, 8),
        curl_digit(s, "HandMiddle", 12, 10, 8),
        curl_digit(s, "HandRing",   14, 12, 8),
        curl_digit(s, "HandPinky",  16, 14, 10),
        pose_thumb(s, 10, 10, 6, 4),
    )),
]

for side in ("Left", "Right"):
    for pname, view, fn in POSES:
        reset_pose()
        lift_arm_for_inspection(side)
        fn(side)
        if pname == "06_thumb_index_contact":
            d = tip_distance(side, "HandIndex")
            print(f"{side} thumb-to-index tip distance: {d*1000:.1f} mm")
        elif pname == "07_thumb_pinky_contact":
            d = tip_distance(side, "HandPinky")
            print(f"{side} thumb-to-pinky tip distance: {d*1000:.1f} mm")
        shoot_hand(side, view, f"{side}_{pname}.png")

print("Rendered all 16 hand rig exercise close-ups.")
