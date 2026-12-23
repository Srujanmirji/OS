"""Walls with openings, mouldings, windows, doors and ceilings.

Wall functions run inside `with room.wall("left"):`, where x runs along the wall, z is up and -y comes
towards the viewer. A `tint` is a "#hex" colour that multiplies the finish.
"""
import math

OUTER = 0.24  # How deep a window or door sits in its wall.
CASING = 0.09
# (out, up) profiles, bottom to top.
SKIRTING = [(.022, 0), (.022, .105), (.016, .125), (.008, .134), (.006, .15), (0, .15)]
CORNICE = [(0, -.17), (.014, -.17), (.018, -.145), (.03, -.135), (.045, -.10), (.085, -.055), (.125, -.045), (.13, -.02), (.15, -.015), (.15, 0)]
SMALL_CORNICE = [(0, -.09), (.012, -.09), (.018, -.065), (.05, -.025), (.07, -.02), (.07, 0)]
RAIL = [(0, -.03), (.012, -.028), (.026, -.012), (.03, .004), (.026, .018), (0, .022)]


# ---- shell -------------------------------------------------------------------

def floor(room, finish="Parquet", tint="#ffffff", density=1.4):
    """The whole floor. Parquet is laid as a herringbone that points at the far wall."""
    width, _, depth = room.size
    x, y = width / 2 + .3, depth / 2 + .3  # Under the walls, so doorways and reveals have a floor.
    points = [(-x, -y), (x, -y), (x, y), (-x, y)]
    turn = math.pi / 4 if finish == "Parquet" else math.pi / 2 if finish == "Planks" else 0
    c, s, tile = math.cos(turn), math.sin(turn), room.tile(finish)
    with room.lightmap(density):
        room.slab(finish, points, 0, tint=tint, uvs=[((a * c + b * s) / tile, (b * c - a * s) / tile) for a, b in points])


def ceiling(room, finish="Plaster", tint="#ffffff", density=.6):
    width, height, depth = room.size
    x, y = width / 2, depth / 2
    with room.lightmap(density):
        room.slab(finish, [(-x, -y), (x, -y), (x, y), (-x, y)], height, down=True, tint=tint)


def span(room, side):
    """Length of a wall."""
    return room.size[0] if side in ("back", "front") else room.size[2]


def wall(room, side, finish="Plaster", tint="#ffffff", openings=(), bottom=0.0, top=None, density=1.0):
    """One wall with rectangular holes: openings are (x, z, width, height) with x the centre and z the bottom.

    Call it twice with different bottom and top for a dado in another colour.
    """
    half, top = span(room, side) / 2, room.size[1] if top is None else top
    holes = [(x - w / 2, x + w / 2, z, z + h) for x, z, w, h in openings]
    xs = sorted({-half, half, *(v for hole in holes for v in hole[:2])})
    zs = sorted({bottom, top, *(min(max(v, bottom), top) for hole in holes for v in hole[2:])})
    index = {(x, z): i for i, (x, z) in enumerate((x, z) for x in xs for z in zs)}
    faces = [(index[a, c], index[b, c], index[b, d], index[a, d])
             for a, b in zip(xs, xs[1:]) for c, d in zip(zs, zs[1:])
             if not any(l < (a + b) / 2 < r and lo < (c + d) / 2 < hi for l, r, lo, hi in holes)]
    with room.wall(side), room.lightmap(density):
        room.add(finish, [(x, 0, z) for x, z in index], faces, [(0, -1, 0)] * len(index), tint=tint)


def reveal(room, x, z, width, height, finish="Plaster", tint="#ffffff", depth=OUTER, sill=True):
    """The four sides of an opening, back to the window or door."""
    l, r, t = x - width / 2, x + width / 2, z + height
    room.quad(finish, (l, 0, z), (l, depth, z), (l, depth, t), (l, 0, t), tint=tint)
    room.quad(finish, (r, depth, z), (r, 0, z), (r, 0, t), (r, depth, t), tint=tint)
    room.quad(finish, (l, 0, t), (l, depth, t), (r, depth, t), (r, 0, t), tint=tint)
    if sill:
        room.quad(finish, (l, 0, z), (r, 0, z), (r, depth, z), (l, depth, z), tint=tint)


# ---- mouldings -----------------------------------------------------------------

