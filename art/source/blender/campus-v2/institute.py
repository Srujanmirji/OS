"""The Institute: a limestone campus hall with a two-storey colonnade between rusticated corner pavilions.

Front to back: an inset granite stair in a podium, four fluted columns (a wide centre bay, then
narrow ones), the porch, and a wall of two-storey window bays joined by bronze spandrels. A deep
cornice hides the foot of a set-back attic, where two lit studios flank the clock.
Everything below 2.4 m stays within 0.12 m of the footprint, so the collider needs no changes.
"""
import math

FLOOR = 0.45                     # porch and ground floor
SOFFIT = 6.0                     # underside of the architrave
TERRACE = 7.22
ATTIC_TOP = 8.95
PORCH = 1.9                      # the wall stands this far behind the footprint edge
PAVILION = 1.12                  # width of a corner pavilion
STAIR = 1.9                      # half width of the stair opening in the podium
COLUMNS = (-3.84, -2.3, 2.3, 3.84)
COLUMN_Y, RADIUS = -3.6, 0.27
WINDOWS = (3.07, 4.61)           # bay centres each side of the door
SILL, HEAD = 0.95, 5.7           # a bay is one opening through both storeys
SPANDREL, UPPER = 3.45, 4.05
REVEAL = 0.34

BASE = ((0.03, 0), (0.03, 0.34), (0.045, 0.36), (0.05, 0.39), (0.05, 0.435), (0.035, 0.45), (-0.10, 0.45))
ENTABLATURE = ((-0.10, 0), (0.04, 0), (0.04, 0.20), (0.065, 0.20), (0.065, 0.41), (0.09, 0.44), (0.10, 0.49), (0.04, 0.51), (0.04, 0.80),
               (0.07, 0.82), (0.09, 0.86), (0.09, 0.98), (0.12, 1.0), (0.40, 1.0), (0.40, 1.10), (0.43, 1.12), (0.49, 1.19),
               (0.52, 1.25), (0.52, 1.28), (-0.28, 1.32), (-0.28, 1.20))
ATTIC_EAVES = ((0, 0), (0.42, 0), (0.42, 0.09), (0.45, 0.11), (0.45, 0.20), (-0.30, 0.26))

VIEWS = {
    "plaza": ("plaza", (0, -26, 1.75), (0, 0, 3.6), 35),
    "left": ("left", (-15, -15, 3.2), (0, 0, 3.9), 35),
    "right": ("right", (15.5, -7, 1.65), (0, 0, 3.9), 30),
    "back": ("back", (8, 17, 3), (0, 0, 3.8), 35),
    "porch": ("porch", (3.2, -6.2, 1.65), (-1.6, -2.1, 2.7), 24),
    "ceiling": ("ceiling", (0.5, -4.6, 1.65), (-4.6, -2.9, 5.9), 28),
    "side": ("side", (13, 0.5, 1.65), (0, 0.5, 3.4), 28),
    "planter": ("planter", (4.2, -5.6, 1.5), (3.6, -2.1, 1.0), 32),
    "clock": ("clock", (1.5, -13, 5), (0, -2.7, 8.2), 60),
    "stair": ("stair", (-3.4, -6.0, 1.5), (-0.6, -3.6, 0.3), 30),
    "column": ("column", (0.6, -6.4, 1.65), (3.3, -2.6, 1.9), 32),
}


def build(kit):
    width, _, depth = kit.size("institute")
    m = kit.module("Institute")
    podium(m, width, depth)
    pavilions(m, width, depth)
    porch_wall(m, width, depth)
    entrance(m, width, depth)
    for x in COLUMNS:
        column(m, x)
    sides(m, width, depth)
    back(m, width, depth)
    entablature(m, width, depth)
    attic(m)
    sun_block(m, (-5.85, -3.9, 0.1), (6.3, 3.4, 7.1))
    sun_block(m, (-5.0, -2.45, 7.3), (5.1, 2.9, 8.92))
    porch_furniture(m, depth)
    sign(m, depth)
    lamplight(m, depth)
    return kit.finish(m)


def sun_block(m, low, high):
    """Inward-facing back, left side and lid behind the walls, invisible from outside.

    The game's shadow map draws only surfaces that face away from the light, so without these the
    low sun (behind and to the left) passes through the one-sided walls and lights the porch.
    They cross some rooms, always facing away from that room's window. Keep "Roof" front-sided.
    """
    (x0, y0, z0), (x1, y1, z1) = low, high
    for corners, normal in (([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, -1, 0)),
                            ([(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)], (1, 0, 0)),
                            ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, -1))):
        m.add("Roof", corners, [(0, 1, 2, 3)], [normal] * 4)


