"""Shirt, trousers, belt, sneakers and sunglasses, fitted to the MPFB body."""
import heapq
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from bake import set_attribute
from collar import MIDDLE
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


CUFFS = {}


def seat_wrists(body):
    """Keep the wrist inside the cuff opening, so the skin never cuts through the band."""
    co = points(body)
    for side, sign in (('l', 1), ('r', -1)):
        cuff = CUFFS[side]
        rel = co - cuff['origin']
        along, p, q = (rel @ axis for axis in cuff['axes'])
        size = np.hypot(p, q)
        limit = np.interp(np.arctan2(q, p), cuff['turn'], cuff['edge'], period=2 * np.pi) - .0065
        inside = (co[:, 0] * sign > .15) * smoothstep(cuff['end'] + .022, cuff['end'] + .004, along)
        scale = 1 + (np.minimum(1, limit / np.maximum(size, 1e-6)) - 1) * inside
        co = co + rel_flat(rel, cuff['axes'][0]) * (scale - 1)[:, None]
    set_points(body, co)


def clear_shoes(shoes, *cloth):
    """Open each hem to one smooth outline that falls outside the heel and sides of the sneaker."""
    shoe, bins = points(shoes), 48
    grid = (np.arange(bins) + .5) / bins * 2 * np.pi - np.pi
    low = min(points(obj)[:, 2].min() for obj in cloth)
    for sign in (1, -1):
        hub = np.array([sign * .139, .014])
        near = shoe[(shoe[:, 0] * sign > 0) & (shoe[:, 2] > low - .004)][:, :2] - hub
        spin, size = np.arctan2(near[:, 1], near[:, 0]), np.hypot(*near.T)
        gap = np.abs((spin[:, None] - grid + np.pi) % (2 * np.pi) - np.pi)
        need = np.where(gap < .16, size[:, None], 0).max(0) + .0035
        kernel = np.exp(-(np.arange(-6, 7) / 2.5) ** 2)
        for obj in cloth:
            co = points(obj)
            rel = co[:, :2] - hub
            size, spin = np.hypot(*rel.T), np.arctan2(rel[:, 1], rel[:, 0])
            low_leg = (co[:, 0] * sign > 0) & (co[:, 2] < .20)
            hem = low_leg & (co[:, 2] < low + .03)
            order = np.argsort(spin[hem])
            have = np.interp(grid, spin[hem][order], size[hem][order], period=2 * np.pi)
            push = np.clip(need - have, 0, .012) * smoothstep(-.03, .01, hub[1] + have * np.sin(grid))
            push = np.convolve(np.r_[push[-6:], push, push[:6]], kernel / kernel.sum(), 'valid')
            grow = np.interp(spin, grid, push, period=2 * np.pi) * smoothstep(.19, low + .02, co[:, 2]) * low_leg
            co[:, :2] += rel * (grow / np.maximum(size, 1e-6))[:, None]
            set_points(obj, co)
    # Over the instep the hem lies on the shoe instead of cutting into it.
    tree = bvh(shoes)
    for obj in cloth:
        co = points(obj)
        for i in np.nonzero(co[:, 2] < .17)[0]:
            near, normal, _, distance = tree.find_nearest(Vector(co[i]))
            if normal.z > -.2 and distance < .03:
                away = (Vector(co[i]) - near).dot(normal)
                if away < .003:
                    co[i] += np.array(normal) * (.003 - away)
        set_points(obj, co)


def rel_flat(rel, axis):
    """The part of each vector across the axis."""
    return rel - (rel @ axis)[:, None] * axis


