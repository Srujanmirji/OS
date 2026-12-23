"""One facade bay that exercises the kit. A demonstration only: the export leaves it out."""
from architecture import CORNICE, PLINTH, STRING_COURSE

WIDTH, HEIGHT, DEPTH = 10.8, 7.6, 5.0


def build(kit):
    m = kit.module("Sample bay")
    half = WIDTH / 2
    front = -DEPTH / 2
    recess = 1.3  # The wall stands back behind the columns, inside the footprint.
    door = (0, 0.45, 2.3, 3.25)
    windows = [(side * 3.45, 1.35, 1.5, 2.6) for side in (-1, 1)]
    upper = [(x, 5.25, 1.35, 1.25) for x in (-3.45, -1.25, 1.25, 3.45)]
    with m.at((0, recess, 0)):
        with m.face("front", WIDTH, DEPTH):
            m.wall("Limestone", -half, half, 0.45, 7.0, [door, *windows, *upper], 0.34, "Limestone trim")
            for index, opening in enumerate(windows):
                m.window(opening, 0.34, 2, (0.72,), kind=("library", "classroom")[index], lit=True, blind=0, drop=0.5)
                surround(m, opening)
            for index, opening in enumerate(upper):
                m.window(opening, 0.34, 2, kind=(0, 6, 3, 7)[index], lit=index != 1)
            m.door(0, 0.45, 2.3, 2.7, 0.34, transom=0.55, room_width=4.4, depth=3.0)
            m.extrude("Limestone trim", STRING_COURSE, [(-half, 0, 4.62), (half, 0, 4.62)])
            m.extrude("Granite", PLINTH, [(-half, 0, 0.45), (-1.3, 0, 0.45)])
            m.extrude("Granite", PLINTH, [(1.3, 0, 0.45), (half, 0, 0.45)])
            for x in (-1.75, 1.75):
                m.wall_light(x, 2.75)
            m.downpipe(half - 0.25, 0.45, 4.6)
            m.vent(4.75, 1.4, 0.6, 0.5)
    # Portico: granite podium, four columns, entablature and a lit soffit.
    m.steps(0, front, 0, WIDTH, 3)
    m.slab("Granite", [(-half, front + 0.98), (half, front + 0.98), (half, front + recess + 0.4), (-half, front + recess + 0.4)], 0.45)
    for x in (-4.7, -2.2, 2.2, 4.7):
        m.column(x, front + 0.66, 0.45, 4.1, 0.27)
    m.box("Limestone trim", (0, front + 0.66, 4.83), (WIDTH, 0.8, 0.56), 0.015)
    m.quad("Limestone trim", (-half, front + 1.05, 4.60), (half, front + 1.05, 4.60), (half, front + recess, 4.60), (-half, front + recess, 4.60))
    for x in (-3.45, 0, 3.45):
        m.downlight(x, front + 1.17, 4.595)
    m.slab("Roof", [(-half, front + 0.26), (half, front + 0.26), (half, front + recess), (-half, front + recess)], 5.12)
    with m.at((0, 0, 5.1)):
        m.railing([(-half + 0.1, front + 0.35, 0), (half - 0.1, front + 0.35, 0)], 0.95)
    m.extrude("Limestone trim", CORNICE, [(-half, DEPTH / 2, 7.0), (-half, front + recess, 7.0), (half, front + recess, 7.0), (half, DEPTH / 2, 7.0)])
    m.slab("Roof", [(-half, front + recess), (half, front + recess), (half, DEPTH / 2), (-half, DEPTH / 2)], 7.4)
    for side in ("left", "right"):
        with m.face(side, WIDTH, DEPTH):
            m.wall("Brick", -DEPTH / 2 + (0 if side == "left" else recess), DEPTH / 2 - (recess if side == "left" else 0), 0, 7.0)
    m.sign_and_door("Sample", DEPTH, front + 0.4)
    for x in (-3.45, 0, 3.45):
        m.lamp((x, front + 0.35, 3.5), 130)
    m.lamp((0, front - 1.5, 3.6), 500)
    m.pool(0, front - 1.4, 2.6, 0.012, 0.5)
    return kit.finish(m)


def surround(m, opening):
    """Raised stone architrave."""
    x, z, width, height = opening
    for side in (-1, 1):
        m.box("Limestone trim", (x + side * (width / 2 + 0.09), -0.03, z + height / 2), (0.18, 0.06, height), 0.012, "back bottom")
    m.box("Limestone trim", (x, -0.045, z + height + 0.12), (width + 0.46, 0.09, 0.24), 0.012, "back")
