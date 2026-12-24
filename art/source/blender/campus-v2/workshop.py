"""Workshop: a brick maker studio under a folded corten sawtooth roof.

Three north lights face the building's right-hand side (north on the campus). Their glass
turns the front corner, so each tooth reads from the plaza as a lit wedge. Brick bays sit
0.15 m back between piers; everything lower than 2.4 m stays within 0.12 m of the footprint.
"""
from contextlib import contextmanager
import math

from mathutils import Vector

from architecture import Module
from mesh import newell

WIDTH, DEPTH = 12.0, 10.0
RECESS = 0.15               # brick bays stand this far behind the piers
BRICK_TOP = 4.45            # underside of the steel ring beam
BEAM_TOP = 4.75
OVER = 0.14                 # the corten roof oversails the brick
EAVES, RIDGE = 5.30, 7.45
TOOTH = (WIDTH + OVER * 2) / 3
LIGHT_SILL = 5.62           # bottom of the north-light glass
CORNER = 1.45               # how far that glass returns along the front
STEEL, GALV = "Blackened steel", "Brushed steel"
# Colours of the boxes, tools and samples on the shelves inside.
STOCK = ((0.50, 0.19, 0.11), (0.80, 0.62, 0.38), (0.20, 0.32, 0.38), (0.88, 0.80, 0.68), (0.35, 0.33, 0.30))
VIEWS = {"left": ("left", (-13.5, -17, 4.2), (-0.5, -2, 3.0), 38), "back": ("back", (15, 15, 6.5), (0, 1, 3.0), 38),
         "door": ("door", (-3.9, -9.6, 1.65), (-2.4, -5, 2.0), 28), "street": ("street", (5.5, -14, 1.9), (-0.6, -5, 3.3), 30),
         "roof": ("roof", (10, -15, 10), (0, -1, 5.2), 45), "side": ("side", (13.5, -8.5, 1.7), (5, -0.5, 2.9), 32), "yard": ("yard", (-12, 9, 1.7), (-3, 2, 3.0), 28), "window": ("window", (4.6, -8.6, 1.65), (3.2, -5, 2.0), 28)}


def build(kit):
    m = kit.module("Workshop")
    # Brick in quads of 1.2 m or less, so baked shading has somewhere to land.
    m._cuts = lambda values: Module._cuts(values, 1.2)
    front(m)
    right_side(m)
    left_side(m)
    back(m)
    ring_beam(m)
    for index in range(3):
        tooth(m, -WIDTH / 2 - OVER + TOOTH * index, index)
    hoist(m)
    m.sign_and_door("Workshop", DEPTH)
    weather(m)
    return kit.finish(m)


# ---- shared helpers ----

def poly(m, finish, points, toward, **options):
    """Flat polygon facing `toward`, whatever order its corners are given in."""
    points = [Vector(p) for p in points]
    normal = newell(points)
    normal = normal if normal.dot(Vector(toward)) > 0 else -normal
    m.add(finish, points, [tuple(range(len(points)))], [normal] * len(points), **options)


def swatch(m, shade, points, toward):
    """Plain interior surface at a given brightness: one shade, or one per corner."""
    warm = lambda s: (s, s * 0.94, s * 0.86)
    poly(m, "Rooms", points, toward, uvs=[m._room_uv(1, "blind", 0.5, 0.5)] * len(points),
         tint=[warm(s) for s in shade] if isinstance(shade, (list, tuple)) else warm(shade))


def prop(m, at, size, color, light=1.0):
    """Interior object. Rooms are unlit, so its faces carry their own shading."""
    for side, level in (("front", 0.55), ("top", 1.0), ("left", 0.4), ("right", 0.4)):
        m.box("Rooms", at, size, omit=" ".join(s for s in ("left", "right", "front", "back", "top", "bottom") if s != side),
              uvs=[m._room_uv(1, "blind", 0.5, 0.5)] * 4, tint=tuple(c * level * light for c in color))


def bricks(m, x0, x1, z, height=0.225, out=0.012):
    """Soldier course: bricks on end, each one its own brick from the texture. Low keeps a turned strip."""
    count = round((x1 - x0) / 0.075)
    pitch = (x1 - x0) / count

    def detailed():
        for index in range(count):
            row, column = m.rng.randrange(1, 23), m.rng.randrange(7)
            u, v = (column + 0.5 * (row % 2)) / 8, row / 24
            a, b = x0 + pitch * index, x0 + pitch * (index + 1)
            m.quad("Brick", (a, -out, z), (b, -out, z), (b, -out, z + height), (a, -out, z + height),
                   uvs=[(u, v + 1 / 24), (u, v), (u + 1 / 8, v), (u + 1 / 8, v + 1 / 24)])
    m.lod(detailed, lambda: m.panel("Brick", (x0 + x1) / 2, z, x1 - x0, height, -out, turn=True))
    m.quad("Brick", (x0, 0, z), (x1, 0, z), (x1, -out, z), (x0, -out, z))


def elevation(m, piers, openings, plinth_gaps=()):
    """Brick wall of piers and recessed bays under a corbelled header. openings: {bay index: [opening, ...]}."""
    top = 4.05
    for a, b in piers:
        m.wall("Brick", a, b, 0, top)
    m.wall("Brick", piers[0][0], piers[-1][1], top, BRICK_TOP)
    for index, ((_, left), (right, _)) in enumerate(zip(piers, piers[1:])):
        holes = openings.get(index)
        if holes is None:
            continue
        for x, inward in ((left, 1), (right, -1)):
            poly(m, "Brick", [(x, 0, 0), (x, RECESS, 0), (x, RECESS, top), (x, 0, top)], (inward, 0, 0))
        poly(m, "Brick", [(left, 0, top), (right, 0, top), (right, RECESS, top), (left, RECESS, top)], (0, 0, -1))
        with m.at((0, RECESS, 0)):
            m.wall("Brick", left, right, 0, top, holes, 0.25)
        with m.high():
            teeth = round((right - left) / 0.225)
            for tooth_index in range(teeth):
                x = left + (right - left) * (tooth_index + 0.5) / teeth
                m.box("Brick", (x, RECESS / 2 + 0.02, top - 0.0375), (0.11, RECESS - 0.04, 0.075), omit="back top")
    # Granite plinth, following every pier and stopping at doors.
    path, runs = [], []
    for index, (a, b) in enumerate(piers):
        path += [(a, 0, 0), (b, 0, 0)]
        if index == len(piers) - 1:
            break
        gaps = [gap for gap in plinth_gaps if gap[0] == index]
        if openings.get(index) is None:
            runs.append(path)
            path = []
            continue
        path.append((b, RECESS, 0))
        for _, start, stop in gaps:
            if start > b + 0.02:
                path.append((start, RECESS, 0))
            runs.append(path)
            path = [(stop, RECESS, 0)] if stop < piers[index + 1][0] - 0.02 else []
        path.append((piers[index + 1][0], RECESS, 0))
    for run in runs + [path]:
        m.extrude("Granite", ((0.055, 0), (0.055, 0.40), (0.035, 0.435), (0, 0.45)), run)


@contextmanager
def bay(m):
    """Work on the recessed brick plane."""
    with m.at((0, RECESS, 0)):
        yield


