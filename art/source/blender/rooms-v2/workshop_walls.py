"""The Workshop's brickwork and slab: a tiled texture, broken up so it never repeats, with a century of wear in its tints."""
import math
import random

from mathutils import Vector
from mathutils.noise import noise

import architecture as arch

BRICK_TILE, COURSES, STRETCHERS = 1.8, 24, 8  # As painted by workshop_textures.brick.
BAND = 12  # Courses between two shifts of the texture. The cut runs along a bed joint, so nobody sees it.


def fog(x, y, seed, scale=1.0):
    """Smooth noise in 0..1."""
    return .5 + .5 * max(-1, min(1, noise(Vector((x / scale, y / scale, seed * 7.3))) * 1.5))


def step(low, high, value):
    t = max(0, min(1, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def cuts(low, high, stops, cell):
    """Grid lines through every stop, no further apart than one cell."""
    stops = sorted({low, high, *(v for v in stops if low < v < high)})
    lines = [low]
    for a, b in zip(stops, stops[1:]):
        count = max(1, math.ceil((b - a) / cell - .01))
        lines += [a + (b - a) * (i + 1) / count for i in range(count)]
    return lines


def wear(x, z, seed, holes, top):
    """What the years did to the brick at this place: a multiplier for each channel."""
    tone = .80 + .16 * (fog(x, z, seed, 2.6) - .5) + .10 * (fog(x, z, seed + 1, .8) - .5)
    warm = (fog(x, z, seed + 2, 3.4) - .5) * .07
    # Soot under the roof, washed down in tongues.
    soot = step(top - 1.7, top, z + (fog(x, z * .25, seed + 3, .7) - .5) * 1.1) * .30
    # Damp and scuffs above the plinth, never to one height.
    damp = step(1.0, .25, z + (fog(x, 0, seed + 4, .9) - .5) * .9) * .30
    # Paler where openings were cut and made good.
    pale = 0
    for left, right, low, high in holes:
        away = math.hypot(max(left - x, 0, x - right), max(low - z, 0, z - high))
        pale = max(pale, step(.75, .1, away) * (.4 + .6 * fog(x, z, seed + 5, .5)))
    old = step(.66, .80, fog(x, z, seed + 6, 1.5)) * .55
    light = tone * (1 - soot) * (1 - damp) * (1 + .20 * max(pale, old))
    grey = max(pale, old) * .5
    return (light * (1 + warm) * (1 - grey * .06), light * (1 + grey * .05), light * (1 - warm + damp * .12) * (1 + grey * .10))


def brickwork(room, side, openings=(), top=4.5, bays=(), density=.85):
    """One wall as a single chart. The texture jumps by whole bricks at every bay and every twelfth course.

    `bays` are the middles of the columns, wide enough to hide where two bays meet.
    """
    half, cell = arch.span(room, side) / 2, .46 if room.high else 1.1
    seed = {"back": 1, "left": 2, "right": 3, "front": 4}[side]
    holes = [(x - w / 2, x + w / 2, z, z + h) for x, z, w, h in openings]
    course = BRICK_TILE / COURSES
    bands = [k * BAND * course for k in range(1, math.ceil(top / (BAND * course)))]
    xs = cuts(-half, half, [*bays, *(v for hole in holes for v in hole[:2])], cell)
    zs = cuts(0, top, [*bands, *(v for hole in holes for v in hole[2:])], cell)
    bay_of = lambda x: sum(x > bay for bay in bays)
    band_of = lambda z: sum(z > band for band in bands)
    rng = random.Random(seed * 31)
    shifts = {(i, j): (rng.randrange(STRETCHERS) / STRETCHERS, rng.randrange(COURSES // 4) * 4 / COURSES)
              for i in range(len(bays) + 1) for j in range(len(bands) + 1)}
    index, points, uvs, tints, faces = {}, [], [], [], []

    def corner(x, z, patch):
        key = (x, z, patch)
        if key not in index:
            index[key] = len(points)
            u, v = shifts[patch]
            points.append((x, 0, z))
            uvs.append((x / BRICK_TILE + u, z / BRICK_TILE + v))
            tints.append(tuple(min(1, c) for c in wear(x, z, seed, holes, top)))
        return index[key]

    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            x, z = (a + b) / 2, (c + d) / 2
            if any(left < x < right and low < z < high for left, right, low, high in holes):
                continue
            patch = (bay_of(x), band_of(z))
            faces.append(tuple(corner(*at, patch) for at in ((a, c), (b, c), (b, d), (a, d))))
    with room.wall(side), room.lightmap(density):
        shaded(room, "Brick", points, faces, [(0, -1, 0)] * len(points), uvs, tints)


def shaded(room, finish, points, faces, normals, uvs, tints):
    """One part whose tint changes from vertex to vertex."""
    group = room.groups[finish]
    before = len(group.tints)
    room.add(finish, points, faces, normals, uvs=uvs)
    group.tints[before:] = tints


# ---- floor -----------------------------------------------------------------------

def tread(x, y, half_x, half_y, stains):
    """Feet keep the aisle pale. Dust gathers along the walls and dirt where work is done."""
    aisle = math.exp(-((x - .1) / 1.5) ** 2)
    edge = min(half_x - abs(x), half_y - abs(y))
    tone = .63 + .11 * aisle - .16 * step(1.3, .1, edge) + .10 * (fog(x, y, 11, 1.7) - .5)
    for sx, sy, radius, depth in stains:
        tone -= depth * math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / radius ** 2)
    return (tone, tone * .99, tone * .97)


def slabs(room, stains=()):
    """Slabs 3 x 2.83 m with saw cuts between them. Each takes another part of the texture."""
    width, _, depth = room.size
    columns, rows, cut, cells = 4, 6, .004, 5 if room.high else 3
    wide, long = width / columns, depth / rows
    points, uvs, tints, faces = [], [], [], []
    for i in range(columns):
        for j in range(rows):
            k = i * 7 + j * 11
            # The outer slabs run under the walls and through the doorways.
            x0, y0 = -width / 2 + i * wide + (cut if i else -.3), -depth / 2 + j * long + (cut if j else -.3)
            x1, y1 = -width / 2 + (i + 1) * wide - (cut if i < columns - 1 else -.3), -depth / 2 + (j + 1) * long - (cut if j < rows - 1 else -.3)
            c, s = math.cos((k % 4) * math.pi / 2), math.sin((k % 4) * math.pi / 2)
            shade, start = (1, .955, .985, .94, 1.02)[k % 5], len(points)
            for n in range(cells + 1):
                for m in range(cells + 1):
                    x, y = x0 + (x1 - x0) * m / cells, y0 + (y1 - y0) * n / cells
                    points.append((x, y, 0))
                    uvs.append(((x * c + y * s) / 4 + k * .37, (y * c - x * s) / 4 + k * .61))
                    tints.append(tuple(min(1, v * shade) for v in tread(x, y, width / 2, depth / 2, stains)))
            for n in range(cells):
                for m in range(cells):
                    at = start + n * (cells + 1) + m
                    faces.append((at, at + 1, at + cells + 2, at + cells + 1))
    with room.lightmap(1.35):
        shaded(room, "Slab", points, faces, [(0, 0, 1)] * len(points), uvs, tints)
