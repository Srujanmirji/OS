"""Lamps, screens, boards, plants and the small things that make a room lived in.

Lamps add both the drawn fitting and the light it gives. Table-top things stand on z = 0 of the current
frame, so place them with `with room.at((x, y, 0.74), yaw):`.
"""
import math
import random

from mathutils import Vector

from mesh import linear

WARM, SOFT = (1, .62, .31), (1, .74, .48)


# ---- lamps -------------------------------------------------------------------

def desk_lamp(room, power=9, finish="Enamel", tint="#22352f", reach=.30, avatar=False):
    """Jointed desk lamp. The head reaches `reach` metres towards +x and lights the table under it."""
    knee, head = Vector((-.10, 0, .30)), Vector((reach, 0, .43))
    room.lathe(finish, [(.088, 0), (.09, .006), (.086, .018), (.03, .028), (.012, .036), (0, .036)], segments=28, tint=tint)
    # One bar, not a pair of rods: thinner than about 10 mm, metal breaks up into dots a few metres away.
    room.tube("Brass", [(0, 0, .03), knee, head], .0065, 8)
    for joint in ((0, 0, .04), knee, head):
        room.tube(finish, [(joint[0], -.014, joint[2]), (joint[0], .014, joint[2])], .012, 10, tint=tint)
    with room.at(head, roll=.30):
        room.lathe(finish, [(.075, -.10), (.077, -.099), (.066, -.055), (.042, -.018), (.026, .012), (.018, .026), (0, .028)], segments=28, soft=True, tint=tint)
        room.lathe("Enamel", [(0, -.012), (.030, -.014), (.060, -.056), (.075, -.10)], segments=24, tint="#f3ead8")
        room.lathe("Bulb", [(0, -.088), (.018, -.082), (.026, -.066), (.022, -.046), (.012, -.03)], segments=12)
        room.spotlight((0, 0, -.06), (0, 0, -1), power * 3.2, 118, .7, WARM, .025, avatar)
    # The shade's own glow on the wall and ceiling, which a spotlight leaves out.
    room.lamp(tuple(head + Vector((-.03, 0, -.13))), power * .25, WARM, .03)


def floor_lamp(room, height=1.62, power=26, finish="Brass", shade="#ffffff", radius=.21, avatar=False, solid=True):
    """A pole with a lit cloth shade."""
    room.lathe(finish, [(.14, 0), (.142, .008), (.135, .02), (.03, .03), (.012, .05), (.010, height - .3), (.010, height - .05)], segments=28)
    low, top = height - .30, height
    room.lathe("Lamp shade", [(radius, low), (radius * .78, top)], segments=36, tint=shade)
    room.lathe("Lamp shade", [(radius * .77, top), (radius * .985, low)], segments=36, tint=shade)
    for r, z in ((radius, low), (radius * .78, top)):
        room.tube(finish, [(math.cos(math.tau * i / 24) * r, math.sin(math.tau * i / 24) * r, z) for i in range(25)], .003, 5, caps=False)
    room.lathe("Bulb", [(0, low + .06), (.03, low + .08), (.03, low + .12), (.014, low + .16)], segments=12)
    room.lamp((0, 0, low + .14), power, SOFT, .09, avatar)
    if solid:
        room.solid((0, 0, height / 2), (.28, .28, height))


def table_lamp(room, height=.5, power=12, base="Ceramic", tint="#3d4f52", radius=.15):
    """A turned base with a cloth shade, for sideboards and side tables."""
    body = height * .52
    room.lathe(base, [(.05, 0), (.055, .008), (.05, .02), (.085, body * .4), (.075, body * .7), (.022, body), (.014, body + .02)], segments=32, soft=True, tint=tint)
    room.tube("Brass", [(0, 0, body), (0, 0, height - .05)], .006, 8)
    room.lathe("Lamp shade", [(radius, height * .56), (radius * .72, height)], segments=32)
    room.lathe("Lamp shade", [(radius * .71, height), (radius * .985, height * .56)], segments=32)
    room.lamp((0, 0, height * .76), power, SOFT, .06)