def steel_window(m, opening, columns, transoms, heavy=(), **room):
    """Factory window: slim bars, heavier posts at `heavy`, steel lintel, soldier course and a granite sill."""
    x, z, width, height = opening
    m.window(opening, 0.25, columns, transoms, frame=0.05, mullion=0.026, sill=None, **room)
    for share in heavy:
        m.box(STEEL, (x - width / 2 + width * share, 0.20, z + height / 2), (0.06, 0.10, height), omit="back top bottom")
    m.box("Granite", (x, 0.075, z - 0.04), (width + 0.18, 0.25, 0.10), 0.012, "back")
    lintel(m, x, z + height, width)


def lintel(m, x, z, width):
    """Exposed steel channel with bolt heads, under a soldier course."""
    span = width + 0.36
    m.box(STEEL, (x, -0.005, z + 0.015), (span, 0.05, 0.03), omit="back")
    m.box(STEEL, (x, -0.005, z + 0.165), (span, 0.05, 0.03), omit="back")
    m.panel(STEEL, x, z + 0.03, span, 0.12, -0.004)
    with m.high():
        for index in range(round(span / 0.45) + 1):
            spot = x - span / 2 + 0.09 + (span - 0.18) * index / round(span / 0.45)
            m.box(STEEL, (spot, -0.012, z + 0.09), (0.034, 0.022, 0.034), 0.006, "back")
    bricks(m, x - span / 2, x + span / 2, z + 0.18)


def gooseneck(m, x, z, reach=0.62):
    """Barn lamp on a bent arm. The lens is 0.2 m below the fixing."""
    m.box(STEEL, (x, -0.015, z), (0.11, 0.03, 0.15), 0.008, "back")
    path = [(x, -0.02, z), (x, -reach * 0.35, z + 0.03), (x, -reach * 0.72, z + 0.13), (x, -reach * 0.93, z + 0.10), (x, -reach, z - 0.02)]
    m.tube(STEEL, path, 0.014, 6, caps=False)
    m.lathe(STEEL, ((0.185, 0), (0.175, 0.03), (0.11, 0.10), (0.05, 0.125), (0.042, 0.20), (0, 0.205)), (x, -reach, z - 0.2), 16)
    ring = [(x + math.cos(t * math.tau / 12) * 0.12, -reach + math.sin(t * math.tau / 12) * 0.12, z - 0.193) for t in range(12)]
    m.add("Amber light", ring, [tuple(range(12))], [(0, 0, -1)] * 12)
    rim = [(x + math.cos(t * math.tau / 12) * 0.183, -reach + math.sin(t * math.tau / 12) * 0.183, z - 0.198) for t in range(12)]
    m.add(STEEL, ring + rim, [(i, (i + 1) % 12, 12 + (i + 1) % 12, 12 + i) for i in range(12)], [(0, 0, -1)] * 24)


def pier_light(m, x, z=2.72, width=0.43):
    """Up-and-down light on a brick pier. Its glow is as narrow as the pier, so none of it hangs in the air."""
    m.tube(STEEL, [(x, -0.075, z - 0.15), (x, -0.075, z + 0.15)], 0.05, 14, caps=False)
    m.box(STEEL, (x, -0.015, z), (0.07, 0.03, 0.12), omit="back")
    for end, sign in ((z + 0.14, 1), (z - 0.14, -1)):
        ring = [(x + math.cos(t * math.tau / 10) * 0.041, -0.075 + math.sin(t * math.tau / 10) * 0.041, end) for t in range(10)]
        m.add("Amber light", ring, [tuple(range(10))], [(0, 0, sign)] * 10)
        m.wash(x, z + sign * 0.10, width, 1.45, up=sign > 0, strength=0.9)


def rain_pipe(m, x, z_top, y_top):
    """Rainwater pipe: from the gutter, around the ring beam and down the brick bay."""
    y = RECESS - 0.10
    m.tube(STEEL, [(x, y_top, z_top), (x, y_top, BEAM_TOP - 0.12), (x, y_top, BRICK_TOP - 0.02), (x, y, BRICK_TOP - 0.42),
                   (x, y, 0.30), (x, y - 0.07, 0.14)], 0.048, 10)
    with m.high():
        for z in (0.9, 2.4, 3.7):
            m.box(STEEL, (x, y + 0.025, z), (0.17, 0.15, 0.04), 0.004)


# ---- the four elevations ----

def front(m):
    piers = [(-6, -5.55), (-1.85, -1.3), (1.3, 1.85), (5.55, 6)]
    door, window = (-3.7, 0, 3.5, 3.1), (3.7, 0.9, 3.0, 2.2)
    with m.face("front", WIDTH, DEPTH):
        elevation(m, piers, {0: [door], 2: [window]}, [(0, -5.45, -1.95)])
        with bay(m):
            workshop_door(m, door)
            steel_window(m, window, 6, (0.25, 0.5, 0.75), (1 / 3, 2 / 3), kind="late shift", lit=True, blind=0, drop=0.9, margin=0.36, depth=3.45, rise=0.5, props=False)
            studio_props(m, window)
            front_lining(m, 3.7, 1.86, 3.6, 0.285)
            front_lining(m, -3.7, 1.87, 3.85, 0.245)
            workshop_props(m, door)
        entrance(m)
        for x in (-4.75, -2.65, 2.75, 4.65):
            gooseneck(m, x, 4.25)
            m.wash(x, 4.05, 1.75, 0.85, up=False, y=RECESS - 0.02)
        for x in (-5.775, 5.775):
            pier_light(m, x)
        small_fittings(m)
        for x, radius in ((-3.7, 2.4), (3.7, 2.1), (0, 1.7)):
            m.pool(x, -radius * 0.62, radius, 0.012, 0.42)
        m.lamp((-3.7, -1.0, 3.4), 170)
        m.lamp((3.7, -1.0, 3.4), 170)
        m.lamp((0, 0.35, 2.5), 60)


