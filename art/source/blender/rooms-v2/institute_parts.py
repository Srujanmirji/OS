"""Parts only the Institute uses: its built-in joinery, reading lamps, card catalogue and instruments.

They follow the kit's rules: metres, z = 0 is the floor or table top, the front faces -y, and wall
parts have their back at y = 0. Each standing part adds its own collider.
"""
import math
import random

from mathutils import Vector

import architecture as arch
import fittings as fit
import furniture as fur
import institute_finish as wear

# Three woods, so that the joinery reads as built and not as one sheet: waxed oak frames, drier and paler oak in their
# fields, and dark polished walnut where hands and boots go, under and over them.
TIMBER, FIELD = "#aeabac", "#d3ccc2"
CUPBOARD, DEPTH, HEAD, CROWN = .82, .34, 3.12, 3.38
FACE = .16  # How far the back of a board's niche stands off the wall.
CROWNING = [(0, 0), (.012, .004), (.016, .03), (.03, .04), (.05, .075), (.088, .10), (.092, .13), (.104, .134), (.104, .15), (0, .15)]
WALNUT = "#cbd6dc"  # Less red than the scan, which glows like cherry under warm lamps.
BAIZE = "#4c5a50"
BEAD = "#6b5550"  # Walnut, but unpolished: a waxed edge this thin turns into a white wire under the lamps.
OLD_BRASS = "#cbbda6"
LAMPLIGHT = (1, .84, .66)  # A shade cooler than the picture lights, so the room is not all one amber.
OPTIONS, POLISHED = dict(tint=TIMBER), dict(tint=WALNUT)


# ---- built-in joinery -----------------------------------------------------------

def knob(room, x, z, y=0.0):
    """A small turned brass knob. There are dozens, so each is cheap."""
    with room.at((x, y, z), tilt=math.pi / 2), room.lightmap(.5):
        room.lathe("Brass", [(.008, 0), (.015, .019), (0, .030)], segments=7)


def cupboards(room, width):
    """The closed foot of the joinery, 0.82 m high: plinth, framed doors and a thick top that runs on from bay to bay."""
    base, count = .09, max(1, round(width / .5))
    with room.lightmap(1.1):
        room.box("Walnut", (0, -DEPTH / 2 - .010, CUPBOARD - .017), (width, DEPTH + .020, .034), .006, omit="back left right", **POLISHED)
    room.box("Walnut", (0, -DEPTH / 2 + .012, base / 2), (width, DEPTH - .024, base), omit="back bottom top left right", **POLISHED)
    room.panel("Oak", 0, base, width, CUPBOARD - base, -DEPTH + .02, tint="#5d5650")  # Seen only in the gaps between doors.
    wide, tall = width / count, CUPBOARD - base - .036
    for i in range(count):
        with room.at((-width / 2 + (i + .5) * wide, -DEPTH + .016, base)):
            leaf(room, wide - .004, tall)
            knob(room, (wide / 2 - .03) * (1 if i % 2 == 0 else -1), tall * .62, -.02)
    room.solid((0, -DEPTH / 2, CUPBOARD / 2), (width, DEPTH, CUPBOARD))


def leaf(room, width, height, rail=.06):
    """A cupboard door: four rails with the grain along each, a bead, and a sunken field sawn from the middle of the log."""
    room.panel("Dry oak", 0, rail, width - rail * 2, height - rail * 2, -.006, grain=2, tint=FIELD)
    for side in (-1, 1):
        room.box("Oak", (side * (width - rail) / 2, -.01, height / 2), (rail, .02, height), .003, omit="back", **OPTIONS)
        room.box("Oak", (0, -.0095, height / 2 + side * (height - rail) / 2), (width - rail * 2, .019, rail), .003, omit="back left right", grain=0, **OPTIONS)
    if room.high:
        _bead(room, -width / 2 + rail, width / 2 - rail, rail, height - rail, -.017, -.006, .010)


def _bead(room, left, right, low, high, near, far, size):
    outer = [(left, near, low), (right, near, low), (right, near, high), (left, near, high)]
    inner = [(left + size, far, low + size), (right - size, far, low + size), (right - size, far, high - size), (left + size, far, high - size)]
    for i in range(4):
        j = (i + 1) % 4
        room.quad("Dry oak", outer[i], outer[j], inner[j], inner[i], tint=BEAD)