def cuffs(shirt, rig):
    """Barrel cuffs: a stiff band, a step where the sleeve gathers into it, and a turned edge."""
    distance, bands = np.full(len(shirt.data.vertices), 1.), []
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
        set_points(shirt, co)
        # The pack hem is ragged: cut it off and sew on a clean modelled band.
        a = np.array(axis)
        u = np.cross(a, [0, 1, 0])
        u /= np.linalg.norm(u)
        w = np.cross(a, u)
        rel = co - wrist - middle
        spin, size = np.arctan2(rel @ w, rel @ u), np.hypot(rel @ w, rel @ u)
        turn = np.linspace(-np.pi, np.pi, 22, endpoint=False)
        edge = np.array([size[band][np.abs((spin[band] - t + np.pi) % (2 * np.pi) - np.pi) < .45].mean() for t in turn])
        for _ in range(3):
            edge = .5 * edge + .25 * (np.roll(edge, 1) + np.roll(edge, -1))
        # The sleeve end slips inside the band.
        inside = on_side & (along > end - .0615)
        limit = np.interp(spin, turn, edge, period=2 * np.pi) - .0045
        squeeze = np.minimum(1, limit / np.maximum(size, 1e-6))
        co = np.where(inside[:, None], co + rel_flat(rel, a) * (squeeze - 1)[:, None], co)
        set_points(shirt, co)
        CUFFS[side] = dict(origin=wrist + middle, axes=(a, u, w), turn=turn, edge=edge, end=end)
        ring = lambda grow, back: wrist + middle + (end - back) * a + (edge + grow)[:, None] * (np.cos(turn)[:, None] * u + np.sin(turn)[:, None] * w)
        rows = ((-.0050, .064), (.0012, .0600), (.0026, .0580), (.0022, .0300), (.0020, .0022), (.0010, 0), (-.0010, .0004), (-.0030, .022))
        v, f = loft([ring(*r) for r in rows])
        sewn = make_object('Shirt', v, f, [(0, 0)] * (4 * len(f)))
        activate(sewn)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        for key in sewn.data.edges:  # one seam under the arm lets the tube unroll flat
            key.use_seam = key.vertices[0] % len(turn) == key.vertices[1] % len(turn) == 0
        set_attribute(sewn, 'cuff', np.repeat([r[1] for r in rows], len(turn)))
        set_attribute(sewn, 'side', [1 if side == 'l' else 2] * len(f), 'FACE')
        copy_weights(sewn, shirt, rig)
        bands.append(sewn)
    set_attribute(shirt, 'cuff', distance)
    delete_faces(shirt, lambda face: max(distance[v.index] for v in face.verts) > .040)
    join(shirt, *bands)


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


def drape(co, rig):
    """Pressed crease and the few folds tailored wool really makes, as offsets along the normal (metres)."""
    lateral, depth = leg_frame(co, rig).T
    z = authored(co[:, 2])
    leg = smoothstep(.93, .80, z)
    crease = np.exp(-(lateral / .0045) ** 2) * leg * (.0046 - .0012 * (depth > 0))
    side = np.exp(-(lateral / .024) ** 2) * leg * .0030
    warp = co + .012 * np.c_[noise3(co, 9, 1), noise3(co, 9, 2), noise3(co, 9, 3)]
    height, back, front = authored(warp[:, 2]), smoothstep(-.01, .04, depth), smoothstep(.015, -.035, depth)
    ridge = lambda at, width: np.exp(-((height - at) / width) ** 2)
    tilt = np.where(co[:, 0] > 0, 1, -1) * lateral  # positive on the outside of each leg
    # Folds behind and beside the knee, a break with a small stack over the shoe, soft diagonal pulls from the crotch.
    knee = back * (.35 + .5 * noise3(co, 14, 6)) * (.0050 * ridge(.545 + .45 * tilt, .011) - .0046 * ridge(.522 + .40 * tilt, .010) + .0052 * ridge(.500 + .25 * tilt, .011)
                   - .0040 * ridge(.477 + .10 * tilt, .010) + .0038 * ridge(.455 - .30 * tilt, .013))
    around = smoothstep(.045, -.03, depth) * (.6 + .4 * front)
    brk = around * (.0040 * ridge(.215 + .50 * tilt, .018) - .0020 * ridge(.182 + .55 * tilt, .013) + .0042 * ridge(.160 + .35 * tilt, .020)
                    - .0024 * ridge(.118 + .30 * np.abs(lateral), .011))
    heel = back * .0015 * ridge(.160 - .30 * tilt, .035)
    x = np.abs(warp[:, 0])
    pull = sum(a * np.exp(-((height - h0 - slope * x) / w) ** 2) * smoothstep(.004, .03, x) * smoothstep(reach, reach - .06, x)
               for h0, slope, a, w, reach in ((.800, .55, .0042, .0075, .13), (.776, .35, .0048, .0085, .15), (.750, .12, .0036, .0090, .13)))
    pull = pull * (1 - .3 * (co[:, 1] > 0)) * smoothstep(1.0, .93, z)
    calm = noise3(warp * [1, 1, .40], 8, 4) * .0030 * smoothstep(.98, .86, z)
    return crease + side + knee + brk + heel + pull + calm


