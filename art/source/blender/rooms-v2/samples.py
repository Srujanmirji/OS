"""The sample sheet: every kit part in one small room, for looking at. It is never shipped.

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python build.py -- samples \
        --tier high --no-bake --preview DIR --views library,study,desk,corner,entry
"""
import math

from architecture import ceiling, coffers, cornice, door, floor, outlook, panelling, radiator, skirting, slats, socket, switch, wall, window
import fittings as fit
import furniture as fur

SIZE = (9, 3.6, 7)
WALLS, TRIM = "#8c9488", "#e6e0d2"
VIEWS = {
    "chair": ("chair", (2.6, -.6, 1.15), (1.5, .6, .6), 48),
    "table": ("table", (1.2, -.2, 1.35), (2.6, -1.8, .7), 50),
    "door": ("door", (-1.2, -1.4, 1.5), (0, -3.5, 1.2), 50),
    "window": ("window", (2.4, 1.6, 1.4), (4.5, 1.1, 1.3), 60),
    "books": ("books", (-1.9, 2.0, 1.5), (-1.9, 3.5, 1.45), 45),
    "library": ("library", (-1.4, -1.0, 1.6), (-3.2, 3.4, 1.2), 52),
    "study": ("study", (1.6, -1.6, 1.6), (2.2, 3.4, 1.0), 52),
    "desk": ("desk", (.45, .4, 1.25), (1.25, 1.75, .82), 46),
    "corner": ("corner", (-.4, .6, 1.5), (-4.2, -2.2, .5), 56),
    "entry": ("entry", (1.0, 2.6, 1.6), (.4, -3.5, 1.1), 60),
    "seats": ("seats", (-1.0, 1.6, 1.1), (-3.0, -.4, .5), 50),
}


def build(room):
    holes = [(-1.2, .9, 1.2, 1.9), (1.4, .9, 1.2, 1.9)]
    floor(room)
    ceiling(room, tint="#e9e4d8")
    wall(room, "back", tint=WALLS)
    wall(room, "left", tint=WALLS)
    wall(room, "right", tint=WALLS, openings=holes)
    wall(room, "front", tint=WALLS, openings=[(0, 0, 1.7, 2.1)])
    skirting(room, tint=TRIM, gaps={"front": [(0, 1.88)]})
    cornice(room, tint="#e9e4d8", z=3.34)
    coffers(room, 3, 2, tint=TRIM)
    with room.wall("right"):
        for hole in holes:
            window(room, *hole, tint=TRIM, wall_tint=WALLS)
            radiator(room, hole[0])
        outlook(room)
        fit.curtain(room, -2.05, .1, .4, 2.9, 4)
        socket(room, .2)
    with room.wall("front"):
        door(room, width=1.7, leaves=2)
        switch(room, 1.2)
        slats(room, 3.2, .16, 1.8, 2.7)
        panelling(room, -2.8, 2.6, tint=TRIM)
    with room.wall("back"):
        fur.bookcase(room, -3.4, 1.5, 2.6, cupboards=True, shelves=5)
        fur.bookcase(room, -1.75, 1.5, 2.6, seed=7, fill=.8)
        fit.framed_panel(room, "Panel", 1.6, 1.25, 1.6, 1.0)
        fit.picture_light(room, 1.6, 2.42, .8)
        fur.cabinet(room, 1.6, 1.6)
        with room.at((1.05, -.2, .78)):
            fit.table_lamp(room)
        with room.at((2.0, -.2, .78)):
            fit.vase(room)
        with room.at((2.3, -.2, .78)):
            fit.plant(room, .4, "palm")
        fit.wall_clock(room, 3.3, 2.0)
    with room.at((1.6, 1.4, 0)):
        fur.desk(room)
        with room.at((0, 0, .74)):
            desk_things(room)
    with room.at((1.5, .55, 0), math.pi + .4):
        fur.office_chair(room)
    with room.at((-3.0, .1, 0), math.pi / 2 + .1):
        fur.sofa(room, 2)
        fur.pillow(room, (-.42, -.02, .46), yaw=.35, tilt=-.42)
    with room.at((-1.55, -1.5, 0), math.pi - .6):
        fur.armchair(room, finish="Fabric", tint="#6b6f62")
    with room.at((-1.8, .15, 0)):
        fur.round_table(room, .3, .45)
        with room.at((0, 0, .45)):
            fit.mug(room, handle=1)
            fur.stack(room, .02, .14, count=2)
    with room.at((-2.2, -.2, 0), math.pi / 2):
        fit.rug(room, 2, 3)
    with room.at((-3.9, -1.6, 0)):
        fit.floor_lamp(room)
    with room.at((-3.9, 1.6, 0)):
        fit.plant(room, 1.5)
    with room.at((4.0, -2.9, 0)):
        fit.plant(room, 1.6, "palm", "Concrete", "#8c8880", seed=3)
    with room.at((2.6, -1.4, 0)):
        fur.table(room, 1.5, .7, legs="trestle", finish="Oak")
        with room.at((.3, 0, .74)):
            fit.laptop(room)
        with room.at((-.4, 0, .74)):
            fit.carton(room)
    with room.at((2.4, -2.1, 0), math.pi):
        fur.chair(room)
    with room.at((1.5, -2.2, 0)):
        fur.stool(room)
    with room.at((0, 0, 3.6)):
        fit.globe(room, 1.0, 60)
    with room.at((1.9, -1.4, 3.6)):
        fit.pendant(room, 1.5, 40, avatar=True)


def desk_things(room):
    with room.at((.45, -.1, 0), math.pi):
        fit.desk_lamp(room)
    with room.at((-.25, -.16, 0), math.pi):
        fit.monitor(room)
    with room.at((-.25, .1, 0), math.pi):
        fit.keyboard(room)
    with room.at((-.56, .1, 0), math.pi):
        fit.mouse(room)
    with room.at((.25, .16, 0), .2):
        fit.papers(room)
    with room.at((.5, .2, 0), -.3):
        fit.notebook(room)
    with room.at((.62, -.2, 0)):
        fit.pen_pot(room)
    with room.at((.02, .22, 0)):
        fit.mug(room, "#41525a")