def workshop_door(m, opening):
    """Four glazed steel leaves on a top track, in two folding pairs."""
    x, z, width, height = opening
    left, y = x - width / 2, 0.17
    lintel(m, x, height, width)
    m.box(STEEL, (x, y + 0.02, height - 0.06), (width, 0.16, 0.12), omit="back left right top")
    for side in (-1, 1):
        m.box(STEEL, (x + side * (width / 2 - 0.03), y + 0.02, height / 2), (0.06, 0.16, height), omit="back top bottom")
    m.box("Granite", (x, 0.05, 0.012), (width, 0.4, 0.024), omit="bottom back left right")
    with m.high():
        m.box(GALV, (x, y, 0.027), (width - 0.12, 0.05, 0.012), omit="bottom left right")
    leaf = (width - 0.12) / 4
    for index in range(4):
        centre = left + 0.06 + leaf * (index + 0.5)
        low, tall, wide = 0.035, height - 0.16, leaf - 0.014
        stile, kick = 0.055, 0.62
        for side in (-1, 1):
            m.box(STEEL, (centre + side * (wide - stile) / 2, y, low + tall / 2), (stile, 0.055, tall), 0.006, "back top bottom")
        for bottom, deep in ((0, 0.09), (kick - 0.03, 0.06), (tall - 0.07, 0.07)):
            m.box(STEEL, (centre, y, low + bottom + deep / 2), (wide - stile * 2, 0.05, deep), omit="back left right")
        # Pressed kick panel with a raised diagonal brace.
        m.panel(STEEL, centre, low + 0.09, wide - stile * 2, kick - 0.12, y + 0.012)
        with m.high():
            half, slope = wide / 2 - stile, 1 if index % 2 else -1
            m.bar(STEEL, (centre - half * slope, y + 0.004, low + 0.10), (centre + half * slope, y + 0.004, low + kick - 0.04), 0.02, 0.035)
        glass_low, glass_high = low + kick + 0.03, low + tall - 0.07
        m.panel("Clear glass", centre, glass_low, wide - stile * 2, glass_high - glass_low, y + 0.012)
        m.box(STEEL, (centre, y - 0.002, (glass_low + glass_high) / 2), (0.024, 0.036, glass_high - glass_low), omit="back top bottom")
        for share in (0.25, 0.5, 0.75):
            m.box(STEEL, (centre, y, glass_low + (glass_high - glass_low) * share), (wide - stile * 2, 0.032, 0.024), omit="back left right")
        with m.high():
            hinge = centre + (wide / 2 + 0.007) * (1 if index % 2 == 0 else -1)
            for up in (0.35, 1.5, 2.6):
                m.tube(GALV, [(hinge, y - 0.035, up - 0.06), (hinge, y - 0.035, up + 0.06)], 0.013, 6)
    for side in (-1, 1):
        pull = x + side * 0.05
        m.tube(GALV, [(pull, y - 0.09, 0.95), (pull, y - 0.09, 1.55)], 0.014, 8)
        with m.high():
            for up in (1.02, 1.48):
                m.tube(GALV, [(pull, y - 0.02, up), (pull, y - 0.09, up)], 0.009, 6)
    m.room(opening, y + 0.08, 3.05, "workshop", True, 0, drop=0, rise=0.75, props=False)


def workshop_props(m, opening):
    """Real parallax behind the big door: benches, a drill press, timber and pendant lamps."""
    x, _, width, _ = opening
    left, wood, dark, green = x - width / 2, (0.62, 0.44, 0.30), (0.13, 0.135, 0.15), (0.24, 0.36, 0.31)
    prop(m, (x + 0.75, 1.55, 0.90), (1.55, 0.7, 0.07), wood)
    for sx in (-0.68, 0.68):
        for sy in (-0.27, 0.27):
            prop(m, (x + 0.75 + sx, 1.55 + sy, 0.43), (0.07, 0.07, 0.86), dark)
    shelves(m, left - 0.12, 0.7, 2.9, 0.32)
    shelves(m, x + width / 2 + 0.12, 2.0, 3.0, 0.3, -1)
    with m.high():
        prop(m, (x + 0.75, 1.6, 0.25), (1.35, 0.5, 0.04), wood, 0.6)
        prop(m, (x + 0.55, 1.55, 0.37), (0.34, 0.36, 0.2), green, 0.7)
        prop(m, (x + 1.05, 1.55, 0.34), (0.38, 0.32, 0.14), (0.25, 0.35, 0.4), 0.7)
        # Vice, laptop and a half-built box on the bench.
        prop(m, (x + 0.12, 1.32, 1.0), (0.13, 0.22, 0.14), dark, 1.6)
        prop(m, (x + 0.75, 1.62, 1.05), (0.36, 0.025, 0.24), (0.5, 0.75, 1.0), 1.6)
        prop(m, (x + 0.75, 1.48, 0.945), (0.36, 0.24, 0.02), dark, 1.5)
        prop(m, (x + 1.27, 1.52, 1.03), (0.28, 0.28, 0.2), wood, 1.1)
        # Drill press on the left, with timber leaning behind it.
        prop(m, (left + 0.80, 1.75, 0.06), (0.42, 0.5, 0.12), dark)
        prop(m, (left + 0.80, 1.9, 0.95), (0.09, 0.09, 1.75), (0.3, 0.3, 0.32))
        prop(m, (left + 0.80, 1.68, 1.02), (0.34, 0.34, 0.05), (0.4, 0.4, 0.42))
        prop(m, (left + 0.80, 1.68, 1.70), (0.24, 0.56, 0.32), green)
        prop(m, (left + 0.80, 1.52, 1.42), (0.05, 0.05, 0.26), (0.5, 0.5, 0.5))
        for index, tall in enumerate((2.3, 2.0, 2.5, 1.8)):
            prop(m, (left + 1.30 + index * 0.13, 2.6 + index * 0.05, tall / 2), (0.09, 0.05, tall), wood, 0.9 - index * 0.1)
        # A stool in front of the bench.
        prop(m, (x + 0.35, 0.95, 0.62), (0.32, 0.32, 0.05), wood)
        for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
            prop(m, (x + 0.35 + sx * 0.12, 0.95 + sy * 0.12, 0.3), (0.03, 0.03, 0.6), dark)
        for offset in (-0.95, 0.75):
            pendant(m, x + offset, 1.5, 2.38, 0.23)


def shelves(m, wall, y0, y1, deep=0.36, side=1):
    """Steel racking along an interior side wall. `side` is 1 when the room lies to the right of it."""
    dark, x, long = (0.13, 0.135, 0.15), wall + side * (deep / 2 + 0.01), y1 - y0
    for share in (0, 0.5, 1):
        prop(m, (x, y0 + long * share, 1.2), (deep + 0.02, 0.04, 2.4), dark)
    for level in range(5):
        prop(m, (x, (y0 + y1) / 2, 0.15 + level * 0.52), (deep, long, 0.035), dark, 1.6)
    with m.high():
        for level in range(5):
            spot = y0 + 0.08
            while spot < y1 - 0.35:
                wide, tall = m.rng.uniform(0.14, 0.34), m.rng.uniform(0.14, 0.36)
                if abs(spot + wide / 2 - (y0 + y1) / 2) > wide / 2 + 0.03 and m.rng.random() < 0.8:
                    prop(m, (x, spot + wide / 2, 0.17 + level * 0.52 + tall / 2), (deep - 0.09, wide - 0.03, tall), m.rng.choice(STOCK), 0.9)
                spot += wide


