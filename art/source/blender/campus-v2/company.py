"""Company: a slim office tower. A stone stair shaft and rear core hold up a finned glass volume.

Two pieces are cut out of the glass: a walnut-lined loggia over the entrance and a roof garden
at the front right corner, where the fins carry on as an open frame. Everything lower than
2.4 m stays within 0.1 m of the 8 x 8 m footprint, so the footprint box is the only collider.
"""
import math

from architecture import ROOM_KINDS

WIDTH = DEPTH = 8.0
HALF = 4.0
STONE = 4.1  # Stone stands 0.1 m proud of the glass line.
BACK = 3.92  # Rear wall, held in so its pipe, boxes and lights stay inside the collider.
SHAFT = -2.4  # Right flank of the stair shaft.
STEP = 0.8  # Left edge of the roof garden, and of every right-hand room.
CORE = 1.6  # Front of the rear core; the glass stops here.
FRONT_ROOMS = -0.8  # Where the front rooms end and the side rooms begin.
LOBBY_LINE = -3.0  # Recessed ground-floor glass.
LOBBY, STOREY = 4.5, 3.15
LEVELS = [LOBBY + STOREY * index for index in range(5)]
GARDEN, ROOF = LEVELS[3], LEVELS[4]
CROWN = 17.55
FIN_TOP, CORE_TOP, SHAFT_TOP = 18.35, 17.95, 19.0
BAY = 0.8
SPANDREL = 0.55
LOGGIA_BACK = -2.3
PATINA = (0.42, 0.47, 0.55)  # Darkens large bronze parts, so that orange stays with the sign.

VIEWS = {
    "street": ("street", (-10, -30, 1.65), (0, -4, 8.8), 30),
    "plaza": ("plaza", (0.6, -20, 2.6), (0, -4, 7.4), 32),
    "corner": ("corner", (19, -25, 1.65), (0.4, -1, 8.6), 29),
    "left": ("left", (-24, -21, 1.65), (-0.6, -1, 8.6), 29),
    "behind": ("behind", (19, 24, 1.7), (0, 1, 8.6), 29),
    "garden": ("garden", (6.5, -13, 14.5), (1.6, -1.5, 15.8), 34),
    "waiting": ("waiting", (7.6, -7.4, 1.65), (2.6, -1.8, 1.7), 30),
    "loggia": ("loggia", (2.2, -10.5, 4.5), (-0.7, -3.5, 8.6), 32),
    "door": ("door", (1.6, -10, 1.65), (0.6, -3.4, 2.3), 26),
}


def build(kit):
    m = kit.module("Company")
    stair_shaft(m)
    rear_core(m)
    offices(m)
    fins_and_crown(m)
    lobby(m)
    entrance(m)
    loggia(m)
    roof_garden(m)
    plant_and_roofs(m)
    m.sign_and_door("Company", DEPTH, -HALF + 0.02)
    m.lamp((0, -5.35, 2.9), 330, radius=0.05)
    m.lamp((2.9, -3.5, 4.0), 130, radius=0.05)
    m.lamp((-0.8, -3.2, 10.1), 170, radius=0.05)
    m.lamp((2.3, -1.6, 16.5), 420, radius=0.05)
    m.pool(0, -5.5, 2.4, 0.012, 0.55)
    return kit.finish(m)


# ---- stone ----

def stair_shaft(m):
    """Front left tower: a lit stair behind one tall slot, frosted landing windows round the side."""
    slot = (-3.22, 5.15, 0.74, ROOF - 5.15)
    with m.at((0, -STONE, 0)):
        m.wall("Limestone", -STONE, SHAFT, 0.5, SHAFT_TOP, [slot], 0.34)
        m.box("Granite", ((SHAFT - STONE) / 2, 0.03, 0.25), (SHAFT + STONE + 0.02, 0.1, 0.5), 0.012, "back bottom")
        shares = [(level + (i % 2) * STOREY / 2 - slot[1]) / slot[3] for level in LEVELS[:4] for i in (0, 1) if level > slot[1]]
        m.frame_bars("Blackened steel", slot, 0.26, 0.05, 0.08, 1, [s for s in shares if 0.02 < s < 0.98], 0.04)
        m.panel("Clear glass", slot[0], slot[1], slot[2], slot[3], 0.30)
        stair(m, slot)
        m.wall_light(-3.22, 3.3)
    with m.face("left", STONE * 2, STONE * 2):
        landings = [(1.75 + (i % 3) * 0.75, LEVELS[0] + 1.15 + i * 2.35, 0.42, 1.0) for i in range(6)]
        m.wall("Limestone", -FRONT_ROOMS, STONE, 0.5, SHAFT_TOP, landings, 0.2)
        for index, opening in enumerate(landings):
            m.window(opening, 0.2, 1, sill=None, lit=index != 3, blind=1, depth=0.1, margin=0, rise=0, drop=0, kind="office")
        m.box("Granite", ((STONE - FRONT_ROOMS) / 2, 0.03, 0.25), (STONE + FRONT_ROOMS, 0.1, 0.5), 0.012, "back bottom right")
    # Flank seen from the entrance recess, the loggia and above the roof, and the sliver behind the glass line.
    with m.at((SHAFT, 0, 0), math.pi / 2):
        for low, high, back in ((0, LOBBY, LOBBY_LINE), (LEVELS[1], LEVELS[2], LOGGIA_BACK), (ROOF, SHAFT_TOP, FRONT_ROOMS)):
            m.wall("Limestone", -STONE, back, low, high)
        for low, high in ((LOBBY, LEVELS[1]), (LEVELS[2], ROOF)):
            m.wall("Limestone", -STONE, -HALF + 0.06, low, high)
    with m.at((0, FRONT_ROOMS, 0), math.pi):
        m.wall("Limestone", HALF - 0.08, STONE, 0.5, ROOF)
        m.wall("Limestone", -SHAFT, STONE, ROOF, SHAFT_TOP)
    coping(m, -STONE, SHAFT, -STONE, FRONT_ROOMS, SHAFT_TOP)
    m.slab("Granite", rectangle(-STONE, SHAFT, -STONE, FRONT_ROOMS), SHAFT_TOP - 0.12)