def pendant(room, drop=1.2, power=45, finish="Enamel", tint="#1f2a28", radius=.19, avatar=False, key=False):
    """A metal dome on a cord. Call it at the ceiling: the lamp hangs `drop` below z = 0. key: see Room.spotlight."""
    room.lathe("Brass", [(.045, -.03), (.05, -.022), (.05, 0)], segments=20)
    room.tube("Plastic", [(0, 0, -.02), (0, 0, -drop + .2)], .004, 6, tint="#171514")
    with room.at((0, 0, -drop)):
        r = radius
        room.lathe("Brass", [(.024, .14), (.024, .2), (.012, .215), (0, .215)], segments=16)
        room.lathe(finish, [(r, 0), (r + .003, .004), (r * .97, .03), (r * .80, .085), (r * .48, .125), (.024, .145)], segments=36, soft=True, tint=tint)
        room.lathe("Enamel", [(.02, .13), (r * .46, .118), (r * .78, .078), (r * .95, .026), (r, 0)], segments=36, tint="#efe5d2")
        room.lathe("Bulb", [(0, .022), (.026, .03), (.034, .055), (.024, .085), (.014, .10)], segments=14)
        room.spotlight((0, 0, .05), (0, 0, -1), power * 2.4, 128, .8, WARM, .05, avatar, key)
        room.lamp((0, 0, -.03), power * .22, WARM, .06)


def globe(room, drop=.8, power=30, radius=.13, avatar=False):
    """A frosted glass ball on a brass stem: the old school lamp. Called at the ceiling, like pendant()."""
    room.lathe("Brass", [(.055, -.028), (.06, -.02), (.06, 0)], segments=20)
    room.tube("Brass", [(0, 0, -.02), (0, 0, -drop + radius)], .008, 8)
    with room.at((0, 0, -drop)):
        room.lathe("Brass", [(radius * .45, radius * .88), (radius * .47, radius * 1.05), (.012, radius * 1.2)], segments=20)
        steps = 12 if room.high else 7
        arc = [(math.sin(math.pi * i / steps * .86) * radius, -math.cos(math.pi * i / steps * .86) * radius) for i in range(steps + 1)]
        room.lathe("Lamp shade", arc, segments=28)
        room.lamp((0, 0, 0), power, SOFT, radius, avatar)


def picture_light(room, x, z, width=.5, power=11, reach=.2, target=.62):
    """A brass picture light on the wall at height z. It lights the board from its top edge to `target` metres below and past."""
    room.box("Brass", (x, -.008, z), (.07, .016, .05), .004, omit="back")
    room.curve("Brass", [(x, -.01, z), (x, -reach * .55, z + .05), (x, -reach, z + .035)], .006, 6, segments=8)
    with room.at((x, -reach, z + .02)):
        l = width / 2
        arc = [(math.cos(a) * .024, math.sin(a) * .024) for a in (math.radians(v) for v in range(-10, 191, 25))]
        points = [(sx * l, y, h) for sx in (-1, 1) for y, h in arc]
        n = len(arc)
        room.add("Brass", points, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], [(0, y, h) for _ in range(2) for y, h in arc])
        room.add("Enamel", points, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)], [(0, -y, -h) for _ in range(2) for y, h in arc], tint="#f3ead8")
        for s in (-1, 1):
            room.add("Brass", [(s * l, y, h) for y, h in arc], [tuple(range(n))], [(s, 0, 0)] * n)
        room.box("Bulb", (0, 0, .004), (width - .03, .014, .010))
    # Spread along the tube, or the board would show one round spot.
    count = max(1, round(width / .25))
    for i in range(count):
        at = x + (i + .5 - count / 2) * width / count
        room.spotlight((at, -reach, z + .012), (at, 0, z - target), power * 3 / count, 130, 1, SOFT, .03)


def downlight(room, x, y, power=30, angle=75, color=SOFT, avatar=False, key=False, target=None):
    """Recessed lamp in the ceiling (called in room coordinates). `target` aims it at a wall."""
    z = room.size[1]
    with room.at((x, y, z)):
        room.lathe("Enamel", [(.036, -.001), (.048, -.006), (.056, -.004), (.058, 0)], segments=24, tint="#e9e4da")
        room.disc("Bulb", (0, 0, -.002), .036, 20, down=True)
    room.spotlight((x, y, z - .02), target or (x, y, 0), power * 2, angle, .7, color, .035, avatar, key)


