"""Scripted card hair: close sides, a parted top that sweeps up and out in broad waves, and brows.

A height field over the scalp defines the silhouette. A dark under-shell fills the volume and strand cards
flow over it, so the alpha-tested cards never show scalp through the top.
"""
import math

import numpy as np
from mathutils import Vector

from meshkit import make_object, noise3, smoothstep

CENTRE = np.array([0, -.045, 1.605])
STRIPS = 8  # columns in the strand atlas: 0 fully opaque (under-shell), 1-3 dense, 4-5 medium, 6 wisps, 7 short separate hairs
# Hairline elevation (degrees) by azimuth from the front: forehead, temple, sideburn, ear, nape.
HAIRLINE = np.array([(0, 27), (12, 28.5), (26, 29), (40, 26), (50, 19), (57, 9), (61, -5), (64, -16), (73, -18), (77, -9),
                     (82, -4), (96, -3), (107, -8), (115, -21), (124, -34), (136, -42), (155, -45), (180, -45)], float)
PART, FAN = .12, .74  # the part sits over his left eye; FAN is how fast the locks spread towards the back
CLUMPS = 3.1  # waves per unit of the fan coordinate, about six across the top


def directions(azimuth, elevation):
    a, e = np.radians(azimuth), np.radians(elevation)
    return np.c_[np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)]


def angles(d):
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    return np.degrees(np.arctan2(d[:, 0], -d[:, 1])), np.degrees(np.arcsin(np.clip(d[:, 2], -1, 1)))


def hairline(azimuth):
    """Slightly irregular line, so the front never reads as cut with a ruler."""
    a = np.asarray(azimuth, float)
    ragged = 1.1 * np.sin(a * .21 + .7) + .8 * np.sin(a * .47 + 2.1) + .5 * np.sin(a * .93)
    return np.interp(np.abs(a), HAIRLINE[:, 0], HAIRLINE[:, 1]) + ragged


def fan(d):
    """(across, along, spread): the lock coordinate that stays constant along each swept strand."""
    along = d[:, 1] + 1
    spread = .34 + FAN * along
    across = (d[:, 0] - PART) / spread
    return across - .13 * np.sin(3.4 * along + 1.1 + across), along, spread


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
        d = d / np.linalg.norm(d, axis=1, keepdims=True)
        inside = self.inside(d)
        front = smoothstep(78, 40, np.abs(a))
        # Clipped sides: 6 to 9 mm below the temple line, then growing into the swept top.
        side = .0048 + .0042 * smoothstep(-8, 16, e) + .0185 * smoothstep(12, 42, e)
        rear = .0036 + .0054 * smoothstep(-36, -4, e) + .0120 * smoothstep(8, 50, e)
        back = smoothstep(110, 165, np.abs(a))
        base = side * (1 - back) + rear * back
        top = smoothstep(34, 60, e)
        h = base * (1 - top) + (.0225 + .0060 * smoothstep(-.3, .55, -d[:, 1])) * top
        h = np.maximum(h, front * smoothstep(-1, 19, inside) * (.0200 + .0110 * smoothstep(8, 28, inside)))
        # Broad waves along the sweep, a shallow part, and a little irregularity.
        q, along, _ = fan(d)
        crest = np.maximum(top, front * smoothstep(1, 12, inside))
        wave = np.cos(2 * np.pi * (q * CLUMPS + .22 * np.sin(5 * q + 1)))
        h *= 1 + crest * (.10 * wave - .26 * np.exp(-(q / .07) ** 2) * smoothstep(1.2, .5, along))
        h *= 1 + .07 * noise3(d * [1, .45, 1], 6.5, 3) * crest + .04 * noise3(d, 15, 5)
        return h * smoothstep(-1, 7, inside)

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
        s = .065
        pu = self.surface(d + u * s, level) - self.surface(d - u * s, level)
        pv = self.surface(d + v * s, level) - self.surface(d - v * s, level)
        n = np.cross(pu, pv)
        n *= np.sign(np.sum(n * d, 1))[:, None]
        n = n / np.linalg.norm(n, axis=1, keepdims=True)
        n = n * .85 + d * .15
        return n / np.linalg.norm(n, axis=1, keepdims=True)