def stair(m, slot):
    """Landings and flights crossing the slot, against a warm wall."""
    x, half = slot[0], 0.48
    for index, level in enumerate(LEVELS[:4]):
        low, high = max(level, slot[1]), min(level + STOREY, slot[1] + slot[3])
        m.room((x, low, slot[2], high - low), 0.40, 1.35, "office", True, 0, 0, half - slot[2] / 2, 0, False)
        plaster = [m._room_uv(ROOM_KINDS.index("classroom"), "side", u, v) for u, v in ((0, 0.25), (0.8, 0.25), (0.8, 1), (0, 1))]
        m.panel("Rooms", x, low, half * 2, high - low, 1.70, uvs=plaster)
        middle = level + STOREY / 2
        for start, end, y in (((-half, level), (half, middle), 0.72), ((half, middle), (-half, level + STOREY), 1.2)):
            a, b = (x + start[0], y, max(start[1], slot[1])), (x + end[0], y, min(end[1], slot[1] + slot[3]))
            m.bar("Blackened steel", a, b, 0.42, 0.14)
            with m.high():
                m.bar("Bronze", (a[0], y - 0.2, a[2] + 0.95), (b[0], y - 0.2, b[2] + 0.95), 0.04, 0.05)
                for share in (0.2, 0.4, 0.6, 0.8):
                    px, pz = a[0] + (b[0] - a[0]) * share, a[2] + (b[2] - a[2]) * share
                    m.bar("Blackened steel", (px, y - 0.2, pz), (px, y - 0.2, pz + 0.95), 0.018, 0.018)
        with m.high():
            m.quad("Amber light", (x - 0.2, 0.9, high - 0.03), (x + 0.2, 0.9, high - 0.03), (x + 0.2, 0.82, high - 0.03), (x - 0.2, 0.82, high - 0.03))