def strip(room, start, end, power=20, color=SOFT, down=True, width=.02):
    """A slim LED line between two points, under a shelf or along a cove. The drawn strip glows."""
    start, end = Vector(start), Vector(end)
    middle, length = (start + end) / 2, (end - start).length
    room.bar("Bulb", start, end, width, .006)
    aim = middle + Vector((0, -.001, -1 if down else 1))
    room.area(tuple(middle + Vector((0, 0, -.01 if down else .01))), tuple(aim), (length, width) if abs(end.x - start.x) > abs(end.y - start.y) else (width, length), power, color)


# ---- boards and screens ---------------------------------------------------------

def framed_panel(room, name, x, z, width, height, frame="Dark walnut", tint="#ffffff", bar=.045, depth=.035, mount=None, paint="#e4d8c2", finish="Print"):
    """A board the game paints, in a real frame on the wall. x is its centre, z the bottom of the picture.

    `name` is the key of `prints` in RoomShell. `paint` is the picture's average colour.
    `mount` adds a card border of that colour, 60 mm wide, inside the frame.
    """
    edge = .06 if mount else 0
    if mount:
        room.panel("Paper", x, z - edge, width + edge * 2, height + edge * 2, -.008, tint=mount)
    if name:
        room.print(name, finish, x, z, width, height, -.011, tint=linear(paint))
    w, h, middle = width + edge * 2, height + edge * 2, z + height / 2
    for s in (-1, 1):
        room.box(frame, (x + s * (w + bar) / 2, -depth / 2, middle), (bar, depth, h + bar * 2), .005, omit="back", tint=tint)
        room.box(frame, (x, -depth / 2 + .001, middle + s * (h + bar) / 2), (w, depth - .002, bar), .005, omit="back left right", tint=tint)


def monitor(room, name=None, width=.61, height=.35, paint="#22303c", stand=True):
    """A desk monitor. With a name the game paints it; without one it is switched off."""
    lift = .12 if stand else 0
    if stand:
        room.box("Black metal", (0, .04, .006), (.24, .18, .012), .005)
        room.box("Black metal", (0, .055, .15), (.05, .018, .28), .004)
    with room.at((0, 0, lift + .01), tilt=-.06 if stand else 0):
        room.box("Plastic", (0, .012, height / 2 + .008), (width + .02, .026, height + .024), .005, tint="#1a1a1c")
        if name:
            room.print(name, "Screen", 0, .012, width, height, -.0016, tint=linear(paint))
            room.area((0, -.02, height / 2), (0, -1, height / 2 - .1), (width, height), 1.6, linear(paint))
        else:
            room.panel("Ceramic", 0, .012, width, height, -.0016, tint="#0c0d10")


def wall_screen(room, name, x, z, width=1.6, height=.9, paint="#22303c", power=10):
    """A flat display on a wall bracket, with a thin bezel."""
    room.box("Plastic", (x, -.03, z + height / 2), (width + .024, .045, height + .024), .005, omit="back", tint="#161618")
    room.print(name, "Screen", x, z, width, height, -.0535, tint=linear(paint))
    room.area((x, -.08, z + height / 2), (x, -2, z + height / 2 - .3), (width, height), power, linear(paint))


def keyboard(room, tint="#2a2a2c", keys="#3b3b3e"):
    room.box("Plastic", (0, 0, .008), (.44, .135, .016), .004, omit="bottom", tint=tint)
    if not room.high:
        return
    for row in range(5):
        x = -.21
        for width in ((.030,) * 14, (.044, *(.030,) * 11, .046), (.052, *(.030,) * 10, .068), (.066, *(.030,) * 9, .084), (.04, .04, .04, .176, .04, .04, .044))[row]:
            room.box("Plastic", (x + width / 2, .05 - row * .025, .019), (width - .004, .021, .007), 0, omit="bottom", tint=keys)
            x += width


def mouse(room, tint="#2a2a2c"):
    room.cushion("Plastic", (0, 0, .015), (.06, .105, .034), .016, .004, 3, omit="bottom", tint=tint)


