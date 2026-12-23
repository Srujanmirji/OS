"""Furniture at human scale. Every piece stands on z = 0 with its front towards -y and its origin at the
middle of its footprint, except wall pieces (bookcase, cabinet), whose back is at y = 0.

Place one with `with room.at((x, y, 0), yaw):`. Each adds its own collider unless solid=False.
"""
import math
import random

from mathutils import Vector

COLUMNS, ROWS, ROW = 20, 3, 288 / 1024  # The atlas in textures.py: books().


# ---- books -------------------------------------------------------------------

def _spine_cell(rng):
    column, row = rng.randrange(COLUMNS), rng.randrange(ROWS)
    inset = .06 / COLUMNS
    return column / COLUMNS + inset, 1 - (row + 1) * ROW, (column + 1) / COLUMNS - inset, 1 - row * ROW


def _cover_cell(rng):
    left = .5 + rng.randrange(8) / 16
    return left + .01, .02, left + .05, .13


def book(room, thick, tall, deep, rng, sides="both"):
    """An upright book: spine at y = 0 facing -y, foot at z = 0, middle at x = 0."""
    half, round_ = thick / 2, min(.006, thick * .22)
    u0, v0, u1, v1 = _spine_cell(rng)
    c0, d0, c1, d1 = _cover_cell(rng)
    if room.high:
        xs = [-half, -half * .45, half * .45, half]
        ys = [0, -round_, -round_, 0]
        points = [(x, y, z) for z in (0, tall) for x, y in zip(xs, ys)]
        normals = [Vector((x / half * .9, -1, 0)) for _ in range(2) for x in xs]
        uvs = [(u0 + (u1 - u0) * (x / thick + .5), v) for v in (v0, v1) for x in xs]
        room.add("Books", points, [(i, i + 1, i + 5, i + 4) for i in range(3)], normals, uvs)
    else:
        room.picture("Books", 0, 0, thick, tall, cell=(u0, v0, u1, v1))
    page = (.02, .02, .02 + thick * 4, .13)
    room.quad("Books", (-half, 0, tall), (half, 0, tall), (half, deep, tall), (-half, deep, tall),
              uvs=[(page[0], page[1]), (page[2], page[1]), (page[2], page[3]), (page[0], page[3])])
    cover = [(c0, d0), (c1, d0), (c1, d1), (c0, d1)]
    if sides in ("both", "left"):
        room.quad("Books", (-half, deep, 0), (-half, 0, 0), (-half, 0, tall), (-half, deep, tall), uvs=cover)
    if sides in ("both", "right"):
        room.quad("Books", (half, 0, 0), (half, deep, 0), (half, deep, tall), (half, 0, tall), uvs=cover)


def books(room, width, space=.32, fill=.9, seed=1, deep=.2):
    """A row of books along x from -width / 2, with gaps, a leaning book and flat stacks. `space` is the shelf's clear height."""
    rng = random.Random(seed)
    x, end = -width / 2 + .004, width / 2 - .004
    with room.lightmap(.45):
        while x < end - .03:
            if rng.random() > fill:
                x += rng.uniform(.05, .2)
                continue
            if rng.random() < .10 and x + .27 < end:
                stack(room, x + .13, seed=rng.random(), count=rng.randint(2, 4), limit=space - .03)
                x += .28
                continue
            # A set of volumes shares one height, as real shelves do.
            tall, depth = rng.uniform(.62, .93) * space, rng.uniform(.75, 1) * deep
            for _ in range(rng.choice((1, 1, 2, 3, 5))):
                thick, high = rng.uniform(.016, .046), tall * rng.uniform(.97, 1)
                if x + thick > end:
                    break
                with room.at((x + thick / 2, rng.uniform(0, .018), 0)):
                    book(room, thick - .0012, high, depth, rng)
                x += thick
            if rng.random() < .16 and x + .12 < end:
                lean, thick = rng.uniform(.14, .26), rng.uniform(.02, .032)
                with room.at((x + thick / 2 + math.sin(lean) * tall * .9 / 2 + .012, .004, thick / 2 * math.sin(lean)), roll=-lean):
                    book(room, thick, tall * .9, depth, rng)
                x += thick + math.sin(lean) * tall * .9 + .03