def dado(room, x, width, height, count, rail=True):
    """Framed oak round the foot of a wall, on a walnut skirting and under a walnut cap. Reaches 34 mm into the room."""
    left, stile, thick, foot = x - width / 2, .09, .024, .15
    step, tall = width / count, height - stile - foot
    with room.lightmap(.8):
        room.box("Walnut", (x, -thick / 2 - .003, foot / 2), (width, thick + .006, foot), .006, omit="back", **POLISHED)
        room.box("Oak", (x, -thick / 2, height - stile / 2), (width, thick, stile), .004, omit="back", **OPTIONS)
        for i in range(count + 1):
            at = left + min(max(i * step, stile / 2), width - stile / 2)
            room.box("Oak", (at, -thick / 2, foot + tall / 2), (stile, thick, tall), .004, omit="back", **OPTIONS)
        for i in range(count):
            low, high = left + (stile if i == 0 else i * step + stile / 2), left + (width - stile if i == count - 1 else (i + 1) * step - stile / 2)
            room.panel("Dry oak", (low + high) / 2, foot, high - low, tall, -.006, grain=0 if high - low > tall else 2, tint=FIELD)
            if room.high:
                _bead(room, low, high, foot, foot + tall, -.024, -.006, .014)
    if rail:
        room.extrude("Walnut", [(out, height + up) for out, up in arch.RAIL], [(left, 0), (left + width, 0)], **POLISHED)


def gable(room, x):
    """The panelled end of a run of cases, from the floor to the entablature. Called on the wall; faces its right."""
    width, thick, stile = DEPTH + .012, .026, .068
    with room.at((x, -DEPTH / 2 - .006, 0), math.pi / 2):
        inner = width - stile * 2
        for side in (-1, 1):
            room.box("Oak", (side * (width - stile) / 2, -thick / 2, HEAD / 2), (stile, thick, HEAD), .005, omit="back top bottom", **OPTIONS)
        rails = [(.0, .16), (CUPBOARD - .07, CUPBOARD + .05), (1.94, 2.04), (HEAD - .10, HEAD)]
        for low, high in rails:
            room.box("Oak", (0, -thick / 2, (low + high) / 2), (inner, thick - .002, high - low), .004, omit="back left right", grain=0, **OPTIONS)
        for (_, low), (high, _) in zip(rails, rails[1:]):
            room.panel("Dry oak", 0, low, inner, high - low, -.008, grain=2, tint=FIELD)
            if room.high:
                _bead(room, -inner / 2, inner / 2, low, high, -.024, -.008, .012)
        room.box("Walnut", (0, -thick / 2 - .004, .055), (width + .012, thick + .008, .11), .006, omit="back bottom", **POLISHED)
        room.box("Walnut", (0, -thick / 2 - .005, CUPBOARD - .017), (width + .020, thick + .010, .034), .006, omit="back", **POLISHED)
        room.solid((0, -thick / 2, HEAD / 2), (width, thick, HEAD))


def bay(room, x, width, seed, shelves=6, fill=.93):
    """A tall bookcase between two solid stiles, made to stand under an entablature."""
    tall = HEAD + .08 - CUPBOARD
    with room.at((x, 0, 0)):
        cupboards(room, width)
        with room.at((0, 0, CUPBOARD)):
            wear.shelved(room, 0, width, tall, DEPTH, shelves, "Oak", TIMBER, fill, seed)
        for side in (-1, 1):
            room.box("Oak", (side * (width / 2 - .032), -DEPTH - .006, CUPBOARD + tall / 2), (.064, .026, tall - .02), .004, omit="back top bottom", **OPTIONS)