# ---- ground ----

def podium(m, width, depth):
    """Granite base all the way round, with the stair cut into it and flush porch paving."""
    x, y, inner = width / 2, depth / 2, -depth / 2 + 1.02
    wall = -depth / 2 + PORCH
    m.extrude("Granite", BASE, [(STAIR, inner), (STAIR, -y), (x, -y), (x, 0), (x, y), (0, y), (-3.62, y)])
    m.extrude("Granite", BASE, [(-4.78, y), (-x, y), (-x, 0), (-x, -y), (-STAIR, -y), (-STAIR, inner)])
    for side in (-1, 1):
        m.slab("Granite", [(side * (STAIR + 0.08), -y + 0.08), (side * (x - 0.9), -y + 0.08), (side * (x - 0.9), wall), (side * (STAIR + 0.08), wall)], FLOOR)
    m.slab("Granite", [(-STAIR - 0.08, inner), (STAIR + 0.08, inner), (STAIR + 0.08, wall), (-STAIR - 0.08, wall)], FLOOR)
    m.steps(0, -y, 0, STAIR * 2 - 0.10, 3)
    for index in range(3):
        # A thin light under each nosing: it draws the stair in the wet paving.
        front, top = -y + index * 0.34 + 0.004, (index + 1) * 0.15 - 0.058
        m.strip((-STAIR + 0.18, front, top), (STAIR - 0.18, front, top), 0.006)
    for side in (-1, 1):
        rail(m, side * (STAIR - 0.18), -y)


def rail(m, x, front):
    """Bronze handrail that returns to its posts, so nothing can catch on it."""
    low, high = (front + 0.10, 0.93), (front + 1.16, 0.93 + 0.45)
    m.tube("Bronze", [(x, low[0], low[1] - 0.18), (x, low[0], low[1] - 0.04), (x, low[0] + 0.05, low[1]), (x, high[0] - 0.30, high[1] - 0.02),
                      (x, high[0] - 0.05, high[1]), (x, high[0], high[1] - 0.05), (x, high[0], high[1] - 0.18)], 0.021, 10)
    for y, z, foot in ((front + 0.22, 0.97, 0.15), (front + 0.98, 1.35, 0.45)):
        m.tube("Bronze", [(x, y, foot), (x, y, z)], 0.017, 8, caps=False)
        with m.high():
            m.lathe("Bronze", ((0.045, 0), (0.045, 0.012), (0.02, 0.02)), (x, y, foot), 12)


# ---- stone masses ----

def coursed_block(m, x0, x1, y0, y1, omit):
    """Rusticated masonry: one chamfered stone per 0.6 m course, so the joints are real grooves."""
    m.box("Limestone trim", ((x0 + x1) / 2, (y0 + y1) / 2, 0.525), (x1 - x0, y1 - y0, 0.15), 0.02, omit)
    for course in range(9):
        shade = 0.88 + 0.12 * m.rng.random()
        m.box("Limestone", ((x0 + x1) / 2, (y0 + y1) / 2, 0.9 + course * 0.6), (x1 - x0, y1 - y0, 0.6), 0.022, omit,
              tint=(shade, shade * 0.99, shade * 0.97))


def pavilions(m, width, depth):
    x, y = width / 2, depth / 2
    for side in (-1, 1):
        a, b = sorted((side * (x - PAVILION), side * (x + 0.03)))
        coursed_block(m, a, b, -y - 0.03, -y + PORCH + 0.02, "back")
        a, b = sorted((side * (x - 0.9), side * (x + 0.03)))
        coursed_block(m, a, b, y - 0.9, y + 0.03, "")
        with m.at((side * (x - PAVILION / 2 + 0.015), -y - 0.03, 0)):
            lantern(m, 2.86)
        with m.face("right" if side > 0 else "left", width + 0.06, depth):
            with m.at((-side * (y - PORCH / 2), 0, 0)):
                lantern(m, 2.86)


