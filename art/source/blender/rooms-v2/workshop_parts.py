"""Small things for the Workshop: lamps, timber, tins, reels and everything that ends up on a bench."""
import math
import random

from mathutils import Matrix, Vector

DUSK, WARM, SOFT, LAMP = (.50, .62, .92), (1, .62, .31), (1, .74, .48), (1, .70, .42)
IRON = "Black metal"


def member(room, start, end, width):
    """A plain steel section between two joints."""
    room.bar("Enamel", start, end, width, width, 0, omit="top bottom", tint="#5b6160")


# ---- lamps -----------------------------------------------------------------------

def dome(room, drop=.5, power=100, radius=.23, tint="#2b3230", avatar=False, key=False):
    """A deep factory dome on a rigid stem. Called where the stem is fixed."""
    room.lathe("Steel", [(.05, -.03), (.055, -.02), (.055, 0)], segments=16)
    room.tube("Steel", [(0, 0, -.02), (0, 0, -drop + .26)], .011, 8)
    with room.at((0, 0, -drop)):
        r = radius
        room.lathe(IRON, [(.045, .17), (.05, .18), (.05, .255), (.03, .275), (0, .275)], segments=20)
        room.lathe("Enamel", [(r, 0), (r + .006, .005), (r * .985, .03), (r * .93, .066), (r * .84, .102), (r * .68, .134), (r * .45, .160), (.05, .18)], segments=22, tint=tint)
        room.lathe("Enamel", [(.045, .165), (r * .53, .142), (r * .84, .095), (r * .97, .03), (r, 0)], segments=22, tint="#efe8d8")
        room.lathe("Bulb", [(0, .018), (.032, .028), (.042, .06), (.03, .10), (.02, .13)], segments=12)
        room.spotlight((0, 0, .06), (0, 0, -1), power * 2.4, 132, .75, LAMP, .06, avatar, key)
        room.lamp((0, 0, -.03), power * .2, LAMP, .08)


def wall_dome(room, x, z, power=30, reach=.42):
    """The same dome on a swan neck, as over the shop windows outside."""
    with room.at((x, -.004, z), tilt=math.pi / 2):
        room.lathe(IRON, [(.055, 0), (.055, .014), (.03, .024), (0, .024)], segments=12)
    room.curve(IRON, [(x, -.02, z), (x, -.16, z + .07), (x, -.33, z + .06), (x, -reach, z - .06)], .011, 4 if room.high else 2, segments=6)
    with room.at((x, -reach, z - .2)):
        r = .15
        room.lathe("Enamel", [(r, 0), (r + .004, .004), (r * .97, .02), (r * .88, .052), (r * .70, .085), (r * .45, .112), (.026, .14), (.026, .165), (0, .165)], segments=16, tint="#2b3230")
        room.lathe("Enamel", [(.02, .125), (r * .43, .102), (r * .78, .065), (r * .95, .02), (r, 0)], segments=16, tint="#efe8d8")
        room.lathe("Bulb", [(0, .012), (.024, .02), (.03, .045), (.02, .08)], segments=8)
        room.spotlight((0, 0, .04), (0, .12, -1), power * 2.6, 128, .8, LAMP, .05)
        room.lamp((0, -.02, -.03), power * .2, LAMP, .05)


def batten(room, x, z, width=1.5, power=30, y=-.42):
    """A slim work light on two brackets over a bench."""
    for side in (-1, 1):
        room.bar(IRON, (x + side * width * .36, 0, z + .1), (x + side * width * .36, y, z + .03), .02, .02, 0)
    room.box("Enamel", (x, y, z + .02), (width, .085, .045), .008, tint="#33383a")
    room.box("Bulb", (x, y, z - .006), (width - .06, .05, .008), 0, omit="top", tint="#ffe9cf")
    room.area((x, y, z - .02), (x, y + .12, z - 1), (width - .06, .05), power, SOFT)


def track_head(room, at, aim, power):
    start, aim = Vector(at), Vector(aim)
    way = (aim - start).normalized()
    room.tube(IRON, [start + Vector((0, 0, .03)), start + Vector((0, 0, -.06))], .010, 7)
    turn = way.to_track_quat("-Z", "Y").to_matrix().to_4x4()
    before = room.frame
    room.frame = before @ Matrix.Translation(start + Vector((0, 0, -.1))) @ turn
    room.lathe(IRON, [(0, .07), (.03, .07), (.036, .06), (.04, -.07), (.036, -.07), (.03, -.03)], segments=18)
    room.disc("Bulb", (0, 0, -.035), .028, 16, down=True)
    room.frame = before
    room.spotlight(tuple(start + Vector((0, 0, -.1)) + way * .08), tuple(aim), power * 2, 46, .8, SOFT, .03)


