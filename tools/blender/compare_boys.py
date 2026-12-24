"""Compare the supplied FBX rig with UGNAI-Boy.blend in background Blender 5.1."""
import json
from math import atan2, pi, sqrt
from pathlib import Path

import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Matrix, Quaternion, Vector

if not bpy.app.background:
    raise RuntimeError("Use background Blender")
root = Path(__file__).resolve().parents[2]
out = root / "output/blender"
tracks = json.loads((root / "research/experiments/upper-smooth.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(root / "resources/mesh_base_model/Low Poly Boy.fbx"))
scene = bpy.context.scene
scene.name = "Rig comparison"
rig = bpy.data.objects["Armature"]
mesh = bpy.data.objects["Base Mesh"]
assert mesh.find_armature() == rig and len(rig.data.bones) == 52
rig.animation_data.action.use_fake_user = True
rig.animation_data_clear()
rig.matrix_world = Matrix.Identity(4)
for b in rig.pose.bones:
    b.matrix_basis = Matrix.Identity(4)
    b.rotation_mode = "QUATERNION"
mesh.modifiers[0].use_deform_preserve_volume = True
for name, color in (("Clay", (.65,.33,.19)), ("Jade", (.015,.23,.22)), ("Slate", (.03,.05,.09))):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (*color, 1)
    mesh.data.materials.append(mat)
for face in mesh.data.polygons:
    x, y, z = face.center
    face.material_index = 2 if z < .58 else int(z < .946 and abs(x) < .282)

bones = rig.data.bones
digits = ("HandThumb", "HandIndex", "HandMiddle", "LeftHandRing", "HandPinky")


def axis(name):
    bone = bones[name]
    return (bone.tail_local-bone.head_local).normalized()


def basis(forward, across):
    f = forward.normalized()
    n = f.cross(across).normalized()
    return Matrix((f, n.cross(f), n)).transposed().to_quaternion()


def solve(side, pts, rotations, label):
    suffix = "."+side.lower()
    sign = 1 if side == "L" else -1
    upper, fore, hand = [n+suffix for n in ("Arm", "ForeArm", "Hand")]
    shoulder = bones[upper].head_local
    a = bones[upper].length
    b = bones[fore].length
    if pts:
        x, y, z = pts[0]
        # Scale depth to the short arm reach and compensate for the large head.
        target = Vector((x*.00096, y*.00043-.126, .82+z*.00082))
        if label == "HELLO":
            target += Vector((.155, -.147, .025))
    else:
        target = Vector((sign*.198, -.055, .565))
    ray = target-shoulder
    d = min(ray.length, a+b-.001)
    f = ray.normalized()
    pole = Vector((sign*.85, .45, -1)) if pts else Vector((sign, 1, 0))
    bend = (pole-f*pole.dot(f)).normalized()
    u = (a*a-b*b+d*d)/(2*d)
    elbow = shoulder+f*u+bend*sqrt(max(0, a*a-u*u))
    wrist = shoulder+f*d
    rotations[upper] = axis(upper).rotation_difference((elbow-shoulder).normalized())
    fore_dir = (wrist-elbow).normalized()
    if not pts:
        rotations[fore] = axis(fore).rotation_difference(fore_dir)
        return wrist
    rest = basis(bones["HandMiddle.1"+suffix].head_local-bones[hand].head_local,
                 bones["HandPinky.1"+suffix].head_local-bones["HandIndex.1"+suffix].head_local)
    palm = basis(pts[9]-pts[0], pts[17]-pts[5]) @ rest.inverted()
    rotations[hand] = palm
    rotations[fore] = (palm @ axis(fore)).rotation_difference(fore_dir) @ palm
    for i, digit in enumerate(digits):
        for j in range(3):
            k = 1+4*i+j
            name = f"{digit}.{j+1}{suffix}"
            local = palm.inverted() @ (pts[k+1]-pts[k]).normalized()
            rotations[name] = palm @ axis(name).rotation_difference(local)
    return wrist


scene.frame_end = 150
scene.render.fps = 24
for label, start in (("THANK_YOU", 1), ("HELLO", 76)):
    scene.timeline_markers.new(label, frame=start)
    data = tracks[label]
    for i, row in enumerate(data["pose"]):
        ears = Vector(row[7])-Vector(row[8])
        rotations = {"Head": Quaternion((0, 1, 0), -.55*atan2(ears.z, ears.x))}
        hands = {s: list(map(Vector, data[s][i])) if s in data else [] for s in "LR"}
        targets = {s: solve(s, pts, rotations, label) for s, pts in hands.items()}
        for bone in rig.pose.bones:
            if bone.name not in rotations and not bone.name.startswith(("Hand", "LeftHandRing")):
                continue
            q = Quaternion()
            if bone.name in rotations:
                parent = rotations.get(bone.parent.name, Quaternion())
                rest = bone.bone.matrix_local.to_quaternion()
                q = rest.inverted() @ parent.inverted() @ rotations[bone.name] @ rest
            if q.dot(bone.rotation_quaternion) < 0:
                q.negate()
            bone.rotation_quaternion = q
            bone.keyframe_insert("rotation_quaternion", frame=start+i)
        scene.frame_set(start+i)
        for s, pts in hands.items():
            suffix = "."+s.lower()
            assert (rig.pose.bones["Hand"+suffix].head-targets[s]).length < .001
            if pts:
                for j, digit in enumerate(digits):
                    for k in range(3):
                        name = f"{digit}.{k+1}{suffix}"
                        idx = 1+j*4+k
                        assert rig.pose.bones[name].vector.normalized().dot((pts[idx+1]-pts[idx]).normalized()) > .9999
rig.animation_data.action.name = "Low poly - signing trials"
# The FBX stores hands and head in one mesh. Partition by rest position.

head = [list(p.vertices) for p in mesh.data.polygons if p.center.z > .95]
hands = [list(p.vertices) for p in mesh.data.polygons if abs(p.center.x) > .44]
hits = []
for frame in range(1, 151):
    scene.frame_set(frame)
    verts = [v.co.copy() for v in mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices]
    if BVHTree.FromPolygons(verts, head).overlap(BVHTree.FromPolygons(verts, hands)):
        hits.append(frame)
assert not hits, hits
rig.name = "Low poly boy"
rig.location.x = .57

with bpy.data.libraries.load(str(out/"UGNAI-Boy.blend"), link=False) as (src, dst):
    dst.objects = ["Boy", "Face", "Legs", "Shorts", "Brows", "Arms", "Shirt", "Eyes", "Shoes", "Hair"]
for obj in dst.objects:
    scene.collection.objects.link(obj)
first = bpy.data.objects["Boy"]
first.scale = (.04,)*3
first.location.x = -.57
scene.world = bpy.data.worlds.new("Studio")
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.85,.93,.91,1)
bpy.ops.object.light_add(type="AREA", location=(-.48,-.72,1.8))
light = bpy.context.object
light.data.energy = 5.6
light.data.size = .72
light.rotation_euler = (Vector((0,0,1.04))-light.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(0,-4,1), rotation=(pi/2,0,0))
scene.camera = bpy.context.object
scene.camera.data.type = "ORTHO"
scene.camera.data.ortho_scale = 2.34
scene.render.engine = "CYCLES"
scene.cycles.samples = 2
scene.cycles.max_bounces = 2
scene.render.resolution_x, scene.render.resolution_y = 1100, 540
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
        v.region_3d.view_camera_zoom = 8
scene.frame_set(20)
scene.render.filepath = "//comparison-frames/"
bpy.ops.wm.save_as_mainfile(filepath=str(out/"UGNAI-Boy-Comparison.blend"))
for frame in (20, 95):
    scene.frame_set(frame)
    scene.render.filepath = str(out/f"comparison-{frame}.png")
    bpy.ops.render.render(write_still=True)
