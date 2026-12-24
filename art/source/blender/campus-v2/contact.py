"""Contact: a one-storey garden pavilion of walnut, glass and board-marked concrete.

Plan, seen from above with the plaza at the bottom (7 x 7 m footprint):
a concrete blade wall runs front to back on the left and carries the mast. A thin roof
slides out from it over a walnut core and a glazed lounge at the front right corner.
Between them a recessed porch holds the door and a wall of bronze post boxes. A lit
clerestory runs right round under the roof, so the roof appears to float.
"""
from contextlib import contextmanager
import math
import random

from mathutils import Vector

# Named camera views; the mast would otherwise push the default cameras far back.
VIEWS = {
    "eye": ("eye", (0.4, -17.5, 1.65), (0.4, -3.5, 2.35), 42),
    "three-quarter": ("three-quarter", (9.5, -14.0, 4.6), (0.3, -1.0, 2.9), 36),
    "corner": ("corner", (6.6, -7.6, 1.65), (1.6, -2.6, 2.1), 28),
    "left": ("left", (-11.5, -8.0, 1.8), (-2.2, -0.6, 2.7), 34),
    "back": ("back", (8.5, 10.5, 2.4), (0, 1.0, 2.6), 34),
    "roof": ("roof", (8, -9, 11), (0, 0, 4), 34),
    "mast": ("mast", (2.0, -21, 1.65), (0.0, 0, 5.6), 34),
    "post": ("post", (-1.0, -5.6, 1.6), (-1.7, -2.6, 1.6), 32),
}

FLOOR = 0.15  # top of the plinth
HEAD = 3.35  # top of walls and the underside of the clerestory
SOFFIT = 4.25  # inner soffit; it rises to EDGE at the roof's rim
EDGE = 4.40
RIM = 0.13  # visible thickness of the roof
BLADE = 0.38
BLADE_TOP = 5.35
PORCH = -2.6  # y of the recessed front wall
GLASS = -3.35  # y of the lounge glass
SIDE = 3.35  # x of the lounge glass
BAY = 1.35  # x where the lounge starts
LOUNGE_BACK = 0.6
CORE = 2.9  # x of the recessed rear right wall, behind its planter
REAR = 3.35
WALNUT_GLOW = (1.0, 0.70, 0.48)  # additive lamplight ignores the wood's colour, so tint it instead
DOOR = (0, FLOOR, 2.3, 2.6)
LEAF_TEXEL = (0.826, 0.191)  # an all-green spot in leaves-d.webp, for grass blades


def build(kit):
    width, _, depth = kit.size("contact")
    m = kit.module("Contact")
    plinth(m, width, depth)
    blade(m, width, depth)
    porch(m)
    lounge(m)
    rear(m)
    clerestory(m)
    roof(m)
    mast(m, -width / 2 + BLADE / 2, -1.9)
    planting(m)
    m.sign_and_door("Contact", depth, -depth / 2 - 0.13)
    for x in (-1.35, 1.35):  # The plate hangs from the roof on two flat bars behind it.
        m.box("Blackened steel", (x, -depth / 2 - 0.165, 3.61), (0.06, 0.05, 1.34), omit="top")
    lamps(m)
    tone(m, "Walnut", (0.78, 0.92, 1.0))
    for (_, finish), group in m.groups.items():
        if finish == "Leaves":  # Walkers brush past: hold low foliage within 0.12 m of the collider and out of the blade.
            reach = depth / 2 + 0.11
            group.points[:] = [Vector((max(-3.10, min(p.x, width / 2 + 0.11)), max(-reach, min(p.y, reach)), p.z)) if p.z < 2.4 else p
                               for p in group.points]
    return kit.finish(m)


@contextmanager
def shaded(m, finish, color):
    """Multiply the tint of the Core parts of one finish added inside, so neighbouring pours differ."""
    group = m.groups["Core", finish]
    first = len(group.tints)
    yield
    group.tints[first:] = [tuple(a * b for a, b in zip(tint, color)) for tint in group.tints[first:]]


def run(m, start, end):
    """Elevation frame along a plan leg: x from 0 to its length, outside on the right-hand side."""
    dx, dy = end[0] - start[0], end[1] - start[1]
    return m.at((*start, 0), math.atan2(dy, dx)), math.hypot(dx, dy)


# ---- ground ----

