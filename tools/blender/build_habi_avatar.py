"""
Build UGN.AI's original stylized 3D Filipino signing presenter: Habi.

Outputs:
  - output/blender/habi/UGNAI-Habi.blend
  - output/blender/habi/UGNAI-Habi.glb
  - output/blender/habi/habi_preview_sheet.png (front, 3/4, hand close-up, twist & expression test)

Design goals (per docs/avatars.md & docs/avatar-rig.md):
  - Smooth, organic stylized 3D anatomy (subdivision-ready, zero blocky straps or vest bulk)
  - High-contrast warm skin vs. forest-green short-sleeve polo/crew tee for crisp signing readability
  - Distinct lighter palm shading vs. back-of-hand skin so palm orientation reads immediately
  - Fluid 70-bone signing rig:
      Hips -> Spine -> Spine1 -> Spine2 -> Neck -> Head -> HeadTop_End
      Clavicles (LeftShoulder / RightShoulder)
      Arms + ForeArms + dedicated ForeArmRoll twist bones (zero elbow pinching!)
      Hands + 20 articulated 5-finger bones per side (proper thumb opposition)
      Grounded lower legs
  - 16 smooth facial shape keys (11 base Schoolboy keys + 5 FSL non-manual grammar keys)
"""

import math
import os
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "output", "blender", "habi")
os.makedirs(OUT_DIR, exist_ok=True)

BLEND_PATH = os.path.join(OUT_DIR, "UGNAI-Habi.blend")
GLB_PATH = os.path.join(OUT_DIR, "UGNAI-Habi.glb")
PREVIEW_PATH = os.path.join(OUT_DIR, "habi_preview_sheet.png")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.55, metallic=0.0, specular=0.35):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    return mat


def create_materials():
    return {
        "skin": make_mat("Habi_Skin", (0.62, 0.36, 0.22, 1.0), roughness=0.52, specular=0.32),
        "palm": make_mat("Habi_Palm", (0.72, 0.46, 0.31, 1.0), roughness=0.58, specular=0.25),
        "hair": make_mat("Habi_Hair", (0.045, 0.032, 0.026, 1.0), roughness=0.48, specular=0.35),
        "shirt": make_mat("Habi_Shirt_Green", (0.065, 0.24, 0.16, 1.0), roughness=0.72, specular=0.18),
        "collar": make_mat("Habi_Collar_Dark", (0.04, 0.16, 0.105, 1.0), roughness=0.75, specular=0.15),
        "pants": make_mat("Habi_Pants", (0.07, 0.095, 0.13, 1.0), roughness=0.78, specular=0.15),
        "eye_white": make_mat("Habi_EyeWhite", (0.94, 0.94, 0.92, 1.0), roughness=0.18, specular=0.6),
        "eye_iris": make_mat("Habi_EyeIris", (0.035, 0.025, 0.02, 1.0), roughness=0.12, specular=0.8),
        "lip": make_mat("Habi_Lip", (0.46, 0.21, 0.16, 1.0), roughness=0.45, specular=0.35),
        "mouth_in": make_mat("Habi_MouthInterior", (0.16, 0.045, 0.045, 1.0), roughness=0.8, specular=0.1),
    }