def flow(d):
    """Combing direction: up and out from the part over the top, back and down at the sides, down at the nape."""
    a, e = angles(d)
    inside = e - hairline(a)
    top = np.maximum(smoothstep(24, 46, e), smoothstep(62, 48, np.abs(a)) * smoothstep(-6, 0, inside))[:, None]
    q, along, spread = fan(d)
    ones = np.ones(len(d))
    rise = smoothstep(75, 30, e) * smoothstep(80, 30, np.abs(a))
    # Follow the fan: strands leave the front line upwards, curve outwards, then lie back.
    over = np.c_[q * FAN + .13 * 3.4 * np.cos(3.4 * along + 1.1 + q) * spread, ones, 0.1 + .85 * rise]
    swirl = noise3(d, 3.2, 8)
    side = np.c_[0 * ones, .9 * ones, -.55 * ones]
    back = np.c_[.35 * swirl, .1 * ones, -ones]
    rear = smoothstep(105, 150, np.abs(a))[:, None]
    burn = (smoothstep(80, 70, np.abs(a)) * smoothstep(8, -4, e))[:, None]
    low = side * (1 - rear) + back * rear
    low = low * (1 - burn) + np.array([0, .22, -1.]) * burn
    # Behind the crown the combed top falls into the back.
    crown = smoothstep(.15, .75, d[:, 1])[:, None]
    over = over * (1 - crown) + np.c_[.4 * swirl + .5 * d[:, 0], .5 * ones, -ones] * crown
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


def walk(scalp, start, length, steps, levels, wobble, clump=0.):
    """Walk over the hair surface from unit direction start; returns spine points and directions."""
    d = start[None] / np.linalg.norm(start)
    dirs = [d[0]]
    step = length / steps
    for i in range(steps):
        f = flow(d)
        f = f + np.cross(d, f) * wobble * (.4 + i / steps)
        radius = scalp.radius(d) + scalp.height(d) * .8
        d = d + f * (step / radius)[:, None]
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        if clump:  # strands of one lock close up towards its ridge
            q, _, spread = fan(d)
            ridge = (np.round(q * CLUMPS + .22 * np.sin(5 * q + 1)) - .22 * np.sin(5 * q + 1)) / CLUMPS
            d[:, 0] += (ridge - q) * spread * clump / steps * (i + 1) / steps * 2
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
        if min(inside[ids]) < 5:
            continue
        for i in ids:
            if i not in index:
                index[i] = len(verts)
                verts.append(i)
        faces.append([index[i] for i in ids])
    bm.free()
    kept = dirs[verts]
    shell = scalp.surface(kept, .66) + kept * .0004
    norms = scalp.normal(kept)
    a, e = angles(kept)
    along = np.where((e > 50)[:, None], np.c_[kept[:, 0] * 3, kept[:, 1] * 1.2], np.c_[np.radians(a) * 2.2, np.radians(e) * -1.0])
    # Strip 0 has no transparent texel, so a coordinate folded to stay inside it can never open a hole.
    fold = np.abs((along + 40) % 2 - 1)
    uvs = [((.10 + .80 * fold[i, 0]) / STRIPS, .06 + .88 * fold[i, 1]) for face in faces for i in face]
    shell_obj = make_object('Hair', shell, faces, uvs)
    shell_obj.data.normals_split_custom_set_from_vertices([Vector(n) for n in norms])

    for zone in ZONES:
        lay_zone(cards, scalp, rng, **zone)
    return scalp, shell_obj, cards.build('Hair')