def lantern(m, z):
    """Tall bronze lantern: back plate, roof, floor, four bars and a slim glowing core."""
    m.box("Bronze", (0, -0.01, z), (0.20, 0.02, 0.86), 0.004, "back")
    m.box("Bronze", (0, -0.085, z + 0.36), (0.18, 0.15, 0.035), 0.008, "back")
    m.box("Bronze", (0, -0.085, z - 0.36), (0.18, 0.15, 0.035), 0.008, "back")
    m.box("Amber light", (0, -0.085, z), (0.055, 0.055, 0.62), omit="top bottom back")
    with m.high():
        for x in (-0.075, 0.075):
            for y in (-0.15, -0.03):
                m.box("Bronze", (x, y, z), (0.012, 0.012, 0.69), omit="top bottom")
        for rise in (-0.12, 0.12):
            m.box("Bronze", (0, -0.152, z + rise), (0.15, 0.008, 0.010), omit="back")
    m.wash(0, z + 0.2, 1.08, 2.4, True, 0.85, -0.026)
    m.wash(0, z - 0.2, 1.08, 1.9, False, 0.75, -0.026)


def masonry(m, cuts, z0, z1, openings=(), finish="Limestone", reveal=REVEAL):
    """Wall split at `cuts`, the outer edges of trim and surrounds.

    Occlusion is baked per vertex. Without the cuts, the dark corners hidden behind the trim
    would shade the whole visible panel beside it.
    """
    for a, b in zip(cuts, cuts[1:]):
        m.wall(finish, a, b, z0, z1, [o for o in openings if a < o[0] < b], reveal, "Limestone trim")


def cuts_for(ends, openings, margin=0.10):
    """Both ends of a wall plus the outside of every opening's surround."""
    return sorted([*ends, *(x + side * (width / 2 + margin) for x, _, width, _ in openings for side in (-1, 1))])


# ---- window bays ----

def bay_opening(x, width):
    return x, SILL, width, HEAD - SILL


def bay(m, x, width, kind=None, upper=None, **room):
    """Glazing for one two-storey bay; a fluted bronze panel hides the floor between the storeys.

    `kind` and `upper` name the rooms. Pass interior=False when a room behind several bays fills the view.
    """
    m.window((x, SILL, width, SPANDREL - SILL), REVEAL, 2, (0.74,), kind=kind, **room)
    m.window((x, UPPER, width, HEAD - UPPER), REVEAL, 2, sill=None, kind=upper, drop=0.4, **room)
    panel(m, x, width)
    surround(m, x, width)


def panel(m, x, width):
    y, middle, tall = REVEAL - 0.09, (SPANDREL + UPPER) / 2, UPPER - SPANDREL
    m.panel("Bronze", x, SPANDREL, width, tall, y)
    for edge in (SPANDREL + 0.03, UPPER - 0.03):
        m.box("Bronze", (x, y - 0.025, edge), (width, 0.05, 0.06), omit="back left right")
    with m.high():
        count = round(width / 0.11)
        for index in range(count):
            m.box("Bronze", (x - width / 2 + width * (index + 0.5) / count, y - 0.014, middle), (0.05, 0.028, tall - 0.14), omit="back")


def surround(m, x, width):
    """Shallow architrave with a small cornice over the head."""
    for side in (-1, 1):
        m.box("Limestone trim", (x + side * (width / 2 + 0.045), -0.02, (SILL + HEAD) / 2), (0.09, 0.05, HEAD - SILL), 0.01, "back bottom")
    m.box("Limestone trim", (x, -0.025, HEAD + 0.06), (width + 0.18, 0.06, 0.12), 0.01, "back")
    m.box("Limestone trim", (x, -0.05, HEAD + 0.145), (width + 0.28, 0.11, 0.05), 0.012, "back")


