"""The project displays: three free-standing LED walls on steel frames, and the wall display behind the model.

Every display is a set of boards the game paints: a header with the name and summary, the wide screenshot and the
phone screenshot. Workshop.tsx knows them as "<slug> header", "<slug> cover" and "<slug> phone".
"""
import math

from mathutils import Vector

from workshop_parts import IRON

STEEL = "#4b4f52"  # Painted box section: lighter than the screens, so the frame reads as a frame.

COVER, PHONE = 1200 / 1920, 1212 / 560  # Height over width of the screenshots.
HALF, TOP = 2.1, 3.04
# What each picture throws into the room: white armchair, teal charts, blue cubes, evening sky.
SPILL = {"vision3d": (1, .84, .70), "trust-analyzer": (.66, .86, 1), "tanvo": (.56, .73, 1), "srujan-os": (.86, .66, .92)}
# Where to stand for a rig: along it, out from it and how near. In the aisle two compete and the one in view wins.
# Slug, side, metres from the middle line, y and turn. A reader's camera hangs 3.4 m behind him, so the two on the left
# stand 4.4 m apart. From the door each must show its name past the one in front, and the first must fit a 16:10 screen.
RIGS = (("vision3d", -1, 3.1, -.2, .25), ("trust-analyzer", 1, 3.1, 1.65, .3), ("tanvo", -1, 2.75, 4.65, .25))


def displays(room):
    for slug, side, aside, y, turn in RIGS:
        # Alternate sides, so the walk to the model passes each in turn.
        with room.at((side * aside, y, 0), -side * turn):
            rig(room, slug, side)
    with room.wall("back"):
        wall_display(room)


def screen(room, slug, shot, x, middle, width, ratio, front, power):
    """A display cabinet: 60 mm of housing, a thin bezel and the lit face. `front` is where its back is fixed."""
    height, bezel, deep = width * ratio, .022, .062
    z = middle - height / 2
    for s in (-1, 1):
        room.box(IRON, (x + s * (width + bezel) / 2, front - deep / 2, middle), (bezel, deep, height + bezel * 2), .004, omit="back")
        room.box(IRON, (x, front - deep / 2, middle + s * (height + bezel) / 2), (width, deep, bezel), .004, omit="back left right")
    room.print(f"{slug} {shot}", "Sign", x, z, width, height, front - deep + .008, tint=(.05, .055, .07))
    room.area((x, front - deep - .03, middle), (x, front - 3, middle - .7), (width, height), power, SPILL[slug])
    return z, z + height


def board(room, name, x, z, width, height, front, deep=.05):
    """A lit header in a shallow steel tray."""
    room.box(IRON, (x, front - deep / 2 + .004, z + height / 2), (width + .03, deep - .008, height + .03), .004)
    room.print(name, "Sign", x, z, width, height, front - deep - .0005, tint=(.03, .03, .04))


# ---- free-standing rigs --------------------------------------------------------------

def rig(room, slug, side):
    skeleton(room)
    board(room, f"{slug} header", 0, 2.40, 4.12, .56, -.03)
    for x, width, ratio, shot, power in ((side * .605, 2.75, COVER, "cover", 190), (-side * 1.475, .82, PHONE, "phone", 60)):
        screen(room, slug, shot, x, 1.43, width, ratio, -.03, power)
    kick(room)
    cabinets(room)
    with room.at((0, .165, 0), math.pi):
        board(room, f"{slug} back", side * 1.475, 2.42, 1.17, .5, 0, .04)
    room.solid((0, .03, TOP / 2), (HALF * 2 + .16, .3, TOP))
    near = -side * 1.3
    room.anchor(f"{slug} display", (near, 0, 0))
    room.spot(f"{slug} aisle", (near, -3.7), 2.6)
    room.spot(f"{slug} near", (near, -1.1), 1.35)
    room.spot(f"{slug} far", (side * .9, -.92), 1.5)


def skeleton(room):
    """Box-section posts and beams on outriggers, braced behind and weighted with steel plates."""
    y = .05
    for s in (-1, 1):
        x = s * (HALF + .03)
        room.box("Enamel", (x, y, TOP / 2), (.08, .1, TOP), .006, omit="bottom", tint=STEEL)
        room.box("Enamel", (x, .04, .045), (.1, 1.05, .07), .006, tint=STEEL)
        for end in (-.44, .52) if room.high else ():
            room.lathe("Steel", [(.045, 0), (.045, .008), (.014, .014), (.014, .04)], (x, end, 0), 14)
        room.bar("Enamel", (x, .49, .09), (x, .1, 2.2), .05, .05, .003, tint=STEEL)
        for k in range(3):
            room.box("Steel", (x, .36, .092 + k * .026), (.30, .22, .024), .003, tint="#7d7f80")
    room.box("Enamel", (0, y, TOP - .04), (HALF * 2 - .02, .1, .08), .006, omit="left right", tint=STEEL)
    for z in (.42, 1.3, 2.34):
        room.box("Enamel", (0, y + .02, z), (HALF * 2 - .02, .05, .06), 0, omit="left right", tint=STEEL)
    # The black skin between the screens.
    room.box("Enamel", (0, -.008, (TOP + .24) / 2), (HALF * 2 + .02, .03, TOP - .32), 0, omit="left right", tint="#24272b")


