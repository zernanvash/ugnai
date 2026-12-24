"""Retarget 7 complete FSL signs onto the 65-bone Schoolboy rig, audit all 525 frames, and export multi-action GLB."""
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
PACK_IMG_DIR = OUT_DIR / "pack7"
PACK_IMG_DIR.mkdir(parents=True, exist_ok=True)

SRC_RIG = OUT_DIR / "04_facial_rig.blend"
PACK_JSON = ROOT / "research/experiments/schoolboy-7signs-smooth.json"
OUT_BLEND = OUT_DIR / "UGNAI-Schoolboy-7Signs.blend"
OUT_GLB = OUT_DIR / "UGNAI-Schoolboy-7Signs.glb"

pack = json.loads(PACK_JSON.read_text(encoding="utf8"))

bpy.ops.wm.open_mainfile(filepath=str(SRC_RIG))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
body = bpy.data.objects["Body"]
face_obj = bpy.data.objects["Face"]
hair_obj = bpy.data.objects["Hair"]

# Keep original 2-frame action safe, clear active action before building 7 sign actions
for act in bpy.data.actions:
    act.use_fake_user = True
rig.animation_data_clear()
rig.data.pose_position = "POSE"
for pb in rig.pose.bones:
    pb.matrix_basis = Matrix.Identity(4)
    pb.rotation_mode = "QUATERNION"

rig_w = rig.matrix_world.copy()
rig_rot = rig_w.to_quaternion()
rig_rot_inv = rig_rot.inverted()
bones = rig.data.bones
DIGITS = ("HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky")

KEYED_PREFIXES = (
    "mixamorig:Head",
    "mixamorig:LeftArm", "mixamorig:LeftForeArm", "mixamorig:LeftHand",
    "mixamorig:RightArm", "mixamorig:RightForeArm", "mixamorig:RightHand",
)
SMOOTH_BONES = [pb.name for pb in rig.pose.bones if pb.name.startswith(KEYED_PREFIXES)]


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
        if clip_label == "HELLO":
            target = Vector((x * 0.00088 - 0.015, y * 0.00058 - 0.035, 1.495 + z * 0.00084))
        elif clip_label == "THANK_YOU":
            target = Vector((x * 0.00088, y * 0.00058 + 0.015, 1.468 + z * 0.00084))
        else:
            # General calibrated upper-body signing space (clear of torso at Y ~ -0.10.. -0.26)
            target = Vector((x * 0.00088, min(-0.18, y * 0.00058 - 0.025), 1.44 + z * 0.00084))
    else:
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
        world_rotations[hand] = world_rotations[fore]
        return wrist

    rest_palm = basis_quat(
        world_head(f"mixamorig:{side}HandMiddle1") - world_head(hand),
        world_head(f"mixamorig:{side}HandPinky1") - world_head(f"mixamorig:{side}HandIndex1"),
    )
    palm = basis_quat(pts[9] - pts[0], pts[17] - pts[5]) @ rest_palm.inverted()
    world_rotations[hand] = palm
    world_rotations[fore] = (palm @ world_axis(fore)).rotation_difference(fore_dir) @ palm

    for i, digit in enumerate(DIGITS):
        for j in range(3):
            k = 1 + 4 * i + j
            bname = f"mixamorig:{side}{digit}{j+1}"
            target_dir = (pts[k + 1] - pts[k]).normalized()
            local_dir = palm.inverted() @ target_dir
            world_rotations[bname] = palm @ world_axis(bname).rotation_difference(local_dir)
    return wrist


# BVH partitions for full 525-frame audit
bw = body.matrix_world
head_polys = [list(p.vertices) for p in body.data.polygons if (bw @ p.center).z > 1.50]
torso_polys = [
    list(p.vertices) for p in body.data.polygons
    if 0.95 < (bw @ p.center).z <= 1.48 and abs((bw @ p.center).x) < 0.22
]
hand_polys_all = [
    list(p.vertices) for p in body.data.polygons
    if abs((bw @ p.center).x) > 0.43 and (bw @ p.center).z < 0.95
]