def stack(room, x=0.0, y=.12, z=0.0, seed=1, count=3, limit=.3):
    """Books lying flat with their spines to the front."""
    rng = random.Random(seed)
    for _ in range(count):
        thick, wide, deep = rng.uniform(.018, .042), rng.uniform(.19, .25), rng.uniform(.14, .18)
        if z + thick > limit:
            return
        with room.at((x + rng.uniform(-.006, .006), y, z), rng.uniform(-.12, .12)):
            u0, v0, u1, v1 = _spine_cell(rng)
            c0, d0, c1, d1 = _cover_cell(rng)
            h, w, d = thick, wide / 2, deep / 2
            room.quad("Books", (-w, -d, 0), (w, -d, 0), (w, -d, h), (-w, -d, h), uvs=[(u0, v1), (u0, v0), (u1, v0), (u1, v1)])
            cover, page = [(c0, d0), (c1, d0), (c1, d1), (c0, d1)], [(.02, .02), (.02, .13), (.04 + h * 3, .13), (.04 + h * 3, .02)]
            room.quad("Books", (-w, -d, h), (w, -d, h), (w, d, h), (-w, d, h), uvs=cover)
            room.quad("Books", (w, -d, 0), (w, d, 0), (w, d, h), (w, -d, h), uvs=page)
            room.quad("Books", (-w, d, 0), (-w, -d, 0), (-w, -d, h), (-w, d, h), uvs=page)
        z += thick


def bookcase(room, x=0.0, width=1.2, height=2.4, depth=.34, shelves=6, finish="Walnut", tint="#ffffff", fill=.9, seed=1,
             cupboards=False, solid=True):
    """Against a wall. cupboards=True closes the bottom 0.8 m with doors. Returns [(x, y, z)] shelf centres for ornaments."""
    side, board, base, crown = .032, .026, .09, .07
    low = .82 if cupboards else base
    clear = height - low - crown
    step = clear / shelves
    inner = width - side * 2
    options = dict(tint=tint)
    with room.at((x, 0, 0)), room.lightmap(.75):
        room.panel(finish, 0, low, inner, clear, -.012, **options)
        for s in (-1, 1):
            room.box(finish, (s * (width - side) / 2, -depth / 2, (height - crown) / 2), (side, depth, height - crown), .004, omit="back bottom top", **options)
        room.box(finish, (0, -depth / 2 + .012, base / 2), (inner, depth - .024, base), .004, omit="back bottom left right", **options)
        room.extrude(finish, [(0, height - crown), (.012, height - crown), (.02, height - .04), (.034, height - .02), (.036, height), (0, height)],
                     [(-width / 2, 0), (-width / 2, -depth), (width / 2, -depth), (width / 2, 0)], caps=False, **options)
        room.quad(finish, (-width / 2, -depth, height), (width / 2, -depth, height), (width / 2, 0, height), (-width / 2, 0, height), **options)
        if cupboards:
            _doors(room, inner, base, low, depth, finish, tint)
        spots = []
        for i in range(shelves + 1):
            z = low + i * step
            thick = .034 if cupboards and i == 0 else board
            room.box(finish, (0, -depth / 2 + .004, z - thick / 2), (inner, depth - .012, thick), .003, omit="back left right", **options)
            if i < shelves:
                spots.append((x, -depth / 2, z))
                with room.at((0, -depth + .035, z)):
                    if fill:
                        books(room, inner, step - board, fill, seed * 101 + i, depth - .08)
        if solid:
            room.solid((0, -depth / 2, height / 2), (width, depth, height))
    return spots