def moulding(room, side, profile, z, finish="Painted wood", tint="#ffffff", gaps=()):
    """Run a profile along one wall, leaving out (centre, width) gaps for doors. Corners mitre by themselves."""
    half = span(room, side) / 2
    ends = [-half, *(v for x, w in sorted(gaps) for v in (x - w / 2, x + w / 2)), half]
    with room.wall(side), room.lightmap(.7):
        for a, b in zip(ends[::2], ends[1::2]):
            if b - a > .02:
                room.extrude(finish, [(out, up + z) for out, up in profile], [(a, 0), (b, 0)], tint=tint)


def skirting(room, finish="Painted wood", tint="#ffffff", gaps=None):
    """All four walls. gaps: {"front": [(x, width)]}, doors plus their casing."""
    for side in ("back", "front", "left", "right"):
        moulding(room, side, SKIRTING, 0, finish, tint, (gaps or {}).get(side, ()))


def cornice(room, profile=CORNICE, finish="Plaster", tint="#ffffff", z=None):
    for side in ("back", "front", "left", "right"):
        moulding(room, side, profile, room.size[1] if z is None else z, finish, tint)


def casing(room, x, z, width, height, finish="Painted wood", tint="#ffffff", foot=False, face=CASING):
    """Trim round an opening. foot=True for doors, which have no bottom piece."""
    thick, edge = .022, face / 2
    options = dict(omit="back", tint=tint)
    for side in (-1, 1):
        room.box(finish, (x + side * (width / 2 + edge), -thick / 2, z + height / 2), (face, thick, height), .004, **options)
    room.box(finish, (x, -thick / 2 - .004, z + height + edge), (width + face * 2 + .02, thick + .008, face), .004, **options)
    if not foot:
        room.box(finish, (x, -thick / 2, z - edge), (width + face * 2, thick, face), .004, **options)


def panelling(room, x, width, height=1.05, count=None, z=0.0, finish="Painted wood", tint="#ffffff", rail=True):
    """Framed wall panels with a sunken field, for a dado or a whole wall. Reaches 34 mm into the room."""
    count = count or max(1, round(width / .7))
    left, stile, thick, step = x - width / 2, .09, .024, width / count
    with room.lightmap(.8):
        room.panel(finish, x, z, width, height, -.006, tint=tint)
        options = dict(omit="back", tint=tint)
        room.box(finish, (x, -thick / 2, z + .075), (width, thick, .15), .004, **options)
        room.box(finish, (x, -thick / 2, z + height - stile / 2), (width, thick, stile), .004, **options)
        middle, tall = z + (.15 + height - stile) / 2, height - stile - .15
        for i in range(count + 1):
            room.box(finish, (left + min(max(i * step, stile / 2), width - stile / 2), -thick / 2, middle), (stile, thick, tall), .004, **options)
        if room.high:
            for i in range(count):
                inner_l = left + (stile if i == 0 else i * step + stile / 2)
                inner_r = left + (width - stile if i == count - 1 else (i + 1) * step - stile / 2)
                _bead(room, finish, inner_l, inner_r, middle - tall / 2, middle + tall / 2, tint)
    if rail:
        room.extrude(finish, [(out, z + height + up) for out, up in RAIL], [(left, 0), (left + width, 0)], tint=tint)


def _bead(room, finish, left, right, low, high, tint, size=.014):
    """A sloped bead inside a frame, so the field meets the frame softly."""
    near, far = -.024, -.006
    outer = [(left, near, low), (right, near, low), (right, near, high), (left, near, high)]
    inner = [(left + size, far, low + size), (right - size, far, low + size), (right - size, far, high - size), (left + size, far, high - size)]
    for i in range(4):
        j = (i + 1) % 4
        room.quad(finish, outer[i], outer[j], inner[j], inner[i], tint=tint)


def slats(room, x, z, width, height, pitch=.055, slat=(.032, .03), finish="Oak", tint="#ffffff", backing="Fabric", dark="#24211f"):
    """Vertical timber slats over dark acoustic felt."""
    count = max(1, round(width / pitch))
    with room.lightmap(.6):
        room.panel(backing, x, z, width, height, -.004, tint=dark)
        for i in range(count):
            room.box(finish, (x - width / 2 + (i + .5) * width / count, -.004 - slat[1] / 2, z + height / 2),
                     (slat[0], slat[1], height), .003 if room.high else 0, omit="back" if room.high else "back top bottom", tint=tint)