def laptop(room, name=None, paint="#22303c", tint="#8d8f92"):
    """Open towards -y. 0.32 m wide."""
    room.box("Enamel", (0, 0, .009), (.32, .225, .016), .005, omit="bottom", tint=tint)
    room.quad("Plastic", (-.135, -.02, .0178), (.135, -.02, .0178), (.135, .09, .0178), (-.135, .09, .0178), tint="#1b1b1d")
    room.quad("Plastic", (-.05, -.10, .0178), (.05, -.10, .0178), (.05, -.04, .0178), (-.05, -.04, .0178), tint="#6f7174")
    with room.at((0, .112, .016), tilt=-.30):
        room.box("Enamel", (0, .004, .108), (.32, .008, .212), .003, tint=tint)
        if name:
            room.print(name, "Screen", 0, .012, .302, .19, -.0008, tint=linear(paint))
        else:
            room.panel("Ceramic", 0, .012, .302, .19, -.0008, tint="#0c0d10")


# ---- plants --------------------------------------------------------------------

def plant(room, height=1.5, kind="rubber", pot="Ceramic", pot_tint="#b9ab96", radius=.17, seed=1, solid=True):
    """kind "rubber" has broad glossy leaves on upright stems; "palm" has arching fronds. Under 0.6 m it suits a shelf."""
    rng, rim = random.Random(seed), radius * 1.9
    if height < .7:
        radius, rim = min(radius, height * .22), min(radius, height * .22) * 1.7
    room.lathe(pot, [(radius * .72, 0), (radius * .76, .01), (radius * .98, rim * .85), (radius, rim), (radius * .93, rim), (radius * .9, rim * .86)], segments=32, tint=pot_tint)
    room.disc("Carpet", (0, 0, rim * .87), radius * .91, 20, tint="#3a2c21")
    with room.lightmap(.5):
        (_palm if kind == "palm" else _rubber)(room, height, rim, radius, rng)
    if solid and height > .7:
        room.solid((0, 0, height / 2), (radius * 2, radius * 2, height))


def _rubber(room, height, rim, radius, rng):
    count = 3 if height > .7 else 2
    for stem in range(count):
        turn = math.tau * stem / count + rng.uniform(-.4, .4)
        tall = (height - rim) * rng.uniform(.72, 1)
        out = Vector((math.cos(turn), math.sin(turn), 0))
        path = [out * radius * .25 + Vector((0, 0, rim * .8)), out * radius * .5 + Vector((0, 0, rim + tall * .45)), out * radius * 1.05 + Vector((0, 0, rim + tall))]
        room.curve("Dark walnut", path, .008 if height > .7 else .004, 4, segments=6)
        leaves = max(5, round(tall / .085)) if height > .7 else 7
        for i in range(leaves):
            t = .22 + .78 * i / (leaves - 1)
            base = path[0].lerp(path[1], t * 2) if t < .5 else path[1].lerp(path[2], t * 2 - 1)
            size = (.25 if height > .7 else height * .32) * rng.uniform(.8, 1.1) * (1 - .35 * max(0, t - .75) * 4)
            leaf(room, base, turn + i * 2.4 + rng.uniform(-.3, .3), .15 + .75 * t + rng.uniform(-.15, .15), size, size * .46, .35, rng)


def _palm(room, height, rim, radius, rng):
    fronds = 9 if height > .7 else 6
    for i in range(fronds):
        turn, rise = i * 2.4 + rng.uniform(-.2, .2), rng.uniform(.62, 1)
        out = Vector((math.cos(turn), math.sin(turn), 0))
        reach = (height - rim) * (1.15 - rise) * 1.1 + radius
        top = Vector((0, 0, rim + (height - rim) * rise))
        path = [Vector((0, 0, rim * .8)) + out * radius * .15, Vector((0, 0, rim * .5)) + top * .62 + out * reach * .30, top + out * reach * .75, top * .94 + out * reach * 1.25]
        room.curve("Leaf", path, [.004] * (3 * (5 if room.high else 2) + 1), 5, segments=4, caps=False)
        count = 15 if room.high else 8
        for k in range(count):
            t = .38 + .62 * k / (count - 1)
            base = _bezier(path, t)
            ahead = (_bezier(path, min(1, t + .03)) - _bezier(path, t - .03)).normalized()
            size = (height * .20) * math.sin(math.pi * (.18 + .72 * (1 - (t - .38) / .62))) + .04
            for side in (-1, 1):
                yaw = math.atan2(ahead.y, ahead.x) + side * .85
                leaf(room, base, yaw, .12 + ahead.z * .5, size, size * .13, .55, rng, cell=1)


