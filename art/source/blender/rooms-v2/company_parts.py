"""Office furniture and clutter for the Company. Same rules as furniture.py: on z = 0, front towards -y."""
import math
import random

from mathutils import Vector

import fittings as fit
import furniture as fur
from mesh import linear

STEEL, OAK = "Black metal", "#dee6f2"
# What each cell of company-screens-d sheds on the desk in front of it.
SCREEN_GLOW = ("#1b212c", "#d9dde2", "#dfe3e6", "#5d5c5e", "#4b3d4e", "#d5d7da")


def screen_cell(index):
    """One screen of company-screens-d, whose last 64 pixels hold the corridor instead."""
    column, row, wide = index % 3, index // 3, 512 / 1600
    return column * wide + .001, 1 - (row + 1) / 2 + .002, (column + 1) * wide - .001, 1 - row / 2 - .002


def sketch_cell(left, top, width, height):
    """A piece of company-sketches-d, from its pixels."""
    return left / 1024, 1 - (top + height) / 1024, (left + width) / 1024, 1 - top / 1024


# ---- desks -------------------------------------------------------------------

def sit_stand_desk(room, width=1.6, depth=.8, height=.74, solid=True):
    """Lifting desk: oak top, telescopic legs, a crossbar, a cable tray. The person sits at -y."""
    with room.lightmap(1.4):
        room.box("Oak", (0, 0, height - .0135), (width, depth, .027), .006, tint=OAK)
    for side in (-1, 1):
        x = side * (width / 2 - .22)
        room.box(STEEL, (x, 0, .022), (.075, depth - .10, .03), .006, omit="bottom")
        for y in (-depth / 2 + .09, depth / 2 - .09):
            room.lathe("Plastic", [(.024, 0), (.024, .008)], (x, y, 0), segments=10, tint="#151515")
        room.box(STEEL, (x, 0, .28), (.085, .062, .49), .005, omit="top bottom")
        room.box("Steel", (x, 0, .60), (.066, .044, .20), .003, omit="top bottom")
        room.box(STEEL, (x, 0, height - .045), (.06, depth - .16, .036), .004, omit="top")
    room.box(STEEL, (0, .02, height - .052), (width - .5, .05, .03), .003, omit="left right")
    room.box(STEEL, (0, .22, height - .13), (width - .6, .13, .07), .004, omit="top")
    room.box("Plastic", (width / 2 - .30, -depth / 2 + .02, height - .038), (.12, .05, .018), .004, tint="#1a1a1b")
    if solid:
        room.solid((0, 0, height / 2), (width, depth, height))


def screen(room, cell, width=.61, height=.343, lift=.11, y=.17, glow=1.4):
    """A monitor on a clamped arm."""
    room.box(STEEL, (0, y + .16, .02), (.10, .09, .04), .005)
    room.tube(STEEL, [(0, y + .16, .02), (0, y + .16, lift + height * .55)], .017, 10)
    room.bar(STEEL, (0, y + .16, lift + height * .52), (0, y + .02, lift + height * .52), .045, .03, .004)
    with room.at((0, y, lift), tilt=-.05):
        room.box("Plastic", (0, .014, height / 2), (width + .016, .024, height + .018), .005, tint="#18181a")
        room.box("Plastic", (0, .034, height / 2), (width * .55, .02, height * .5), .006, omit="front", tint="#18181a")
        if cell is None:
            room.panel("Ceramic", 0, 0, width, height, .0012, tint="#0b0c0f")
            return
        room.picture("Monitor", 0, 0, width, height, .0012, cell=screen_cell(cell))
        room.area((0, -.02, height / 2), (0, -1, height / 2 - .35), (width, height), glow, linear(SCREEN_GLOW[cell]))


def open_laptop(room, cell):
    room.box("Enamel", (0, 0, .009), (.32, .225, .016), .005, omit="bottom", tint="#9b9da0")
    room.quad("Plastic", (-.135, -.02, .0178), (.135, -.02, .0178), (.135, .09, .0178), (-.135, .09, .0178), tint="#1b1b1d")
    room.quad("Plastic", (-.05, -.10, .0178), (.05, -.10, .0178), (.05, -.04, .0178), (-.05, -.04, .0178), tint="#85878a")
    with room.at((0, .112, .016), tilt=-.30):
        room.box("Enamel", (0, .004, .108), (.32, .008, .212), .003, tint="#9b9da0")
        room.picture("Monitor", 0, .015, .302, .17, -.0008, cell=screen_cell(cell))
        room.area((0, -.02, .1), (0, -1, 0), (.3, .19), .5, linear(SCREEN_GLOW[cell]))


def headphones(room, tint="#2a2b2e"):
    """Left lying on the desk."""
    arc = [(math.cos(a) * .085, math.sin(a) * .095, .035) for a in (math.radians(v) for v in range(-14, 195, 16))]
    room.tube("Plastic", arc, .008, 8, tint=tint)
    for side in (-1, 1):
        with room.at((side * .083, -.03, .036), roll=side * math.pi / 2):
            room.lathe("Leather", [(0, -.012), (.032, -.012), (.038, 0), (.034, .018), (.02, .02)], segments=18, tint=tint)