# ---- windows and doors ------------------------------------------------------------

def window(room, x, z, width, height, columns=2, rows=3, frame="Painted wood", tint="#ffffff", wall_tint="#ffffff",
           sill="Stone", trim=True, light=30, avatar=False):
    """A window set into an opening of the same size. Cut the hole with wall(openings=...) and hang an outlook() behind.

    `light` is the dusk that falls in, in watts per square metre; 0 for none.
    """
    y, outer, bar = OUTER, .055, .026
    reveal(room, x, z, width, height, tint=wall_tint)
    options = dict(omit="back", tint=tint)
    with room.lightmap(.7):
        for side in (-1, 1):
            room.box(frame, (x + side * (width - outer) / 2, y - .035, z + height / 2), (outer, .07, height), .005, **options)
        for at in (z + outer / 2, z + height - outer / 2):
            room.box(frame, (x, y - .034, at), (width - outer * 2, .068, outer), .005, **options)
        for i in range(1, columns):
            room.box(frame, (x - width / 2 + width * i / columns, y - .025, z + height / 2), (bar, .05, height - outer * 2), .005, **options)
        for i in range(1, rows):
            room.box(frame, (x, y - .024, z + height * i / rows), (width - outer * 2, .046, bar), .005, **options)
    room.panel("Glass", x, z, width, height, y - .012)
    if trim:
        casing(room, x, z, width, height, frame, tint)
    if sill:
        room.box(sill, (x, .06, z + .012), (width + .26, .24, .045), .008, omit="")
    if light:
        room.area((x, .02, z + height / 2), (x, -4, z + height / 2 - 1.6), (width * .92, height * .92), light * width * height, (.36, .52, 1), avatar)


def outlook(room, x=0.0, width=16.0, bottom=-1.2, distance=3.5):
    """The plaza at dusk behind every window of the current wall. Draw it once per wall, wider than the windows."""
    height = width * .32
    room.picture("Outlook", x, bottom, width, height, distance)


def door(room, x=0.0, width=1.0, height=2.1, leaves=1, finish="Walnut", tint="#ffffff", panels=(.36, .64), wall_tint="#ffffff", glazed=False):
    """A closed panelled door in an opening of the same size. The way out is leaves=2, width=1.7 on the front wall."""
    y, leaf = .10, (width - .012) / leaves
    reveal(room, x, 0, width, height, tint=wall_tint, depth=y + .02, sill=False)
    casing(room, x, 0, width, height, finish, tint, foot=True)
    room.box("Stone", (x, .03, .006), (width, .22, .012), .004, omit="bottom")
    for i in range(leaves):
        with room.at((x - width / 2 + .006 + (i + .5) * leaf, y, 0)):
            _leaf(room, leaf - .006, height - .01, finish, tint, panels, glazed)
            side = 1 if i == 0 else -1
            _handle(room, side * (leaf / 2 - .06))
            for at in (.25, height / 2, height - .25) if room.high else ():
                room.tube("Brass", [(-side * leaf / 2, -.008, at - .05), (-side * leaf / 2, -.008, at + .05)], .007, 6)


def _leaf(room, width, height, finish, tint, panels, glazed):
    stile, thick, rail = .11, .045, .1
    options = dict(omit="back", tint=tint)
    for side in (-1, 1):
        room.box(finish, (side * (width - stile) / 2, 0, height / 2), (stile, thick, height), .004, **options)
    inner, low = width - stile * 2, .2
    room.box(finish, (0, 0, low / 2), (inner, thick - .002, low), .004, grain=0, **options)
    room.box(finish, (0, 0, height - .06), (inner, thick - .002, .12), .004, grain=0, **options)
    free = height - low - .12 - rail * (len(panels) - 1)
    for i, share in enumerate(panels):
        tall = free * share
        if glazed and i == len(panels) - 1:
            room.panel("Glass", 0, low, inner, tall, 0)
        else:
            room.panel(finish, 0, low, inner, tall, .004, tint=tint)
            room.box(finish, (0, -.002, low + tall / 2), (inner - .10, .014, tall - .10), .006, omit="back", tint=tint)
        low += tall
        if i < len(panels) - 1:
            room.box(finish, (0, 0, low + rail / 2), (inner, thick - .002, rail), .004, grain=0, **options)
            low += rail