def studio_props(m, opening):
    """Design room behind the right-hand window: drafting table, printer, sample shelves, pendants."""
    x, _, width, _ = opening
    wood, dark, white, y = (0.62, 0.44, 0.30), (0.13, 0.135, 0.15), (0.95, 0.88, 0.78), 0.95
    prop(m, (x + 0.35, y, 0.92), (1.7, 0.75, 0.05), wood)
    for side in (-1, 1):
        prop(m, (x + 0.35 + side * 0.78, y, 0.45), (0.06, 0.65, 0.9), dark)
    shelves(m, x - width / 2 - 0.36, 0.75, 3.3)
    # Tall plan chests across the back, in both tiers: they cover the picture's blank screens.
    for index in range(4):
        prop(m, (x - 1.03 + index * 0.81, 3.2, 0.81), (0.81, 0.5, 1.62), (0.30, 0.20, 0.13), 1.2)
    with m.high():
        for index in range(4):
            for level in range(5):
                prop(m, (x - 1.03 + index * 0.81, 2.945, 0.20 + level * 0.315), (0.74, 0.012, 0.275), wood, 0.85 - 0.04 * ((index + level) % 3))
        for dx, wide, tall, color in ((-1.1, 0.42, 0.30, STOCK[3]), (-0.55, 0.30, 0.22, STOCK[2]), (0.35, 0.55, 0.18, STOCK[1]), (1.45, 0.30, 0.42, STOCK[0])):
            prop(m, (x + dx, 3.15, 1.62 + tall / 2), (wide, 0.3, tall), color)
        # Monitor seen from behind, anglepoise, drawings and an architectural model.
        prop(m, (x - 0.15, y + 0.1, 1.21), (0.56, 0.035, 0.34), dark, 1.4)
        prop(m, (x - 0.15, y + 0.1, 0.99), (0.05, 0.05, 0.12), dark)
        prop(m, (x + 0.55, y - 0.05, 0.955), (0.55, 0.4, 0.012), white)
        for dx, dy, wide, tall in ((0.42, 0.05, 0.16, 0.30), (0.60, 0.0, 0.13, 0.18), (0.70, 0.12, 0.10, 0.40)):
            prop(m, (x + dx, y + dy, 0.96 + tall / 2), (wide, 0.12, tall), white, 0.85)
        # 3D printer: an open frame with a lit bed.
        px, py = x + 1.45, 1.75
        prop(m, (px, py, 0.45), (0.62, 0.6, 0.9), wood, 0.7)
        prop(m, (px, py, 0.93), (0.5, 0.48, 0.06), dark)
        prop(m, (px, py, 1.47), (0.5, 0.48, 0.05), dark)
        for sx in (-0.23, 0.23):
            for sy in (-0.22, 0.22):
                prop(m, (px + sx, py + sy, 1.2), (0.035, 0.035, 0.5), dark, 1.5)
        prop(m, (px, py, 1.06), (0.16, 0.16, 0.18), (1.0, 0.36, 0.05), 1.3)
        m.box("Amber light", (px, py - 0.1, 1.44), (0.36, 0.02, 0.01), omit="top")
        for offset in (-0.45, 0.35, 1.15):
            pendant(m, x + offset, 1.35)


def front_lining(m, x, half, top, y):
    """Inner face of the front wall and its glass, seen through a side window into the same room.

    One-sided, so it is invisible from the plaza. It stops the sky showing through the building.
    """
    swatch(m, 0.42, [(x - half, y, 0), (x + half, y, 0), (x + half, y, top), (x - half, y, top)], (0, 1, 0))


def store_room(m, x, half, deep):
    """Racking on both walls, a bench and a pendant, for the smaller rooms at the side and back."""
    wood, dark = (0.62, 0.44, 0.30), (0.13, 0.135, 0.15)
    for side in (-1, 1):
        shelves(m, x + side * half, 0.5, deep, 0.34, -side)
    prop(m, (x, deep - 0.45, 0.88), (half * 1.1, 0.6, 0.06), wood)
    for side in (-1, 1):
        prop(m, (x + side * half * 0.5, deep - 0.45, 0.43), (0.06, 0.5, 0.86), dark)
    with m.high():
        prop(m, (x - 0.2, deep - 0.45, 1.02), (0.36, 0.3, 0.22), STOCK[1])
        prop(m, (x + 0.25, deep - 0.40, 1.08), (0.18, 0.22, 0.34), STOCK[2])
        pendant(m, x, 1.35)


def pendant(m, x, y, z=2.4, radius=0.20):
    """Spun-metal shade on a cord, lit from inside."""
    prop(m, (x, y, z + 0.7), (0.012, 0.012, 1.0), (0.13, 0.135, 0.15))
    m.lathe(STEEL, ((radius, 0), (radius * 0.85, 0.10), (0.06, 0.16), (0.03, 0.24), (0, 0.25)), (x, y, z), 12)
    m.add("Amber light", [(x + math.cos(t * math.tau / 10) * radius * 0.66, y + math.sin(t * math.tau / 10) * radius * 0.66, z + 0.01) for t in range(10)],
          [tuple(range(10))], [(0, 0, -1)] * 10)


def entrance(m):
    """Corten portal, 1 m deep, with a glazed door set at the back and lamps in the soffit."""
    half, head, deep, plate = 1.3, 2.86, 1.0, 0.05
    m.box("Granite", (0, deep / 2, 0.01), (half * 2, deep + 0.1, 0.02), omit="bottom back left right")
    with m.high():  # Slotted steel mat in front of the leaves.
        for index in range(9):
            m.box(GALV, (0, 0.42 + index * 0.05, 0.026), (1.7, 0.022, 0.012), omit="bottom left right")
    for side in (-1, 1):
        m.box("Corten", (side * (half - plate / 2), deep / 2 - 0.03, head / 2 + 0.01), (plate, deep + 0.06, head), omit="bottom back")
    poly(m, "Corten", [(-half, -0.03, head), (half, -0.03, head), (half, deep, head), (-half, deep, head)], (0, 0, -1))
    m.box("Corten", (0, 0.045, head + (4.05 - head) / 2), (half * 2, 0.15, 4.05 - head), omit="back top bottom left right")
    m.box(STEEL, (0, -0.05, head + 0.03), (half * 2, 0.06, 0.06), omit="back left right")
    for x in (-0.75, 0, 0.75):
        m.downlight(x, 0.5, head)
    # Vertical light slots let into the jambs.
    for side in (-1, 1):
        inner = side * (half - plate)
        m.box(STEEL, (inner - side * 0.006, 0.3, 1.45), (0.012, 0.07, 2.3), omit="back")
        m.box("Amber light", (inner - side * 0.013, 0.3, 1.45), (0.006, 0.022, 2.2), omit="back front")
    # Lamplight down the jambs and on the piers either side of the way in.
    for side in (-1, 1):
        x, low, tall = side * (half - plate) - side * 0.016, 0.25, head - 0.3
        a, b, c, d = (x, 0.02, low), (x, deep - 0.06, low), (x, deep - 0.06, low + tall), (x, 0.02, low + tall)
        poly(m, "Light wash", [a, b, c, d], (-side, 0, 0), uvs=[(0.005, 0.99), (0.495, 0.99), (0.495, 0.01), (0.005, 0.01)], tint=(0.75,) * 3)
        m.wash(side * 1.575, 2.70, 0.54, 1.8, up=False, strength=0.55)
        m.box(STEEL, (side * 1.575, -0.05, 2.74), (0.09, 0.10, 0.09), 0.008, "back")
        m.box("Amber light", (side * 1.575, -0.05, 2.693), (0.055, 0.055, 0.004), omit="top")
    clear, leaves = half * 2 - plate * 2, 1.84
    light = (clear - leaves) / 2
    m.door(0, 0.02, leaves, 2.36, deep, transom=0.46, handle="Bronze", room="lobby", room_width=clear, depth=3.2,
           opens={1: "Workshop_Leaf"})
    lobby_props(m, clear / 2)
    for side in (-1, 1):
        pane = (side * (leaves + light) / 2, 0.02, light, 2.82)
        m.frame_bars(STEEL, pane, deep, 0.05, 0.11, 1, (0.836,))
        m.panel("Clear glass", pane[0], 0.07, light - 0.1, 2.72, deep + 0.04)


