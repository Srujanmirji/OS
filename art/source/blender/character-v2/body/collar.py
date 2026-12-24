"""Shirt tailoring: close the neck, add a real collar and placket, and lay pinstripes out panel by panel."""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

from bake import set_attribute
from meshkit import (activate, bvh, copy_weights, delete_faces, join, loft, make_object, normals, points, smoothstep,
                     uv_islands)

MIDDLE = .003  # x of the button line on the pack shirt
AXIS = np.array([0, -.022])  # vertical axis the neck opening is described around
# Fold line of the open collar by angle from the front (degrees): height in metres, authored for the belt at .967.
FOLD = np.array([(0, 1.380), (6, 1.386), (14, 1.400), (25, 1.422), (40, 1.448), (55, 1.466), (75, 1.481), (100, 1.489),
                 (130, 1.494), (180, 1.497)], float)
LEAF = .060  # length of the front edge of the collar
START = 23.  # degrees: stand and leaf start here, below it the open shirt front runs down to the first closed button
PANELS = dict(body=0, sleeve_l=1, sleeve_r=2, cuff_l=3, cuff_r=4, collar=5, placket=6)
YOKE_FRONT, YOKE_BACK = -.034, 1.345  # the yoke runs from just in front of the shoulder to this height on the back


def radial(tree, angle, z, reach=.4):
    """Distance from the neck axis to the outside of a surface at an angle and height."""
    d = Vector((math.sin(angle), -math.cos(angle), 0))
    start = Vector((AXIS[0], AXIS[1], z)) + d * reach
    hit = tree.ray_cast(start, -d)[0]
    return None if hit is None else (hit - Vector((AXIS[0], AXIS[1], z))).length


def spot(angle, radius, z):
    return np.array([AXIS[0] + math.sin(angle) * radius, AXIS[1] - math.cos(angle) * radius, z])


def fold_point(skin, angle, lift=0., out=0.):
    degrees = abs(math.degrees(angle))
    z = float(np.interp(degrees, FOLD[:, 0], FOLD[:, 1])) + lift
    # Average nearby rays so the line does not follow tendons.
    near = [radial(skin, angle + a, z + b, .16) for a in (-.12, 0, .12) for b in (-.006, .004)]
    gap = .0040 + .0010 * float(smoothstep(20, 60, degrees))
    p = spot(angle, max(n for n in near if n) + gap + out, z)
    p[0] += MIDDLE * float(smoothstep(30, 0, degrees))
    return p


def rebuild_neck(shirt, skin, rig):
    """Remove the pack's camp collar and deep V, carry the shirt up to the neck and add a folded collar."""
    source = shirt.copy()
    source.data = shirt.data.copy()
    bpy.context.scene.collection.objects.link(source)
    islands = uv_islands(shirt.data)
    height = lambda i: np.mean([shirt.data.polygons[f].center.z for f in i])
    collar = set(max(islands, key=height))

    def keep(face):
        c = face.calc_center_median()
        if face.index in collar:
            return False
        angle = math.atan2(c.x - AXIS[0], -(c.y - AXIS[1]))
        flat = math.hypot(c.x - AXIS[0], c.y - AXIS[1])
        limit = float(np.interp(abs(math.degrees(angle)), FOLD[:, 0], FOLD[:, 1])) - .056
        return abs(c.x) > .135 or c.z < limit or flat > .125
    delete_faces(shirt, keep)
    bm = bmesh.new()
    bm.from_mesh(shirt.data)
    layers = bm.verts.layers.int.new('new')
    from garments import rim_loops
    rim = max((r for r in rim_loops(bm) if min(v.co.z for e in r for v in e.verts) > 1.2), key=len)
    # Even out the cut edge before bridging it.
    ring = {v for e in rim for v in e.verts}
    around = {v: [e.other_vert(v) for e in v.link_edges if e.is_boundary] for v in ring}
    for _ in range(6):
        moved = {v: v.co * .5 + sum((o.co for o in n), Vector()) / len(n) * .5 for v, n in around.items()}
        for v, p in moved.items():
            v.co = p
    steps = 4
    base = {}
    for v in ring:
        angle = math.atan2(v.co.x - AXIS[0] - MIDDLE * (v.co.y < AXIS[1] and abs(v.co.x) < .03), -(v.co.y - AXIS[1]))
        base[v] = (v.co.copy(), Vector(fold_point(skin, angle, -.0015)))
    home = dict(base)
    edge = rim
    tree = skin
    for step in range(1, steps + 1):
        t = step / steps
        out = bmesh.ops.extrude_edge_only(bm, edges=edge)['geom']
        fresh = [g for g in out if isinstance(g, bmesh.types.BMVert)]
        old = {tuple(np.round(v.co, 6)): v for v in home}
        following = {}
        for v in fresh:
            start, end = home[old[tuple(np.round(v.co, 6))]]
            p = start.lerp(end, t)
            near, normal, _, gap = tree.find_nearest(p)
            floor = .009 * (1 - t) + .004 * t
            if (p - near).dot(normal) < floor:
                p = near + normal * floor
            v.co = p if step < steps else end
            v[layers] = 1
            following[v] = (start, end)
        home = following
        edge = [g for g in out if isinstance(g, bmesh.types.BMEdge)]
    fill = [f for f in bm.faces if any(v[layers] for v in f.verts)]
    inner = {v for v in bm.verts if v[layers] and not v.is_boundary}
    for _ in range(3):
        for v, p in {v: sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges) for v in inner}.items():
            v.co = v.co * .5 + p * .5
    sewn = bm.faces.layers.float.get('side')
    marks = [int(f[sewn] > .5 or any(v[layers] for v in f.verts)) for f in bm.faces]
    bm.verts.layers.int.remove(layers)
    bmesh.ops.recalc_face_normals(bm, faces=fill)
    bm.normal_update()
    bm.to_mesh(shirt.data)
    bm.free()
    set_attribute(shirt, 'made', marks, 'FACE')
    collar = make_collar(skin, bvh(shirt))
    set_attribute(collar, 'made', [1] * len(collar.data.polygons), 'FACE')
    placket = make_placket(bvh(shirt))
    set_attribute(placket, 'made', [1] * len(placket.data.polygons), 'FACE')
    for obj in (shirt, collar, placket):
        copy_weights(obj, source, rig)
    bpy.data.objects.remove(source)
    return collar, placket