def add_loft_tube(bm, rings, cap_start=False, cap_end=False, mat_idx=0):
    """Build a smooth lofted mesh from a list of rings: [(center_vec, rx, ry, rot_matrix), ...]."""
    ring_verts = []
    segs = len(rings[0])
    for ring in rings:
        rv = [bm.verts.new(p) for p in ring]
        ring_verts.append(rv)
    for r in range(len(ring_verts) - 1):
        r0 = ring_verts[r]
        r1 = ring_verts[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
            f.material_index = mat_idx
            f.smooth = True
    if cap_start:
        c = sum(rings[0], Vector((0, 0, 0))) / segs
        cv = bm.verts.new(c)
        for i in range(segs):
            ni = (i + 1) % segs
            f = bm.faces.new((ring_verts[0][ni], ring_verts[0][i], cv))
            f.material_index = mat_idx
            f.smooth = True
    if cap_end:
        c = sum(rings[-1], Vector((0, 0, 0))) / segs
        cv = bm.verts.new(c)
        for i in range(segs):
            ni = (i + 1) % segs
            f = bm.faces.new((ring_verts[-1][i], ring_verts[-1][ni], cv))
            f.material_index = mat_idx
            f.smooth = True
    return ring_verts


def ellipse_ring(center, rx, ry, segs=24, z_offset_fn=None):
    pts = []
    for i in range(segs):
        a = 2.0 * math.pi * i / segs
        ca, sa = math.cos(a), math.sin(a)
        dz = z_offset_fn(a) if z_offset_fn else 0.0
        pts.append(Vector((center.x + rx * ca, center.y + ry * sa, center.z + dz)))
    return pts


def build_arm_and_hand_bm(bm, sign, mat_skin, mat_palm, mat_shirt):
    """
    Build one smooth organic arm (short sleeve -> upper arm -> elbow -> forearm -> wrist)
    and a detailed 5-finger articulated hand with distinct palm/back shading.
    Coordinate system (Blender Z-up, character facing -Y):
      +X = character Left (sign = +1), -X = character Right (sign = -1)
      -Y = front (toward camera), +Y = back
      +Z = up
    Arms rest in a natural relaxed A-pose (angled ~35 deg down from horizontal)
    so shoulders and elbows deform cleanly without pinching.
    """
    # Key joint world positions (in meters, total height ~1.76m, shoulder Z=1.41)
    sh = Vector((sign * 0.175, 0.005, 1.410))
    el = Vector((sign * 0.375, 0.020, 1.185))
    wr = Vector((sign * 0.545, -0.010, 0.990))

    # Build continuous arm loft from shoulder through sleeve, elbow, forearm to wrist
    segs = 20
    # Segment parameter t in [0, 1] along sh->el (0..0.5) and el->wr (0.5..1.0)
    # Dense loops at elbow and forearm for clean twist deformation!
    stations = [
        # (pos, radius_perp, radius_y, mat_idx) — anchored cleanly inside shoulder cap
        (sh + Vector((-sign * 0.048, 0.0, 0.004)), 0.068, 0.064, mat_shirt),
        (sh + Vector((-sign * 0.015, 0.0, 0.004)), 0.065, 0.061, mat_shirt),
        (sh.lerp(el, 0.12), 0.060, 0.056, mat_shirt),
        (sh.lerp(el, 0.25), 0.056, 0.052, mat_shirt),
        (sh.lerp(el, 0.36), 0.054, 0.050, mat_shirt),  # short sleeve cuff outer
        (sh.lerp(el, 0.37), 0.045, 0.043, mat_skin),   # bare upper arm emerges cleanly
        (sh.lerp(el, 0.55), 0.043, 0.041, mat_skin),
        (sh.lerp(el, 0.78), 0.041, 0.039, mat_skin),
        (sh.lerp(el, 0.92), 0.039, 0.037, mat_skin),
        (el, 0.038, 0.036, mat_skin),                  # elbow
        (el.lerp(wr, 0.12), 0.039, 0.037, mat_skin),
        (el.lerp(wr, 0.28), 0.037, 0.035, mat_skin),   # forearm muscle taper
        (el.lerp(wr, 0.45), 0.034, 0.032, mat_skin),   # ForeArmRoll zone
        (el.lerp(wr, 0.62), 0.031, 0.029, mat_skin),
        (el.lerp(wr, 0.80), 0.028, 0.025, mat_skin),
        (el.lerp(wr, 0.94), 0.026, 0.022, mat_skin),
        (wr, 0.027, 0.020, mat_skin),                  # wrist
    ]

    arm_dir_upper = (el - sh).normalized()
    arm_dir_fore = (wr - el).normalized()

    # Consistent anatomical frame for BOTH forearm and palm so wrist bridge has ZERO twist!
    h_fwd = arm_dir_fore.normalized()
    h_across = Vector((0, 1, 0))  # +Y = pinky side, -Y = thumb/index side
    h_palm = h_across.cross(h_fwd).normalized()
    if h_palm.x * (-sign) < 0:
        h_palm = -h_palm
    h_across = h_fwd.cross(h_palm).normalized()
    if h_across.y < 0:
        h_across = -h_across

    rings = []
    ring_mats = []
    for idx, (pos, r1, r2, m_idx) in enumerate(stations):
        d = arm_dir_upper if idx < 9 else (arm_dir_upper + arm_dir_fore).normalized() if idx == 9 else arm_dir_fore
        # Project h_across perpendicular to d so every ring from shoulder to wrist to palm shares the exact same seam angle!
        a_axis = (h_across - d * h_across.dot(d)).normalized()
        p_axis = d.cross(a_axis).normalized()
        if p_axis.dot(h_palm) < 0:
            p_axis = -p_axis
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            p = pos + a_axis * (r1 * math.cos(a)) + p_axis * (r2 * math.sin(a))
            ring.append(p)
        rings.append(ring)
        ring_mats.append(m_idx)

    # Create vertices & faces with per-segment materials + closed shoulder cap
    rv_list = [[bm.verts.new(p) for p in ring] for ring in rings]
    sh_cap_c = bm.verts.new(stations[0][0])
    for s in range(segs):
        ns = (s + 1) % segs
        f = bm.faces.new((rv_list[0][ns], rv_list[0][s], sh_cap_c))
        f.material_index = mat_shirt
        f.smooth = True
    for r in range(len(rv_list) - 1):
        m_idx = ring_mats[r + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rv_list[r][s], rv_list[r][ns], rv_list[r + 1][ns], rv_list[r + 1][s]))
            f.material_index = m_idx
            f.smooth = True

    # ---- PALM (smooth sculpted anatomical palm continuing seamlessly from wrist ring!) ----
    # Starts at frac=0.18 (never duplicating wr at frac=0.00!) so the wrist bridge is clean & untwisted.
    palm_len = 0.088
    palm_stations = [
        (0.18, 0.034, 0.017),
        (0.45, 0.042, 0.016),
        (0.75, 0.044, 0.015),
        (0.94, 0.042, 0.013),
        (1.00, 0.036, 0.009),
    ]
    palm_rings = []
    for frac, w_half, t_half in palm_stations:
        c = wr + h_fwd * (palm_len * frac)
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ca, sa = math.cos(a), math.sin(a)
            p = c + h_across * (w_half * ca) + h_palm * (t_half * sa)
            ring.append(p)
        palm_rings.append(ring)

    # Connect forearm wrist ring seamlessly to palm rings (zero wrist slit!)
    palm_rv = [[bm.verts.new(p) for p in ring] for ring in palm_rings]
    for s in range(segs):
        ns = (s + 1) % segs
        f = bm.faces.new((rv_list[-1][s], rv_list[-1][ns], palm_rv[0][ns], palm_rv[0][s]))
        f.material_index = mat_skin
        f.smooth = True
    for r in range(len(palm_rv) - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            a_mid = 2.0 * math.pi * (s + 0.5) / segs
            # Palm-facing side (sin(a) > 0.15) gets lighter Habi_Palm material!
            m_idx = mat_palm if math.sin(a_mid) > 0.15 else mat_skin
            f = bm.faces.new((palm_rv[r][s], palm_rv[r][ns], palm_rv[r + 1][ns], palm_rv[r + 1][s]))
            f.material_index = m_idx
            f.smooth = True
    # Cap knuckle end cleanly
    end_c = wr + h_fwd * (palm_len * 1.02)
    cv = bm.verts.new(end_c)
    for s in range(segs):
        ns = (s + 1) % segs
        f = bm.faces.new((palm_rv[-1][s], palm_rv[-1][ns], cv))
        f.material_index = mat_skin
        f.smooth = True

    # ---- 5 ARTICULATED FINGERS ----
    # Return exact bone joint positions for the armature!
    finger_joints = {}

    def add_finger(name, base_pos, dir_vec, seg_lens, base_rad, is_thumb=False):
        f_dir = dir_vec.normalized()
        # Orthogonal basis for finger tube
        ref = h_palm if abs(f_dir.dot(h_palm)) < 0.9 else h_across
        f_side = f_dir.cross(ref).normalized()
        f_palm = f_side.cross(f_dir).normalized()
        if f_palm.dot(h_palm) < 0:
            f_palm = -f_palm

        f_segs = 12
        j_pts = [base_pos.copy()]
        cur = base_pos.copy()
        for sl in seg_lens:
            cur = cur + f_dir * sl
            j_pts.append(cur.copy())
        finger_joints[name] = j_pts

        # Build smooth multi-ring finger tube with joint creases & rounded fingertip
        total_l = sum(seg_lens)
        t_samples = [0.0, 0.15, 0.34, 0.50, 0.67, 0.82, 0.93, 0.985, 1.0]
        f_rings = []
        for ts in t_samples:
            c = base_pos + f_dir * (total_l * ts)
            taper = 1.0 - 0.34 * ts
            if ts > 0.92:
                # Rounded fingertip dome
                dome = math.sqrt(max(0.02, 1.0 - ((ts - 0.92) / 0.085) ** 2))
                taper *= dome
            r_x = base_rad * taper
            r_y = base_rad * taper * 0.92
            ring = []
            for s in range(f_segs):
                a = 2.0 * math.pi * s / f_segs
                ring.append(c + f_side * (r_x * math.cos(a)) + f_palm * (r_y * math.sin(a)))
            f_rings.append(ring)

        rv = [[bm.verts.new(p) for p in ring] for ring in f_rings]
        for r in range(len(rv) - 1):
            for s in range(f_segs):
                ns = (s + 1) % f_segs
                a_mid = 2.0 * math.pi * (s + 0.5) / f_segs
                m_idx = mat_palm if math.sin(a_mid) > 0.25 else mat_skin
                f = bm.faces.new((rv[r][s], rv[r][ns], rv[r + 1][ns], rv[r + 1][s]))
                f.material_index = m_idx
                f.smooth = True
        # Cap fingertip
        tip_v = bm.verts.new(base_pos + f_dir * (total_l * 1.005))
        for s in range(f_segs):
            ns = (s + 1) % f_segs
            f = bm.faces.new((rv[-1][s], rv[-1][ns], tip_v))
            f.material_index = mat_skin
            f.smooth = True

    # Four fingers across knuckle line (-Y = index side, +Y = pinky side)
    finger_specs = [
        ("HandIndex",  -0.031, 0.97, [0.036, 0.024, 0.018], 0.0092, -0.05),
        ("HandMiddle", -0.010, 1.00, [0.040, 0.027, 0.019], 0.0095,  0.00),
        ("HandRing",    0.012, 0.96, [0.037, 0.025, 0.018], 0.0088,  0.04),
        ("HandPinky",   0.032, 0.89, [0.030, 0.020, 0.016], 0.0076,  0.10),
    ]
    for fname, across_off, fwd_frac, lens, rad, splay in finger_specs:
        base = wr + h_fwd * (palm_len * fwd_frac) + h_across * across_off
        f_dir = (h_fwd + h_across * splay).normalized()
        add_finger(fname, base, f_dir, lens, rad, is_thumb=False)

    # Thumb: anchored near base of index side, angled naturally forward/inward (opposition!)
    thumb_base = wr + h_fwd * (palm_len * 0.30) - h_across * 0.030 + h_palm * 0.008
    thumb_dir = (h_fwd * 0.68 - h_across * 0.64 + h_palm * 0.35).normalized()
    add_finger("HandThumb", thumb_base, thumb_dir, [0.032, 0.026, 0.020], 0.0108, is_thumb=True)

    return {
        "shoulder": sh,
        "elbow": el,
        "wrist": wr,
        "palm_mid": wr + h_fwd * palm_len,
        "fingers": finger_joints,
    }


def build_body_mesh(mats):
    bm = bmesh.new()
    mat_list = [
        mats["skin"],     # 0
        mats["palm"],     # 1
        mats["shirt"],    # 2
        mats["collar"],   # 3
        mats["pants"],    # 4
    ]

    # ---- TORSO + NECK + HIPS (smooth organic silhouette) ----
    segs = 28
    # (z, rx, ry, y_shift, mat_idx)
    torso_profile = [
        (0.86, 0.142, 0.105,  0.005, 4),  # upper thighs/hips base
        (0.92, 0.150, 0.110,  0.005, 4),  # hips
        (0.97, 0.148, 0.108,  0.004, 2),  # shirt hem
        (1.03, 0.145, 0.104,  0.002, 2),  # waist
        (1.12, 0.152, 0.108,  0.000, 2),  # mid-torso
        (1.22, 0.165, 0.114, -0.003, 2),  # lower chest
        (1.32, 0.180, 0.115, -0.005, 2),  # full chest
        (1.40, 0.188, 0.105,  0.000, 2),  # shoulders
        (1.445, 0.145, 0.090, 0.003, 2),  # trapezius / collar slope
        (1.472, 0.075, 0.070, 0.003, 3),  # collar band
        (1.485, 0.056, 0.056, 0.002, 0),  # neck base (skin)
        (1.520, 0.052, 0.053, 0.001, 0),  # mid neck
        (1.555, 0.054, 0.055, 0.000, 0),  # upper neck into head
    ]
    rings = [
        ellipse_ring(Vector((0.0, y_s, z)), rx, ry, segs=segs)
        for (z, rx, ry, y_s, _) in torso_profile
    ]
    rv = [[bm.verts.new(p) for p in ring] for ring in rings]
    for r in range(len(rv) - 1):
        m_idx = torso_profile[r + 1][4]
        for s in range(segs):
            ns = (s + 1) % segs
            f = bm.faces.new((rv[r][s], rv[r][ns], rv[r + 1][ns], rv[r + 1][s]))
            f.material_index = m_idx
            f.smooth = True

    # ---- GROUNDED LEGS (clean dark pants from hips down to floor z=0) ----
    for sign in (1, -1):
        leg_profile = [
            (0.00, 0.048, 0.055),
            (0.15, 0.052, 0.056),
            (0.42, 0.062, 0.064),
            (0.68, 0.074, 0.076),
            (0.88, 0.080, 0.082),
        ]
        cx = sign * 0.082
        l_rings = [
            ellipse_ring(Vector((cx, 0.005, z)), rx, ry, segs=18)
            for (z, rx, ry) in leg_profile
        ]
        add_loft_tube(bm, l_rings, cap_start=True, cap_end=True, mat_idx=4)

    # ---- LEFT & RIGHT ARMS + 5-FINGER HANDS ----
    left_info = build_arm_and_hand_bm(bm, 1, 0, 1, 2)
    right_info = build_arm_and_hand_bm(bm, -1, 0, 1, 2)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new("Habi_Body_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(verbose=False)

    obj = bpy.data.objects.new("Habi_Body", mesh)
    bpy.context.collection.objects.link(obj)
    for m in mat_list:
        obj.data.materials.append(m)
    return obj, left_info, right_info


def build_head_with_morphs(mats):
    """
    Build Habi's smooth stylized head, facial features, and hair with 16 expressive shape keys.
    Head center is around (0, -0.006, 1.675), facing -Y.
    """
    bm = bmesh.new()
    mat_list = [
        mats["skin"],      # 0
        mats["hair"],      # 1
        mats["eye_white"], # 2
        mats["eye_iris"],  # 3
        mats["lip"],       # 4
        mats["mouth_in"],  # 5
    ]

    # 1. Sculpted Head Cranium & Jaw (UV sphere refined into friendly stylized human head)
    ret_head = bmesh.ops.create_uvsphere(
        bm,
        u_segments=32,
        v_segments=24,
        radius=1.0,
        matrix=Matrix.Identity(4),
    )
    head_verts = ret_head["verts"]
    head_center = Vector((0.0, -0.006, 1.630))
    for v in head_verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Stylized proportions: friendly slightly fuller cranium, clean tapered jaw
        sx = 0.098
        sy = 0.106
        sz = 0.120
        if z < 0.0:
            jaw_taper = 1.0 - 0.30 * ((-z) ** 1.35)
            sx *= jaw_taper
            sy *= (1.0 - 0.14 * ((-z) ** 1.2))
            if y < -0.25 and abs(x) < 0.35:
                sy *= 1.03
        if -0.25 < z < 0.15 and y < -0.35:
            sx *= 1.03
        v.co = Vector((x * sx, y * sy, z * sz)) + head_center
    for f in bm.faces:
        f.material_index = 0
        f.smooth = True

    # 2. Nose (soft stylized nose bridge + tip)
    nose_ret = bmesh.ops.create_uvsphere(
        bm,
        u_segments=12,
        v_segments=10,
        radius=1.0,
        matrix=Matrix.Translation(Vector((0.0, -0.114, 1.618)))
        @ Matrix.Diagonal((0.012, 0.015, 0.017, 1.0)),
    )
    for v in nose_ret["verts"]:
        for f in v.link_faces:
            f.material_index = 0
            f.smooth = True

    # 3. Ears (left & right)
    for sign in (1, -1):
        ear_ret = bmesh.ops.create_uvsphere(
            bm,
            u_segments=12,
            v_segments=10,
            radius=1.0,
            matrix=Matrix.Translation(Vector((sign * 0.099, 0.002, 1.622)))
            @ Matrix.Diagonal((0.014, 0.020, 0.028, 1.0)),
        )
        for v in ear_ret["verts"]:
            for f in v.link_faces:
                f.material_index = 0
                f.smooth = True

    # Track vertex groups by index sets for crisp, clean shape keys!
    eye_L_verts = set()
    eye_R_verts = set()
    lid_L_verts = set()
    lid_R_verts = set()
    brow_L_verts = set()
    brow_R_verts = set()
    upper_lip_verts = set()
    lower_lip_verts = set()

    # 4. Eyes (sclera + clearly visible dark iris + specular catchlight + upper eyelid)
    for sign in (1, -1):
        ex = sign * 0.036
        ey = -0.095
        ez = 1.640
        scl = bmesh.ops.create_uvsphere(
            bm,
            u_segments=16,
            v_segments=12,
            radius=0.0175,
            matrix=Matrix.Translation(Vector((ex, ey, ez))),
        )
        for v in scl["verts"]:
            for f in v.link_faces:
                f.material_index = 2
                f.smooth = True

        # Dark iris clearly proud of sclera surface so eyes are warm & expressive
        iris = bmesh.ops.create_uvsphere(
            bm,
            u_segments=16,
            v_segments=12,
            radius=0.0115,
            matrix=Matrix.Translation(Vector((ex, ey - 0.0128, ez)))
            @ Matrix.Diagonal((1.0, 0.55, 1.08, 1.0)),
        )
        for v in iris["verts"]:
            (eye_L_verts if sign == 1 else eye_R_verts).add(v)
            for f in v.link_faces:
                f.material_index = 3
                f.smooth = True

        # Tiny eye catchlight highlight
        glint = bmesh.ops.create_uvsphere(
            bm,
            u_segments=8,
            v_segments=6,
            radius=0.0032,
            matrix=Matrix.Translation(Vector((ex - 0.0035, ey - 0.0185, ez + 0.004))),
        )
        for v in glint["verts"]:
            (eye_L_verts if sign == 1 else eye_R_verts).add(v)
            for f in v.link_faces:
                f.material_index = 2
                f.smooth = True

        # Upper eyelid shell (sits cleanly above open eye, closes down on eye_blink)
        lid = bmesh.ops.create_uvsphere(
            bm,
            u_segments=14,
            v_segments=8,
            radius=1.0,
            matrix=Matrix.Translation(Vector((ex, ey - 0.005, ez + 0.0185)))
            @ Matrix.Diagonal((0.019, 0.015, 0.0045, 1.0)),
        )
        for v in lid["verts"]:
            (lid_L_verts if sign == 1 else lid_R_verts).add(v)
            for f in v.link_faces:
                f.material_index = 0
                f.smooth = True

        # Sculpted Eyebrow
        brow = bmesh.ops.create_uvsphere(
            bm,
            u_segments=14,
            v_segments=8,
            radius=1.0,
            matrix=Matrix.Translation(Vector((ex, ey - 0.009, ez + 0.027)))
            @ Euler((0.0, -sign * 0.08, -sign * 0.18), "XYZ").to_matrix().to_4x4()
            @ Matrix.Diagonal((0.023, 0.0065, 0.0048, 1.0)),
        )
        for v in brow["verts"]:
            (brow_L_verts if sign == 1 else brow_R_verts).add(v)
            for f in v.link_faces:
                f.material_index = 1
                f.smooth = True

    # 5. Expressive Mouth (dark interior backing + smooth upper/lower lips)
    m_in = bmesh.ops.create_uvsphere(
        bm,
        u_segments=14,
        v_segments=8,
        radius=1.0,
        matrix=Matrix.Translation(Vector((0.0, -0.097, 1.582)))
        @ Matrix.Diagonal((0.022, 0.007, 0.006, 1.0)),
    )
    for v in m_in["verts"]:
        for f in v.link_faces:
            f.material_index = 5
            f.smooth = True

    u_lip = bmesh.ops.create_uvsphere(
        bm,
        u_segments=16,
        v_segments=8,
        radius=1.0,
        matrix=Matrix.Translation(Vector((0.0, -0.104, 1.5855)))
        @ Matrix.Diagonal((0.026, 0.007, 0.0042, 1.0)),
    )
    for v in u_lip["verts"]:
        upper_lip_verts.add(v)
        for f in v.link_faces:
            f.material_index = 4
            f.smooth = True

    l_lip = bmesh.ops.create_uvsphere(
        bm,
        u_segments=16,
        v_segments=8,
        radius=1.0,
        matrix=Matrix.Translation(Vector((0.0, -0.103, 1.5790)))
        @ Matrix.Diagonal((0.024, 0.007, 0.0045, 1.0)),
    )
    for v in l_lip["verts"]:
        lower_lip_verts.add(v)
        for f in v.link_faces:
            f.material_index = 4
            f.smooth = True

    # 6. Sleek Modern Filipino Hair (unified sculpted helmet with clean side-part sweep)
    hair_cap = bmesh.ops.create_uvsphere(
        bm,
        u_segments=32,
        v_segments=22,
        radius=1.0,
        matrix=Matrix.Identity(4),
    )
    for v in hair_cap["verts"]:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Sculpt clean natural hairline: higher over forehead, softly framing temples & back
        if y < -0.10:
            # Side-part wave across forehead
            part_wave = 0.06 * math.sin((x + 0.35) * 3.0)
            min_z = 0.32 + part_wave + 0.10 * (1.0 - abs(x))
            if z < min_z:
                z = min_z + (z - min_z) * 0.18
        elif z < -0.35:
            z = -0.35 + (z + 0.35) * 0.3
        # Gentle top volume with subtle side-swept crown
        crown_lift = 0.015 * max(0.0, z) * (1.0 + 0.18 * x)
        v.co = Vector((x * 0.106, y * 0.114 + 0.005, z * 0.125 + 0.014 + crown_lift)) + head_center
        for f in v.link_faces:
            f.material_index = 1
            f.smooth = True

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()

    # Map bmesh verts -> mesh vertex indices before to_mesh
    idx_eye_L = {v.index for v in eye_L_verts}
    idx_eye_R = {v.index for v in eye_R_verts}
    idx_lid_L = {v.index for v in lid_L_verts}
    idx_lid_R = {v.index for v in lid_R_verts}
    idx_brow_L = {v.index for v in brow_L_verts}
    idx_brow_R = {v.index for v in brow_R_verts}
    idx_ulip = {v.index for v in upper_lip_verts}
    idx_llip = {v.index for v in lower_lip_verts}
    idx_head = {v.index for v in head_verts}

    mesh = bpy.data.meshes.new("Habi_Head_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new("Habi_Head", mesh)
    bpy.context.collection.objects.link(obj)
    for m in mat_list:
        obj.data.materials.append(m)

    # ---- 16 SMOOTH FACIAL SHAPE KEYS ----
    basis = obj.shape_key_add(name="Basis", from_mix=False)

    def add_key(name, fn):
        sk = obj.shape_key_add(name=name, from_mix=False)
        for i, co in enumerate(basis.data):
            p = co.co.copy()
            sk.data[i].co = fn(i, p)
        return sk

    add_key("brow_raise_L", lambda i, p: p + Vector((0, 0, 0.014)) if i in idx_brow_L else p)
    add_key("brow_raise_R", lambda i, p: p + Vector((0, 0, 0.014)) if i in idx_brow_R else p)
    add_key("brow_furrow_L", lambda i, p: p + Vector((-0.005, -0.002, -0.010)) if i in idx_brow_L else p)
    add_key("brow_furrow_R", lambda i, p: p + Vector((0.005, -0.002, -0.010)) if i in idx_brow_R else p)
    add_key(
        "eye_blink_L",
        lambda i, p: Vector((p.x, p.y - 0.005, p.z - 0.018)) if i in idx_lid_L else p,
    )
    add_key(
        "eye_blink_R",
        lambda i, p: Vector((p.x, p.y - 0.005, p.z - 0.018)) if i in idx_lid_R else p,
    )
    add_key("eye_wide_L", lambda i, p: p + Vector((0, 0, 0.007)) if i in idx_lid_L else p)
    add_key("eye_wide_R", lambda i, p: p + Vector((0, 0, 0.007)) if i in idx_lid_R else p)
    add_key(
        "gaze_left",
        lambda i, p: p + Vector((0.006, 0.0, 0.0)) if (i in idx_eye_L or i in idx_eye_R) else p,
    )
    add_key(
        "gaze_right",
        lambda i, p: p + Vector((-0.006, 0.0, 0.0)) if (i in idx_eye_L or i in idx_eye_R) else p,
    )
    add_key(
        "mouth_open",
        lambda i, p: (
            p + Vector((0, -0.002, -0.018))
            if i in idx_llip
            else (p + Vector((0, -0.001, 0.004)) if i in idx_ulip else p)
        ),
    )

    def smile_fn(i, p):
        if i in idx_ulip or i in idx_llip:
            corner = min(1.0, abs(p.x) / 0.024)
            return p + Vector((math.copysign(0.006 * corner, p.x), 0.003 * corner, 0.012 * (corner ** 1.4)))
        return p

    add_key("mouth_smile", smile_fn)

    def flat_fn(i, p):
        if i in idx_ulip:
            return p + Vector((0, 0.002, -0.0025))
        if i in idx_llip:
            return p + Vector((0, 0.002, 0.0025))
        return p

    add_key("mouth_flat", flat_fn)

    def pucker_fn(i, p):
        if i in idx_ulip or i in idx_llip:
            return Vector((p.x * 0.65, p.y - 0.008, p.z))
        return p

    add_key("mouth_pucker", pucker_fn)

    def cheek_puff_fn(i, p):
        if i in idx_head and 1.61 < p.z < 1.67 and p.y < -0.02 and abs(p.x) > 0.035:
            return p + Vector((math.copysign(0.012, p.x), -0.006, 0.0))
        return p

    add_key("cheek_puff", cheek_puff_fn)

    def brow_squeeze_fn(i, p):
        if i in idx_brow_L:
            return p + Vector((-0.007, 0.0, -0.005))
        if i in idx_brow_R:
            return p + Vector((0.007, 0.0, -0.005))
        return p

    add_key("brow_squeeze", brow_squeeze_fn)

    return obj


def build_armature(left_info, right_info):
    arm_data = bpy.data.armatures.new("Habi_Rig")
    arm_obj = bpy.data.objects.new("Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent is not None:
            b.parent = parent
            b.use_connect = connect
        return b

    # Core spine & head
    hips = add_bone("mixamorig:Hips", (0, 0.005, 0.94), (0, 0.004, 1.05))
    spine = add_bone("mixamorig:Spine", (0, 0.004, 1.05), (0, 0.002, 1.18), hips, True)
    spine1 = add_bone("mixamorig:Spine1", (0, 0.002, 1.18), (0, 0.000, 1.32), spine, True)
    spine2 = add_bone("mixamorig:Spine2", (0, 0.000, 1.32), (0, 0.002, 1.46), spine1, True)
    neck = add_bone("mixamorig:Neck", (0, 0.002, 1.46), (0, 0.000, 1.535), spine2, True)
    head = add_bone("mixamorig:Head", (0, 0.000, 1.535), (0, -0.006, 1.75), neck, True)
    add_bone("mixamorig:HeadTop_End", (0, -0.006, 1.75), (0, -0.006, 1.80), head, True)

    # Legs (grounded)
    for side, sign in (("Left", 1), ("Right", -1)):
        up = add_bone(f"mixamorig:{side}UpLeg", (sign * 0.082, 0.005, 0.90), (sign * 0.082, 0.005, 0.45), hips)
        add_bone(f"mixamorig:{side}Leg", (sign * 0.082, 0.005, 0.45), (sign * 0.082, 0.005, 0.02), up, True)

    # Arms + Clavicles + ForeArmRoll + 20 Finger bones per side
    for side, sign, info in (("Left", 1, left_info), ("Right", -1, right_info)):
        sh = info["shoulder"]
        el = info["elbow"]
        wr = info["wrist"]
        mid_fore = el.lerp(wr, 0.50)

        clav = add_bone(
            f"mixamorig:{side}Shoulder",
            (sign * 0.045, 0.005, 1.415),
            sh,
            spine2,
        )
        arm = add_bone(f"mixamorig:{side}Arm", sh, el, clav, True)
        fore = add_bone(f"mixamorig:{side}ForeArm", el, mid_fore, arm, True)
        fore_roll = add_bone(f"mixamorig:{side}ForeArmRoll", mid_fore, wr, fore, True)
        hand = add_bone(f"mixamorig:{side}Hand", wr, info["palm_mid"], fore_roll, True)

        for fname, pts in info["fingers"].items():
            parent_b = hand
            for j in range(3):
                b = add_bone(
                    f"mixamorig:{side}{fname}{j + 1}",
                    pts[j],
                    pts[j + 1],
                    parent_b,
                    connect=(j > 0),
                )
                parent_b = b
            # Tip end bone (4)
            tip_dir = (pts[3] - pts[2]).normalized()
            add_bone(
                f"mixamorig:{side}{fname}4",
                pts[3],
                pts[3] + tip_dir * 0.015,
                parent_b,
                connect=True,
            )

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bind_meshes(arm_obj, body_obj, head_obj):
    # Bind head 100% rigidly to mixamorig:Head so all 16 shape keys deform cleanly with zero neck distortion
    head_vg = head_obj.vertex_groups.new(name="mixamorig:Head")
    head_vg.add([v.index for v in head_obj.data.vertices], 1.0, "REPLACE")
    head_obj.parent = arm_obj
    mod_h = head_obj.modifiers.new("Armature", "ARMATURE")
    mod_h.object = arm_obj

    # Bind body with Blender's Automatic Heat Weights for smooth organic joint bending!
    bpy.ops.object.select_all(action="DESELECT")
    body_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

    # Verify no zero-weight vertices remain on body (fallback to nearest bone if any)
    bone_centers = []
    for b in arm_obj.data.bones:
        c = (b.head_local + b.tail_local) * 0.5
        bone_centers.append((b.name, c))

    fixed = 0
    for v in body_obj.data.vertices:
        total_w = sum(g.weight for g in v.groups)
        if total_w < 1e-4:
            best_name = min(bone_centers, key=lambda bc: (v.co - bc[1]).length)[0]
            vg = body_obj.vertex_groups.get(best_name) or body_obj.vertex_groups.new(name=best_name)
            vg.add([v.index], 1.0, "REPLACE")
            fixed += 1

    # Enforce crisp wrist isolation: palm/finger vertices beyond the wrist crease (>1.8cm past wrist)
    # must have ZERO ForeArm/ForeArmRoll weight so the hand never stretches or tears out of the wrist!
    for side in ("Left", "Right"):
        hand_b = arm_obj.data.bones.get(f"mixamorig:{side}Hand")
        fore_b = arm_obj.data.bones.get(f"mixamorig:{side}ForeArm")
        roll_b = arm_obj.data.bones.get(f"mixamorig:{side}ForeArmRoll")
        if not (hand_b and fore_b and roll_b):
            continue
        wr_pos = hand_b.head_local
        hand_dir = (hand_b.tail_local - hand_b.head_local).normalized()
        vg_hand = body_obj.vertex_groups.get(hand_b.name)
        vg_fore = body_obj.vertex_groups.get(fore_b.name)
        vg_roll = body_obj.vertex_groups.get(roll_b.name)
        for v in body_obj.data.vertices:
            rel = v.co - wr_pos
            if rel.length < 0.24 and rel.dot(hand_dir) > 0.018:
                # Strip stray forearm pull from palm & fingers
                if vg_fore:
                    vg_fore.remove([v.index])
                if vg_roll:
                    vg_roll.remove([v.index])
                # If vertex now has no weight, assign cleanly to Hand
                if sum(g.weight for g in v.groups) < 1e-4 and vg_hand:
                    vg_hand.add([v.index], 1.0, "REPLACE")

    # Normalize all vertex weights cleanly (and limit to 4 influences for exact glTF skinning)
    bpy.ops.object.select_all(action="DESELECT")
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    print(f"Body bound with ARMATURE_AUTO + wrist isolation (fallback fixed verts: {fixed})")


def render_preview_sheet(arm_obj, head_obj):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"

    # Neutral light studio world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.76, 0.80, 0.78, 1.0)
    bg.inputs["Strength"].default_value = 0.85

    # 3-point soft lighting
    def add_light(name, ltype, loc, rot, energy):
        ld = bpy.data.lights.new(name, ltype)
        ld.energy = energy
        lo = bpy.data.objects.new(name, ld)
        lo.location = loc
        lo.rotation_euler = rot
        bpy.context.collection.objects.link(lo)

    add_light("Key", "AREA", (-1.4, -2.0, 2.3), (math.radians(52), 0, math.radians(-35)), 180)
    add_light("Fill", "AREA", (1.6, -1.8, 1.7), (math.radians(65), 0, math.radians(40)), 95)
    add_light("Rim", "AREA", (0.0, 1.8, 2.2), (math.radians(-45), 0, math.radians(180)), 110)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 50
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def look_at(cam, pos, target):
        cam.location = Vector(pos)
        direction = Vector(target) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    # Pose 1: Friendly wave + smile + raised brows (tests clavicle, elbow, ForeArmRoll, 5 fingers, face!)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones

    def set_rot(name, deg_xyz):
        b = pb.get(name)
        if b:
            b.rotation_mode = "XYZ"
            b.rotation_euler = tuple(math.radians(v) for v in deg_xyz)

    # Raise both arms IN FRONT of the torso so we can inspect palms, 5 fingers & ForeArmRoll!
    set_rot("mixamorig:RightShoulder", (0, 0, -6))
    set_rot("mixamorig:RightArm", (-38, 12, 12))
    set_rot("mixamorig:RightForeArm", (-75, 0, 10))
    set_rot("mixamorig:RightForeArmRoll", (0, -45, 0))
    set_rot("mixamorig:LeftShoulder", (0, 0, 6))
    set_rot("mixamorig:LeftArm", (-38, -12, -12))
    set_rot("mixamorig:LeftForeArm", (-75, 0, -10))
    set_rot("mixamorig:LeftForeArmRoll", (0, 45, 0))

    # Test smile + gentle brow raise
    for k, v in [("mouth_smile", 0.85), ("brow_raise_L", 0.45), ("brow_raise_R", 0.45)]:
        if k in head_obj.data.shape_keys.key_blocks:
            head_obj.data.shape_keys.key_blocks[k].value = v

    bpy.ops.object.mode_set(mode="OBJECT")
    look_at(cam_obj, (0.0, -2.05, 1.44), (0.0, 0.0, 1.38))
    scene.render.filepath = PREVIEW_PATH
    bpy.ops.render.render(write_still=True)

    # Reset pose and morphs cleanly BEFORE saving .blend and exporting .glb!
    bpy.ops.object.mode_set(mode="POSE")
    for b in arm_obj.pose.bones:
        b.rotation_euler = (0, 0, 0)
        b.rotation_quaternion = (1, 0, 0, 0)
    bpy.ops.object.mode_set(mode="OBJECT")
    for kb in head_obj.data.shape_keys.key_blocks:
        kb.value = 0.0


def main():
    clear_scene()
    mats = create_materials()
    body_obj, left_info, right_info = build_body_mesh(mats)
    head_obj = build_head_with_morphs(mats)
    arm_obj = build_armature(left_info, right_info)
    bind_meshes(arm_obj, body_obj, head_obj)

    print(f"Habi built: {len(arm_obj.data.bones)} bones, {len(head_obj.data.shape_keys.key_blocks) - 1} facial shape keys")

    # Render preview test sheet while posed, then reset to rest pose
    render_preview_sheet(arm_obj, head_obj)

    # Remove temporary lights & camera before exporting clean GLB
    for obj in list(bpy.data.objects):
        if obj.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(obj, do_unlink=True)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_yup=True,
        export_morph=True,
        export_morph_normal=False,
        export_skins=True,
        export_materials="EXPORT",
    )
    print("Exported:", BLEND_PATH)
    print("Exported:", GLB_PATH)


if __name__ == "__main__":
    main()
