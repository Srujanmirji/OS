"""Shirt, trousers, belt, sneakers and sunglasses, fitted to the MPFB body."""
import heapq
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from bake import set_attribute
from meshkit import (activate, bvh, copy_weights, delete_faces, join, loft, make_object, noise3, normals, points,
                     rigid, set_points, smoothstep, uv_islands)

FIT = {'belt': .990}  # belt height; every other garment height is authored for .990 and scales with it
BELT_HALF = .0150


def authored(z):
    """Height on this body to the height the garment numbers were written for."""
    return z * .990 / FIT['belt']


def split_suit(suit):
    """Keep the shirt islands of the pack suit (torso, sleeves, collar)."""
    islands = uv_islands(suit.data)
    heights = points(suit)
    shirt = set()
    for island in islands:
        low = min(heights[v][2] for f in island for v in suit.data.polygons[f].vertices)
        if low > .5:
            shirt |= set(island)
        if low > .5 and len(island) > 1500:
            FIT['belt'] = low
    delete_faces(suit, lambda f: f.index in shirt)
    suit.name = 'Shirt'
    return suit


def path(bm, start, goal, cost):
    """Dijkstra over mesh edges; start and goal are vertex sets."""
    done, queue, parent = set(), [(0, v.index, None) for v in start], {}
    heapq.heapify(queue)
    goal = {v.index for v in goal}
    while queue:
        distance, index, came = heapq.heappop(queue)
        if index in done:
            continue
        done.add(index)
        parent[index] = came
        if index in goal:
            edges = []
            while parent[index] is not None:
                a, b = bm.verts[index], bm.verts[parent[index]]
                edges.append(next(e for e in a.link_edges if e.other_vert(a) is b))
                index = parent[index]
            return edges
        for edge in bm.verts[index].link_edges:
            other = edge.other_vert(bm.verts[index])
            if other.index not in done:
                heapq.heappush(queue, (distance + cost(edge), other.index, index))
    raise RuntimeError('no seam path')


def tailor_seams(shirt):
    """Seams a tailor would cut: pack seams plus side and shoulder seams, so stripes run straight per panel."""
    islands = uv_islands(shirt.data)
    owner = {f: i for i, island in enumerate(islands) for f in island}
    bm = bmesh.new()
    bm.from_mesh(shirt.data)
    bm.verts.ensure_lookup_table()
    for edge in bm.edges:
        edge.seam = len({owner[f.index] for f in edge.link_faces}) > 1
    torso = max(range(len(islands)), key=lambda i: len(islands[i]))
    collar = max(range(len(islands)), key=lambda i: np.mean([bm_z(shirt, f) for f in islands[i]]))
    kinds = [{owner[f.index] for f in v.link_faces} for v in bm.verts]
    for side in (-1, 1):
        on_side = [v for v in bm.verts if v.co.x * side > 0]
        armhole = [v for v in on_side if torso in kinds[v.index] and len(kinds[v.index]) > 1 and collar not in kinds[v.index]]
        neck = [v for v in on_side if torso in kinds[v.index] and collar in kinds[v.index]]
        hem = [v for v in on_side if v.is_boundary and v.co.z < FIT['belt'] + .11 and kinds[v.index] == {torso}]
        pit = min(armhole, key=lambda v: v.co.z)
        tip = max(armhole, key=lambda v: v.co.z)
        waist = max(hem, key=lambda v: abs(v.co.x))
        nape = min(neck, key=lambda v: abs(v.co.y - tip.co.y - .01))
        sleeve = next(k for k in kinds[pit.index] if k != torso)
        wrist = min((v for v in on_side if v.is_boundary and kinds[v.index] == {sleeve}), key=lambda v: abs(v.co.x))
        for a, b in ((pit, waist), (tip, nape), (pit, wrist)):
            line = (b.co - a.co).normalized()

            def cost(edge, a=a, line=line):
                middle = (edge.verts[0].co + edge.verts[1].co) / 2 - a.co
                return edge.calc_length() * (1 + 60 * (middle - line * middle.dot(line)).length)
            for edge in path(bm, [a], [b], cost):
                edge.seam = True
    bm.to_mesh(shirt.data)
    bm.free()