def entablature(room, x, width, lamps=(), returned=False):
    """The beam that ties a run of cases together, its crown, and brass lamps at the given x. returned=True finishes its right end."""
    depth, hide = DEPTH + .055, "back left" if returned else "back left right"
    left, right = x - width / 2, x + width / 2
    with room.lightmap(.8):
        room.box("Walnut", (x, -depth / 2, (HEAD + CROWN) / 2), (width, depth, CROWN - HEAD), .005, omit=hide + " top", **POLISHED)
        room.box("Oak", (x, -depth / 2 - .008, HEAD + .03), (width + .016 * returned, depth + .016, .022), .005, omit=hide, **OPTIONS)
        path = [(left, -depth), (right, -depth)] + ([(right, 0)] if returned else [])
        room.extrude("Walnut", [(out, CROWN - .03 + up) for out, up in CROWNING], path, caps=False, **POLISHED)
    room.box("Oak", (x, -depth / 2 - .05, CROWN + .118), (width + .1 * returned, depth + .1, .004), omit="back front left right bottom", **OPTIONS)
    for at, wide, power in lamps:
        with room.at((0, -depth - .01, 0)):
            wear.picture_light(room, at, HEAD + .15, wide, power, reach=.24, target=1.9)


def niche(room, name, x, width, sheet, paint, power):
    """Cupboards, a panelled back, and one of the game's boards in a mount under its own lamp."""
    with room.at((x, 0, 0)):
        cupboards(room, width)
        with room.at((0, -FACE, 0)):
            _back(room, width)
            wear.museum_panel(room, name, 1.665, sheet, paint, WALNUT)
            wear.picture_light(room, 0, 2.93, 1.1, power, reach=.24, target=.80)
            room.spot(name, (0, -1.75))


def _back(room, width, rail=1.36):
    """Raised fields under the board, and round it a field of green baize, so the frame does not hang wood on wood."""
    with room.lightmap(.9):
        room.panel("Wool", 0, rail, width, HEAD - rail, 0, tint=BAIZE)
        room.panel("Oak", 0, CUPBOARD, width, rail - CUPBOARD, 0, **OPTIONS)
        flat = dict(omit="back left right", **OPTIONS)
        room.box("Oak", (0, -.009, CUPBOARD + .045), (width, .018, .09), .004, **flat)
        room.box("Walnut", (0, -.011, rail), (width, .022, .07), .006, omit="back left right", **POLISHED)
        room.box("Oak", (0, -.009, HEAD - .02), (width, .018, .05), .004, **flat)
        tall, low, count = rail - .04 - CUPBOARD - .09, CUPBOARD + .09, 3
        wide = (width - .09 * (count + 1)) / count
        for i in range(count):
            at = -width / 2 + .09 + wide / 2 + i * (wide + .09)
            room.box("Dry oak", (at, -.008, low + tall / 2), (wide - .06, .016, tall - .06), .010, omit="back", grain=0, tint=FIELD)
        for i in range(count + 1):
            at = -width / 2 + .045 + i * (width - .09) / count
            room.box("Oak", (at, -.009, low + tall / 2), (.09, .018, tall), .004, omit="back top bottom", **OPTIONS)


def ladder(room, x, rail_from, rail_to):
    """A rolling ladder on a brass rail along the front of the cases. Called on the wall."""
    face, top, foot = -DEPTH - .055, 2.62, .78
    room.tube("Brass", [(rail_from, face - .05, top), (rail_to, face - .05, top)], .012, 10)
    count = max(2, round((rail_to - rail_from) / 1.1))
    for i in range(count + 1):
        at = rail_from + .04 + i * (rail_to - rail_from - .08) / count
        room.tube("Brass", [(at, face + .03, top), (at, face - .05, top)], .009, 8)
    low, high = Vector((0, face - foot, .05)), Vector((0, face - .075, top + .16))
    along = high - low
    for side in (-1, 1):
        off = Vector((x + side * .21, 0, 0))
        room.bar("Oak", low + off, high + off, .03, .075, .005, tint="#948c86")
        with room.at(tuple(low + off + Vector((0, 0, -.012))), roll=math.pi / 2):
            room.lathe("Black metal", [(0, -.012), (.032, -.012), (.038, -.006), (.038, .006), (.032, .012), (0, .012)], segments=16)
        room.curve("Brass", [low.lerp(high, .93) + off, (x + side * .21, face - .10, top + .07), (x + side * .21, face - .05, top + .02)], .009, 4, segments=8)
    steps = 9
    for i in range(1, steps + 1):
        at = low + along * (i / (steps + .6))
        room.box("Oak", (x, at.y, at.z), (.40, .10, .024), .004, omit="left right", grain=0, tint="#948c86")
    # Two boxes follow the slope, so the camera can still swing over the foot.
    room.solid((x, face - foot * .76, .65), (.5, foot * .5, 1.3))
    room.solid((x, face - foot * .3, 1.4), (.5, foot * .6, 2.8))