# Inner layers first. window: degrees inside the hairline. up: True for the swept top, False for the clipped sides.
# Front strands are the longest and lie over the ones behind, so no row of tips shows across the forehead.
ZONES = [
    dict(count=75, up=True, window=(8, 99), length=.080, width=.0260, level=(.35, .80), strips=(1, 2, 3), steps=5, clump=.3),
    dict(count=160, up=True, window=(4, 99), length=.095, width=.0190, level=(.45, .96), strips=(1, 2, 3, 4), steps=6, clump=.7),
    dict(count=125, up=True, window=(.5, 13), length=.112, width=.0160, level=(.0, 1.03), strips=(2, 3, 4), steps=7, clump=.8),
    dict(count=80, up=True, window=(-2.4, 2.5), length=.080, width=.0075, level=(.0, 1.0), strips=(6, 6, 5), steps=6, clump=.5),
    dict(count=34, up=True, window=(8, 99), length=.075, width=.0110, level=(.80, 1.05), strips=(5, 6), steps=6, clump=.9),
    dict(count=180, up=False, window=(7, 99), length=.036, width=.0165, level=(.30, .95), strips=(1, 2, 3), steps=2),
    dict(count=150, up=False, window=(4, 99), length=.034, width=.0125, level=(.50, 1.04), strips=(3, 4, 5), steps=2),
    dict(count=185, up=False, window=(-2.5, 6), length=.017, width=.0085, level=(.02, .55), strips=(6, 6, 5), steps=1),
]


def lay_zone(cards, scalp, rng, count, up, window, length, width, level, strips, steps, clump=0.):
    """Scatter one layer of cards evenly over the part of the scalp inside the window."""
    cover = fibonacci(6000) @ rotation(rng.uniform(0, 6, 3))
    azimuth, elevation = angles(cover)
    inside = scalp.inside(cover)
    front = (np.abs(azimuth) < 56) & (inside < 26)
    good = (inside > window[0]) & (inside < window[1]) & (cover[:, 2] > -.8) & (((elevation > 34) | front) == up)
    seeds = cover[good]
    # Farthest-first keeps the cards evenly spread, so no bald gaps and no clots.
    picked, gap = [int(rng.integers(len(seeds)))], np.full(len(seeds), 9.)
    while len(picked) < min(count, len(seeds)):
        gap = np.minimum(gap, np.linalg.norm(seeds - seeds[picked[-1]], axis=1))
        picked.append(int(np.argmax(gap * rng.uniform(.8, 1, len(gap)))))
    ramp = np.linspace(0, 1, steps + 1)
    for d in seeds[picked]:
        az, el = (float(q[0]) for q in angles(d[None]))
        near = float(scalp.inside(d[None])[0])
        lift = np.interp(near, (0, 12, 34), (0, .05, level[0])) if up else level[0]
        levels = lift + (level[1] - lift) * ramp ** (.55 if up else .8) + rng.uniform(-.05, .05)
        if up:
            levels[-1] -= rng.uniform(.04, .16)  # tips tuck into the lock
        reach = length * rng.uniform(.75, 1.15) * (1 if up else .5 if 62 < abs(az) < 112 and el < 8 else .62 if el < -8 else 1)
        if not up:  # tips stop just past the hairline instead of hanging free below it
            reach = min(reach, (near + rng.uniform(1, 6)) * .00175)
        spine, path = walk(scalp, d, reach, steps, levels, rng.normal(0, .05 if up else .10), clump)
        tangent = np.gradient(spine, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
        normal = scalp.normal(path)
        across = np.cross(tangent, normal)
        across /= np.linalg.norm(across, axis=1, keepdims=True)
        roll = rng.normal(0, .08 if up else .12)
        across = across * math.cos(roll) + normal * math.sin(roll)
        shade = normal + across * rng.normal(0, .10)
        cards.add(spine, across, width * rng.uniform(.8, 1.2), shade, int(rng.choice(strips)), taper=.55 if up else .7)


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
            z = eye[2] + .0132 + .0042 * math.sin(math.pi * min(1, s * .78 + .05)) - .0045 * s ** 3
            for row in (0,):
                lay(x, z + row * .0017 * (1 - .5 * s) + rng.normal(0, .0004), (side, .55 - .95 * s + row * -.15), .0075, .0048, .0006)
    return cards
