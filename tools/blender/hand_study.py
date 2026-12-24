"""Build a standalone technical motion study using Blender 5.1 in background mode."""

from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Use blender --background --factory-startup --python hand_study.py")

out = Path(__file__).resolve().parents[2] / "output" / "blender"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "UGN.AI - Hand study 01"
scene.frame_end = 144
scene.render.fps = 24
scene.render.resolution_x = 1440
scene.render.resolution_y = 810
scene.render.resolution_percentage = 100
scene.render.engine = "CYCLES"
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("Studio")
scene.world.color = (0.28, 0.33, 0.36)


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = 0.8
    return mat


ink = material("Ink", (0.012, 0.047, 0.052))
ivory = material("Ivory", (0.92, 0.94, 0.80))
mint = material("Jade", (0.20, 0.78, 0.52))
gold = material("Marigold", (1.0, 0.55, 0.13))
skin_a = material("Clay A", (0.73, 0.36, 0.19))
skin_b = material("Clay B", (0.92, 0.53, 0.29))


def label(text, x, z, size, mat):
    bpy.ops.object.text_add(location=(x, 0.35, z), rotation=(pi / 2, 0, 0))
    font = bpy.context.object.data
    font.body = text
    font.align_x = "CENTER"
    font.size = size
    font.materials.append(mat)


def segment(rig, bone, profile, mat):
    # Elliptical rings along the local bone axis, dimensions in millimetres.
    verts, faces = [], []
    sides = 16
    for row, (height, width, depth) in enumerate(profile):
        for i in range(sides):
            angle = 2 * pi * i / sides
            verts.append((width * cos(angle), height, depth * sin(angle)))
            if row:
                a = row * sides + i
                b = row * sides + (i + 1) % sides
                faces.append((a - sides, a, b, b - sides))
    faces.extend([tuple(range(sides)), tuple(reversed(range(len(verts)-sides, len(verts))))])
    mesh = bpy.data.meshes.new(bone)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(bone, mesh)
    scene.collection.objects.link(obj)
    obj.parent = rig
    obj.parent_type = "BONE"
    obj.parent_bone = bone
    obj.location.y = -rig.data.bones[bone].length


digits = [
    ("thumb", 26, 25, 44, (31, 24, 19), 10),
    ("index", 29, 91, 6, (40, 25, 19), 9),
    ("middle", 9, 95, 1, (44, 29, 20), 9),
    ("ring", -11, 91, -4, (41, 26, 19), 8.6),
    ("little", -30, 83, -11, (32, 19, 16), 7.6),
]


def hands(name, x, scale, skin, accent):
    data = bpy.data.armatures.new(name)
    rig = bpy.data.objects.new(name, data)
    scene.collection.objects.link(rig)
    rig.location = (x, 0, -78)
    rig.scale = (scale,) * 3
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    shapes = []
    for side, sign in (("R", 1), ("L", -1)):
        origin = Vector((-sign * 100, 0, 0))
        wrist = data.edit_bones.new("wrist." + side)
        wrist.head, wrist.tail = origin, origin + Vector((0, 0, 90))
        wrist.align_roll(Vector((0, 1, 0)))
        shapes.append((wrist.name, [(-12, 24, 14), (4, 28, 16), (42, 41, 17),
                                    (76, 41, 13), (92, 32, 10), (97, 11, 6)], skin))
        shapes.append((wrist.name, [(-18, 25, 16), (-16, 27, 18), (-6, 27, 18),
                                    (-4, 25, 16)], accent))
        for digit, dx, z, angle, lengths, radius in digits:
            parent = wrist
            head = origin + Vector((sign * dx, -9 if digit == "thumb" else 0, z))
            axis = Vector((sign * sin(radians(angle)), 0, cos(radians(angle))))
            for i, length in enumerate(lengths):
                bone = data.edit_bones.new(f"{digit}.{i + 1}.{side}")
                bone.head, bone.tail = head, head + axis * length
                bone.parent = parent
                bone.use_connect = i > 0
                bone.align_roll(Vector((0, 1, 0)))
                r = radius * (1 - 0.09 * i)
                profile = [(-0.65*r, 0.4*r, 0.4*r), (0, r, r),
                           (length-3, 0.92*r, 0.9*r), (length+1, 0.76*r, 0.7*r),
                           (length+4, 0.28*r, 0.25*r)]
                shapes.append((bone.name, profile, skin))
                head, parent = bone.tail.copy(), bone
    bpy.ops.object.mode_set(mode="OBJECT")
    for shape in shapes:
        segment(rig, *shape)
    for bone in rig.pose.bones:
        bone.rotation_mode = "XYZ"
    return rig