def rear_core(m):
    """Solid service core across the back: granite base, limestone above, dark windows and services."""
    base = LOBBY
    door, louvre = (-1.7, 0.0, 1.15, 2.3), (1.1, 0.7, 2.2, 1.5)
    with m.face("back", STONE * 2, BACK * 2):
        m.wall("Granite", -STONE, STONE, 0, base, [door, louvre], 0.18)
        openings = [(x, level + 0.75, 1.0, 1.75) for level in LEVELS[:4] for x in (-2.5, 0, 2.5)]
        m.wall("Limestone", -STONE, STONE, base, CORE_TOP, openings, 0.26)
        for index, opening in enumerate(openings):
            lit = index in (1, 3, 8, 10)
            m.window(opening, 0.26, 1, (0.3,), sill="Blackened steel", glass="Clear glass" if lit else "Blue glass", interior=lit,
                     kind="office", lit=True, blind=(0, 0.35)[index % 2], depth=1.7)
            casing(m, opening)
        m.box("Blackened steel", (door[0], -0.28, 2.62), (1.7, 0.56, 0.09), 0.01, "back")
        m.door(door[0], 0, 1.15, 2.3, 0.1, leaves=1, transom=0, solid=True, handle="Brushed steel", room=None)
        with m.at((0, 0.14, 0)):
            m.vent(*louvre)
        for x in (-0.55, 2.95):
            m.wall_light(x, 2.62)
        m.downlight(door[0], -0.3, 2.575)
        m.downpipe(3.75, 0, CORE_TOP - 0.35, y=-0.08)
        with m.high():
            for x, z, w, h in ((-3.1, 0.9, 0.5, 0.75), (-2.62, 1.05, 0.22, 0.3)):
                m.box("Blackened steel", (x, -0.05, z + h / 2), (w, 0.1, h), 0.008, "back")
            m.tube("Blackened steel", [(-3.1, -0.05, 1.65), (-3.1, -0.05, base + 0.2)], 0.025, 6)
    # Side returns.
    for side, x in (("left", -(BACK + CORE) / 2), ("right", (BACK + CORE) / 2)):
        with m.face(side, STONE * 2, STONE * 2):
            inner, outer = (CORE, BACK) if side == "right" else (-BACK, -CORE)
            m.wall("Granite", inner, outer, 0, base, [(x, 2.9, 1.0, 0.7)], 0.18)
            with m.at((0, 0.14, 0)):
                m.vent(x, 2.9, 1.0, 0.7)
            openings = [(x, level + 0.75, 0.9, 1.75) for level in LEVELS[:4]]
            m.wall("Limestone", inner, outer, base, CORE_TOP, openings, 0.26)
            for opening in openings:
                m.window(opening, 0.26, 1, (0.3,), sill="Blackened steel", glass="Blue glass", interior=False)
                casing(m, opening)
    for level in LEVELS:
        band(m, level)
    # Front of the core: slivers beside the glass, and the wall behind the roof garden.
    with m.at((0, CORE, 0)):
        for a, b in ((-STONE, -HALF + 0.08), (HALF - 0.08, STONE)):
            m.wall("Granite", a, b, 0, base)
            m.wall("Limestone", a, b, base, GARDEN if a > 0 else ROOF)
        m.wall("Limestone", STEP - 0.1, STONE, GARDEN, CORE_TOP, [(2.9, GARDEN + 0.05, 1.0, 2.25)], 0.2)
        m.door(2.9, GARDEN + 0.05, 1.0, 2.25, 0.12, leaves=1, transom=0, solid=True, handle="Brushed steel", room=None)
        m.wall("Limestone", -STONE, STEP - 0.1, ROOF, CORE_TOP)
        m.wall_light(1.75, GARDEN + 1.95)
    coping(m, -STONE, STONE, CORE, BACK, CORE_TOP)


def casing(m, opening):
    """Folded metal lining that stands just proud of the stone."""
    x, z, width, height = opening
    with m.high():
        for side in (-1, 1):
            m.box("Blackened steel", (x + side * (width / 2 - 0.012), 0.04, z + height / 2), (0.024, 0.2, height), omit="back top bottom")
        m.box("Blackened steel", (x, 0.03, z + height - 0.012), (width, 0.22, 0.024), omit="back left right")


def band(m, level):
    """Thin metal flashing that marks each floor on the stone."""
    points = [(STONE, CORE, level), (STONE, BACK, level), (-STONE, BACK, level), (-STONE, CORE, level)]
    m.extrude("Blackened steel", ((0, -0.03), (0.03, -0.03), (0.03, 0.02), (0, 0.03)), points)


def coping(m, x0, x1, y0, y1, z):
    """Pressed metal capping around a parapet."""
    profile = ((0, -0.13), (0.045, -0.13), (0.045, 0.02), (-0.30, 0.05), (-0.30, -0.13))
    m.extrude("Blackened steel", profile, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], closed=True)