def porch_wall(m, width, depth):
    """The wall behind the columns: five bays, pilasters answering the columns, and a coffered ceiling."""
    edge, top = width / 2 - PAVILION, SOFFIT + 0.35
    with m.at((0, PORCH, 0)), m.face("front", width, depth):
        centres = [side * x for side in (-1, 1) for x in WINDOWS]
        steps = (1.46, 2.16, 3.70, 5.23, edge)
        cuts = [*(-x for x in reversed(steps)), *steps]
        masonry(m, cuts, FLOOR, HEAD + 0.18, [(0, FLOOR, 2.5, HEAD - FLOOR), *(bay_opening(x, 1.05) for x in centres)])
        masonry(m, cuts, HEAD + 0.18, top)
        backing(m, (-edge, edge), FLOOR, top)
        for x in centres:
            bay(m, x, 1.05, interior=False)
        middle = sum(WINDOWS) / 2
        for side, ground, upper in ((-1, "library", "office"), (1, "classroom", "late shift")):
            m.room((side * middle, SILL, 2.59, SPANDREL - SILL), REVEAL + 0.04, 2.9, ground, True, 0, 0.5)
            m.room((side * middle, UPPER, 2.59, HEAD - UPPER), REVEAL + 0.04, 2.9, upper, True, 0 if side < 0 else 0.22, 0.4)
        for x in COLUMNS:
            m.box("Limestone trim", (x, -0.04, (FLOOR + top) / 2), (0.28, 0.08, top - FLOOR), 0.012, "back bottom top")
            m.box("Limestone trim", (x, -0.055, FLOOR + 0.11), (0.34, 0.11, 0.22), 0.012, "back bottom")
        for a, b in ((-edge, -1.47), (1.47, edge)):
            m.extrude("Granite", ((0.03, 0), (0.03, 0.17), (0, 0.19)), [(a, 0, FLOOR), (b, 0, FLOOR)])
    front, wall = -depth / 2 + 0.8, -depth / 2 + PORCH
    m.quad("Limestone trim", (-edge, front, top), (-edge, wall, top), (edge, wall, top), (edge, front, top), tint=(0.9, 0.88, 0.85))
    for x in (*COLUMNS, -edge + 0.06, edge - 0.06):
        m.box("Limestone trim", (x, (front + wall) / 2, top - 0.11), (0.34, wall - front, 0.22), 0.02, "top front back")
    for x in (0, *(side * x for side in (-1, 1) for x in WINDOWS)):
        y = (front + wall) / 2
        m.downlight(x, y, top)
        m.pool(x, y, 0.55, FLOOR + 0.02, 0.45)
        # Light bounced back onto the coffer from the pale stone below.
        half = 1.9 if x == 0 else 0.6
        m.quad("Light wash", (x - half, front, top - 0.004), (x - half, wall, top - 0.004), (x + half, wall, top - 0.004), (x + half, front, top - 0.004),
               uvs=[(0.505, 0.01), (0.505, 0.99), (0.995, 0.99), (0.995, 0.01)], tint=(0.5,) * 3)
    for side in (-1, 1):
        # Closes the end of the coffer above the pavilion.
        m.quad("Limestone trim", *((side * (edge + 0.03), y, z) for y, z in ((front, SOFFIT), (wall, SOFFIT), (wall, top), (front, top))[::-side]))


def entrance(m, width, depth):
    """Bronze doors in a stone portal, with the great window above on the same width."""
    with m.at((0, PORCH, 0)), m.face("front", width, depth):
        m.door(0, FLOOR, 2.5, 2.45, REVEAL, transom=0.55, finish="Bronze", handle="Brushed steel", room_width=4.6, depth=3.0,
               opens={1: "Institute_Leaf"})
        m.window((0, UPPER, 2.5, HEAD - UPPER), REVEAL, 4, (0.7,), sill=None, kind="library", lit=True, blind=0, drop=0.4, margin=0.9, depth=2.9)
        panel(m, 0, 2.5)
        for side in (-1, 1):
            m.box("Limestone trim", (side * 1.35, -0.06, (FLOOR + HEAD) / 2), (0.20, 0.12, HEAD - FLOOR), 0.014, "back bottom")
            m.box("Granite", (side * 1.35, -0.07, FLOOR + 0.16), (0.23, 0.15, 0.32), 0.012, "back bottom")
            m.wall_light(side * 1.84, 2.85, reach=1.9)
        m.box("Limestone trim", (0, -0.07, HEAD + 0.09), (2.9, 0.14, 0.18), 0.014, "back")
        m.box("Limestone trim", (0, -0.11, HEAD + 0.21), (3.06, 0.22, 0.06), 0.014, "back")
        with m.high():
            # Entry phone, card reader and the dedication plate.
            m.box("Brushed steel", (1.72, -0.012, 1.60), (0.12, 0.024, 0.24), 0.005, "back")
            m.box("Blackened steel", (1.72, -0.026, 1.655), (0.085, 0.006, 0.075), omit="back")
            m.box("Blackened steel", (1.72, -0.028, 1.545), (0.06, 0.010, 0.06), 0.003, "back")
            m.box("Bronze", (-1.77, -0.012, 1.62), (0.34, 0.024, 0.46), 0.006, "back")
            for row in range(5):
                m.box("Brushed steel", (-1.77, -0.026, 1.76 - row * 0.065), (0.24 - 0.05 * (row % 2), 0.004, 0.014), omit="back")


