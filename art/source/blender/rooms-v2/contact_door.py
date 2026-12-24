"""The half of the Contact room beside the door: where people hang a coat, read the board and wait their turn.

Everything stands on or tight to a wall, because the camera needs the middle of the floor.
"""
import math
import random

from mathutils import Vector

import contact_gear as gear
import fittings as fit
import furniture as fur
from architecture import RAIL, door, moulding, switch
from mesh import linear, smooth_path

DADO = 1.11
TIMBER, METAL = "#d8d1ca", "Black metal"


# ---- painted walls -----------------------------------------------------------

def painted_wall(room, side, length, low, high, openings=()):
    """A wall in two coats, darker below the rail, grubby where hands, chairs and mops reach it."""
    holes = [(x - w / 2, x + w / 2, z, z + h) for x, z, w, h in openings]
    step, half, top = (.42 if room.high else .9), length / 2, room.size[1]
    noise = random.Random(side)
    waves = [(noise.uniform(1.2, 4), noise.uniform(1.5, 5), noise.uniform(0, 6.3)) for _ in range(5)]

    def wear(x, z):
        shade = 1 + .028 * sum(math.sin(x * a + z * b + c) for a, b, c in waves)
        shade -= .20 * max(0, 1 - z / .45) + .09 * max(0, 1 - (half - abs(x)) / .6) + .10 * max(0, 1 - (top - z) / .5)
        if side == "front":
            # Hands feel for the switch and the door.
            shade -= .16 * math.exp(-((abs(x) - 1.12) / .28) ** 2 - ((z - 1.15) / .38) ** 2)
        return max(.6, shade)

    for bottom, up, tint in ((0, DADO, low), (DADO, top, high)):
        cuts = [min(max(v, bottom), up) for hole in holes for v in hole[2:]]
        xs, zs = _grid([-half, half, *(v for hole in holes for v in hole[:2])], step), _grid([bottom, up, *cuts], step)
        index = {(x, z): i for i, (x, z) in enumerate((x, z) for x in xs for z in zs)}
        faces = [(index[a, c], index[b, c], index[b, d], index[a, d]) for a, b in zip(xs, xs[1:]) for c, d in zip(zs, zs[1:])
                 if not any(l < (a + b) / 2 < r and lo < (c + d) / 2 < hi for l, r, lo, hi in holes)]
        with room.wall(side):
            inverse = room.frame.inverted()
            with gear.graded(room, "Plaster", lambda p: wear((inverse @ p).x, p.z)):
                room.add("Plaster", [(x, 0, z) for x, z in index], faces, [(0, -1, 0)] * len(index), tint=tint)


def _grid(marks, step):
    marks = sorted(set(marks))
    found = [marks[0]]
    for a, b in zip(marks, marks[1:]):
        count = max(1, round((b - a) / step))
        found += [a + (b - a) * i / count for i in range(1, count)] + [b]
    return found


def dado_rail(room, tint, gaps):
    for side in ("back", "left", "right", "front"):
        moulding(room, side, RAIL, DADO, tint=tint, gaps=gaps.get(side, ()))


def scuffs(room, spots, tint, seed=1):
    """Short marks left by cases and chair backs, a millimetre off the paint. High only."""
    rng = random.Random(seed)
    for x, z, count in spots if room.high else ():
        for _ in range(count):
            with room.at((x + rng.uniform(-.55, .55), -.0012, z + rng.gauss(0, .09)), roll=rng.gauss(0, .07)), room.lightmap(.4):
                long, thin = rng.uniform(.02, .10), rng.uniform(.0015, .0035)
                room.quad("Plaster", (-long, 0, 0), (0, 0, -thin), (long, 0, 0), (0, 0, thin), tint=tint)


# ---- the door wall --------------------------------------------------------------