def plinth(m, width, depth):
    """A slab that hovers over a recessed, lit base."""
    front = -depth / 2
    m.box("Concrete", (0, 0, 0.03), (width - 0.16, depth - 0.16, 0.06), omit="top bottom", tint=(0.3,) * 3)
    # It starts at the concrete blade, whose foot would otherwise share its outer faces and flicker.
    m.box("Concrete", (BLADE / 2, 0, 0.09), (width - BLADE, depth, 0.07), 0.008, "bottom")
    # Porch flags, laid with open joints.
    edges = (-3.12, -1.75, -0.6, 0.6, BAY)
    for a, b in zip(edges, edges[1:]):
        m.box("Concrete", ((a + b) / 2, (front + PORCH) / 2, 0.135), (b - a - 0.012, PORCH - front - 0.01, 0.03), 0.006, "bottom",
              tint=(m.rng.uniform(0.82, 1.0),) * 3)
    m.box("Concrete", ((BAY + width / 2) / 2, (LOUNGE_BACK + front) / 2, 0.135), (width / 2 - BAY, LOUNGE_BACK - front, 0.03), 0.006, "bottom")
    m.strip((-3.05, front + 0.05, 0.03), (3.4, front + 0.05, 0.03), 0.018)
    # Entrance mat well.
    m.box("Bronze", (0, PORCH - 0.42, 0.155), (1.34, 0.62, 0.014), omit="bottom")
    m.box("Blackened steel", (0, PORCH - 0.42, 0.161), (1.28, 0.56, 0.018), omit="bottom")


# ---- the concrete blade ----

def blade(m, width, depth):
    """Poured in panels: open joints, tie holes, a slot window and a steel capping."""
    half = depth / 2
    slot = (-2.2, 0.75, 0.72, 2.2)
    cuts, lifts = (-half, -1.15, 1.2, half), (0, HEAD, BLADE_TOP)
    with m.face("left", width, depth):
        # Dark core behind the open joints, cut back round the slot window.
        m.wall("Blackened steel", 0.02 - half, half - 0.02, 0, BLADE_TOP - 0.02, [(slot[0], slot[1] - 0.05, slot[2] + 0.1, slot[3] + 0.1)], 0.01, y=0.03)
        for a, b in zip(cuts, cuts[1:]):
            for low, high in zip(lifts, lifts[1:]):
                gap = 0.008
                left, right = a + (gap if a > -half else 0), b - (gap if b < half else 0)
                holes = [slot] if a < slot[0] < b and low == 0 else []
                with shaded(m, "Board concrete", (m.rng.uniform(0.84, 1.0),) * 3):
                    m.wall("Board concrete", left, right, low + (gap if low else 0), high - gap, holes, 0.2)
                tie_holes(m, a, b, low, high, slot)
        m.frame_bars("Blackened steel", slot, 0.12, 0.04, 0.07, 1, (0.72,))
        m.panel("Clear glass", slot[0], slot[1] + 0.04, slot[2] - 0.08, slot[3] - 0.08, 0.16)
        m.room(slot, 0.22, 2.6, "library", True, 0, drop=0.55, margin=0.7, rise=0.2)
        for x in (2.35, 0.0):
            m.wall_light(x, 2.78, reach=1.9)
        ivy(m)
    with m.face("front", width, depth):
        m.wall("Board concrete", -half, -half + BLADE, 0, BLADE_TOP)
    with m.face("back", width, depth):
        m.wall("Board concrete", half - BLADE, half, 0, BLADE_TOP)
    with m.at((-width / 2 + BLADE, 0, 0), math.pi / 2):
        m.wall("Board concrete", -half, PORCH, FLOOR, BLADE_TOP)
        m.wall("Board concrete", PORCH, half, EDGE, BLADE_TOP)
    m.box("Blackened steel", (-width / 2 + BLADE / 2, 0, BLADE_TOP + 0.012), (BLADE + 0.05, depth + 0.05, 0.04), 0.006)


def tie_holes(m, a, b, low, high, slot):
    """Dark plugged cones where the formwork was bolted through."""
    with m.high():
        for x in (a + 0.45, b - 0.45):
            for z in (low + 0.55, low + 1.55, high - 0.45):
                if abs(x - slot[0]) < 0.6 or z > high - 0.3:
                    continue
                ring = [(x + math.cos(t * math.tau / 8) * 0.026, -0.009, z + math.sin(t * math.tau / 8) * 0.026) for t in range(8)]
                m.add("Concrete", ring, [tuple(range(8))], [(0, -1, 0)] * 8, tint=(0.16,) * 3)


# ---- walnut ----

def battens(m, x0, x1, z0, z1, skip=(), pitch=0.15):
    """Cover strips over the board joints. They stop around the rectangles in `skip` (x0, x1, z0, z1)."""
    count = round((x1 - x0) / pitch)
    for index in range(count + 1):
        x = x0 + (x1 - x0) * index / count
        spans = [(z0, z1)]
        for a, b, c, d in skip:
            if a - 0.03 < x < b + 0.03:
                spans = [piece for low, high in spans for piece in ((low, min(high, c)), (max(low, d), high)) if piece[1] - piece[0] > 0.05]
        for low, high in spans:
            m.box("Walnut", (x, -0.02, (low + high) / 2), (0.045, 0.04, high - low), omit="back top bottom", tint=(m.rng.uniform(0.75, 1.0),) * 3)


