"""The Institute: a university reading room at dusk.

The far wall is one run of oak joinery. Four book bays hold three niches, and each niche holds one of the
education boards, oldest on the left. Two reading tables leave an aisle that leads to them.
"""
import math

from architecture import SMALL_CORNICE, ceiling, coffers, cornice, door, floor, socket, switch, wall
import fittings as fit
import furniture as fur
import institute_finish as wear
import institute_parts as own
from mesh import linear

SIZE = (9.6, 4.1, 9.6)
FINISHES = {
    **wear.FINISHES,
    "Old carpet": {"color": "#ffffff", "roughness": 1, "map": "institute-rug-d", "use": "the long carpet in the aisle"},
    "Wool": {"color": "#ffffff", "roughness": 1, "map": "fabric-d", "tile": .32, "use": "curtains, cushions and the plain rug"},
    "Opal glass": {"color": "#ffdcae", "glow": 1.7, "use": "the ceiling lamps"},
}
LICENCES = wear.LICENCES
WALLS, TRIM, CEILING, CLOTH, HIDE = "#838270", "#cfc8b8", "#ddd6c8", "#4a5652", "#84553a"
SASH = "#9a9088"  # Oak that has had a century of sun.
BAY, NICHE = .66, 2.32
SHEET, PAPER = (1.50, .94), "#a89672"  # The page in Institute.tsx has the same proportions and colour.
WINDOWS = [(-1.35, .74, 1.5, 2.6), (2.35, .74, 1.5, 2.6)]
EXIT = (0, 0, 1.7, 2.3)
KEY = 400  # Watts of the lamp that throws the visitor's shadow.
VIEWS = {
    "back": ("back", (.6, 2.6, 1.8), (-.2, -4.8, 1.3), 60),
    "left": ("left", (1.6, .9, 1.7), (-4.8, .5, 1.35), 60),
    "right": ("right", (-1.4, -1.6, 1.7), (4.8, .8, 1.3), 60),
    "table": ("table", (.55, -1.6, 1.45), (2.5, .5, .75), 50),
    "corner": ("corner", (-1.2, -1.2, 1.6), (-4.2, -4.4, .8), 55),
    "board": ("board", (-1.2, -2.0, 1.6), (3.2, -4.8, 1.3), 55),
    "sphere": ("sphere", (.75, 2.6, 1.55), (1.5, 4.1, 1.05), 45),
}


def build(room):
    shell(room)
    far_wall(room)
    book_wall(room)
    window_wall(room)
    door_wall(room)
    reading_tables(room)
    corner(room)
    lights(room)
    fewer_maps(room)
    wear.finish(room)


def fewer_maps(room):
    """The kit gives soil and rug edges the shared carpet and door sills the shared stone: 200 KB of maps for
    a few hand-sized patches. They wear what the room already has."""
    for source, target, tint in (("Carpet", "Wool", None), ("Stone", "Oak", own.TIMBER), ("Dark walnut", "Walnut", None)):
        patches, host = room.groups.pop(source), room.groups[target]
        scale, start = room.tile(source) / room.tile(target), len(host.points)
        host.uvs += [(u * scale, v * scale) for u, v in patches.uvs]
        host.faces += [tuple(start + i for i in face) for face in patches.faces]
        host.tints += [linear(tint)] * len(patches.tints) if tint else patches.tints
        for name in ("points", "normals", "density", "parts"):
            getattr(host, name).extend(getattr(patches, name))


def shell(room):
    floor(room, tint="#c3c4c8")
    ceiling(room, tint=CEILING)
    for side in ("back", "left", "right", "front"):
        wall(room, side, "Distemper", WALLS, openings={"left": WINDOWS, "front": [EXIT]}.get(side, ()))
    coffers(room, 3, 3, depth=.24, tint=TRIM)
    cornice(room, SMALL_CORNICE, tint=TRIM, z=room.size[1] - .24)
    with room.wall("left"):
        own.dado(room, 0, room.size[2], .70, 13, rail=False)
    with room.wall("front"):
        for x in (-2.87, 2.87):
            own.dado(room, x, 3.86, .92, 5)
        door(room, width=EXIT[2], height=EXIT[3], leaves=2, finish="Walnut", tint=own.WALNUT)
        for x in (-.425, .425):
            room.box("Brass", (x, .074, .17), (.74, .006, .20), .002, omit="back")  # Kick plates, for the trolley and for boots.
        switch(room, 1.25, 1.2)
        fit.framed_panel(room, "Exit", 0, 2.62, 1.2, .375, frame="Black metal", bar=.018, depth=.03, paint="#1c1c22", finish="Sign")
    with room.wall("right"):
        own.dado(room, 3.445, 2.71, .92, 4)