def lobby_props(m, half):
    """Prints on both walls and a bench, so the way in is never a bare corridor."""
    with m.high():
        for side in (-1, 1):
            for index, y in enumerate((1.65, 2.45)):
                tone = STOCK[(index * 2 + (side > 0)) % 4]
                prop(m, (side * (half - 0.02), y, 1.62), (0.03, 0.62, 0.84), (0.13, 0.135, 0.15), 1.5)
                prop(m, (side * (half - 0.04), y, 1.62), (0.015, 0.54, 0.76), (0.95, 0.88, 0.78), 1.7)
                prop(m, (side * (half - 0.05), y, 1.66), (0.012, 0.34, 0.44), tone, 2.0)
        prop(m, (half - 0.21, 2.05, 0.44), (0.36, 1.5, 0.07), (0.62, 0.44, 0.30))
        for y in (1.42, 2.68):
            prop(m, (half - 0.21, y, 0.2), (0.32, 0.05, 0.4), (0.13, 0.135, 0.15))


def small_fittings(m):
    """Intercom, letterbox, cable conduit and lamp switchgear on the front piers."""
    m.box(GALV, (1.575, -0.02, 1.42), (0.15, 0.04, 0.30), 0.006, "back")
    m.box(STEEL, (-1.575, -0.045, 1.12), (0.36, 0.09, 0.30), 0.010, "back")
    with m.high():
        m.box(STEEL, (1.575, -0.042, 1.49), (0.10, 0.006, 0.10), omit="back")
        m.box("Amber light", (1.575, -0.043, 1.345), (0.03, 0.008, 0.03), omit="back")
        m.box(GALV, (-1.575, -0.092, 1.20), (0.24, 0.008, 0.035), omit="back")
        for x in (-5.775, 5.775):
            m.tube(GALV, [(x, -0.022, 2.86), (x, -0.022, BRICK_TOP)], 0.011, 6, caps=False)
        # Conduit that feeds the barn lamps.
        for a, b in ((-4.75, -2.65), (2.75, 4.65)):
            m.tube(GALV, [(a, -0.02, 4.37), (b, -0.02, 4.37)], 0.011, 6)
            for x in (a, b):
                m.tube(GALV, [(x, -0.02, 4.37), (x, -0.02, 4.30)], 0.011, 6, caps=False)


def right_side(m):
    """North side, seen first from the plaza: two factory windows, then the service door and plant."""
    piers = [(-5, -4.6), (-1.65, -1.2), (1.75, 2.2), (4.6, 5)]
    corner, middle, service = (-3.12, 0.9, 2.1, 2.2), (0.28, 0.9, 2.1, 2.2), (2.95, 0, 1.0, 2.2)
    with m.face("right", WIDTH, DEPTH):
        elevation(m, piers, {0: [corner], 1: [middle], 2: [service]}, [(2, 2.45, 3.45)])
        with bay(m):
            steel_window(m, corner, 4, (0.25, 0.5, 0.75), (0.5,), interior=False)
            steel_window(m, middle, 4, (0.25, 0.5, 0.75), (0.5,), kind="workshop", lit=True, blind=0, drop=0.9, depth=2.7, rise=0.5, props=False)
            store_room(m, middle[0], 1.17, 2.7)
            m.door(2.95, 0, 1.0, 2.2, 0.2, leaves=1, transom=0, solid=True, handle=GALV, room=None)
            lintel(m, 2.95, 2.2, 1.0)
            m.box("Granite", (2.95, 0.05, 0.03), (1.0, 0.3, 0.06), omit="bottom back left right")
            m.vent(4.05, 2.75, 0.8, 0.55)
            meters(m, 4.05)
        condenser(m, 2.95, 3.2)
        for x in (corner[0], middle[0]):
            gooseneck(m, x, 4.25, 0.55)
            m.wash(x, 4.05, 1.7, 0.85, up=False, strength=0.7, y=RECESS - 0.02)
            m.pool(x, -0.95, 1.5, 0.012, 0.32)
        for x in (-1.425, 1.975):
            pier_light(m, x)
        m.lamp((0.3, -1.2, 3.4), 120)


def meters(m, x):
    """Gas and electricity cabinets with their pipework."""
    m.box(GALV, (x, -0.05, 1.45), (0.55, 0.10, 0.75), 0.008, "back")
    with m.high():
        m.box(STEEL, (x, -0.104, 1.45), (0.012, 0.008, 0.68), omit="back")
        m.box(STEEL, (x + 0.05, -0.108, 1.45), (0.03, 0.016, 0.09), omit="back")
        for offset in (-0.17, -0.05, 0.12):
            m.tube(GALV, [(x + offset, -0.03, 0.40), (x + offset, -0.03, 1.08)], 0.018, 6, caps=False)
        m.tube(GALV, [(x + 0.17, -0.03, 1.82), (x + 0.17, -0.03, 2.75)], 0.016, 6, caps=False)


def condenser(m, x, z):
    """Air-conditioning unit on wall brackets, above head height."""
    m.box(GALV, (x, -0.24, z + 0.32), (0.86, 0.34, 0.62), 0.015)
    for side in (-1, 1):
        m.bar(STEEL, (x + side * 0.3, RECESS, z - 0.02), (x + side * 0.3, -0.42, z - 0.02), 0.04, 0.04)
        m.bar(STEEL, (x + side * 0.3, RECESS, z - 0.32), (x + side * 0.3, -0.36, z - 0.03), 0.03, 0.03)
    with m.high():
        ring = lambda r, y: [(x - 0.12 + math.cos(t * math.tau / 20) * r, y, z + 0.32 + math.sin(t * math.tau / 20) * r) for t in range(20)]
        m.add(STEEL, ring(0.245, -0.414), [tuple(range(20))], [(0, -1, 0)] * 20)
        for radius in (0.10, 0.17, 0.24):
            m.tube(GALV, ring(radius, -0.425) + ring(radius, -0.425)[:1], 0.006, 4, caps=False)
        for turn in range(4):
            c, s = math.cos(turn * math.pi / 4) * 0.25, math.sin(turn * math.pi / 4) * 0.25
            m.bar(GALV, (x - 0.12 - c, -0.425, z + 0.32 - s), (x - 0.12 + c, -0.425, z + 0.32 + s), 0.012, 0.012)
        m.tube(STEEL, [(x + 0.40, -0.2, z + 0.02), (x + 0.40, -0.2, z - 0.12), (x + 0.40, 0.09, z - 0.12), (x + 0.40, 0.09, z - 0.6)], 0.022, 6)


