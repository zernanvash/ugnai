"""Retarget private research samples to the hand study. Run in Blender background."""

import json
import sys
from math import degrees
from pathlib import Path
from statistics import median

import bpy
from mathutils import Matrix, Vector

if not bpy.app.background:
    raise RuntimeError("Use Blender background mode to protect the open scene")

root = Path(__file__).resolve().parents[2]
output = root / "output" / "blender"
sys.path.insert(0, str(Path(__file__).parent))
import upper_body

prefix = "upper-" if "--upper" in sys.argv else ""
folder = root / "research/experiments"
trials = json.loads((folder / (prefix+"hands.json")).read_text())
filtered = json.loads((folder / (prefix+"smooth.json")).read_text())
digits = ("thumb", "index", "middle", "ring", "little")


def orient(bone, target, frame):
    rest = bone.bone.matrix_local.to_quaternion()
    if bone.parent:
        rest = bone.parent.bone.matrix_local.to_quaternion().inverted() @ rest
    rotation = rest.inverted() @ target
    bone.rotation_mode = "QUATERNION"
    if rotation.dot(bone.rotation_quaternion) < 0:
        rotation.negate()
    bone.rotation_quaternion = rotation
    bone.keyframe_insert("rotation_quaternion", frame=frame)


def transfer(rig, side, points, frame):
    points = [Vector(p) for p in points]
    wrist = rig.pose.bones["wrist." + side]
    along = (points[9] - points[0]).normalized()
    # In this rig local X points toward world -X at rest (Y up, Z back).
    across = (points[5] - points[17]) * (-1 if side == "R" else 1)
    normal = across.cross(along).normalized()
    if normal.length < 0.99:
        raise ValueError("Degenerate palm basis")
    basis = Matrix((along.cross(normal), along, normal)).transposed().to_quaternion()
    orient(wrist, basis, frame)
    wrist.location = wrist.bone.matrix_local.inverted() @ points[0]
    wrist.keyframe_insert("location", frame=frame)
    for i, digit in enumerate(digits):
        parent = basis
        for joint in range(3):
            bone = rig.pose.bones[f"{digit}.{joint+1}.{side}"]
            k = 1 + 4*i + joint
            direction = parent.inverted() @ (points[k+1] - points[k])
            if direction.length < 0.001:
                raise ValueError("Degenerate finger segment")
            local = Vector((0, 1, 0)).rotation_difference(direction)
            orient(bone, local, frame)
            parent = parent @ local