def far_wall(room):
    step = BAY + NICHE
    with room.wall("back"):
        for index in range(4):
            own.bay(room, (index - 1.5) * step, BAY, seed=41 + index)
        for index in range(3):
            own.niche(room, f"Panel {index + 1}", (index - 1) * step, NICHE, SHEET, PAPER, 13)
        own.entablature(room, 0, room.size[0], [((index - 1.5) * step, .36, 13) for index in range(4)])
        ledge(room, step)
    with room.at((1.49, 4.02, 0), .16):
        own.plinth(room)
        with room.at((0, 0, .94)):
            own.armillary(room)


def ledge(room, step):
    """Things put down in front of the boards, below the reader's line of sight."""
    top = own.CUPBOARD
    for x, y, seed, count in ((-step - .82, -.10, 5, 3), (-step + .2, -.12, 14, 2), (.86, -.11, 8, 3), (step + .55, -.10, 22, 4)):
        with room.at((x, own.FACE * -1, 0)):
            fur.stack(room, 0, y, top, seed=seed, count=count, limit=top + .2)
    with room.at((-.78, -.25, top)):
        fit.vase(room, .27, "#6a5c49")
    with room.at((-step + .84, -.25, top)):
        fit.plant(room, .42, "rubber", "Ceramic", "#75705f", seed=3)
    with room.at((step - .8, -.25, top)):
        fit.vase(room, .2, "#48534f")


def book_wall(room):
    width, count, start = 1.62, 4, -room.size[2] / 2 + own.DEPTH + .03
    with room.wall("right"):
        middles = [start + (index + .5) * width for index in range(count)]
        for index, x in enumerate(middles):
            own.bay(room, x, width, seed=61 + index, shelves=6 if room.high else 5)
        run = width * count
        own.entablature(room, start + run / 2 - .19, run + .38, [(x, .7, 24) for x in middles], returned=True)
        own.gable(room, start + run)
        # Beside a board, and out of the way of the camera that follows a reader there.
        own.ladder(room, middles[1] - .20, start + .1, start + run - .08)
        own.catalogue(room, 3.55)
        with room.at((3.12, -.22, 1.18)):
            fit.table_lamp(room, .52, 20, tint="#5a6158")
        with room.at((3.9, -.24, 1.18)):
            fit.plant(room, .46, "palm", "Ceramic", "#8d8a7e", seed=5)
        fur.stack(room, 3.5, -.24, 1.18, seed=31, count=3, limit=1.4)
        fit.wall_clock(room, 3.55, 2.45, .19)


def window_wall(room):
    with room.wall("left"):
        for hole in WINDOWS:
            wear.window(room, *hole, SASH, CLOTH, light=26)
        wear.street(room)
        wear.shelved(room, .5, 1.36, 3.0, .34, 7, "Oak", own.TIMBER, .9, 3)
        socket(room, -2.9)


def door_wall(room):
    with room.wall("front"):
        own.chalkboard(room, -2.9, 1.08, 2.3, 1.2)
        wear.shelved(room, 3.3, 1.9, 1.12, .32, 2, "Oak", own.TIMBER, .8, 23)
        fur.stack(room, 2.7, -.16, 1.12, seed=36, count=4, limit=1.5)
        with room.at((3.8, -.16, 1.12)):
            fit.table_lamp(room, .5, 16, tint="#7a4a35")
        fit.framed_panel(room, "Drawing", 3.05, 1.60, 1.2, .8, frame="Walnut", tint=own.WALNUT, bar=.03, depth=.025, paint="#ddd2ba")
    with room.at((1.28, -4.52, 0)):
        own.umbrellas(room)


