"""An architect's model of the plaza at 1:20, in card, basswood and acrylic, on a plywood table.

Positions come from src/universe/buildings.ts. Its buildings are drawn a third larger, so they read across the room.
"""
import math
import random

from mathutils import Matrix, Vector

from workshop_parts import IRON, roll

SCALE, GROW = 1 / 20, 1.3
TOP, HALF = .74, 1.4
CARD, SHADOW, WOOD, LIT = "#ded8cc", "#b7b0a4", "#e3cfae", "#80603c"
RING = 22
PLANTING = [(x + dx, z + dz) for x in (-13.5, 13.5) for z in (-13.5, 13.5) for dx, dz in ((0, 0), (-2, -2), (2, 2), (2, -2))]


def plaza_table(room):
    with room.at((0, room.size[2] / 2 - 1.85, 0)):
        table(room)
        with room.at((0, 0, TOP)):
            ground(room)
            scaled(room, SCALE, lambda: planting(room))
            for build, (x, y), yaw in ((institute, (0, RING), 0), (company, (RING, 0), -math.pi / 2),
                                       (workshop, (-RING, 0), math.pi / 2), (contact, (0, -RING), math.pi)):
                with room.at((x * SCALE, y * SCALE, .012), yaw):
                    scaled(room, SCALE * GROW, lambda: build(room))
        room.solid((0, 0, TOP / 2), (HALF * 2, HALF * 2, TOP))


def scaled(room, factor, draw):
    before = room.frame
    room.frame = before @ Matrix.Scale(factor, 4)
    draw()
    room.frame = before


def table(room):
    """Birch ply on a black steel frame, with the drawings kept underneath."""
    under = TOP - .05
    with room.lightmap(1.6):
        room.box("Oak", (0, 0, TOP - .021), (HALF * 2, HALF * 2, .042), .005, tint="#e9d9bf")
    x = HALF - .12
    for sx in (-1, 1):
        for sy in (-1, 1):
            room.box(IRON, (sx * x, sy * x, under / 2), (.06, .06, under), .004, omit="top bottom")
        for z in (under - .03, .16):
            room.box(IRON, (sx * x, 0, z), (.05, x * 2 - .06, .05), .003, omit="front back")
            room.box(IRON, (0, sx * x, z), (x * 2 - .06, .05, .05), .003, omit="left right")
    room.box("Oak", (0, 0, .195), (x * 2 - .05, x * 2 - .05, .02), .003, omit="", tint="#cdb897")
    rng = random.Random(8)
    for i in range(7):
        with room.at((-.5 + rng.uniform(-.1, .1), -.95 + i * .085, .206 + (.07 if i in (2, 4) else 0)), rng.uniform(-.06, .06)):
            roll(room, rng.uniform(.7, 1.0), .036)
    for x0, y0, w, d, h in ((.72, -.95, .5, .36, .26), (.68, -.4, .42, .34, .2)):
        with room.at((x0, y0, .206), rng.uniform(-.1, .1)):
            room.box("Paper", (0, 0, h / 2), (w, d, h), .003, omit="bottom", tint="#a98a63")
            room.box("Paper", (0, 0, h + .018), (w + .012, d + .012, .04), .003, omit="bottom", tint="#8f7350")


def ground(room):
    """Layered card: the block, the crossing paths, the plaza's rings."""
    room.box("Paper", (0, 0, .003), (HALF * 2 - .1, HALF * 2 - .1, .006), .001, omit="bottom", tint="#c8c1b2")
    with room.lightmap(1.4):
        for sx in (-1, 1):
            for sy in (-1, 1):
                room.box("Paper", (sx * .72, sy * .72, .009), (1.14, 1.14, .008), .0015, omit="bottom", tint="#aeb09b")
        room.disc("Paper", (0, 0, .016), .46, 64, tint="#d5cdbf")
        room.lathe("Paper", [(.46, .006), (.46, .016)], segments=48, tint="#a29a8c")
        for radius, thick, tint in ((.40, .010, SHADOW), (.30, .006, SHADOW), (.20, .010, "#b06a35"), (.09, .006, SHADOW)):
            room.lathe("Paper", [(radius - thick, .0168), (radius, .0168)][::-1], segments=48 if room.high else 60, tint=tint)
        for i in range(24 if room.high else 0):
            turn = math.tau * i / 24
            c, s = math.cos(turn), math.sin(turn)
            room.bar("Paper", (c * .31, s * .31, .0162), (c * .39, s * .39, .0162), .0014, .0014, 0, omit="top bottom", tint=SHADOW)
    rng = random.Random(3)
    for i, (x, y) in enumerate(((.10, -.16), (-.13, .07), (-.10, .10), (.22, .19), (.03, -.52), (-.04, .55), (.55, .03), (-.6, -.03), (.05, -.13))[:None if room.high else 5]):
        person(room, x, y, .017, "#c2571a" if i == 0 else "#efe9dd", rng.uniform(.93, 1.04))
    for i in range(4):
        turn = math.pi / 4 + i * math.pi / 2
        lamp(room, math.cos(turn) * .40, math.sin(turn) * .40)