def porch(m):
    x, z, wide, tall = DOOR
    left, right = -3.12, BAY
    boxes = (-2.45, -1.43, 0.86, 1.98)
    with m.at((0, PORCH, 0)):
        m.wall("Walnut", left, right, FLOOR, HEAD, [DOOR], 0.22)
        battens(m, left + 0.06, right - 0.05, FLOOR + 0.09, HEAD - 0.03, [(x - wide / 2 - 0.06, x + wide / 2 + 0.06, 0, z + tall + 0.07), boxes])
        m.box("Blackened steel", ((left - wide / 2) / 2, -0.03, FLOOR + 0.045), (-wide / 2 - left, 0.06, 0.09), omit="back bottom")
        # Steel lining round the opening.
        for side in (-1, 1):
            m.box("Blackened steel", (side * (wide / 2 + 0.02), 0.06, z + tall / 2), (0.04, 0.26, tall), omit="back bottom")
        m.box("Blackened steel", (0, 0.06, z + tall + 0.02), (wide + 0.08, 0.26, 0.04), omit="back")
        # Scallops from the soffit downlights.
        with shaded(m, "Light wash", WALNUT_GLOW):
            for x in (-2.4, -1.4):
                m.wash(x, HEAD - 0.05, 1.5, 2.6, up=False, y=-0.052, strength=0.4)
            # Bounce from the lit soffit, strongest at the head of the wall. It sits behind the battens, which keeps their relief.
            for x0, x1, low, share in ((left, -1.2, 1.9, 0.99), (-1.2, right, z + tall + 0.05, 0.75)):
                m.quad("Light wash", (x0, -0.012, low), (x1, -0.012, low), (x1, -0.012, HEAD - 0.03), (x0, -0.012, HEAD - 0.03),
                       uvs=[(0.75, share), (0.75, share), (0.75, 0.5), (0.75, 0.5)], tint=(0.32,) * 3)
        entrance(m)
        post_boxes(m, *boxes)
        # Door-entry panel with a lit call button.
        m.box("Bronze", (-1.29, -0.05, 1.42), (0.13, 0.03, 0.34), 0.004, "back")
        with m.high():
            m.box("Blackened steel", (-1.29, -0.066, 1.50), (0.09, 0.008, 0.10), omit="back")
            m.tube("Amber light", [(-1.29, -0.066, 1.33), (-1.29, -0.074, 1.33)], 0.014, 10)


def entrance(m):
    """One solid walnut pivot leaf with a vision slit, between two full-height sidelights."""
    x, z, wide, tall = DOOR
    y, leaf, foot = 0.12, 1.24, z + 0.03
    m.frame_bars("Blackened steel", DOOR, y, 0.05, 0.10)
    for side in (-1, 1):
        m.box("Blackened steel", (side * (leaf / 2 + 0.025), y + 0.03, z + tall / 2), (0.05, 0.10, tall - 0.1), omit="back top bottom")
        m.panel("Clear glass", side * (wide / 2 + leaf / 2) / 2, z + 0.05, (wide - leaf) / 2 - 0.09, tall - 0.1, y + 0.05)
    # Leaf: four pieces around the slit. It turns about the pivots, 140 mm in from its left edge.
    height, slit, low, high = tall - 0.09, 0.11, 0.55, 2.2
    with m.leaf("Contact_Leaf", (0.14 - leaf / 2, y + 0.02, z)):
        centre = 0.27
        a, b, c, d = -leaf / 2 + 0.006, centre - slit / 2, centre + slit / 2, leaf / 2 - 0.006
        for x0, x1, z0, z1 in ((a, b, 0, height), (c, d, 0, height), (b, c, 0, low), (b, c, high, height)):
            m.box("Walnut", ((x0 + x1) / 2, y + 0.02, foot + (z0 + z1) / 2), (x1 - x0, 0.06, z1 - z0), omit="back top bottom", tint=(0.86, 0.8, 0.78))
        m.panel("Clear glass", centre, foot + low, slit, high - low, y + 0.02)
        m.box("Bronze", (0, y - 0.014, foot + 0.10), (leaf - 0.03, 0.008, 0.2), omit="back")
        # Full-height pull on stand-offs.
        pull = 0.45
        m.box("Bronze", (pull, y - 0.075, foot + 1.25), (0.035, 0.022, 1.9), 0.004)
        with m.high():
            for up in (0.45, 1.25, 2.05):
                m.tube("Bronze", [(pull, y - 0.01, foot + up), (pull, y - 0.066, foot + up)], 0.011, 8, caps=False)
    with m.high():
        for at in (0.0, height):
            m.box("Brushed steel", (-leaf / 2 + 0.14, y - 0.012, foot + abs(at - 0.03)), (0.16, 0.012, 0.05), 0.003, "back")
    m.box("Brushed steel", (0, y - 0.02, z + 0.014), (wide - 0.1, 0.2, 0.024), omit="bottom back left right")
    m.room((0, z + 0.012, wide, tall), y + 0.12, 2.85, "lobby", True, 0, margin=0.08, rise=0.35, props=False)