def refine(obj, levels):
    activate(obj)
    obj.modifiers.new('Density', 'SUBSURF').levels = levels
    bpy.ops.object.modifier_apply(modifier='Density')


def hang(cloth, solids, frames=60, slack=.008):
    """Let the wool settle under gravity on legs and shoes: legs cut slightly long give real knee folds and a break at the hem."""
    co = points(cloth)
    activate(cloth)
    cloth.shape_key_add(name='Basis')
    longer = co.copy()
    longer[:, 2] -= slack * smoothstep(.72, .44, co[:, 2])
    key = cloth.shape_key_add(name='Cut')
    key.data.foreach_set('co', longer.ravel())
    pin = cloth.vertex_groups.new(name='pin')
    calf = .22 * np.exp(-((co[:, 2] - .40) / .03) ** 2)  # the calf holds the cloth up, else all of it slides to the ankle
    # The waistband is held by the belt and the hem is stiff; the slack buckles in between.
    low = co[:, 2].min()
    hold = np.maximum(smoothstep(FIT['belt'] - .07, FIT['belt'] - .03, co[:, 2]), smoothstep(low + .060, low + .012, co[:, 2]))
    hold = np.maximum(hold, calf)
    for index in np.nonzero(hold > .01)[0]:
        pin.add([int(index)], float(hold[index]), 'REPLACE')
    settings = cloth.modifiers.new('Hang', 'CLOTH')
    s, c = settings.settings, settings.collision_settings
    s.quality, s.mass, s.air_damping = 8, .30, 2
    s.tension_stiffness = s.compression_stiffness = 30
    s.shear_stiffness, s.bending_stiffness = 12, 1.
    s.tension_damping = s.compression_damping = s.shear_damping = 10
    s.vertex_group_mass, s.pin_stiffness = 'pin', 5
    s.rest_shape_key = key
    c.distance_min, c.collision_quality, c.use_self_collision = .002, 4, False
    added = []
    for obj in solids:
        added.append((obj, obj.modifiers.new('Solid', 'COLLISION')))
        obj.collision.thickness_outer, obj.collision.cloth_friction = .003, 12
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    settings.point_cache.frame_end = frames
    for frame, value in ((1, 1), (35, 0)):
        key.value = value
        key.keyframe_insert('value', frame=frame)
    # Start from the long cut and lift the pinned hem to its place, so the extra length has to fold.
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
    settled = np.empty(co.size)
    cloth.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices.foreach_get('co', settled)
    settled = settled.reshape(-1, 3)
    for obj, modifier in added:
        obj.modifiers.remove(modifier)
    scene.frame_set(1)
    cloth.modifiers.remove(settings)
    cloth.shape_key_clear()
    cloth.vertex_groups.remove(cloth.vertex_groups['pin'])
    move = np.linalg.norm(settled - co, axis=1)
    print(f'trousers settled: moved {move.mean() * 1000:.1f} mm on average, {move.max() * 1000:.1f} mm at most')
    assert move.max() < .08, 'the cloth simulation ran away'
    # A pressed hem hangs as a clean tube: only the soft break higher up comes from the simulation.
    hem = smoothstep(low + .135, low + .065, co[:, 2])[:, None]
    settled = settled * (1 - hem) + co * hem
    set_points(cloth, settled)


def shape_trousers(trousers, jeans_co, rig, solids):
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
    # Tailored taper: slim from the thigh to a narrower hem, with a slight nip under the knee.
    offset = leg_frame(co, rig)
    ease = 1 - .05 * smoothstep(.72, .50, z) - .07 * np.exp(-((z - .42) / .08) ** 2) - .05 * smoothstep(.42, .20, z) + .03 * smoothstep(.14, .07, z)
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
    refine(sculpt, 1)
    hang(sculpt, solids)
    # Subdivision keeps the coarse vertices first, so the game mesh takes the same folds.
    set_points(trousers, points(sculpt)[:len(trousers.data.vertices)])
    refine(sculpt, 2)
    for obj in (sculpt, trousers):
        co = points(obj)
        set_points(obj, co + normals(obj) * drape(co, rig)[:, None])
    activate(trousers)
    trousers.modifiers.new('Budget', 'DECIMATE').ratio = .62
    bpy.ops.object.modifier_move_to_index(modifier='Budget', index=0)
    bpy.ops.object.modifier_apply(modifier='Budget')
    # Slivers left by the reduction tear first when he sits.
    bm = bmesh.new()
    bm.from_mesh(trousers.data)
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if abs(v.co.x) < .06 and v.co.z < FIT['belt'] - .06], dist=.005)
    bm.to_mesh(trousers.data)
    bm.free()
    return sculpt