# ---- columns ----

def column(m, x):
    """Fluted column under a square abacus. Low gets a plain tapered shaft."""
    r, height = RADIUS, SOFFIT - FLOOR
    at = (x, COLUMN_Y, FLOOR)
    neck = height - 0.40
    m.box("Granite", (x, COLUMN_Y, FLOOR + 0.05), (r * 2.8, r * 2.8, 0.10), 0.012, "bottom")
    m.lathe("Limestone trim", ((r * 1.34, 0.10), (r * 1.40, 0.13), (r * 1.40, 0.16), (r * 1.33, 0.20), (r * 1.15, 0.215), (r * 1.12, 0.245),
                               (r * 1.20, 0.27), (r * 1.20, 0.30), (r * 1.08, 0.33), (r * 1.05, 0.36), (r * 0.88, 0.362)), at, 28)
    m.lod(lambda: fluted_shaft(m, at, r * 1.03, r * 0.86, 0.36, neck),
          lambda: m._lathe("Limestone trim", ((r * 1.03, 0.36), (r * 0.86, neck)), at, 12, {}))
    top = r * 0.86
    m.lathe("Limestone trim", ((top * 0.88, neck - 0.022), (top * 1.07, neck - 0.02), (top * 1.09, neck + 0.02), (top * 1.0, neck + 0.05), (top * 1.0, neck + 0.13),
                               (top * 1.10, neck + 0.18), (top * 1.36, neck + 0.26), (top * 1.42, neck + 0.29)), at, 28)
    m.box("Limestone trim", (x, COLUMN_Y, FLOOR + neck + 0.345), (top * 3.0, top * 3.0, 0.11), 0.014, "top")
    glow_shell(m, at, r * 1.05, 0.36, 3.6)


def fluted_shaft(m, at, low, high, z0, z1, flutes=20):
    """Shaft with hollow flutes and sharp arrises, and a slight swell at a third of its height."""
    levels = [(z0, low), (z0 + (z1 - z0) * 0.36, low * 0.985), (z0 + (z1 - z0) * 0.70, (low + high) / 2 * 0.99), (z1, high)]
    offsets = ((0.0, 1.0, 0.75), (0.22, 0.945, 0.35), (0.5, 0.915, 0.0), (0.78, 0.945, -0.35), (1.0, 1.0, -0.75))
    tile = m.tiles["Limestone trim"]
    for index in range(flutes):
        points, normals, uvs, faces = [], [], [], []
        for z, radius in levels:
            for share, depth, lean in offsets:
                turn = math.tau * (index + share) / flutes
                points.append((at[0] + math.cos(turn) * radius * depth, at[1] + math.sin(turn) * radius * depth, at[2] + z))
                normals.append((math.cos(turn + lean), math.sin(turn + lean), 0.02))
                uvs.append((turn * low / tile, z / tile))
        wide = len(offsets)
        for row in range(len(levels) - 1):
            faces += [(row * wide + i, row * wide + i + 1, (row + 1) * wide + i + 1, (row + 1) * wide + i) for i in range(wide - 1)]
        m.add("Limestone trim", points, faces, normals, uvs)


def glow_shell(m, at, radius, z0, z1, strength=0.8):
    """Uplight falling off along a round shaft: an additive skin on its public side."""
    steps, span = 8, math.radians(170)
    points, normals, uvs, faces = [], [], [], []
    for z, v in ((z0, 0.02), (z1, 0.99)):
        for index in range(steps + 1):
            turn = math.radians(270) - span / 2 + span * index / steps
            points.append((at[0] + math.cos(turn) * radius, at[1] + math.sin(turn) * radius, at[2] + z))
            normals.append((math.cos(turn), math.sin(turn), 0))
            uvs.append((0.005 + 0.49 * index / steps, v))
    faces = [(i, i + 1, steps + 2 + i, steps + 1 + i) for i in range(steps)]
    m.add("Light wash", points, faces, normals, uvs, tint=(strength,) * 3)


# ---- other elevations ----