def _doors(room, inner, base, low, depth, finish, tint):
    count = max(1, round(inner / .5))
    wide, tall = inner / count, low - base - .034
    for i in range(count):
        with room.at((-inner / 2 + (i + .5) * wide, -depth + .016, base)):
            front(room, wide - .004, tall, finish, tint, handle="knob", side=1 if i % 2 == 0 else -1)


def front(room, width, height, finish="Walnut", tint="#ffffff", handle="knob", side=0, framed=True):
    """A drawer or cupboard front, from z = 0 up, its face 20 mm in front of y = 0."""
    options = dict(tint=tint)
    grain = 0 if width > height else 2
    if framed and min(width, height) > .22:
        rail = .055
        room.panel(finish, 0, rail, width - rail * 2, height - rail * 2, -.008, grain=grain, **options)
        for s in (-1, 1):
            room.box(finish, (s * (width - rail) / 2, -.01, height / 2), (rail, .02, height), .003, omit="back", **options)
            room.box(finish, (0, -.0095, height / 2 + s * (height - rail) / 2), (width - rail * 2, .019, rail), .003, omit="back left right", grain=0, **options)
    else:
        room.box(finish, (0, -.01, height / 2), (width, .02, height), .003, omit="back", grain=grain, **options)
    if handle == "knob":
        x, z = side * (width / 2 - .03), height / 2 if side == 0 else height * .62
        with room.at((x, -.02, z), tilt=math.pi / 2):
            room.lathe("Brass", [(.006, 0), (.006, .012), (.013, .018), (.014, .026), (.008, .031), (0, .032)], segments=12)
    elif handle == "bar":
        z = height - .05 if height > .3 else height / 2
        reach = min(.08, width * .25)
        room.tube("Brass", [(-reach, -.02, z), (-reach, -.045, z), (reach, -.045, z), (reach, -.02, z)], .005, 8)


# ---- tables ------------------------------------------------------------------

def table(room, width=1.8, depth=.8, height=.74, finish="Walnut", tint="#ffffff", legs="taper", top=.034, solid=True):
    """legs: "taper" timber legs with an apron, "frame" black metal frames, "trestle" for workshops."""
    with room.lightmap(1.4):
        room.box(finish, (0, 0, height - top / 2), (width, depth, top), .006, tint=tint)
    under = height - top
    x, y = width / 2 - .06, depth / 2 - .06
    if legs == "taper":
        for sx in (-1, 1):
            for sy in (-1, 1):
                _taper(room, finish, (sx * x, sy * y), under, .058, .036, tint)
        for s in (-1, 1):
            room.box(finish, (0, s * y, under - .045), (x * 2 - .056, .022, .09), .003, omit="top left right", tint=tint)
            room.box(finish, (s * x, 0, under - .045), (.022, y * 2 - .056, .09), .003, omit="top front back", tint=tint)
    elif legs == "frame":
        for sx in (-1, 1):
            for sy in (-1, 1):
                room.box("Black metal", (sx * x, sy * y, under / 2), (.045, .045, under), .003, omit="top bottom")
            room.box("Black metal", (sx * x, 0, .0225), (.045, y * 2 - .045, .045), .003, omit="front back bottom")
            room.box("Black metal", (sx * x, 0, under - .0225), (.045, y * 2 - .045, .045), .003, omit="front back top")
        room.box("Black metal", (0, y, under - .03), (x * 2 - .045, .03, .06), .003, omit="top left right")
    else:
        for sx in (-1, 1):
            for lean in (-1, 1):
                room.bar(finish, (sx * x, lean * y, 0), (sx * x, lean * .06, under), .07, .045, .005, tint=tint)
            room.bar(finish, (sx * x, -y * .72, .2), (sx * x, y * .72, .2), .05, .03, .004, tint=tint)
        room.bar(finish, (-x, 0, .2), (x, 0, .2), .05, .03, .004, tint=tint)
    if solid:
        room.solid((0, 0, height / 2), (width, depth, height))