def make_belt(trousers, rig):
    """Leather strap, metal frame buckle with prong, and six cloth loops."""
    co = points(trousers)
    centre = np.array([0, -.02, 0])
    grid = np.linspace(-np.pi, np.pi, 64, endpoint=False) - np.pi / 2
    tree = bvh(trousers)

    def reach(angle):
        """Outermost trouser cloth under the strap, seen from the waist outwards."""
        d = Vector((math.cos(angle), math.sin(angle), 0))
        hits = [tree.ray_cast(Vector((*centre[:2], FIT['belt'] + h)) + d * .4, -d)[0] for h in (-.015, -.010, -.005, 0, .004)]
        return max((Vector((h.x, h.y, 0)) - Vector((*centre[:2], 0))).length for h in hits if h)
    radius = np.array([reach(a) for a in grid])
    for _ in range(3):  # leather bridges hollows but never cuts in
        radius = np.maximum(radius, .5 * radius + .25 * (np.roll(radius, 1) + np.roll(radius, -1)))
    direction = np.c_[np.cos(grid), np.sin(grid), np.zeros_like(grid)]

    def ring(extra, height):
        return centre + direction * (radius + extra)[:, None] + [0, 0, FIT['belt'] + height]
    h = BELT_HALF
    strap = [ring(-.004, -h), ring(.0030, -h), ring(.0044, -h + .002), ring(.0044, h - .002), ring(.0030, h), ring(-.004, h)]
    verts, faces = loft(strap)
    n = len(grid)
    uvs = [(((i % n) + (corner in (1, 2))) / n, (r + (corner > 1)) / 5) for r in range(5) for i in range(n) for corner in range(4)]
    belt = make_object('Belt', verts, faces, uvs)
    front = centre[1] - np.interp(-np.pi / 2, grid, radius, period=2 * np.pi)

    pieces = []
    y = front - .0068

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
        profile = [(-.012, -h - .008), (.0014, -h - .006), (.0060, -h + .002), (.0060, h - .003), (.0036, h + .003), (-.012, h + .005)]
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
    for z in (1.362, 1.273, 1.184, 1.095, 1.006):
        hit, normal, *_ = tree.ray_cast(Vector((MIDDLE, -.6, z)), Vector((0, 1, 0)))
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


def shoe_middle(y):
    """x of the lacing line on his left shoe."""
    return np.interp(y, (-.17, -.09, -.03), (.134, .127, .119))