def bm_z(obj, face):
    return obj.data.polygons[face].center.z


def rim_loops(bm):
    """Boundary edges grouped into connected rims."""
    left, rims = {e for e in bm.edges if e.is_boundary}, []
    while left:
        stack, rim = [left.pop()], []
        while stack:
            edge = stack.pop()
            rim.append(edge)
            for v in edge.verts:
                for other in v.link_edges:
                    if other in left:
                        left.remove(other)
                        stack.append(other)
        rims.append(rim)
    return rims


def tuck(shirt, waist):
    """Carry the shirt hem down and in behind the belt so no gap shows from below."""
    bm = bmesh.new()
    bm.from_mesh(shirt.data)
    arms = {g.index for g in shirt.vertex_groups if g.name.startswith(('upperarm', 'lowerarm', 'hand'))}
    outside_torso = {v.index for v in shirt.data.vertices if sum(g.weight for g in v.groups if g.group in arms) > .15}
    lower = rim_loops(bm)
    hem = max((r for r in lower if max(v.co.z for e in r for v in e.verts) < FIT['belt'] + .11), key=lambda r: sum(e.calc_length() for e in r))
    centre = Vector((0, -.015, 0))
    # Blouse the cloth over the belt: nothing near the hem may sit inside the waistband.
    grid, radius = ring_radius(waist, FIT['belt'] - .015, np.array(centre))
    rims = {v.index for e in hem for v in e.verts}
    base = FIT['belt'] + BELT_HALF
    for v in bm.verts:
        rise = v.co.z - base
        if v.index in rims:
            v.co.z = base + .002
        elif rise > .11 or v.index in outside_torso:
            continue
        flat = Vector((v.co.x, v.co.y, 0)) - centre
        want = float(np.interp(math.atan2(flat.y, flat.x), grid, radius, period=2 * math.pi))
        puff = .007 + .009 * math.sin(math.pi * min(1, max(0, rise) / .075)) * (1 if rise < .075 else 0)
        gain = max(1, (want + puff) / flat.length)
        ease = 1 if rise < .05 else float(smoothstep(.11, .05, rise))
        v.co.x += flat.x * (gain - 1) * ease
        v.co.y += flat.y * (gain - 1) * ease
    for e in hem:
        e.seam = True
    for inset, drop in ((.93, .004), (.86, -.045)):
        out = bmesh.ops.extrude_edge_only(bm, edges=hem)['geom']
        ring = [g for g in out if isinstance(g, bmesh.types.BMVert)]
        for v in ring:
            flat = Vector((v.co.x, v.co.y, 0)) - centre
            room = float(np.interp(math.atan2(flat.y, flat.x), grid, radius, period=2 * math.pi)) - .008
            flat *= min(inset, room / flat.length)
            v.co = centre + flat + Vector((0, 0, FIT['belt'] + .012 + drop))
        hem = [g for g in out if isinstance(g, bmesh.types.BMEdge)]
    bm.normal_update()
    bm.to_mesh(shirt.data)
    bm.free()


def open_edges(obj):
    """Vertices on the mesh boundary."""
    uses = {}
    for p in obj.data.polygons:
        for key in p.edge_keys:
            uses[key] = uses.get(key, 0) + 1
    return {v for key, n in uses.items() if n == 1 for v in key}


