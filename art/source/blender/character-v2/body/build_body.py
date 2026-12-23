"""Build character-v2.blend: MPFB human, tailored pack garments, card hair, baked textures.

  BLENDER_USER_RESOURCES=<private config with MPFB> CHAR_PACKS=<unzipped CC0 packs> CHAR_POLY=<Poly Haven maps> \
    blender -b --factory-startup --python-exit-code 1 -P build_body.py
"""
import os
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from meshkit import activate, bvh, copy_weights, delete_faces, join, make_object, points, set_points, smoothstep  # noqa: E402
from bake import set_attribute  # noqa: E402
import collar  # noqa: E402
import garments  # noqa: E402
import render  # noqa: E402
import textures  # noqa: E402
import hair  # noqa: E402

PACKS = Path(os.environ['CHAR_PACKS'])
SYSTEM = PACKS / 'makehuman_system_assets'

MACRO = dict(gender=1, age=.47, muscle=.46, weight=.40, proportions=.55, height=.42,
             race=dict(asian=.34, caucasian=.46, african=.20))
SCALP_HEIGHT = 1.705  # working size; garment numbers are written for it
HEIGHT = 1.725  # finished, in shoes, to the top of the hair

# Read off the reference photo: soft oval face with full cheeks, short upper lip, standing ears, broad nose tip.
FACE = {
    'head/head-oval': .40,
    'forehead/forehead-scale-vert-decr': .2, 'forehead/forehead-temple-incr': .15,
    'chin/chin-width-decr': .35, 'chin/chin-bones-decr': .35, 'chin/chin-prominent-incr': .15,
    'nose/nose-width2-incr': .2, 'nose/nose-width3-incr': .35, 'nose/nose-flaring-incr': .3,
    'nose/nose-point-width-incr': .3, 'nose/nose-scale-vert-decr': .05,
    'mouth/mouth-angles-up': .55, 'mouth/mouth-upperlip-volume-decr': .5, 'mouth/mouth-lowerlip-volume-decr': .5,
    'mouth/mouth-dimples-in': .3, 'neck/neck-scale-horiz-incr': .25,
}
MOUTH_HALF, MOUTH_LIFT, JAW_WIDEN = .0372, .0045, .035  # metres, metres, fraction
BUILD = {'torso/measure-shoulder-dist-decr': 1, 'torso/torso-vshape-decr': .25, 'torso/torso-scale-horiz-decr': .20}
for side in 'lr':
    BUILD |= {f'arms/{side}-upperarm-shoulder-muscle-decr': .5, f'hands/{side}-hand-fingers-distance-decr': .8,
              f'hands/{side}-hand-fingers-diameter-decr': .35}
    FACE |= {f'ears/{side}-ear-wing-incr': .85, f'ears/{side}-ear-scale-incr': .25,
             f'cheek/{side}-cheek-bones-incr': .15, f'cheek/{side}-cheek-volume-incr': .15}

ASSETS = {
    'Eyes': 'eyes/low-poly/low-poly', 'Suit': 'clothes/male_casualsuit01/male_casualsuit01',
    'Shoes': 'clothes/shoes06/shoes06', 'Trousers': '../pants01/clothes/toigo_wool_pants/toigo_wool_pants',
}