def sides(m, width, depth):
    """Three bays a side. The first two look into shallow book-lined rooms, the last into a deep one."""
    y0, y1 = -depth / 2 + PORCH, depth / 2 - 0.9
    for side in (-1, 1):
        with m.face("right" if side > 0 else "left", width, depth):
            a, b = sorted((side * y0, side * y1))
            bays = [side * y for y in (-1.2, 0.5, 2.2)]
            openings = [bay_opening(x, 1.05) for x in bays]
            masonry(m, cuts_for((a, b), openings), FLOOR, SOFFIT, openings)
            backing(m, (a, b), FLOOR)
            for index, x in enumerate(bays):
                deep = index == 2
                bay(m, x, 1.05, kind=("library", "library", "classroom" if side < 0 else "office")[index],
                    upper=("office", "library", "late shift")[index], lit=(index + side) % 3 != 1 or None,
                    blind=(0, 0, 0.3)[index], depth=2.3 if deep else 0.85, props=deep, margin=0.12)
            downpipe(m, side * 2.97, FLOOR, SOFFIT)


def backing(m, ends, z0, z1=SOFFIT):
    """Stone behind the chamfered joint where a wall meets a corner block, so no daylight shows through it."""
    for x in ends:
        m.panel("Limestone", x, z0, 0.12, z1 - z0, 0.008, tint=(0.4, 0.38, 0.36))


def downpipe(m, x, z0, z1):
    """Slim rainwater pipe that stays inside the 0.12 m limit, with collars and a hopper head."""
    m.tube("Blackened steel", [(x, -0.062, z0), (x, -0.062, z1 - 0.3)], 0.04, 10, caps=False)
    m.box("Blackened steel", (x, -0.08, z1 - 0.19), (0.20, 0.16, 0.22), 0.012, "back")
    with m.high():
        for z in (z0 + 0.05, 2.0, 3.55, 5.0):
            m.box("Blackened steel", (x, -0.055, z), (0.13, 0.105, 0.035), 0.004, "back")


def back(m, width, depth):
    """Service side: three bays, a staff door at grade, louvres and rainwater pipes."""
    edge = width / 2 - 0.9
    with m.face("back", width, depth):
        bays = (-2.4, 0, 2.4)
        door = (4.2, 0, 1.04, 2.3)
        openings = [door, *(bay_opening(x, 1.05) for x in bays)]
        masonry(m, cuts_for((-edge, edge), openings), 0, SOFFIT, openings)
        backing(m, (-edge, edge), 0)
        for x, ground, upper, lit in zip(bays, ("office", "meeting", "classroom"), ("late shift", "office", "library"), (True, False, True)):
            bay(m, x, 1.05, kind=ground, upper=upper, lit=lit, depth=2.0)
        m.door(4.2, 0, 1.04, 2.23, 0.2, leaves=1, transom=0, solid=True, room=None, handle="Brushed steel", finish="Blackened steel")
        m.panel("Blackened steel", 4.2, 2.2, 1.04, 0.1, 0.24)
        m.box("Limestone trim", (4.2, -0.03, 2.42), (1.4, 0.10, 0.20), 0.012, "back")
        m.wall_light(4.2, 2.95, up=False, reach=1.5)
        m.vent(-4.2, 1.1, 1.3, 0.8)
        m.vent(-4.2, 4.5, 0.9, 0.6)
        m.vent(4.2, 4.5, 0.9, 0.6)
        for x in (-3.28, 3.28):
            downpipe(m, x, FLOOR, SOFFIT)


# ---- roof line ----

def ring(x0, x1, y0, y1, z, step=2.2):
    """Counter-clockwise rectangle with extra points, so baked occlusion can vary along it."""
    corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    points = []
    for a, b in zip(corners, corners[1:] + corners[:1]):
        pieces = max(1, round(math.dist(a, b) / step))
        points += [(a[0] + (b[0] - a[0]) * i / pieces, a[1] + (b[1] - a[1]) * i / pieces, z) for i in range(pieces)]
    return points