a = hands("Habi - test", -195, 1, skin_a, mint)
b = hands("Aya - test", 195, 0.93, skin_b, gold)
for frame, curl, turn, thumb in [(1,0,0,0), (30,0.8,0,0), (52,0,0,0),
                                 (75,0,0,1), (96,0,0,0), (120,0,1,0), (145,0,0,0)]:
    for bone in a.pose.bones:
        sign = 1 if bone.name.endswith(".R") else -1
        if bone.name.startswith("wrist"):
            bone.rotation_euler = (0, sign * turn * radians(40), 0)
        else:
            joint = int(bone.name.split(".")[1]) - 1
            if bone.name.startswith("thumb"):
                bone.rotation_euler = (-thumb * radians((42, 25, 18)[joint]), 0,
                                       sign * thumb * radians(46 if joint == 0 else 0))
            else:
                bone.rotation_euler = (-curl * radians((48, 68, 35)[joint]), 0, 0)
        bone.keyframe_insert("rotation_euler", frame=frame)

action = a.animation_data.action
action.name = "Neutral articulation - shared"
b.animation_data_create()
b.animation_data.action = action
b.animation_data.action_slot = a.animation_data.action_slot
for frame, title in [(1, "Rest"), (30, "Flexion"), (75, "Thumb sweep"), (120, "Wrist turn")]:
    scene.timeline_markers.new(title, frame=frame)

bpy.ops.mesh.primitive_plane_add(size=2000, location=(0, 90, 0), rotation=(pi/2, 0, 0))
bpy.context.object.data.materials.append(ink)
label("UGN.AI    /    MOTION LAB                                          STUDY    01", 0, 182, 18, ivory)
label("HABI     /     A", -195, -138, 21, mint)
label("AYA     /     B", 195, -138, 21, gold)
label("SHARED HAND RIG      /      NEUTRAL MOTION ONLY      /      NO FSL CONTENT", 0, -190, 12, ivory)
for position, power in [((-260,-430,340), 3200000), ((310,-320,60), 1600000)]:
    bpy.ops.object.light_add(type="AREA", location=position)
    lamp = bpy.context.object
    lamp.rotation_euler = (-lamp.location).to_track_quat("-Z", "Y").to_euler()
    lamp.data.energy, lamp.data.shape, lamp.data.size = power, "DISK", 390
bpy.ops.object.camera_add(location=(0, -1200, 0), rotation=(pi/2, 0, 0))
scene.camera = bpy.context.object
scene.camera.data.type = "ORTHO"
scene.camera.data.ortho_scale = 840
scene.camera.data.clip_end = 3000
scene.unit_settings.scale_length = 0.001

assert len(a.pose.bones) == len(b.pose.bones) == 32
for frame, name in [(30, "index.2.R"), (75, "thumb.1.L"), (120, "wrist.R")]:
    scene.frame_set(frame)
    assert abs(a.pose.bones[name].rotation_euler.to_quaternion().angle) > 0.3
    for bone in a.pose.bones:
        assert bone.matrix_basis == b.pose.bones[bone.name].matrix_basis
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active
            view.clip_end = 4000
            view.region_3d.view_perspective = "CAMERA"
            view.shading.color_type = "MATERIAL"
            view.overlay.show_overlays = False
scene.render.filepath = str(out / "hand-study.png")
bpy.ops.wm.save_as_mainfile(filepath=str(out / "hand-study.blend"))
bpy.ops.render.render(write_still=True)