def make_human():
    """MPFB body, face targets, game_engine rig and fitted pack garments, all as plain weighted meshes."""
    bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.locationservice import LocationService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    body = HumanService.create_human(macro_detail_dict=MACRO, scale=.1)
    for name, weight in (FACE | BUILD).items():
        path = LocationService.get_mpfb_data('targets') + f'/{name}.target.gz'
        assert os.path.exists(path), path
        TargetService.load_target(body, path, weight=weight)
    rig = HumanService.add_builtin_rig(body, 'game_engine')
    parts = {'Body': body}
    for name, fragment in ASSETS.items():
        parts[name] = HumanService.add_mhclo_asset(
            str(SYSTEM / f'{fragment}.mhclo'), body, asset_type='Eyes' if name == 'Eyes' else 'Clothes',
            subdiv_levels=0, material_type='GAMEENGINE')
    for name, obj in parts.items():
        obj.name = name
        activate(obj)
        if obj.data.shape_keys:
            bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for modifier in list(obj.modifiers):
            if modifier.type != 'ARMATURE':
                obj.modifiers.remove(modifier)
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    rig.name = 'Rig'
    group = body.vertex_groups['body'].index
    core = {v.index for v in body.data.vertices if any(g.group == group for g in v.groups)}
    delete_faces(body, lambda f: all(v.index in core for v in f.verts))
    rebind(rig, parts)
    floor, top = points(parts['Shoes'])[:, 2].min(), points(body)[:, 2].max()
    scale = SCALP_HEIGHT / (top - floor)
    for obj in [rig, *parts.values()]:
        obj.parent = None
        obj.matrix_world = Matrix.Scale(scale, 4) @ Matrix.Translation((0, 0, -floor))
        activate(obj)
        bpy.ops.object.transform_apply()
    for obj in parts.values():
        obj.parent = rig
    sculpt_face(body, points(parts['Eyes'])[:, 2].mean())
    return rig, parts


def sculpt_face(body, eye_z):
    """Move the features to the proportions measured on the photo, which the slider targets cannot reach together."""
    co = points(body)
    lips = np.array([v[:] for v in lip_points(body)])
    x, y, z = co.T.copy()
    mouth = lips[:, 2].mean()
    front = smoothstep(-.075, -.105, y) * (z > mouth - .05)
    near = np.exp(-(x / .040) ** 4 - ((z - mouth) / .019) ** 4) * front
    grow = MOUTH_HALF / np.abs(lips[:, 0]).max()
    co[:, 0] = x * (1 + (grow - 1) * near)
    co[:, 2] += MOUTH_LIFT * np.exp(-(x / .045) ** 4 - ((z - mouth) / .022) ** 2) * front
    # The cheek stays round where the wider mouth pushes into it.
    co[:, 1] += .0035 * near * smoothstep(.020, .034, np.abs(co[:, 0]))
    jaw = np.exp(-((z - mouth + .004) / .030) ** 2) * smoothstep(.030, .055, np.abs(x)) * smoothstep(.02, -.03, y) * (z > 1.45)
    co[:, 0] *= 1 + JAW_WIDEN * jaw
    set_points(body, co)


def rebind(rig, parts):
    """Bake a relaxed stance into the meshes and make it the rest pose."""
    render.pose(rig, 'bind')
    for obj in parts.values():
        activate(obj)
        smooth = obj.modifiers.new('Relax', 'CORRECTIVE_SMOOTH')
        smooth.factor, smooth.iterations, smooth.smooth_type = .5, 14 if obj.name in ('Suit', 'Trousers') else 4, 'LENGTH_WEIGHTED'
        for modifier in [m.name for m in obj.modifiers]:
            bpy.ops.object.modifier_apply(modifier=modifier)
    activate(rig)
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    for obj in parts.values():
        obj.modifiers.new('Armature', 'ARMATURE').object = rig