def post_boxes(m, x0, x1, z0, z1, columns=3, rows=4):
    """The pavilion's post wall: numbered bronze lockers in a steel case."""
    m.box("Blackened steel", ((x0 + x1) / 2, -0.045, (z0 + z1) / 2), (x1 - x0, 0.09, z1 - z0), 0.008, "back")
    # Hooded picture light above the case.
    m.box("Bronze", ((x0 + x1) / 2, -0.12, z1 + 0.05), (x1 - x0 + 0.06, 0.24, 0.025), 0.004, "back")
    m.box("Bronze", ((x0 + x1) / 2, -0.232, z1 + 0.025), (x1 - x0 + 0.06, 0.015, 0.06), omit="back")
    m.strip((x0 + 0.03, -0.20, z1 + 0.028), (x1 - 0.03, -0.20, z1 + 0.028), 0.016)
    with shaded(m, "Light wash", (1.0, 0.72, 0.5)):
        for x in (x0 + 0.27, x1 - 0.27):
            m.wash(x, z1 + 0.03, 0.9, 1.15, up=False, y=-0.125, strength=0.4)
    wide, tall = (x1 - x0 - 0.05) / columns, (z1 - z0 - 0.05) / rows
    for column in range(columns):
        for row in range(rows):
            x, z = x0 + 0.025 + wide * (column + 0.5), z0 + 0.025 + tall * (row + 0.5)
            shade = m.rng.uniform(0.72, 1.0)
            m.box("Bronze", (x, -0.095, z), (wide - 0.014, 0.022, tall - 0.014), 0.005, "back", tint=(shade,) * 3)
            with m.high():
                m.box("Blackened steel", (x, -0.108, z + tall * 0.2), (wide * 0.62, 0.008, 0.026), omit="back")
                m.box("Bronze", (x, -0.116, z + tall * 0.2 + 0.024), (wide * 0.68, 0.022, 0.012), omit="back")
                m.box("Brushed steel", (x - wide * 0.2, -0.108, z - tall * 0.22), (0.07, 0.006, 0.03), omit="back")
                m.tube("Brushed steel", [(x + wide * 0.3, -0.106, z - tall * 0.22), (x + wide * 0.3, -0.114, z - tall * 0.22)], 0.012, 8)


# ---- the glazed lounge ----

def lounge(m):
    """Frameless glass corner: posts stand back from it and the panes meet edge to edge."""
    height = HEAD - FLOOR
    front, right = SIDE - BAY, LOUNGE_BACK - GLASS
    for start, end, posts in (((BAY, PORCH), (BAY, GLASS), (0.03,)), ((BAY, GLASS), (SIDE, GLASS), (0.03, 0.5)), ((SIDE, GLASS), (SIDE, LOUNGE_BACK), (0.26, 0.51, 0.75, 0.99))):
        frame, length = run(m, start, end)
        with frame:
            m.panel("Clear glass", length / 2, FLOOR, length, height, 0.01)
            m.box("Blackened steel", (length / 2, 0.015, FLOOR + 0.03), (length, 0.07, 0.06), omit="back bottom")
            for share in posts:
                m.box("Blackened steel", (length * share, 0.045, FLOOR + height / 2), (0.036, 0.11, height), omit="top bottom")
    walls = m.groups["Core", "Rooms"].faces
    first = len(walls)
    m.room(((BAY + SIDE) / 2, FLOOR + 0.012, front - 0.08, height - 0.012), GLASS + 0.03, right - 0.09, "lounge", True, 0, margin=0, rise=0)
    points = m.groups["Core", "Rooms"].points
    if any(points[i].x < SIDE - 0.1 for i in walls[first + 2]):
        raise ValueError("Contact: Module.room() no longer builds its right wall third")
    del walls[first + 2]  # The third face is the room's right wall. This side is glass, so visitors see out through the corner.
    # The short return at the rear of the glass box.
    frame, length = run(m, (SIDE, LOUNGE_BACK), (CORE, LOUNGE_BACK))
    with frame:
        m.wall("Walnut", 0, length, FLOOR, HEAD)
    furnish(m)


def cushion(m, at, size, shade, radius=0.05):
    """Rounded block with the lounge's lamplight painted on. Room pictures are unlit, so furniture must be too."""
    half = [value / 2 for value in size]
    radius = min(radius, *half)
    u, v = m._room_uv(1, "blind", 0.5, 0.5)
    points, normals, tints, faces = [], [], [], []
    for axis in range(3):
        one, two = (axis + 1) % 3, (axis + 2) % 3
        for sign in (-1, 1):
            if axis == 2 and sign < 0:
                continue
            start = len(points)
            stops = lambda limit: (-limit, radius - limit, limit - radius, limit)
            for a in stops(half[one]):
                for b in stops(half[two]):
                    spot = Vector((0, 0, 0))
                    spot[axis], spot[one], spot[two] = sign * half[axis], a, b
                    core = Vector([max(radius - h, min(h - radius, c)) for c, h in zip(spot, half)])
                    normal = (spot - core).normalized()
                    lit = 0.30 + 0.55 * max(0, normal.z) + 0.22 * max(0, normal.y) + 0.10 * max(0, normal.x)
                    points.append(Vector(at) + core + normal * radius)
                    normals.append(normal)
                    tints.append(tuple(lit * channel for channel in shade))
            faces += [(start + i * 4 + j, start + i * 4 + j + 1, start + i * 4 + j + 5, start + i * 4 + j + 4) for i in range(3) for j in range(3)]
    m.add("Rooms", points, faces, normals, [(u, v)] * len(points), tint=tints)


