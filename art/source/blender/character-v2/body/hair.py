"""Scripted card hair: short sides, fuller top brushed up and back, brows and a thin moustache.

A height field over the scalp defines the silhouette. A dark under-shell fills the volume and strand cards
flow over it, so the alpha-tested cards never show scalp through the top.
"""
import math

import numpy as np
from mathutils import Vector

from meshkit import make_object, noise3, rigid, smoothstep

CENTRE = np.array([0, -.045, 1.605])
STRIPS = 8  # columns in the strand atlas: 0-3 dense, 4-5 medium, 6 wisps, 7 short facial hair
# Hairline elevation (degrees) by azimuth from the front: forehead, temple, sideburn, ear, nape.
HAIRLINE = np.array([(0, 28), (14, 28.5), (28, 30), (40, 29), (50, 23), (57, 12), (61, -4), (64, -17), (72, -19), (75, -7),
                     (80, 1), (96, 4), (107, 0), (115, -13), (124, -29), (136, -40), (155, -46), (180, -47)], float)


def directions(azimuth, elevation):
    a, e = np.radians(azimuth), np.radians(elevation)
    return np.c_[np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)]


def angles(d):
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    return np.degrees(np.arctan2(d[:, 0], -d[:, 1])), np.degrees(np.arcsin(np.clip(d[:, 2], -1, 1)))


def hairline(azimuth):
    return np.interp(np.abs(azimuth), HAIRLINE[:, 0], HAIRLINE[:, 1])


class Scalp:
    """Smooth radius map of the skull (ears removed) plus the hair height above it."""

    def __init__(self, tree):
        self.az = np.arange(-180, 180, 5.)
        self.el = np.arange(-60, 91, 5.)
        grid = np.full((len(self.az), len(self.el)), np.nan)
        for i, a in enumerate(self.az):
            for j, e in enumerate(self.el):
                d = directions(np.array([a]), np.array([e]))[0]
                hit = tree.ray_cast(Vector(CENTRE + d * .16), Vector(-d))[0]
                if hit is None:
                    continue
                ear = 66 < abs(a) < 128 and -40 < e < 10
                if not ear:
                    grid[i, j] = (hit - Vector(CENTRE)).length
        for j in range(grid.shape[1]):
            good = ~np.isnan(grid[:, j])
            grid[:, j] = np.interp(self.az, self.az[good], grid[good, j], period=360)
        for _ in range(2):
            padded = np.concatenate([grid[-1:], grid, grid[:1]])
            grid = .5 * grid + .25 * (padded[:-2] + padded[2:])
        self.grid = grid

    def radius(self, d):
        a, e = angles(d)
        i = ((a + 180) / 5) % len(self.az)
        j = np.clip((e + 60) / 5, 0, len(self.el) - 1.001)
        i0, j0 = i.astype(int) % len(self.az), j.astype(int)
        fi, fj = i - np.floor(i), j - j0
        i1 = (i0 + 1) % len(self.az)
        g = self.grid
        return (g[i0, j0] * (1 - fi) + g[i1, j0] * fi) * (1 - fj) + (g[i0, j0 + 1] * (1 - fi) + g[i1, j0 + 1] * fi) * fj

    def inside(self, d):
        """Degrees inside the hairline."""
        a, e = angles(d)
        return e - hairline(a)

    def height(self, d):
        a, e = angles(d)
        inside = self.inside(d)
        front = smoothstep(75, 35, np.abs(a))
        back = smoothstep(110, 165, np.abs(a))
        side = .0055 + .0125 * smoothstep(2, 36, e)
        rear = .0050 + .0150 * smoothstep(-30, 40, e)
        base = side * (1 - back) + rear * back
        top = smoothstep(34, 62, e)
        crown = .024 + .009 * smoothstep(-.3, .55, -d[:, 1] / np.linalg.norm(d, axis=1))
        h = base * (1 - top) + crown * top
        quiff = front * smoothstep(1, 17, inside)
        h = np.maximum(h, quiff * (.0245 + .008 * smoothstep(10, 30, inside)))
        # Slightly fuller on his left, where the sweep falls.
        h *= 1 + .10 * smoothstep(-.4, .7, d[:, 0]) * top
        locks = noise3(d * [1, .45, 1] + [0, 0, 0], 7.5, 3) * .14 + noise3(d, 15, 5) * .05
        return h * (1 + locks) * smoothstep(-1, 9, inside)

    def surface(self, d, level):
        d = d / np.linalg.norm(d, axis=1, keepdims=True)
        return CENTRE + d * (self.radius(d) + self.height(d) * level)[:, None]

    def normal(self, d, level=1):
        d = d / np.linalg.norm(d, axis=1, keepdims=True)
        u = np.cross(d, [0, 0, 1.0])
        bad = np.linalg.norm(u, axis=1) < .05
        u[bad] = [1, 0, 0]
        u /= np.linalg.norm(u, axis=1, keepdims=True)
        v = np.cross(d, u)
        s = .10
        pu = self.surface(d + u * s, level) - self.surface(d - u * s, level)
        pv = self.surface(d + v * s, level) - self.surface(d - v * s, level)
        n = np.cross(pu, pv)
        n *= np.sign(np.sum(n * d, 1))[:, None]
        n = n / np.linalg.norm(n, axis=1, keepdims=True)
        n = n * .75 + d * .25
        return n / np.linalg.norm(n, axis=1, keepdims=True)


