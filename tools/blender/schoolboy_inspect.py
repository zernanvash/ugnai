"""Step 1: Read-only inspection, texture restoration, and baseline renders for Final_SchoolBoy.blend."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
SRC_BLEND = ROOT / "resources/lowpoly_boy_model/source/Final_SchoolBoy.blend"
TEX_PNG = ROOT / "resources/lowpoly_boy_model/textures/colors_10.png"
OUT_DIR = ROOT / "output/blender/schoolboy"
OUT_DIR.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=str(SRC_BLEND))
scene = bpy.context.scene

report = {
    "objects": [],
    "armature_bones": [],
    "materials_before": [],
    "actions": [],
    "hand_analysis": {},
}

for act in bpy.data.actions:
    report["actions"].append({
        "name": act.name,
        "frame_range": [float(act.frame_range[0]), float(act.frame_range[1])],
    })

for mat in bpy.data.materials:
    m_info = {"name": mat.name, "use_nodes": mat.use_nodes, "nodes": [], "links": []}
    if mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            ni = {"name": n.name, "type": n.type}
            if n.type == "TEX_IMAGE" and n.image:
                ni["image_name"] = n.image.name
                ni["filepath"] = n.image.filepath
                ni["packed"] = bool(n.image.packed_file)
                ni["size"] = list(n.image.size)
            m_info["nodes"].append(ni)
        for l in mat.node_tree.links:
            m_info["links"].append(
                f"{l.from_node.name}.{l.from_socket.name} -> {l.to_node.name}.{l.to_socket.name}"
            )
    report["materials_before"].append(m_info)

rig = None
body = None
for obj in bpy.data.objects:
    oi = {
        "name": obj.name,
        "type": obj.type,
        "parent": obj.parent.name if obj.parent else None,
        "parent_type": obj.parent_type,
        "parent_bone": obj.parent_bone,
        "location": [round(v, 5) for v in obj.location],
        "rotation_euler": [round(v, 5) for v in obj.rotation_euler],
        "scale": [round(v, 5) for v in obj.scale],
    }
    if obj.type == "MESH":
        oi["verts"] = len(obj.data.vertices)
        oi["polys"] = len(obj.data.polygons)
        oi["uv_layers"] = [u.name for u in obj.data.uv_layers]
        oi["materials"] = [m.name if m else None for m in obj.data.materials]
        oi["vertex_groups"] = [vg.name for vg in obj.vertex_groups]
        oi["modifiers"] = [{"name": m.name, "type": m.type} for m in obj.modifiers]
        bbox = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
        oi["world_bbox_min"] = [round(min(v[i] for v in bbox), 4) for i in range(3)]
        oi["world_bbox_max"] = [round(max(v[i] for v in bbox), 4) for i in range(3)]
        if obj.name == "Body":
            body = obj
    elif obj.type == "ARMATURE":
        rig = obj
    report["objects"].append(oi)

if rig:
    for b in rig.data.bones:
        report["armature_bones"].append({
            "name": b.name,
            "parent": b.parent.name if b.parent else None,
            "head_local": [round(v, 5) for v in b.head_local],
            "tail_local": [round(v, 5) for v in b.tail_local],
            "head_world": [round(v, 5) for v in (rig.matrix_world @ b.head_local)],
            "tail_world": [round(v, 5) for v in (rig.matrix_world @ b.tail_local)],
            "length": round(b.length, 5),
        })

# Detailed hand vertex & weight analysis on Body
if body and rig:
    vg_names = {vg.index: vg.name for vg in body.vertex_groups}
    uv_layer = body.data.uv_layers.active.data if body.data.uv_layers.active else None
    vert_uvs = {}
    if uv_layer:
        for poly in body.data.polygons:
            for li in poly.loop_indices:
                vi = body.data.loops[li].vertex_index
                if vi not in vert_uvs:
                    u, v = uv_layer[li].uv
                    vert_uvs[vi] = [round(u, 4), round(v, 4)]

    for side in ("Left", "Right"):
        hand_bone = rig.data.bones.get(f"mixamorig:{side}Hand")
        fore_bone = rig.data.bones.get(f"mixamorig:{side}ForeArm")
        hand_w = rig.matrix_world @ hand_bone.head_local
        hand_tail_w = rig.matrix_world @ hand_bone.tail_local
        hand_dir_w = (hand_tail_w - hand_w).normalized()

        group_counts = {}
        hand_verts = []
        for v in body.data.vertices:
            vw = body.matrix_world @ v.co
            groups = {vg_names[g.group]: round(g.weight, 4) for g in v.groups if g.weight > 0.001}
            is_hand_side = any(f"{side}Hand" in gn for gn in groups)
            for gn in groups:
                if f"{side}Hand" in gn or f"{side}ForeArm" in gn:
                    group_counts[gn] = group_counts.get(gn, 0) + 1
            if is_hand_side:
                along = (vw - hand_w).dot(hand_dir_w)
                hand_verts.append({
                    "idx": v.index,
                    "co_local": [round(c, 5) for c in v.co],
                    "co_world": [round(c, 5) for c in vw],
                    "along_hand": round(along, 5),
                    "uv": vert_uvs.get(v.index),
                    "groups": groups,
                })
        hand_verts.sort(key=lambda d: d["along_hand"])
        # Bounding box of hand verts in world space
        w_min = [round(min(d["co_world"][i] for d in hand_verts), 4) for i in range(3)]
        w_max = [round(max(d["co_world"][i] for d in hand_verts), 4) for i in range(3)]
        report["hand_analysis"][side] = {
            "wrist_world": [round(c, 5) for c in hand_w],
            "hand_tail_world": [round(c, 5) for c in hand_tail_w],
            "hand_dir_world": [round(c, 5) for c in hand_dir_w],
            "group_vert_counts": group_counts,
            "hand_vert_count": len(hand_verts),
            "hand_world_min": w_min,
            "hand_world_max": w_max,
            "sample_uvs": list({tuple(d["uv"]) for d in hand_verts if d["uv"]})[:10],
            "min_along": hand_verts[0]["along_hand"] if hand_verts else None,
            "max_along": hand_verts[-1]["along_hand"] if hand_verts else None,
        }

(OUT_DIR / "baseline_report.json").write_text(json.dumps(report, indent=2))
print("Wrote baseline_report.json")
print("Objects:", [o["name"] for o in report["objects"]])
print("Actions:", report["actions"])
print("Hand analysis summary:")
for side, info in report["hand_analysis"].items():
    print(f"  {side}: verts={info['hand_vert_count']}, wrist={info['wrist_world']}, tail={info['hand_tail_world']}, counts={info['group_vert_counts']}, uvs={info['sample_uvs']}")

# Restore and pack colors_10.png into both Material.001 and Material.002
img = bpy.data.images.load(str(TEX_PNG), check_existing=True)
img.pack()
for mat in bpy.data.materials:
    if not mat.use_nodes or not mat.node_tree:
        continue
    for node in mat.node_tree.nodes:
        if node.type == "TEX_IMAGE":
            node.image = img

# Save checkpoint 01 (never touch source!)
ckpt01 = OUT_DIR / "01_baseline_restored.blend"
bpy.ops.wm.save_as_mainfile(filepath=str(ckpt01))
print("Saved checkpoint:", ckpt01)

# Setup studio lighting & render baseline front, profile, and hand close-ups
# Keep pose at rest for baseline inspection
if rig:
    rig.data.pose_position = "REST"

# Compute overall character world bounding box
all_min = Vector((1e9, 1e9, 1e9))
all_max = Vector((-1e9, -1e9, -1e9))
for obj in bpy.data.objects:
    if obj.type == "MESH":
        for c in obj.bound_box:
            w = obj.matrix_world @ Vector(c)
            for i in range(3):
                all_min[i] = min(all_min[i], w[i])
                all_max[i] = max(all_max[i], w[i])

center = (all_min + all_max) * 0.5
height = all_max.z - all_min.z
print(f"Character world bbox: min={[round(v,3) for v in all_min]} max={[round(v,3) for v in all_max]} height={height:.3f}")

# Clean studio world & lights (temporary render setup, not overwriting checkpoint 01)
world = bpy.data.worlds.new("BaselineStudio")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.88, 0.91, 0.90, 1.0)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.7
scene.world = world

for obj in list(bpy.data.objects):
    if obj.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(obj, do_unlink=True)

def add_area_light(name, loc, target, energy, size):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.size = size
    obj = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()
    return obj

add_area_light(
    "Key",
    Vector((center.x - height * 0.6, center.y - height * 1.1, all_max.z + height * 0.4)),
    center,
    80 * (height ** 2),
    height * 0.8,
)
add_area_light(
    "Fill",
    Vector((center.x + height * 0.8, center.y - height * 0.6, center.z + height * 0.2)),
    center,
    35 * (height ** 2),
    height * 0.9,
)

cam_data = bpy.data.cameras.new("BaselineCam")
cam = bpy.data.objects.new("BaselineCam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"

scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = False
scene.render.resolution_x = 720
scene.render.resolution_y = 720
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "Standard"

def shoot(filename, cam_loc, target, ortho_scale):
    cam.location = cam_loc
    cam.rotation_euler = (target - cam_loc).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = ortho_scale
    scene.render.filepath = str(OUT_DIR / filename)
    bpy.ops.render.render(write_still=True)

# Front full body
shoot("baseline_front.png", Vector((center.x, center.y - height * 2.5, center.z)), center, height * 1.18)
# 3/4 profile
shoot("baseline_profile.png", Vector((center.x + height * 1.8, center.y - height * 1.8, center.z)), center, height * 1.18)
# Left hand close-up (palm / front and top)
if "Left" in report["hand_analysis"]:
    lmin = Vector(report["hand_analysis"]["Left"]["hand_world_min"])
    lmax = Vector(report["hand_analysis"]["Left"]["hand_world_max"])
    lc = (lmin + lmax) * 0.5
    lspan = max((lmax - lmin).length, height * 0.12)
    shoot("baseline_hand_L_front.png", Vector((lc.x, lc.y - lspan * 3.0, lc.z)), lc, lspan * 1.55)
    shoot("baseline_hand_L_top.png", Vector((lc.x, lc.y - lspan * 0.5, lc.z + lspan * 3.0)), lc, lspan * 1.55)
print("Baseline renders complete.")
