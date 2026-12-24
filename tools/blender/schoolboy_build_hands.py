"""Step 2: Remodel 5-finger low-poly hands and complete the 65-bone Mixamo rig on Final_SchoolBoy."""
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Run in background Blender")

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "output/blender/schoolboy"
CKPT01 = OUT_DIR / "01_baseline_restored.blend"
CKPT02 = OUT_DIR / "02_five_finger_rig.blend"

bpy.ops.wm.open_mainfile(filepath=str(CKPT01))
scene = bpy.context.scene
rig = bpy.data.objects["Armature"]
body = bpy.data.objects["Body"]
mesh = body.data

# Preserve original 2-frame Mixamo action safely
if rig.animation_data and rig.animation_data.action:
    rig.animation_data.action.use_fake_user = True
rig.data.pose_position = "REST"

# Enable Preserve Volume on Armature modifier for clean joint deformation
for mod in body.modifiers:
    if mod.type == "ARMATURE":
        mod.use_deform_preserve_volume = True

# Exact UV swatches from colors_10.png (verified in baseline_report.json)
UV_GLOVE = (0.167, 0.044)
UV_SKIN = (0.819, 0.568)

# World <-> Body-local and World <-> Armature-local helpers
body_w = body.matrix_world.copy()
body_w_inv = body_w.inverted()
rig_w = rig.matrix_world.copy()
rig_w_inv = rig_w.inverted()

def w2b(p):
    return body_w_inv @ p

def w2a(p):
    return rig_w_inv @ p

# Digit specifications in hand-local frame (f=forward, a=across index(-)->pinky(+), n=dorsal(+)/palmar(-))
# Proportions tuned to match Final_SchoolBoy's stylized low-poly silhouette & small-screen readability
FINGER_SPECS = [
    # (MixamoName, a_center, f_knuckle, seg_lengths, radii [base, j1, j2, tip])
    ("HandIndex",  -0.0255, 0.067, (0.028, 0.021, 0.017), (0.0080, 0.0072, 0.0064, 0.0050)),
    ("HandMiddle", -0.0085, 0.070, (0.031, 0.024, 0.019), (0.0082, 0.0074, 0.0066, 0.0052)),
    ("HandRing",    0.0085, 0.068, (0.029, 0.022, 0.017), (0.0078, 0.0070, 0.0062, 0.0049)),
    ("HandPinky",   0.0255, 0.064, (0.022, 0.017, 0.014), (0.0070, 0.0062, 0.0055, 0.0044)),
]

# Opposable thumb in hand-local frame: rooted cleanly inside mid-palm thenar pad (no protruding cap)
THUMB_BASE = (0.038, -0.022, -0.001)
THUMB_DIR = Vector((0.76, -0.58, -0.26)).normalized()
THUMB_SEGS = (0.023, 0.021, 0.017)
THUMB_RADII = (0.0088, 0.0080, 0.0070, 0.0056)


def make_hand_frame(sign):
    """Exact orthonormal basis derived from the original 6-vertex wrist seam."""
    # Seam center on Left: (0.4393, 0.0250, 0.94235); exact mirror on Right
    origin = Vector((0.4393 * sign, 0.0250, 0.94235))
    n_dorsal = Vector((0.822 * sign, 0.0, 0.569)).normalized()
    a_across = Vector((0.0, 1.0, 0.0))  # -Y = thumb/index (front), +Y = pinky (back)
    f_fwd = Vector((0.569 * sign, 0.0, -0.822)).normalized()
    return origin, f_fwd, a_across, n_dorsal


def pt_hand(origin, f_fwd, a_across, n_dorsal, f, a, n):
    return origin + f_fwd * f + a_across * a + n_dorsal * n


def set_face_uv(face, uv_lay, uv_xy):
    for loop in face.loops:
        loop[uv_lay].uv = uv_xy