def notebook(room, tint="#7a3f2c", size=(.15, .21), thick=.016):
    """The kit's own is leather, whose textures would cost this room 180 KB for a few covers."""
    room.box("Paper", (0, 0, thick / 2), (*size, thick), .003, omit="bottom", tint=tint)
    room.box("Paper", (.0015, 0, thick / 2), (size[0], size[1] - .008, thick - .006), 0, omit="bottom top left", tint="#e6dcc6")


# ---- stores ------------------------------------------------------------------------

def crate(room, width=.6, depth=.42, height=.36, lid=True, tint="#cdb9a0"):
    """A slatted timber crate on battens."""
    rows = 3
    gap = .012
    tall = (height - .03 - gap * (rows - 1)) / rows
    for k in range(rows):
        z = .03 + k * (tall + gap) + tall / 2
        for s in (-1, 1):
            room.box("Oak", (0, s * (depth / 2 - .008), z), (width, .016, tall), 0, omit="left right" if room.high else "left right top bottom", tint=tint)
            room.box("Oak", (s * (width / 2 - .008), 0, z), (.016, depth, tall), 0, omit="" if room.high else "front back top bottom", tint=tint)
    for sx in (-1, 1):
        for sy in (-1, 1):
            room.box("Oak", (sx * (width / 2 - .045), sy * (depth / 2 + .007), height / 2), (.055, .014, height), 0, omit="front bottom" if sy > 0 else "back bottom", tint="#bfa98d")
    if lid:
        for i in range(4):
            room.box("Oak", (0, -depth / 2 + (i + .5) * depth / 4, height + .008), (width + .01, depth / 4 - .006, .016), 0, omit="bottom", tint=tint)
    else:
        room.slab(IRON, [(-width / 2 + .02, -depth / 2 + .02), (width / 2 - .02, -depth / 2 + .02), (width / 2 - .02, depth / 2 - .02), (-width / 2 + .02, depth / 2 - .02)], height * .55)


def pallet(room, width=1.0, depth=.8):
    for y in (-depth / 2 + .05, 0, depth / 2 - .05):
        for x in (-width / 2 + .06, 0, width / 2 - .06):
            room.box("Oak", (x, y, .055), (.12, .09, .075), 0, omit="top bottom", tint="#a8957c")
        room.box("Oak", (0, y, .009), (width, .09, .018), 0, omit="top bottom", tint="#a8957c")
        room.box("Oak", (0, y, .102), (width, .09, .018), 0, omit="top", tint="#a8957c")
    for i in range(6):
        room.box("Oak", (-width / 2 + (i + .5) * width / 6, 0, .12), (width / 6 - .035, depth, .018), .003, omit="bottom", tint="#b7a48a")


def cable_drum(room, radius=.4, width=.42):
    """A timber cable drum on its rim: its axle lies along x."""
    with room.at((0, 0, radius), roll=math.pi / 2):
        for s in (-1, 1):
            z = s * width / 2
            low, top = (z - .02, z + .02)
            room.lathe("Oak", [(0, low), (radius, low), (radius, top), (0, top)], segments=30, tint="#b39d80")
            for i in range(4) if room.high else ():
                turn = math.tau * i / 4
                room.lathe("Steel", [(.018, s * .02), (.018, s * .032), (0, s * .034)] if s > 0 else [(0, -.034), (.018, -.032), (.018, -.02)], (math.cos(turn) * .2, math.sin(turn) * .2, z), 8)
        turns = 6 if room.high else 4
        half = width / 2 - .02
        coil = []
        for i in range(turns):
            a = -half + i * half * 2 / turns
            step = half * 2 / turns
            coil += [(radius * .70, a), (radius * .76, a + step * .3), (radius * .76, a + step * .7)]
        room.lathe("Plastic", [*coil, (radius * .70, half)], segments=24, tint="#23262b")


def tin(room, radius=.085, height=.2, tint="#8a8f90", drip=None):
    room.lathe("Enamel", [(radius + .002, 0), (radius, .008), (radius, height - .010), (radius + .003, height)] if room.high else [(radius, 0), (radius, height)], segments=12, tint=tint)
    room.disc("Steel", (0, 0, height - .008), radius, 12)
    if drip:
        room.lathe("Enamel", [(radius + .001, height * .62), (radius + .0015, height - .014)], segments=12, tint=drip)


def spool(room, tint="#d8cbb0", radius=.1, width=.068):
    """A filament spool lying flat."""
    for low in (0, width - .004):
        room.lathe("Plastic", [(radius, low), (radius, low + .004), (.026, low + .004)], segments=12, tint="#26272a")
    room.lathe("Plastic", [(radius * .9, .004), (radius * .9, width - .004)], segments=12, tint=tint)
    if room.high:
        room.lathe("Plastic", [(.026, width), (.026, 0)], segments=12, tint="#1a1a1b")