def eval_world_mesh(obj, dg):
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    mw = ev.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [list(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return verts, polys


scene.render.fps = 24
scene.frame_start = 1
scene.frame_end = 75
audit_report = {}

rig.animation_data_create()
created_actions = []

for label, data in pack.items():
    act = bpy.data.actions.new(name=f"Sign - {label}")
    act.use_fake_user = True
    rig.animation_data.action = act
    created_actions.append((label, act))

    # Reset pose before each action
    for pb in rig.pose.bones:
        pb.rotation_quaternion = Quaternion()

    n_frames = len(data["pose"])
    for idx, row in enumerate(data["pose"]):
        frame = idx + 1
        ears = Vector(row[7]) - Vector(row[8])
        world_rots = {
            "mixamorig:Head": Quaternion((0, 1, 0), -0.50 * math.atan2(ears.z, ears.x))
        }
        hands = {
            "Left": list(map(Vector, data["L"][idx])) if "L" in data else [],
            "Right": list(map(Vector, data["R"][idx])) if "R" in data else [],
        }
        for side, pts in hands.items():
            solve_arm_and_hand(side, pts, world_rots, label)

        arm_rots = {bn: rig_rot_inv @ qw @ rig_rot for bn, qw in world_rots.items()}
        for pb in rig.pose.bones:
            if not pb.name.startswith(KEYED_PREFIXES):
                continue
            if pb.name in arm_rots:
                parent_q = arm_rots.get(pb.parent.name, Quaternion()) if pb.parent else Quaternion()
                rest_q = pb.bone.matrix_local.to_quaternion()
                q = rest_q.inverted() @ parent_q.inverted() @ arm_rots[pb.name] @ rest_q
            else:
                q = Quaternion()
            if frame > 1 and q.dot(pb.rotation_quaternion) < 0.0:
                q.negate()
            pb.rotation_quaternion = q
            pb.keyframe_insert("rotation_quaternion", frame=frame)

    # Intra-clip 3-frame SLERP smoothing
    raw_q = {b: {} for b in SMOOTH_BONES}
    for f in range(1, n_frames + 1):
        scene.frame_set(f)
        for b in SMOOTH_BONES:
            raw_q[b][f] = rig.pose.bones[b].rotation_quaternion.copy()
    for f in range(2, n_frames):
        for b in SMOOTH_BONES:
            mid = raw_q[b][f - 1].slerp(raw_q[b][f + 1], 0.5)
            qs = raw_q[b][f].slerp(mid, 0.44)
            if qs.dot(raw_q[b][f - 1]) < 0.0:
                qs.negate()
            pb = rig.pose.bones[b]
            pb.rotation_quaternion = qs
            pb.keyframe_insert("rotation_quaternion", frame=f)

    # Audit BVH collisions + RMS wrist acceleration
    hits_head, hits_face, hits_hair, hits_torso = [], [], [], []
    w_pts = {"Left": [], "Right": []}
    for f in range(1, n_frames + 1):
        scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        for s in ("Left", "Right"):
            w_pts[s].append(rig_w @ rig.pose.bones[f"mixamorig:{s}Hand"].head)
        bv, _ = eval_world_mesh(body, dg)
        fv, fp = eval_world_mesh(face_obj, dg)
        hv, hp = eval_world_mesh(hair_obj, dg)
        bvh_h = BVHTree.FromPolygons(bv, hand_polys_all)
        if bvh_h.overlap(BVHTree.FromPolygons(bv, head_polys)): hits_head.append(f)
        if bvh_h.overlap(BVHTree.FromPolygons(fv, fp)): hits_face.append(f)
        if bvh_h.overlap(BVHTree.FromPolygons(hv, hp)): hits_hair.append(f)
        if bvh_h.overlap(BVHTree.FromPolygons(bv, torso_polys)): hits_torso.append(f)

    def rms_mm(pts):
        acc = [((c - 2 * b + a).length * 1000.0) ** 2 for a, b, c in zip(pts, pts[1:], pts[2:])]
        return round(math.sqrt(sum(acc) / max(len(acc), 1)), 2)

    audit_report[label] = {
        "tracked": [s for s in ("L", "R") if s in data],
        "wrist_rms_accel_mm": {s: rms_mm(w_pts[s]) for s in ("Left", "Right")},
        "head_hits": len(hits_head),
        "face_hits": len(hits_face),
        "hair_hits": len(hits_hair),
        "torso_hits": len(hits_torso),
    }
    print(f"AUDIT {label:10s}: {audit_report[label]}")

    # Render keyframe 30 for visual sheet
    if label not in ("THANK_YOU", "HELLO"):
        scene.frame_set(30)
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 10
        scene.cycles.max_bounces = 3
        scene.cycles.use_denoising = False
        scene.render.resolution_x = 540
        scene.render.resolution_y = 540
        scene.render.filepath = str(PACK_IMG_DIR / f"{label}_f30.png")
        bpy.ops.render.render(write_still=True)

# Push all 7 sign actions as muted NLA tracks so glTF exports EVERY sign action cleanly
for label, act in created_actions:
    track = rig.animation_data.nla_tracks.new()
    track.name = act.name
    strip = track.strips.new(act.name, 1, act)
    track.mute = True
rig.animation_data.action = created_actions[0][1]

(OUT_DIR / "pack7_audit.json").write_text(json.dumps(audit_report, indent=2))
bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))

bpy.ops.export_scene.gltf(
    filepath=str(OUT_GLB),
    export_format="GLB",
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_morph=True,
    export_skins=True,
    export_texcoords=True,
    export_materials="EXPORT",
    export_image_format="AUTO",
)
print(f"Saved {OUT_BLEND} and exported {OUT_GLB} ({OUT_GLB.stat().st_size} bytes)")