def flow(d):
    """Combing direction: up and back over the top, back and down at the sides and nape."""
    a, e = angles(d)
    inside = e - hairline(a)
    top = np.maximum(smoothstep(26, 50, e), smoothstep(62, 48, np.abs(a)) * smoothstep(-6, 0, inside))[:, None]
    front = (smoothstep(60, 25, np.abs(a)) * smoothstep(75, 30, e))[:, None]
    swirl = noise3(d, 3.2, 8)[:, None]
    x = d[:, :1]
    over = np.c_[1.15 * x + .20 + .45 * swirl, np.ones_like(x), np.full_like(x, .1)]
    over = over + front * np.array([0, 0, .55])
    side = np.c_[np.zeros_like(x), np.full_like(x, .85), np.full_like(x, -.62)]
    back = np.c_[.35 * swirl, np.full_like(x, .1), np.full_like(x, -1.)]
    rear = smoothstep(105, 150, np.abs(a))[:, None]
    sideburn = (smoothstep(76, 66, np.abs(a)) * smoothstep(8, -6, e))[:, None]
    low = side * (1 - rear) + back * rear
    low = low * (1 - sideburn) + np.array([0, .25, -1.]) * sideburn
    # Behind the crown the combed top falls into the back.
    crown = smoothstep(.15, .75, d[:, 1])[:, None]
    over = over * (1 - crown) + np.c_[.4 * swirl, np.full_like(x, .5), np.full_like(x, -1.)] * crown
    f = over * top + low * (1 - top)
    f = f - d * np.sum(f * d, 1)[:, None]
    return f / np.linalg.norm(f, axis=1, keepdims=True)


def fibonacci(n):
    i = np.arange(n) + .5
    z = 1 - 2 * i / n
    a = np.pi * (1 + 5 ** .5) * i
    r = np.sqrt(1 - z * z)
    return np.c_[r * np.cos(a), r * np.sin(a), z]


class Cards:
    def __init__(self):
        self.verts, self.faces, self.uvs, self.normals = [], [], [], []

    def add(self, spine, across, width, normal, strip, taper=.75, v0=0., v1=1.):
        """spine (k, 3), across unit vectors (k, 3), normal (k, 3)."""
        k = len(spine)
        base = len(self.verts)
        t = np.linspace(0, 1, k)
        half = width / 2 * (1 - (1 - taper) * t)
        for i in range(k):
            for s in (-1, 1):
                self.verts.append(spine[i] + across[i] * half[i] * s)
                self.normals.append(normal[i])
        u0, u1 = (strip + .02) / STRIPS, (strip + .98) / STRIPS
        for i in range(k - 1):
            a = base + 2 * i
            self.faces.append((a, a + 1, a + 3, a + 2))
            va, vb = v0 + (v1 - v0) * t[i], v0 + (v1 - v0) * t[i + 1]
            self.uvs += [(u0, va), (u1, va), (u1, vb), (u0, vb)]

    def build(self, name):
        obj = make_object(name, self.verts, self.faces, self.uvs)
        obj.data.normals_split_custom_set_from_vertices([Vector(n).normalized() for n in self.normals])
        return obj