def bottle(room, tint="#6f7d78", height=.24):
    room.lathe("Enamel", [(.030, 0), (.034, .004), (.035, height * .68), (.026, height * .80), (.017, height * .85), (.017, height * .87)], segments=22, tint=tint)
    room.lathe("Plastic", [(.021, height * .87), (.021, height), (.018, height + .003), (0, height + .003)], segments=18, tint="#1f1f20")


def sticky_pad(room, tint="#d9bd6a"):
    room.box("Paper", (0, 0, .007), (.076, .076, .014), 0, omit="bottom", tint=tint)


def task_chair(room, tint="#878e96", solid=True):
    """A mesh-backed work chair on five castors, 0.47 m high. The sitter faces -y."""
    for i in range(5):
        turn = math.tau * i / 5 + .3
        c, s = math.cos(turn), math.sin(turn)
        room.bar(STEEL, (c * .03, s * .03, .115), (c * .29, s * .29, .078), .045, .026, .006)
        with room.at((c * .30, s * .30, .032), turn + i, roll=math.pi / 2):
            room.lathe("Plastic", [(0, -.022), (.026, -.022), (.031, -.014), (.031, .014), (.026, .022), (0, .022)], segments=12, tint="#1b1b1c")
    room.lathe(STEEL, [(.034, .09), (.034, .22), (.024, .225), (.024, .40), (.06, .41)], segments=12)
    room.box(STEEL, (0, .02, .418), (.26, .32, .03), .006)
    with room.lightmap(1.5):
        room.cushion("Fabric", (0, -.01, .458), (.50, .48, .075), .036, .012, 3, tint=tint)
    room.curve(STEEL, [(0, .14, .41), (0, .27, .42), (0, .315, .55), (0, .30, .74)], .020, 4, segments=8)
    with room.at((0, .245, .82), tilt=-.12):
        back_rest(room, .47, .60, .035, .06, tint)
        room.box("Plastic", (0, .03, -.14), (.34, .02, .10), .008, tint="#1f1f20")
    for s in (-1, 1):
        room.tube(STEEL, [(s * .15, .06, .42), (s * .285, .06, .43), (s * .295, .03, .65)], .014, 8)
        room.cushion("Plastic", (s * .295, -.02, .665), (.08, .26, .03), .013, .002, 2, tint="#1f1f20")
    if solid:
        room.solid((0, .02, .5), (.62, .62, 1))


def back_rest(room, width, height, thick, bend, tint):
    """A padded back with a smooth rounded outline, centred on the origin with its front towards -y."""
    columns, rows = (12, 10) if room.high else (5, 4)

    def point(a, b, side):
        # Halfway between a square and a disc, so the corners are round however few rows there are.
        x, z = a * math.sqrt(1 - .30 * b * b), b * math.sqrt(1 - .22 * a * a)
        edge = math.sqrt(max(0, 1 - max(abs(a), abs(b)) ** 6))
        lumbar = -.018 * math.exp(-((b + .35) / .4) ** 2)
        return Vector((x * width / 2 * 1.06, -bend * a * a + lumbar + side * thick / 2 * edge, z * height / 2 * 1.04))

    for side in (-1, 1):
        points, normals, faces = [], [], []
        for i in range(columns + 1):
            for j in range(rows + 1):
                # Rows crowd towards the rim, where the padding turns.
                a, b = (math.sin((k / n * 2 - 1) * math.pi / 2 * .92) / math.sin(math.pi / 2 * .92) for k, n in ((i, columns), (j, rows)))
                points.append(point(a, b, side))
                a, b, e = a * .985, b * .985, .01
                across, up = point(a + e, b, side) - point(a - e, b, side), point(a, b + e, side) - point(a, b - e, side)
                normals.append(across.cross(up) * -side)
        faces = [(k, k + rows + 1, k + rows + 2, k + 1) for i in range(columns) for j in range(rows) for k in (i * (rows + 1) + j,)]
        room.add("Fabric", points, faces, normals, tint=tint)


def loose_pillow(room, at, size=.44, yaw=0.0, tilt=-.35, tint="#a2603c", fat=.085):
    """A feather cushion: thick in the middle, thin at the seam, its corners pulled out a little."""
    steps, tile = 10 if room.high else 5, room.tile("Fabric")
    with room.at(at, yaw, tilt):
        for side in (-1, 1):
            points, uvs = [], []
            for i in range(steps + 1):
                for j in range(steps + 1):
                    a, b = (math.sin((k / steps * 2 - 1) * math.pi / 2) for k in (i, j))
                    pull = 1 - .07 * (1 - a * a * b * b) * max(abs(a), abs(b))
                    swell = fat * ((1 - a ** 4) * (1 - b ** 4)) ** .55 * (1 + .10 * math.sin(a * 5 + b * 3))
                    points.append(Vector((a * size / 2 * pull, side * swell, size / 2 + b * size / 2 * pull)))
                    uvs.append((a * size / 2 / tile, b * size / 2 / tile))
            row = steps + 1
            pick = lambda i, j: points[min(max(i, 0), steps) * row + min(max(j, 0), steps)]
            normals = [(pick(i + 1, j) - pick(i - 1, j)).cross(pick(i, j + 1) - pick(i, j - 1)) * -side for i in range(row) for j in range(row)]
            faces = [(k, k + row, k + row + 1, k + 1) for i in range(steps) for j in range(steps) for k in (i * row + j,)]
            room.add("Fabric", points, faces, normals, uvs, tint=tint)


