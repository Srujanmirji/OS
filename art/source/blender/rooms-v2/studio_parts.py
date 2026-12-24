"""Furniture and fittings only the studio has. Same conventions as furniture.py and fittings.py: fronts face -y."""
import math
import random

from mathutils import Vector

from architecture import OUTER, reveal
import fittings as fit
import furniture as fur
import studio_objects as things
from studio_city import SPAN

SOFT = (1, .74, .48)
CELLS = {n: ((n - 1) % 3 / 3, .5 if n < 4 else 0, ((n - 1) % 3 + 1) / 3, 1 if n < 4 else .5) for n in range(1, 7)}  # prints-d, 3 x 2


# ---- walls ---------------------------------------------------------------------

def cove_slats(room, x, width, height, foot=.02, pitch=.062):
    """Walnut slats on dark felt under a boxed cove that hides a light strip."""
    count, top = round(width / pitch), height - .20
    with room.lightmap(.75):
        room.panel("Fabric", x, foot, width, top - foot + .05, -.012, tint="#2a2523")
        for i in range(count):
            at = x - width / 2 + (i + .5) * width / count
            room.box("Walnut", (at, -.034, (foot + top) / 2), (.036, .044, top - foot), .004, omit="back bottom", tint="#d3dcda")
        room.box("Walnut", (x, -.10, height - .08), (width + .05, .20, .16), .005, omit="back", grain=0, tint="#c6cfcd")
        for s in (-1, 1):
            room.box("Walnut", (x + s * (width / 2 + .014), -.034, (foot + height) / 2), (.022, .068, height - foot), .003, omit="back bottom", tint="#c6cfcd")
    room.box("Bulb", (x, -.135, height - .163), (width - .08, .022, .006), omit="top")
    for i in range(3):
        at = x + (i - 1) * width / 3
        room.area((at, -.15, height - .172), (at, -.03, height - 1.9), (width / 3, .03), 30, (1, .80, .60))


def wall_moulding(room, x, width, low=.42, high=2.62, finish="Wall paint", tint="#ffffff"):
    """A raised rectangle in the wall's own colour, which only the raking light shows."""
    w, middle = .034, (low + high) / 2
    with room.lightmap(1.0):
        for s in (-1, 1):
            room.box(finish, (x + s * width / 2, -.008, middle), (w, .016, high - low + w), .006, omit="back", tint=tint)
            room.box(finish, (x, -.008, middle + s * (high - low) / 2), (width - w, .016, w), .006, omit="back left right", tint=tint)


def framed(room, cell, x, z, width, height, frame="Black metal", mount="#ddd6c8", bar=.018, edge=.05):
    """One of the six pictures of prints-d behind a card mount. z is the foot of the frame."""
    outer_w, outer_h = width, height
    room.panel("Paper", x, z, outer_w, outer_h, -.010, tint=mount)
    w, h = outer_w - edge * 2, outer_h - edge * 2
    u0, v0, u1, v1 = CELLS[cell]
    cut = (1 - w / h) / 2 * (u1 - u0) if w < h else 0
    rise = (1 - h / w) / 2 * (v1 - v0) if h < w else 0
    with room.lightmap(1.4):
        room.picture("Wall art", x, z + edge, w, h, -.012, cell=(u0 + cut, v0 + rise, u1 - cut, v1 - rise))
    middle = z + outer_h / 2
    for s in (-1, 1):
        room.box(frame, (x + s * (outer_w + bar) / 2, -.016, middle), (bar, .032, outer_h + bar * 2), .003, omit="back")
        room.box(frame, (x, -.0155, middle + s * (outer_h + bar) / 2), (outer_w, .031, bar), .003, omit="back left right")


# ---- window --------------------------------------------------------------------

def steel_window(room, x, z, width, height, wall_tint):
    """A tall black steel window, four lights wide, with a deep oak sill to sit on."""
    reveal(room, x, z, width, height, "Wall paint", wall_tint)
    y, bar, outer = OUTER - .03, .034, .05
    options = dict(omit="back")
    with room.lightmap(.5):
        for s in (-1, 1):
            room.box("Black metal", (x + s * (width - outer) / 2, y, z + height / 2), (outer, .06, height), .004, **options)
            room.box("Black metal", (x, y, z + height / 2 + s * (height - outer) / 2), (width - outer * 2, .058, outer), .004, **options)
        for i in (1, 2, 3):
            room.box("Black metal", (x - width / 2 + width * i / 4, y, z + height / 2), (bar if i != 2 else .06, .05, height - outer * 2), .004, **options)
        for at in (.72,):
            room.box("Black metal", (x, y + .002, z + height * at), (width - outer * 2, .046, bar), .004, **options)
        for s in (-1, 1):
            room.curve("Black metal", [(x + s * .06, y - .03, z + 1.0), (x + s * .06, y - .06, z + 1.0), (x + s * .06, y - .062, z + .87)], .008, 4, segments=8)
    room.panel("Glass", x, z, width, height, OUTER - .012)
    with room.lightmap(1.2):
        room.box("Oak", (x, .085, z + .008), (width + .16, .31, .04), .006)