def _handle(room, x):
    aim = -1 if x > 0 else 1
    room.box("Brass", (x, -.026, 1.0), (.04, .008, .19), .003, omit="back")
    room.tube("Brass", [(x, -.026, 1.03), (x, -.07, 1.03)], .009, 8)
    room.curve("Brass", [(x, -.07, 1.03), (x + aim * .05, -.072, 1.032), (x + aim * .12, -.066, 1.026)], .009, 4, segments=8)


# ---- ceilings ------------------------------------------------------------------

def coffers(room, columns=3, rows=3, depth=.26, beam=.26, finish="Painted wood", tint="#ffffff", mould=SMALL_CORNICE):
    """Beams under the ceiling with a moulding in every coffer. Leaves `room.size[1] - depth` clear below."""
    width, height, length = room.size
    z, step_x, step_y = height - depth / 2, width / columns, length / rows
    with room.lightmap(.6):
        for i in range(columns + 1):
            x = min(max(-width / 2 + i * step_x, -width / 2 + beam / 4), width / 2 - beam / 4)
            wide = beam if 0 < i < columns else beam / 2
            room.box(finish, (x, 0, z), (wide, length, depth), .008, omit="top front back", tint=tint)
        for j in range(rows + 1):
            y = min(max(-length / 2 + j * step_y, -length / 2 + beam / 4), length / 2 - beam / 4)
            wide = beam if 0 < j < rows else beam / 2
            for i in range(columns):
                room.box(finish, (-width / 2 + (i + .5) * step_x, y, z), (step_x - beam, wide, depth - .004), .008, omit="top left right", tint=tint)
        for i in range(columns) if mould else ():
            for j in range(rows):
                x, y = -width / 2 + (i + .5) * step_x, -length / 2 + (j + .5) * step_y
                a, b = (step_x - beam) / 2, (step_y - beam) / 2
                room.extrude(finish, [(out, height + up) for out, up in mould], [(x - a, y - b), (x - a, y + b), (x + a, y + b), (x + a, y - b)], closed=True, tint=tint)


def beams(room, count=4, size=(.18, .26), finish="Oak", tint="#ffffff", along="x"):
    """Exposed joists under the ceiling."""
    width, height, length = room.size
    for i in range(count):
        if along == "x":
            room.box(finish, (0, -length / 2 + (i + .5) * length / count, height - size[1] / 2), (width, *size), .012, omit="top left right", tint=tint)
        else:
            room.box(finish, (-width / 2 + (i + .5) * width / count, 0, height - size[1] / 2), (size[0], length, size[1]), .012, omit="top front back", tint=tint)


# ---- fixtures on walls -------------------------------------------------------------

def radiator(room, x, width=1.0, height=.6, z=.12, finish="Enamel", tint="#dcd8cf"):
    """Column radiator for under a window. Reaches 0.17 m into the room."""
    count = round(width / .05)
    with room.lightmap(.4):
        for i in range(count):
            at = x - width / 2 + (i + .5) * width / count
            room.box(finish, (at, -.105, z + height / 2), (.034, .12, height), .014, omit="" if room.high else "back bottom", tint=tint)
        for level in (z + .07, z + height - .07):
            room.tube(finish, [(x - width / 2, -.105, level), (x + width / 2, -.105, level)], .024, 8, tint=tint)
        room.tube("Brass", [(x + width / 2, -.105, z + .07), (x + width / 2 + .07, -.105, z + .07), (x + width / 2 + .07, -.105, 0)], .009, 6)


def socket(room, x, z=.3, tint="#e8e4dc"):
    """A double wall socket. Small, dull and very human."""
    with room.lightmap(.5):
        room.box("Plastic", (x, -.005, z), (.148, .010, .086), .003, omit="back", tint=tint)
        for side in (-1, 1) if room.high else ():
            for dx, dz, w, h in ((0, .016, .005, .012), (-.011, -.006, .010, .005), (.011, -.006, .010, .005)):
                room.panel("Plastic", x + side * .036 + dx, z + dz - h / 2, w, h, -.0112, tint="#1a1816")


def switch(room, x, z=1.1, tint="#e8e4dc"):
    with room.lightmap(.5):
        room.box("Plastic", (x, -.005, z), (.086, .010, .086), .003, omit="back", tint=tint)
        room.box("Plastic", (x, -.012, z), (.02, .008, .032), .003, omit="back", tint=tint)