def furnish(m):
    """Two armchairs, a low round table and a rug close to the glass, for parallax."""
    leather, wood, dark, wool = (0.74, 0.62, 0.54), (0.62, 0.46, 0.36), (0.10, 0.10, 0.12), (0.62, 0.78, 0.98)
    z = FLOOR + 0.02
    cushion(m, (2.32, -1.55, z + 0.006), (1.8, 2.5, 0.012), (0.34, 0.40, 0.48), 0.006)

    def armchair():
        cushion(m, (0, 0.04, 0.33), (0.60, 0.62, 0.20), leather, 0.06)
        with m.at((0, -0.31, 0)):
            cushion(m, (0, 0, 0.55), (0.60, 0.17, 0.62), leather, 0.07)
        for side in (-1, 1):
            cushion(m, (side * 0.35, 0, 0.40), (0.13, 0.70, 0.40), leather, 0.055)
            for deep in (-0.27, 0.27):
                cushion(m, (side * 0.33, deep, 0.10), (0.035, 0.035, 0.22), dark, 0.01)

    for x, y, yaw in ((2.72, -2.45, 0.45), (1.92, -0.75, 2.75)):
        with m.at((x, y, z), yaw):
            m.lod(lambda: (armchair(), cushion(m, (0.06, -0.17, 0.56), (0.36, 0.13, 0.30), wool, 0.06)),
                  lambda: (cushion(m, (0, 0, 0.30), (0.76, 0.70, 0.30), leather), cushion(m, (0, -0.30, 0.55), (0.76, 0.16, 0.62), leather)))
    with m.high():
        for turn in range(3):
            c, s = math.cos(turn * math.tau / 3), math.sin(turn * math.tau / 3)
            cushion(m, (2.35 + c * 0.2, -1.62 + s * 0.2, z + 0.18), (0.03, 0.03, 0.36), dark, 0.008)
        cushion(m, (2.35, -1.62, z + 0.385), (0.62, 0.62, 0.035), wood, 0.016)
        cushion(m, (2.44, -1.56, z + 0.418), (0.21, 0.28, 0.028), (1.0, 0.95, 0.9), 0.006)
        cushion(m, (2.17, -1.74, z + 0.445), (0.075, 0.075, 0.085), (0.95, 0.95, 1.0), 0.025)


# ---- rear and right side ----

def rear(m):
    """Walnut core behind a planted strip, then the service side."""
    frame, length = run(m, (CORE, LOUNGE_BACK), (CORE, REAR))
    window = (1.45, 1.15, 1.7, 1.25)
    with frame:
        m.wall("Walnut", 0, length, FLOOR, HEAD, [window], 0.2, "Blackened steel")
        battens(m, 0.05, length - 0.05, FLOOR, HEAD - 0.03, [(window[0] - window[2] / 2 - 0.05, window[0] + window[2] / 2 + 0.05, 1.1, 2.45)])
        m.window(window, 0.2, 2, sill="Blackened steel", kind="late shift", lit=True, blind=0.25, drop=0.9, depth=2.3, margin=0.1, rise=0.3)
    frame, length = run(m, (CORE, REAR), (-3.12, REAR))
    service = (4.5, FLOOR, 1.0, 2.2)
    with frame:
        m.wall("Walnut", 0, length, FLOOR, HEAD, [service], 0.15)
        battens(m, 0.05, length - 0.05, FLOOR, HEAD - 0.03, [(3.95, 5.05, 0, 2.42), (1.2, 2.2, 0.45, 1.25)])
        m.door(service[0], FLOOR, 1.0, 2.2, 0.08, leaves=1, transom=0, solid=True, handle="Brushed steel", room=None)
        m.panel("Blackened steel", service[0], FLOOR, 1.0, 2.2, 0.145)
        m.vent(1.7, 0.5, 0.9, 0.7)
        with m.at((0, -0.035, 0)), shaded(m, "Light wash", WALNUT_GLOW):
            m.wall_light(3.55, 2.6)
        m.downpipe(0.35, FLOOR, 4.2, -0.07, 0.035)


# ---- under and over the roof ----

