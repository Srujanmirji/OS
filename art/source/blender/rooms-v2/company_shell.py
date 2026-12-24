"""The Company's architecture: glazing, the city outside, baffles, linear lights, glass partitions and the pier."""
import math
import random

from architecture import casing, reveal
import company_view as view
from mesh import linear

CITY_AWAY = 34
STEEL = "Black metal"
LAP = .055  # A little less than a post is wide: rails run into their posts, or light shows through the joint.
OFFICE = (1, .89, .74)  # What the linear lights shine: warm white, never yellow.


def city(room):
    """The panorama on a drum as far away as the room's checks allow, so it hardly moves when a visitor walks."""
    turns, rises = view.stops(view.ACROSS, 7.5), view.stops(view.UP, 7)
    points, normals, uvs, faces = [], [], [], []
    for left in turns:
        turn = math.radians(left)
        x, y = -math.sin(turn), math.cos(turn)
        for up in rises:
            points.append((x * CITY_AWAY, y * CITY_AWAY, view.EYE + math.tan(math.radians(up)) * CITY_AWAY))
            normals.append((-x, -y, 0))
            uvs.append((view.share(view.ACROSS, left), view.share(view.UP, up)))
    row = len(rises)
    for i in range(len(turns) - 1):
        for j in range(row - 1):
            k = i * row + j
            faces.append((k, k + 1, k + row + 1, k + row))
    room.add("City", points, faces, normals, uvs)


def glazing(room, left, right, top, panes, light=0.0, dusk=(.5, .56, 1), blinds=(), seed=1):
    """Floor-to-ceiling windows from x = left to right of the current wall: mullions, transom, sill track and ledge.

    `light` is the evening that falls in, in watts per square metre, and `dusk` its colour. `blinds` lists how far each pane's blind is down.
    """
    width, pane = right - left, (right - left) / panes
    middle, y = (left + right) / 2, .075
    options = dict(omit="back")
    with room.lightmap(.6):
        for i in range(panes + 1):
            deep = .15 if i in (0, panes) else .13
            x = min(max(left + i * pane, left + .035), right - .035)
            room.box(STEEL, (x, y, top / 2), (.07, deep, top), .006, omit="top bottom")
        for i in range(panes):
            x = left + (i + .5) * pane
            room.box(STEEL, (x, y, .045), (pane - LAP, .126, .09), .006, omit="left right bottom")
            room.box(STEEL, (x, y, top - .04), (pane - LAP, .126, .08), .006, omit="left right top")
        # The ledge outside hides the street straight below.
        room.box("Stone", (middle, .47, -.06), (width + 1.2, .6, .1), 0, omit="bottom back", tint="#8d8a86")
    room.panel("Glass", middle, .09, width, top - .17, .08)
    rng = random.Random(seed)
    for i, drop in enumerate(blinds):
        if not drop:
            continue
        x, wide = left + (i + .5) * pane, pane - .10
        with room.lightmap(.6):
            room.tube("Enamel", [(x - wide / 2, -.02, top - .05), (x + wide / 2, -.02, top - .05)], .032, 12, tint="#c9c5ba")
            low = top - .05 - drop * rng.uniform(.95, 1.05)
            room.panel("Fabric", x, low, wide, top - .05 - low, -.05, tint="#c3bdaf")
            room.box("Enamel", (x, -.05, low), (wide, .014, .022), .004, tint="#8b877d")
    if light:
        area = (width * .94, top * .92)
        room.area((middle, -.08, top / 2), (middle, -4, top / 2 - 1.3), area, light * width * top, dusk)


def corner_post(room, x, y, top):
    room.box(STEEL, (x, y, top / 2), (.16, .16, top), .008, omit="top bottom")


def baffles(room, xs, y0, y1, bottom, tall=.2, thick=.034, tint="#c6ccd6"):
    """Timber fins under the ceiling. They run towards the windows and draw the eye there."""
    for x in xs:
        room.box("Oak", (x, (y0 + y1) / 2, bottom + tall / 2), (thick, y1 - y0, tall), .003, omit="" if room.high else "top", tint=tint)
    if room.high:
        for y in (y0 + .9, (y0 + y1) / 2, y1 - .9):
            room.box(STEEL, ((xs[0] + xs[-1]) / 2, y, bottom + tall + .012), (xs[-1] - xs[0], .03, .02), 0)