def walk(scalp, start, length, steps, levels, wobble, wave=0, phase=0):
    """Walk over the hair surface from unit direction start; returns spine points and directions."""
    d = start[None] / np.linalg.norm(start)
    dirs = [d[0]]
    step = length / steps
    for i in range(steps):
        f = flow(d)
        turn = wobble * (.4 + i / steps) + wave * math.sin(phase + 4.2 * i / steps)
        side = np.cross(d, f)
        f = f + side * turn
        radius = scalp.radius(d) + scalp.height(d) * .8
        d = d + f * (step / radius)[:, None]
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        dirs.append(d[0])
    dirs = np.array(dirs)
    base = scalp.radius(dirs)
    return CENTRE + dirs * (base + scalp.height(dirs) * levels[0:len(dirs)] + .0008)[:, None], dirs


def make_hair(tree, rig):
    rng = np.random.default_rng(21)
    scalp = Scalp(tree)
    cards = Cards()
    # Under-shell: closes the volume below the cards.
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    dirs = np.array([v.co[:] for v in bm.verts])
    inside = scalp.inside(dirs)
    index = {}
    verts, faces, uvs, norms = [], [], [], []
    for face in bm.faces:
        ids = [v.index for v in face.verts]
        if min(inside[ids]) < 1.5:
            continue
        for i in ids:
            if i not in index:
                index[i] = len(verts)
                verts.append(i)
        faces.append([index[i] for i in ids])
    bm.free()
    kept = dirs[verts]
    shell = scalp.surface(kept, .72) + kept * .0004
    norms = scalp.normal(kept)
    a, e = angles(kept)
    along = np.where((e > 50)[:, None], np.c_[kept[:, 0] * 3, kept[:, 1] * 1.2], np.c_[np.radians(a) * 2.2, np.radians(e) * -1.0])
    for face in faces:
        q = along[face]
        q = q - np.floor(q.min(0))
        uvs += [((.03 + .94 * (min(x, .999) if x < 1 else x - math.floor(x))) / STRIPS, .12 + .5 * (y % 1)) for x, y in q]
    shell_obj = make_object('Hair', shell, faces, uvs)
    shell_obj.data.normals_split_custom_set_from_vertices([Vector(n) for n in norms])

    # Cards, inner layer first.
    for layer, (count, k0, k1) in enumerate(((620, .35, .85), (680, .45, 1.06), (260, .7, 1.14))):
        seeds = fibonacci(count * 2)
        seeds = seeds @ rotation(rng.uniform(0, 6, 3))
        seeds = seeds[seeds[:, 2] > -.8]
        t = scalp.inside(seeds)
        azimuth, elevation = angles(seeds)
        for d, inside_deg, az, el in zip(seeds, t, azimuth, elevation):
            if inside_deg < .6:
                continue
            up = float(smoothstep(24, 46, el))
            near_front = abs(az) < 58 and inside_deg < 22
            rear = float(smoothstep(110, 150, abs(az)))
            length = (1 - up) * (.021 + .016 * float(smoothstep(-20, 30, el)) - .006 * rear * (el < 0)) + up * .054
            if near_front:
                length = max(length, .062)
                up = max(up, .9)
            if el < -8:
                length *= .62
            length *= rng.uniform(.8, 1.15)
            if up < .5 and layer == 2 and rng.random() < .6:
                continue
            steps = 5 if up > .5 else 3
            ramp = np.linspace(0, 1, steps + 1)
            if near_front and inside_deg < 9:
                soft = rng.random() < .30  # short baby hairs loosen the front line
                length = rng.uniform(.018, .032) if soft else length
                levels = np.r_[0, np.linspace(.45 if soft else .75, k1 * (.75 if soft else 1), steps)]
            else:
                levels = k0 + (k1 - k0) * ramp ** .7
                if inside_deg < 8:
                    levels = np.minimum(levels, .1 + ramp * 1.0)
            levels = levels + rng.uniform(-.05, .07)
            tip = rng.uniform(.0, .07) * (1 if up > .5 else .8)
            levels = levels + tip * ramp ** 3
            if 55 < abs(az) < 80 and el < 6:
                levels = levels * .5  # sideburns lie flat under the temple bar
            # Neighbouring cards share the same drift so they read as locks, not fur.
            clump = noise3(d[None], 5.5, 11)[0]
            front_line = near_front and inside_deg < 9
            spine, path = walk(scalp, d, length, steps, levels, (.18 if front_line else .55) * clump + rng.normal(0, .05 if front_line else .10), .42 * up, 3 * noise3(d[None], 3.1, 17)[0])
            if up < .5:
                edge = scalp.inside(path) > -2.5
                edge |= np.abs(angles(path)[0]) > 118
                if not edge.all():
                    continue
            tangent = np.gradient(spine, axis=0)
            tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
            normal = scalp.normal(path)
            across = np.cross(tangent, normal)
            across /= np.linalg.norm(across, axis=1, keepdims=True)
            roll = rng.normal(0, .08 if front_line else .22)
            across = across * math.cos(roll) + normal * math.sin(roll)
            width = (.0165 if up > .5 else .0120) * rng.uniform(.8, 1.2)
            strip = rng.choice([0, 1, 2, 3], p=[.25] * 4) if layer == 0 else rng.choice([0, 1, 2, 3, 4, 5], p=[.12, .12, .12, .12, .26, .26])
            if layer == 2:
                strip = rng.choice([4, 5, 6])
            if near_front and inside_deg < 5:
                strip, width = rng.choice([4, 5, 6]), width * .6
            shade = normal * .85 + across * rng.normal(0, .22)
            cards.add(spine, across, width, shade, strip, taper=.8 if up > .5 else .65)
    card_obj = cards.build('Hair')
    return scalp, shell_obj, card_obj


