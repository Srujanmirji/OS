"""The Institute: a panelled reading room. Three framed boards on the far wall, books, windows and a long table."""
import math

from architecture import SMALL_CORNICE, ceiling, coffers, cornice, door, floor, outlook, panelling, radiator, skirting, socket, switch, wall, window
import fittings as fit
import furniture as fur

SIZE = (10.4, 4.1, 10.4)
WALLS, TRIM, CEILING = "#7f8776", "#dcd4c2", "#e8e1d2"
DADO = 1.12
WINDOWS = [(-2.1, 1.0, 1.35, 2.15), (1.5, 1.0, 1.35, 2.15)]
PANEL = (2.36, 1.51)
VIEWS = {
    "back": ("back", (0, 2.4, 1.7), (0, -5.2, 1.3), 60),
    "left": ("left", (1.5, 0, 1.6), (-5.2, .2, 1.2), 60),
    "table": ("table", (.7, .6, 1.5), (3.0, -1.0, .75), 50),
}


def build(room):
    shell(room)
    with room.wall("back"):
        for index, x in enumerate((-3.15, 0, 3.15), 1):
            fit.framed_panel(room, f"Panel {index}", x, 1.48, *PANEL, paint="#e6dac2")
            fit.picture_light(room, x, 3.18, 1.1, power=26, reach=.26, target=.8)
            room.spot(f"Panel {index}", (x, -1.75))
    with room.wall("left"):
        for hole in WINDOWS:
            radiator(room, hole[0], 1.1, .62)
        fur.bookcase(room, -.3, 1.7, 3.0, cupboards=True, shelves=5, seed=3)
    with room.wall("right"):
        for index, x in enumerate((-3.3, -1.55, .2)):
            fur.bookcase(room, x, 1.7, 3.0, cupboards=True, shelves=5, seed=11 + index, fill=.93)
        fur.cabinet(room, 2.9, 1.8)
        with room.at((2.4, -.2, .78)):
            fit.table_lamp(room, .56, 22)
        with room.at((3.35, -.2, .78)):
            fit.plant(room, .5, "palm", "Ceramic", "#8d8a7e", seed=5)
    with room.wall("front"):
        fur.bookcase(room, -3.2, 1.9, 3.0, cupboards=True, shelves=5, seed=23)
        with room.at((2.6, 0, 0)):
            fur.cabinet(room, 0, 1.5)
            fur.stack(room, -.45, -.2, .78, seed=31, count=4, limit=1.1)
            with room.at((.38, -.2, .78)):
                fit.vase(room, .3, "#6b5a45")
        fit.wall_clock(room, 2.6, 2.1, .17)
    reading_table(room)
    window_corner(room)
    lights(room)


def shell(room):
    exit_hole = (0, 0, 1.7, 2.3)
    floor(room, tint="#e6d8cc")
    ceiling(room, tint=CEILING)
    for side in ("back", "left", "right", "front"):
        wall(room, side, tint=WALLS, openings={"left": WINDOWS, "front": [exit_hole]}.get(side, ()))
    coffers(room, 3, 3, depth=.24, tint=TRIM)
    cornice(room, SMALL_CORNICE, tint=TRIM, z=room.size[1] - .24)
    with room.wall("back"):
        panelling(room, 0, room.size[0], DADO, 12, finish="Walnut")
    with room.wall("left"):
        for hole in WINDOWS:
            window(room, *hole, columns=2, rows=3, tint=TRIM, wall_tint=WALLS, light=36)
        outlook(room)
        socket(room, 4.4)
    with room.wall("front"):
        door(room, width=exit_hole[2], height=exit_hole[3], leaves=2)
        switch(room, 1.25)
        fit.framed_panel(room, "Exit", 0, 2.62, 1.2, .375, frame="Black metal", bar=.018, depth=.03, paint="#1c1c22", finish="Sign")
    skirting(room, tint=TRIM, gaps={"front": [(0, 1.88)], "back": [(0, 10.4)]})


def reading_table(room):
    """The long table on the right, with work left on it. It stays below the camera, so it may stand in the open."""
    with room.at((2.75, -1.35, 0), math.pi / 2):
        fur.table(room, 2.3, .95, finish="Walnut")
        with room.at((0, 0, .74)):
            with room.at((-.55, .1, 0), .5):
                fit.desk_lamp(room, 12)
            with room.at((-.2, -.16, 0), .12):
                fit.papers(room, 4)
            with room.at((.12, -.2, 0), -.2):
                fit.notebook(room, "#6d3527")
            fur.stack(room, .62, .16, seed=4, count=4)
            fur.stack(room, .9, -.14, seed=9, count=2)
            with room.at((.36, .24, 0), 1):
                fit.mug(room, "#3f5158")
            with room.at((-.85, .22, 0)):
                fit.pen_pot(room)
        with room.at((-.5, -.62, 0), math.pi + .25):
            fur.chair(room)
        with room.at((.55, -.66, 0), math.pi - .1):
            fur.chair(room)
        with room.at((.1, .64, 0), -.12):
            fur.chair(room)


def window_corner(room):
    """Somewhere to read by the window."""
    with room.at((-3.1, -1.5, 0), .02):
        fit.rug(room, 2.0, 2.9)
    with room.at((-3.75, -1.95, 0), math.pi / 2 + .35):
        fur.armchair(room, tint="#7b4d33")
        fur.pillow(room, (.03, -.07, .45), .36, .25, -.3, tint="#5d6a58")
    with room.at((-3.7, -.95, 0)):
        fur.round_table(room, .25, .5)
        with room.at((0, 0, .5)):
            fur.stack(room, -.02, .04, seed=2, count=2)
            with room.at((.13, -.12, 0), -.6):
                fit.mug(room)
    with room.at((-4.55, -2.75, 0)):
        fit.floor_lamp(room, power=46)
    with room.at((-4.5, 4.45, 0)):
        fit.plant(room, 1.35, "rubber", "Ceramic", "#8f8674", .19, 4)
    with room.at((4.45, 4.5, 0)):
        fit.plant(room, 1.3, "palm", "Ceramic", "#5a615c", .19, 8)


def lights(room):
    top = room.size[1]
    for index, (x, y) in enumerate(((-1.75, -1.75), (1.75, -1.75), (-1.75, 1.75), (1.75, 1.75))):
        with room.at((x, y, top - .24)):
            fit.globe(room, .62, 105, .14, avatar=index < 2)
    # The lens in the middle coffer. It gives the visitor a shadow.
    fit.downlight(room, 0, .4, 90, 120, avatar=True, key=True)