def mug(room, tint="#e2ddd2", handle=0.0, inside="#2b1a10"):
    """A cup with fewer sides than the kit's, because this room has two dozen of them."""
    room.lathe("Ceramic", [(.031, 0), (.036, .004), (.041, .09), (.038, .09), (.0355, .058)], segments=18, tint=tint)
    room.disc("Ceramic", (0, 0, .058), .0355, 12, tint=inside)
    with room.at(yaw=handle):
        room.tube("Ceramic", [(.038, 0, .076), (.064, 0, .072), (.064, 0, .032), (.037, 0, .024)], .0055, 6, caps=False, tint=tint)


def notebook(room, tint, size=(.15, .21), thick=.016):
    room.box("Plastic", (0, 0, thick / 2), (*size, thick), .003, omit="bottom", tint=tint)
    room.box("Paper", (.0015, 0, thick / 2), (size[0], size[1] - .008, thick - .006), omit="bottom top left", tint="#e6dcc6")


def vase(room, height, tint):
    h = height
    room.lathe("Ceramic", [(h * .20, 0), (h * .22, .006), (h * .32, h * .22), (h * .34, h * .40), (h * .28, h * .64), (h * .15, h * .84), (h * .14, h * .92), (h * .17, h),
                           (h * .145, h), (h * .11, h * .86)], segments=22, tint=tint)


def island(room, places, seed=1):
    """Two desks back to back with a felt screen between. `places` holds a function per side that lays the desk."""
    for index, lay in enumerate(places):
        with room.at((0, 0, 0), math.pi * index), room.at((0, -.415, 0)):
            sit_stand_desk(room)
            with room.at((0, 0, .74)):
                lay(room)
    room.cushion("Fabric", (0, 0, .90), (1.5, .028, .42), .013, 0, 2, tint="#77807a")
    for side in (-1, 1):
        room.box(STEEL, (side * .55, 0, .70), (.04, .034, .10), .003)


# ---- boards ------------------------------------------------------------------

CARDS = ("#d8c27a", "#c98f6a", "#8fa8bf", "#a5b594", "#e2dccd", "#e2dccd")


def kanban(room, x, z, width=2.7, height=1.25, seed=5):
    """A steel whiteboard with taped columns and plain cards, some of them curling."""
    rng = random.Random(seed)
    room.box("Enamel", (x, -.012, z + height / 2), (width, .024, height), .004, omit="back", tint="#e3e5e3")
    for side in (-1, 1):
        room.box("Steel", (x + side * width / 2, -.017, z + height / 2), (.026, .036, height + .026), .004, omit="back")
        room.box("Steel", (x, -.017, z + height / 2 + side * height / 2), (width - .026, .036, .026), .004, omit="back left right")
    room.box("Steel", (x, -.06, z - .02), (width * .5, .09, .012), .003)
    for index, tint in enumerate(("#23262b", "#2c5aa0", "#a8443a")):
        at = x - .2 + index * .17
        room.tube("Plastic", [(at, -.065, z - .004), (at + .13, -.06 - .01 * index, z - .004)], .008, 8, tint=tint)
    room.box("Plastic", (x + .45, -.06, z + .006), (.13, .05, .034), .006, tint="#3b3f45")
    columns, step = 4, width / 4
    for i in range(1, columns):
        room.panel("Plastic", x - width / 2 + i * step, z + .06, .008, height - .12, -.0248, tint="#33373d")
    for i, count in enumerate((9, 5, 4, 7)):
        left = x - width / 2 + i * step
        with room.at((left + step / 2, -.0252, z + height - .115), roll=rng.uniform(-.02, .02)):
            room.panel("Paper", 0, 0, .26, .06, 0, tint="#23262b")
        for k in range(count):
            column, row = k % 3 if i == 0 else k % 2, k // 3 if i == 0 else k // 2
            pitch = .19 if i == 0 else .24
            cx = left + step / 2 + (column - (1 if i == 0 else .5)) * pitch + rng.uniform(-.014, .014)
            cz = z + height - .29 - row * .22 + rng.uniform(-.016, .016)
            card(room, cx, cz, rng)


def card(room, x, z, rng, y=-.0256, size=.125):
    """One card with a few pencil lines, its lower edge lifting off the board."""
    with room.at((x, y, z), roll=rng.uniform(-.07, .07)):
        lift, h = rng.uniform(.004, .022), size / 2
        room.quad("Paper", (-h, -lift, -h), (h, -lift, -h), (h, 0, h), (-h, 0, h), tint=rng.choice(CARDS))
        for line in range(rng.randint(1, 3)) if room.high else ():
            wide, at = rng.uniform(.05, .09), h - .03 - line * .022
            out = lift * (.5 - at / size) + .0006
            room.panel("Plastic", -h + .015 + wide / 2, at, wide, .0045, -out, tint="#4b4f56")


