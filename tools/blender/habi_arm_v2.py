"""Run in Blender 5.1 background mode with the original UGNAI-Habi.blend open."""
from pathlib import Path
from math import radians
import bpy
from mathutils import Quaternion

base = Path(bpy.data.filepath)
assert base.name == "UGNAI-Habi.blend"
root = Path(__file__).resolve().parents[2]
body = bpy.data.objects["Habi_Body"]
rig = body.find_armature()
rings = {}
for side in ("Left", "Right"):
    prefix = "mixamorig:" + side
    arm, fore, roll = [rig.data.bones[prefix + suffix] for suffix in ("Arm", "ForeArm", "ForeArmRoll")]
    elbow = fore.head_local
    axis = (roll.tail_local - elbow).normalized()
    # Match complete cross sections from build_habi_avatar.py by axial distance.
    for t in (-.22, -.08, 0, .12, .28, .45, .62, .80):
        direction = axis if t >= 0 else (elbow - arm.head_local).normalized()
        offset = t * ((roll.tail_local - elbow).length if t >= 0 else arm.length)
        indices = [v.index for v in body.data.vertices if (v.co - elbow).length < .23
                   and abs((v.co - elbow).dot(direction) - offset) < .004]
        assert len(indices) == 20, (side, t, len(indices))
        rings[side, t] = indices


def measure(label):
    # Compare rest and posed section areas using the actual skinned vertices.
    def area(indices):
        verts = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices
        points = [verts[i].co.copy() for i in indices]
        return sum((a.cross(b) for a, b in zip(points, points[1:] + points[:1])), points[0]*0).length / 2

    for side in ("Left", "Right"):
        fore, roll = [rig.pose.bones["mixamorig:" + side + name] for name in ("ForeArm", "ForeArmRoll")]
        fore.rotation_mode = roll.rotation_mode = "QUATERNION"
        stations = [rings[side, t] for t in (0, .45)]
        neutral = [area(ids) for ids in stations]
        for angle in (90, 120, 145):
            fore.rotation_quaternion = Quaternion((1, 0, 0), radians(angle))
            roll.rotation_quaternion = Quaternion((0, 1, 0), radians(58))
            bpy.context.view_layer.update()
            ratios = [round(area(ids) / ref, 3) for ids, ref in zip(stations, neutral)]
            print("SECTION", label, side, angle, ratios)
        fore.rotation_quaternion = roll.rotation_quaternion = Quaternion()
        bpy.context.view_layer.update()


measure("original")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bones = rig.data.edit_bones
pairs = []
for side in ("Left", "Right"):
    prefix = "mixamorig:" + side
    for source, helper in (("ForeArm", "ElbowVolume"), ("ForeArmRoll", "TwistMid")):
        src = bones[prefix + source]
        dst = bones.new(prefix + helper)
        dst.parent = src.parent
        dst.head, dst.tail, dst.roll = src.head, src.head.lerp(src.tail, .42), src.roll
        pairs.append((prefix + source, prefix + helper))
bpy.ops.object.mode_set(mode="OBJECT")
for source, helper in pairs:
    c = rig.pose.bones[helper].constraints.new("COPY_ROTATION")
    c.target, c.subtarget = rig, source
    c.owner_space = c.target_space = "LOCAL"
    c.influence = .5
    body.vertex_groups.new(name=helper)

# Keep the original hand, wrist, sleeve and finger weights.
weights = {
    -.22: {"Arm": 1},
    -.08: {"Arm": .75, "ElbowVolume": .25},
    0: {"Arm": .1, "ElbowVolume": .8, "ForeArm": .1},
    .12: {"ElbowVolume": .2, "ForeArm": .8},
    .28: {"ForeArm": .65, "TwistMid": .35},
    .45: {"ForeArm": .15, "TwistMid": .85},
    .62: {"TwistMid": .55, "ForeArmRoll": .45},
    .80: {"ForeArmRoll": 1},
}
for (side, station), ids in rings.items():
    for group in body.vertex_groups:
        group.remove(ids)
    for suffix, value in weights[station].items():
        body.vertex_groups["mixamorig:" + side + suffix].add(ids, value, "REPLACE")
bpy.context.view_layer.update()
measure("prototype")
bpy.ops.wm.save_as_mainfile(filepath=str(base.with_stem("UGNAI-Habi-v2")))
bpy.ops.export_scene.gltf(filepath=str(root / "apps/web/public/lab/UGNAI-Habi-v2.glb"),
                          export_format="GLB", export_morph=True, export_morph_normal=False,
                          export_skins=True, export_animations=False)


