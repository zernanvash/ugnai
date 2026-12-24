"""Diagnostic pose bones driven by endpoints. Length changes remain visible."""

import bpy
from mathutils import Matrix, Vector


def segments(row):
    p = [Vector(v) for v in row]
    center = (p[11] + p[12]) / 2
    ears = (p[7] + p[8]) / 2
    up = (p[7] - p[8]).cross(ears - p[0]).normalized()
    if up.z < 0:
        up.negate()
    return {
        "torso": (center - Vector((0, 0, 435)), center),
        "shoulders": (p[12], p[11]),
        "neck": (center, ears - up * 55),
        "head": (ears - up * 110, ears + up * 110),
        "upper.L": (p[11], p[13]), "upper.R": (p[12], p[14]),
        "forearm.L": (p[13], p[15]), "forearm.R": (p[14], p[16]),
    }


def build(rig, row, skin, shirt):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name in segments(row):
        bone = rig.data.edit_bones.new(name)
        bone.head, bone.tail = (0, 0, 0), (0, 100, 0)
    bpy.ops.object.mode_set(mode="OBJECT")
    # Ellipsoid proxies, centered in normalized bone coordinates.
    for name in segments(row):
        width, depth, length = {
            "torso": (195, 94, 64), "head": (85, 94, 55),
            "neck": (46, 45, 72), "shoulders": (59, 65, 62),
            "upper": (51, 51, 61), "forearm": (38, 38, 58),
        }[name.split(".")[0]]
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14)
        obj = bpy.context.object
        obj.name = rig.name + " " + name
        for vert in obj.data.vertices:
            x, y, z = vert.co
            taper = 1 - 0.24*y if name.startswith("forearm") else 1
            vert.co = (x*width*taper, y*length, z*depth*taper)
        for poly in obj.data.polygons:
            poly.use_smooth = True
        cloth = name in ("torso", "shoulders") or name.startswith("upper")
        obj.data.materials.append(shirt if cloth else skin)
        obj.parent = rig
        obj.parent_type = "BONE"
        obj.parent_bone = name
        obj.location = (0, -50, 0)


def animate(rig, rows):
    for frame, row in enumerate(rows, 1):
        for name, (start, end) in segments(row).items():
            bone = rig.pose.bones[name]
            bone.rotation_mode = "QUATERNION"
            direction = end - start
            # Keep the torso's wide axis horizontal and avoid singularities
            # on forearms pointing straight toward the camera.
            reference = Vector((1, 0, 0)) if name in ("torso", "head") else Vector((0, 0, 1))
            y = direction.normalized()
            z = reference.cross(y).normalized()
            if z.length < 0.9:
                raise ValueError("Ambiguous pose basis")
            rotation = Matrix((y.cross(z), y, z)).transposed().to_quaternion()
            if rotation.dot(bone.rotation_quaternion) < 0:
                rotation.negate()
            bone.location = start
            bone.rotation_quaternion = rotation
            bone.scale = (1, direction.length / 100, 1)
            for prop in ("location", "rotation_quaternion", "scale"):
                bone.keyframe_insert(prop, frame=frame)


def validate(rig, row):
    for name, (start, end) in segments(row).items():
        bone = rig.pose.bones[name]
        assert (bone.head-start).length < 0.01, name
        assert (bone.tail-end).length < 0.01, name