def kick(room):
    """Below the screens: a punched steel panel, the power rail and its lead."""
    room.box("Enamel", (0, -.01, .235), (HALF * 2 - .02, .03, .21), .004, tint="#3b3f43")
    for i in range(24 if room.high else 0):
        for z in (.193, .228, .263):
            room.panel(IRON, -1.9 + i * .1652, z, .09, .014, -.0256, tint="#404040")


def cabinets(room):
    """The back: die-cast LED modules with their handles, hub boxes and daisy-chained leads."""
    columns, rows, size = 8, 5, .505
    left, low = -columns * size / 2, .42
    with room.lightmap(.6):
        for i in range(columns):
            for j in range(rows):
                x, z = left + (i + .5) * size, low + (j + .5) * size
                with room.at((x, .078, z)):
                    room.box("Enamel", (0, .012, 0), (size - .012, .05, size - .012), 0, omit="front bottom", tint="#43474c")
                    if not room.high:
                        continue
                    if (i + j) % 2:
                        room.box("Enamel", (0, .043, .02), (.2, .03, .24), 0, omit="front", tint="#555a5f")
                        with room.at((.07, .0595, .11), math.pi):
                            room.panel("Bulb", 0, 0, .008, .008, tint="#184a2a")
                    room.box("Enamel", ((i % 2 - .5) * .34, .045, 0), (.02, .03, size - .09), 0, omit="front top bottom", tint="#34373b")
        for j in range(rows):
            z = low + (j + .5) * size
            for i in range(j % 2, columns - 1 if room.high else 0, 2):
                x = left + (i + 1) * size
                room.curve("Plastic", [(x - .19, .145, z - .06), (x - .02, .175, z - .14), (x + .19, .145, z - .06)], .009, 2, segments=3, caps=False, tint="#131314")
        trunk = left + .52
        room.curve("Plastic", [(trunk, .15, low + rows * size - .3), (trunk + .02, .19, 1.7), (trunk - .03, .18, .7), (trunk + .05, .22, .12), (trunk + .2, .5, .02), (trunk + .1, .95, .016)], .016, 4, segments=5, tint="#131314")
    room.box(IRON, (trunk + .5, .21, .3), (.42, .16, .26), .008)
    room.box("Bulb", (trunk + .62, .292, .36), (.03, .003, .008), 0, omit="front", tint="#7a3a10")


# ---- the wall display -----------------------------------------------------------------

def wall_display(room):
    """SRUJAN OS hangs on steel rails across the concrete panel, over the model. Clear of the Tanvo rig for a reader."""
    room.box("Board-formed concrete", (.85, -.05, 2.42), (6.5, .1, 3.0), .012, omit="back", tint="#d6d1c8")
    for z in (1.75, 3.2):
        room.box("Steel", (.85, -.115, z), (6.2, .03, .045), .003)
    slug, foot = "srujan-os", 1.5
    places = {"cover": (2.08, 2.7, COVER, 60), "phone": (-1.31, .78, PHONE, 18)}
    for shot, (x, width, ratio, power) in places.items():
        screen(room, slug, shot, x, foot + width * ratio / 2, width, ratio, -.13, power)
    # From the door only the two metres between the rigs show, so the name hangs there.
    board(room, f"{slug} header", -.10, foot, 1.5, 1.69, -.13, .055)
    with room.lightmap(.4):
        for x in (-1.31, 2.08, -.10):
            room.curve("Plastic", [(x + .1, -.13, foot + .1), (x + .12, -.12, foot - .18), (x + .16, -.115, .95)], .011, 5, segments=6, tint="#141415")
        room.box("Steel", (.85, -.12, .93), (6.1, .06, .06), .003, tint="#9a9c9d")
    room.anchor(f"{slug} display", (.5, 0, 0))
    room.spot(f"{slug} aisle", (.1, -3.38), 1.8)  # Further right, the end of the Trust Analyzer rig would stand in the picture.