def cull_body(body, clothing, scalp, face):
    """Delete every body face that clothing hides; only head, neck, open collar and hands survive."""
    groups = {g.index: g.name for g in body.vertex_groups}
    fingers = ('hand_', 'thumb', 'index', 'middle', 'ring_', 'pinky')
    weight = [sum(g.weight for g in v.groups if groups[g.group] in ('head', 'neck_01') or groups[g.group].startswith(fingers))
              for v in body.data.vertices]
    trees = [bvh(o) for o in clothing]
    own = bvh(body)
    rays = [Vector(d) for d in hair.fibonacci(90)]

    def visible(face):
        centre = face.calc_center_median()
        head = max(weight[v.index] for v in face.verts) > .35
        opening = centre.z > 1.27 and abs(centre.x) < .10 and face.normal.y < .3
        if not head and not opening:
            return False
        start = centre + face.normal * .0015
        out = [d for d in rays if d.dot(face.normal) > .15]
        if own.ray_cast(start, face.normal, .3)[0] is None and any(
                all(t.ray_cast(start, d, .5)[0] is None for t in trees) for d in out):
            return True
        return any(own.ray_cast(start, d, .5)[0] is None and all(t.ray_cast(start, d, .5)[0] is None for t in trees) for d in out)

    import bmesh
    bm = bmesh.new()
    bm.from_mesh(body.data)
    keep = {f.index for f in bm.faces if visible(f)}
    for f in bm.faces:  # the inner lips close the gap at the mouth
        c = f.calc_center_median()
        if abs(c.x) < face['corner'] + .002 and abs(c.z - slit(face, c.x)) < .012 and c.y < face['eye'][1]:
            keep.add(f.index)
    for _ in range(2):  # margin for when the garment slides over the skin
        keep |= {g.index for f in bm.faces if f.index in keep for v in f.verts for g in v.link_faces
                 if max(weight[w.index] for w in g.verts) > .02 or g.calc_center_median().z > 1.27}
    bm.free()
    # The scalp well inside the hairline sits under an opaque hair shell.
    delete_faces(body, lambda f: f.index in keep and min(
        scalp.inside(np.array([v.co[:] for v in f.verts]) - hair.CENTRE)) < 16)
    skin_count = len(body.data.vertices)
    mouth_plug(body, face)
    tree = bvh(body)
    inner = [float(abs(v.co.x) < face['corner'] and abs(v.co.z - slit(face, v.co.x)) < .012 and v.co.y < face['eye'][1] + .02 and (v.index >= skin_count or tree.ray_cast(v.co + Vector((0, -.0006, 0)), Vector((0, -1, 0)), .04)[0] is not None))
             for v in body.data.vertices]
    set_attribute(body, 'inner', inner)
    co = points(body)
    hidden = body.vertex_groups.new(name='budget')
    for v in body.data.vertices:
        hidden.add([v.index], 1. if co[v.index, 2] < 1.2 or co[v.index, 1] > -.03 or co[v.index, 2] < 1.46 else .0, 'REPLACE')
    activate(body)
    thin = body.modifiers.new('Budget', 'DECIMATE')
    thin.ratio, thin.vertex_group = .74, 'budget'
    bpy.ops.object.modifier_move_to_index(modifier='Budget', index=0)
    bpy.ops.object.modifier_apply(modifier='Budget')


def mouth_plug(body, face):
    """A small dark strip behind the lips, so the slit never shows daylight through the open head."""
    tree, columns, levels = bvh(body), np.linspace(-1, 1, 17) * (face['corner'] - .0012), (-.007, -.0025, .0025, .007)
    verts = []
    for dz in levels:
        for x in columns:
            z = slit(face, x) + dz * (1 - .55 * abs(x) / face['corner'])
            hits = [tree.ray_cast(Vector((x, -.6, z + d)), Vector((0, 1, 0)))[0] for d in (-.003, 0, .003)]
            verts.append((x, max(h.y for h in hits if h and h.y < face['eye'][1] + .03) + .0025, z))
    n = len(columns)
    faces = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(levels) - 1) for i in range(n - 1)]
    plug = make_object('Plug', verts, faces, [c for f in faces for c in ((.005, .005), (.006, .005), (.006, .006), (.005, .006))])
    plug.data.uv_layers.active.name = body.data.uv_layers.active.name
    plug.vertex_groups.new(name='head').add(range(len(verts)), 1, 'REPLACE')
    join(body, plug)


def lip_points(body):
    index = body.vertex_groups['lips'].index
    return [v.co.copy() for v in body.data.vertices if any(g.group == index and g.weight > .5 for g in v.groups)]


def slit(face, x):
    """Height of the line between the lips; it climbs towards the corners."""
    return np.polyval(face['line'], np.asarray(x) ** 2)