def rectangle(x0, x1, y0, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# ---- glass ----

def glazing(m, x0, x1, z, transom=0.74, louvres=()):
    """One storey of glass between slab edges. The fins outside are its mullions, so it has none."""
    middle, width, clear = (x0 + x1) / 2, x1 - x0, STOREY - SPANDREL
    m.panel("Blue glass", middle, z, width, SPANDREL, 0.05)
    m.box("Blackened steel", (middle, -0.03, z), (width, 0.20, 0.10), omit="back left right")
    m.box("Blackened steel", (middle, 0.03, z + SPANDREL), (width, 0.10, 0.055), omit="back left right")
    m.panel("Clear glass", middle, z + SPANDREL, width, clear, 0.06)
    m.box("Blackened steel", (middle, 0.035, z + SPANDREL + clear * transom), (width, 0.07, 0.04), omit="back left right")
    for x in louvres:
        with m.at((0, 0.03, 0)):
            m.vent(x, z + 0.08, BAY - 0.08, SPANDREL - 0.12)


def opened_vent(m, x, z):
    """A top-hung sash standing open."""
    bottom, top, swing = z + SPANDREL + 0.05, z + SPANDREL + 1.85, 0.20
    left, right = x - BAY / 2 + 0.05, x + BAY / 2 - 0.05
    for side in (left, right):
        m.bar("Blackened steel", (side, -swing, bottom), (side, 0, top), 0.045, 0.04)
    m.bar("Blackened steel", (left, -swing, bottom), (right, -swing, bottom), 0.04, 0.05)
    m.quad("Clear glass", (left, -swing, bottom), (right, -swing, bottom), (right, 0, top), (left, 0, top))


def suite(m, x0, x1, z, depth, kind, lit=True, blind=0, y=0.10):
    """A furnished room across part of a storey."""
    m.room(((x0 + x1) / 2, z + SPANDREL, x1 - x0, STOREY - SPANDREL), y, depth, kind, lit, blind, 0.35, 0, 0)


def offices(m):
    front = HALF + FRONT_ROOMS - 0.12
    with m.face("front", WIDTH, DEPTH):
        # Left bay stack; the loggia takes its second storey.
        for index, kind, lit, blind in ((0, "office", True, 0.2), (2, "office", True, 0.28), (3, "late shift", True, 0)):
            z = LEVELS[index]
            glazing(m, SHAFT, STEP, z)
            suite(m, SHAFT, STEP, z, front, kind, lit, blind)
        for index, kind, lit, blind in ((0, "office", True, 0), (1, "late shift", True, 0), (2, "meeting", True, 0)):
            z = LEVELS[index]
            glazing(m, STEP, HALF, z, louvres=(1.2,) if index == 1 else ())
            suite(m, STEP, HALF - 0.1, z, front, kind, lit, blind)
        with m.high():
            opened_vent(m, -0.4, LEVELS[2])
            opened_vent(m, 2.8, LEVELS[1])
    with m.face("right", WIDTH, DEPTH):
        for index, kind, lit, blind in ((0, "late shift", True, 0), (1, "office", True, 0.3), (2, "office", True, 0)):
            z = LEVELS[index]
            glazing(m, -HALF, CORE, z, louvres=(1.2,) if index != 1 else ())
            suite(m, FRONT_ROOMS, CORE, z, 3.0, kind, lit, blind)
        with m.high():
            opened_vent(m, 0.4, LEVELS[2])
    with m.face("left", WIDTH, DEPTH):
        for index, kind, lit, blind in ((0, "office", True, 0.4), (1, "meeting", False, 0), (2, "late shift", True, 0), (3, "office", False, 0.5)):
            z = LEVELS[index]
            glazing(m, -CORE, -FRONT_ROOMS, z)
            suite(m, -CORE, -FRONT_ROOMS, z, 3.0, kind, lit, blind)
    # The top storey looks sideways over the roof garden.
    with m.at((STEP, 0, 0), math.pi / 2):
        glazing(m, -HALF, CORE, GARDEN)
        suite(m, FRONT_ROOMS, CORE, GARDEN, 1.5, "lounge")


def fin(m, x, z0, z1):
    """Steel fin with a bronze nose, clipped to the slab edges. Every second one is a slim blade."""
    deep = 0.24 if round((x + HALF) / BAY) % 2 == 0 else 0.09
    m.box("Blackened steel", (x, 0.05 - (deep + 0.05) / 2, (z0 + z1) / 2), (0.055, deep + 0.05, z1 - z0), omit="back")
    with m.high():
        m.box("Bronze", (x, -deep - 0.012, (z0 + z1) / 2), (0.075, 0.03, z1 - z0 + 0.004), 0.006, "back", tint=PATINA)


def fins_and_crown(m):
    bottom = LOBBY - 0.12
    bays = lambda a, b: [a + BAY * i for i in range(round((b - a) / BAY) + 1)]
    with m.face("front", WIDTH, DEPTH):
        for x in bays(SHAFT + BAY, HALF - BAY):
            if x < STEP - 0.01:
                fin(m, x, bottom, LEVELS[1] + 0.04)
                fin(m, x, LEVELS[2] - 0.12, FIN_TOP)
            else:
                fin(m, x, bottom, FIN_TOP)
    with m.face("right", WIDTH, DEPTH):
        for x in bays(-HALF + BAY, CORE - BAY):
            fin(m, x, bottom, FIN_TOP)
    with m.face("left", WIDTH, DEPTH):
        for x in bays(-CORE + BAY, -FRONT_ROOMS - BAY):
            fin(m, x, bottom, FIN_TOP)
    m.box("Blackened steel", (HALF - 0.08, -HALF + 0.08, (bottom + FIN_TOP) / 2), (0.2, 0.2, FIN_TOP - bottom), 0.012, "bottom")
    # The flank over the garden has slim mullions, and one post where the glass turns the corner.
    with m.at((STEP, 0, 0), math.pi / 2):
        for x in bays(-HALF + BAY, CORE - BAY):
            m.box("Blackened steel", (x, 0, GARDEN + STOREY / 2), (0.05, 0.1, STOREY), omit="back top bottom")
    # Ring beam: closes the box over the garden, and gives every fin something to hold.
    middle, tall = CROWN - 0.13, 0.26
    m.box("Blackened steel", ((SHAFT + HALF) / 2, -HALF + 0.04, middle), (HALF - SHAFT, 0.16, tall), 0.01)
    m.box("Blackened steel", (HALF - 0.04, (CORE - HALF) / 2, middle), (0.16, CORE + HALF, tall), 0.01)
    m.box("Blackened steel", (-HALF + 0.04, (CORE + FRONT_ROOMS) / 2, middle), (0.16, CORE - FRONT_ROOMS, tall), 0.01)
    # Metal fascia between the top glass and the ring.
    with m.face("front", WIDTH, DEPTH):
        m.panel("Blackened steel", (SHAFT + STEP) / 2, ROOF, STEP - SHAFT, CROWN - ROOF, 0.05)
    with m.at((STEP, 0, 0), math.pi / 2):
        m.box("Blackened steel", ((CORE - HALF) / 2, 0.06, (ROOF + CROWN) / 2), (CORE + HALF, 0.14, CROWN - ROOF), omit="bottom")
    with m.face("left", WIDTH, DEPTH):
        m.panel("Blackened steel", (-CORE - FRONT_ROOMS) / 2, ROOF, CORE - FRONT_ROOMS, CROWN - ROOF, 0.05)


# ---- ground floor ----

def lobby(m):
    """Recessed reception under the overhang, glazed on the front and the right."""
    top = LOBBY - 0.12
    glass = HALF - 0.06
    with m.at((0, LOBBY_LINE, 0)):
        for x0, x1, columns in ((SHAFT, -1.15, 1), (1.15, glass, 2)):
            opening = ((x0 + x1) / 2, 0.02, x1 - x0, top - 0.02)
            m.frame_bars("Blackened steel", opening, 0.04, 0.06, 0.12, columns, (2.62 / top,), 0.05)
            m.panel("Clear glass", opening[0], 0.02, opening[2], opening[3], 0.09)
        m.door(0, 0.02, 2.3, 2.6, 0.04, transom=top - 2.62, room=None, opens={0: "Company_LeafL", 1: "Company_LeafR"})
        m.room(((SHAFT + glass) / 2, 0.02, glass - SHAFT - 0.02, top - 0.02), 0.2, CORE - LOBBY_LINE - 0.25, "lobby", True, 0, 0, 0, -0.012)
    lounge(m)
    with m.face("right", WIDTH, DEPTH):
        opening = ((LOBBY_LINE + CORE) / 2, 0.42, CORE - LOBBY_LINE, top - 0.42)
        m.box("Granite", (opening[0], 0.1, 0.21), (opening[2], 0.24, 0.42), 0.012, "back bottom")
        m.frame_bars("Blackened steel", opening, 0.02, 0.06, 0.12, 5, ((2.62 - 0.42) / opening[3],), 0.05)
        m.panel("Clear glass", opening[0], 0.42, opening[2], opening[3], 0.06)
    with m.face("left", WIDTH, DEPTH):
        middle, width = (-CORE - FRONT_ROOMS) / 2, CORE - FRONT_ROOMS
        m.wall("Granite", -CORE, -FRONT_ROOMS, 0, top)
        for z in (1.0, 2.2, 3.4):
            m.vent(middle, z, width - 0.5, 0.9)
    # Overhang: slab edge, walnut soffit, downlights and the corner column that carries it.
    edge = 0.24
    m.box("Blackened steel", ((SHAFT + HALF) / 2, -HALF + 0.09, top + edge / 2), (HALF - SHAFT, 0.22, edge), 0.008, "back")
    m.box("Blackened steel", (HALF - 0.09, (CORE - HALF) / 2, top + edge / 2), (0.22, CORE + HALF, edge), 0.008, "left")
    m.box("Blackened steel", (-HALF + 0.09, (CORE + FRONT_ROOMS) / 2, top + edge / 2), (0.22, CORE - FRONT_ROOMS, edge), 0.008, "right")
    soffit(m, SHAFT, HALF - 0.2, -HALF + 0.2, LOBBY_LINE + 0.1, top + 0.03)
    for x in (-1.6, 1.45, 2.4, 3.3):
        m.downlight(x, -3.45, top + 0.025, 0.05)
    glow(m, 2.9, -3.36, top + 0.016, 0.95, 0.44, 0.5)
    m.slab("Granite", rectangle(SHAFT, HALF, -HALF, LOBBY_LINE + 0.1), 0.02)
    m.lathe("Blackened steel", ((0.24, 0), (0.24, 0.05), (0.17, 0.09), (0.15, 0.16), (0.15, top - 0.15), (0.2, top)), (3.62, -3.62, 0.02), 20)
    # Planter in the recess, inside the footprint.
    planter(m, 2.85, -3.5, 0.95, 0.5, 0.02, 0.5, 34, 5)


def swatch(m):
    """A plain lit spot of the room atlas, so that vertex colour alone sets the shade."""
    return m._room_uv(ROOM_KINDS.index("classroom"), "side", 0.5, 0.72)


def prop(m, at, size, shade):
    """Furniture lit like the room picture around it, because no lamp reaches inside."""
    for name, light in (("top", 1.0), ("front", 0.62), ("left", 0.5), ("right", 0.72)):
        omit = " ".join(side for side in ("left", "right", "front", "back", "top", "bottom") if side != name)
        m.box("Rooms", at, size, omit=omit, uvs=[swatch(m)] * 4, tint=tuple(value * light for value in shade))


def lounge(m):
    """Waiting corner by the glass, and light lines over the reception."""
    shell, cushion, dark, rug = (0.075, 0.062, 0.10), (0.34, 0.17, 0.11), (0.035, 0.03, 0.05), (0.14, 0.105, 0.16)
    m.quad("Rooms", (2.05, -2.35, 0.032), (3.7, -2.35, 0.032), (3.7, 0.25, 0.032), (2.05, 0.25, 0.032), uvs=[swatch(m)] * 4, tint=rug)
    for y in (-1.95, -0.15):
        inner = 1 if y < -1 else -1
        for x in (2.48, 3.28):
            prop(m, (x, y, 0.23), (0.64, 0.62, 0.14), shell)
            prop(m, (x, y - inner * 0.27, 0.52), (0.64, 0.09, 0.46), shell)
            with m.high():
                prop(m, (x, y, 0.10), (0.44, 0.44, 0.12), dark)
                prop(m, (x, y + inner * 0.03, 0.36), (0.50, 0.52, 0.12), cushion)
                prop(m, (x, y - inner * 0.20, 0.54), (0.48, 0.07, 0.30), cushion)
                for arm in (-0.29, 0.29):
                    prop(m, (x + arm, y, 0.40), (0.07, 0.56, 0.22), shell)
    prop(m, (2.88, -1.05, 0.38), (0.85, 0.50, 0.04), (0.22, 0.12, 0.06))
    with m.high():
        for x in (2.52, 3.24):
            prop(m, (x, -1.05, 0.20), (0.04, 0.42, 0.33), dark)
        prop(m, (2.75, -1.1, 0.41), (0.24, 0.18, 0.025), (0.7, 0.66, 0.6))
        prop(m, (3.08, -0.98, 0.45), (0.09, 0.09, 0.10), (0.5, 0.2, 0.08))
    for x in (-1.2, 2.75):
        m.strip((x, -2.4, 4.0), (x, 0.9, 4.0), 0.035)
        with m.high():
            for y in (-2.2, 0.7):
                m.bar("Blackened steel", (x, y, 4.0), (x, y, 4.36), 0.01, 0.01)


def soffit(m, x0, x1, y0, y1, z):
    m.quad("Walnut", (x0, y1, z), (x1, y1, z), (x1, y0, z), (x0, y0, z), turn=True)


def glow(m, x, y, z, across, deep, strength):
    """Bounced lamplight on a soffit. The game affords few real lamps, so the timber must not rely on one."""
    warm = (strength, strength * 0.52, strength * 0.24)
    m.quad("Light wash", (x - across, y + deep, z), (x + across, y + deep, z), (x + across, y - deep, z), (x - across, y - deep, z),
           uvs=[(0.505, 0.01), (0.995, 0.01), (0.995, 0.99), (0.505, 0.99)], tint=warm)


def planter(m, x, y, width, depth, z, height, cards, seed, finish="Granite"):
    """Trough with a lip, dark fill and low shrubs."""
    m.box(finish, (x, y, z + height / 2), (width, depth, height), 0.015, "bottom")
    rise = min(depth, 0.7)
    top = z + height + rise * 0.28
    m.leaf_cards((x, y, top), (width * 0.46, depth * 0.46, rise * 0.42), cards, 0.34, seed, 0.3)
    with m.high():
        m.leaf_cards((x, y, top + 0.05), (width * 0.5, depth * 0.5, rise * 0.5), cards * 2, 0.24, seed + 1, 0.4)


def entrance(m):
    """Bronze portal and canopy around the glass doors. The sign hangs from the portal."""
    front, back = -HALF + 0.01, LOBBY_LINE
    middle, deep = (front + back) / 2, back - front
    for side in (-1, 1):
        m.box("Bronze", (side * 2.07, middle, 2.05), (0.16, deep, 4.06), 0.012, "back bottom", tint=PATINA)
    m.box("Bronze", (0, middle, 4.16), (4.3, deep, 0.16), 0.012, "back", tint=PATINA)
    # Steel the sign brackets land on.
    m.box("Blackened steel", (0, front + 0.09, 3.39), (3.98, 0.1, 0.16), omit="left right")
    # Mat, canopy, its lit soffit and tie rods up to the fins.
    m.box("Blackened steel", (0, middle - 0.02, 0.026), (2.5, 0.72, 0.012), omit="bottom")
    with m.high():
        for index in range(17):
            m.box("Brushed steel", (-1.2 + index * 0.15, middle - 0.02, 0.034), (0.02, 0.70, 0.014), omit="bottom")
    tip, low = -HALF - 1.35, 4.27
    m.box("Blackened steel", (0, (tip - HALF) / 2 + 0.05, low + 0.07), (4.6, 1.45, 0.14), 0.01, "bottom")
    m.box("Bronze", (0, tip - 0.01, low + 0.07), (4.64, 0.05, 0.18), 0.008, tint=PATINA)
    for side in (-1, 1):
        m.box("Bronze", (side * 2.31, (tip - HALF) / 2 + 0.05, low + 0.07), (0.05, 1.42, 0.18), 0.008, tint=PATINA)
    soffit(m, -2.29, 2.29, tip, -HALF + 0.03, low)
    for x in (-1.8, -0.6, 0.6, 1.8):
        m.downlight(x, tip + 0.34, low - 0.004)
    glow(m, 0, tip + 0.66, low - 0.013, 2.27, 0.66, 0.55)
    for x in (-BAY, BAY):  # These two bays carry the deep fins.
        m.tube("Bronze", [(x, tip + 0.18, low + 0.15), (x, -HALF - 0.27, 5.75)], 0.014, 6, tint=PATINA)
        with m.high():
            m.box("Bronze", (x, tip + 0.18, low + 0.16), (0.12, 0.12, 0.04), 0.006, "bottom", tint=PATINA)
            m.box("Bronze", (x, -HALF - 0.285, 5.75), (0.10, 0.03, 0.18), 0.006, tint=PATINA)
    for side in (-1, 1):
        with m.at((side * 1.99, middle, 0), -side * math.pi / 2):
            m.wash(0, 2.72, deep * 0.94, 2.5, up=False, strength=0.32)
        with m.high():
            for z in (1.36, 2.7):
                m.box("Blackened steel", (side * 1.986, middle, z), (0.014, deep - 0.03, 0.012), omit="top bottom")
    with m.high():
        # Entry panel and camera.
        m.box("Blackened steel", (2.07, front - 0.012, 1.36), (0.11, 0.024, 0.30), 0.005, "back")
        m.box("Brushed steel", (2.07, front - 0.027, 1.30), (0.07, 0.006, 0.10), omit="back")
        m.box("Amber light", (2.07, front - 0.027, 1.45), (0.05, 0.006, 0.012), omit="back")
        m.box("Blackened steel", (1.8, back - 0.16, 4.02), (0.09, 0.14, 0.09), 0.01)


# ---- the two cut-outs ----

def loggia(m):
    """Walnut-lined outdoor room over the entrance, one storey high."""
    z, top = LEVELS[1], LEVELS[2]
    width, middle = STEP - SHAFT, (SHAFT + STEP) / 2
    front, back = -HALF, LOGGIA_BACK
    m.slab("Walnut", rectangle(SHAFT, STEP, front, back + 0.1), z + 0.06, turn=True)
    m.box("Blackened steel", (middle, front + 0.02, z - 0.02), (width, 0.24, 0.24), 0.008, "back left right")
    m.box("Blackened steel", (middle, front + 0.02, top - 0.08), (width, 0.24, 0.24), 0.008, "back left right")
    soffit(m, SHAFT, STEP, front + 0.1, back + 0.1, top - 0.14)
    with m.at((STEP, 0, 0), -math.pi / 2):
        m.wall("Walnut", -back - 0.1, -front - 0.08, z, top - 0.14)
        m.box("Blackened steel", (-front - 0.05, 0.06, (z + top) / 2), (0.1, 0.16, top - z), omit="top bottom right")
    with m.at((0, back, 0)):
        opening = (middle, z + 0.06, width, top - z - 0.2)
        m.frame_bars("Blackened steel", opening, 0.02, 0.07, 0.1, 4, (), 0.06)
        m.panel("Clear glass", middle, opening[1], width, opening[3], 0.05)
        m.room(opening, 0.12, FRONT_ROOMS - back - 0.2, "lounge", True, 0, 0, 0, 0, False)
        with m.high():
            for x in (middle - 0.1, middle + 0.1):
                m.tube("Bronze", [(x, -0.05, z + 0.85), (x, -0.05, z + 1.35)], 0.014, 6)
    m.railing([(SHAFT + 0.03, front + 0.07, z + 0.1), (STEP - 0.05, front + 0.07, z + 0.1)], 1.0, "glass", rail="Bronze", spacing=1.6)
    m.strip((SHAFT + 0.03, front + 0.17, top - 0.155), (STEP - 0.03, front + 0.17, top - 0.155), 0.025)
    for x in (-1.6, 0):
        m.downlight(x, (front + back) / 2 + 0.2, top - 0.145)
    glow(m, middle, (front + back) / 2 + 0.1, top - 0.154, 1.58, 0.75, 0.6)
    with m.at((SHAFT, 0, 0), math.pi / 2):
        m.wash(-3.15, top - 0.2, 1.5, 2.6, up=False, strength=0.55)
    with m.at((STEP, 0, 0), -math.pi / 2):
        m.wash(3.15, top - 0.2, 1.4, 2.6, up=False, strength=0.3)
    planter(m, 0.42, -2.85, 0.6, 0.6, z + 0.06, 0.5, 26, 9)
    # A bench and table, seen through the balustrade.
    m.box("Walnut", (-1.55, -3.0, z + 0.48), (1.3, 0.42, 0.07), 0.008)
    for x in (-2.05, -1.05):
        m.box("Blackened steel", (x, -3.0, z + 0.25), (0.05, 0.36, 0.40), omit="top bottom")


def roof_garden(m):
    """Open corner at the top: deck, planting, a small tree and the bare frame of the tower around it."""
    z = GARDEN
    m.slab("Walnut", rectangle(STEP, HALF, -HALF, CORE), z + 0.08)
    m.box("Blackened steel", ((STEP + HALF) / 2, -HALF, z + 0.03), (HALF - STEP, 0.25, 0.34), 0.008, "left")
    m.box("Blackened steel", (HALF, (CORE - HALF) / 2, z + 0.03), (0.25, CORE + HALF, 0.34), 0.008)
    m.railing([(STEP + 0.05, -HALF + 0.2, z + 0.1), (HALF - 0.2, -HALF + 0.2, z + 0.1), (HALF - 0.2, CORE - 0.05, z + 0.1)], 1.05, "glass", rail="Bronze", spacing=1.6)
    # Pergola blades across the frame.
    for index in range(6):
        y = -HALF + 0.75 + index * 0.85
        m.box("Blackened steel", ((STEP + HALF) / 2, y, CROWN - 0.12), (HALF - STEP - 0.1, 0.05, 0.18), omit="left right")
    planter(m, 3.05, -3.35, 1.2, 0.62, z + 0.08, 0.55, 40, 21)
    planter(m, 1.35, -3.35, 0.9, 0.62, z + 0.08, 0.55, 30, 23)
    planter(m, 3.3, -0.4, 0.7, 2.6, z + 0.08, 0.55, 60, 25)
    x, y, foot = 3.05, -3.35, z + 0.6
    m.tube("Walnut", [(x, y, foot), (x + 0.05, y, foot + 0.8), (x - 0.08, y + 0.04, foot + 1.5)], 0.04, 6)
    m.leaf_cards((x, y, foot + 1.65), (0.75, 0.6, 0.62), 70, 0.5, 31, 0.3)
    with m.high():
        m.leaf_cards((x, y, foot + 1.7), (0.85, 0.7, 0.7), 150, 0.34, 32, 0.4)
    m.box("Walnut", (1.75, -0.6, z + 0.52), (0.45, 1.8, 0.07), 0.008)
    for step in (-1.3, 0.1):
        m.box("Blackened steel", (1.75, step, z + 0.29), (0.38, 0.05, 0.42), omit="top bottom")
    m.strip((2.93, -1.6, z + 0.14), (2.93, 0.85, z + 0.14), 0.025)
    # Light line under the ring beam, and festoon bulbs over the deck.
    under = CROWN - 0.275
    m.strip((STEP + 0.05, -HALF + 0.06, under), (HALF - 0.2, -HALF + 0.06, under), 0.022)
    m.strip((HALF - 0.06, -HALF + 0.2, under), (HALF - 0.06, CORE - 0.05, under), 0.022)
    for start, end in (((0.75, -3.0), (3.9, -2.2)), ((0.75, -0.9), (3.9, -1.6)), ((0.75, 0.6), (3.9, 0.9))):
        cord = []
        for index in range(9):
            t = index / 8
            cord.append((start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t, ROOF - 0.05 - 0.45 * 4 * t * (1 - t)))
        with m.high():
            for a, b in zip(cord, cord[1:]):
                m.bar("Blackened steel", a, b, 0.012, 0.012)
        for x, y, height in cord[1:-1]:
            m.box("Amber light", (x, y, height - 0.05), (0.05, 0.05, 0.07))


def plant_and_roofs(m):
    m.slab("Granite", rectangle(-HALF, STEP, -HALF, CORE), ROOF + 0.12)
    m.slab("Granite", rectangle(-STONE, STONE, CORE, BACK), CORE_TOP - 0.2)
    base = CORE_TOP - 0.2
    m.box("Blackened steel", (1.2, 2.85, base + 0.55), (3.4, 1.4, 1.1), 0.01, "bottom")
    for y, yaw in ((2.13, 0), (3.57, math.pi)):
        with m.at((1.2, y, 0), yaw):
            for x in (-0.85, 0.85):
                m.vent(x, base + 0.2, 1.4, 0.75)
    with m.high():
        for x in (-1.5, -2.1):
            m.tube("Brushed steel", [(x, 2.8, base), (x, 2.8, base + 0.6)], 0.09, 10)
        m.tube("Brushed steel", [(-3.3, -2.4, SHAFT_TOP - 0.12), (-3.3, -2.4, SHAFT_TOP + 0.75)], 0.02, 6)