def catalogue(room, x, columns=6, rows=5):
    """A library card catalogue: small drawers, each with a brass label frame and pull. The cards are blank."""
    width, depth, low, height = 1.62, .46, .3, 1.18
    cell, tall = (width - .07) / columns, (height - low - .07) / rows
    with room.at((x, 0, 0)):
        with room.lightmap(1.2):
            room.box("Walnut", (0, -depth / 2 - .008, height - .014), (width + .03, depth + .016, .028), .006, omit="back", **POLISHED)
        room.box("Oak", (0, -depth / 2, (low + height - .028) / 2), (width, depth - .02, height - .028 - low), .004, omit="back top front", grain=0, **OPTIONS)
        room.panel("Oak", 0, low, width, height - .028 - low, -depth + .01, tint="#5d5650")  # Seen only in the gaps between drawers.
        for i in range(columns):
            for j in range(rows):
                # One drawer was left open by whoever used it last.
                pull = {(3, 3): .16, (1, 1): .03}.get((i, j), 0)
                with room.at((-width / 2 + .035 + (i + .5) * cell, -depth + .01 - pull, low + .03 + j * tall)):
                    _drawer(room, cell - .012, tall - .012, pull)
        for sx in (-1, 1):
            for y in (-.06, -depth + .05):
                fur._taper(room, "Oak", (sx * (width / 2 - .05), y), low, .06, .04, TIMBER)
            room.box("Oak", (sx * (width / 2 - .05), -depth / 2, .12), (.024, depth - .16, .04), .003, omit="front back", **OPTIONS)
        room.solid((0, -depth / 2, height / 2), (width, depth, height))
        room.solid((-width / 2 + .035 + 3.5 * cell, -depth - .08, low + .03 + 3.5 * tall), (cell, .18, tall))


def _drawer(room, width, height, pull):
    """The front is one sloped-edge face: sides a few millimetres deep would be too thin for the lightmap and glow."""
    outer = [(-width / 2, 0, 0), (width / 2, 0, 0), (width / 2, 0, height), (-width / 2, 0, height)]
    face = [(x * (1 - .016 / width), -.008, .008 + z * (1 - .016 / height)) for x, _, z in outer]
    slopes = [(0, -1, -1), (1, -1, 0), (0, -1, 1), (-1, -1, 0)]
    room.add("Oak", face + [p for i in range(4) for p in (outer[i], outer[(i + 1) % 4], face[(i + 1) % 4], face[i])],
             [(0, 1, 2, 3)] + [tuple(4 + i * 4 + k for k in range(4)) for i in range(4)], [(0, -1, 0)] * 4 + [n for n in slopes for _ in range(4)], grain=0, **OPTIONS)
    if pull:
        for side in (-1, 1):
            x = side * (width / 2 - .004)
            room.quad("Oak", (x, 0, 0), (x, pull, 0), (x, pull, height * .86), (x, 0, height * .86), **OPTIONS)
        room.quad("Paper", (-width / 2 + .01, 0, height * .74), (width / 2 - .01, 0, height * .74), (width / 2 - .01, pull, height * .74), (-width / 2 + .01, pull, height * .74), tint="#b9ac8d")
    with room.lightmap(.5):
        room.panel("Paper", 0, height * .52, .07, .034, -.0086, tint="#cdbf9e")
        room.box("Brass", (0, -.011, height * .52 - .004), (.086, .008, .012), 0, omit="back bottom left right")
        knob(room, 0, height * .28, -.008)


def chalkboard(room, x, z, width, height):
    """Slate in a plain frame with a ledge, chalk and a felt. The game draws the chalk."""
    fit.framed_panel(room, "Blackboard", x, z, width, height, frame="Oak", tint=TIMBER, bar=.055, depth=.03, paint="#2b322f")
    room.box("Oak", (x, -.055, z - .062), (width + .1, .09, .018), .004, **OPTIONS)
    room.box("Oak", (x, -.097, z - .049), (width + .1, .008, .016), .003, **OPTIONS)
    for at, turn, long, shade in ((-.62, .2, .055, "#eeeae0"), (-.5, -.5, .034, "#eeeae0"), (.28, .1, .06, "#eeeae0"), (.41, .7, .028, "#d9b98a")):
        with room.at((x + at, -.055, z - .047), turn):
            room.tube("Paper", [(-long / 2, 0, 0), (long / 2, 0, 0)], .006, 8, tint=shade)
    with room.at((x + .75, -.054, z - .053), .12):
        room.box("Walnut", (0, 0, .030), (.13, .048, .018), .003, omit="bottom")
        room.box("Wool", (0, 0, .011), (.128, .046, .022), .002, omit="bottom top", tint="#6f716d")


