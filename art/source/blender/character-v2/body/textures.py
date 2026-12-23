"""Join parts per material, lay out the atlases, bake and paint them, and build the five game materials."""
import os
from pathlib import Path

import bpy
import numpy as np

import atlas
import bake
import paint
from meshkit import activate, join, points

ROLES = {'Skin': ('Body', 'Eyes'), 'Shirt': ('Shirt', 'Buttons'), 'Trousers': ('Trousers', 'Loops'),
         'Gear': ('Belt', 'Buckle', 'Shoes', 'Frame', 'Lens'), 'Hair': ('Cards', 'Shell', 'Brows')}
DRAFT = int(os.environ.get('CHAR_DRAFT', 1))  # 2 bakes at half size for quick looks
SIZES = {'Skin': 2048 // DRAFT, 'Shirt': 2048 // DRAFT, 'Trousers': 2048 // DRAFT, 'Gear': 1024, 'Hair': 1024}


def group_weight(obj, name):
    index = obj.vertex_groups[name].index if name in obj.vertex_groups else -1
    return [sum(g.weight for g in v.groups if g.group == index) for v in obj.data.vertices]


def smart_uv(obj):
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.01)
    bpy.ops.object.mode_set(mode='OBJECT')


def assemble(parts):
    """One object per material, each vertex tagged with its part number."""
    for name in ('Buttons', 'Loops', 'Belt', 'Buckle', 'Frame', 'Lens'):
        smart_uv(parts[name])
    joined = {}
    for role, names in ROLES.items():
        for number, name in enumerate(names):
            obj = parts[name]
            obj.data.uv_layers.active.name = 'Source'
            bake.set_attribute(obj, 'part', [number] * len(obj.data.vertices))
        obj = joined[role] = join(*[parts[n] for n in names])
        obj.name = obj.data.name = role
    skin = joined['Skin']
    for attribute, group in (('lips', 'lips'), ('nail', 'fingernails'), ('ears', 'ears')):
        bake.set_attribute(skin, attribute, group_weight(skin, group))
    gear = joined['Gear']
    height = points(gear)[:, 2]
    bake.set_attribute(gear, 'sole', height)
    return joined


def density(obj):
    """UV units per metre of the Atlas layer."""
    layer = obj.data.uv_layers['Atlas'].data
    flat = area = 0
    for p in obj.data.polygons:
        q = [layer[l].uv for l in p.loop_indices]
        flat += abs(sum(a.x * b.y - b.x * a.y for a, b in zip(q, q[1:] + q[:1]))) / 2
        area += p.area
    return (flat / area) ** .5


def layout(joined, rig):
    for role in ('Skin', 'Shirt', 'Trousers', 'Gear'):
        obj = joined[role]
        bake.ensure_atlas(obj)
        if role in ('Shirt', 'Trousers'):
            activate(obj)
            if role == 'Trousers':
                trouser_seams(obj, rig)
            bake.unwrap(obj)
        islands = bake.equalise(obj)
        co = points(obj)
        part = np.array([d.value for d in obj.data.attributes['part'].data])
        if role == 'Shirt':
            up = co[:, 2].copy()
            for sign, side in ((1, 'l'), (-1, 'r')):
                a, b = (np.array(rig.data.bones[f'{n}_{side}'].head_local) for n in ('upperarm', 'hand'))
                axis = (b - a) / np.linalg.norm(b - a)
                sleeves = {v for i in islands for f in i for v in obj.data.polygons[f].vertices
                           if min(co[w][0] * sign for g in i for w in obj.data.polygons[g].vertices) > .10}
                index = np.array(sorted(sleeves), int)
                if len(index):
                    up[index] = -(co[index] - a) @ axis
            bake.orient(obj, islands, up, np.exp(-((co[:, 0] - .004) / .035) ** 2))  # the placket and spine set the grain
        elif role == 'Trousers':
            bake.orient(obj, islands, co[:, 2])
        elif role == 'Skin':
            heavy = [np.mean([co[v][2] for f in i for v in obj.data.polygons[f].vertices]) for i in islands]
            bake.island_transform(obj, islands, scale_for=lambda k, i: 1 if heavy[k] > 1.3 else .72)
        elif role == 'Gear':
            kind = [part[obj.data.polygons[i[0]].vertices[0]] for i in islands]
            bake.island_transform(obj, islands, scale_for=lambda k, i: {0: .8, 1: 1.3, 2: 1, 3: 1.2, 4: 1}[int(round(kind[k]))])
        bake.pack(obj, rotate=role in ('Gear', 'Skin'))


def trouser_seams(obj, rig):
    """Cut along the side seam and inseam so each leg opens into a front and a back panel."""
    import bmesh
    from garments import leg_frame
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    co = np.array([f.calc_center_median()[:] for f in bm.faces])
    offset = leg_frame(co, rig)
    low = co[:, 2] < .80
    front = np.where(low, offset[:, 1] + .004 < 0, co[:, 1] + .022 < 0)
    right = co[:, 0] > 0
    for edge in bm.edges:
        if len(edge.link_faces) == 2:
            a, b = (f.index for f in edge.link_faces)
            edge.seam = bool(front[a] != front[b] or right[a] != right[b])
    bm.to_mesh(obj.data)
    bm.free()