def cuffs(shirt, rig):
    """Barrel cuffs: a stiff band, a step where the sleeve gathers into it, and a turned edge."""
    distance = np.full(len(shirt.data.vertices), 1.)
    for side in 'lr':
        bone = rig.data.bones[f'lowerarm_{side}']
        axis = (bone.tail_local - bone.head_local).normalized()
        wrist = np.array(bone.tail_local)
        co = points(shirt)
        groups = {shirt.vertex_groups[n].index for n in (f'lowerarm_{side}', f'hand_{side}') if n in shirt.vertex_groups}
        on_side = np.array([sum(g.weight for g in v.groups if g.group in groups) > .5 for v in shirt.data.vertices])
        along = (co - wrist) @ np.array(axis)
        end = along[on_side].max()
        near = on_side & (along > end - .085)
        distance = np.r_[distance, np.zeros(len(along) - len(distance))]
        distance[on_side] = (end - along)[on_side]
        rel = co - wrist - along[:, None] * np.array(axis)
        middle = rel[near & (along > end - .05)].mean(0)
        rel -= middle
        radius = np.linalg.norm(rel, axis=1)
        band = near & (along > end - .058)
        mean = radius[band].mean()
        new = np.where(band, .35 * radius + .65 * mean + .0026, radius)
        gather = near & ~band
        new = np.where(gather, radius + .0028 * smoothstep(end - .085, end - .062, along) * (along < end - .058), new)
        co = np.where(near[:, None], wrist + along[:, None] * np.array(axis) + middle + rel * (new / np.maximum(radius, 1e-6))[:, None], co)
        # Level the wavy pack hem: slide the band along the arm so the cuff ends in one plane.
        rim = [v for v in np.nonzero(near)[0] if v in open_edges(shirt)]
        a = np.array(axis)
        u = np.cross(a, [0, 1, 0])
        u /= np.linalg.norm(u)
        w = np.cross(a, u)
        spin = np.arctan2((co - wrist) @ w - middle @ w, (co - wrist) @ u - middle @ u)
        order = np.argsort(spin[rim])
        offset = np.interp(spin, spin[rim][order], (along[rim].mean() - along[rim])[order], period=2 * np.pi)
        co = co + a * (offset * near * smoothstep(end - .062, along[rim].min(), along))[:, None]
        set_points(shirt, co)
        bm = bmesh.new()
        bm.from_mesh(shirt.data)
        edge = min((r for r in rim_loops(bm)), key=lambda r: (sum((v.co for e in r for v in e.verts), Vector()) / (2 * len(r)) - Vector(wrist)).length)
        hub = sum((v.co for e in edge for v in e.verts), Vector()) / (2 * len(edge))
        bm.verts.index_update()
        for inset, back in ((.90, .001), (.84, .022)):
            out = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']
            for v in (g for g in out if isinstance(g, bmesh.types.BMVert)):
                v.co = hub + (v.co - hub) * inset - axis * back
            edge = [g for g in out if isinstance(g, bmesh.types.BMEdge)]
        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()
        count = len(along)

        def zone(face):
            if any(v.index >= count for v in face.verts):
                return 2
            return int(all(on_side[v.index] for v in face.verts) and np.mean([along[v.index] for v in face.verts]) > end - .058)
        for e in bm.edges:
            if len(e.link_faces) == 2 and zone(e.link_faces[0]) != zone(e.link_faces[1]):
                e.seam = True
        bm.normal_update()
        bm.to_mesh(shirt.data)
        bm.free()
    set_attribute(shirt, 'cuff', np.r_[distance, np.zeros(len(shirt.data.vertices) - len(distance))])


def ring_radius(co, z, centre, thickness=.012, bins=48):
    """Outer radius by angle for the slice of a point cloud at height z."""
    slab = co[np.abs(co[:, 2] - z) < thickness] - centre
    angle = np.arctan2(slab[:, 1], slab[:, 0])
    radius = np.hypot(slab[:, 0], slab[:, 1])
    grid = np.linspace(-np.pi, np.pi, bins, endpoint=False)
    out = np.array([max(radius[np.abs((angle - g + np.pi) % (2 * np.pi) - np.pi) < .16], default=np.nan) for g in grid])
    good = ~np.isnan(out)
    out = np.interp(grid, grid[good], out[good], period=2 * np.pi)
    kernel = np.array([1, 2, 3, 2, 1]) / 9
    return grid, np.convolve(np.r_[out[-2:], out, out[:2]], kernel, 'valid')