def create_tube(bm, uv_lay, rings_world, uv_xy, cap_start=True, cap_end=True):
    """Build a closed low-poly tube from a list of world-space vertex rings (each len N)."""
    ring_verts = []
    for ring in rings_world:
        rv = [bm.verts.new(w2b(p)) for p in ring]
        ring_verts.append(rv)
    n = len(rings_world[0])
    created_faces = []
    for r0, r1 in zip(ring_verts, ring_verts[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.smooth = False
            set_face_uv(f, uv_lay, uv_xy)
            created_faces.append(f)
    if cap_start:
        f0 = bm.faces.new(list(reversed(ring_verts[0])))
        f0.smooth = False
        set_face_uv(f0, uv_lay, uv_xy)
        created_faces.append(f0)
    if cap_end:
        fe = bm.faces.new(ring_verts[-1])
        fe.smooth = False
        set_face_uv(fe, uv_lay, uv_xy)
        created_faces.append(fe)
    return ring_verts, created_faces


def build_digit_rings(start_w, axis_w, up_w, seg_lengths, radii, sides=6):
    """Build articulated hexagonal cross-section rings with joint loops and a tapered tip."""
    axis_w = axis_w.normalized()
    side_w = axis_w.cross(up_w).normalized()
    up_w = side_w.cross(axis_w).normalized()

    # Stations along digit: base, slightly inset, j1-pre, j1, j1-post, j2-pre, j2, j2-post, tip-pre, tip
    s0 = 0.0
    s1 = seg_lengths[0]
    s2 = s1 + seg_lengths[1]
    s3 = s2 + seg_lengths[2]
    r0, r1, r2, r3 = radii

    stations = [
        (s0 - 0.005, r0 * 1.06, 0.0),      # rooted slightly inside palm for clean seamless union
        (s0 + 0.002, r0 * 1.00, 0.15),     # knuckle exit
        (s1 - 0.004, r1 * 1.02, 0.85),     # j1 pre
        (s1 + 0.004, r1 * 0.98, 1.15),     # j1 post
        (s2 - 0.004, r2 * 1.02, 1.85),     # j2 pre
        (s2 + 0.004, r2 * 0.98, 2.15),     # j2 post
        (s3 - 0.004, r3 * 1.05, 2.85),     # tip shoulder
        (s3,         r3 * 0.65, 3.00),     # tapered rounded low-poly fingertip
    ]

    rings = []
    ring_params = []
    for dist, rad, seg_t in stations:
        c = start_w + axis_w * dist
        ring = []
        for k in range(sides):
            ang = 2.0 * math.pi * k / sides + math.pi / sides
            # Slightly flatter dorsal-palmar than lateral for natural finger cross-section
            p = c + side_w * (math.cos(ang) * rad) + up_w * (math.sin(ang) * rad * 0.88)
            ring.append(p)
        rings.append(ring)
        ring_params.append(seg_t)
    return rings, ring_params


# --- 1. Edit Body mesh via BMesh ---
bm = bmesh.new()
bm.from_mesh(mesh)
bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()
orig_verts = set(bm.verts)
uv_lay = bm.loops.layers.uv.active
deform_lay = bm.verts.layers.deform.verify()

def face_uv_class(f):
    u = sum(l[uv_lay].uv.x for l in f.loops) / len(f.loops)
    v = sum(l[uv_lay].uv.y for l in f.loops) / len(f.loops)
    if abs(u - 0.167) < 0.05 and abs(v - 0.044) < 0.05:
        return "glove"
    if abs(u - 0.819) < 0.05 and abs(v - 0.568) < 0.05:
        return "skin"
    return "other"

# Ensure all needed vertex groups exist before assigning deform layer weights
all_digit_names = ["HandThumb", "HandIndex", "HandMiddle", "HandRing", "HandPinky"]
vg_index = {}
for side in ("Left", "Right"):
    for gname in [f"mixamorig:{side}ForeArm", f"mixamorig:{side}Hand"] + [
        f"mixamorig:{side}{d}{j}" for d in all_digit_names for j in (1, 2, 3)
    ]:
        vg = body.vertex_groups.get(gname) or body.vertex_groups.new(name=gname)
        vg_index[gname] = vg.index

# Store bone geometry targets for Armature edit step
bone_targets = {}

for side, sign in (("Left", 1.0), ("Right", -1.0)):
    origin, f_fwd, a_across, n_dorsal = make_hand_frame(sign)

    # Identify old hand faces (glove + skin distal to wrist seam)
    old_hand_faces = [
        f for f in bm.faces
        if sign * (body_w @ f.calc_center_median()).x > 0.43
        and (body_w @ f.calc_center_median()).z < 0.945
        and face_uv_class(f) in ("glove", "skin")
    ]
    old_set = set(old_hand_faces)

    # Find the exact 6 wrist seam vertices before deleting old hand faces
    seam_verts = list({
        v for f in old_hand_faces
        for e in f.edges
        if any(lf not in old_set for lf in e.link_faces)
        for v in e.verts
    })
    assert len(seam_verts) == 6, f"Expected 6 wrist seam verts on {side}, got {len(seam_verts)}"

    # Order the 6 seam vertices consistently by angle around F axis (angle in (a_across, n_dorsal) plane)
    def seam_angle(v):
        rel = (body_w @ v.co) - origin
        return math.atan2(rel.dot(n_dorsal), rel.dot(a_across))

    seam_verts.sort(key=seam_angle)

    # Delete old hand faces and any orphaned vertices
    bmesh.ops.delete(bm, geom=old_hand_faces, context="FACES")
    orphan_verts = [v for v in bm.verts if not v.link_faces]
    if orphan_verts:
        bmesh.ops.delete(bm, geom=orphan_verts, context="VERTS")

    # Build clean low-poly palm bridging directly from the 6 original wrist seam vertices!
    # Keep dark fingerless glove on wrist -> mid-palm -> knuckle ridge, matching original outfit.
    palm_rings_spec = [
        # (f_dist, half_width_a, half_thick_n, uv)
        (0.018, 0.024, 0.0145, UV_GLOVE),
        (0.042, 0.036, 0.0135, UV_GLOVE),
        (0.062, 0.039, 0.0120, UV_GLOVE),
        (0.070, 0.037, 0.0102, UV_SKIN),
    ]
    prev_ring = seam_verts
    hand_g = vg_index[f"mixamorig:{side}Hand"]
    fore_g = vg_index[f"mixamorig:{side}ForeArm"]

    # Record seam vertex angles to match topology cleanly (6-sided -> 6-sided palm rings)
    seam_angles = [seam_angle(v) for v in seam_verts]
    palm_rings = [seam_verts]
    for ring_idx, (f_dist, hw_a, ht_n, uv_xy) in enumerate(palm_rings_spec):
        new_ring = []
        for ang in seam_angles:
            ca, sn = math.cos(ang), math.sin(ang)
            # Slightly fuller on palmar thumb side (-a) at mid-palm for thenar pad
            a_val = ca * hw_a
            n_val = sn * ht_n
            if ring_idx == 1 and ca < -0.3 and sn < 0.0:
                a_val -= 0.004
                n_val -= 0.003
            p = pt_hand(origin, f_fwd, a_across, n_dorsal, f_dist, a_val, n_val)
            v = bm.verts.new(w2b(p))
            d = v[deform_lay]
            if ring_idx == 0:
                d[fore_g] = 0.15
                d[hand_g] = 0.85
            else:
                d[hand_g] = 1.0
            new_ring.append(v)
        for i in range(6):
            j = (i + 1) % 6
            f = bm.faces.new((prev_ring[i], prev_ring[j], new_ring[j], new_ring[i]))
            f.smooth = False
            set_face_uv(f, uv_lay, uv_xy)
        palm_rings.append(new_ring)
        prev_ring = new_ring

    # Cap distal palm face (knuckle end) with skin UV
    cap_f = bm.faces.new(prev_ring)
    cap_f.smooth = False
    set_face_uv(cap_f, uv_lay, UV_SKIN)

    # Record palm bone target (keep existing head, point tail to middle knuckle)
    bone_targets[f"mixamorig:{side}Hand"] = (
        rig_w @ rig.data.bones[f"mixamorig:{side}Hand"].head_local,
        pt_hand(origin, f_fwd, a_across, n_dorsal, 0.068, 0.0, 0.0),
        n_dorsal,
    )

    # Build the 4 separate tapered fingers (Index, Middle, Ring, Pinky)
    for dname, a_ctr, f_knuck, segs, radii in FINGER_SPECS:
        # Subtle natural fan splay so fingers have clear readable separation
        splay = a_ctr * 1.1
        f_axis = (f_fwd + a_across * splay).normalized()
        start_w = pt_hand(origin, f_fwd, a_across, n_dorsal, f_knuck, a_ctr, 0.0)
        rings_w, ring_ts = build_digit_rings(start_w, f_axis, n_dorsal, segs, radii, sides=6)
        rverts, _ = create_tube(bm, uv_lay, rings_w, UV_SKIN, cap_start=True, cap_end=True)

        g1 = vg_index[f"mixamorig:{side}{dname}1"]
        g2 = vg_index[f"mixamorig:{side}{dname}2"]
        g3 = vg_index[f"mixamorig:{side}{dname}3"]

        for rv, t in zip(rverts, ring_ts):
            for v in rv:
                d = v[deform_lay]
                if t <= 0.05:
                    d[hand_g] = 0.85
                    d[g1] = 0.15
                elif t <= 0.25:
                    d[hand_g] = 0.25
                    d[g1] = 0.75
                elif t < 0.90:
                    d[g1] = 0.85
                    d[g2] = 0.15
                elif t < 1.25:
                    d[g1] = 0.15
                    d[g2] = 0.85
                elif t < 1.90:
                    d[g2] = 0.85
                    d[g3] = 0.15
                elif t < 2.25:
                    d[g2] = 0.15
                    d[g3] = 0.85
                else:
                    d[g3] = 1.0

        # Record 4 Mixamo finger bones (1, 2, 3 deform + 4 end tip)
        p0 = start_w
        p1 = p0 + f_axis * segs[0]
        p2 = p1 + f_axis * segs[1]
        p3 = p2 + f_axis * segs[2]
        p4 = p3 + f_axis * 0.012
        bone_targets[f"mixamorig:{side}{dname}1"] = (p0, p1, n_dorsal)
        bone_targets[f"mixamorig:{side}{dname}2"] = (p1, p2, n_dorsal)
        bone_targets[f"mixamorig:{side}{dname}3"] = (p2, p3, n_dorsal)
        bone_targets[f"mixamorig:{side}{dname}4"] = (p3, p4, n_dorsal)

    # Build opposable Thumb
    t_start = pt_hand(origin, f_fwd, a_across, n_dorsal, *THUMB_BASE)
    t_axis = (
        f_fwd * THUMB_DIR.x + a_across * THUMB_DIR.y + n_dorsal * THUMB_DIR.z
    ).normalized()
    # Thumb dorsal/nail direction faces forward-dorsal (-a + n)
    t_up = (n_dorsal * 0.75 - a_across * 0.66).normalized()
    t_rings, t_ts = build_digit_rings(t_start, t_axis, t_up, THUMB_SEGS, THUMB_RADII, sides=6)
    t_rverts, _ = create_tube(bm, uv_lay, t_rings, UV_SKIN, cap_start=True, cap_end=True)

    tg1 = vg_index[f"mixamorig:{side}HandThumb1"]
    tg2 = vg_index[f"mixamorig:{side}HandThumb2"]
    tg3 = vg_index[f"mixamorig:{side}HandThumb3"]
    for rv, t in zip(t_rverts, t_ts):
        for v in rv:
            d = v[deform_lay]
            if t <= 0.05:
                d[hand_g] = 0.75
                d[tg1] = 0.25
            elif t <= 0.25:
                d[hand_g] = 0.20
                d[tg1] = 0.80
            elif t < 0.90:
                d[tg1] = 0.85
                d[tg2] = 0.15
            elif t < 1.25:
                d[tg1] = 0.15
                d[tg2] = 0.85
            elif t < 1.90:
                d[tg2] = 0.85
                d[tg3] = 0.15
            elif t < 2.25:
                d[tg2] = 0.15
                d[tg3] = 0.85
            else:
                d[tg3] = 1.0

    tp0 = t_start
    tp1 = tp0 + t_axis * THUMB_SEGS[0]
    tp2 = tp1 + t_axis * THUMB_SEGS[1]
    tp3 = tp2 + t_axis * THUMB_SEGS[2]
    tp4 = tp3 + t_axis * 0.012
    bone_targets[f"mixamorig:{side}HandThumb1"] = (tp0, tp1, t_up)
    bone_targets[f"mixamorig:{side}HandThumb2"] = (tp1, tp2, t_up)
    bone_targets[f"mixamorig:{side}HandThumb3"] = (tp2, tp3, t_up)
    bone_targets[f"mixamorig:{side}HandThumb4"] = (tp3, tp4, t_up)

# Clean any leftover obsolete HandIndex1/2/3 weights on surviving original cuff/forearm vertices!
# (Original Mixamo auto-skinning bled HandIndex weights onto the red wrist cuff.)
# Any vertex that was NOT created as part of the new fingers (i.e. original vertices <= old_vert_max_idx)
# must transfer any HandIndex1/2/3 weight to Hand/ForeArm so curling the index finger never pulls the cuff.
for side in ("Left", "Right"):
    obsolete_ids = {
        vg_index[f"mixamorig:{side}HandIndex{j}"] for j in (1, 2, 3)
    }
    hand_id = vg_index[f"mixamorig:{side}Hand"]
    fore_id = vg_index[f"mixamorig:{side}ForeArm"]
    for v in bm.verts:
        if v in orig_verts:
            d = v[deform_lay]
            bled = 0.0
            for oid in obsolete_ids:
                if oid in d:
                    bled += d[oid]
                    del d[oid]
            if bled > 0.0:
                # Reassign leaked index-finger weight on cuff/wrist back to ForeArm/Hand
                if fore_id in d and d[fore_id] > 0.0:
                    d[fore_id] = d.get(fore_id, 0.0) + bled * 0.5
                    d[hand_id] = d.get(hand_id, 0.0) + bled * 0.5
                else:
                    d[hand_id] = d.get(hand_id, 0.0) + bled

# Recalculate normals outward cleanly on all new geometry
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(mesh)
bm.free()
mesh.update()

# Clean any leftover obsolete HandIndex weights on non-hand forearm vertices?
# Check and normalize all weights on Body
zero_weight_verts = 0
for v in mesh.vertices:
    total = sum(g.weight for g in v.groups)
    if total <= 1e-6:
        zero_weight_verts += 1
    elif abs(total - 1.0) > 1e-4:
        for g in v.groups:
            g.weight /= total

print(f"Body updated: verts={len(mesh.vertices)}, polys={len(mesh.polygons)}, zero_weight={zero_weight_verts}")
assert zero_weight_verts == 0, f"Found {zero_weight_verts} unweighted vertices!"

# --- 2. Complete the 65-bone Mixamo Armature ---
if bpy.context.active_object and bpy.context.active_object.mode != "OBJECT":
    bpy.ops.object.mode_set(mode="OBJECT")
for o in bpy.data.objects:
    o.select_set(False)
rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
ebones = rig.data.edit_bones

for side in ("Left", "Right"):
    hand_name = f"mixamorig:{side}Hand"
    hb = ebones[hand_name]
    h_head, h_tail, h_up = bone_targets[hand_name]
    hb.head = w2a(h_head)
    hb.tail = w2a(h_tail)
    hb.align_roll((rig_w_inv.to_3x3() @ h_up).normalized())

    for dname in all_digit_names:
        parent_eb = hb
        for j in (1, 2, 3, 4):
            bname = f"mixamorig:{side}{dname}{j}"
            eb = ebones.get(bname) or ebones.new(bname)
            p_head, p_tail, p_up = bone_targets[bname]
            eb.head = w2a(p_head)
            eb.tail = w2a(p_tail)
            eb.parent = parent_eb
            eb.use_connect = (j > 1)
            eb.use_deform = (j < 4)
            eb.align_roll((rig_w_inv.to_3x3() @ p_up).normalized())
            parent_eb = eb

bpy.ops.object.mode_set(mode="OBJECT")
print(f"Armature updated: total bones = {len(rig.data.bones)}")
assert len(rig.data.bones) == 65, f"Expected 65 bones, got {len(rig.data.bones)}"

# Ensure pose bones use quaternion rotation mode for clean signing animation
for pb in rig.pose.bones:
    pb.rotation_mode = "QUATERNION"

# Save checkpoint 02
bpy.ops.wm.save_as_mainfile(filepath=str(CKPT02))
print("Saved checkpoint:", CKPT02)

# --- 3. Render rest-pose full body + close-ups of both hands (palm & dorsal) ---
world = bpy.data.worlds.new("HandCheckWorld")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.86, 0.90, 0.89, 1.0)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.65
scene.world = world

for obj in list(bpy.data.objects):
    if obj.type in ("LIGHT", "CAMERA"):
        bpy.data.objects.remove(obj, do_unlink=True)

def add_light(name, loc, target, energy, size):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.size = size
    o = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (target - loc).to_track_quat("-Z", "Y").to_euler()
    return o

center = Vector((0.0, 0.0, 0.96))
add_light("Key", Vector((-1.1, -2.0, 2.3)), center, 110.0, 1.4)
add_light("Fill", Vector((1.4, -1.2, 1.3)), center, 55.0, 1.6)
add_light("Rim", Vector((0.2, 1.6, 2.0)), center, 65.0, 1.4)

cam_d = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_d)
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

# Full body with new hands
shoot("02_rest_front.png", Vector((0.0, -4.0, 0.96)), Vector((0.0, 0.0, 0.96)), 2.2)

# Left hand close-up: Dorsal (back) & Palmar (front/inside, positioned clear of leg)
cam.data.clip_start = 0.01
lo, lf, la, ln = make_hand_frame(1.0)
l_mid = pt_hand(lo, lf, la, ln, 0.072, -0.004, 0.0)
shoot("02_hand_L_dorsal.png", l_mid + ln * 0.45 - lf * 0.05, l_mid, 0.22)
shoot("02_hand_L_palm.png",   l_mid - ln * 0.22 - lf * 0.03, l_mid, 0.22)

# Right hand close-up: Dorsal & Palmar
ro, rf, ra, rn = make_hand_frame(-1.0)
r_mid = pt_hand(ro, rf, ra, rn, 0.072, -0.004, 0.0)
shoot("02_hand_R_dorsal.png", r_mid + rn * 0.45 - rf * 0.05, r_mid, 0.22)
shoot("02_hand_R_palm.png",   r_mid - rn * 0.22 - rf * 0.03, r_mid, 0.22)
print("Step 2 hand renders complete.")