def left_side(m):
    """South side: extract flue, one window, the gutter and a caged roof ladder."""
    piers = [(-5, -4.6), (-2.2, -1.75), (1.2, 1.65), (4.6, 5)]
    window, high_window = (-0.28, 0.9, 2.1, 2.2), (3.12, 2.3, 2.1, 1.05)
    with m.face("left", WIDTH, DEPTH):
        elevation(m, piers, {0: [], 1: [window], 2: [high_window]})
        with bay(m):
            steel_window(m, window, 4, (0.25, 0.5, 0.75), (0.5,), kind="late shift", lit=False, blind=0.5, drop=0.9, depth=2.6, rise=0.5)
            # The big workshop room already fills this view.
            steel_window(m, high_window, 4, (0.5,), (0.5,), interior=False)
            m.vent(-3.0, 0.75, 0.9, 0.6)
        flue(m, 1.425)
        ladder(m, -3.4)
        rain_pipe(m, -4.35, EAVES + 0.02, -OVER - 0.085)
        pier_light(m, -1.975)
        half = DEPTH / 2 + OVER
        with m.at((0, -OVER, EAVES - 0.10)):
            m.gutter([(-half, 0), (half, 0)])
        m.lamp((-1.975, -0.9, 2.8), 60)


def flue(m, x):
    """Spiral extract duct that climbs past the eaves, with a cowl. It leaves the wall at 3 m."""
    y, top = -0.60, 8.35
    m.box(GALV, (x, -0.015, 3.05), (0.52, 0.03, 0.52), 0.006, "back")
    m.tube(GALV, [(x, -0.02, 3.05), (x, y + 0.24, 3.05), (x, y + 0.07, 3.12), (x, y, 3.30), (x, y, top)], 0.17, 16)
    m.lathe(GALV, ((0.17, 0), (0.30, 0.16), (0.30, 0.20), (0.05, 0.36), (0, 0.37)), (x, y, top + 0.10), 16)
    with m.high():
        for z in [3.55 + 0.6 * i for i in range(8)]:
            m.lathe(GALV, ((0.17, -0.02), (0.187, -0.012), (0.187, 0.012), (0.17, 0.02)), (x, y, z), 16)
        for angle in range(3):
            c, s = math.cos(angle * 2.09) * 0.16, math.sin(angle * 2.09) * 0.16
            m.bar(STEEL, (x + c, y + s, top - 0.02), (x + c, y + s, top + 0.16), 0.02, 0.02)
    for z in (4.6, 5.15):
        m.box(STEEL, (x, (y - OVER) / 2 + 0.02, z), (0.06, abs(y) - OVER + 0.06, 0.05))
        with m.high():  # Low has fewer sides, so a tight collar would sink into the duct.
            m.lathe(STEEL, ((0.178, 0), (0.185, 0), (0.185, 0.06), (0.178, 0.06)), (x, y, z - 0.03), 16)


def ladder(m, x):
    """Caged roof ladder. It stops 2.6 m up, as a real one would, so nobody walks into it."""
    y, low, top = -0.42, 2.6, 6.1
    for side in (-1, 1):
        m.box(STEEL, (x + side * 0.22, y, (low + top) / 2), (0.05, 0.02, top - low))
    with m.high():
        for index in range(12):
            z = low + 0.15 + index * 0.28
            m.tube(STEEL, [(x - 0.22, y, z), (x + 0.22, y, z)], 0.011, 5, caps=False)
        for side in (-1, 1):
            for z in (2.75, 4.3):
                m.bar(STEEL, (x + side * 0.22, y, z), (x + side * 0.22, RECESS if z < 4 else 0, z), 0.04, 0.015)
        hoop = [(math.sin(t * math.pi / 8) * -0.36, math.cos(t * math.pi / 8) * -0.33) for t in range(9)]
        for z in (3.6, 4.4, 5.2, 6.0):
            m.tube(STEEL, [(x + b * -1, y + a - 0.02, z) for a, b in hoop], 0.012, 4, caps=False)
        for a, b in hoop[1:-1:2]:
            m.tube(STEEL, [(x - b, y + a - 0.02, 3.6), (x - b, y + a - 0.02, 6.0)], 0.009, 4, caps=False)


def back(m):
    """Yard side: roller shutter, two windows and the valley downpipes."""
    piers = [(-6, -5.55), (-1.85, -1.4), (1.4, 1.85), (5.55, 6)]
    windows, shutter = [(-3.7, 0.9, 2.4, 2.2), (3.7, 0.9, 2.4, 2.2)], (0, 0, 2.4, 3.0)
    with m.face("back", WIDTH, DEPTH):
        elevation(m, piers, {0: [windows[0]], 1: [shutter], 2: [windows[1]]}, [(1, -1.2, 1.2)])
        with bay(m):
            for index, opening in enumerate(windows):
                steel_window(m, opening, 6, (0.25, 0.5, 0.75), (0.5,), kind=("late shift", "workshop")[index], lit=index == 1,
                             blind=(0.6, 0)[index], drop=0.9, depth=2.1, rise=0.5, props=False)
                if index:
                    store_room(m, opening[0], 1.32, 2.0)
            lintel(m, 0, 3.0, 2.4)
            slats(m, 2.4, 3.0)
        for x in (-WIDTH / 2 - OVER + TOOTH, -WIDTH / 2 - OVER + TOOTH * 2):
            pipe = -x
            m.box(STEEL, (pipe, -OVER - 0.10, EAVES - 0.10), (0.30, 0.20, 0.26), 0.012)
            rain_pipe(m, pipe, EAVES - 0.2, -OVER - 0.10)
        pier_light(m, 1.625)
        m.lamp((1.625, -0.9, 2.8), 60)


def slats(m, width, height):
    """Closed roller shutter in its guides."""
    y = 0.16
    m.panel(STEEL, 0, 0, width, height, y + 0.01)
    with m.high():
        rows = 24
        for index in range(rows):
            low = height * index / rows
            m.quad(STEEL, (-width / 2, y, low + 0.012), (width / 2, y, low + 0.012), (width / 2, y - 0.022, low + height / rows * 0.6), (-width / 2, y - 0.022, low + height / rows * 0.6))
            m.quad(STEEL, (-width / 2, y - 0.022, low + height / rows * 0.6), (width / 2, y - 0.022, low + height / rows * 0.6), (width / 2, y, low + height / rows), (-width / 2, y, low + height / rows))
    for side in (-1, 1):
        m.box(STEEL, (side * (width / 2 - 0.04), y - 0.04, height / 2), (0.08, 0.10, height), omit="back top bottom")
    m.box(GALV, (0, y - 0.03, 0.06), (width - 0.16, 0.06, 0.12), omit="back bottom")


# ---- steel and roof ----

def ring_beam(m):
    """Exposed channel between brick and corten: two flanges, a set-back web, stiffeners."""
    x, y = WIDTH / 2 + OVER + 0.05, DEPTH / 2 + OVER + 0.05
    loop = [(-x, -y, BRICK_TOP), (x, -y, BRICK_TOP), (x, y, BRICK_TOP), (-x, y, BRICK_TOP)]
    rise = BEAM_TOP - BRICK_TOP
    m.extrude(STEEL, ((-0.19, 0), (0, 0), (0, 0.035), (-0.09, 0.035), (-0.09, rise - 0.035), (0, rise - 0.035), (0, rise), (-0.10, rise)), loop, closed=True)
    with m.high():
        for side, length, count in (("front", WIDTH, 13), ("back", WIDTH, 13), ("left", DEPTH, 11), ("right", DEPTH, 11)):
            with m.face(side, WIDTH, DEPTH):
                for index in range(count):
                    spot = -length / 2 + 0.225 + (length - 0.45) * index / (count - 1)
                    m.box(STEEL, (spot, -OVER, (BRICK_TOP + BEAM_TOP) / 2), (0.014, 0.08, rise - 0.07), omit="back top bottom")