def _taper(room, finish, at, height, top, foot, tint, lean=(0, 0)):
    """A square leg that narrows to the floor. `lean` moves the foot outwards."""
    a, b = top / 2, foot / 2
    low = [(at[0] + lean[0] + sx * b, at[1] + lean[1] + sy * b, 0) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    high = [(at[0] + sx * a, at[1] + sy * a, height) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for i in range(4):
        j = (i + 1) % 4
        run = [(0, 0), (foot, 0), (top, height), (0, height)]
        tile = room.tile(finish)
        room.quad(finish, low[i], low[j], high[j], high[i], tint=tint, uvs=[(v / tile + at[0], u / tile + at[1]) for u, v in run])


def desk(room, width=1.6, depth=.75, height=.74, finish="Walnut", tint="#ffffff", drawers="right", solid=True):
    """A writing desk with a pedestal of drawers on "left", "right" or "both" sides, open towards +y where the chair goes.

    The visitor sees the panelled front at -y. Turn it round (yaw=pi) to show the drawers.
    """
    top, wide, under = .032, .4, height - .032
    with room.lightmap(1.4):
        room.box(finish, (0, 0, height - top / 2), (width, depth, top), .006, tint=tint)
    sides = {"left": (-1,), "right": (1,), "both": (-1, 1)}[drawers]
    for s in (-1, 1):
        if s in sides:
            x = s * (width / 2 - wide / 2 - .03)
            room.box(finish, (x, 0, under / 2 + .03), (wide, depth - .08, under - .06), .004, omit="top bottom back", grain=2, tint=tint)
            with room.at((x, depth / 2 - .04, .06), math.pi):
                tall = (under - .06) / 3
                for i in range(3):
                    with room.at((0, 0, i * tall)):
                        front(room, wide - .008, tall - .006, finish, tint, "bar")
        else:
            room.box(finish, (s * (width / 2 - .045), 0, under / 2), (.03, depth - .08, under), .004, omit="top bottom", grain=2, tint=tint)
    room.box(finish, (0, -depth / 2 + .10, under - .22), (width - .1, .02, .4), .003, omit="top left right", tint=tint)
    if solid:
        room.solid((0, 0, height / 2), (width, depth, height))


def round_table(room, radius=.35, height=.5, finish="Walnut", tint="#ffffff", foot="Black metal", solid=True):
    """Side table (radius 0.25, height 0.5) or meeting table (radius 0.55, height 0.74)."""
    with room.lightmap(1.3):
        room.disc(finish, (0, 0, height), radius - .006, tint=tint)
    room.lathe(finish, [(radius - .02, height - .03), (radius, height - .02), (radius, height - .006), (radius - .006, height)], segments=40, tint=tint)
    room.disc(finish, (0, 0, height - .03), radius - .02, down=True, tint=tint)
    room.lathe(foot, [(radius * .62, 0), (radius * .62, .008), (radius * .58, .014), (.05, .022), (.024, .04), (.022, height - .05), (.06, height - .03)], segments=24)
    if solid:
        room.solid((0, 0, height / 2), (radius * 1.8, radius * 1.8, height))


def cabinet(room, x=0.0, width=1.5, height=.78, depth=.42, columns=3, finish="Walnut", tint="#ffffff", drawers=False, solid=True):
    """A low sideboard on short legs, against the wall."""
    lift, wide = .13, width / columns
    with room.at((x, 0, 0)):
        with room.lightmap(1.2):
            room.box(finish, (0, -depth / 2, height - .013), (width + .02, depth + .01, .026), .005, omit="back", tint=tint)
        room.box(finish, (0, -depth / 2, (height - .026 + lift) / 2), (width, depth - .024, height - .026 - lift), .004, omit="back top", grain=0, tint=tint)
        for i in range(columns):
            tall = height - .026 - lift - .02
            with room.at((-width / 2 + (i + .5) * wide, -depth + .014, lift + .01)):
                if drawers:
                    for k in range(3):
                        with room.at((0, 0, k * tall / 3)):
                            front(room, wide - .014, tall / 3 - .006, finish, tint, "bar")
                else:
                    front(room, wide - .014, tall, finish, tint, "knob", side=1 if i % 2 == 0 else -1)
        for sx in (-1, 1):
            for y in (-.05, -depth + .06):
                _taper(room, finish, (sx * (width / 2 - .06), y), lift, .05, .032, tint)
        if solid:
            room.solid((0, -depth / 2, height / 2), (width, depth, height))


# ---- seats ---------------------------------------------------------------------

def chair(room, finish="Walnut", tint="#ffffff", seat="Leather", seat_tint="#4a3a2e", solid=True):
    """A plain wooden chair with a padded seat, 0.46 m high. The sitter faces -y."""
    x, front_y, back_y = .2, -.2, .2
    for sx in (-1, 1):
        _taper(room, finish, (sx * x, front_y), .42, .036, .026, tint, (0, -.01))
        room.bar(finish, (sx * x, back_y + .05, 0), (sx * x, back_y, .44), .032, .036, .004, tint=tint)
        room.bar(finish, (sx * x, back_y, .43), (sx * (x - .012), back_y + .085, .88), .032, .03, .004, tint=tint)
        room.box(finish, (sx * x, 0, .40), (.02, .37, .05), .003, omit="front back", tint=tint)
    for y in (front_y, back_y):
        room.box(finish, (0, y, .40), (.37, .02, .05), .003, omit="left right", tint=tint)
    room.cushion(seat, (0, -.005, .438), (.45, .44, .055), .024, .012, 3, omit="bottom", tint=seat_tint)
    for z, y in ((.62, .235), (.80, .270)):
        with room.at((0, y, z), tilt=-.18):
            room.box(finish, (0, 0, 0), (.37, .016, .10), .005, omit="left right", tint=tint)
    if solid:
        room.solid((0, .02, .45), (.46, .5, .9))


def office_chair(room, fabric="Fabric", tint="#2c2d30", frame="Black metal", solid=True):
    """Five-star base, gas lift, padded seat at 0.47 m, curved back and arms. The sitter faces -y."""
    for i in range(5):
        turn = math.tau * i / 5 + .3
        c, s = math.cos(turn), math.sin(turn)
        room.bar(frame, (c * .03, s * .03, .115), (c * .29, s * .29, .075), .045, .026, .006)
        with room.at((c * .30, s * .30, .032), turn + math.pi / 2):
            for side in (-1, 1):
                with room.at((side * .014, 0, 0), roll=math.pi / 2):
                    room.lathe("Plastic", [(0, -.009), (.026, -.009), (.031, -.004), (.031, .004), (.026, .009), (0, .009)], segments=14, tint="#1b1b1c")
    room.lathe(frame, [(.034, .09), (.034, .22), (.024, .225), (.024, .40), (.05, .405), (.05, .42)], segments=16)
    room.box(frame, (0, .02, .415), (.24, .3, .03), .006)
    room.cushion(fabric, (0, -.01, .455), (.49, .48, .075), .036, .012, 4, tint=tint)
    room.curve(frame, [(0, .14, .41), (0, .27, .42), (0, .305, .52), (0, .29, .72)], .017, 6, segments=8)
    with room.at((0, .245, .80), tilt=-.12):
        _shell(room, fabric, .46, .56, .045, .055, tint)
    for s in (-1, 1):
        room.curve(frame, [(s * .15, .06, .42), (s * .29, .06, .43), (s * .30, .04, .54), (s * .295, .02, .645)], .013, 6, segments=8)
        room.cushion("Plastic", (s * .295, -.02, .665), (.07, .26, .03), .013, .002, 2, tint="#1f1f20")
    if solid:
        room.solid((0, .02, .5), (.62, .62, 1))


def _shell(room, finish, width, height, thick, bend, tint):
    """A curved, rounded back rest centred on the origin, its padded side towards -y."""
    columns, rows = (10, 8) if room.high else (4, 3)

    def point(i, j, side):
        a, b = i / columns * 2 - 1, j / rows * 2 - 1
        round_ = (1 - max(0, abs(b) - .72) ** 2 * 5) * (1 - .10 * max(0, b))
        x, z = a * width / 2 * round_, b * height / 2 * (1 - .06 * a ** 4)
        edge = math.sqrt(max(0, 1 - max(abs(a), abs(b)) ** 6))
        lumbar = -.018 * math.exp(-((b + .35) / .4) ** 2)
        return Vector((x, -bend * a * a + lumbar + side * thick / 2 * edge, z))

    for side in (-1, 1):
        points, normals, faces = [], [], []
        for i in range(columns + 1):
            for j in range(rows + 1):
                points.append(point(i, j, side))
                e = .01
                across = point(min(columns, i + e), j, side) - point(max(0, i - e), j, side)
                up = point(i, min(rows, j + e), side) - point(i, max(0, j - e), side)
                normals.append(across.cross(up) * -side)
        for i in range(columns):
            for j in range(rows):
                k = i * (rows + 1) + j
                faces.append((k, k + rows + 1, k + rows + 2, k + 1))
        room.add(finish, points, faces, normals, tint=tint)


def sofa(room, seats=2, width=None, finish="Leather", tint="#5b3a28", legs="Dark walnut", height=.80, depth=.86, solid=True):
    """seats=1 is an armchair. The seat is 0.44 m high; cushions are separate and swell a little."""
    width = width or (.84 if seats == 1 else .32 + seats * .66)
    arm, low = .15, .14
    inner = width - arm * 2
    room.box(finish, (0, .02, low + .08), (width - .04, depth - .08, .16), .02, tint=tint)
    for s in (-1, 1):
        room.cushion(finish, (s * (width - arm) / 2, 0, low + .22), (arm, depth - .02, .44), .05, .008, 4, omit="bottom", tint=tint)
        for y in (-depth / 2 + .08, depth / 2 - .08):
            _taper(room, legs, (s * (width / 2 - .08), y), low + .01, .045, .028, "#ffffff", (s * .012, .02 if y > 0 else -.02))
    with room.at((0, depth / 2 - .12, 0), tilt=-.10):
        room.cushion(finish, (0, 0, height / 2 + .07), (width - .03, .16, height - .14), .06, .006, 4, omit="bottom", tint=tint)
    wide = inner / seats
    for i in range(seats):
        x = -inner / 2 + (i + .5) * wide
        room.cushion(finish, (x, -.09, .375), (wide - .008, depth - .22, .15), .045, .022, 5, tint=tint)
        with room.at((x, depth / 2 - .255, .62), tilt=-.2):
            room.cushion(finish, (0, 0, 0), (wide - .014, .15, .40), .06, .03, 5, tint=tint)
    if solid:
        room.solid((0, 0, height / 2), (width, depth, height))


def armchair(room, **options):
    sofa(room, seats=1, **options)


def pillow(room, at, size=.42, yaw=0.0, tilt=-.35, finish="Fabric", tint="#8a5a3a"):
    """A loose cushion leaning back against something at +y."""
    with room.at(at, yaw, tilt):
        room.cushion(finish, (0, 0, size / 2), (size, .09, size), .04, .05, 5, tint=tint)


def stool(room, height=.46, radius=.17, finish="Oak", tint="#ffffff", legs="Black metal", solid=True):
    room.lathe(finish, [(radius - .02, height - .034), (radius, height - .026), (radius, height - .008), (radius - .008, height), (0, height)], segments=28, tint=tint)
    for i in range(4):
        turn = math.tau * (i + .5) / 4
        c, s = math.cos(turn), math.sin(turn)
        room.tube(legs, [(c * radius * .7, s * radius * .7, height - .03), (c * radius * 1.12, s * radius * 1.12, 0)], .010, 8)
    ring = [(math.cos(math.tau * i / 16) * radius * .97, math.sin(math.tau * i / 16) * radius * .97, height * .36) for i in range(17)]
    room.tube(legs, ring, .007, 6, caps=False)
    if solid:
        room.solid((0, 0, height / 2), (radius * 2, radius * 2, height))
