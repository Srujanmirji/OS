"""Small things that make the studio somebody's room. Origins on the surface they stand on; fronts face -y."""
import math
import random

from mathutils import Vector

import fittings as fit
import furniture as fur

BODY = [(0, 0), (.006, .070), (.030, .128), (.085, .184), (.150, .201), (.215, .186), (.272, .142), (.318, .122),
        (.362, .130), (.410, .145), (.452, .136), (.482, .098), (.496, .050), (.499, 0)]  # height, half width


def guitar(room):
    """A steel-string acoustic on a folding stand, 1.06 m tall, leaning back a little. No maker's mark."""
    deep, face = .098, "#e0b27c"
    outline = [(x, z) for z, x in BODY] + [(-x, z) for z, x in reversed(BODY[1:-1])]
    with room.lightmap(1.0), room.at((0, -.10, .09), tilt=-.20):
        for y, finish, look in ((0, "Oak", dict(tint=face, shift=(.31, .12))), (deep, "Walnut", dict(shift=(.5, .4)))):
            points = [(x, y, z) for x, z in outline]
            n, side = len(points), Vector((0, -1 if y == 0 else 1, 0))
            faces = [(0, 1, n - 1), *((i, i + 1, n - i - 1, n - i) for i in range(1, n // 2 - 1)), (n // 2 - 1, n // 2, n // 2 + 1)]
            room.add(finish, points, faces, [side] * n, grain=2, **look)
        for a, b in zip(outline, outline[1:] + outline[:1]):
            na = Vector((b[1] - a[1], 0, a[0] - b[0]))
            room.add("Walnut", [(a[0], 0, a[1]), (a[0], deep, a[1]), (b[0], deep, b[1]), (b[0], 0, b[1])], [(0, 1, 2, 3)], [na] * 4)
        rim = [(x, -.0005, z) for x, z in outline]
        room.tube("Paper", rim + rim[:1], .0032, 5, caps=False, tint="#e9dcc0")
        with room.at((0, -.0012, .335), tilt=math.pi / 2):
            room.lathe("Walnut", [(.062, 0), (.062, .001), (.049, .001)], segments=36)
            room.disc("Plastic", (0, 0, .0006), .049, 32, tint="#100c09")
        room.box("Dark walnut", (0, -.006, .165), (.155, .011, .026), .004, omit="back", grain=0)
        room.box("Paper", (0, -.0125, .170), (.075, .004, .003), omit="back", tint="#efe6d2")
        room.box("Dark walnut", (0, -.0035, .635), (.054, .009, .45), .002, grain=2)
        room.box("Walnut", (0, .010, .675), (.048, .020, .37), .008, grain=2)
        for i in range(12 if room.high else 0):
            z = .855 - .38 * (1 - .9439 ** (i + 1)) / (1 - .9439 ** 14)
            room.box("Steel", (0, -.0085, z), (.052, .002, .0018), omit="back left right")
        with room.at((0, .004, .860), tilt=-.24):
            room.box("Walnut", (0, .004, .085), (.074, .017, .17), .004, grain=2)
            for s in (-1, 1):
                for i in range(3):
                    room.box("Steel", (s * .047, .005, .045 + i * .045), (.020, .008, .015), .003)
                    room.lathe("Steel", [(.005, 0), (.005, .010), (0, .010)], at=(s * .022, -.012, .043 + i * .045), segments=8)
        if room.high:
            for i in range(6):
                at = (i - 2.5) / 2.5
                room.bar("Steel", (at * .028, -.0125, .170), (at * .020, -.0105, .858), .0011, .0011)
    for s in (-1, 1):
        room.tube("Black metal", [(s * .16, -.20, .008), (s * .05, .02, .34), (0, .055, .44)], .008, 7)
        room.tube("Black metal", [(s * .085, -.03, .165), (s * .085, -.125, .075), (s * .085, -.15, .115)], .009, 7)
    room.tube("Black metal", [(0, .055, .46), (0, .20, .008)], .008, 7)
    room.tube("Black metal", [(-.085, -.03, .165), (.085, -.03, .165)], .008, 7)


def headphones(room, tint="#2a2a2c", pads="#8a5636"):
    """Lying flat, cups down."""
    arc = [(math.cos(a) * .088, math.sin(a) * .098, .034) for a in (math.radians(v) for v in range(-8, 189, 14))]
    room.tube("Black metal", arc, .006, 7)
    band = arc[3:-3]
    room.tube("Leather", band, .0115, 8, tint=pads)
    for s in (-1, 1):
        with room.at((s * .088, -.012, .042), roll=s * math.pi / 2):
            room.lathe("Plastic", [(.028, -.016), (.040, -.014), (.041, .002), (.034, .012), (0, .013)], segments=24, tint=tint)
            room.lathe("Leather", [(.018, -.030), (.030, -.034), (.040, -.028), (.038, -.014)], segments=24, soft=True, tint=pads)


def open_notebook(room, tint="#efe6d2"):
    """Ruled sketch notebook, open, with a pencil across it."""
    room.box("Leather", (0, 0, .003), (.31, .215, .005), .002, omit="bottom", tint="#6a4630")
    for s in (-1, 1):
        points = [(s * x, y, z) for y in (-.102, .102) for x, z in ((.0, .008), (.035, .016), (.10, .013), (.150, .010))]
        faces = [(i, i + 1, i + 5, i + 4) for i in range(3)]
        room.add("Paper", points, faces, [(0, 0, 1)] * 8, tint=tint)
        for y in (-.102, .102):
            room.add("Paper", [(s * x, y, z) for x, z in ((.0, .008), (.035, .016), (.10, .013), (.150, .010), (.150, .005), (0, .005))], [(0, 1, 2, 3, 4, 5)], [(0, math.copysign(1, y), 0)] * 6, tint="#cfc4ac")
    if room.high:  # Thumbnail sketches of screens: boxes and rules, no words
        ink = dict(tint="#4a4a50")
        for row in range(2):
            for column in range(2):
                x, y = .045 + column * .046, .048 - row * .078
                for a, b, w, h in ((0, .028, .038, .0012), (0, -.028, .038, .0012), (-.019, 0, .0012, .056), (.019, 0, .0012, .056), (0, .012, .030, .0010), (-.004, .002, .022, .0010), (-.004, -.006, .022, .0010)):
                    z = .0168 - (x + a) * .028
                    room.quad("Plastic", (x + a - w / 2, y + b - h / 2, z), (x + a + w / 2, y + b - h / 2, z), (x + a + w / 2, y + b + h / 2, z), (x + a - w / 2, y + b + h / 2, z), **ink)
    room.tube("Oak", [(-.10, -.07, .0175), (-.03, .07, .0195)], .0036, 6, tint="#d98d4a")


def swatches(room):
    """A fan of colour cards, the one bright thing on the desk."""
    colors = ("#2f4858", "#4f7476", "#8fa08a", "#d8c49a", "#d58a4e", "#a94f35", "#5d2f33")
    for i, color in enumerate(colors):
        with room.at((0, 0, .001 + i * .0016), -.55 + i * .17):
            room.box("Paper", (0, .075, .0007), (.042, .150, .0014), omit="bottom", tint="#ece6da")
            room.box("Paper", (0, .088, .0016), (.038, .118, .0004), omit="bottom", tint=color)
    room.lathe("Steel", [(.005, 0), (.005, .016), (0, .017)], segments=10)


def phone(room):
    room.box("Plastic", (0, 0, .0042), (.072, .150, .0084), .003, omit="bottom", tint="#1b1c1f")
    room.quad("Ceramic", (-.033, -.072, .0087), (.033, -.072, .0087), (.033, .072, .0087), (-.033, .072, .0087), tint="#0c0d10")


def speaker(room, tint="#2a2623"):
    room.box("Walnut", (0, .07, .105), (.125, .15, .21), .006, grain=2)
    room.box("Fabric", (0, -.006, .105), (.113, .006, .198), .002, omit="back", tint=tint)
    for z, r in ((.075, .042), (.155, .020)):
        with room.at((0, -.0092, z), tilt=math.pi / 2):
            room.lathe("Plastic", [(r, 0), (r + .003, .002), (r - .004, .003), (r * .4, -.004), (0, -.002)], segments=24, tint="#151515")


def bin_basket(room, radius=.12, height=.29):
    room.lathe("Black metal", [(radius * .80, 0), (radius, height), (radius - .006, height), (radius * .78, .01), (0, .01)], segments=24)


def record_row(room, width, row=0):
    """LP sleeves standing on edge: a shelf of narrow spines."""
    size, half = .315, width / 2
    room.picture("Books", -half / 2, 0, half, size, 0, cell=(0, 1 - (row + 1) * .281, 1, 1 - row * .281 - .06))
    room.picture("Books", half / 2, 0, half, size, .002, cell=(1, 1 - (row + 1) * .281, 0, 1 - row * .281 - .06))
    room.quad("Paper", (-half, 0, size), (half, 0, size), (half, .28, size), (-half, .28, size), tint="#4a443b")
    for s in (-1, 1):
        edge = [(s * half, 0, 0), (s * half, .28, 0), (s * half, .28, size), (s * half, 0, size)]
        room.quad("Paper", *(edge if s > 0 else edge[::-1]), tint="#4a443b")


def sleeve(room, cell, size=.315, lean=-.16):
    """One LP sleeve on show, leaning against what is behind it. Its picture is one of prints-d."""
    from studio_parts import CELLS
    with room.at(tilt=lean):
        room.box("Paper", (0, .003, size / 2), (size, .005, size), omit="front", tint="#d8cfbd")
        with room.lightmap(1.3):
            room.picture("Wall art", 0, 0, size, size, 0, cell=CELLS[cell])


def boxes(room, seed=1):
    """Two lidded card boxes for papers, one on the other."""
    for z, w, tint in ((0, .30, "#5c6b6e"), (.118, .27, "#b9a98c")):
        room.box("Paper", (0, .12, z + .045), (w, .22, .09), .002, omit="bottom", tint=tint)
        room.box("Paper", (0, .12, z + .100), (w + .008, .228, .032), .002, tint=tint)
        room.box("Paper", (0, .0035, z + .045), (.06, .003, .03), omit="back", tint="#e8e0d0")


def sculpture(room, tint="#d9d1c2"):
    """A ring on a block: plaster, slightly out of true."""
    room.box("Walnut", (0, 0, .02), (.12, .08, .04), .003, grain=0)
    ring = [(math.cos(a) * .075, math.sin(a * 2) * .008, .125 + math.sin(a) * .082) for a in (math.tau * i / 28 for i in range(29))]
    room.tube("Ceramic", ring, .017, 10, caps=False, tint=tint)


def camera(room):
    """An old film camera with no name on it."""
    room.box("Leather", (0, 0, .040), (.135, .036, .052), .004, tint="#26221f")
    for z, h in ((.007, .014), (.073, .014)):
        room.box("Steel", (0, 0, z), (.137, .038, h), .004)
    room.box("Steel", (0, 0, .088), (.036, .030, .018), .005)
    with room.at((0, -.018, .042), tilt=math.pi / 2):
        room.lathe("Black metal", [(.028, 0), (.028, .016), (.025, .017), (.025, .034), (.020, .035), (.018, .028)], segments=26)
        room.disc("Ceramic", (0, 0, .027), .019, 20, tint="#0e1418")


def tray(room):
    room.box("Walnut", (0, 0, .008), (.42, .28, .014), .004, grain=0)
    with room.at((-.10, .02, .015)):
        fit.mug(room, "#3d4f52", 2.4)
    with room.at((.09, .03, .015)):
        fit.vase(room, .17, "#c9bda6")


def shelf_scene(room, level, width, space):
    """What stands on one shelf of the bookcase: books on one part, a few things on the other."""
    half = width / 2
    def row(x, w, seed, fill=.96):
        with room.at((x, 0, 0)):
            fur.books(room, w, min(space, .33), fill, seed, .21)
    if level == 0:
        for s in (-1, 1):
            with room.at((s * width * .25, 0, 0)):
                record_row(room, width * .46, (s + 1) // 2)
    elif level == 1:
        row(-width * .16, width * .66, 21)
        with room.at((half - .19, .03, 0)):
            boxes(room)
    elif level == 2:
        with room.at((-half + .16, .11, 0)):
            sculpture(room)
        row(width * .13, width * .70, 34)
    elif level == 3:
        row(-width * .20, width * .58, 47)
        with room.at((half - .36, .10, 0)):
            camera(room)
        with room.at((half - .13, .12, 0)):
            fit.plant(room, .30, "palm", "Ceramic", "#c7bba4", .075, 9, False)
    else:
        with room.at((-half + .20, .20, 0)):
            sleeve(room, 3)
        with room.at((-half + .47, .10, 0)):
            fit.vase(room, .24, "#7d4a33")
        row(width * .20, width * .56, 58)