def door_wall(room, exit_size):
    with room.wall("front"):
        door(room, width=exit_size[0], height=exit_size[1], leaves=2, tint="#cbbcae")
        switch(room, 1.12)
        fit.framed_panel(room, "Exit", 0, 2.58, 1.2, .375, frame=METAL, bar=.018, depth=.03, paint="#1c1c22", finish="Sign")
        diffuser(room, -2.9, 1.34, 1.56, 1.08)
        fit.picture_light(room, -2.9, 2.58, 1.1, 13, reach=.24, target=1.3)
        fur.cabinet(room, -2.9, 1.8, height=.74, columns=3, tint=TIMBER)
        _cabinet_top(room)
        coat_rail(room, 1.98, 1.74, 1.24)
        for i in range(2):
            room.box("Fabric", (3.12 + i * .78, -.03, 1.93), (.74, .06, 1.44), .012, omit="back", tint=("#74685a", "#5b656a")[i])
        with room.at((3.20, -.33, 0), .04):
            gear.road_case(room)
            with room.at((.08, .02, .635), -.12):
                gear.road_case(room, .56, .38, .26, "#39424a", solid=False)
        with room.at((3.98, -.36, 0), -.12):
            for i in range(2):
                with room.at((0, 0, i * .25), .1 * i):
                    gear.archive_box(room, ("#857f73", "#7d6f5a")[i], (.36, .32, .25))
            room.solid((0, 0, .25), (.36, .32, .5))
        scuffs(room, ((2.75, .62, 7), (1.25, .30, 5), (-1.75, .60, 6)), "#4b5457", 4)
    doormat(room)


def _cabinet_top(room):
    with room.at((-2.32, -.2, .74)):
        gear.table_lamp(room, .5, 24, tint="#6d4a36")
    with room.at((-3.42, -.2, .74), .15):
        fit.carton(room, .34, .26, .2, "#8a775d")
    with room.at((-3.10, -.26, .74), -.06):
        gear.tape_boxes(room, 8, 17)
    with room.at((-2.66, -.22, .74), .4):
        gear.notebook(room, "#39505c")


def doormat(room):
    """Coir, with a rubber edge. It fills the walk between the rug and the door."""
    y = -room.size[2] / 2 + .52
    room.box("Plastic", (0, y, .003), (1.56, .82, .006), .002, omit="bottom", tint="#1a1a1b")
    room.box("Fabric", (0, y, .005), (1.48, .74, .012), .003, omit="bottom", tint="#4b4034")


def diffuser(room, x, z, width, height, cell=.12, tint="#c9b9a6"):
    """A skyline diffuser: timber blocks of many depths in a frame, which scatter echoes. Lit from above, it is all relief."""
    columns, rows = round(width / cell), round(height / cell)
    rng = random.Random(11)
    with room.lightmap(.8):
        room.panel(METAL, x, z, width, height, -.004)
        for i in range(columns):
            for j in range(rows):
                deep = rng.choice((.018, .038, .058, .078, .098))
                shade = rng.uniform(.55, 1.5)
                color = tuple(min(1, v * shade) for v in linear(tint))
                room.box("Walnut", (x - width / 2 + (i + .5) * width / columns, -deep / 2, z + (j + .5) * height / rows),
                         (width / columns - .003, deep, height / rows - .003), 0, omit="back", tint=color)
    for side in (-1, 1):
        room.box("Walnut", (x + side * (width / 2 + .014), -.058, z + height / 2), (.028, .116, height + .056), .004, omit="back", tint=TIMBER)
        room.box("Walnut", (x, -.057, z + height / 2 + side * (height / 2 + .014)), (width, .114, .028), .004, omit="back left right", tint=TIMBER)


def coat_rail(room, x, z, width):
    """A plank with hooks: a jacket, a bag and two coiled leads."""
    room.box("Walnut", (x, -.012, z), (width, .024, .11), .004, omit="back", tint=TIMBER)
    hooks = [x + (i - 2) * width / 5 for i in range(5)]
    for at in hooks:
        room.box(METAL, (at, -.027, z), (.024, .006, .07), .002, omit="back")
        room.curve(METAL, [(at, -.03, z - .02), (at, -.068, z - .034), (at, -.086, z - .006), (at, -.082, z + .022)], .0065, 4, segments=7)
    with room.at((hooks[1] + .02, -.10, z - .005)):
        jacket(room, "#3f4a45")
    with room.at((hooks[3], -.075, z - .01)):
        shoulder_bag(room, "#7a5136")
    with room.at((hooks[4] + .01, -.02, z - .02)):
        gear.cable_coil(room, .12, 4, "#171717")