def drape_point(tree, p, lift):
    """Rest a point on the shirt: outside the surface by lift."""
    near, normal, _, _ = tree.find_nearest(Vector(p))
    high = tree.ray_cast(Vector(p) + Vector((0, 0, .08)), Vector((0, 0, -1)))[0]
    q = np.array(near) + np.array(normal) * lift
    if high is not None and high.z + lift > q[2] and np.hypot(*(np.array(p) - q)[:2]) < .02 and normal.z > .5:
        q = np.array([p[0], p[1], high.z + lift])
    return q


def make_collar(skin, cloth, half=26):
    """Stand and leaf as one strip: inside of the stand, fold, leaf draped on the shirt, turned edge."""
    angles = np.radians(np.concatenate([np.linspace(START, 180, half + 1), np.linspace(180, 360 - START, half + 1)[1:]]))
    rows, along = [], []

    def out_from(turn):
        return np.array([math.sin(turn), -math.cos(turn), 0])

    def hem(turn, width=.042):
        """Outer edge of the leaf where it lies over the shoulder and back."""
        return fold_point(skin, turn, .0015, .0010) + (out_from(turn) + [0, 0, -.55]) * width
    shoulder = 78
    for angle in angles:
        side = 1 if angle <= math.pi else -1
        turn = angle if side > 0 else angle - 2 * math.pi
        degrees = abs(math.degrees(turn))
        front = float(smoothstep(70, START, degrees))
        fold = fold_point(skin, turn, .0015, .0010)
        outward = out_from(turn)
        edge = hem(turn)
        if degrees < shoulder:  # a straight edge from the shoulder to the point, which lies on the chest
            t = (shoulder - degrees) / (shoulder - START)
            point = fold_point(skin, side * math.radians(START), .0015, .0010) + LEAF * np.array([side * .74, -.10, -.66])
            edge = hem(side * math.radians(shoulder)) * (1 - t) + point * t
        inside = [fold_point(skin, turn, -.034 * (1 - .45 * front), -.0030), fold_point(skin, turn, -.010 * (1 - .5 * front), -.0022)]
        leaf = [drape_point(cloth, fold + (edge - fold) * k, lift)
                for k, lift in ((.05, .0044), (.18, .0052), (.42, .0042), (.72, .0031), (1., .0026))]
        crown = fold + np.array([0, 0, .0022]) + outward * .0016
        edge = leaf[-1]
        under = [edge + (edge - leaf[-2]) * .02 - np.array([0, 0, .0004]), leaf[-2] * .45 + edge * .55]
        under = [drape_point(cloth, q, .0010) for q in under]
        rows.append(np.array([*inside, crown, *leaf, *under]))
    grid = np.array(rows)
    for _ in range(6):  # iron the leaf along its length
        grid[1:-1, 3:8] = grid[1:-1, 3:8] * .5 + (grid[:-2, 3:8] + grid[2:, 3:8]) * .25
    for row in grid[:, 3:8]:
        for k, lift in enumerate((.0044, .0050, .0040, .0029, .0024)):
            near, normal, _, _ = cloth.find_nearest(Vector(row[k]))
            gap = (Vector(row[k]) - near).dot(normal)
            row[k] += np.array(normal) * max(0, lift - gap)
    middle = grid[:, 5]
    length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(middle, axis=0), axis=1))]
    along = length - length[len(length) // 2]
    # Close the two front ends with a thin return so the leaf has thickness.
    first, last = grid[0].copy(), grid[-1].copy()
    for end in (first, last):
        end[3:] = np.array([drape_point(cloth, p, .0006) for p in end[3:]])
    grid = np.concatenate([first[None], grid, last[None]])
    along = np.r_[along[0], along, along[-1]]
    v, f = loft(list(grid), closed=False)
    collar = make_object('Shirt', v, f, [(0, 0)] * (4 * len(f)))
    set_attribute(collar, 'along', np.repeat(along, grid.shape[1]))
    set_attribute(collar, 'leaf', np.tile([0, 0, 0, .05, .18, .42, .72, 1, .8, .8], len(grid)))
    # A turned facing finishes the raw edge of the open front between the two stand ends.
    rows = []
    for angle in np.radians(np.linspace(-START - 1.5, START + 1.5, 19)):
        rows.append(np.array([fold_point(skin, angle, -.030, -.0034), fold_point(skin, angle, -.004, -.0014),
                              fold_point(skin, angle, .0008, .0004), fold_point(skin, angle, -.0006, .0022), fold_point(skin, angle, -.0060, .0014)]))
    v, f = loft(rows, closed=False)
    facing = make_object('Shirt', v, f, [(0, 0)] * (4 * len(f)))
    set_attribute(facing, 'along', np.repeat(np.linspace(-.05, .05, len(rows)), 5) + along.max())
    set_attribute(facing, 'leaf', [0.] * len(v))
    return join(collar, facing)


def make_placket(cloth, rows=26, half=.0150, rise=.0019):
    """Raised button band from the opening down into the waistband."""
    from garments import BELT_HALF, FIT
    rings = []
    for z in np.linspace(FOLD[0, 1] - .0005, FIT['belt'] + BELT_HALF - .004, rows):
        ring = []
        for x, lift in ((-half, -.0008), (-half + .0007, rise), (-half * .33, rise + .0003), (half * .33, rise + .0003), (half - .0007, rise), (half, -.0008)):
            hit = cloth.ray_cast(Vector((MIDDLE + x, -.6, z)), Vector((0, 1, 0)))[0]
            ring.append((MIDDLE + x, (hit.y if hit else rings[-1][0][1]) - lift, z))
        rings.append(np.array(ring))
    # A stiff band does not follow every wrinkle.
    grid = np.array(rings)
    for _ in range(4):
        grid[1:-1, :, 1] = np.minimum(grid[1:-1, :, 1], grid[1:-1, :, 1] * .5 + (grid[:-2, :, 1] + grid[2:, :, 1]) * .25)
    grid[:, :, 1] = np.minimum(grid[:, :, 1], np.array(rings)[:, :, 1] + .0006)  # but it never sinks into the shirt
    v, f = loft(list(grid), closed=False)
    return make_object('Shirt', v, [q[::-1] for q in f], [(0, 0)] * (4 * len(f)))


def name_panels(shirt):
    """Tag every face of the pack shirt with its tailored panel, before collar and placket are joined."""
    islands = uv_islands(shirt.data)
    panel = np.zeros(len(shirt.data.polygons))
    for island in islands:
        x = np.mean([shirt.data.polygons[f].center.x for f in island])
        if abs(x) > .12:
            panel[island] = PANELS['sleeve_l' if x > 0 else 'sleeve_r']
    side = np.array([d.value for d in shirt.data.attributes['side'].data])
    panel[side > .5] = side[side > .5] + 2
    set_attribute(shirt, 'panel', panel, 'FACE')


def ease_armpits(shirt, rig):
    """Relax the pinched cloth the pack garment leaves under each arm."""
    panel = np.array([d.value for d in shirt.data.attributes['panel'].data])
    touching = [set() for _ in shirt.data.vertices]
    links = [set() for _ in shirt.data.vertices]
    for p in shirt.data.polygons:
        for a, b in p.edge_keys:
            links[a].add(b)
            links[b].add(a)
        for v in p.vertices:
            touching[v].add(int(panel[p.index]))
    co = points(shirt)
    for number in (PANELS['sleeve_l'], PANELS['sleeve_r']):
        seam = [i for i, t in enumerate(touching) if {0, number} <= t]
        pit = co[min(seam, key=lambda i: co[i, 2])]
        weight = smoothstep(.075, .030, np.linalg.norm((co - pit) * [1, 1, .8], axis=1))
        chosen = np.nonzero(weight)[0]
        for _ in range(30):
            mean = np.array([co[list(links[i])].mean(0) for i in chosen])
            co[chosen] += (mean - co[chosen]) * weight[chosen, None] * .6
    from meshkit import set_points
    set_points(shirt, co)


def clear_skin(shirt, skin, gap=.006):
    """Lift the pack shirt off the shoulders wherever the body shows through or nearly does."""
    co = points(shirt)
    for i, p in enumerate(co):
        if p[2] > 1.24:
            near, normal, _, _ = skin.find_nearest(Vector(p))
            away = (Vector(p) - near).dot(normal)
            if away < gap and (Vector(p) - near).length < .03:
                co[i] = p + np.array(normal) * (gap - away)
    from meshkit import set_points
    set_points(shirt, co)


def finish(shirt, collar, placket):
    for obj in (collar, placket):
        set_attribute(obj, 'cuff', [1.] * len(obj.data.vertices))
    set_attribute(collar, 'panel', [PANELS['collar']] * len(collar.data.polygons), 'FACE')
    set_attribute(placket, 'panel', [PANELS['placket']] * len(placket.data.polygons), 'FACE')
    join(shirt, collar, placket)
    # Distance from the sewn armhole, for the seam line where the stripes change direction.
    panel = np.array([d.value for d in shirt.data.attributes['panel'].data])
    touching = {}
    for p in shirt.data.polygons:
        for v in p.vertices:
            touching.setdefault(v, set()).add(int(panel[p.index]))
    co = points(shirt)
    rim = [co[v] for v, t in touching.items() if 0 in t and t & {PANELS['sleeve_l'], PANELS['sleeve_r']}]
    tree = KDTree(len(rim))
    for i, p in enumerate(rim):
        tree.insert(p, i)
    tree.balance()
    set_attribute(shirt, 'armhole', [tree.find(p)[2] for p in co])
    return shirt


def gauss(a, sigma):
    """Smooth along axis 0 with held ends."""
    r = int(3 * sigma) + 1
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    padded = np.concatenate([a[:1]] * r + [a] + [a[-1:]] * r)
    return np.stack([np.convolve(padded[:, i], k / k.sum(), 'valid') for i in range(a.shape[1])], 1)


class Grain:
    """Smooth thread coordinates (metres across the stripes) as functions of rest position, one per panel."""

    def __init__(self, shirt, rig):
        from garments import FIT, ring_radius
        panel = np.array([d.value for d in shirt.data.attributes['panel'].data])
        co = points(shirt)
        body = co[sorted({v for p in shirt.data.polygons if panel[p.index] == 0 for v in p.vertices})]
        self.centre = np.array([MIDDLE, -.015, 0])
        self.z = np.arange(FIT['belt'] + .02, 1.345, .01)
        rings = np.array([ring_radius(body, z, self.centre)[1] for z in self.z])
        self.theta = ring_radius(body, self.z[0], self.centre)[0]
        fine = np.linspace(-np.pi, np.pi, 361)
        radius = gauss(np.array([np.interp(fine, self.theta, r, period=2 * np.pi) for r in rings]), 3)
        xy = np.stack([np.cos(fine) * radius, np.sin(fine) * radius], 2)
        step = np.linalg.norm(np.diff(xy, axis=1), axis=2)
        arc = np.concatenate([np.zeros((len(radius), 1)), np.cumsum(step, 1)], 1)
        at = lambda a: np.array([np.interp(a, fine, row) for row in arc])[:, None]
        self.fine, self.front, self.back = fine, arc - at(-np.pi / 2), arc - at(np.pi / 2)
        self.arms = {}
        for side in 'lr':
            chosen = co[sorted({v for p in shirt.data.polygons if panel[p.index] in (PANELS[f'sleeve_{side}'], PANELS[f'cuff_{side}']) for v in p.vertices})]
            bones = [rig.data.bones[n] for n in (f'upperarm_{side}', f'lowerarm_{side}')]
            line = np.array([bones[0].head_local, bones[1].head_local, bones[1].tail_local])
            level = np.arange(chosen[:, 2].min() + .01, bones[0].head_local.z, .012)
            middle = np.array([np.interp(level, line[::-1, 2], line[::-1, i]) for i in (0, 1)]).T
            for i, z in enumerate(level):
                near = chosen[np.abs(chosen[:, 2] - z) < .014]
                if len(near) > 8:
                    middle[i] = (near.max(0)[:2] + near.min(0)[:2]) / 2
            middle = gauss(middle, 5)
            girth = np.array([np.mean(np.linalg.norm(chosen[np.abs(chosen[:, 2] - z) < .014][:, :2] - m, axis=1)) for z, m in zip(level, middle)])
            self.arms[side] = level, middle, gauss(girth[:, None], 5)[:, 0], 1 if side == 'l' else -1

    def torso(self, p):
        """Front, back and yoke. Returns the thread coordinate and the distance to the nearest panel seam."""
        rel = p - self.centre
        theta = np.arctan2(rel[:, 1], rel[:, 0])
        level = np.clip((p[:, 2] - self.z[0]) / .01, 0, len(self.z) - 1.001)
        i, f = level.astype(int), level % 1
        column = (theta + np.pi) / (2 * np.pi) * 360
        j = np.clip(column.astype(int), 0, 359)
        g = column - j

        def look(table):
            row = lambda k: table[k, j] * (1 - g) + table[k, j + 1] * g
            return row(i) * (1 - f) + row(i + 1) * f
        # Above the armhole the front hangs from the shoulder: stripes keep their x instead of closing on the neck.
        high = smoothstep(1.26, 1.36, p[:, 2])
        x = rel[:, 0]
        flat = x * (1 + 1.6 * x * x)
        # In front and behind the cloth hangs straight; it only wraps round the body near the side seams.
        high = np.maximum(high, smoothstep(.135, .070, np.abs(x)))
        front = look(self.front) * (1 - high) + flat * high
        behind = -look(self.back) * (1 - high) + flat * high
        is_front = rel[:, 1] < 0
        yoke = ((p[:, 2] > YOKE_BACK) & (p[:, 1] > YOKE_FRONT))
        s = np.where(yoke, flat, np.where(is_front, front, behind))  # the yoke is cut lengthwise, so the back's stripes run on over it
        lower = p[:, 2] < YOKE_BACK
        seam = np.where(lower, np.where(np.abs(x) > .08, np.abs(rel[:, 1]), 9), 9)
        edge = np.where((p[:, 1] > YOKE_FRONT) & (np.abs(p[:, 2] - YOKE_BACK) < .01) & (p[:, 1] > .0), np.abs(p[:, 2] - YOKE_BACK), 9)
        shoulder = np.where(p[:, 2] > YOKE_BACK, np.abs(p[:, 1] - YOKE_FRONT), 9)
        return s, np.minimum(np.minimum(seam, edge), shoulder)

    def sleeve(self, p, side):
        level, middle, girth, sign = self.arms[side]
        z = np.clip(p[:, 2], level[0], level[-1])
        across = np.array([np.interp(z, level, middle[:, i]) for i in (0, 1)]).T
        slope = (middle[-1] - middle[-6]) / (level[-1] - level[-6])
        across += np.maximum(p[:, 2] - level[-1], 0)[:, None] * slope
        rel = p[:, :2] - across
        radius = np.interp(z, level, girth)
        s = np.arctan2(rel[:, 1], sign * rel[:, 0]) * radius
        # Only the outside of the cap runs straight up to the seam; under the arm the stripes keep going round.
        cap = smoothstep(level[-1] - .05, level[-1] + .01, p[:, 2]) * smoothstep(-.35, .35, sign * rel[:, 0] / radius)
        t = rel[:, 1] / np.maximum(radius, .02)
        flat = radius * (np.arcsin(np.clip(t, -.85, .85)) + (t - np.clip(t, -.85, .85)) * 1.9)
        return s * (1 - cap) + flat * cap