def city(room, x, eye=1.62, radius=24):
    """The panorama of studio_city.py on a piece of a sphere round the window, its horizon at eye height."""
    left, right, low, high = SPAN
    columns, rows = (24, 8) if room.high else (16, 5)
    points, uvs = [], []
    for j in range(rows + 1):
        for i in range(columns + 1):
            across, up = math.radians(left + (right - left) * i / columns), math.radians(low + (high - low) * j / rows)
            points.append(Vector((x - math.sin(across) * math.cos(up) * radius, math.cos(across) * math.cos(up) * radius, eye + math.sin(up) * radius)))
            uvs.append((i / columns, j / rows))
    middle = Vector((x, 0, eye))
    faces = [(k, k + 1, k + columns + 2, k + columns + 1) for j in range(rows) for i in range(columns) for k in [j * (columns + 1) + i]]
    room.add("City", points, faces, [middle - p for p in points], uvs)


def drape(room, x, width, seed=1, top=2.74, tint="#c9bfae"):
    """A linen curtain that is pushed aside: tight pleats at the rail, loose folds that settle on the floor."""
    rng = random.Random(seed)
    folds = max(4, round(width / .085))
    steps, rows = folds * (6 if room.high else 3), 7 if room.high else 2
    sizes = [rng.uniform(.7, 1.35) for _ in range(folds)]
    total = sum(sizes)
    edges = [0]
    for size in sizes:
        edges.append(edges[-1] + size / total)
    depth = [rng.uniform(.030, .058) for _ in range(folds)]
    tile = room.tile("Fabric")

    def point(i, j):
        s, t = i / steps * folds, j / rows
        k = min(folds - 1, int(s))
        inside = s - k
        along = edges[k] + (edges[k + 1] - edges[k]) * inside
        spread = 1 + .10 * (1 - t) ** 2
        wave = math.sin(inside * math.tau)
        deep = depth[k] * (.55 + .45 * (1 - t) ** .6)
        lean = .012 * math.sin(k * 1.7 + (1 - t) * 2.2) * (1 - t)
        return Vector((x + (along - .5) * width * spread + lean, -.085 - wave * deep, .012 + (top - .012) * t))

    points, normals, uvs, faces = [], [], [], []
    for i in range(steps + 1):
        for j in range(rows + 1):
            points.append(point(i, j))
            across = point(min(steps, i + .2), j) - point(max(0, i - .2), j)
            up = point(i, min(rows, j + .2)) - point(i, max(0, j - .2))
            normals.append(across.cross(up))
            uvs.append((i / steps * width * 1.9 / tile, j / rows * top / tile))
    for i in range(steps):
        for j in range(rows):
            k = i * (rows + 1) + j
            faces.append((k, k + rows + 1, k + rows + 2, k + 1))
    with room.lightmap(.8):
        room.add("Linen", points, faces, normals, uvs, tint=tint)


def curtain_rail(room, x, width, z=2.77):
    room.tube("Black metal", [(x - width / 2, -.085, z), (x + width / 2, -.085, z)], .011, 10)
    for s in (-1, 1):
        room.lathe("Black metal", [(0, -.02), (.018, -.012), (.018, .012), (0, .02)], at=(x + s * width / 2, -.085, z), segments=12)
        room.tube("Black metal", [(x + s * (width / 2 - .12), 0, z), (x + s * (width / 2 - .12), -.085, z)], .008, 8)


# ---- furniture -----------------------------------------------------------------