def clerestory(m):
    """A lit glass band between the walls and the soffit, with steel posts carrying the roof."""
    path = [(-3.12, PORCH), (BAY, PORCH), (BAY, GLASS), (SIDE, GLASS), (SIDE, LOUNGE_BACK), (CORE, LOUNGE_BACK), (CORE, REAR), (-3.12, REAR)]
    m.extrude("Blackened steel", ((0, -0.02), (0.045, -0.02), (0.045, 0.02), (0.012, 0.02), (0.012, 0.09), (0.045, 0.09), (0.045, 0.12), (-0.10, 0.12)),
              [(*point, HEAD) for point in path])
    low, tall = HEAD + 0.12, SOFFIT - HEAD - 0.12
    # The lit lining is the same path set 0.4 m in: legs grow into inside corners and shrink from outside ones.
    grow = (0.35, 0.4, -0.4, -0.4, -0.4, 0.4, -0.4, 0.35)
    for start, end, before, after in zip(path, path[1:], grow, grow[1:]):
        frame, length = run(m, start, end)
        with frame:
            m.panel("Clear glass", length / 2, low, length, tall, 0.02)
            m.box("Blackened steel", (length / 2, 0.03, SOFFIT - 0.03), (length, 0.06, 0.06), omit="back top left right")
            count = max(1, round(length / 1.0))
            for index in range(1, count):
                m.box("Blackened steel", (length * index / count, 0.04, low + tall / 2), (0.035, 0.09, tall), omit="back top bottom")
            # Lit slats inside, borrowed from the plain left part of the lobby picture.
            whole = length + before + after
            pieces = max(1, round(whole / 0.9))
            for index in range(pieces):
                a, b = (whole * step / pieces - before for step in (index, index + 1))
                uvs = [m._room_uv(4, "back", u, v) for u, v in ((0.02, 0.58), (0.29, 0.58), (0.29, 0.98), (0.02, 0.98))]
                shade = [(0.95, 0.95, 0.95)] * 2 + [(0.62, 0.58, 0.55)] * 2
                m.quad("Rooms", (a, 0.4, low), (b, 0.4, low), (b, 0.4, SOFFIT), (a, 0.4, SOFFIT), uvs=uvs, tint=shade)


def glow(m, corners, strength):
    """An elongated pool of lamplight on any flat surface."""
    m.quad("Light wash", *corners, uvs=[(0.505, 0.01), (0.995, 0.01), (0.995, 0.99), (0.505, 0.99)], tint=(strength,) * 3)


def beam(m, *corners):
    """Even glow along a light slot, fading across it."""
    with shaded(m, "Light wash", WALNUT_GLOW):
        m.quad("Light wash", *corners, uvs=[(0.75, 0.01), (0.75, 0.01), (0.75, 0.99), (0.75, 0.99)], tint=(0.5,) * 3)