def shape_shoes(shoes, rig):
    """Pack sneaker upper on a modelled cupsole, with lace bars. Returns the sole and the laces."""
    delete_faces(shoes, lambda f: f.calc_center_median().z < .122)
    tree = bvh(shoes)
    co = points(shoes)
    left = co[(co[:, 0] > 0) & (co[:, 2] < .045)]
    centre = np.array([.141, -.054])
    turn = np.linspace(0, 2 * np.pi, 36, endpoint=False)
    rel = (left[:, :2] - centre) * [1, .43]
    angle, radius = np.arctan2(rel[:, 1], rel[:, 0]), np.hypot(rel[:, 0], rel[:, 1])
    edge = np.array([radius[np.abs((angle - a + np.pi) % (2 * np.pi) - np.pi) < .16].max() for a in turn])
    edge = .5 * edge + .25 * (np.roll(edge, 1) + np.roll(edge, -1))
    plan = np.c_[np.cos(turn) * edge, np.sin(turn) * edge / .43]
    spring = .007 * smoothstep(-.150, -.200, centre[1] + plan[:, 1]) + .003 * smoothstep(.065, .090, centre[1] + plan[:, 1])
    unit = plan / np.linalg.norm(plan, axis=1, keepdims=True)
    rings = [np.c_[centre + plan + unit * out, lift + spring * fade]
             for out, lift, fade in ((-.0035, 0, 1), (.0012, .0030, 1), (.0022, .0150, .8), (.0014, .0265, .6), (-.0004, .0285, .6), (-.0060, .0270, .6))]
    v, f = loft(rings)
    f.append(tuple(range(len(turn)))[::-1])
    soles = [make_object('Soles', v, f, [(0, 0)] * sum(map(len, f)))]
    bars = []
    for i, y in enumerate(np.linspace(-.118, -.050, 6)):
        spine = []
        for s in np.linspace(-1, 1, 6):
            x = shoe_middle(y) + s * .0185
            hit, normal, *_ = tree.ray_cast(Vector((x, y + .003 * s * (-1) ** i, .3)), Vector((0, 0, -1)))
            spine.append((np.array(hit), np.array(normal), s))
        rings = []
        for hit, normal, s in spine:
            lift = .0022 * (1 - s ** 6) - .0014 * s ** 6
            along = np.cross([1, 0, 0], normal)
            rings.append(np.array([hit - normal * .0012 - along * .0030, hit + normal * lift - along * .0016,
                                   hit + normal * lift + along * .0016, hit - normal * .0012 + along * .0030]))
        v, f = loft(rings, closed=False)
        bars.append(make_object('Laces', v, [q[::-1] for q in f], [(0, 0)] * (4 * len(f))))
    out = []
    for group in (soles, bars):
        obj = join(*group)
        v = points(obj) * [-1, 1, 1]
        faces = [tuple(p.vertices)[::-1] for p in obj.data.polygons]
        obj = join(obj, make_object(obj.name, v, faces, [(0, 0)] * sum(map(len, faces))))
        activate(obj)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        out.append(obj)
    # The upper below the top of the sole is hidden inside it.
    delete_faces(shoes, lambda f: max(v.co.z for v in f.verts) > .0245)
    for obj in out:
        copy_weights(obj, shoes, rig)
    return out


EAR = {}


def find_ear(body):
    """Where his left ear meets the head, for the temple of the glasses."""
    index = body.vertex_groups['ears'].index
    co = np.array([v.co[:] for v in body.data.vertices if v.co.x > 0 and any(g.group == index and g.weight > .3 for g in v.groups)])
    EAR.update(front=co[:, 1].min(), back=co[:, 1].max(), top=co[:, 2].max(), root=co[:, 0].min())


def optical(lens):
    """Analytic normals of the curved lens, so reflections sweep cleanly across the coarse mesh."""
    co = points(lens)
    middle = (co.min(0) + co.max(0)) / 2
    lens.data.normals_split_custom_set_from_vertices(
        [Vector((5 * x + 9 * (x - middle[0]), -1, 7 * (z - middle[2]) - .03)).normalized() for x, _, z in co])


