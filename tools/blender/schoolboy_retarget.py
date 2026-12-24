"""Step 4 & 5: Retarget HELLO and THANK_YOU onto the 65-bone Schoolboy rig with full 150-frame QA."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
CKPT02 = OUT_DIR / "02_five_finger_rig.blend"
CKPT03 = OUT_DIR / "03_retargeted.blend"
FINAL_BLEND = OUT_DIR / "UGNAI-Schoolboy.blend"
MOTION_JSON = ROOT / "research/experiments/upper-smooth.json"

tracks = json.loads(MOTION_JSON.read_text())

bpy.ops.wm.open_mainfile(filepath=str(CKPT02))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
body = bpy.data.objects["Body"]
face_obj = bpy.data.objects["Face"]
hair_obj = bpy.data.objects["Hair"]

# Preserve original 2-frame Mixamo action as fake user, then create clean retargeted action
if rig.animation_data and rig.animation_data.action:
    rig.animation_data.action.use_fake_user = True
rig.animation_data_clear()
rig.data.pose_position = "POSE"

for pb in rig.pose.bones:
    pb.matrix_basis = Matrix.Identity(4)
    pb.rotation_mode = "QUATERNION"

# Armature <-> World rotation helpers (Armature has +90 deg X rotation and 0.01 scale)
rig_w = rig.matrix_world.copy()
rig_rot = rig_w.to_quaternion()
rig_rot_inv = rig_rot.inverted()

bones = rig.data.bones
DIGITS = ("HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky")


def world_head(name):
    return rig_w @ bones[name].head_local


def world_tail(name):
    return rig_w @ bones[name].tail_local


def world_axis(name):
    return (world_tail(name) - world_head(name)).normalized()


def basis_quat(forward, across):
    f = forward.normalized()
    n = f.cross(across).normalized()
    return Matrix((f, n.cross(f), n)).transposed().to_quaternion()


def solve_arm_and_hand(side, pts, world_rotations, clip_label):
    sign = 1.0 if side == "Left" else -1.0
    upper = f"mixamorig:{side}Arm"
    fore = f"mixamorig:{side}ForeArm"
    hand = f"mixamorig:{side}Hand"

    shoulder = world_head(upper)
    a = (world_tail(upper) - world_head(upper)).length
    b = (world_tail(fore) - world_head(fore)).length

    if pts:
        x, y, z = pts[0]
        # Calibrated specifically to Final_SchoolBoy's 1.91m skeleton (shoulder Z=1.397, face Z=1.56..1.73, hair Y_min=-0.148)
        if clip_label == "HELLO":
            # Forehead/brow salute height — brought 35mm closer to temple while keeping 0 BVH hits
            target = Vector((x * 0.00088 - 0.015, y * 0.00058 - 0.035, 1.495 + z * 0.00084))
        else:
            # THANK_YOU: chin/mouth level, brought 30mm closer to chin while keeping 0 BVH hits
            target = Vector((x * 0.00088, y * 0.00058 + 0.015, 1.468 + z * 0.00084))
    else:
        # Natural relaxed resting arm for untracked right arm during HELLO
        target = Vector((sign * 0.23, -0.02, 0.89))

    ray = target - shoulder
    d = min(ray.length, a + b - 0.002)
    f_dir = ray.normalized()
    pole = Vector((sign * 0.85, 0.45, -1.0)) if pts else Vector((sign * 0.35, 0.90, -0.45))
    bend = (pole - f_dir * pole.dot(f_dir)).normalized()
    u = (a * a - b * b + d * d) / (2.0 * d)
    elbow = shoulder + f_dir * u + bend * math.sqrt(max(0.0, a * a - u * u))
    wrist = shoulder + f_dir * d

    world_rotations[upper] = world_axis(upper).rotation_difference((elbow - shoulder).normalized())
    fore_dir = (wrist - elbow).normalized()

    if not pts:
        world_rotations[fore] = world_axis(fore).rotation_difference(fore_dir)
        # Keep resting hand relaxed along forearm
        world_rotations[hand] = world_rotations[fore]
        return wrist

    rest_palm = basis_quat(
        world_head(f"mixamorig:{side}HandMiddle1") - world_head(hand),
        world_head(f"mixamorig:{side}HandPinky1") - world_head(f"mixamorig:{side}HandIndex1"),
    )
    palm = basis_quat(pts[9] - pts[0], pts[17] - pts[5]) @ rest_palm.inverted()
    world_rotations[hand] = palm
    # Align forearm twist toward palm to avoid wrist candy-wrapping
    world_rotations[fore] = (palm @ world_axis(fore)).rotation_difference(fore_dir) @ palm

    for i, digit in enumerate(DIGITS):
        for j in range(3):
            k = 1 + 4 * i + j
            bname = f"mixamorig:{side}{digit}{j+1}"
            target_dir = (pts[k + 1] - pts[k]).normalized()
            local_dir = palm.inverted() @ target_dir
            world_rotations[bname] = palm @ world_axis(bname).rotation_difference(local_dir)
    return wrist


# Keyframe all 150 frames (THANK_YOU 1-75, HELLO 76-150 at 24 fps)
scene.frame_start = 1
scene.frame_end = 150
scene.render.fps = 24
scene["scope"] = (
    "Private study on Final_SchoolBoy (65-bone Mixamo rig). "
    "THANK_YOU frames 1-75, HELLO frames 76-150 at 24 fps. "
    "HELLO tracks left arm only; right arm rests naturally. Static face. "
    "Timing and depth are estimates; linguistic accuracy requires Deaf FSL review."
)

# Clear old timeline markers if any
for m in list(scene.timeline_markers):
    scene.timeline_markers.remove(m)

max_wrist_err = 0.0
min_finger_dot = 1.0
keyed_prefixes = (
    "mixamorig:Head",
    "mixamorig:LeftArm", "mixamorig:LeftForeArm", "mixamorig:LeftHand",
    "mixamorig:RightArm", "mixamorig:RightForeArm", "mixamorig:RightHand",
)

for label, start in (("THANK_YOU", 1), ("HELLO", 76)):
    scene.timeline_markers.new(label, frame=start)
    data = tracks[label]
    for idx, row in enumerate(data["pose"]):
        frame = start + idx
        ears = Vector(row[7]) - Vector(row[8])
        world_rots = {
            "mixamorig:Head": Quaternion((0, 1, 0), -0.50 * math.atan2(ears.z, ears.x))
        }
        hands = {
            "Left": list(map(Vector, data["L"][idx])) if "L" in data else [],
            "Right": list(map(Vector, data["R"][idx])) if "R" in data else [],
        }
        targets = {
            side: solve_arm_and_hand(side, pts, world_rots, label)
            for side, pts in hands.items()
        }

        # Convert world-space delta rotations to armature-local delta rotations
        arm_rots = {
            bname: rig_rot_inv @ q_w @ rig_rot
            for bname, q_w in world_rots.items()
        }

        for pb in rig.pose.bones:
            if not pb.name.startswith(keyed_prefixes):
                continue
            if pb.name in arm_rots:
                parent_q = arm_rots.get(pb.parent.name, Quaternion()) if pb.parent else Quaternion()
                rest_q = pb.bone.matrix_local.to_quaternion()
                q = rest_q.inverted() @ parent_q.inverted() @ arm_rots[pb.name] @ rest_q
            else:
                q = Quaternion()
            # Maintain quaternion continuity across frames (skip across clip cut at frame 76)
            if frame != start and q.dot(pb.rotation_quaternion) < 0.0:
                q.negate()
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=frame)

        scene.frame_set(frame)
        # Verify exact target accuracy on every frame
        for side, pts in hands.items():
            w_pos = rig_w @ rig.pose.bones[f"mixamorig:{side}Hand"].head
            err = (w_pos - targets[side]).length
            max_wrist_err = max(max_wrist_err, err)
            assert err < 0.001, f"Frame {frame} {side} wrist error {err:.5f} m"
            if pts:
                for i, digit in enumerate(DIGITS):
                    for j in range(3):
                        k = 1 + 4 * i + j
                        pb = rig.pose.bones[f"mixamorig:{side}{digit}{j+1}"]
                        actual_dir = ((rig_w @ pb.tail) - (rig_w @ pb.head)).normalized()
                        want_dir = (pts[k + 1] - pts[k]).normalized()
                        dp = actual_dir.dot(want_dir)
                        min_finger_dot = min(min_finger_dot, dp)
                        assert dp > 0.9995, f"Frame {frame} {side} {digit}{j+1} dot={dp:.6f}"

rig.animation_data.action.name = "Schoolboy - THANK YOU then HELLO"
print(f"Retargeted 150 frames! max_wrist_err={max_wrist_err*1000:.4f} mm, min_finger_dot={min_finger_dot:.6f}")

# Gentle intra-clip quaternion smoothing pass ([0.22, 0.56, 0.22]) to suppress residual MediaPipe jitter
# and 1-frame thumb spikes without crossing the frame 75/76 clip cut.
smooth_bones = [pb.name for pb in rig.pose.bones if pb.name.startswith(keyed_prefixes)]
for f_start, f_end in ((1, 75), (76, 150)):
    raw_q = {b: {} for b in smooth_bones}
    for f in range(f_start, f_end + 1):
        scene.frame_set(f)
        for b in smooth_bones:
            raw_q[b][f] = rig.pose.bones[b].rotation_quaternion.copy()
    for f in range(f_start + 1, f_end):
        for b in smooth_bones:
            q_prev = raw_q[b][f - 1]
            q_curr = raw_q[b][f]
            q_next = raw_q[b][f + 1]
            # Blend neighbors symmetrically, then SLERP 44% toward midpoint
            mid = q_prev.slerp(q_next, 0.5)
            q_smooth = q_curr.slerp(mid, 0.44)
            pb = rig.pose.bones[b]
            if q_smooth.dot(q_prev) < 0.0:
                q_smooth.negate()
            pb.rotation_quaternion = q_smooth
            pb.keyframe_insert("rotation_quaternion", frame=f)
print("Applied intra-clip quaternion smoothing (frames 2-74 and 77-149).")

# --- 2. Full 150-frame BVH intersection & clearance audit (Hands vs Head + Face + Hair) ---
# Partition Body polygons into head (rest world Z > 1.50) and hands (rest world |X| > 0.43 and Z < 0.95)
body_w = body.matrix_world
head_polys_body = [list(p.vertices) for p in body.data.polygons if (body_w @ p.center).z > 1.50]
hand_polys_body = [
    list(p.vertices) for p in body.data.polygons
    if abs((body_w @ p.center).x) > 0.43 and (body_w @ p.center).z < 0.95
]
print(f"BVH partition: body_head_polys={len(head_polys_body)}, body_hand_polys={len(hand_polys_body)}")

hits_body_head = []
hits_face = []
hits_hair = []
closest_frame_20 = None
closest_frame_95 = None

def world_mesh_data(obj, depsgraph):
    ev = obj.evaluated_get(depsgraph)
    me = ev.to_mesh()
    mw = ev.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [list(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return verts, polys

for frame in range(1, 151):
    scene.frame_set(frame)
    dg = bpy.context.evaluated_depsgraph_get()

    b_ev = body.evaluated_get(dg)
    b_me = b_ev.to_mesh()
    b_mw = b_ev.matrix_world
    b_verts = [b_mw @ v.co for v in b_me.vertices]
    b_ev.to_mesh_clear()

    bvh_hand = BVHTree.FromPolygons(b_verts, hand_polys_body)
    bvh_bhead = BVHTree.FromPolygons(b_verts, head_polys_body)

    f_verts, f_polys = world_mesh_data(face_obj, dg)
    h_verts, h_polys = world_mesh_data(hair_obj, dg)
    bvh_face = BVHTree.FromPolygons(f_verts, f_polys)
    bvh_hair = BVHTree.FromPolygons(h_verts, h_polys)

    if bvh_hand.overlap(bvh_bhead):
        hits_body_head.append(frame)
    if bvh_hand.overlap(bvh_face):
        hits_face.append(frame)
    if bvh_hand.overlap(bvh_hair):
        hits_hair.append(frame)

    if frame in (20, 95):
        # Compute minimum distance from hand vertices to face/head/hair
        hand_v_ids = {vi for poly in hand_polys_body for vi in poly}
        min_d_head = min(
            (bvh_bhead.find_nearest(b_verts[vi])[3] for vi in hand_v_ids),
            default=999.0,
        )
        min_d_face = min(
            (bvh_face.find_nearest(b_verts[vi])[3] for vi in hand_v_ids),
            default=999.0,
        )
        min_d_hair = min(
            (bvh_hair.find_nearest(b_verts[vi])[3] for vi in hand_v_ids),
            default=999.0,
        )
        info = {
            "min_dist_head_mm": round(min_d_head * 1000, 1),
            "min_dist_face_mm": round(min_d_face * 1000, 1),
            "min_dist_hair_mm": round(min_d_hair * 1000, 1),
        }
        if frame == 20:
            closest_frame_20 = info
        else:
            closest_frame_95 = info

print(f"BVH intersections across 150 frames -> body_head={len(hits_body_head)} {hits_body_head[:10]}, face={len(hits_face)} {hits_face[:10]}, hair={len(hits_hair)} {hits_hair[:10]}")
print(f"Frame 20 (THANK_YOU) clearance: {closest_frame_20}")
print(f"Frame 95 (HELLO) clearance:     {closest_frame_95}")

# --- 3. Studio Lighting, Camera, Save Checkpoint 03 & Self-Contained Deliverable ---
world = bpy.data.worlds.new("SchoolboyStudio")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.84, 0.89, 0.88, 1.0)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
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

target_upper = Vector((0.0, 0.0, 1.42))
add_light("Key", Vector((-1.1, -1.7, 2.3)), target_upper, 58.0, 1.2)
add_light("Fill", Vector((1.3, -1.3, 1.6)), target_upper, 26.0, 1.5)
add_light("Rim", Vector((0.0, 1.5, 2.2)), target_upper, 38.0, 1.4)

cam_d = bpy.data.cameras.new("SigningCam")
cam = bpy.data.objects.new("SigningCam", cam_d)
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = 1.25
cam.location = Vector((0.0, -3.6, 1.44))
cam.rotation_euler = (math.pi / 2.0, 0.0, 0.0)

scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = False
scene.render.resolution_x = 820
scene.render.resolution_y = 820
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"
scene.frame_set(20)
scene.render.filepath = "//schoolboy-frames/"

# Ensure only the valid packed colors_10.png exists (unlink any legacy missing image datablocks)
tex_png = ROOT / "resources/lowpoly_boy_model/textures/colors_10.png"
valid_img = next((im for im in bpy.data.images if im.packed_file), None)
if valid_img is None:
    valid_img = bpy.data.images.load(str(tex_png))
    valid_img.pack()
for mat in bpy.data.materials:
    if mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == "TEX_IMAGE":
                n.image = valid_img
for im in list(bpy.data.images):
    if im != valid_img:
        bpy.data.images.remove(im, do_unlink=True)
assert len(bpy.data.images) == 1 and bpy.data.images[0].packed_file is not None

bpy.ops.wm.save_as_mainfile(filepath=str(CKPT03))
bpy.ops.wm.save_as_mainfile(filepath=str(FINAL_BLEND))
print("Saved:", CKPT03, "and", FINAL_BLEND)

# Render key trial frames (Front + 3/4 profile for 20 & 95)
for frame, tag in ((20, "thank_you_20"), (45, "thank_you_45"), (95, "hello_95"), (120, "hello_120")):
    scene.frame_set(frame)
    cam.location = Vector((0.0, -3.6, 1.44))
    cam.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
    cam.data.ortho_scale = 1.25
    scene.render.filepath = str(OUT_DIR / f"trial_{tag}_front.png")
    bpy.ops.render.render(write_still=True)

for frame, tag in ((20, "thank_you_20"), (95, "hello_95")):
    scene.frame_set(frame)
    cam.location = Vector((2.1, -2.9, 1.46))
    cam.rotation_euler = (Vector((0.0, 0.0, 1.44)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = 1.25
    scene.render.filepath = str(OUT_DIR / f"trial_{tag}_profile.png")
    bpy.ops.render.render(write_still=True)

print("Trial renders complete.")