def _draped(room, finish, rings, folds, tint, seed):
    """Cloth hung from a point: (z, half width, half depth) rings, rippled more towards the hem."""
    around, rng = 24 if room.high else 12, random.Random(seed)
    phases = [rng.uniform(0, 6.3) for _ in range(3)]
    points, normals, uvs, faces, tile = [], [], [], [], room.tile(finish)
    rows = [tuple(p) for p in smooth_path([Vector(ring) for ring in rings], 2 if room.high else 1)]
    for z, wide, deep in rows:
        fall = (rows[0][0] - z) / (rows[0][0] - rows[-1][0])
        for j in range(around + 1):
            a = math.tau * j / around
            ripple = 1 + (.03 + .13 * fall) * (.6 * math.sin(a * folds + phases[0] + z * 2) + .4 * math.sin(a * (folds + 3) + phases[1] - z * 3))
            points.append(Vector((math.cos(a) * wide * ripple, math.sin(a) * deep * ripple, z)))
            uvs.append((j / around * 3, -z / tile))
    count = around + 1
    for i in range(len(rows)):
        for j in range(count):
            left, right = points[i * count + (j - 1) % around], points[i * count + (j + 1) % around]
            up, down = points[max(0, i - 1) * count + j], points[min(len(rows) - 1, i + 1) * count + j]
            normal = (right - left).cross(up - down)
            normals.append(normal if normal.length > 1e-9 else Vector((0, 0, 1)))
    for i in range(len(rows) - 1):
        faces += [(i * count + j, i * count + j + 1, (i + 1) * count + j + 1, (i + 1) * count + j) for j in range(around)]
    room.add(finish, points, faces, normals, uvs, tint=tint)


def jacket(room, tint):
    """A work jacket on a hook by its loop, sleeves hanging. The hook is the origin."""
    _draped(room, "Fabric", [(-.01, .035, .030), (-.05, .085, .050), (-.13, .175, .066), (-.30, .190, .062), (-.55, .185, .058), (-.76, .205, .062)], 5, tint, 3)
    for side in (-1, 1):
        path = [(side * .13, -.01, -.10), (side * .20, -.028, -.22), (side * .222, -.036, -.42), (side * .212, -.050, -.62), (side * .216, -.044, -.70)]
        steps = 5
        count = (len(path) - 1) * (steps if room.high else 2) + 1
        radii = [.060 - .018 * i / (count - 1) + .004 * math.sin(i * 1.9) for i in range(count)]
        room.curve("Fabric", path, radii, steps, segments=10, tint=tint)
    # Collar, turned out at the neck, and a zip down the front.
    room.curve("Fabric", [(-.085, -.035, -.075), (-.05, -.060, -.045), (0, -.066, -.062), (.05, -.060, -.045), (.085, -.035, -.075)], .020, 4, segments=7, tint="#2f3834")
    room.curve(METAL, [(.004, -.070, -.10), (.008, -.075, -.30), (.002, -.078, -.55), (.006, -.080, -.74)], .0065, 3, segments=5)


def shoulder_bag(room, tint):
    room.curve("Hide", [(-.13, .01, -.44), (-.06, 0, -.18), (0, -.012, .012), (.06, 0, -.18), (.13, .01, -.44)], .009, 6, segments=6, tint=tint)
    room.cushion("Hide", (0, .012, -.55), (.32, .10, .25), .030, .012, 2, tint=tint)
    room.cushion("Hide", (0, -.030, -.50), (.325, .035, .165), .014, .004, 2, tint="#6a432b")
    room.box("Brass", (0, -.052, -.575), (.034, .006, .024), .002, omit="back")


# ---- the window side, by the door --------------------------------------------------