def leg_frame(co, rig):
    """For each point: side, distance across and in front of the leg axis, and the axis point itself."""
    out = np.zeros((len(co), 2))
    for sign, side in ((1, 'l'), (-1, 'r')):
        bones = rig.data.bones
        joints = np.array([bones[f'thigh_{side}'].head_local, bones[f'calf_{side}'].head_local, bones[f'calf_{side}'].tail_local])
        mask = co[:, 0] * sign > 0
        z = co[mask, 2]
        order = np.argsort(joints[:, 2])
        x = np.interp(z, joints[order, 2], joints[order, 0])
        y = np.interp(z, joints[order, 2], joints[order, 1])
        out[mask] = np.c_[co[mask, 0] - x, co[mask, 1] - y]
    return out


def drape(co, normal, rig):
    """Pressed crease, knee and hem folds as offsets along the normal (metres)."""
    lateral, depth = leg_frame(co, rig).T
    z = authored(co[:, 2])
    leg = smoothstep(.93, .80, z)
    crease = np.exp(-(lateral / .006) ** 2) * leg * (.0036 - .0012 * (depth > 0))
    side = np.exp(-(lateral / .03) ** 2) * leg * .002
    warp = co + .02 * np.c_[noise3(co, 9, 1), noise3(co, 9, 2), noise3(co, 9, 3)]
    stretched = warp * [1, 1, 2.1]
    broad = noise3(stretched, 13, 4)
    fine = noise3(stretched + [0, 0, .7], 27, 5)
    ridge = 1 - 2 * np.abs(noise3(warp * [.8, .8, 2.6], 15, 6))
    hem = smoothstep(.27, .10, z)
    knee = np.exp(-((z - .50) / .10) ** 2)
    crotch = np.exp(-((z - .83) / .08) ** 2) * smoothstep(.13, .02, np.abs(co[:, 0]))
    folds = (.0016 + .0050 * hem + .0030 * knee + .0030 * crotch) * (.6 * broad + .5 * ridge) + .0009 * fine
    folds *= smoothstep(1.0, .93, z)
    return crease + side + folds


def shape_trousers(trousers, jeans_co, rig):
    """Straight tailored leg on the pack trousers; returns a high-poly copy to bake folds from."""
    co = points(trousers)
    centre = np.array([0, -.02, 0])
    z = authored(co[:, 2])
    top = z > .80
    grid, want = ring_radius(jeans_co, FIT['belt'] - .015, centre)
    _, have = ring_radius(co, FIT['belt'] - .015, centre)
    rel = co - centre
    angle = np.arctan2(rel[:, 1], rel[:, 0])
    ratio = np.interp(angle, grid, want / have, period=2 * np.pi)
    gain = 1 + (np.clip(ratio, .95, 1.25) - 1) * smoothstep(.84, .95, z) * top
    co[:, :2] = centre[:2] + rel[:, :2] * gain[:, None]
    # Tailored taper: ease the calf in and widen the hem to rest on the sneaker.
    offset = leg_frame(co, rig)
    ease = 1 - .09 * np.exp(-((z - .42) / .12) ** 2) - .08 * np.exp(-((z - .20) / .12) ** 2)
    legs = z < .78
    co[legs, :2] += (offset * (ease - 1)[:, None])[legs]
    co[:, 2] -= .010 * smoothstep(.2, .06, z)
    co[:, 2] = np.minimum(co[:, 2], FIT['belt'] + BELT_HALF * .6)
    set_points(trousers, co)
    bm = bmesh.new()
    bm.from_mesh(trousers.data)
    edge = max(rim_loops(bm), key=lambda r: r[0].verts[0].co.z)
    for inset, drop in ((.97, .001), (.80, -.012)):  # turned waistband closes the view into the garment
        out = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']
        for v in (g for g in out if isinstance(g, bmesh.types.BMVert)):
            v.co = Vector((v.co.x * inset, centre[1] + (v.co.y - centre[1]) * inset, v.co.z + drop))
        edge = [g for g in out if isinstance(g, bmesh.types.BMEdge)]
    bm.normal_update()
    bm.to_mesh(trousers.data)
    bm.free()
    activate(trousers)
    level = trousers.modifiers.new('Density', 'SUBSURF')
    level.levels = 1
    bpy.ops.object.modifier_move_to_index(modifier='Density', index=0)
    bpy.ops.object.modifier_apply(modifier='Density')
    sculpt = trousers.copy()
    sculpt.data = trousers.data.copy()
    sculpt.name = 'Trousers sculpt'
    bpy.context.scene.collection.objects.link(sculpt)
    sculpt.modifiers.clear()
    activate(sculpt)
    sculpt.modifiers.new('Density', 'SUBSURF').levels = 3
    bpy.ops.object.modifier_apply(modifier='Density')
    for obj in (sculpt, trousers):
        co = points(obj)
        set_points(obj, co + normals(obj) * drape(co, None, rig)[:, None])
    activate(trousers)
    trousers.modifiers.new('Budget', 'DECIMATE').ratio = .62
    bpy.ops.object.modifier_move_to_index(modifier='Budget', index=0)
    bpy.ops.object.modifier_apply(modifier='Budget')
    return sculpt