# ---- light ------------------------------------------------------------------------

def reading_lamp(room, power=11, tint="#2a4a3b", length=.30):
    """A brass library lamp with a green glass shade, for the middle of a long table.

    The shade is closed at both ends, as they are, and its white lining shows only as a lit lip along the foot. An open
    end shows the tube and a lining a hand's breadth from it, which no camera set for the room can hold.
    """
    room.lathe("Brass", [(.092, 0), (.094, .006), (.088, .014), (.062, .020), (.056, .030), (.024, .038), (.016, .055), (0, .055)], segments=28, tint=OLD_BRASS)
    room.lathe("Brass", [(.010, .05), (.010, .15), (.017, .158), (.017, .170), (.010, .178)], segments=12, tint=OLD_BRASS)
    # Next to the bulb the baked light would turn bright brass into a candle, so this length is as brown as old lacquer.
    room.lathe("Brass", [(.010, .178), (.010, .37)], segments=12, tint="#6e5a44")
    with room.at((0, 0, .350)):
        _shade(room, length, tint)
        room.lathe("Brass", [(.013, .06), (.013, .072), (.007, .082), (0, .084)], segments=12, tint=OLD_BRASS)
        for side in (-1, 1):
            room.spotlight((side * length * .25, 0, -.024), (side * length * .35, 0, -1), power * .85, 150, .9, fit.SOFT, .03)
    # What the table throws back on the faces of readers and the nearest books.
    for y in (-.2, .2):
        room.lamp((0, y, .27), power * .08, fit.SOFT, .05)


def _shade(room, length, tint):
    """Half a barrel of cased glass that draws in towards its ends, and the lit edge of its white lining under it."""
    n = 11 if room.high else 6
    rings = [(-.5, .80), (-.485, .93), (-.44, 1), (.44, 1), (.485, .93), (.5, .80)] if room.high else [(-.5, .9), (-.45, 1), (.45, 1), (.5, .9)]
    turns = [math.radians(180 * i / (n - 1)) for i in range(n)]
    points, normals = [], []
    for step, (along, size) in enumerate(rings):
        before, after = rings[max(0, step - 1)], rings[min(len(rings) - 1, step + 1)]
        lean = -(after[1] - before[1]) * .075 / ((after[0] - before[0]) * length)
        for a in turns:
            points.append((along * length, math.cos(a) * .088 * size, math.sin(a) * .064 * size))
            normals.append((lean, math.cos(a) * .064 / .075, math.sin(a) * .088 / .075))
    with room.lightmap(2):
        room.add("Enamel", points, [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(len(rings) - 1) for i in range(n - 1)], normals, tint=tint)
        for side, first in ((-1, 0), (1, (len(rings) - 1) * n)):
            room.add("Enamel", points[first:first + n], [tuple(range(n))], [(side, 0, 0)] * n, tint=tint)
    lip, foot = [(sx * length * .485, sy * .088 * .95) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], -.011
    for (ax, ay), (bx, by) in zip(lip, lip[1:] + lip[:1]):
        room.quad("Opal glass", (ax * .97, ay * .95, foot), (bx * .97, by * .95, foot), (bx, by, 0), (ax, ay, 0), tint="#b89a72")