def waiting_corner(room):
    with room.wall("left"):
        pinboard(room, -2.72, 1.38, 1.62, .98)
        with room.at((-1.32, -.075, .86)):
            guitar(room)
        with room.at((-1.32, -.20, 0), .06):
            amplifier(room)
        bench(room, -2.72, 1.35)
        conduit(room, -.78)
        scuffs(room, ((-3.6, .50, 6), (-2.1, .55, 5)), "#4b5457", 9)


def pinboard(room, x, z, width, height):
    """Felt in a timber frame with a week's papers. The writing is only strokes."""
    fit.framed_panel(room, None, x, z, width, height, frame="Walnut", tint=TIMBER, bar=.032, depth=.03)
    room.panel("Fabric", x, z, width, height, -.010, tint="#7b6a52")
    rng = random.Random(21)
    sheets = ((-.62, .60, .21, .297, "#e9e3d4"), (-.60, .22, .21, .297, "#dfe3e2"), (-.34, .52, .297, .21, "#ece5d3"), (-.30, .24, .148, .21, "#e3d2a8"),
              (-.02, .28, .297, .42, "#d9d4c6"), (.31, .62, .21, .297, "#ebe6da"), (.29, .20, .21, .297, "#e4dccb"), (.60, .56, .25, .25, None), (.62, .22, .148, .21, "#c9d4d3"))
    for i, (dx, middle, wide, tall, tint) in enumerate(sheets):
        with room.at((x + dx, -.0125 - .001 * (i % 3), z + min(max(middle, tall / 2 + .03), height - tall / 2 - .03)), roll=rng.uniform(-.045, .045)):
            if tint is None:
                room.picture("Sleeves", 0, -tall / 2, wide, tall, cell=(.754, .006, .996, .494))
            else:
                room.panel("Paper", 0, -tall / 2, wide, tall, tint=tint)
                _strokes(room, wide, tall, rng, plan=i == 4)
            room.box("Plastic", (0, -.006, tall / 2 - .016), (.012, .012, .012), .004, omit="back", tint=("#9c4a2c", "#39505c", "#d6c9a8")[i % 3])


def _strokes(room, wide, tall, rng, plan):
    if not room.high:
        return
    ink = dict(tint="#6a665e")
    if plan:
        # A floor plan of a studio: walls, a desk and two chairs.
        for a, b, w, h in ((0, -.13, .22, .004), (0, .10, .22, .004), (-.11, -.015, .004, .23), (.11, -.015, .004, .23), (.03, -.06, .004, .14), (-.04, .02, .07, .035)):
            room.panel("Paper", a, b - h / 2, w, h, -.0012, **ink)
        return
    z = tall / 2 - .05
    room.panel("Paper", -wide * .16, z, wide * .5, .008, -.0012, tint="#3f3d3a")
    while z > -tall / 2 + .05:
        z -= rng.choice((.016, .016, .030))
        run = wide * rng.uniform(.35, .78)
        room.panel("Paper", -wide * .39 + run / 2, z, run, .0035, -.0012, **ink)