def person(room, x, y, z, tint, size):
    """A turned scale figure, 88 mm tall."""
    room.lathe("Paper", [(.013, 0), (.013, .002), (.0055, .004), (.0085, .030 * size), (.012, .056 * size), (.004, .068 * size), (.0085, .076 * size), (.0075, .084 * size), (0, .088 * size)],
               (x, y, z), 9, tint=tint)


def lamp(room, x, y):
    room.lathe(IRON, [(.010, .016), (.010, .019), (.0035, .022), (.0035, .19)], (x, y, 0), 8)
    room.lathe("Bulb", [(.007, .19), (.010, .195), (.010, .212), (0, .216)], (x, y, 0), 10, tint=LIT)


def planting(room):
    """Trees as stacked discs of sanded cork on wire, the way model makers build them."""
    rng = random.Random(6)
    for x, z in PLANTING:
        y, tall = -z, rng.uniform(4.6, 6.2)
        room.tube(IRON, [(x, y, .1), (x, y, tall * .8)], .12, 5, caps=False)
        layers, shade = 5 if room.high else 3, rng.choice(("#7f8b6c", "#8d9576", "#74806a"))
        for i in range(layers):
            t = (i + .5) / layers
            radius = (1.75 + rng.uniform(-.25, .25)) * math.sin(math.pi * (.16 + .80 * t)) ** .8
            low = tall * (.32 + .68 * i / layers)
            dx, dy = rng.uniform(-.16, .16), rng.uniform(-.16, .16)
            thick = tall * .68 / layers * .66
            room.lathe("Paper", [(radius, 0), (radius * .97, thick), (0, thick)], (x + dx, y + dy, low), 11 if room.high else 8, tint=shade)
    for x in (-1, 1):
        for y in (-1, 1):
            room.box("Paper", (x * 13.5, y * 7.6, .75), (9, .8, .9), .12, omit="bottom", tint="#87917a")
            room.box("Paper", (x * 7.6, y * 13.5, .75), (.8, 9, .9), .12, omit="bottom", tint="#87917a")


# ---- buildings: metres at full size, front towards -y, origin at the middle of the plot -------------

def glow(room, x, z, width, height, y):
    room.panel("Bulb", x, z, width, height, y, tint=LIT)


def card(room, at, size, tint=CARD, bevel=.05, **options):
    room.box("Paper", at, size, bevel, omit=options.pop("omit", "bottom"), tint=tint)


def institute(room):
    w, d, h = 13, 8, 6.4
    card(room, (0, 0, .25), (w + 1.2, d + 1.2, .5), SHADOW)
    card(room, (0, .5, h / 2 + .4), (w, d - 1, h))
    card(room, (0, 0, h + .7), (w + .9, d + .9, .7))
    card(room, (0, .4, h + 1.9), (w - 3.4, d - 2.6, 1.8))
    card(room, (0, .4, h + 2.95), (w - 2.9, d - 2.1, .3))
    for x in (-5.4, -3.5, -1.7, 1.7, 3.5, 5.4):
        room.lathe("Paper", [(.42, .5), (.36, .8), (.31, h - .3), (.44, h + .3)], (x, -d / 2 + .25, 0), 12, tint="#e8e2d6")
    for x in (-4.45, -2.6, 2.6, 4.45):
        glow(room, x, 1.2, 1.0, 4.4, -d / 2 + .98)
    glow(room, 0, .6, 1.7, 3.1, -d / 2 + .98)
    for x in (-3, 0, 3):
        glow(room, x, h + 1.4, 1.8, .9, -d / 2 + 1.68)


