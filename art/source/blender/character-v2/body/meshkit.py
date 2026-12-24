"""Small mesh helpers shared by the garment, hair and texture steps."""
import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


def activate(*objects):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def points(obj):
    out = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get('co', out)
    return out.reshape(-1, 3)


def set_points(obj, co):
    obj.data.vertices.foreach_set('co', np.asarray(co, float).ravel())
    obj.data.update()


def normals(obj):
    return np.array([v.normal[:] for v in obj.data.vertices])


def make_object(name, verts, faces, uvs=None, smooth=True):
    """uvs is one (u, v) per face corner, in face order."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if uvs is not None:
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', np.asarray(uvs, float).ravel())
    mesh.polygons.foreach_set('use_smooth', [smooth] * len(mesh.polygons))
    mesh.update()
    return obj


def delete_faces(obj, keep):
    """Really delete the faces whose index fails keep(face)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()


def drop_hidden(obj, *others, reach=.35, only=lambda heights: True):
    """Delete faces that no viewpoint can see past obj and others, which must all move together.

    only(heights of a face's corners) limits it to part of obj. Returns the triangles saved.
    """
    verts, faces = [], []
    for part in (obj, *others):
        base = len(verts)
        verts += [v.co for v in part.data.vertices]
        faces += [[base + i for i in p.vertices] for p in part.data.polygons]
    tree = BVHTree.FromPolygons(verts, faces)
    i = np.arange(260) + .5
    z, turn = 1 - 2 * i / 260, np.pi * (1 + 5 ** .5) * i
    rays = [Vector(d) for d in np.c_[np.sqrt(1 - z * z) * np.cos(turn), np.sqrt(1 - z * z) * np.sin(turn), z]]
    before = sum(len(p.vertices) - 2 for p in obj.data.polygons)

    def seen(face):
        if not only([v.co.z for v in face.verts]):
            return True
        spots = [face.calc_center_median()] + [face.calc_center_median().lerp(v.co, .5) for v in face.verts]
        return any(d.dot(face.normal) > .2 and tree.ray_cast(p + face.normal * .0005, d, reach)[0] is None for p in spots for d in rays)
    delete_faces(obj, seen)
    return before - sum(len(p.vertices) - 2 for p in obj.data.polygons)


def uv_islands(mesh):
    """Face index lists, split where the active UV map is split."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    layer = bm.loops.layers.uv.active
    bm.faces.ensure_lookup_table()
    seen, islands = set(), []
    for start in bm.faces:
        if start.index in seen:
            continue
        seen.add(start.index)
        stack, island = [start], []
        while stack:
            face = stack.pop()
            island.append(face.index)
            corner = {loop.vert: loop[layer].uv for loop in face.loops}
            for edge in face.edges:
                for other in edge.link_faces:
                    if other.index in seen:
                        continue
                    theirs = {loop.vert: loop[layer].uv for loop in other.loops}
                    if all((corner[v] - theirs[v]).length < 1e-5 for v in edge.verts):
                        seen.add(other.index)
                        stack.append(other)
        islands.append(island)
    bm.free()
    return islands


def copy_weights(target, source, rig):
    """Inverse-distance skin weights from the three nearest source vertices."""
    tree = KDTree(len(source.data.vertices))
    for v in source.data.vertices:
        tree.insert(v.co, v.index)
    tree.balance()
    names = {g.index: g.name for g in source.vertex_groups if g.name in rig.data.bones}
    target.vertex_groups.clear()
    groups = {}
    for v in target.data.vertices:
        total = {}
        for _, index, distance in tree.find_n(v.co, 3):
            for g in source.data.vertices[index].groups:
                if g.group in names:
                    total[names[g.group]] = total.get(names[g.group], 0) + g.weight / (distance + 1e-4)
        norm = sum(total.values()) or 1
        for name, weight in total.items():
            groups.setdefault(name, []).append((v.index, weight / norm))
    for name, pairs in groups.items():
        group = target.vertex_groups.new(name=name)
        for index, weight in pairs:
            group.add([index], weight, 'REPLACE')
    bind(target, rig)


def rigid(obj, rig, bone):
    obj.vertex_groups.clear()
    obj.vertex_groups.new(name=bone).add(range(len(obj.data.vertices)), 1, 'REPLACE')
    bind(obj, rig)


def bind(obj, rig):
    if not any(m.type == 'ARMATURE' for m in obj.modifiers):
        obj.modifiers.new('Armature', 'ARMATURE').object = rig
    obj.parent = rig


def join(target, *others):
    activate(target, *others)
    bpy.ops.object.join()
    return target


def bvh(obj):
    return BVHTree.FromPolygons([v.co for v in obj.data.vertices], [p.vertices for p in obj.data.polygons])


def smooth_points(obj, amount, rounds, shrink=True):
    """Average vertices with their neighbours by amount (0..1) each; shrink=False keeps the volume (Taubin)."""
    co = points(obj)
    pairs = np.array([e.vertices[:] for e in obj.data.edges])
    count = np.bincount(pairs.ravel(), minlength=len(co))[:, None]
    for i in range(rounds * (1 if shrink else 2)):
        total = np.zeros_like(co)
        np.add.at(total, pairs[:, 0], co[pairs[:, 1]])
        np.add.at(total, pairs[:, 1], co[pairs[:, 0]])
        step = .5 if shrink or i % 2 == 0 else -.53
        co = co + (total / np.maximum(count, 1) - co) * step * np.asarray(amount)[:, None]
    set_points(obj, co)


def noise3(p, scale, seed=0):
    """Smooth value noise in -1..1 for an (n, 3) array."""
    from mathutils import noise
    offset = Vector((seed * 7.31, seed * 3.17, seed * 5.53))
    return np.array([noise.noise(Vector(q) * scale + offset) for q in p])


def loft(rings, closed=True):
    """Quads between equal-length vertex rings; returns stacked vertices and faces."""
    n = len(rings[0])
    verts = np.concatenate(rings)
    faces = []
    for r in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    return verts, faces