def hoist(m):
    """Goods hoist over the workshop door: a runway beam, trolley, chain and hook, all above 4.3 m."""
    x, z, near, tip = -3.7, 5.28, -DEPTH / 2 - OVER, -DEPTH / 2 - OVER - 1.15
    for up in (-0.085, 0.085):
        m.box(STEEL, (x, (near + tip) / 2, z + up), (0.13, near - tip, 0.018), omit="back")
    m.box(STEEL, (x, (near + tip) / 2, z), (0.014, near - tip, 0.16), omit="back top bottom")
    m.box(STEEL, (x, tip - 0.006, z), (0.15, 0.014, 0.20))
    m.box(STEEL, (x, near - 0.012, z), (0.34, 0.024, 0.40), 0.006, "back")
    with m.high():
        for side in (-1, 1):
            m.bar(STEEL, (x + side * 0.04, tip + 0.1, z + 0.09), (x + side * 0.13, near, z + 0.62), 0.02, 0.02)
            m.box(STEEL, (x + side * 0.05, tip + 0.36, z - 0.10), (0.02, 0.22, 0.13))
        y = tip + 0.36
        m.box("Corten", (x, y, z - 0.25), (0.17, 0.24, 0.20), 0.02)
        m.tube(GALV, [(x, y, z - 0.35), (x, y, z - 0.72)], 0.011, 5, caps=False)
        m.box("Corten", (x, y, z - 0.76), (0.07, 0.09, 0.10), 0.012)
        m.tube(GALV, [(x, y, z - 0.80), (x, y - 0.035, z - 0.86), (x, y - 0.02, z - 0.92), (x, y + 0.03, z - 0.92), (x, y + 0.045, z - 0.87)], 0.012, 6)


def gable_light(m, x, near, reach):
    """Small uplight standing on the ring beam. `reach` keeps its glow below the roof edge."""
    y = near - 0.045
    m.tube(STEEL, [(x, y, BEAM_TOP - 0.01), (x, y, BEAM_TOP + 0.09)], 0.034, 10, caps=False)
    ring = [(x + math.cos(t * math.tau / 8) * 0.028, y + math.sin(t * math.tau / 8) * 0.028, BEAM_TOP + 0.085) for t in range(8)]
    m.add("Amber light", ring, [tuple(range(8))], [(0, 0, 1)] * 8)
    m.wash(x, BEAM_TOP + 0.02, 1.35, reach, strength=0.75, y=near - 0.012)


def tooth(m, left, index):
    """One bay of the roof: corten gables and slope, a glazed upright and a lit timber ceiling."""
    right, near, far = left + TOOTH, -DEPTH / 2 - OVER, DEPTH / 2 + OVER
    pitch = (RIDGE - EAVES) / TOOTH
    slope = lambda x: EAVES + (x - left) * pitch
    turn = right - CORNER
    head = lambda x: slope(x) - 0.20

    # Gables. The front one stops where the corner glass begins; the yard side stays closed.
    poly(m, "Corten", [(left, near, BEAM_TOP), (turn, near, BEAM_TOP), (turn, near, slope(turn)), (left, near, slope(left))], (0, -1, 0))
    poly(m, "Corten", [(turn, near, BEAM_TOP), (right, near, BEAM_TOP), (right, near, LIGHT_SILL), (turn, near, LIGHT_SILL)], (0, -1, 0))
    poly(m, "Corten", [(left, far, BEAM_TOP), (right, far, BEAM_TOP), (right, far, slope(right)), (left, far, slope(left))], (0, 1, 0))
    # Slope, in strips that shading can follow, with standing seams and a folded edge.
    for step in range(4):
        a, b = left + TOOTH * step / 4, left + TOOTH * (step + 1) / 4
        for part in range(5):
            c, d = near + (far - near) * part / 5, near + (far - near) * (part + 1) / 5
            poly(m, "Corten", [(a, c, slope(a)), (b, c, slope(b)), (b, d, slope(b)), (a, d, slope(a))], (0, 0, 1))
    brow = right + 0.16
    seams = 20
    for number in range(1, seams):
        y = near + (far - near) * number / seams
        with m.level("Core" if number % 4 == 0 else "HighOnly"):
            m.bar("Corten", (left + 0.05, y, slope(left + 0.05) + 0.02), (brow, y, slope(brow) + 0.02), 0.022, 0.05)
    poly(m, "Corten", [(right, near, slope(right)), (brow, near, slope(brow)), (brow, far, slope(brow)), (right, far, slope(right))], (0, 0, 1))
    poly(m, "Corten", [(right, near, slope(right) - 0.05), (brow, near, slope(brow) - 0.05), (brow, far, slope(brow) - 0.05), (right, far, slope(right) - 0.05)], (0, 0, -1))
    m.box("Corten", (brow, 0, slope(brow) - 0.035), (0.03, far - near + 0.08, 0.13))
    for y in (near, far):
        m.bar("Corten", (left - 0.02, y, slope(left - 0.02) - 0.02), (brow + 0.015, y, slope(brow + 0.015) - 0.02), 0.09, 0.17)
    gable_seams(m, left, right, turn, slope, near, far)
    for x in (left + 1.25, left + 2.15):
        gable_light(m, x, near, slope(x - 0.67) - 0.10 - BEAM_TOP)
    north_light(m, right, turn, near, far, head, index)
    lantern(m, left, right, near, far, slope, index)
    if index == 0:  # The low flank above the gutter.
        poly(m, "Corten", [(left, near, BEAM_TOP), (left, far, BEAM_TOP), (left, far, EAVES), (left, near, EAVES)], (-1, 0, 0))
    else:  # Valley lining between two teeth.
        m.box(STEEL, (left + 0.10, 0, EAVES + 0.045), (0.20, far - near - 0.02, 0.03), omit="bottom")


def gable_seams(m, left, right, turn, slope, near, far):
    """Upright standing seams on both gables, cut to the slope."""
    with m.high():
        count = 9
        for number in range(1, count):
            x = left + TOOTH * number / count
            for y, sign in ((near, -1), (far, 1)):
                top = LIGHT_SILL - 0.05 if sign < 0 and x > turn - 0.05 else slope(x) - 0.09
                m.box("Corten", (x, y + sign * 0.017, (BEAM_TOP + top) / 2), (0.02, 0.034, top - BEAM_TOP), omit="top bottom " + ("back" if sign < 0 else "front"))