def entablature(m, width, depth):
    x, y, edge = width / 2, depth / 2, width / 2 - PAVILION
    m.extrude("Limestone trim", ENTABLATURE, ring(-x, x, -y, y, SOFFIT), closed=True)
    inner = -y + 0.8
    cuts = [-edge - 0.05, *COLUMNS, edge + 0.05]  # laps over the chamfered top course
    for a, b in zip(cuts, cuts[1:]):
        m.quad("Limestone trim", (a, inner, SOFFIT), (b, inner, SOFFIT), (b, -y + 0.10, SOFFIT), (a, -y + 0.10, SOFFIT))
        m.quad("Limestone trim", (b, inner, SOFFIT), (a, inner, SOFFIT), (a, inner, SOFFIT + 0.35), (b, inner, SOFFIT + 0.35))
    m.slab("Roof", [(-x + 0.2, -y + 0.2), (x - 0.2, -y + 0.2), (x - 0.2, y - 0.2), (-x + 0.2, y - 0.2)], TERRACE)
    with m.high():
        for side, span in (("front", width), ("left", depth), ("right", depth), ("back", width)):
            with m.face(side, width, depth):
                frieze_joints(m, span)
        for side, span in (("front", width), ("left", depth), ("right", depth)):
            with m.face(side, width, depth):
                count = round(span / 0.19)
                for index in range(count):
                    m.box("Limestone trim", (-span / 2 + span * (index + 0.5) / count, -0.14, SOFFIT + 0.925), (0.10, 0.12, 0.11), omit="back top")


def frieze_joints(m, span):
    """Fine mortar joints, so the entablature reads as stones 1.3 m long, staggered course by course."""
    count = round(span / 1.3)
    for low, high, out, shift in ((0.0, 0.20, 0.04, 0.0), (0.20, 0.41, 0.065, 0.5), (0.51, 0.80, 0.04, 0.0)):
        for index in range(1, count + (shift > 0)):
            x = -span / 2 + span * (index - shift) / count
            m.panel("Limestone trim", x, SOFFIT + low + 0.004, 0.009, high - low - 0.008, -out - 0.005, tint=(0.25, 0.22, 0.20))


def attic(m):
    """Set-back studios either side of the clock, under a thin projecting roof."""
    half, y0, y1 = 5.2, -2.7, 3.1
    with m.at((0, (y0 + y1) / 2, 0)):
        span = y1 - y0
        with m.face("front", half * 2, span):
            strips = [(side * 3.02, 7.72, 3.5, 0.98) for side in (-1, 1)]
            masonry(m, (-half, -0.97, 0.97, half), TERRACE, ATTIC_TOP, strips, "Limestone trim", 0.25)
            for opening, kind in zip(strips, ("classroom", "late shift")):
                m.window(opening, 0.25, 5, kind=kind, lit=True, blind=0, drop=0.35, depth=3.0)
            clock(m)
            for side in (-1, 1):
                m.strip((side * 1.2, -0.05, ATTIC_TOP - 0.02), (side * (half - 0.1), -0.05, ATTIC_TOP - 0.02), 0.012)
        for name in ("left", "right"):
            with m.face(name, half * 2, span):
                opening = (1.6 if name == "right" else -1.6, 7.72, 1.6, 0.98)
                m.wall("Limestone trim", -span / 2, span / 2, TERRACE, ATTIC_TOP, [opening], 0.25)
                m.window(opening, 0.25, 3, kind="office", lit=name == "left", blind=0.3, depth=1.6, props=False)
        with m.face("back", half * 2, span):
            m.wall("Limestone trim", -half, half, TERRACE, ATTIC_TOP)
            for x in (-2.5, 2.5):
                m.vent(x, 7.8, 1.6, 0.7)
    m.extrude("Limestone trim", ATTIC_EAVES, ring(-half, half, y0, y1, ATTIC_TOP), closed=True)
    m.slab("Roof", [(-half + 0.2, y0 + 0.2), (half - 0.2, y0 + 0.2), (half - 0.2, y1 - 0.2), (-half + 0.2, y1 - 0.2)], ATTIC_TOP + 0.24)