def landmarks(tree, eye, lips):
    """Heights of nose base, mouth and chin on the midline."""
    mouth = float(np.mean([v.z for v in lips]))
    line = {}
    for z in np.arange(mouth - .07, mouth + .05, .001):
        hit = tree.ray_cast(Vector((0, -.6, z)), Vector((0, 1, 0)))[0]
        if hit:
            line[z] = hit.y
    slit0 = max((z for z in line if abs(z - mouth) < .008), key=line.get)
    tip = min((z for z in line if z > slit0 + .01), key=line.get)
    nose = max((z for z in line if slit0 + .006 < z < tip), key=lambda z: line[z] + .35 * z)
    chin = min((z for z in line if z < slit0 - .015), key=lambda z: line[z] + .1 * z)
    # Trace the parting from the middle to the corner: the deepest point between the lips.
    points_ = np.array([v[:] for v in lips])
    corner = points_[np.abs(points_[:, 0]).argmax()]
    xs, zs = [0.] * 3 + [abs(corner[0])] * 4, [slit0] * 3 + [corner[2]] * 4
    for x in np.linspace(.004, abs(corner[0]) * .85, 12):
        guess = slit0 + (corner[2] - slit0) * (x / corner[0]) ** 2
        xs.append(x)
        zs.append(mouth_z(tree, x, guess))
    line = np.polyfit(np.array(xs) ** 2, zs, 2)
    top = [(x, max(v[2] for v in points_ if abs(abs(v[0]) - x) < .0025)) for x in np.linspace(0, abs(corner[0]) - .001, 14)]
    return dict(eye=eye, mouth=slit0, nose=nose, chin=chin, corner=abs(corner[0]), line=line, top=np.array(top))


def mouth_z(tree, x, guess):
    depth = {}
    for z in guess + np.arange(-.003, .0031, .0005):
        hit = tree.ray_cast(Vector((x, -.6, z)), Vector((0, 1, 0)))[0]
        depth[z] = hit.y if hit else -1
    return max(depth, key=depth.get)


def build_geometry():
    rig, parts = make_human()
    body, shoes, trousers = parts['Body'], parts['Shoes'], parts['Trousers']
    suit_points = points(parts['Suit'])
    skin = bvh(body)
    shirt = garments.split_suit(parts['Suit'])
    garments.tailor_seams(shirt)
    jeans = suit_points[(suit_points[:, 2] < garments.FIT['belt'] + .01) & (np.abs(suit_points[:, 0]) < .185)]  # no sleeves
    garments.tuck(shirt, jeans)
    garments.cuffs(shirt, rig)
    collar.name_panels(shirt)
    collar.ease_armpits(shirt, rig)
    grain = collar.Grain(shirt, rig)
    leaf, band = collar.rebuild_neck(shirt, skin, rig)
    collar.finish(shirt, leaf, band)
    sculpt = garments.shape_trousers(trousers, jeans, rig)
    belt, buckle, loops = garments.make_belt(trousers, rig)
    buttons = garments.make_buttons(shirt, rig)
    soles, laces = garments.shape_shoes(shoes, rig)
    garments.clear_shoes(shoes, trousers, sculpt)
    garments.seat_wrists(body)
    eyes = points(parts['Eyes'])
    eye = eyes[eyes[:, 0] > 0]
    eye = np.array([eye[:, 0].mean(), eye[:, 1].min(), eye[:, 2].mean()])
    hair.CENTRE[:] = 0, eye[1] + .0955, eye[2] + .018
    garments.find_ear(body)
    frame, lens = garments.make_glasses(eye, skin, rig)
    scalp, shell, cards = hair.make_hair(skin, rig)
    brows = hair.facial_cards(skin, eye).build('Hair')
    face = landmarks(skin, eye, lip_points(body))
    cull_body(body, [shirt], scalp, face)
    parts = dict(Body=body, Eyes=parts['Eyes'], Shirt=shirt, Trousers=trousers, Sculpt=sculpt, Belt=belt, Buckle=buckle,
                 Loops=loops, Buttons=buttons, Shoes=shoes, Frame=frame, Lens=lens, Laces=laces, Soles=soles, Shell=shell, Cards=cards, Brows=brows)
    for name in ('Buckle', 'Loops', 'Buttons', 'Frame'):
        activate(parts[name])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
    for name in ('Shell', 'Cards', 'Brows'):
        garments.rigid(parts[name], rig, 'head')
    for name, obj in parts.items():
        obj.name = name
        obj.data.calc_loop_triangles()
        print(f'{name:9} {len(obj.data.loop_triangles):6} tris')
    return rig, parts, dict(eye=eye, scalp=scalp, skin_tree=skin, face=face,
                            shirt=dict(placket=collar.MIDDLE, notch=collar.FOLD[0, 1], pocket=1.318, grain=grain))