def whiteboard(room, x, z, width=2.2, height=1.1):
    room.picture("Sketches", x, z, width, height, -.022, cell=sketch_cell(0, 0, 1024, 512))
    for side in (-1, 1):
        room.box("Steel", (x + side * (width + .02) / 2, -.014, z + height / 2), (.022, .03, height + .044), .004, omit="back")
        room.box("Steel", (x, -.014, z + height / 2 + side * (height + .02) / 2), (width, .03, .022), .004, omit="back left right")
    room.box("Steel", (x, -.05, z - .03), (.6, .08, .012), .003)


def pinned_page(room, index, x, z, turn=0.0):
    with room.at((x, -.004, z), roll=turn):
        room.picture("Sketches", 0, 0, .21, .297, 0, cell=sketch_cell(index % 2 * 170, 512 + index // 2 * 256, 170, 240))


def loose_page(room, index, x, y, turn):
    with room.at((x, y, .0016 + index * .0006), turn, -math.pi / 2):
        room.picture("Sketches", 0, -.15, .21, .297, 0, cell=sketch_cell(index % 2 * 170, 512 + index // 2 * 256, 170, 240))


def art_print(room, index, x, z, width=.62, height=.93):
    fit.framed_panel(room, None, x, z, width, height, frame="Oak", tint=OAK, bar=.022, depth=.03)
    room.picture("Sketches", x, z, width, height, -.010, cell=sketch_cell(344 + index * 340, 512, 340, 512))


def rolling_display(room, name, bottom=1.47, width=1.66, height=.934):
    """A big screen on a wheeled stand, with a shelf for a laptop and its lead hanging down."""
    for side in (-1, 1):
        x = side * .40
        room.box(STEEL, (x, 0, .085), (.055, .66, .035), .006)
        room.box(STEEL, (x, .07, .10 + (bottom + .5) / 2), (.06, .035, bottom + .5), .005, omit="bottom")
        for y in (-.29, .29):
            room.lathe("Plastic", [(.006, .03), (.02, .056), (.02, .07)], (x, y, 0), segments=10, tint="#1b1b1c")
            with room.at((x, y, .031), .5, roll=math.pi / 2):
                room.lathe("Plastic", [(0, -.012), (.026, -.012), (.031, -.006), (.031, .006), (.026, .012), (0, .012)], segments=14, tint="#1b1b1c")
    room.box(STEEL, (0, .07, .14), (.75, .03, .06), .005, omit="left right")
    room.box(STEEL, (0, .07, bottom + .24), (.75, .03, .06), .005, omit="left right")
    room.box(STEEL, (0, -.08, .98), (.86, .30, .022), .005)
    with room.at((-.1, -.08, .991), .12):
        open_laptop(room, 5)
    with room.at((.31, -.09, .991)):
        mug(room, "#7f8b86", 2.2)
    room.box("Plastic", (0, 0, bottom + height / 2), (width + .024, .05, height + .024), .006, tint="#141416")
    room.box("Plastic", (0, .04, bottom + height / 2), (width * .7, .04, height * .6), .01, omit="front", tint="#141416")
    room.print(name, "Screen", 0, bottom, width, height, -.0262, tint=linear("#20242e"))
    room.area((0, -.06, bottom + height / 2), (0, -2, bottom - .1), (width, height), 7, linear("#5a6072"))
    room.box("Plastic", (0, -.012, bottom + height + .035), (.13, .035, .032), .008, tint="#1a1a1c")
    fit.cable(room, [(.36, .10, bottom + .2), (.45, .13, 1.0), (.40, .12, .35), (.46, .25, .05), (.75, .5, .006), (1.05, .62, .006)], .005)
    room.solid((0, 0, bottom + height / 2), (width, .1, height))
    room.solid((0, 0, .5), (.86, .66, 1.0))


# ---- meeting and lounge ------------------------------------------------------------

def rounded_top(room, finish, width, depth, height, thick=.03, corner=.25, tint="#ffffff"):
    """A table top with round corners and a softened edge."""
    steps, ring = 8 if room.high else 3, []
    for index, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for step in range(steps + 1):
            a = math.pi / 2 * (index + step / steps)
            ring.append((sx * (width / 2 - corner) + math.cos(a) * corner, sy * (depth / 2 - corner) + math.sin(a) * corner, math.cos(a), math.sin(a)))
    inset = lambda by, z: [(x - nx * by, y - ny * by, z) for x, y, nx, ny in ring]
    with room.lightmap(1.4):
        room.slab(finish, inset(.005, 0), height, tint=tint)
    room.slab(finish, inset(.02, 0), height - thick, down=True, tint=tint)
    count, tile = len(ring), room.tile(finish)
    for low, top, lean in ((inset(0, height - .005), inset(.005, height), .8), (inset(0, height - thick * .5), inset(0, height - .005), 0), (inset(.02, height - thick), inset(0, height - thick * .5), -.8)):
        normals = [Vector((nx, ny, lean)) for _, _, nx, ny in ring]
        points, run, uvs = low + top, 0, []
        for i in range(count):
            uvs.append((run / tile, 0))
            run += math.dist(ring[i][:2], ring[(i + 1) % count][:2])
        uvs += [(u, thick / tile) for u, _ in uvs]
        room.add(finish, points, [(i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count - 1)] + [(count - 1, 0, count, count * 2 - 1)],
                 normals * 2, uvs, tint=tint)


def meeting_table(room, width=2.3, depth=1.05, height=.74):
    rounded_top(room, "Oak", width, depth, height, .032, .32, OAK)
    for side in (-1, 1):
        x = side * (width / 2 - .55)
        room.lathe(STEEL, [(.27, 0), (.27, .010), (.25, .018), (.05, .026), (.042, .04), (.042, height - .05), (.12, height - .036)], (x, 0, 0), segments=28)
    room.solid((0, 0, height / 2), (width, depth, height))


def coffee_table(room, width=1.1, depth=.6, height=.38):
    rounded_top(room, "Oak", width, depth, height, .026, .12, "#a9aeb8")
    for sx in (-1, 1):
        for sy in (-1, 1):
            room.tube(STEEL, [(sx * (width / 2 - .12), sy * (depth / 2 - .1), height - .026), (sx * (width / 2 - .06), sy * (depth / 2 - .05), 0)], .011, 8)
    room.solid((0, 0, height / 2), (width, depth, height))


def couch(room, seats=3, finish="Fabric", tint="#8a9197", pitch=.68, depth=.9):
    """A low modern sofa on slim oak legs, or an armchair with seats=1. The seat is 0.42 m high."""
    arm, inner = .13, seats * pitch
    width = inner + arm * 2
    room.box(finish, (0, 0, .23), (width - .02, depth - .04, .14), .015, tint=tint)
    for sx in (-1, 1):
        room.cushion(finish, (sx * (width - arm) / 2, 0, .38), (arm, depth, .44), .04, .004, 3, omit="bottom", tint=tint)
        for y in (-depth / 2 + .1, depth / 2 - .1):
            room.tube("Oak", [(sx * (width / 2 - .12), y, .17), (sx * (width / 2 - .09), y * 1.04, 0)], [.018, .011], 8, tint=OAK)
    with room.at((0, depth / 2 - .09, 0), tilt=-.05):
        room.cushion(finish, (0, 0, .48), (inner + .02, .16, .60), .05, .004, 3, omit="bottom", tint=tint)
    for i in range(seats):
        x = -inner / 2 + (i + .5) * pitch
        room.cushion(finish, (x, -.09, .365), (pitch - .006, depth - .20, .15), .04, .016, 3, omit="bottom back", tint=tint)
        with room.at((x, depth / 2 - .235, .60), tilt=-.2):
            room.cushion(finish, (0, 0, 0), (pitch - .012, .16, .40), .06, .03, 4, omit="bottom back", tint=tint)
    room.solid((0, 0, .4), (width, depth, .8))


def shell_chair(room, tint="#8d8574", solid=True):
    """A padded meeting chair on four oak legs. The sitter faces -y."""
    for sx in (-1, 1):
        for y, lean in ((-.17, -.05), (.17, .06)):
            room.tube("Oak", [(sx * .17, y, .41), (sx * .22, y + lean, 0)], [.016, .010], 8, tint=OAK)
    room.box(STEEL, (0, 0, .405), (.36, .36, .02), .004)
    room.cushion("Fabric", (0, -.01, .44), (.47, .45, .06), .028, .010, 4, tint=tint)
    with room.at((0, .215, .66), tilt=-.16):
        back_rest(room, .47, .40, .045, .075, tint)
    for side in (-1, 1):
        room.curve(STEEL, [(side * .12, .16, .40), (side * .13, .235, .43), (side * .13, .26, .56), (side * .13, .275, .66)], .010, 5, segments=6)
    if solid:
        room.solid((0, .02, .43), (.5, .5, .86))


# ---- the coffee bar ----------------------------------------------------------------

def coffee_bar(room, x=0.0, width=2.8):
    """A run of cupboards with a stone top, a shelf of cups and everything needed for an espresso. Stands against a wall."""
    height, deep, count = .9, .6, 4
    with room.at((x, 0, 0)):
        room.box("Painted wood", (0, -deep / 2 + .04, .05), (width - .04, deep - .08, .1), 0, omit="back bottom left right", tint="#1f2120")
        room.box("Painted wood", (0, -deep / 2 + .01, .485), (width, deep - .02, .77), .004, omit="back top", tint="#39433f")
        wide = width / count
        for i in range(count):
            with room.at((-width / 2 + (i + .5) * wide, -deep + .02, .11)):
                if i == 3:
                    room.box("Steel", (0, -.012, .375), (wide - .012, .024, .75), .004, omit="back")
                    room.tube("Steel", [(-.2, -.05, .69), (.2, -.05, .69)], .010, 8)
                    continue
                room.box("Painted wood", (0, -.01, .375), (wide - .008, .02, .75), .003, omit="back", grain=2, tint="#39433f")
                room.box(STEEL, (0, -.026, .72), (.16, .012, .014), .003)
        with room.lightmap(1.4):
            room.box("Stone", (0, -deep / 2 - .008, height - .015), (width + .02, deep + .016, .03), .005, omit="back bottom", tint="#cfcac2")
        room.panel("Stone", 0, height, width, .52, -.012, tint="#cfcac2")
        room.box("Stone", (0, -.006, height + .52), (width, .012, .001), 0, omit="back bottom")
        for z in (1.52, 1.90):
            room.box("Oak", (0, -.13, z), (width, .26, .032), .004, omit="back", tint=OAK)
        fit.strip(room, (-width / 2 + .05, -.05, 1.498), (width / 2 - .05, -.05, 1.498), 16, (1, .74, .48))
        shelf_things(room, width)
        with room.at((-.35, -.30, height)):
            espresso_machine(room)
        with room.at((.34, -.27, height), .06):
            grinder(room)
        with room.at((-1.12, -.26, height)):
            fruit_bowl(room)
        for index, (dx, dy) in enumerate(((.72, -.40), (.84, -.34), (.79, -.24))):
            with room.at((dx, dy, height)):
                mug(room, ("#e2ddd2", "#7f8b86", "#a86f4e")[index], index * 2.0, "#2b1a10" if index == 0 else "#cfc8ba")
        with room.at((1.12, -.26, height), -.2):
            fit.carton(room, .2, .14, .24, "#8a7a63")
        room.solid((0, -deep / 2, height / 2), (width, deep, height))


def shelf_things(room, width):
    rng = random.Random(9)
    for i in range(9):
        with room.at((-width / 2 + .16 + i * .105, -.12 + rng.uniform(-.02, .02), 1.536)):
            mug(room, rng.choice(("#e2ddd2", "#d5cfc2", "#7f8b86", "#48525a")), rng.uniform(-.6, .8), "#cfc8ba")
    for i, tint in enumerate(("#3a2a1e", "#6d5238", "#b59a72", "#4a4f3d")):
        with room.at((.12 + i * .15, -.12, 1.536)):
            room.lathe("Ceramic", [(.048, 0), (.05, .006), (.05, .13)], segments=20, tint=tint)
            room.lathe("Oak", [(.051, .13), (.051, .15), (0, .15)], segments=20, tint=OAK)
    with room.at((1.05, -.13, 1.536)):
        fit.plant(room, .36, "rubber", "Ceramic", "#c9c0ae", seed=6)
    with room.at((-1.0, -.13, 1.916)):
        fur.stack(room, 0, 0, 0, seed=8, count=3)
    with room.at((-.45, -.13, 1.916)):
        vase(room, .22, "#8a8f86")
    with room.at((.2, -.13, 1.916)):
        fit.carton(room, .34, .2, .17, "#a88a62")
    with room.at((.95, -.13, 1.916)):
        fit.plant(room, .42, "palm", "Ceramic", "#6d6f68", seed=12)


def espresso_machine(room):
    """Two groups, a drip tray, a steam wand each side and cups warming on top."""
    room.box("Steel", (0, .02, .245), (.70, .42, .25), .02)
    room.box("Steel", (0, .10, .07), (.66, .26, .11), .008)
    room.box(STEEL, (0, -.11, .035), (.66, .24, .045), .006)
    room.box("Steel", (0, -.11, .060), (.62, .21, .006), .002)
    room.box("Enamel", (0, -.193, .27), (.66, .012, .12), .005, omit="back", tint="#26282a")
    for side in (-1, 1):
        x = side * .16
        room.lathe("Steel", [(.034, .10), (.038, .12), (.038, .155)], (x, -.13, 0), segments=20)
        room.bar(STEEL, (x, -.14, .118), (x, -.30, .105), .026, .022, .006)
        with room.at((side * .27, -.20, .27), tilt=math.pi / 2):
            room.lathe("Plastic", [(.024, 0), (.024, .022), (.02, .028), (0, .028)], segments=16, tint="#17181a")
        room.curve("Steel", [(side * .32, -.16, .22), (side * .335, -.21, .19), (side * .335, -.22, .08)], .006, 5, segments=6)
        for k in range(2):
            with room.at((x + k * .05 - .025, -.13, .064)):
                room.lathe("Ceramic", [(.018, 0), (.028, .03), (.030, .05), (.027, .05), (.02, .02)], segments=14, tint="#e6e1d6")
    with room.at((0, -.2, .29), tilt=math.pi / 2):
        room.lathe("Steel", [(.026, 0), (.028, .008), (.024, .012)], segments=20)
        room.disc("Paper", (0, 0, .009), .023, 18, tint="#ece7da")
    for i in range(10 if room.high else 5):
        with room.at((-.27 + (i % 5) * .135, -.05 + i // 5 * .12, .37)):
            room.lathe("Ceramic", [(.022, 0), (.036, .035), (.039, .055), (.036, .055), (.02, .02)], segments=16, tint="#e6e1d6")


def grinder(room):
    room.box(STEEL, (0, 0, .015), (.18, .26, .03), .008)
    room.box(STEEL, (0, .04, .17), (.15, .16, .29), .02)
    room.box("Steel", (0, -.07, .20), (.07, .08, .05), .008)
    room.lathe("Ceramic", [(.05, .315), (.085, .42), (.085, .45)], (0, .03, 0), segments=22, tint="#2a1d14")
    room.lathe("Plastic", [(.088, .45), (.088, .465), (0, .468)], (0, .03, 0), segments=22, tint="#1b1b1c")


def fruit_bowl(room):
    room.lathe("Ceramic", [(.06, 0), (.07, .004), (.14, .06), (.155, .085), (.150, .086), (.13, .06), (.05, .018), (0, .016)], segments=30, tint="#8d9189")
    rng = random.Random(2)
    for i in range(6):
        turn, out = i * 2.4, .035 + .06 * (i % 3) / 2
        r = rng.uniform(.034, .041)
        with room.at((math.cos(turn) * out, math.sin(turn) * out, .045 + (i // 4) * .045)):
            room.lathe("Ceramic", [(0, 0), (r * .7, r * .25), (r * .95, r * .6), (r, r), (r * .75, r * 1.7), (r * .2, r * 1.86), (0, r * 1.75)], segments=12, tint=rng.choice(("#b3773a", "#8f3f2c", "#9a9a48")))


# ---- on the walls ------------------------------------------------------------------

def felt_tiles(room, x, z, columns, rows, tints, size=.58, seed=3):
    """Acoustic felt in squares, a finger apart, some thicker than others."""
    rng = random.Random(seed)
    for i in range(columns):
        for j in range(rows):
            thick = rng.choice((.024, .024, .042))
            room.box("Fabric", (x + (i - (columns - 1) / 2) * (size + .012), -thick / 2, z + (j + .5) * (size + .012)), (size, thick, size), .006,
                     omit="back", tint=rng.choice(tints))


def clock(room, x, z, hour, minute, radius=.17):
    """No numerals and no maker's name. It tells the time of the clock on the plaza."""
    with room.at((x, -.001, z), tilt=math.pi / 2):
        room.lathe(STEEL, [(radius, 0), (radius + .008, .006), (radius + .008, .034), (radius - .004, .036), (radius - .006, .024)], segments=36)
        room.disc("Paper", (0, 0, .022), radius - .004, 36, tint="#ece7da")
        for mark in range(12):
            with room.at(yaw=math.tau * mark / 12):
                room.box("Plastic", (0, radius * .84, .0232), (.004, radius * (.12 if mark % 3 else .18), .001), omit="bottom", tint="#22201e")
        for turn, long, wide in (((hour + minute / 60) / 12, .5, .009), (minute / 60, .76, .006)):
            with room.at(yaw=-math.tau * turn):
                room.box("Plastic", (0, radius * long / 2 - .01, .0245), (wide, radius * long, .0015), omit="bottom", tint="#22201e")


def extinguisher(room, x):
    """On its bracket, with a plain pictogram plate above."""
    red = "#8c2a20"
    with room.at((x, -.095, .42)):
        room.lathe("Enamel", [(0, 0), (.066, .004), (.074, .02), (.074, .40), (.055, .455), (.026, .475), (.024, .50)], segments=20, soft=True, tint=red)
        room.box("Plastic", (0, -.01, .525), (.045, .07, .05), .008, tint="#17181a")
        room.bar(STEEL, (0, .01, .56), (0, -.12, .575), .022, .010, .003)
        room.curve("Plastic", [(.02, -.02, .52), (.10, -.03, .50), (.098, -.03, .30), (.082, -.02, .12)], .009, 5, segments=7, tint="#17181a")
        room.box(STEEL, (0, .075, .30), (.05, .03, .12), .003)
    room.box("Plastic", (x, -.003, 1.32), (.15, .006, .15), .002, omit="back", tint=red)
    room.box("Plastic", (x, -.007, 1.35), (.030, .002, .085), 0, omit="back", tint="#e9e4d8")


def card_reader(room, x, z=1.12):
    room.box("Plastic", (x, -.011, z), (.075, .022, .12), .006, omit="back", tint="#1a1b1d")
    room.panel("Plastic", x, z + .036, .03, .005, -.0226, tint="#7fd08e")


def bench(room, x, width=1.5):
    """A slim oak bench against the wall, where people drop their things."""
    room.box("Oak", (x, -.21, .435), (width, .36, .035), .005, tint=OAK)
    for side in (-1, 1):
        for y in (-.36, -.06):
            room.box(STEEL, (x + side * (width / 2 - .12), y, .21), (.025, .025, .42), .003, omit="top bottom")
        room.box(STEEL, (x + side * (width / 2 - .12), -.21, .405), (.025, .30, .025), .003, omit="front back")
    room.solid((x, -.21, .225), (width, .36, .45))


# ---- odds and ends -----------------------------------------------------------------

def open_shelf(room, x, width=1.8, height=2.1, seed=4):
    """Oak boards in a black steel frame, half books and half everything else. Stands against a wall."""
    rng, deep, levels = random.Random(seed), .34, 5
    with room.at((x, 0, 0)):
        for side in (-1, 1):
            for y in (-.02, -deep + .02):
                room.box(STEEL, (side * (width / 2 - .015), y, height / 2), (.03, .03, height), .003, omit="top bottom")
        for level in range(levels):
            z = .12 + level * (height - .16) / (levels - 1)
            room.box("Oak", (0, -deep / 2, z), (width - .06, deep, .028), .004, tint=OAK)
            for side in (-1, 1):
                room.box(STEEL, (side * (width / 2 - .015), -deep / 2, z), (.028, deep - .07, .03), .003, omit="front back")
            if level == levels - 1:
                continue
            with room.at((-width * .22, -deep + .05, z + .014)):
                if level != 1:
                    fur.books(room, width * .42, .38, .8, seed * 31 + level, .24)
                else:
                    with room.at((-.1, .13, 0)):
                        fit.carton(room, .36, .26, .22, "#a88a62")
            with room.at((width * .24 + rng.uniform(-.06, .06), -deep / 2, z + .014), rng.uniform(-.2, .2)):
                if level == 0:
                    fit.carton(room, .44, .27, .26, "#777c78")
                elif level == 1:
                    fur.stack(room, 0, 0, 0, seed=seed + 3, count=4)
                elif level == 2:
                    fit.plant(room, .42, "rubber", "Ceramic", "#b9b3a4", seed=seed)
                else:
                    vase(room, .26, "#7a6a58")
        with room.at((-.35, -deep / 2, height - .01)):
            fit.plant(room, .5, "palm", "Ceramic", "#8d8a7e", seed=seed + 5)
        with room.at((.45, -deep / 2, height - .012), .1):
            fit.carton(room, .4, .28, .2, "#a88a62")
        room.solid((0, -deep / 2, height / 2), (width, deep, height))


def backpack(room, tint="#3d4650"):
    """Dropped against whatever stands at +y."""
    with room.at((0, 0, .005), tilt=-.14):
        room.cushion("Fabric", (0, 0, .22), (.30, .15, .43), .07, .02, 5, tint=tint)
        room.cushion("Fabric", (0, -.085, .15), (.23, .06, .22), .028, .010, 4, tint=tint)
        room.solid((0, 0, .22), (.30, .22, .45))
        room.curve("Fabric", [(-.04, .02, .43), (-.03, .02, .475), (.03, .02, .475), (.04, .02, .43)], .009, 4, segments=6, tint=tint)


def waste_bin(room, tint="#5c605f"):
    room.lathe("Enamel", [(.11, 0), (.115, .004), (.14, .32), (.143, .325), (.137, .325), (.108, .01), (0, .01)], segments=28, tint=tint)
    room.box("Paper", (.02, .01, .2), (.12, .09, .1), .02, tint="#e4dfd2")
    room.solid((0, 0, .1625), (.27, .27, .325))


def coats(room, x, z=1.72, width=1.3):
    """A rail with hooks, a jacket and a tote."""
    room.box("Oak", (x, -.012, z), (width, .024, .09), .004, omit="back", tint=OAK)
    for i in range(5):
        at = x - width / 2 + .13 + i * (width - .26) / 4
        room.curve(STEEL, [(at, -.02, z + .01), (at, -.07, z), (at, -.085, z + .035)], .007, 4, segments=6)
    jacket(room, x - width / 2 + .13, z - .02, "#4b5648")
    jacket(room, x + width / 2 - .13 - (width - .26) / 4, z - .02, "#2f3742", .82)
    room.solid((x, -.1, z - .35), (width, .2, .9))


def jacket(room, x, z, tint, scale=1.0):
    """Cloth hanging from one hook by its collar: folds that open towards the hem, and two empty sleeves."""
    for side in (-1, 1):
        path = [(x + side * a * scale, -.055 - .02 * a, z - b * scale) for a, b in ((.07, .07), (.165, .20), (.205, .42), (.20, .66))]
        room.tube("Fabric", path, [.030 * scale, .058 * scale, .050 * scale, .046 * scale], 10, tint=tint)
    room.curve("Fabric", [(x - .055, -.05, z - .05), (x - .05, -.10, z + .005), (x + .05, -.10, z + .005), (x + .055, -.05, z - .05)], .017, 4, segments=6, tint=tint)
    steps, rows, points, normals, uvs, faces = (18, 7, [], [], [], []) if room.high else (9, 3, [], [], [], [])
    tile, tall = room.tile("Fabric"), .86 * scale
    for i in range(steps + 1):
        a = i / steps * 2 - 1
        for j in range(rows + 1):
            t = j / rows
            wide = (.05 + .19 * min(1, t * 2.6) ** .6 + .02 * t) * scale
            fold = .02 * math.sin(a * 7 + t * 1.4) * min(1, t * 2)
            points.append((x + a * wide, -.03 - (.085 * math.sqrt(max(0, 1 - a * a)) + fold) * (.55 + .45 * t), z - t * tall - .025 * a * a * (t > .9)))
            normals.append((a * .9 - .5 * math.cos(a * 7 + t * 1.4) * min(1, t * 2) * .6, -1, .12))
            uvs.append((a * .3 / tile, t * tall / tile))
    for i in range(steps):
        for j in range(rows):
            k = i * (rows + 1) + j
            faces.append((k, k + rows + 1, k + rows + 2, k + 1))
    room.add("Fabric", points, faces, normals, uvs, tint=tint)