def make_glasses(eye, tree, rig):
    """One-piece black sunglasses: straight brow bar, flush keyhole bridge, lenses narrower at the bottom."""
    count = 28
    half_w, half_h = .0288, .0182
    cx, cz = .0363, eye[2] - .0045
    front = eye[1] - .0218
    t = np.linspace(0, 2 * np.pi, count, endpoint=False) + np.pi / count

    def outline(grow=0., top=0.):
        """Lens edge pushed out by grow; the rim is heavier along the brow by top."""
        c, s = np.cos(t), np.sin(t)
        bend = np.where(s > 0, .32, .64)  # square shoulders, softer lower corners
        x = np.sign(c) * np.abs(c) ** bend * half_w
        z = np.sign(s) * np.abs(s) ** bend * half_h
        fall = (1 - z / half_h) / 2  # 0 at the brow, 1 at the bottom
        x = x - fall * np.where(x > 0, .0062, -.0056) * np.abs(x) / half_w
        z = z + .0013 * (x / half_w) * (1 - fall)
        size = np.hypot(x / half_w, z / half_h)
        return x + grow * x / half_w / size, z + (grow + top * (1 - fall) ** 2) * z / half_h / size

    def place(x, z, y):
        gx = cx + x
        return np.c_[gx, front + y + 2.6 * gx ** 2 + .06 * (z + .02), cz + z]
    rings = [place(*outline(), .0030), place(*outline(), -.0002), place(*outline(.0004), -.0010),
             place(*outline(.0013, .0030), -.0010), place(*outline(.0018, .0034), -.0004), place(*outline(.0018, .0034), .0034)]
    v, f = loft(rings)
    parts = [make_object('Frame', v, [q[::-1] for q in f], [(0, 0)] * (4 * len(f)))]
    x, z = outline(.0003)
    lens = [place(x * k, z * k, .0012 - .0014 * (1 - k * k)) for k in (1, .62)]
    v, f = loft(lens)
    f.append(tuple(range(count, 2 * count)))
    lenses = [make_object('Lens', v, f, [(0, 0)] * sum(map(len, f)))]
    optical(lenses[0])
    # Temple: starts flush in the outer top corner, tapers, and hugs the head behind the ear.

    def ground(y, z):
        hit = tree.ray_cast(Vector((.2, y, z)), Vector((-1, 0, 0)))[0]
        return hit.x if hit else .07
    ear = EAR
    hinge = place(np.array([half_w - .0012]), np.array([half_h * .66]), .0008)[0]
    over = np.array([ear['root'] + .0030, ear['front'] + .012, ear['top'] + .0035])
    spine = [hinge, hinge + [.0030, .0022, 0], hinge + [.0040, .0080, 0]]
    for k in (.35, .7):
        p = spine[2] * (1 - k) + over * k
        spine.append(np.array([max(p[0], ground(p[1], p[2]) + .0030), p[1], p[2]]))
    spine.append(over)
    for back, drop in ((.009, .0018), (.016, .0075), (.020, .0155), (.022, .0230)):
        y, z = over[1] + back, over[2] - drop
        spine.append(np.array([min(ground(y, z), ear['root'] + .004) + .0022, y, z]))
    heights = [.0044, .0043, .0040, .0033, .0028, .0025, .0023, .0021, .0019, .0011]
    widths = [.0014, .0015, .0016, .0015, .0014, .0014, .0013, .0013, .0012, .0008]
    rings = []
    for i, (p, h, w) in enumerate(zip(spine, heights, widths)):
        ahead = spine[min(i + 1, len(spine) - 1)] - spine[max(i - 1, 0)]
        up = np.cross([1., 0, 0], ahead)
        up = up / np.linalg.norm(up) if i > 2 else np.array([0, 0, 1.])
        side = np.array([1., 0, 0]) if i else np.array([0, -1., 0])
        rings.append(np.array([p + a * w * side + b * h * up for a, b in ((.6, 1), (1, .5), (1, -.5), (.6, -1), (-.8, -1), (-.8, 1))]))
    v, f = loft(rings)
    f += [tuple(range(6)), tuple(len(v) - k for k in range(1, 7))]
    parts.append(make_object('Frame', v, f, [(0, 0)] * sum(map(len, f))))
    bpy.context.view_layer.update()
    mirrored = []
    for obj in parts + lenses:
        v = points(obj) * [-1, 1, 1]
        faces = [tuple(p.vertices)[::-1] for p in obj.data.polygons]
        mirrored.append(make_object(obj.name.split('.')[0], v, faces, [(0, 0)] * sum(map(len, faces))))
    optical(mirrored[2])
    # Bridge: a solid block between the rims, level with the brow bar, arched underneath.
    inner = cx - half_w + .0022
    roof = cz + half_h + .0030
    arch = []
    for s in np.linspace(-1, 1, 9):
        x = s * inner
        low = cz + half_h * .42 + .0056 * (1 - s * s) ** .7
        top = roof - .0012 * abs(s)
        y = front + 2.6 * x * x + .06 * (half_h + .02) - .0004
        arch.append(np.array([[x, y - .0002, top], [x, y - .0008, top - .0010], [x, y - .0014, low + .0010], [x, y - .0008, low], [x, y + .0034, low], [x, y + .0034, top]]))
    v, f = loft(arch)
    bridge = make_object('Frame', v, [q[::-1] for q in f], [(0, 0)] * (4 * len(f)))
    frame = join(parts[0], parts[1], mirrored[0], mirrored[1], bridge)
    lens = join(lenses[0], mirrored[2])
    for obj in (frame, lens):
        rigid(obj, rig, 'head')
    return frame, lens