def north_light(m, right, turn, near, far, head, index):
    """Glazing on the upright, returned around the front corner."""
    base, top = LIGHT_SILL, head(right)
    # Upright: corten below, then glass between steel posts.
    poly(m, "Corten", [(right, near, BEAM_TOP), (right, far, BEAM_TOP), (right, far, base), (right, near, base)], (1, 0, 0))
    poly(m, "Corten", [(right, near, top), (right, far, top), (right, far, top + 0.2), (right, near, top + 0.2)], (1, 0, 0))
    inset = 0.05
    poly(m, "Clear glass", [(right - inset, near + 0.05, base), (right - inset, far, base), (right - inset, far, top), (right - inset, near + 0.05, top)], (1, 0, 0))
    m.box(STEEL, (right - 0.02, 0, base + 0.03), (0.12, far - near - 0.02, 0.06), omit="left")
    m.box(STEEL, (right - 0.02, 0, top - 0.03), (0.10, far - near - 0.02, 0.06), omit="left top")
    m.box(STEEL, (right - 0.02, 0, (base + top) / 2), (0.07, far - near - 0.02, 0.03), omit="left")
    bays = 9
    for number in range(bays + 1):
        y = near + 0.035 + (far - near - 0.07) * number / bays
        m.box(STEEL, (right - 0.02, y, (base + top) / 2), (0.09, 0.07 if number in (0, bays) else 0.045, top - base), omit="top bottom" if number == 0 else "left top bottom back" if number == bays else "left top bottom")
    # Front return: a sloping-headed pane.
    poly(m, "Clear glass", [(turn, near + inset, base), (right - 0.05, near + inset, base), (right - 0.05, near + inset, head(right - 0.05)), (turn, near + inset, head(turn))], (0, -1, 0))
    m.box(STEEL, ((turn + right) / 2, near + 0.02, base + 0.03), (CORNER, 0.12, 0.06), omit="back")
    poly(m, "Corten", [(turn, near, head(turn)), (right, near, head(right)), (right, near, head(right) + 0.2), (turn, near, head(turn) + 0.2)], (0, -1, 0))
    m.bar(STEEL, (turn, near + 0.02, head(turn) - 0.01), (right, near + 0.02, head(right) - 0.01), 0.10, 0.06)
    for share in (0, 1 / 3, 2 / 3):
        x = turn + CORNER * share
        m.box(STEEL, (x + 0.02, near + 0.02, (base + head(x)) / 2), (0.05 if share else 0.06, 0.09, head(x) - base), omit="back top bottom")
    if index < 2:  # Flashing where the upright meets the next slope.
        m.box(STEEL, (right + 0.02, 0, EAVES + 0.16), (0.05, far - near - 0.02, 0.2), omit="left bottom")


def lantern(m, left, right, near, far, slope, index):
    """Inside of a tooth: board ceiling, steel trusses and linear lamps, seen from below through the glass."""
    y0, y1, floor = near + 0.12, far - 0.12, EAVES + 0.12
    x0, x1, drop = left + 0.35, right - 0.13, 0.14
    under = lambda x: slope(x) - drop
    bays = 6
    for number in range(bays):
        a, b = y0 + (y1 - y0) * number / bays, y0 + (y1 - y0) * (number + 1) / bays
        level = 0.92 - 0.10 * (number % 2) - 0.05 * index
        # The slatted timber wall of the lobby picture, above its lamps, doubles as ceiling boards.
        u = lambda t: (4 + t * 150) / 2048
        v = lambda t: 1 - (560 - t * 42) / 1024
        poly(m, "Rooms", [(x0, a, under(x0)), (x0, b, under(x0)), (x1, b, under(x1)), (x1, a, under(x1))], (0, 0, -1),
             uvs=[(u(0), v(0)), (u(1), v(0)), (u(1), v(1)), (u(0), v(1))], tint=[(s, s, s) for s in (level * 0.55, level * 0.55, level * 1.25, level * 1.25)])
    swatch(m, 0.16, [(x0, y0, floor), (x1, y0, floor), (x1, y1, floor), (x0, y1, floor)], (0, 0, 1))
    swatch(m, (0.3, 0.3, 0.62, 0.3), [(x0, y1, floor), (x1, y1, floor), (x1, y1, under(x1)), (x0, y1, under(x0))], (0, -1, 0))
    swatch(m, (0.3, 0.3, 0.62, 0.3), [(x0, y0, floor), (right - CORNER, y0, floor), (right - CORNER, y0, under(right - CORNER)), (x0, y0, under(x0))], (0, 1, 0))
    # The glass seen from inside, where a lit room mirrors itself at night. One-sided, so it
    # never blocks the view in: it only stops the sky showing through from the far side.
    pane, front_y = right - 0.115, y0 + 0.02
    for part in range(3):
        a, b = front_y + (y1 - front_y) * part / 3, front_y + (y1 - front_y) * (part + 1) / 3
        swatch(m, (0.34, 0.34, 0.72, 0.72), [(pane, a, LIGHT_SILL), (pane, b, LIGHT_SILL), (pane, b, under(x1)), (pane, a, under(x1))], (-1, 0, 0))
    turn = right - CORNER
    swatch(m, (0.34, 0.34, 0.72, 0.6), [(turn, front_y, LIGHT_SILL), (x1, front_y, LIGHT_SILL), (x1, front_y, under(x1)), (turn, front_y, under(turn))], (0, 1, 0))
    m.rooms.append(((x0, x1), (y0, y1), (floor, under(x1))))
    low, high, chord = x0 + 0.5, x1 - 0.12, LIGHT_SILL + 0.12
    for number in range(4):
        y = y0 + 0.75 + (y1 - y0 - 1.5) * number / 3
        m.bar(STEEL, (low, y, under(low) - 0.08), (high, y, under(high) - 0.08), 0.07, 0.10)
        m.bar(STEEL, (low, y, chord), (high, y, chord), 0.06, 0.08)
        with m.high():
            spots = [low + (high - low) * t / 3 for t in range(4)]
            for a, b in zip(spots, spots[1:]):
                m.bar(STEEL, (a, y, chord), (b, y, under(b) - 0.1), 0.035, 0.035)
                m.bar(STEEL, (b, y, chord), (b, y, under(b) - 0.1), 0.035, 0.035)
    lamp_x = right - 1.0
    z = under(lamp_x) - 0.30
    for number in range(3):
        y = y0 + (y1 - y0) * (number + 0.5) / 3
        m.box(STEEL, (lamp_x, y, z + 0.035), (0.09, 1.9, 0.05), omit="bottom")
        m.box("Amber light", (lamp_x, y, z), (0.06, 1.86, 0.02), omit="top")


# ---- age ----

def weather(m):
    """Damp at the ground, soot under the beam and slow colour drift, all in vertex colour."""
    for (_, finish), group in m.groups.items():
        if finish not in ("Brick", "Corten", "Granite"):
            continue
        for i, (point, tint) in enumerate(zip(group.points, group.tints)):
            drift = 0.90 + 0.13 * math.sin(point.x * 1.7 + point.y * 2.3) * math.cos(point.z * 1.1 + point.y * 0.9 + point.x * 0.4)
            damp = 1 - 0.28 * max(0.0, 1 - point.z / 1.1) if finish == "Brick" else 1
            soot = 1 - 0.16 * max(0.0, 1 - abs(point.z - BRICK_TOP) / 0.7) if finish == "Brick" else 1
            shade = drift * damp * soot
            group.tints[i] = (tint[0] * shade, tint[1] * shade * 0.985, tint[2] * shade * 0.97)