def flat_rug(room, width, length, finish, edge, whole=False, tint="#ffffff"):
    """A thin rug, 5 mm high, so that the visitor's shoes and the shadow under them rest on it. `whole` spreads one
    picture over it, with the pattern along x."""
    x, y, z = width / 2, length / 2, .005
    corners = [(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    with room.lightmap(1.5):
        room.quad(finish, *corners, tint=tint, **({"uvs": [(0, 0), (1, 0), (1, 1), (0, 1)]} if whole else {}))
    for a, b in zip(corners, corners[1:] + corners[:1]):
        out = [Vector((*p[:2], 0)) * 1.003 for p in (a, b)]
        room.quad("Carpet", out[0], out[1], b, a, tint=edge)


def shelving(room, width, height, depth, levels=6):
    """Open oak shelves in a slim black steel frame, against the wall."""
    bar, base = .022, .12
    with room.lightmap(.6):
        for sx in (-1, 1):
            for y in (-bar / 2 - .004, -depth + bar / 2):
                room.box("Black metal", (sx * (width - bar) / 2, y, height / 2), (bar, bar, height), .002, omit="bottom")
            for z in (base - .03, height - bar / 2):
                room.box("Black metal", (sx * (width - bar) / 2, -depth / 2, z), (bar, depth - bar * 2, bar), .002, omit="front back")
        step = (height - base - .03) / (levels - 1)
        for i in range(levels):
            z = base + i * step
            room.box("Oak", (0, -depth / 2, z - .014), (width - bar * 2 - .004, depth - .012, .028), .003, omit="left right")
            if i < levels - 1:
                with room.at((0, -depth + .03, z)):
                    things.shelf_scene(room, i, width - .10, step - .05)
                # A thin lamp under the front edge of the shelf above
                over = z + step - .029
                room.box("Shelf light", (0, -depth + .020, over - .002), (width - .12, .010, .004), omit="top")
                room.area((0, -depth + .022, over - .006), (0, -.02, z + .05), (width - .14, .01), 4.2, SOFT)
    room.solid((0, -depth / 2, height / 2), (width, depth, height))


def task_chair(room, tint="#79492f"):
    """An armless desk chair: padded leather on a slim metal frame. The visitor slides in from the side, so it has no arms.

    The seat is 0.46 m high at the origin and the sitter faces -y.
    """
    frame, leather = "Steel", "Leather"
    for i in range(5):
        turn = math.tau * i / 5 + .32
        c, s = math.cos(turn), math.sin(turn)
        room.bar(frame, (c * .03, s * .03, .105), (c * .285, s * .285, .072), .040, .024, .006)
        with room.at((c * .285, s * .285, .029), turn + math.pi / 2):
            for side in (-1, 1):
                with room.at((side * .013, 0, 0), roll=math.pi / 2):
                    room.lathe("Plastic", [(0, -.008), (.024, -.008), (.029, -.004), (.029, .004), (.024, .008), (0, .008)], segments=14, tint="#1b1b1c")
    room.lathe(frame, [(.036, .085), (.036, .20), (.022, .205), (.022, .375), (.045, .38), (.045, .395)], segments=18)
    room.box("Black metal", (0, 0, .395), (.20, .24, .03), .006)
    # One curved side profile on each side carries the pads.
    side = [Vector((0, -.235, .418)), Vector((0, -.12, .424)), Vector((0, .08, .412)), Vector((0, .19, .432)), Vector((0, .235, .52)), Vector((0, .262, .70)), Vector((0, .30, .92))]
    for s in (-1, 1):
        room.curve(frame, [(s * .235, p.y, p.z) for p in side], .0125, 4, segments=8)
    room.curve("Black metal", [(0, .02, .40), (0, .22, .42), (0, .262, .52), (0, .278, .68)], .016, 5, segments=8)
    for i in range(4):
        y = -.185 + i * .108
        room.cushion(leather, (0, y, .441 - .004 * math.sin(i)), (.452, .104, .040), .018, .008, 4, tint=tint)
    for i in range(4):
        z, t = .555 + i * .108, i / 3
        with room.at((0, .226 + t * .062, z), tilt=-.10 - t * .10):
            room.cushion(leather, (0, 0, 0), (.452, .040, .104), .018, .008, 4, tint=tint)


def turntable(room):
    room.box("Walnut", (0, 0, .05), (.44, .35, .07), .006, grain=0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            room.lathe("Plastic", [(.02, 0), (.022, .015), (0, .015)], at=(sx * .17, sy * .13, 0), segments=12, tint="#1b1b1c")
    room.lathe("Steel", [(.150, .087), (.152, .100), (.146, .104), (0, .104)], at=(-.05, 0, 0), segments=40)
    room.lathe("Ceramic", [(.148, .1045), (.149, .107), (0, .107)], at=(-.05, 0, 0), segments=40, tint="#121214")
    room.disc("Paper", (-.05, 0, .1075), .05, 24, tint="#b06a42")
    room.lathe("Steel", [(.026, .085), (.026, .115), (.012, .12), (.012, .135), (0, .135)], at=(.165, .11, 0), segments=16)
    room.curve("Steel", [(.165, .13, .128), (.165, .02, .130), (.150, -.07, .124), (.085, -.115, .112)], .005, 5, segments=8)