def roof(m):
    """Walnut soffit rising to a thin concrete rim, with a light slot set in from the edge."""
    x0, x1, y0, y1 = -3.12, 4.35, -4.65, 4.1
    inner = ((x0, -3.5), (3.5, -3.5), (3.5, 3.5), (x0, 3.5))
    outer = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    level = lambda points, z: [(x, y, z) for x, y in points]
    # Held back a little: the game's door light hangs close below it.
    m.quad("Walnut", *reversed(level(inner, SOFFIT)), tint=(0.62, 0.62, 0.66))
    low, high = level(inner, SOFFIT), level(outer, EDGE)
    for index in range(3):  # front, right and rear; the blade closes the left side
        m.quad("Walnut", low[index], low[index + 1], high[index + 1], high[index])
    for near, far in ((y0, -3.5), (y1, 3.5)):  # raw ends beside the blade
        m.add("Concrete", [(x0, near, EDGE), (x0, far, SOFFIT), (x0, far, EDGE + RIM), (x0, near, EDGE + RIM)], [(0, 1, 2, 3)], [(-1, 0, 0)] * 4)
    profile = ((-0.05, 0.0), (0.0, 0.0), (0.0, 0.035), (-0.02, 0.035), (-0.02, RIM - 0.012), (-0.032, RIM), (-0.30, RIM + 0.01))
    path = [(*point, EDGE) for point in (outer[0], outer[1], outer[2], outer[3])]
    m.extrude("Concrete", profile[2:], path)
    m.extrude("Blackened steel", profile[:4], path)
    m.slab("Concrete", [(x0, y0 + 0.28), (x1 - 0.28, y0 + 0.28), (x1 - 0.28, y1 - 0.28), (x0, y1 - 0.28)], EDGE + RIM + 0.02, tint=(0.5,) * 3)
    # Light slot 0.32 m in from the rim, with its glow on the walnut.
    inset, z = 0.32, lambda y: SOFFIT + (EDGE - SOFFIT) * y
    lift = z(1 - inset / 1.15) - 0.012
    m.strip((x0 + 0.05, y0 + inset, lift), (x1 - inset, y0 + inset, lift), 0.022)
    m.strip((x1 - inset, y0 + inset, z(1 - inset / 0.85) - 0.012), (x1 - inset, y1 - inset, z(1 - inset / 0.85) - 0.012), 0.022)
    lift = z(1 - inset / 0.6) - 0.012
    m.strip((x1 - inset, y1 - inset, lift), (x0 + 0.05, y1 - inset, lift), 0.022)
    for x, y in ((-2.4, -3.0), (-1.2, -3.0), (0, -3.0), (0.95, -3.0)):
        m.downlight(x, y, SOFFIT - 0.004)
    # Lamplight painted on the walnut, so the soffit glows even where the game has no lamp to spare.
    front = lambda y: SOFFIT + (-3.5 - y) * (EDGE - SOFFIT) / 1.15 - 0.014
    side = lambda x: SOFFIT + (x - 3.5) * (EDGE - SOFFIT) / 0.85 - 0.014
    back = lambda y: SOFFIT + (y - 3.5) * (EDGE - SOFFIT) / 0.6 - 0.014
    # Neighbouring glows meet on the mitre lines of the soffit.
    corner_x = lambda y: 3.5 + (abs(y) - 3.5) * 0.85 / (1.15 if y < 0 else 0.6)
    corner_y = lambda x, run: math.copysign(3.5 + (x - 3.5) * abs(run) / 0.85, run)
    a, b = -3.52, -4.62
    beam(m, (x0, a, front(a)), (corner_x(a), a, front(a)), (corner_x(b), b, front(b)), (x0, b, front(b)))
    a, b = 3.515, 4.32
    beam(m, (a, corner_y(a, -1.15), side(a)), (a, corner_y(a, 0.6), side(a)), (b, corner_y(b, 0.6), side(b)), (b, corner_y(b, -1.15), side(b)))
    a, b = 3.52, 4.07
    beam(m, (corner_x(a), a, back(a)), (x0, a, back(a)), (x0, b, back(b)), (corner_x(b), b, back(b)))
    # Spill over the porch ceiling.
    with shaded(m, "Light wash", WALNUT_GLOW):
        glow(m, [(x0, PORCH - 0.05, SOFFIT - 0.014), (1.9, PORCH - 0.05, SOFFIT - 0.014), (1.9, -3.49, SOFFIT - 0.014), (x0, -3.49, SOFFIT - 0.014)], 0.28)
    # Rooflight over the lobby and an extract cowl, for anyone looking down.
    deck = EDGE + RIM + 0.02
    m.box("Blackened steel", (-0.1, -0.7, deck + 0.13), (1.5, 1.5, 0.26), 0.012, "top bottom")
    m.slab("Rooms", [(-0.8, -1.4), (0.6, -1.4), (0.6, 0.0), (-0.8, 0.0)], deck + 0.12,
           uvs=[m._room_uv(4, "ceiling", u, v) for u, v in ((0.1, 0.1), (0.9, 0.1), (0.9, 0.9), (0.1, 0.9))])
    m.slab("Clear glass", [(-0.82, -1.42), (0.62, -1.42), (0.62, 0.02), (-0.82, 0.02)], deck + 0.25)
    with m.high():
        m.box("Blackened steel", (-0.1, -0.7, deck + 0.27), (0.05, 1.5, 0.04), omit="bottom")
        m.lathe("Brushed steel", ((0.09, 0), (0.09, 0.32), (0.16, 0.34), (0.16, 0.42), (0.0, 0.50)), (1.9, 2.0, deck), 12)


# ---- mast ----

def mast(m, x, y):
    base, top = BLADE_TOP + 0.03, 11.0
    m.box("Blackened steel", (x, y, base + 0.015), (0.32, 0.32, 0.03), 0.004, "bottom")
    with m.high():
        for dx in (-0.12, 0.12):
            for dy in (-0.12, 0.12):
                m.tube("Brushed steel", [(x + dx, y + dy, base + 0.03), (x + dx, y + dy, base + 0.06)], 0.014, 6)
        for turn in range(4):
            c, s = math.cos(turn * math.pi / 2), math.sin(turn * math.pi / 2)
            m.quad("Blackened steel", (x + c * 0.07, y + s * 0.07, base + 0.03), (x + c * 0.15, y + s * 0.15, base + 0.03),
                   (x + c * 0.075, y + s * 0.075, base + 0.30), (x + c * 0.065, y + s * 0.065, base + 0.30))
    span = top - base
    m.lathe("Blackened steel", ((0.075, 0), (0.075, span * 0.34), (0.082, span * 0.345), (0.082, span * 0.36), (0.055, span * 0.365), (0.052, span * 0.68),
                                (0.058, span * 0.685), (0.058, span * 0.70), (0.034, span * 0.705), (0.028, span - 0.32)), (x, y, base), 12)
    m.lathe("Bronze", ((0.028, 0), (0.06, 0.03), (0.06, 0.05)), (x, y, top - 0.32), 12)
    m.lathe("Amber light", ((0.045, 0), (0.05, 0.03), (0.05, 0.17), (0.035, 0.21)), (x, y, top - 0.27), 12)
    m.lathe("Bronze", ((0.062, 0), (0.062, 0.025), (0.0, 0.06)), (x, y, top - 0.06), 12)
    # Three pairs of dipoles, shorter towards the tip.
    for index, (z, reach) in enumerate(((8.6, 0.62), (9.15, 0.46), (9.65, 0.32))):
        m.tube("Blackened steel", [(x - reach, y, z), (x + reach, y, z)], 0.014, 6)