def school_lamp(room, drop, power, avatar=False):
    """An opal glass schoolhouse shade on a brass stem. Called at the ceiling."""
    room.lathe("Brass", [(.012, -.045), (.055, -.034), (.066, -.018), (.066, 0)], segments=24)
    room.tube("Brass", [(0, 0, -.03), (0, 0, -drop + .15)], .009, 8)
    with room.at((0, 0, -drop)):
        room.lathe("Brass", [(.070, .098), (.076, .104), (.076, .128), (.050, .142), (.020, .165), (0, .168)], segments=24)
        glass, start = room.groups["Opal glass"], len(room.groups["Opal glass"].points)
        room.lathe("Opal glass", [(0, -.105), (.05, -.10), (.115, -.072), (.160, -.022), (.163, .02), (.128, .062), (.080, .086), (.070, .102)],
                   segments=44 if room.high else 60, soft=True)
        middle = room.world((0, 0, 0)).z
        # The bulb sits in the belly of the glass: brightest there, dimmer towards the brass and the foot.
        for i in range(start, len(glass.points)):
            shine = math.exp(-((glass.points[i].z - middle + .012) / .062) ** 2)
            glass.tints[i] = tuple(low + (1 - low) * shine for low in (.42, .33, .24))
        room.lamp((0, 0, -.01), power, LAMPLIGHT, .13, avatar)


# ---- instruments and things people left ------------------------------------------------

def _band(room, radius, wide=.022, thick=.006, segments=32):
    room.lathe("Brass", [(radius, -wide / 2), (radius, wide / 2), (radius - thick, wide / 2), (radius - thick, -wide / 2), (radius, -wide / 2)], segments=segments)


def armillary(room, radius=.215):
    """A brass armillary sphere: horizon and meridian fixed, the tropics, equator and ecliptic turning on the pole."""
    room.lathe("Brass", [(.115, 0), (.118, .008), (.110, .018), (.070, .026), (.050, .040), (.022, .052), (.016, .075), (.026, .090), (.016, .105), (.015, .125), (0, .125)], segments=32)
    middle = .125 + radius + .035
    for i in range(4):
        turn = math.tau * (i + .5) / 4
        c, s = math.cos(turn), math.sin(turn)
        path = [(c * .012, s * .012, .115), (c * radius * .62, s * radius * .62, .125 + radius * .22), (c * (radius + .016), s * (radius + .016), middle - .012)]
        room.curve("Brass", path, .0065, 5, segments=8)
    with room.at((0, 0, middle)):
        _band(room, radius + .024, .010, .030)
        with room.at(tilt=math.pi / 2):
            _band(room, radius + .002, .016, .010)
        with room.at(roll=math.radians(38)):
            room.tube("Brass", [(0, 0, -radius - .012), (0, 0, radius + .012)], .0045, 8)
            _band(room, radius - .010)
            for side in (-1, 1):
                with room.at((0, 0, side * radius * .40)):
                    _band(room, radius * .875, .012)
            with room.at(tilt=math.radians(23.4)):
                _band(room, radius - .018, .038, .005)
            with room.at(tilt=math.pi / 2, yaw=.7):
                _band(room, radius - .012, .012)
            steps = 8
            ball = [(math.sin(math.pi * i / steps) * .032, -math.cos(math.pi * i / steps) * .032) for i in range(steps + 1)]
            room.lathe("Brass", ball, segments=18)


def plinth(room, height=.94, width=.36):
    room.box("Walnut", (0, 0, .05), (width + .05, width + .05, .10), .006, omit="bottom", tint=WALNUT)
    room.box("Walnut", (0, 0, (height + .06) / 2), (width - .03, width - .03, height - .14), .005, omit="top bottom", tint=WALNUT)
    for z, grow in ((.115, .02), (height - .055, .015)):
        room.box("Walnut", (0, 0, z), (width - .03 + grow, width - .03 + grow, .03), .008, tint=WALNUT)
    with room.lightmap(1.3):
        room.box("Walnut", (0, 0, height - .02), (width + .04, width + .04, .04), .008, tint=WALNUT)
    room.solid((0, 0, height / 2), (width + .04, width + .04, height))


PAGES = {"left": (0, .5, .5, 1), "right": (.5, .5, 1, 1), "notes": (0, 0, .5, .5), "typed": (.5, 0, 1, .5)}  # Cells of institute-page-d.
PAGE = "#b3a78e"  # Old paper. Anything paler clips to flat white under a reading lamp.