def reading_tables(room):
    for side in (-1, 1):
        with room.at((side * 2.4, .25, 0), math.pi / 2):
            fur.table(room, 2.5, 1.0, tint=own.WALNUT)
            with room.at((0, 0, .74)):
                for x in (-.62, .62):
                    with room.at((x, 0, 0)):
                        own.reading_lamp(room)
                (left_work if side < 0 else right_work)(room)
    # Table frames are turned a quarter: +x points at the boards and -y at the aisle side of the right table.
    seats = ((2.4, -.38, 1, .06, .20), (2.4, .92, 1, -.05, .14), (2.4, .3, -1, .22, .30), (-2.4, -.32, 1, -.08, .16), (-2.4, .86, 1, .12, .26), (-2.4, .28, -1, .0, .14))
    for x, y, side, turn, back in seats:
        outward = side if x > 0 else -side
        with room.at((x + outward * (.5 + back), y, 0), math.pi / 2 * (-1 if outward < 0 else 1) + math.pi + turn):
            fur.chair(room, tint=own.WALNUT, seat_tint=HIDE)
    carpet(room)


def carpet(room, width=2.1, length=3.36):
    """The rug lies a little askew: people walk over it to reach the boards."""
    x, y, z = width / 2, length / 2, .010
    with room.at((.02, .62, 0), .012):
        with room.lightmap(1.3):
            room.quad("Old carpet", (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z), uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
        corners = [(-x, -y), (x, -y), (x, y), (-x, y)]
        for a, b in zip(corners, corners[1:] + corners[:1]):
            foot = [(p[0] * 1.004, p[1] * 1.003, 0) for p in (a, b)]
            room.quad("Carpet", foot[0], foot[1], (*b, z), (*a, z), tint="#2c1f1c")
        wear.fringe(room, width, length, z)


def right_work(room):
    with room.at((-.1, -.24, 0), .12):
        own.open_book(room)
    with room.at((.28, -.27, 0), -.25):
        own.sheets(room, ("typed", "typed", "notes"), seed=1)
    with room.at((.30, -.25, .006), .5):
        room.tube("Walnut", [(-.08, 0, .004), (.08, 0, .004)], .004, 6)
    fur.stack(room, .93, .2, seed=4, count=4)
    fur.stack(room, .96, -.22, seed=9, count=2)
    with room.at((-.42, -.30, 0), 1):
        fit.mug(room, "#3f5158")
    with room.at((-.98, .22, 0), 2.9):
        own.open_book(room, .26, .19, "#2f3d4a", 6)
    fur.stack(room, -.2, .27, seed=17, count=3)


def left_work(room):
    with room.at((.12, .24, 0), 3.05):
        own.open_book(room, .32, .23, "#37473a", 3)
    with room.at((-.25, .27, 0), 2.7):
        fit.notebook(room, "#6d3527")
    fur.stack(room, .35, -.24, seed=12, count=5)
    fur.stack(room, -.98, .16, seed=19, count=3)
    with room.at((-.86, -.24, 0), .3):
        own.sheets(room, ("notes", "typed", "typed"), seed=5)
    with room.at((.92, .28, 0)):
        fit.pen_pot(room)
    with room.at((.42, .3, 0), 2):
        fit.mug(room, "#c9bfa9")


def corner(room):
    """Two old armchairs by the window, and a bag somebody will come back for."""
    with room.at((-3.45, -3.15, 0), .05):
        wear.striped_rug(room, 2.3, 2.4)
    with room.at((-4.05, -3.05, 0), math.pi / 2 + .22):
        fur.armchair(room, tint=HIDE)
        fur.pillow(room, (.03, -.05, .45), .36, .25, -.3, "Wool", CLOTH)
    with room.at((-2.85, -3.78, 0), math.pi - .35):
        fur.armchair(room, tint=HIDE)
    with room.at((-3.85, -3.95, 0)):
        fur.round_table(room, .27, .5)
        with room.at((0, 0, .5)):
            fur.stack(room, -.03, .05, seed=2, count=3)
            with room.at((.14, -.12, 0), -.6):
                fit.mug(room)
    with room.at((-4.45, -4.1, 0)):
        fit.floor_lamp(room, power=38)
    with room.at((-2.33, -3.72, 0), 1.25):
        own.satchel(room)


def lights(room):
    """The two far lamps also light the visitor: seen from the door, their streaks lie on the waxed floor."""
    top = room.size[1]
    for index, (x, y) in enumerate(((-2.4, -2.2), (2.4, -2.2), (-2.4, 2.4), (2.4, 2.4))):
        with room.at((x, y, top - .24)):
            own.school_lamp(room, .66, 90, avatar=index > 0)
    # The middle lamp is the strongest and gives the visitor his shadow.
    with room.at((0, .2, top - .24)):
        own.school_lamp(room, .66, 30)
        room.spotlight((0, 0, -.78), (0, 0, -3), KEY, 146, .35, own.LAMPLIGHT, .12, key=True)