def guitar(room):
    """An acoustic guitar on a wall hanger, 1.02 m long, its foot at the origin."""
    half = [(0, 0), (.004, .07), (.03, .135), (.09, .180), (.16, .188), (.23, .160), (.285, .128), (.34, .126), (.40, .142), (.45, .132), (.485, .085), (.49, 0)]
    curve = [(p.y, p.x) for p in smooth_path([Vector((z, w, 0)) for z, w in half], 4 if room.high else 1)]
    outline = curve + [(-x, z) for x, z in curve[-2:0:-1]]
    front, back, count = -.05, .05, len(outline)
    room.add("Painted wood", [(x, front, z) for x, z in outline], [tuple(range(count))], [(0, -1, 0)] * count, tint="#8a5228", grain=2)
    points, normals = [], []
    for i, (x, z) in enumerate(outline):
        (x0, z0), (x1, z1) = outline[i - 1], outline[(i + 1) % count]
        points += [(x, front, z), (x, back, z)]
        normals += [Vector((z1 - z0, 0, x0 - x1)) * (1 if (z1 - z0) * x - (x1 - x0) * (z - .24) > 0 else -1)] * 2
    room.add("Painted wood", points, [(2 * i, 2 * i + 1, (2 * i + 3) % (2 * count), (2 * i + 2) % (2 * count)) for i in range(count)], normals, tint="#46210f")
    with room.at((0, front - .0012, .325), tilt=math.pi / 2):
        room.disc("Plastic", (0, 0, 0), .061, 28, tint="#3a2415")
        room.disc("Plastic", (0, 0, .0008), .050, 28, tint="#0c0a09")
    room.box("Walnut", (0, front - .006, .135), (.17, .012, .028), .003, omit="back", tint="#6a5a50")
    room.box("Walnut", (0, front - .004, .655), (.054, .022, .50), .004, tint="#5a4c44")
    room.box("Walnut", (0, front + .014, .67), (.046, .026, .44), .008, tint=TIMBER)
    for i in range(11 if room.high else 0):
        room.panel("Steel", 0, .87 - .036 * i * (1 - i * .018), .050, .003, front - .0158)
    room.box("Walnut", (0, front + .012, .965), (.074, .020, .15), .005, tint=TIMBER)
    for side in (-1, 1):
        for i in range(3):
            room.box("Steel", (side * .046, front + .012, .92 + i * .042), (.022, .012, .015), .003)
    # The hanger's yoke holds it under the head.
    room.box(METAL, (0, .062, .90), (.06, .024, .10), .004)
    for side in (-1, 1):
        room.curve(METAL, [(side * .012, .05, .895), (side * .040, .02, .890), (side * .040, -.075, .894)], .0085, 4, segments=8)


def amplifier(room, width=.50, depth=.26, height=.46):
    """A small guitar amplifier: rolled leathercloth, a woven grille and a strip of knobs."""
    room.box("Hide", (0, 0, height / 2 + .015), (width, depth, height), .012, tint="#4a4a4c")
    room.panel("Fabric", 0, .05, width - .06, height - .15, -depth / 2 - .0015, tint="#8d8068")
    room.box("Steel", (0, -depth / 2 - .002, height - .045), (width - .06, .008, .066), .002, omit="back", tint="#8c8a84")
    with room.at((0, -depth / 2 - .006, height - .045), tilt=math.pi / 2):
        for i in range(6):
            gear.knob(room, (-.17 + i * .062, 0, 0), .013, .016, "#1c1c1e")
    room.curve("Hide", [(-.11, 0, height + .012), (-.08, 0, height + .042), (.08, 0, height + .042), (.11, 0, height + .012)], .011, 4, segments=7, tint="#2b2a2a")
    for x in (-1, 1):
        for y in (-1, 1):
            room.box("Plastic", (x * (width / 2 - .05), y * (depth / 2 - .05), .009), (.035, .035, .018), omit="top bottom", tint="#161616")
    room.solid((0, 0, height / 2), (width, depth, height + .03))


def bench(room, x, width, depth=.34, height=.45):
    """Where guests change their shoes. Two archive boxes live under it."""
    middle = -depth / 2 - .03
    for i in range(3):
        room.box("Walnut", (x, middle + (i - 1) * depth / 3, height - .018), (width, depth / 3 - .008, .036), .005, tint=TIMBER)
    for side in (-1, 1):
        at = x + side * (width / 2 - .12)
        for y in (-1, 1):
            room.box(METAL, (at, middle + y * (depth / 2 - .03), (height - .036) / 2), (.028, .028, height - .036), .003, omit="top bottom")
        room.box(METAL, (at, middle, height - .05), (.028, depth - .06, .028), .003)
        room.box(METAL, (at, middle, .08), (.022, depth - .06, .022), .003)
    for dx, tint, turn in ((-.26, "#6f7674", .06), (.14, "#857f73", -.05)):
        with room.at((x + dx, middle, 0), turn):
            gear.archive_box(room, tint, (.33, .28, .24))
    with room.at((x + .40, middle, height), .35):
        gear.notebook(room, "#39505c")
    room.solid((x, middle, height / 2), (width, depth, height))