def rotation(v):
    from mathutils import Euler
    return np.array(Euler(v).to_matrix())


def facial_cards(tree, eye):
    """Fine brow and moustache cards laid on the skin."""
    rng = np.random.default_rng(5)
    cards = Cards()

    def ground(x, z):
        hit, normal, *_ = tree.ray_cast(Vector((x, -.4, z)), Vector((0, 1, 0)))
        return np.array(hit), np.array(normal)

    def lay(x, z, direction, length, width, lift, steps=2):
        p, n = ground(x, z)
        t = np.array([direction[0], 0, direction[1]])
        t = t - n * t.dot(n)
        t /= np.linalg.norm(t)
        spine, norms = [], []
        for s in np.linspace(0, 1, steps + 1):
            q, m = ground(*(p + t * length * (s - .15))[[0, 2]])
            spine.append(q + m * (.0003 + lift * s))
            norms.append(m)
        across = np.cross(t, n)
        cards.add(np.array(spine), np.array([across] * len(spine)), width, np.array(norms), 7, taper=.9, v0=.02, v1=.98)
    for side in (-1, 1):
        # Brow: from above the inner eye corner to past the outer corner.
        for s in np.linspace(0, 1, 26):
            x = side * (.0125 + .0400 * s)
            z = eye[2] + .0162 + .0048 * math.sin(math.pi * min(1, s * .78 + .05)) - .0045 * s ** 3
            for row in (0,):
                lay(x, z + row * .0017 * (1 - .5 * s) + rng.normal(0, .0004), (side, .55 - .95 * s + row * -.15), .0085, .0062, .0007)
    return cards