def linear_light(room, x, y0, y1, z, power=60, avatar=False):
    """A slim suspended bar that shines down, with a little light on the ceiling."""
    long, middle = y1 - y0, (y0 + y1) / 2
    room.box(STEEL, (x, middle, z + .035), (.062, long, .07), .004)
    room.box("Office light", (x, middle, z - .008), (.056, long - .012, .016), 0, omit="top")
    for y in (y0 + .25, y1 - .25):
        room.tube(STEEL, [(x, y, z + .07), (x, y, room.size[1])], .004, 5, caps=False)
    room.area((x, middle, z - .02), (x, middle - .001, 0), (.05, long), power, OFFICE, avatar)
    room.area((x, middle, z + .08), (x, middle - .001, 9), (.05, long), power * .14, OFFICE)


def spot_can(room, x, y, power, angle, target=None, **options):
    """A small black lamp that hangs between two baffles, clear of their sides."""
    z = 3.2
    room.lathe(STEEL, [(.036, z), (.045, z), (.045, z + .13), (0, z + .13)], (x, y, 0), segments=14)
    room.disc("Office light", (x, y, z + .004), .036, 14, down=True)
    room.spotlight((x, y, z - .01), target or (x, y, 0), power, angle, .7, OFFICE, .035, **options)


def partition(room, x0, x1, top, posts, door=None):
    """A framed glass wall along x, seen from -y. `posts` are the mullions between the ends; door = (left, right) hangs a leaf there."""
    every = [x0 + .025, *posts, x1 - .025]
    with room.lightmap(.6):
        for x in every:
            room.box(STEEL, (x, 0, top / 2), (.05, .07, top), .004, omit="top bottom")
        for a, b in zip(every, every[1:]):
            is_door = door and a < sum(door) / 2 < b
            wide, middle = b - a - .05, (a + b) / 2
            room.box(STEEL, (middle, 0, top - .03), (wide + .02, .066, .06), .004, omit="left right")
            if is_door:
                leaf(room, middle, wide + .008, top - .055)
            else:
                room.box(STEEL, (middle, 0, .035), (wide + .02, .066, .07), .004, omit="left right bottom")
                room.panel("Glass", middle, .07, wide, top - .13, 0)


def safety_marks(room, x0, x1, z=1.02, pitch=.12):
    """Two rows of small frosted squares, so that nobody walks into the glass."""
    count = int((x1 - x0) / pitch)
    with room.lightmap(.3):
        for i in range(count):
            for row in (0, .07):
                room.panel("Paper", (x0 + x1) / 2 + (i - (count - 1) / 2) * pitch, z + row, .034, .034, -.004, tint="#c9d0cf")


def shadow_gap(room, side, deep=.045):
    """The dark reveal that keeps a plasterboard wall clear of the slab above it."""
    with room.wall(side), room.lightmap(.4):
        room.panel("Painted wood", 0, room.size[1] - deep, room.size[0 if side in ("back", "front") else 2], deep, -.003, tint="#141312")


def cable_tray(room, x0, x1, z, y=-.16):
    """A wire tray along a wall with the desks' cables in it."""
    long, middle = x1 - x0, (x0 + x1) / 2
    for out in (y - .07, y + .07):
        room.box("Steel", (middle, out, z + .025), (long, .006, .05), 0)
    room.box("Steel", (middle, y, z), (long, .14, .006), 0)
    for index, tint in enumerate(("#1d1e20", "#4b5a66", "#1d1e20")):
        at = y - .035 + index * .034
        room.tube("Plastic", [(x0 + .04, at, z + .018), (middle, at + .012, z + .020), (x1 - .04, at, z + .018)], .013, 6, caps=False, tint=tint)
    for i in range(round(long / 1.4) + 1):
        at = x0 + .2 + i * (long - .4) / round(long / 1.4)
        room.box(STEEL, (at, y / 2 - .035, z - .012), (.03, abs(y) + .07, .018), 0, omit="back")