def _bezier(path, t):
    """Point on the same Catmull-Rom curve that curve() draws."""
    padded = [path[0] * 2 - path[1], *path, path[-1] * 2 - path[-2]]
    at = min(len(path) - 1 - 1e-6, max(0, t * (len(path) - 1)))
    i, f = int(at), at - int(at)
    a, b, c, d = padded[i:i + 4]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def leaf(room, base, yaw, rise, length, width, droop, rng, cell=0):
    """One bent blade from `base`, pointing along yaw and up by `rise` radians. cell 0 is broad, 1 is a long blade."""
    rows, columns = (5, 2) if room.high and cell == 0 else (3, 2) if cell == 0 else (3, 1) if room.high else (2, 1)
    ahead = Vector((math.cos(yaw), math.sin(yaw), 0))
    side = Vector((-ahead.y, ahead.x, 0))
    roll, fold = rng.uniform(-.25, .25), .22
    points, uvs, faces, normals = [], [], [], []
    place, angle = Vector(base), rise
    for i in range(rows + 1):
        t = i / rows
        up = Vector((0, 0, 1)) * math.cos(angle) - ahead * math.sin(angle)
        half = width / 2 * max(.05, math.sin(math.pi * min(1, .06 + t * .94)) ** .75 * (1.12 - .35 * t))
        for j in range(columns + 1):
            a = j / columns * 2 - 1
            lean = side * math.cos(roll) + up * math.sin(roll)
            points.append(place + lean * a * half + up * abs(a) * half * fold)
            normals.append(up - side * a * fold)
            uvs.append(((cell + .5 + a * .5 * (half / (width / 2 * 1.12) if columns > 1 else 1) * .96) / 2, .01 + t * .98))
        place = place + (ahead * math.cos(angle) + Vector((0, 0, 1)) * math.sin(angle)) * length / rows
        angle -= droop * 2 / rows * (.4 + t)
    for i in range(rows):
        for j in range(columns):
            k = i * (columns + 1) + j
            faces.append((k, k + 1, k + columns + 2, k + columns + 1))
    shade = rng.uniform(.8, 1.1)
    room.add("Leaf", points, faces, normals, uvs, tint=(shade, shade, shade * .95))


# ---- soft things and clutter ------------------------------------------------------