def company(room):
    w, h = 8, 11.8
    card(room, (0, 0, .25), (w + 1.2, w + 1.2, .5), SHADOW)
    room.box("Plastic", (0, 0, h / 2 + .4), (w - .7, w - .7, h - .3), 0, omit="bottom", tint="#6f7d86")
    for k in range(7):
        room.box("Oak", (0, 0, .5 + k * (h / 6)), (w, w, .26), .04, omit="", tint=WOOD)
    for x in range(-3, 4):
        for face in range(4):
            with room.at((0, 0, 0), face * math.pi / 2):
                room.box("Oak", (x * 1.27, -w / 2 + .12, h / 2 + .5), (.13, .2, h), 0, omit="top bottom", tint=WOOD)
    card(room, (1, .8, h + 1.1), (w * .5, w * .5, 1.0))
    rng = random.Random(12)
    for floor in range(6):
        for x in range(6):
            if rng.random() < .5:
                glow(room, -3.18 + x * 1.27, .9 + floor * h / 6, 1.0, 1.5, -w / 2 + .33)


def workshop(room):
    w, d, eaves = 12, 10, 4.9
    card(room, (0, 0, .2), (w + 1, d + 1, .4), SHADOW)
    room.box("Oak", (0, 0, eaves / 2 + .3), (w, d, eaves), .05, omit="bottom", tint="#c08a63")
    for i in range(3):
        left, wide = -w / 2 + i * 4, 4
        peak, foot, low, high = left + 2.9, left + 3.7, eaves + .3, eaves + 2.5
        profile = [(left, low), (left + wide, low), (foot, low + .3), (peak, high)]
        for y, facing in ((-d / 2, -1), (d / 2, 1)):
            room.add("Oak", [(x, y, z) for x, z in profile], [(0, 1, 2, 3)], [(0, facing, 0)] * 4, tint="#c08a63")
        room.quad("Paper", (left, -d / 2 - .2, low), (peak, -d / 2 - .2, high), (peak, d / 2 + .2, high), (left, d / 2 + .2, low), tint="#a9866d")
        room.quad("Bulb", (peak, -d / 2, high), (foot, -d / 2, low + .3), (foot, d / 2, low + .3), (peak, d / 2, high), tint=LIT)
        room.quad("Paper", (foot, -d / 2, low + .3), (left + wide, -d / 2, low), (left + wide, d / 2, low), (foot, d / 2, low + .3), tint="#a9866d")
    for x, wide in ((-4, 2.8), (3.9, 3.4)):
        glow(room, x, .9, wide, 2.7, -d / 2 - .02)
        for k in range(1, 4):
            room.box(IRON, (x - wide / 2 + wide * k / 4, -d / 2 - .06, 2.25), (.12, .08, 2.8), 0, omit="back")
    glow(room, 0, .4, 1.7, 2.6, -d / 2 - .02)


def contact(room):
    w, d, h = 7, 7, 4.6
    card(room, (0, 0, .2), (w + 1, d + 1, .4), SHADOW)
    card(room, (0, 0, h / 2 + .3), (w, d, h))
    room.box("Oak", (0, -.4, h + .55), (w + 1.4, d + 1.8, .35), .05, tint=WOOD)
    with room.at((0, 0, 0), math.pi):
        for x in (-2.0, 0, 2.0):
            glow(room, x, 1.1, 1.5, 2.3, -d / 2 - .02)
            room.box(IRON, (x, -d / 2 - .05, 2.25), (.1, .06, 2.3), 0, omit="back")
    glow(room, 1.4, .8, 3.0, 2.8, -d / 2 - .02)
    glow(room, -1.9, .4, 1.4, 2.6, -d / 2 - .02)
    for x in (-3, 0, 3.1):
        room.box("Oak", (x, -d / 2 - .7, h / 2 + .4), (.2, .2, h), 0, omit="top bottom", tint=WOOD)
    room.tube(IRON, [(w / 4, .8, h + .6), (w / 4, .8, h + 5)], .1, 6)
    for z in (2.2, 3.4):
        room.tube(IRON, [(w / 4 - .8, .8, h + z), (w / 4 + .8, .8, h + z)], .07, 5)