def replay(label, hands, save=False):
    pose = hands.get("pose")
    hands = {k: v for k, v in hands.items() if k != "pose"}
    bpy.ops.wm.open_mainfile(filepath=str(output / "hand-study.blend"))
    scene = bpy.context.scene
    scene.name = "UGN.AI - " + label + " - Research"
    scene.frame_end = 75
    scene.timeline_markers.clear()
    scene["source"] = "Columna & Cardano, Transactional FSL, doi:10.17632/jdyrr7cm4z.2, CC BY 4.0"
    scene["scope"] = "Hand-only retarget. Experimental 24 fps. Unverified FSL."
    a, b = sorted((o for o in scene.objects if o.type == "ARMATURE"), key=lambda o: o.location.x)
    reach = max(abs(p[2]) for hand in hands.values() for frame in hand for p in frame)
    width = 2900 if pose else max(520, (reach + 120) * 32/9)
    if pose:
        scene["scope"] = "Upper body proxies. Estimated depth and timing. No facial animation."
        scene.camera.data.clip_end = 5000
    scene.camera.data.ortho_scale = width
    for rig, sign in ((a, -1), (b, 1)):
        rig.animation_data_clear()
        rig.location = (sign * width / 4, 0, 0)
        for bone in rig.pose.bones:
            bone.rotation_mode = "QUATERNION"
    for obj in scene.objects:
        if obj.parent in (a, b) and obj.parent_bone[-1] not in hands:
            obj.hide_render = obj.hide_viewport = True
        if obj.type == "FONT":
            obj.location.z *= width / 840
            obj.location.x *= width / 780
            obj.data.size *= width / 840
            if "SHARED" in obj.data.body:
                obj.data.body = "HAND TRACKS ONLY     /     UNVERIFIED     /     TIMING ASSUMED"
            elif "STUDY" in obj.data.body:
                obj.data.body = "UGN.AI    /    RESEARCH                  " + label.replace("_", " ")
    if pose:
        for rig, skin, color in ((a, "Clay A", (0.035, 0.31, 0.22)), (b, "Clay B", (0.04, 0.37, 0.4))):
            shirt = bpy.data.materials.new("Shirt")
            shirt.diffuse_color = (*color, 1)
            shirt.use_nodes = True
            shirt.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*color, 1)
            upper_body.build(rig, pose[0], bpy.data.materials[skin], shirt)
        upper_body.animate(a, pose)
        for obj in scene.objects:
            if obj.type == "FONT":
                if "HAND TRACKS" in obj.data.body:
                    obj.data.body = "ESTIMATED DEPTH     /     NO FACIAL ANIMATION     /     UNVERIFIED"
                    obj.location.z = -745
                elif obj.location.z < 0:
                    obj.location.z = -660
            elif obj.type == "MESH" and not obj.parent:
                obj.scale *= 2
                obj.location.y = 500
    for side, frames in hands.items():
        for frame, points in enumerate(frames, 1):
            transfer(a, side, points, frame)
    a.animation_data.action.name = label + " - shared hand motion"
    b.animation_data_create()
    b.animation_data.action = a.animation_data.action
    b.animation_data.action_slot = a.animation_data.action_slot
    meshes = [o for o in scene.objects if o.parent in (a, b) and not o.hide_render]
    data = []
    for obj in meshes:
        mesh = obj.data
        mesh.calc_loop_triangles()
        data.append(dict(rig=int(obj.parent == b), color=list(mesh.materials[0].diffuse_color[:3]),
                         vertices=[v for point in mesh.vertices for v in point.co],
                         indices=[v for tri in mesh.loop_triangles for v in tri.vertices], frames=[]))
    angles, tips = [], []
    for frame in range(1, 76):
        scene.frame_set(frame)
        for rig in (a, b):
            if pose:
                upper_body.validate(rig, pose[frame-1])
            for side, frames in hands.items():
                points = [Vector(p) for p in frames[frame-1]]
                assert (rig.pose.bones["wrist."+side].head - points[0]).length < 0.01
                for i, digit in enumerate(digits):
                    for joint in range(3):
                        bone = rig.pose.bones[f"{digit}.{joint+1}.{side}"]
                        k = 1 + 4*i + joint
                        angles.append(degrees((bone.tail-bone.head).angle(points[k+1]-points[k])))
                    tips.append((bone.tail - points[k+1]).length)
        for obj, item in zip(meshes, data):
            local = obj.matrix_world.copy()
            local.translation -= obj.parent.location
            item["frames"].append([round(v, 6) for row in local for v in row])
    print(label, "max direction error (deg)", max(angles), "median/max tip offset (rig units)",
          median(tips), max(tips), flush=True)
    assert max(angles) < 0.1, (angles.index(max(angles)), angles[:15])
    scene.frame_set(1)
    if save:
        bpy.ops.wm.save_as_mainfile(filepath=str(output / (label + ".blend")))
    if pose:
        hands["pose"] = pose
    return dict(hands=hands, meshes=data)


result = {}
for label, hands in filtered.items():
    trial = replay(label + ("_UPPER" if prefix else "_SMOOTH"), hands, save=True)
    raw = replay(label, trials[label])
    trial["raw"] = raw["hands"]
    for mesh, original in zip(trial["meshes"], raw["meshes"], strict=True):
        assert mesh["rig"] == original["rig"] and mesh["vertices"] == original["vertices"]
        mesh["raw"] = original["frames"]
    result[label] = trial
(folder / (prefix+"rigs.json")).write_text(json.dumps(result, separators=(",", ":")))