def bin_box(room, width=.16, depth=.24, height=.13, tint="#47586a"):
    """An open-fronted parts bin with a finger lip and something inside."""
    w, d, h = width / 2, depth / 2, height
    room.box("Plastic", (0, d - .004, h / 2), (width, .008, h), 0, omit="bottom", tint=tint)
    for s in (-1, 1):
        room.add("Plastic", [(s * w, -d, 0), (s * w, d, 0), (s * w, d, h), (s * w, -d * .3, h), (s * w, -d, h * .52)], [(0, 1, 2, 3, 4)], [(s, 0, 0)] * 5, tint=tint)
        room.add("Plastic", [(s * (w - .006), -d, 0), (s * (w - .006), d, 0), (s * (w - .006), d, h), (s * (w - .006), -d * .3, h), (s * (w - .006), -d, h * .52)],
                 [(0, 1, 2, 3, 4)], [(-s, 0, 0)] * 5, tint=tint)
    room.box("Plastic", (0, -d + .004, h * .26), (width, .008, h * .52), 0, omit="bottom", tint=tint)
    room.box("Paper", (0, -d - .0006, h * .27), (width * .5, .001, h * .22), 0, omit="back", tint="#d9d2c2")
    room.slab("Steel", [(-w + .006, -d + .01), (w - .006, -d + .01), (w - .006, d - .01), (-w + .006, d - .01)], h * .34, tint="#8d8a84")


def binder(room, thick=.06, tint="#3b4652"):
    room.box("Paper", (0, 0, .16), (thick, .27, .32), .003, omit="bottom", tint=tint)
    room.box("Paper", (0, -.1358, .2), (thick * .62, .001, .1), 0, omit="back", tint="#ddd6c6")


def case(room, width=.42, depth=.2, height=.2, tint="#4a5350"):
    """A steel toolbox with a barrel lid and a carrying handle."""
    room.box("Enamel", (0, 0, height * .36), (width, depth, height * .72), .008, omit="bottom", tint=tint)
    room.box("Enamel", (0, 0, height * .86), (width + .008, depth + .008, height * .26), .03, omit="bottom", tint=tint)
    for x in (-width * .3, width * .3):
        room.box("Steel", (x, -depth / 2 - .008, height * .7), (.03, .01, .05), .002, omit="back")
    room.curve(IRON, [(-.07, 0, height * .98), (-.06, 0, height * 1.16), (.06, 0, height * 1.16), (.07, 0, height * .98)], .008, 4, segments=7)


def coil(room, radius=.13, turns=4, thick=.011, tint="#1b1b1c", seed=1):
    """A coiled lead lying flat."""
    rng = random.Random(seed)
    count = 10 if room.high else 6
    points = []
    for i in range(turns * count + 1):
        a = math.tau * i / count
        r = radius + rng.uniform(-.012, .012)
        points.append((math.cos(a) * r, math.sin(a) * r, thick + .009 * (i / count) + rng.uniform(0, .003)))
    room.tube("Plastic", points, thick, 5, tint=tint)


def roll(room, length=.7, radius=.035, tint="#e6ddca"):
    """A rolled drawing, lying along x."""
    with room.at((0, 0, radius), roll=math.pi / 2):
        room.lathe("Paper", [(radius * .8, -length / 2), (radius, -length / 2), (radius, length / 2), (radius * .8, length / 2)], segments=10, tint=tint)
        for s in (-1, 1):
            room.disc("Paper", (0, 0, s * (length / 2 - .01)), radius * .8, 10, down=s < 0, tint="#4a443c")


def drawer_unit(room, columns=5, rows=8, width=.42, height=.5, depth=.17, tint="#5d6566"):
    """Many small drawers for screws, each with a card in its window."""
    room.box("Enamel", (0, 0, height / 2), (width + .02, depth, height + .02), .004, omit="bottom", tint=tint)
    wide, tall = width / columns, height / rows
    rng = random.Random(5)
    for i in range(columns):
        for j in range(rows):
            out = .02 if rng.random() < .06 else rng.uniform(0, .004)
            x, z = -width / 2 + (i + .5) * wide, (j + .5) * tall
            room.box("Plastic", (x, -depth / 2 - .003 - out / 2, z), (wide - .008, .008 + out, tall - .008), 0, omit="back", tint=rng.choice(("#a9b4b4", "#98a4a6", "#b3b8b2")))
            if room.high:
                room.panel("Paper", x, z - tall * .28, wide * .5, tall * .26, -depth / 2 - .0076 - out, tint="#ddd6c8")