def open_book(room, width=.30, height=.215, cover="#5a2f28", seed=1):
    """A book lying open, its pages rising from the gutter."""
    rng, half = random.Random(seed), width / 2
    room.box("Leather", (0, 0, .004), (width + .012, height + .012, .008), .002, omit="bottom", tint=cover)
    steps = 7 if room.high else 3
    for side in (-1, 1):
        thick = rng.uniform(.012, .022)
        rise = [(side * half * i / steps, .008 + thick * (1 - (1 - min(1, i / steps * 2.6)) ** 2) - .004 * (i / steps) ** 2) for i in range(steps + 1)]
        points = [(x, y * height / 2, z) for x, z in rise for y in (-1, 1)]
        normals, uvs = [], []
        u0, v0, u1, v1 = PAGES["right" if side > 0 else "left"]
        for i in range(steps + 1):
            a, b = rise[max(0, i - 1)], rise[min(steps, i + 1)]
            normals += [(-(b[1] - a[1]) * side, 0, abs(b[0] - a[0]))] * 2
            across = i / steps if side > 0 else 1 - i / steps
            uvs += [(u0 + (u1 - u0) * across, v) for v in (v0, v1)]
        with room.lightmap(1.5):
            room.add("Page", points, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(steps)], normals, uvs, tint=PAGE)
        for y in (-1, 1):
            edge = [(x, y * height / 2, z) for x, z in rise] + [(side * half, y * height / 2, .008), (0, y * height / 2, .008)]
            room.add("Paper", edge, [tuple(range(len(edge)))], [(0, y, 0)] * len(edge), tint="#93866c")
        room.quad("Paper", (side * half, -height / 2, .008), (side * half, height / 2, .008), (side * half, height / 2, rise[-1][1]), (side * half, -height / 2, rise[-1][1]), tint="#93866c")


def sheets(room, kinds=("typed", "notes", "typed"), seed=1, size=(.21, .297)):
    """Loose papers, the last on top, each put down a little differently. Their lines say nothing."""
    rng, (w, d) = random.Random(seed), (size[0] / 2, size[1] / 2)
    for i, kind in enumerate(kinds):
        u0, v0, u1, v1 = PAGES[kind]
        z = .0012 + .0016 * i
        with room.at((rng.uniform(-.035, .035), rng.uniform(-.03, .03), 0), rng.uniform(-.28, .28)), room.lightmap(1.5):
            room.quad("Page", (-w, -d, z), (w, -d, z), (w, d, z), (-w, d, z), uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)],
                      tint=("#aea48f", "#a99a7c", "#b3a994")[i % 3])


def satchel(room, tint="#6d452c"):
    """A leather bag standing on the floor against something."""
    with room.at((0, 0, .005), tilt=-.10):
        room.cushion("Leather", (0, 0, .15), (.36, .10, .29), .03, .008, 3, tint=tint)
        room.box("Leather", (0, -.056, .20), (.34, .008, .19), .003, omit="back", tint=tint)
        for side in (-1, 1):
            room.box("Leather", (side * .09, -.062, .16), (.026, .006, .17), .002, omit="back", tint="#50321f")
            room.box("Brass", (side * .09, -.067, .12), (.034, .006, .026), .002, omit="back")
        room.curve("Leather", [(-.17, 0, .27), (-.12, .01, .37), (.02, .015, .39), (.13, .01, .36), (.17, 0, .27)], .009, 5, segments=6, tint="#50321f")


def umbrellas(room):
    """It is raining on the plaza, so the stand by the door is in use."""
    room.lathe("Black metal", [(.105, 0), (.11, .01), (.11, .50), (.118, .508), (.118, .525), (.105, .525), (.105, .02)], segments=24)
    for lean, turn, tint, tall in ((.09, .4, "#23272e", .86), (.11, 2.7, "#4b2f2b", .82)):
        with room.at((.03 * math.cos(turn), .03 * math.sin(turn), .03), turn, 0, lean):
            room.lathe("Wool", [(.006, 0), (.012, .06), (.026, .30), (.034, tall - .24), (.028, tall - .16), (.013, tall - .13)], segments=9, tint=tint)
            room.tube("Walnut", [(0, 0, tall - .15), (0, 0, tall - .03)], .010, 8)
            room.curve("Walnut", [(0, 0, tall - .04), (0, 0, tall + .02), (.022, 0, tall + .065), (.055, 0, tall + .06), (.068, 0, tall + .02)], .011, 5, segments=8)
    room.solid((0, 0, .4), (.24, .24, .8))