def make_belt(trousers, rig):
    """Leather strap, metal frame buckle with prong, and six cloth loops."""
    co = points(trousers)
    centre = np.array([0, -.02, 0])
    grid, radius = ring_radius(co, FIT['belt'], centre, .02, 64)
    grid = grid - np.pi / 2
    radius = np.interp(grid, *ring_radius(co, FIT['belt'], centre, .02, 64), period=2 * np.pi)
    direction = np.c_[np.cos(grid), np.sin(grid), np.zeros_like(grid)]

    def ring(extra, height):
        return centre + direction * (radius + extra)[:, None] + [0, 0, FIT['belt'] + height]
    h = BELT_HALF
    strap = [ring(.001, -h), ring(.0050, -h), ring(.0062, -h + .002), ring(.0062, h - .002), ring(.0050, h), ring(.001, h)]
    verts, faces = loft(strap)
    n = len(grid)
    uvs = [(((i % n) + (corner in (1, 2))) / n, (r + (corner > 1)) / 5) for r in range(5) for i in range(n) for corner in range(4)]
    belt = make_object('Belt', verts, faces, uvs)
    front = centre[1] - np.interp(-np.pi / 2, grid, radius, period=2 * np.pi)

    pieces = []
    y = front - .0085

    def tube(loop, r, sides=6, name='Buckle'):
        rings = []
        loop = np.asarray(loop, float)
        for i, p in enumerate(loop):
            tangent = loop[(i + 1) % len(loop)] - loop[i - 1]
            tangent /= np.linalg.norm(tangent)
            across = np.array([0, -1, 0])
            up = np.cross(tangent, across)
            rings.append([p + r * (math.cos(a) * up + math.sin(a) * across * .7) for a in np.linspace(0, 2 * np.pi, sides, endpoint=False)])
        rings.append(rings[0])
        v, f = loft([np.array(q) for q in rings])
        pieces.append(make_object(name, v, f, [(0, 0)] * (4 * len(f))))
    w, hh, r = .0190, h + .0018, .0035
    corners = [(w - r, hh - r, 0), (-w + r, hh - r, 90), (-w + r, -hh + r, 180), (w - r, -hh + r, 270)]
    loop = [(cx + r * math.cos(math.radians(a + d)), y, FIT['belt'] + cz + r * math.sin(math.radians(a + d)))
            for cx, cz, a in corners for d in (0, 45, 90)]
    tube(loop, .0019)
    v = [(sx * .0013 + ox, y + oy, FIT['belt'] + sz * .0012) for ox, oy in ((-w, -.001), (0, -.004), (w, -.002)) for sx, sz in ((0, 1), (0, -1))]
    pieces.append(make_object('Buckle', v, [(0, 1, 3, 2), (2, 3, 5, 4)], [(0, 0)] * 8))
    buckle = join(*pieces)

    loops = []
    for angle in (-122, -58, -12, 192, 62, 118):
        a = math.radians(angle)
        d = np.array([math.cos(a), math.sin(a), 0])
        side = np.array([-d[1], d[0], 0]) * .005
        r = np.interp(a, grid, radius, period=2 * np.pi)
        profile = [(-.012, -h - .007), (.0052, -h - .005), (.0078, -h + .003), (.0078, h - .003), (.0052, h + .004), (-.012, h + .006)]
        rings = [np.array([centre + d * (r + e) + s * side + [0, 0, FIT['belt'] + z] for e, z in profile]) for s in (-1, 1)]
        v, f = loft(rings, closed=False)
        loops.append(make_object('Loops', v, [t[::-1] for t in f], [(.5, .5)] * (4 * len(f))))
    loops = join(*loops)
    for obj in (belt, buckle, loops):
        copy_weights(obj, trousers, rig)
    return belt, buckle, loops