def leaf(room, x, width, top):
    """A framed glass door with a long upright pull."""
    for side in (-1, 1):
        room.box(STEEL, (x + side * (width - .06) / 2, -.004, top / 2), (.06, .045, top - .012), .004)
    for z, tall in ((.09, .16), (top - .05, .08)):
        room.box(STEEL, (x, -.004, z), (width - .10, .041, tall), .004, omit="left right")
    room.panel("Glass", x, .17, width - .12, top - .26, 0)
    at = x - width / 2 + .03
    room.tube("Steel", [(at, -.075, .82), (at, -.075, 1.42)], .013, 10)
    for z in (.9, 1.34):
        room.tube("Steel", [(at, -.02, z), (at, -.075, z)], .009, 8)


def pier(room, width, deep, y):
    """The board-formed core between the windows, with a shadow gap at the floor."""
    height = room.size[1]
    with room.lightmap(1.1):
        room.box("Board-formed concrete", (0, y - deep / 2, height / 2 + .03), (width, deep, height - .06), .012, omit="back top bottom", tint="#cfc9c0")
    room.box(STEEL, (0, y - deep / 2 + .02, .03), (width - .06, deep - .04, .06), 0, omit="back top bottom")


def way_out(room, width, height):
    """Flush double doors in oak with black pulls and a slot of glass in each."""
    reveal(room, 0, 0, width, height, "Painted wood", "#2b2a29", depth=.12, sill=False)
    casing(room, 0, 0, width, height, "Painted wood", "#2b2a29", foot=True, face=.05)
    leaf_wide = width / 2 - .005
    for side in (-1, 1):
        x = side * width / 4
        slot = x + side * .20
        for a, b in ((x - leaf_wide / 2, slot - .07), (slot + .07, x + leaf_wide / 2)):
            room.box("Oak", ((a + b) / 2, .06, height / 2), (b - a, .045, height - .012), .003, omit="back", grain=2, tint="#c9d0da")
        for low, top in ((.006, .5), (height - .3, height - .006)):
            room.box("Oak", (slot, .06, (low + top) / 2), (.14, .045, top - low), .003, omit="back left right", grain=2, tint="#c9d0da")
        room.picture("Monitor", slot, .5, .14, height - .8, .055, cell=(1536 / 1600 + .002, 0, 1, 1))
        pull = side * .07
        room.tube(STEEL, [(pull, -.035, .75), (pull, -.035, 1.45)], .014, 10)
        for z in (.85, 1.35):
            room.tube(STEEL, [(pull, .045, z), (pull, -.035, z)], .010, 8)
    room.box("Steel", (0, .03, .005), (width, .2, .01), .003, omit="bottom")


def carpet_tiles(room, x0, y0, columns, rows, tint=("#838b94", "#7a828b", "#8b939b"), size=.5, seed=2):
    """Half-metre tiles laid with their pile turned, a hand's breadth lighter or darker, inside a steel edge."""
    rng, tile = random.Random(seed), room.tile("Carpet")
    z = .007
    corners, uvs, shades = [], [], []
    for i in range(columns):
        for j in range(rows):
            x, y, turn, shift = x0 + i * size, y0 + j * size, (i + j) % 2, rng.random()
            square = [(x, y, z), (x + size, y, z), (x + size, y + size, z), (x, y + size, z)]
            corners += square
            uvs += [((b if turn else a) / tile + shift, (a if turn else b) / tile) for a, b, _ in square]
            shades += [linear(rng.choice(tint))] * 4
    with room.lightmap(.8):
        # One part, so that the carpet is one lightmap chart: tiles with their own charts show dark light at their joints.
        room.add("Carpet", corners, [tuple(range(k, k + 4)) for k in range(0, len(corners), 4)], uvs=uvs)
        room.groups["Carpet"].tints[-len(shades):] = shades
        x1, y1 = x0 + columns * size, y0 + rows * size
        for at, long in ((((x0 + x1) / 2, y0, z / 2), (x1 - x0 + .02, .012, z + .002)), (((x0 + x1) / 2, y1, z / 2), (x1 - x0 + .02, .012, z + .002)),
                         ((x0, (y0 + y1) / 2, z / 2), (.012, y1 - y0, z + .002)), ((x1, (y0 + y1) / 2, z / 2), (.012, y1 - y0, z + .002))):
            room.box("Black metal", at, long, 0, omit="bottom")