# ---- planting ----

def grass(m, x, y, z, height, count, spread, rng):
    """Arching ornamental grass."""
    for _ in range(count):
        turn, lean = rng.uniform(0, math.tau), rng.uniform(0.15, 0.75)
        out, side = Vector((math.cos(turn), math.sin(turn), 0)), Vector((-math.sin(turn), math.cos(turn), 0))
        tall, wide = height * rng.uniform(0.6, 1.1), 0.011 if m.tier == "HighOnly" else 0.03
        foot = Vector((x, y, z)) + out * rng.uniform(0, spread)
        middle, tip = foot + out * tall * lean * 0.35 + Vector((0, 0, tall * 0.7)), foot + out * tall * lean + Vector((0, 0, tall * (1 - lean * 0.35)))
        normal = (out * 0.5 + Vector((0, 0, 0.8))).normalized()
        tone = rng.uniform(0.55, 1.0)
        m.add("Leaves", [foot - side * wide, foot + side * wide, middle + side * wide * 0.8, middle - side * wide * 0.8, tip], [(0, 1, 2, 3), (3, 2, 4)],
              [normal] * 5, [LEAF_TEXEL] * 5, [(tone * 0.3, tone * 0.32, tone * 0.2)] * 2 + [(tone * 0.95, tone, tone * 0.6)] * 3)


def ivy(m):
    """Ivy trailing down the rear of the blade from its top edge. Drawn in the left elevation's frame."""
    rng = random.Random(11)
    x = -3.4
    while x < -0.4:
        z, end = BLADE_TOP + 0.05, BLADE_TOP - rng.uniform(0.5, 1.9) * (1 - max(0, x + 1.4) * 0.6)
        while z > end:
            m.leaf_cards((x + rng.uniform(-0.06, 0.06), -0.05, z), (0.13, 0.05, 0.16), 4, 0.30, rng.randrange(9999), 0.6)
            z -= 0.21
        x += rng.uniform(0.13, 0.24)


def planting(m):
    rng = random.Random(7)
    # Planted strip beside the core, held by a steel edge.
    m.box("Blackened steel", (3.2, 2.0, 0.27), (0.6, 2.72, 0.36), omit="top bottom")
    m.slab("Planting soil", [(2.92, 0.66), (3.48, 0.66), (3.48, 3.34), (2.92, 3.34)], 0.40)
    for y in (0.95, 1.5, 2.6, 3.1):
        m.lod(lambda: grass(m, 3.2, y, 0.4, 0.75, 90, 0.10, rng), lambda: grass(m, 3.2, y, 0.4, 0.75, 22, 0.10, rng))
    m.leaf_cards((3.2, 2.05, 0.62), (0.24, 0.35, 0.28), 26, 0.42, 5)
    # Rain chain from the roof into the bed.
    x, y = 3.2, 3.05
    with m.high():
        for index in range(23):
            m.lathe("Bronze", ((0.012, 0), (0.034, 0.075), (0.030, 0.075), (0.008, 0.02)), (x, y, 0.45 + index * 0.165), 8)
    m.tube("Bronze", [(x, y, 0.42), (x, y, SOFFIT)], 0.005, 6, caps=False)
    # Turned concrete pot at the end of the blade.
    x, y = -2.72, -3.12
    m.lathe("Concrete", ((0.20, 0), (0.29, 0.44), (0.30, 0.47), (0.30, 0.50), (0.265, 0.50), (0.255, 0.42)), (x, y, FLOOR), 24, tint=(0.62,) * 3)
    m.slab("Planting soil", [(x + math.cos(t * math.tau / 10) * 0.265, y + math.sin(t * math.tau / 10) * 0.265) for t in range(10)], FLOOR + 0.44)
    m.lod(lambda: grass(m, x, y, FLOOR + 0.44, 0.95, 150, 0.12, rng), lambda: grass(m, x, y, FLOOR + 0.44, 0.95, 34, 0.12, rng))


def lamps(m):
    m.lamp((-1.2, -3.3, 3.0), 90)
    m.lamp((2.4, -4.4, 3.4), 90)
    m.lamp((0, -5.0, 3.4), 150)
    # Light spilling onto the wet paving from the plinth strip and the lounge.
    glow(m, [(-3.6, -4.5, 0.012), (3.9, -4.5, 0.012), (3.9, -3.3, 0.012), (-3.6, -3.3, 0.012)], 0.4)
    glow(m, [(1.0, -5.6, 0.02), (4.6, -5.6, 0.02), (4.6, -2.6, 0.02), (1.0, -2.6, 0.02)], 0.35)


def tone(m, finish, factors):
    """Shift one finish's colour through its vertex tint: this walnut is browner and drier than the shared scan."""
    for (_, name), group in m.groups.items():
        if name == finish:
            group.tints[:] = [tuple(a * b for a, b in zip(tint, factors)) for tint in group.tints]
