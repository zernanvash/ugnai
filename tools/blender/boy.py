"""Build a private signing study from the owner's T-pose DAE in Blender 5.1."""
import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

root = Path(__file__).resolve().parents[2]
source = root / "resources/boy_model"
output = root / "output/blender"
output.mkdir(parents=True, exist_ok=True)
motion = json.loads((root / "research/experiments/upper-smooth.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Boy - private motion test"
arm = bpy.data.armatures.new("Boy skeleton")
rig = bpy.data.objects.new("Boy", arm)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")


def bone(name, start, end, parent=None):
    b = arm.edit_bones.new(name)
    b.head, b.tail = start, end
    if parent:
        b.parent = arm.edit_bones[parent]
    return name


bone("hips", (0, 1, 13), (0, 1, 17))
bone("spine", (0, 1, 17), (0, 1, 24.6), "hips")
bone("neck", (0, 1, 24.6), (0, 1, 27), "spine")
bone("head", (0, 1, 27), (0, 1, 36), "neck")
digits = ("thumb", "index", "middle", "ring", "little")
# Centers measured on meshId4 in the source T-pose.
centers = (.30, .74, 1.18, 1.62)
for side, sign in ((".L", 1), (".R", -1)):
    hip, knee, ankle = [(sign*1.65, 1, z) for z in (14, 8, 1)]
    bone("thigh"+side, hip, knee, "hips")
    bone("shin"+side, knee, ankle, "thigh"+side)
    bone("foot"+side, ankle, (sign*1.65, -2, 1), "shin"+side)
    shoulder, elbow, wrist = [(x*sign, 1.05, 24.55) for x in (3.55, 8, 12.5)]
    bone("upper"+side, shoulder, elbow, "spine")
    bone("forearm"+side, elbow, wrist, "upper"+side)
    bone("hand"+side, wrist, (14*sign, 1.05, 24.55), "forearm"+side)
    for i, digit in enumerate(digits):
        if i == 0:
            chain = [(12.95, .56), (13.63, .08), (14.12, -.22), (14.73, -.46)]
        else:
            chain = [(x, centers[i-1]) for x in (14, 14.69, 15.14, 15.65)]
        parent = "hand"+side
        for j, ((x, y), (u, v)) in enumerate(zip(chain, chain[1:])):
            parent = bone(f"{digit}.{j+1}{side}", (x*sign, y, 24.55),
                          (u*sign, v, 24.55), parent)
bpy.ops.object.mode_set(mode="OBJECT")


def blend(a, b, t):
    t = max(0, min(1, t))
    return [(a, 1-t), (b, t)]


def weights(part, position):
    x, y, z = position
    side = ".L" if x > 0 else ".R"
    x = abs(x)
    if part in (1, 3, 6, 8):
        return blend("neck", "head", (z-25.6)/1.5)
    if part == 7:
        return [("foot"+side, 1)]
    if part in (0, 2):
        if z < 3:
            return blend("foot"+side, "shin"+side, (z-1)/1.5)
        if z < 10:
            return blend("shin"+side, "thigh"+side, (z-7)/2)
        return blend("thigh"+side, "hips", (z-11)/3)
    if part == 5:
        if z < 20:
            return blend("hips", "spine", (z-16)/4)
        return blend("spine", "upper"+side, (x-2.6)/2.45)
    if x < 10:
        return blend("upper"+side, "forearm"+side, (x-7.15)/1.7)
    hand = "hand"+side
    if x < 12.9:
        return blend("forearm"+side, hand, (x-11.75)/1.15)
    if y < .02 or (x < 13.9 and y < .43):
        digit, joints = "thumb", (13.15, 13.63, 14.12)
    else:
        digit = digits[1+min(range(4), key=lambda i: abs(centers[i]-y))]
        joints = (14, 14.69, 15.14)
    prev = hand
    for j, joint in enumerate(joints):
        name = f"{digit}.{j+1}{side}"
        if x < joint+.19:
            return blend(prev, name, (x-joint+.19)/.38)
        prev = name
    return [(prev, 1)]


def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = .77
    for suffix, socket in [("albedo", "Base Color"), ("opacity", "Alpha")]:
        path = source / "textures" / f"{name}_{suffix}.jpg"
        if not path.exists():
            continue
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(path))
        tex.image.pack()
        if suffix == "opacity":
            tex.image.colorspace_settings.name = "Non-Color"
        else:
            nodes.active = tex
        mat.node_tree.links.new(tex.outputs["Color"], shader.inputs[socket])
    return mat


materials = {n: material(n) for n in ("Face", "Body", "Cloth")}
# This export uses identity node transforms and one shared index for UVs and positions.
doc = ET.parse(source / "model.dae")
parts = ("Legs", "Face", "Shorts", "Brows", "Arms", "Shirt", "Eyes", "Shoes", "Hair")
for i, geo in enumerate(doc.findall(".//{*}geometry")):
    arrays = geo.findall(".//{*}float_array")
    values = iter(map(float, arrays[0].text.split()))
    vertices = [(x, -z, y) for x, y, z in zip(values, values, values)]
    uv = list(map(float, arrays[-1].text.split()))
    poly = geo.find(".//{*}polylist")
    assert set(poly.find("{*}vcount").text.split()) == {"3"}
    indices = iter(map(int, poly.find("{*}p").text.split()))
    mesh = bpy.data.meshes.new(parts[i])
    mesh.from_pydata(vertices, [], list(zip(indices, indices, indices)))
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        j = 2*loop.vertex_index
        layer.data[loop.index].uv = uv[j:j+2]
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(parts[i], mesh)
    scene.collection.objects.link(obj)
    obj.parent = rig
    name = doc.findall(".//{*}instance_material")[i].get("target")[1:]
    mesh.materials.append(materials[name])
    for j, vertex in enumerate(vertices):
        for group, weight in weights(i, vertex):
            if weight:
                vg = obj.vertex_groups.get(group) or obj.vertex_groups.new(name=group)
                vg.add([j], weight, "REPLACE")
    modifier = obj.modifiers.new("Boy skeleton", "ARMATURE")
    modifier.object = rig
    modifier.use_deform_preserve_volume = True

def direction(a, b):
    return (b-a).normalized()


def animate(side, sign, points, rotations):
    shoulder = arm.bones["upper"+side].head_local
    if points:
        p = points[0]
        # Approximate shoulder-relative scale and leave space for the oversized head.
        target = Vector((p.x*.021, p.y*.017, 25.7+(p.z-60)*.026))
    else:
        target = Vector((sign*4.35, -.25, 15.85))
    ray = target-shoulder
    length = min(ray.length, 8.92)
    axis = ray.normalized()
    pole = Vector((sign*.85, .45, -1)) if points else Vector((sign, 1, 0))
    pole = (pole-axis*axis.dot(pole)).normalized()
    along = (4.45**2 - 4.5**2 + length**2)/(2*length)
    elbow = shoulder+axis*along+pole*math.sqrt(max(0, 4.45**2-along**2))
    wrist = shoulder+axis*length
    rest = Vector((sign, 0, 0))
    upper = rest.rotation_difference(direction(shoulder, elbow))
    fore = (upper @ rest).rotation_difference(direction(elbow, wrist)) @ upper
    rotations["upper"+side] = upper
    rotations["forearm"+side] = fore
    if not points:
        return wrist
    forward = direction(points[0], points[9])
    across = direction(points[5], points[17])
    normal = forward.cross(across).normalized()
    palm = Matrix((forward*sign, normal.cross(forward), normal*sign)).transposed().to_quaternion()
    rotations["forearm"+side] = forward.rotation_difference(direction(elbow, wrist)) @ palm
    rotations["hand"+side] = palm
    for i, digit in enumerate(digits):
        for j in range(3):
            k = 1+4*i+j
            name = f"{digit}.{j+1}{side}"
            bone = arm.bones[name]
            axis = direction(bone.head_local, bone.tail_local)
            local = palm.inverted() @ direction(points[k], points[k+1])
            rotations[name] = palm @ axis.rotation_difference(local)
    return wrist


scene.frame_end = 150
scene.render.fps = 24
scene["scope"] = "Private study. Timing and depth estimated. HELLO right arm at rest. Static face."
for clip, start in (("THANK_YOU", 1), ("HELLO", 76)):
    scene.timeline_markers.new(clip, frame=start)
    data = motion[clip]
    for index, row in enumerate(data["pose"]):
        rotations = {}
        targets = {}
        pose = list(map(Vector, row))
        tilt = math.atan2(pose[7].z-pose[8].z, pose[7].x-pose[8].x)
        rotations["head"] = Quaternion((0, 1, 0), -tilt*.55)
        for side, sign in (("L", 1), ("R", -1)):
            points = list(map(Vector, data[side][index])) if side in data else []
            targets[side] = animate("."+side, sign, points, rotations)
        for b in rig.pose.bones:
            if b.name not in rotations:
                q = Quaternion()
            else:
                parent = rotations.get(b.parent.name, Quaternion())
                basis = b.bone.matrix_local.to_quaternion()
                q = basis.inverted() @ parent.inverted() @ rotations[b.name] @ basis
            if q.dot(b.rotation_quaternion) < 0:
                q.negate()
            b.rotation_quaternion = q
            if b.name.startswith(("head", "upper", "forearm", "hand", *digits)):
                b.keyframe_insert("rotation_quaternion", frame=start+index)
        scene.frame_set(start+index)
        for side, wrist in targets.items():
            assert (rig.pose.bones["hand."+side].head - wrist).length < .001
            if side in data:
                pts = list(map(Vector, data[side][index]))
                for i, digit in enumerate(digits):
                    for j in range(3):
                        k = 1+4*i+j
                        b = rig.pose.bones[f"{digit}.{j+1}.{side}"]
                        assert b.vector.normalized().dot(direction(pts[k], pts[k+1])) > .9999
rig.animation_data.action.name = "Boy - THANK YOU then HELLO"
scene.world = bpy.data.worlds.new("Daylight")
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.85, .93, .91, 1)
bpy.ops.object.light_add(type="AREA", location=(-12, -18, 45))
light = bpy.context.object
light.data.energy = 3500
light.data.shape = "DISK"
light.data.size = 18
light.rotation_euler = (Vector((0, 0, 26))-light.location).to_track_quat("-Z", "Y").to_euler()
bpy.ops.object.camera_add(location=(0, -65, 26), rotation=(math.pi/2, 0, 0))
scene.camera = bpy.context.object
scene.camera.data.type = "ORTHO"
scene.camera.data.ortho_scale = 26
scene.render.engine = "CYCLES"
scene.cycles.samples = 3
scene.cycles.max_bounces = 2
scene.render.resolution_x = scene.render.resolution_y = 820
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = rig
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        v = area.spaces.active
        v.overlay.show_overlays = False
        v.shading.type = "SOLID"
        v.shading.color_type = "TEXTURE"
        v.region_3d.view_perspective = "CAMERA"
        v.region_3d.view_camera_zoom = 5
scene.frame_set(20)
scene.render.filepath = "//boy-frames/"
bpy.ops.wm.save_as_mainfile(filepath=str(output/"UGNAI-Boy.blend"))
for frame in (20, 95):
    scene.frame_set(frame)
    scene.render.filepath = str(output/f"boy-{frame}.png")
    bpy.ops.render.render(write_still=True)