def make_buttons(shirt, rig):
    """Four-hole shirt buttons on the placket and one per cuff."""
    tree = bvh(shirt)
    discs = []
    for z in np.array((1.262, 1.185, 1.108, 1.033)) * FIT['belt'] / .990:
        hit, normal, *_ = tree.ray_cast(Vector((.004, -.6, z)), Vector((0, 1, 0)))
        discs.append((hit, normal))
    out = []
    for centre, normal in discs:
        frame = normal.to_track_quat('Z', 'Y').to_matrix()
        rings = [[centre + frame @ Vector((r * math.cos(a), r * math.sin(a), h)) for a in np.linspace(0, 2 * np.pi, 9, endpoint=False)]
                 for r, h in ((.0054, -.001), (.0052, .0019), (.0040, .0021), (.0001, .0014))]
        v, f = loft([np.array([q[:] for q in ring]) for ring in rings])
        out.append(make_object('Buttons', v, f, [(0, 0)] * (4 * len(f))))
    buttons = join(*out)
    copy_weights(buttons, shirt, rig)
    return buttons


def shape_shoes(shoes):
    """Drop most of the pack sock and swell the lowest band into a cupsole."""
    co = points(shoes)
    delete_faces(shoes, lambda f: f.calc_center_median().z < .150)
    co = points(shoes)
    n = normals(shoes)
    floor = co[:, 2].min()
    flat = n * [1, 1, 0]
    flat /= np.maximum(np.linalg.norm(flat, axis=1, keepdims=True), 1e-6)
    band = smoothstep(.040, .030, co[:, 2] - floor) * smoothstep(-.9, -.3, n[:, 2])
    co = co + flat * (band * .0045)[:, None]
    set_points(shoes, co)
    return shoes


def optical(lens):
    """Analytic normals of the curved lens, so reflections sweep cleanly across the coarse mesh."""
    lens.data.normals_split_custom_set_from_vertices([Vector((9 * v.co.x, -1, .5 * (v.co.z - lens.data.vertices[0].co.z) - .04)).normalized() for v in lens.data.vertices])