def stripe_phase(shirt):
    """Per-corner phase that centres a gap between stripes on the placket and on every other panel."""
    mesh = shirt.data
    layer = mesh.uv_layers['Atlas'].data
    mesh.uv_layers.active = mesh.uv_layers['Atlas']
    scale = density(shirt)
    co = points(shirt)
    phase = np.zeros(len(mesh.loops), np.float32)
    for island in bake.uv_islands(mesh):
        loops = [l for f in island for l in mesh.polygons[f].loop_indices]
        x = np.array([co[mesh.loops[l].vertex_index][0] for l in loops])
        u = np.array([layer[l].uv.x for l in loops])
        centre = u[np.abs(x) < .008].mean() if (np.abs(x) < .008).any() else u.mean()
        phase[loops] = .0205 * 20.5 - centre / scale
    bake.set_attribute(shirt, 'stripe', phase, 'CORNER')


def material(name, folder, base, normal, orm, cutout=False):
    files = {k: atlas.save(v, folder / f'{name.lower()}-{k}.webp', k != 'base') for k, v in (('base', base), ('normal', normal), ('orm', orm))}
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    shader = tree.nodes['Principled BSDF']
    if cutout:
        shader.inputs['Specular IOR Level'].default_value = .22

    def image(key):
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = files[key]
        return node
    colour, bump, packed = image('base'), image('normal'), image('orm')
    tree.links.new(colour.outputs['Color'], shader.inputs['Base Color'])
    tangent = tree.nodes.new('ShaderNodeNormalMap')
    tree.links.new(bump.outputs['Color'], tangent.inputs['Color'])
    tree.links.new(tangent.outputs['Normal'], shader.inputs['Normal'])
    split = tree.nodes.new('ShaderNodeSeparateColor')
    tree.links.new(packed.outputs['Color'], split.inputs['Color'])
    tree.links.new(split.outputs['Green'], shader.inputs['Roughness'])
    tree.links.new(split.outputs['Blue'], shader.inputs['Metallic'])
    group = bpy.data.node_groups.get('glTF Material Output')
    if not group:
        group = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        group.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    node = tree.nodes.new('ShaderNodeGroup')
    node.node_tree = group
    tree.links.new(split.outputs['Red'], node.inputs['Occlusion'])
    if cutout:
        clip = tree.nodes.new('ShaderNodeMath')
        clip.operation = 'GREATER_THAN'
        clip.inputs[1].default_value = .45
        tree.links.new(colour.outputs['Alpha'], clip.inputs[0])
        tree.links.new(clip.outputs[0], shader.inputs['Alpha'])
    mat.use_backface_culling = not cutout
    return mat


def clean_shoe(sources, folder):
    """Remove the toe logo from the pack's sneaker photo by cloning the mesh fabric below it."""
    photo = atlas.load(sources['shoe'])
    size = photo.shape[0]
    y0, y1, x0, x1 = size - 850, size - 808, 466, 540
    patch = photo[y0 - 46:y1 - 46, x0:x1].copy()
    edge = np.minimum.outer(np.minimum(np.arange(y1 - y0), np.arange(y1 - y0)[::-1]), np.full(x1 - x0, 99)).clip(0, 6) / 6
    edge = edge * (np.minimum(np.arange(x1 - x0), np.arange(x1 - x0)[::-1]).clip(0, 6) / 6)
    photo[y0:y1, x0:x1] = photo[y0:y1, x0:x1] * (1 - edge[..., None]) + patch * edge[..., None]
    path = Path(bpy.app.tempdir) / 'shoe-source.webp'  # bake input only
    atlas.save(photo[..., :3], path)
    return path


def texture_all(joined, rig, sculpt, info, sources, folder, only=None):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    sources = dict(sources, shoe=clean_shoe(sources, folder), lens_z=info['eye'][2])
    layout(joined, rig)
    stripe_phase(joined['Shirt'])
    for obj in bpy.data.objects:
        obj.hide_render = obj.name == 'Trousers sculpt'
    maps = {}
    for role in ('Skin', 'Shirt', 'Trousers', 'Gear'):
        obj, size = joined[role], SIZES[role]
        texel = 1 / (density(obj) * size)
        print(f'{role}: {texel * 1000:.2f} mm per texel', flush=True)
        for other in joined.values():
            other.hide_render = role in ('Shirt', 'Trousers') and other is joined['Hair']
        sculpt.hide_render = True
        baker = bake.Baker(obj, size)
        if role == 'Skin':
            maps[role] = paint.paint_skin(baker, sources, info['face'], info['scalp'], info['skin_tree'], None)
        elif role == 'Shirt':
            maps[role] = paint.paint_shirt(baker, sources | info['shirt'], texel)
        elif role == 'Trousers':
            sculpt.hide_render = False
            maps[role] = paint.paint_trousers(baker, sources, texel, sculpt, rig)
        else:
            maps[role] = paint.paint_gear(baker, sources, texel)
    maps['Hair'] = atlas.strand_atlas(SIZES['Hair'])
    for role, obj in joined.items():
        obj.data.materials.clear()
        obj.data.materials.append(material(role, folder, *maps[role], cutout=role == 'Hair'))
        obj.data.polygons.foreach_set('material_index', [0] * len(obj.data.polygons))
        layers = obj.data.uv_layers
        if 'Atlas' in layers:
            layers.remove(layers['Source'])
            layers['Atlas'].name = 'UVMap'
        for attribute in ('part', 'lips', 'nail', 'ears', 'sole', 'stripe', 'cuff', 'inner'):
            if attribute in obj.data.attributes:
                obj.data.attributes.remove(obj.data.attributes[attribute])
        obj.hide_render = False
