"""Task 2: Quantitative 150-frame motion quality audit for UGNAI-Schoolboy.blend."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
BLEND = OUT_DIR / "UGNAI-Schoolboy.blend"

bpy.ops.wm.open_mainfile(filepath=str(BLEND))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
body = bpy.data.objects["Body"]
face_obj = bpy.data.objects["Face"]
hair_obj = bpy.data.objects["Hair"]
rig.data.pose_position = "POSE"

DIGITS = ("HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky")
ARM_BONES = [
    f"mixamorig:{s}{b}"
    for s in ("Left", "Right")
    for b in ("Arm", "ForeArm", "Hand")
]
FINGER_BONES = [
    f"mixamorig:{s}{d}{j}"
    for s in ("Left", "Right")
    for d in DIGITS
    for j in (1, 2, 3)
]

# Partition Body into head (Z > 1.50), torso (0.95 < Z <= 1.48 and |X| < 0.22), and hands (|X| > 0.43 and Z < 0.95)
bw = body.matrix_world
head_polys = [list(p.vertices) for p in body.data.polygons if (bw @ p.center).z > 1.50]
torso_polys = [
    list(p.vertices) for p in body.data.polygons
    if 0.95 < (bw @ p.center).z <= 1.48 and abs((bw @ p.center).x) < 0.22
]
hand_polys_L = [
    list(p.vertices) for p in body.data.polygons
    if (bw @ p.center).x > 0.43 and (bw @ p.center).z < 0.95
]
hand_polys_R = [
    list(p.vertices) for p in body.data.polygons
    if (bw @ p.center).x < -0.43 and (bw @ p.center).z < 0.95
]
hand_polys_all = hand_polys_L + hand_polys_R


def eval_world_mesh(obj, dg):
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    mw = ev.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [list(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return verts, polys


audit = {"clips": {}, "bvh": {}, "reach": {}, "synthetic_expressions": {}}

for clip_name, f_start, f_end in (("THANK_YOU", 1, 75), ("HELLO", 76, 150)):
    prev_q = {}
    max_ang_vel = {}  # bone -> (deg, frame)
    wrist_pos = {"Left": [], "Right": []}
    mid_tip_pos = {"Left": [], "Right": []}

    hits_head, hits_face, hits_hair, hits_torso, hits_lr = [], [], [], [], []

    for f in range(f_start, f_end + 1):
        scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()

        # Angular velocities
        for bname in ARM_BONES + FINGER_BONES:
            q = rig.pose.bones[bname].rotation_quaternion.copy()
            if bname in prev_q:
                ang = math.degrees(prev_q[bname].rotation_difference(q).angle)
                if ang > max_ang_vel.get(bname, (0.0, 0))[0]:
                    max_ang_vel[bname] = (round(ang, 2), f)
            prev_q[bname] = q

        for s in ("Left", "Right"):
            wrist_pos[s].append(rig.matrix_world @ rig.pose.bones[f"mixamorig:{s}Hand"].head)
            mid_tip_pos[s].append(rig.matrix_world @ rig.pose.bones[f"mixamorig:{s}HandMiddle3"].tail)

        b_verts, _ = eval_world_mesh(body, dg)
        f_verts, f_polys = eval_world_mesh(face_obj, dg)
        h_verts, h_polys = eval_world_mesh(hair_obj, dg)

        bvh_hl = BVHTree.FromPolygons(b_verts, hand_polys_L)
        bvh_hr = BVHTree.FromPolygons(b_verts, hand_polys_R)
        bvh_h = BVHTree.FromPolygons(b_verts, hand_polys_all)
        bvh_head = BVHTree.FromPolygons(b_verts, head_polys)
        bvh_torso = BVHTree.FromPolygons(b_verts, torso_polys)
        bvh_face = BVHTree.FromPolygons(f_verts, f_polys)
        bvh_hair = BVHTree.FromPolygons(h_verts, h_polys)

        if bvh_h.overlap(bvh_head): hits_head.append(f)
        if bvh_h.overlap(bvh_face): hits_face.append(f)
        if bvh_h.overlap(bvh_hair): hits_hair.append(f)
        if bvh_h.overlap(bvh_torso): hits_torso.append(f)
        if bvh_hl.overlap(bvh_hr): hits_lr.append(f)

    # Compute RMS acceleration (mm / frame^2) for wrists & middle fingertips
    def rms_accel_mm(pts):
        acc = []
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            acc.append(((c - 2 * b + a).length * 1000.0) ** 2)
        return round(math.sqrt(sum(acc) / max(len(acc), 1)), 2)

    top_jumps = sorted(max_ang_vel.items(), key=lambda kv: -kv[1][0])[:8]
    audit["clips"][clip_name] = {
        "wrist_rms_accel_mm": {s: rms_accel_mm(wrist_pos[s]) for s in ("Left", "Right")},
        "middle_tip_rms_accel_mm": {s: rms_accel_mm(mid_tip_pos[s]) for s in ("Left", "Right")},
        "top_angular_jumps_deg_per_frame": top_jumps,
    }
    audit["bvh"][clip_name] = {
        "head_hits": hits_head,
        "face_hits": hits_face,
        "hair_hits": hits_hair,
        "torso_hits": hits_torso,
        "left_right_hand_hits": hits_lr,
    }

# Reach check at key frames 20 (THANK_YOU -> mouth/chin) and 95 (HELLO -> left temple/brow)
scene.frame_set(20)
mouth_ref = Vector((0.0, -0.115, 1.577))
l_mid_20 = rig.matrix_world @ rig.pose.bones["mixamorig:LeftHandMiddle3"].tail
r_mid_20 = rig.matrix_world @ rig.pose.bones["mixamorig:RightHandMiddle3"].tail
audit["reach"]["frame_20_THANK_YOU"] = {
    "L_mid_tip_to_mouth_mm": round((l_mid_20 - mouth_ref).length * 1000.0, 1),
    "R_mid_tip_to_mouth_mm": round((r_mid_20 - mouth_ref).length * 1000.0, 1),
}

scene.frame_set(95)
temple_ref = Vector((0.085, -0.110, 1.715))
l_mid_95 = rig.matrix_world @ rig.pose.bones["mixamorig:LeftHandMiddle3"].tail
audit["reach"]["frame_95_HELLO"] = {
    "L_mid_tip_to_temple_mm": round((l_mid_95 - temple_ref).length * 1000.0, 1),
}

# Synthetic expression overlap check (at frame 20)
kbs = face_obj.data.shape_keys.key_blocks
for name in [k.name for k in kbs if k.name != "Basis"]:
    for k in kbs:
        if k.name != "Basis":
            k.value = 1.0 if k.name == name else 0.0
    scene.frame_set(20)
    dg = bpy.context.evaluated_depsgraph_get()
    fv, fp = eval_world_mesh(face_obj, dg)
    bv, _ = eval_world_mesh(body, dg)
    overlap_head = bool(BVHTree.FromPolygons(fv, fp).overlap(BVHTree.FromPolygons(bv, head_polys)))
    audit["synthetic_expressions"][name] = {"head_mesh_overlap": overlap_head}

(OUT_DIR / "motion_audit_before.json").write_text(json.dumps(audit, indent=2))
print(json.dumps(audit, indent=2))