POLY = Path(os.environ['CHAR_POLY'])
SOURCES = dict(
    photo=PACKS / 'skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage.png',
    relief=PACKS / 'skins02/skins/mindfront_skin_male_african_middleage/skin_male_african_middleage_NRM.png',
    even=SYSTEM / 'skins/young_asian_male/young_lightskinned_male_diffuse3.png',
    eye=SYSTEM / 'eyes/materials/brown_eye.png',
    shirt=SYSTEM / 'clothes/male_casualsuit01/male_casualsuit01_diffuse.png',
    shirt_normal=SYSTEM / 'clothes/male_casualsuit01/male_casualsuit01_normal.png',
    poplin_normal=POLY / 'stretch_poplin_nor_gl_1k.jpg', suiting_normal=POLY / 'terlenka_nor_gl_1k.jpg',
    leather_normal=POLY / 'brown_leather_nor_gl_1k.jpg')
LEAVES = [('head', 'head_leaf')] + [(f'ball_{s}', f'ball_leaf_{s}') for s in 'lr'] + [
    (f'{f}_03_{s}', f'{f}_04_leaf_{s}') for s in 'lr' for f in ('thumb', 'index', 'middle', 'ring', 'pinky')]


def finish_rig(rig):
    """Match the Mesh2Motion joint list: lower-case root and non-deforming leaf bones."""
    rig.data.bones['Root'].name = 'root'
    activate(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for parent, name in LEAVES:
        end = rig.data.edit_bones[parent]
        leaf = rig.data.edit_bones.new(name)
        leaf.head, leaf.tail = end.tail, end.tail + (end.tail - end.head).normalized() * .015
        leaf.roll, leaf.parent, leaf.use_deform = end.roll, end, False
    bpy.ops.object.mode_set(mode='OBJECT')


def relax_weights(obj, amount, rounds):
    """Average skin weights with their neighbours, by amount (0..1) per vertex."""
    n, names = len(obj.data.vertices), [g.name for g in obj.vertex_groups]
    table = np.zeros((n, len(names)))
    for v in obj.data.vertices:
        for g in v.groups:
            table[v.index, g.group] = g.weight
    table /= np.maximum(table.sum(1, keepdims=True), 1e-9)
    pairs = np.array([e.vertices[:] for e in obj.data.edges])
    # Neighbours count by nearness, so slivers move together; coincident seam vertices share one weight.
    co = points(obj)
    near = 1 / (np.linalg.norm(co[pairs[:, 0]] - co[pairs[:, 1]], axis=1) + .004)
    for _ in range(rounds):
        total, count = np.zeros_like(table), np.zeros(n)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(total, pairs[:, a], table[pairs[:, b]] * near[:, None])
            np.add.at(count, pairs[:, a], near)
        mean = total / np.maximum(count, 1e-9)[:, None]
        table += (mean - table) * amount[:, None]
    for column, group in enumerate(obj.vertex_groups):
        for index in np.nonzero(amount > 0)[0]:
            weight = table[index, column]
            if weight > .004:
                group.add([int(index)], float(weight), 'REPLACE')
            else:
                group.remove([int(index)])


def ease_joints(rig, joined):
    """Spread the bend over more cloth where the pack weights change too fast."""
    trousers, shirt = joined['Trousers'], joined['Shirt']
    co = points(trousers)
    hip = rig.data.bones['thigh_l'].head_local.z
    seat = smoothstep(hip - .21, hip - .15, co[:, 2]) * smoothstep(hip + .035, hip - .02, co[:, 2])
    relax_weights(trousers, seat * smoothstep(.105, .055, np.abs(co[:, 0])), 40)
    fold = smoothstep(hip - .10, hip - .03, co[:, 2]) * smoothstep(hip + .10, hip + .05, co[:, 2]) * (co[:, 1] < .03)
    relax_weights(trousers, .7 * fold, 20)
    knee = rig.data.bones['calf_l'].head_local.z
    relax_weights(trousers, .7 * smoothstep(.13, .05, np.abs(co[:, 2] - knee)), 14)
    co = points(shirt)
    pit = np.array(rig.data.bones['upperarm_l'].head_local) + [-.005, .0, -.075]
    away = np.linalg.norm((np.c_[np.abs(co[:, 0]), co[:, 1:]] - pit) * [1, .8, .9], axis=1)
    relax_weights(shirt, .95 * smoothstep(.18, .07, away), 80)
    # Below the armhole the side of the body does not follow the arm.
    panel = np.array([d.value for d in shirt.data.attributes['panel'].data])
    arms = [g for g in shirt.vertex_groups if g.name.startswith(('upperarm', 'lowerarm'))]
    for index in {v for p in shirt.data.polygons if panel[p.index] == 0 for v in p.vertices}:
        share = float(smoothstep(pit[2] - .19, pit[2] - .12, co[index, 2]))
        for group in arms if share < 1 else ():
            if any(g.group == group.index for g in shirt.data.vertices[index].groups):
                group.add([index], group.weight(index) * share, 'REPLACE')
    # Each cuff turns with the forearm as one stiff tube.
    cuff = np.array([d.value for d in shirt.data.attributes['cuff'].data])
    for side, sign in (('l', 1), ('r', -1)):
        band = np.nonzero((cuff < .075) & (co[:, 0] * sign > .15))[0]
        for index in band:
            stiff = float(smoothstep(.075, .058, cuff[index]))
            for group in shirt.vertex_groups:
                try:
                    old = group.weight(int(index))
                except RuntimeError:
                    old = 0
                new = old * (1 - stiff) + stiff * (group.name == f'lowerarm_{side}')
                if new > .001:
                    group.add([int(index)], new, 'REPLACE')
                elif old:
                    group.remove([int(index)])


def clean_weights(rig, joined):
    """Deform bones only, at most four influences, normalised."""
    for obj in joined.values():
        for group in list(obj.vertex_groups):
            if group.name not in rig.data.bones:
                obj.vertex_groups.remove(group)
        activate(obj)
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
        assert all(sum(g.weight for g in v.groups) > .99 for v in obj.data.vertices), obj.name


def set_height(rig, joined):
    """Scale the finished figure so the top of the hair stands at HEIGHT."""
    scale = HEIGHT / max(points(o)[:, 2].max() for o in joined.values())
    for obj in (rig, *joined.values()):
        obj.data.transform(Matrix.Scale(scale, 4))
        obj.data.update() if obj is not rig else None
    print(f'scaled by {scale:.4f} to {HEIGHT} m')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rig, parts, info = build_geometry()
    sculpt = parts.pop('Sculpt')
    joined = textures.assemble(parts)
    ease_joints(rig, joined)
    textures.texture_all(joined, rig, sculpt, info, SOURCES, HERE / 'textures')
    bpy.data.objects.remove(sculpt)
    finish_rig(rig)
    clean_weights(rig, joined)
    for obj in list(bpy.data.objects):
        if obj is not rig and obj not in joined.values():
            bpy.data.objects.remove(obj)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    total = 0
    for obj in joined.values():
        obj.data.calc_loop_triangles()
        total += len(obj.data.loop_triangles)
        print(f'{obj.name:9} {len(obj.data.loop_triangles):6} tris')
    print('TOTAL', total, 'tris,', len(rig.data.bones), 'bones')
    set_height(rig, joined)
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE.parent / 'character-v2.blend'), compress=True, relative_remap=True)


if __name__ == '__main__':
    main()