def make_glasses(eye, tree, rig):
    """Rectangular black sunglasses around the eye centre (his left eye, x > 0)."""
    count = 24
    half_w, half_h = .0258, .0180
    cx, cz = .0338, eye[2] - .0010
    front = eye[1] - .0222
    t = np.linspace(0, 2 * np.pi, count, endpoint=False)

    def outline(grow):
        c, s = np.cos(t), np.sin(t)
        x = np.sign(c) * np.abs(c) ** .42 * (half_w + grow)
        z = np.sign(s) * np.abs(s) ** .46 * (half_h + grow)
        x = x * (1 + .055 * z / half_h) + .0012 * z / half_h
        return x, z

    def place(x, z, y):
        gx = cx + x
        return np.c_[gx, front + y + 3.0 * gx ** 2 + .10 * (z + .02) * .6, cz + z]
    rings = [place(*outline(0), .0032), place(*outline(0), -.0004), place(*outline(.0006), -.0012),
             place(*outline(.0024), -.0012), place(*outline(.0031), -.0002), place(*outline(.0031), .0036), place(*outline(0), .0036)]
    v, f = loft(rings)
    parts = [make_object('Frame', v, [q[::-1] for q in f], [(0, 0)] * (4 * len(f)))]
    x, z = outline(.0004)
    lens = [place(x * k, z * k, .0010 - .0012 * (1 - k * k)) for k in (1, .66, .33)]
    v, f = loft(lens)
    f.append(tuple(range(2 * count, 3 * count)))
    lenses = [make_object('Lens', v, f, [(0, 0)] * sum(map(len, f)))]
    optical(lenses[0])
    # Temple: a tapered bar from the hinge to the top of the ear, then a short hook.
    def ground(y, z, guess):
        hit = tree.ray_cast(Vector((.2, y, z)), Vector((-1, 0, 0)))[0]
        return max(guess, hit.x + .0045) if hit else guess
    hinge = place(np.array([half_w + .003]), np.array([half_h * .62]), .002)[0]
    spine = [hinge + [-.001, .001, 0], hinge + [.0035, .004, 0], hinge + [.0045, .016, 0]]
    for y in (-.105, -.085, -.068):
        spine.append(np.array([ground(y, hinge[2], hinge[0]), y, hinge[2] + .0006]))
    spine += [np.array([.0775, -.050, hinge[2] + .001]), np.array([.0800, -.034, hinge[2] - .004]), np.array([.0800, -.022, hinge[2] - .018])]
    heights = [.0062, .0060, .0052, .0044, .0040, .0036, .0032, .0030, .0026]
    rings = []
    for p, h in zip(spine, heights):
        w = .0018
        rings.append(np.array([p + [w, 0, h], p + [w * 1.2, 0, 0], p + [w, 0, -h], p + [-w, 0, -h], p + [-w, 0, h]]))
    v, f = loft(rings)
    f += [(0, 1, 2, 3, 4), tuple(len(v) - k for k in (1, 2, 3, 4, 5))]
    parts.append(make_object('Frame', v, f, [(0, 0)] * sum(map(len, f))))
    for obj in parts + lenses:
        bpy.context.view_layer.update()
    mirrored = []
    for obj in parts + lenses:
        v = points(obj) * [-1, 1, 1]
        faces = [tuple(p.vertices)[::-1] for p in obj.data.polygons]
        mirrored.append(make_object(obj.name.split('.')[0], v, faces, [(0, 0)] * sum(map(len, faces))))
    optical(mirrored[2])
    inner = cx - half_w
    arch = []
    for s in np.linspace(-1, 1, 9):
        x = s * (inner + .001)
        zc = cz + half_h * .50 + .0030 * (1 - s * s)
        y = front + 3.0 * x * x - .0004
        arch.append(np.array([[x, y - .0012, zc + .0036], [x, y - .0016, zc], [x, y - .0012, zc - .0036], [x, y + .0032, zc - .0032], [x, y + .0032, zc + .0032]]))
    v, f = loft(arch)
    bridge = make_object('Frame', v, [q[::-1] for q in f], [(0, 0)] * (4 * len(f)))
    frame = join(parts[0], parts[1], mirrored[0], mirrored[1], bridge)
    lens = join(lenses[0], mirrored[2])
    for obj in (frame, lens):
        rigid(obj, rig, 'head')
    return frame, lens