def rug(room, width=2, length=3, tint="#ffffff", finish="Rug"):
    """The worn wool rug, or a plain one with finish="Carpet". Its pattern runs along y."""
    x, y, z = width / 2, length / 2, .011
    corners = [(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    with room.lightmap(1.3):
        room.quad(finish, *corners, tint=tint, **({"uvs": [(0, 0), (1, 0), (1, 1), (0, 1)]} if finish == "Rug" else {}))
    for a, b in zip(corners, corners[1:] + corners[:1]):
        out = Vector((a[1] + b[1], -a[0] - b[0], 0))
        foot = [Vector((*p[:2], 0)) * 1.003 for p in (a, b)]
        room.quad("Carpet", foot[0], foot[1], b, a, tint="#4a3a30" if finish == "Rug" else tint)


def curtain(room, x, z, width, height, folds=7, deep=.05, finish="Fabric", tint="#4b5560"):
    """Hanging cloth in soft folds, 0.1 m off the wall. Draw one narrow piece on each side of a window."""
    steps, rows = folds * (6 if room.high else 3), 4 if room.high else 1
    points, normals, faces, uvs, tile = [], [], [], [], room.tile(finish)
    for i in range(steps + 1):
        phase = i / steps * folds * math.tau
        for j in range(rows + 1):
            t = j / rows
            sway = deep * (.75 + .25 * (1 - t)) * (1 + .2 * math.sin(i * .37))
            points.append((x - width / 2 + width * i / steps, -.1 + math.sin(phase) * sway, z + height * t))
            normals.append((-math.cos(phase) * sway * folds * math.tau / width, 1, 0))
            uvs.append((width * 1.6 * i / steps / tile, height * t / tile))
    for i in range(steps):
        for j in range(rows):
            k = i * (rows + 1) + j
            faces.append((k, k + rows + 1, k + rows + 2, k + 1))
    normals = [(-a, -b, c) for a, b, c in normals]
    room.add(finish, points, faces, normals, uvs, tint=tint)


def mug(room, tint="#d8d0c0", handle=0.0, inside="#2a1a10"):
    room.lathe("Ceramic", [(.030, 0), (.036, .004), (.040, .02), (.041, .09), (.0385, .092), (.037, .088), (.036, .07)], segments=24, tint=tint)
    room.disc("Ceramic", (0, 0, .07), .0362, 18, tint=inside)
    with room.at(yaw=handle):
        room.curve("Ceramic", [(.038, 0, .075), (.062, 0, .078), (.070, 0, .05), (.058, 0, .022), (.038, 0, .02)], .0052, 4, segments=6, tint=tint)


def papers(room, count=3, size=(.21, .297), tint="#efe8da", seed=1):
    """Loose sheets, not quite square to each other."""
    rng = random.Random(seed)
    for i in range(count):
        with room.at((rng.uniform(-.02, .02), rng.uniform(-.02, .02), .0015 * i), rng.uniform(-.16, .16)):
            room.box("Paper", (0, 0, .001), (*size, .0014), omit="bottom", tint=tint)


def notebook(room, tint="#7a3f2c", size=(.15, .21), thick=.016):
    room.box("Leather", (0, 0, thick / 2), (*size, thick), .003, omit="bottom", tint=tint)
    room.box("Paper", (.0015, 0, thick / 2), (size[0], size[1] - .008, thick - .006), omit="bottom top left", tint="#e6dcc6")


def pen_pot(room, tint="#2c3a3c", seed=1):
    rng = random.Random(seed)
    room.lathe("Ceramic", [(.036, 0), (.038, .004), (.038, .096), (.034, .098), (.034, .02)], segments=20, tint=tint)
    for i in range(5):
        turn, lean = i * 2.4, rng.uniform(.012, .026)
        a = Vector((math.cos(turn), math.sin(turn), 0))
        room.tube("Plastic", [a * -.012 + Vector((0, 0, .02)), a * lean + Vector((0, 0, rng.uniform(.13, .17)))], .0036, 6,
                  tint=rng.choice(("#1d2b3f", "#8d6a34", "#7a2f22", "#2b2b2b", "#c9b98f")))


def vase(room, height=.24, tint="#4c5a57"):
    h = height
    room.lathe("Ceramic", [(h * .20, 0), (h * .22, .006), (h * .34, h * .35), (h * .30, h * .62), (h * .13, h * .85), (h * .16, h), (h * .135, h), (h * .11, h * .86), (h * .2, h * .6)], segments=32, soft=True, tint=tint)


def carton(room, width=.32, depth=.24, height=.2, tint="#b08a5c"):
    """A plain cardboard box with a taped lid."""
    room.box("Paper", (0, 0, height / 2), (width, depth, height), .003, omit="bottom", tint=tint)
    room.box("Paper", (0, 0, height + .0006), (width + .001, .048, .0012), omit="bottom", tint="#cdb78e")


def cable(room, points, radius=.0035, tint="#171615"):
    """A loose lead through the given points. Let it sag and curl; straight cables look drawn on."""
    with room.lightmap(.4):
        room.curve("Plastic", points, radius, 5, segments=5, tint=tint)


def wall_clock(room, x, z, radius=.16, tint="#f1ead9"):
    """Hands at ten past ten. No numerals and no maker's name."""
    with room.at((x, -.001, z), tilt=math.pi / 2):
        room.lathe("Black metal", [(radius, 0), (radius + .008, .006), (radius + .008, .034), (radius - .004, .036), (radius - .006, .024)], segments=36)
        room.disc("Paper", (0, 0, .022), radius - .004, 36, tint=tint)
        for hour in range(12):
            turn = math.tau * hour / 12
            with room.at(yaw=turn):
                room.box("Plastic", (0, radius * .84, .0232), (.004, radius * (.12 if hour % 3 else .18), .001), omit="bottom", tint="#22201e")
        for turn, long, wide in ((math.radians(55), .5, .009), (math.radians(-60), .76, .006)):
            with room.at(yaw=turn):
                room.box("Plastic", (0, radius * long / 2 - .01, .0245), (wide, radius * long, .0015), omit="bottom", tint="#22201e")