def clock(m, z=8.33, radius=0.50):
    """The campus clock, lit from inside, on its own stone panel."""
    m.box("Limestone trim", (0, -0.10, (TERRACE + 9.36) / 2), (1.9, 0.44, 9.36 - TERRACE), 0.02, "bottom")
    m.box("Limestone trim", (0, -0.10, 9.40), (2.06, 0.60, 0.09), 0.02)
    face = -0.33
    circle = lambda r, y, n: [(math.cos(math.tau * i / n) * r, y, z + math.sin(math.tau * i / n) * r) for i in range(n)]
    count = 32
    # The white ceiling panel in the rooms picture is the opal glass.
    m.add("Rooms", circle(radius, face, count), [tuple(range(count))], [(0, -1, 0)] * count,
          uvs=[m._room_uv(0, "ceiling", 0.24, 0.505)] * count, tint=(0.78, 0.62, 0.40))
    rim = circle(radius + 0.02, face - 0.01, count)
    m.tube("Bronze", [*rim, rim[0]], 0.04, 8, caps=False)
    with m.high():
        for hour in range(12):
            turn, long = math.tau * hour / 12, 0.11 if hour % 3 == 0 else 0.06
            out = (math.sin(turn), math.cos(turn))
            ends = [(out[0] * r, face - 0.006, z + out[1] * r) for r in (radius - 0.05 - long, radius - 0.05)]
            m.bar("Blackened steel", *ends, 0.022, 0.008)
    for turn, length, wide in ((math.tau * (6 + 40 / 60) / 12, 0.27, 0.034), (math.tau * 40 / 60, 0.40, 0.022)):
        m.bar("Blackened steel", (0, face - 0.018, z), (math.sin(turn) * length, face - 0.018, z + math.cos(turn) * length), wide, 0.010)


# ---- furniture, sign and light ----

def porch_furniture(m, depth):
    """Granite planters under the windows, clipped low so the rooms stay in view."""
    wall = -depth / 2 + PORCH
    for side in (-1, 1):
        for x in WINDOWS:
            m.box("Granite", (side * x, wall - 0.36, FLOOR + 0.19), (1.12, 0.44, 0.38), 0.014, "bottom")
            for index in range(3):
                spot, seed = (side * x + (index - 1) * 0.33, wall - 0.36, FLOOR + 0.46), index + round(x * 100) * side
                m.lod(lambda: m.leaf_cards(spot, (0.25, 0.20, 0.17), 38, 0.25, seed=seed, shade=0.6),
                      lambda: m.leaf_cards(spot, (0.25, 0.20, 0.17), 16, 0.38, seed=seed, shade=0.6))


def sign(m, depth):
    """The night plate hangs from the architrave on two bronze rods."""
    y = -depth / 2 + 0.28
    m.sign_and_door("Institute", depth, y + 0.03)
    for side in (-1, 1):
        m.tube("Bronze", [(side * 1.35, y, 3.08), (side * 1.35, y, SOFFIT)], 0.024, 10)
        with m.high():
            m.lathe("Bronze", ((0.03, -0.09), (0.07, -0.02), (0.07, 0)), (side * 1.35, y, SOFFIT), 14)


def lamplight(m, depth):
    front, wall = -depth / 2, -depth / 2 + PORCH
    # Uplights set in the podium between the columns, and one at the foot of each pilaster.
    for side in (-1, 1):
        for x in WINDOWS:
            uplight(m, side * x, front + 0.30)
    for x in COLUMNS:
        uplight(m, x, wall - 0.17, 0.035)
        with m.at((0, wall, 0)):
            m.wash(x, FLOOR + 0.2, 1.3, 3.4, True, 0.7)
            m.quad("Light wash", (x - 0.14, -0.092, FLOOR + 0.23), (x + 0.14, -0.092, FLOOR + 0.23), (x + 0.14, -0.092, 4.1), (x - 0.14, -0.092, 4.1),
                   uvs=[(0.20, 0.01), (0.30, 0.01), (0.30, 0.99), (0.20, 0.99)], tint=(0.8,) * 3)
    m.pool(0, front - 1.3, 2.6, 0.012, 0.5)
    for side in (-1, 1):
        m.pool(side * 5.95, front - 0.9, 1.3, 0.014, 0.35)
        m.lamp((side * 3.84, front + 1.1, 3.4), 110)
    m.lamp((0, front + 0.9, 4.9), 120)
    m.lamp((0, front - 1.6, 3.6), 320)


def uplight(m, x, y, radius=0.05):
    turned = [(math.cos(math.tau * i / 12), math.sin(math.tau * i / 12)) for i in range(12)]
    m.add("Amber light", [(x + c * radius, y + s * radius, FLOOR + 0.012) for c, s in turned], [tuple(range(12))], [(0, 0, 1)] * 12)
    with m.high():
        m.lathe("Bronze", ((radius * 1.5, 0), (radius * 1.45, 0.012), (radius, 0.014)), (x, y, FLOOR), 16)
