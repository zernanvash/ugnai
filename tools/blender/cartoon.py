"""Run in background Blender after replay_hands.py -- --upper."""
from pathlib import Path
import bpy

assert bpy.app.background
out = Path(__file__).resolve().parents[2] / "output/blender"


def paint(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    dot = nodes.new("ShaderNodeVectorMath")
    dot.operation = "DOT_PRODUCT"
    dot.inputs[1].default_value = (-.35, -.75, .55)
    link(nodes.new("ShaderNodeNewGeometry").outputs["Normal"], dot.inputs[0])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    low, high = ramp.color_ramp.elements
    low.color = (*(c*.59 for c in rgb), 1)
    high.position = .31
    high.color = (*rgb, 1)
    link(dot.outputs["Value"], ramp.inputs[0])
    em = nodes.new("ShaderNodeEmission")
    link(ramp.outputs[0], em.inputs[0])
    link(em.outputs[0], nodes.get("Material Output").inputs[0])
    return mat


def portrait(rig, aya, skin, ink, white):
    # Bone Y follows the head axis and Z points towards the viewer.
    root = bpy.data.objects.new(rig.name + " face", None)
    bpy.context.scene.collection.objects.link(root)
    root.parent = rig
    root.parent_type = "BONE"
    root.parent_bone = "head"
    root.location.y = -64
    root.scale = (1.18, 1.18/2.2, 1.18)

    def oval(name, xyz, size, mat, angle=0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20)
        obj = bpy.context.object
        obj.name = name
        obj.parent = root
        obj.location = xyz
        obj.scale = size
        obj.rotation_euler.z = angle
        obj.data.materials.append(mat)
        for p in obj.data.polygons:
            p.use_smooth = True

    oval("Face", (0, 0, 0), (92, 111, 89), skin)
    oval("Hair", (0, 42, -19), (101, 91, 98), ink)
    if aya:
        oval("Bun", (6, 134, -35), (59, 56, 56), ink)
    for side in (-1, 1):
        oval("Ear", (side*89, -8, 1), (17, 25, 16), skin)
        oval("Eye", (side*34, 2, 82), (20, 26, 9), white)
        oval("Pupil", (side*32, 1, 90), (10, 17, 4), ink)
        oval("Glint", (side*32-3, 9, 94), (3, 4, 2), white)
        oval("Brow", (side*34, 38, 77), (24, 5 if aya else 7, 6), ink, .10*side)
        oval("Fringe", (side*51, 84, 49), (54, 27, 35), ink, -side*(.63 if aya else .35))
    if not aya:
        oval("Quiff", (-12, 104, 57), (73, 36, 41), ink, .32)
        oval("Curl", (52, 109, 33), (40, 27, 32), ink, -.5)
    oval("Nose", (0, -19, 87), (8, 8, 8), skin)
    for i in range(-5, 6):
        oval("Smile", (5*i, -50+.38*i*i, 81+.02*i*i), (5, 3, 4), ink)


for clip in ("THANK_YOU", "HELLO"):
    bpy.ops.wm.open_mainfile(filepath=str(out / (clip+"_UPPER.blend")))
    scene = bpy.context.scene
    scene.name = clip + " - private cartoon study"
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 1200, 850
    scene.render.resolution_percentage = 100
    scene.cycles.samples = 8
    scene.cycles.use_denoising = False
    scene.world = bpy.data.worlds.new("Mint")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (.76, .87, .79, 1)
    ink = paint("Plum", (.028,.009,.024))
    white = paint("Ivory", (1,.94,.82))
    for obj in list(scene.objects):
        if obj.type == "FONT" or (obj.type == "MESH" and not obj.parent):
            bpy.data.objects.remove(obj, do_unlink=True)
    rigs = [o for o in scene.objects if o.type == "ARMATURE"]
    for rig in rigs:
        aya = rig.name.startswith("Aya")
        rig.location.x = 360 if aya else -360
        skin = paint("Skin", (.89,.35,.115) if aya else (.8,.285,.084))
        shirt = paint("Tee", (.018,.23,.225) if aya else (.035,.16,.075))
        for obj in rig.children:
            bone = obj.parent_bone
            if bone == "head":
                obj.hide_render = obj.hide_viewport = True
            else:
                obj.active_material = shirt if bone in ("torso","shoulders") else skin
                if bone == "torso":
                    obj.location.y += 1
                    obj.scale.y *= 1.03
                    for vertex in obj.data.vertices:
                        vertex.co.x *= 1 + .48*(vertex.co.y/64)**2
                if bone == "shoulders":
                    obj.scale.x *= 1.35
                if bone.startswith("upper"):
                    sleeve = obj.copy()
                    sleeve.data = obj.data.copy()
                    scene.collection.objects.link(sleeve)
                    sleeve.active_material = shirt
                    sleeve.location.y = -84
                    sleeve.scale = (1.26, .46, 1.26)
        portrait(rig, aya, skin, ink, white)
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            v = area.spaces.active
            v.overlay.show_overlays = False
            v.shading.type = "SOLID"
            v.shading.color_type = "MATERIAL"
            v.shading.light = "FLAT"
            v.region_3d.view_perspective = "CAMERA"
            v.region_3d.view_camera_zoom = 8
    # Fit one static camera to both presenters throughout the clip.
    from mathutils import Vector
    points = []
    meshes = [o for o in scene.objects if o.type == "MESH" and not o.hide_render]
    for frame in range(1, 76):
        scene.frame_set(frame)
        for obj in meshes:
            points.extend(obj.matrix_world @ Vector(c) for c in obj.bound_box)
    width = 0
    for axis, ratio in ((0, 1), (2, 1200/850)):
        coords = [v[axis] for v in points]
        scene.camera.location[axis] = (min(coords)+max(coords))/2
        width = max(width, (max(coords)-min(coords))*ratio)
    scene.camera.data.ortho_scale = width*1.04
    scene.frame_set(20)
    target = out / (clip+"_CARTOON")
    scene.render.filepath = str(target)+".png"
    bpy.ops.wm.save_as_mainfile(filepath=str(target)+".blend")
    bpy.ops.render.render(write_still=True)