def conduit(room, x):
    """Steel pipe from the lighting rail down to a box of tie lines. Leads run from it to the amplifier."""
    top = room.size[1]
    room.tube("Steel", [(x, -.022, 1.42), (x, -.022, top)], .013, 10, tint="#8b8d8f")
    for z in (1.75, 2.45, 3.15):
        room.box("Steel", (x, -.014, z), (.060, .028, .022), .003, omit="back", tint="#7c7e80")
    room.box("Enamel", (x, -.032, 1.33), (.20, .064, .18), .005, omit="back", tint="#59605f")
    with room.at((x, -.064, 1.33), tilt=math.pi / 2):
        for i in range(6):
            room.lathe(METAL, [(.017, 0), (.017, .007), (.011, .008), (0, .003)], ((i % 3 - 1) * .056, (i // 3 - .5) * .070, 0), 14)
    fit.cable(room, [(x - .056, -.066, 1.295), (x - .060, -.13, 1.25), (x - .10, -.10, .75), (x - .16, -.08, .20), (x - .26, -.10, .012), (x - .32, -.16, .02)], .0065)


# ---- the shelves' side, by the door ---------------------------------------------------

def screens_corner(room):
    with room.wall("right"):
        with room.at((3.62, -.17, 0), .03):
            gobo(room, "#5d666a")
        with room.at((3.18, -.33, 0), -.02):
            gobo(room, "#5f564a")
        room.solid((3.40, -.25, .9), (1.62, .50, 1.8))
        with room.at((2.34, -.30, 0), .5):
            microphone_stand(room)
        scuffs(room, ((2.35, .45, 5), (4.2, .5, 5)), "#4b5457", 13)


def gobo(room, tint, width=1.14, height=1.72):
    """A rolling acoustic screen: padded cloth in a timber frame on two feet."""
    foot, bar, deep = .10, .045, .085
    for side in (-1, 1):
        room.box("Walnut", (side * (width - bar) / 2, 0, foot + (height - foot) / 2), (bar, deep, height - foot), .005, tint=TIMBER)
        room.box("Walnut", (side * (width / 2 - .10), 0, .075), (.05, .30, .05), .005, tint=TIMBER)
        for y in (-.12, .12):
            with room.at((side * (width / 2 - .10), y, .026), roll=math.pi / 2):
                room.lathe("Plastic", [(0, -.012), (.024, -.012), (.026, 0), (.024, .012), (0, .012)], segments=12, tint="#17181a")
    for z in (foot + bar / 2, height - bar / 2):
        room.box("Walnut", (0, 0, z), (width - bar * 2, deep, bar), .005, omit="left right", tint=TIMBER)
    room.cushion("Fabric", (0, 0, (foot + height) / 2), (width - bar * 2 - .004, deep + .012, height - foot - bar * 2 - .004), .025, .008, 2, tint=tint)


def microphone_stand(room):
    """A floor stand folded away against the wall, with a loop of lead over its boom."""
    for i in range(3):
        a = math.tau * i / 3 + .4
        room.tube(METAL, [(0, 0, .17), (math.cos(a) * .24, math.sin(a) * .24, .014)], .0085, 7)
    room.tube(METAL, [(0, 0, .10), (0, 0, .86)], .0105, 9)
    room.tube("Steel", [(0, 0, .86), (0, 0, 1.36)], .0075, 9)
    room.lathe(METAL, [(.018, .83), (.020, .85), (.020, .90), (.014, .92)], segments=14)
    room.box(METAL, (0, 0, 1.37), (.036, .036, .045), .005)
    room.tube(METAL, [(-.17, 0, 1.24), (.30, 0, 1.60)], .0075, 8)
    room.tube("Plastic", [(-.20, 0, 1.217), (-.14, 0, 1.263)], .017, 9, tint="#1b1b1d")
    with room.at((.30, 0, 1.60), roll=.9):
        gear.microphone(room, "#66676a")
    room.solid((0, 0, .7), (.40, .40, 1.4))
