"""The desk and everything on it. The screen, the keyboard and the power button stand where room.ts says."""
import math

import fittings as fit
import studio_objects as things
from studio_pc import FANS, RADIUS

TOP = .76


def desk(room):
    """Origin at the desk's middle on the floor, seen from the chair: the sitter is at -y, x runs to his right."""
    with room.lightmap(1.8):
        room.box("Oak", (0, 0, TOP - .016), (1.6, .75, .032), .006)
    for s in (-1, 1):
        for y in (-.31, .31):
            room.box("Black metal", (s * .74, y, (TOP - .032) / 2), (.04, .04, TOP - .032), .003, omit="top bottom")
        room.box("Black metal", (s * .74, 0, .02), (.04, .58, .04), .003, omit="front back bottom")
        room.box("Black metal", (s * .74, 0, TOP - .052), (.04, .58, .04), .003, omit="front back top")
    room.box("Black metal", (0, .31, TOP - .062), (1.44, .03, .06), .003, omit="top left right")
    room.solid((0, 0, .375), (1.6, .75, .75))
    with room.at((0, 0, TOP)):
        screen(room)
        room.box("Leather", (-.02, -.215, .0015), (.80, .30, .004), .001, omit="bottom", tint="#7a5a45")
        with room.at((-.08, -.23, .0035)):
            fit.keyboard(room, tint="#8c8a86", keys="#d9d4ca")
        with room.at((.24, -.23, .0035)):
            fit.mouse(room, tint="#d2cdc3")
        with room.at((-.66, .17, 0)):
            fit.desk_lamp(room, 11, tint="#2b2c2e", reach=.24)
        with room.at((.61, -.12, 0)):
            tower(room)
            with room.at((-.005, .04, .46), 2.6):
                things.headphones(room)
        clutter(room)
    under(room)


def clutter(room):
    with room.lightmap(.8):
        with room.at((-.60, -.20, 0), .16):
            things.open_notebook(room)
        with room.at((-.50, .02, 0)):
            fit.mug(room, "#d9cfbd", 2.7)
        with room.at((-.745, .02, 0)):
            fit.pen_pot(room, "#5a6a62", 4)
        with room.at((.42, -.17, 0), -.20):
            things.phone(room)
        with room.at((.36, .13, 0), .5):
            things.swatches(room)
        with room.at((-.50, .26, 0)):
            things.speaker(room)
        with room.at((.40, .26, 0)):
            things.speaker(room)


def under(room):
    """The bin, the power strip and the leads nobody tidies."""
    with room.at((-.52, .18, 0)):
        things.bin_basket(room)
    room.box("Plastic", (.18, .335, .60), (.34, .05, .035), .004, tint="#d8d4ca")
    for x, sag, end in ((.02, .46, .10), (.50, .40, .22), (-.42, .50, .06)):
        fit.cable(room, [(x, .372, .755), (x + (end - x) * .3, .36, sag), (end, .345, .585)])
    fit.cable(room, [(.34, .345, .60), (.52, .36, .34), (.60, .33, .05), (.78, .45, .012), (.95, .60, .03), (1.02, .665, .28)], .004)


def screen(room):
    """An ultrawide display around the picture the game draws at (0, -.07, .35)."""
    room.box("Plastic", (0, -.052, .35), (.892, .028, .394), .006, tint="#1a1a1c")
    room.box("Plastic", (0, -.026, .35), (.46, .03, .22), .010, tint="#1a1a1c")
    room.box("Steel", (0, .02, .17), (.06, .022, .34), .004)
    room.box("Steel", (0, 0, .006), (.26, .20, .012), .004)
    room.area((0, -.09, .35), (0, -1, .2), (.86, .36), 2.2, (.45, .60, 1))


def tower(room):
    """A graphite case with a glass front and a glass side, so its fans can be seen. studio_pc.py holds what moves."""
    w, d, h, skin = .22, .46, .46, .008
    shell, dark = dict(tint="#3a3c40"), dict(tint="#17181a")
    room.box("Enamel", (0, 0, h - skin / 2), (w, d, skin), .003, **shell)
    room.box("Enamel", (0, 0, .018), (w, d, .012), .003, **shell)
    room.box("Enamel", (w / 2 - skin / 2, 0, h / 2 + .008), (skin, d, h - .024), .002, omit="top bottom", **shell)
    room.box("Enamel", (0, d / 2 - skin / 2, h / 2 + .008), (w - skin * 2, skin, h - .024), omit="top bottom", **shell)
    room.box("Enamel", (.0745, -d / 2 + .004, h / 2 + .008), (.0550, .008, h - .024), .002, omit="top bottom", **shell)
    for z in (.024 + .004, h - skin - .004):
        room.box("Black metal", (-w / 2 + .004, 0, z), (.008, d, .012), .002)
    room.box("Black metal", (-w / 2 + .004, -d / 2 + .004, h / 2 + .008), (.008, .008, h - .03), .002)
    room.box("Black metal", (-w / 2 + .004, d / 2 - .004, h / 2 + .008), (.008, .008, h - .03), .002)
    for sx in (-1, 1):
        for sy in (-1, 1):
            room.lathe("Plastic", [(.013, 0), (.015, .012), (0, .012)], at=(sx * .08, sy * .18, 0), segments=12, tint="#151516")
    # Glass: the left side and the front beside the button strip.
    room.quad("Glass", (-w / 2 + .001, d / 2, .024), (-w / 2 + .001, -d / 2, .024), (-w / 2 + .001, -d / 2, h - skin), (-w / 2 + .001, d / 2, h - skin))
    room.quad("Glass", (-w / 2, -d / 2 + .001, .024), (.047, -d / 2 + .001, .024), (.047, -d / 2 + .001, h - skin), (-w / 2, -d / 2 + .001, h - skin))
    with room.lightmap(.8):
        for x, y, z in FANS:
            fan_frame(room, x, y, z, dark["tint"])
        insides(room, w, d, h)
    room.area((-.01, 0, h - skin - .004), (-.02, 0, 0), (.12, .34), 5, (1, .90, .80))


def fan_frame(room, x, y, z, tint):
    """The square housing round one rotor: four bars and rounded corners."""
    r, deep = RADIUS + .0065, .026
    for s in (-1, 1):
        room.box("Plastic", (x + s * (r + .001), y, z), (.004, deep, r * 2 + .006), omit="", tint=tint)
        room.box("Plastic", (x, y, z + s * (r + .001)), (r * 2, deep, .004), omit="left right", tint=tint)
        for t in (-1, 1):
            corner = [(x + s * r, y - deep / 2, z + t * r), (x + s * r * .55, y - deep / 2, z + t * r), (x + s * r * .78, y - deep / 2, z + t * r * .78), (x + s * r, y - deep / 2, z + t * r * .55)]
            room.add("Plastic", corner, [(0, 1, 2, 3) if s * t > 0 else (3, 2, 1, 0)], tint=tint)


def insides(room, w, d, h):
    """Board, cooler, memory and graphics card, seen through the side glass from -x."""
    inner = w / 2 - .010
    room.box("Plastic", (inner - .004, .02, .255), (.006, .30, .31), .001, omit="right", tint="#33403f")
    room.box("Enamel", (.0, .02, .058), (w - .03, d - .10, .064), .003, tint="#26282b")  # Power supply shroud
    for i in range(9 if room.high else 4):  # Cooler fins
        room.box("Steel", (.030, .045, .275 + i * .112 / (9 if room.high else 4)), (.095, .060, .0035 if room.high else .012), tint="#c9c6c1")
    room.box("Black metal", (.030, .045, .384), (.10, .066, .006), .002)
    for i in range(4):
        room.box("Enamel", (inner - .024, -.035 - i * .010, .315), (.034, .004, .125), .001, tint="#b9b2a6")
    room.box("Enamel", (.018, -.005, .165), (.128, .28, .046), .005, tint="#4a4c50")  # Graphics card
    room.box("Steel", (.018 - .0645, -.005, .165), (.002, .20, .012), omit="right")
    for s in (-1, 1):
        with room.at((.018, -.005 + s * .068, .1415)):
            room.disc("Plastic", (0, 0, 0), .044, 20, down=True, tint="#141415")
    fit.cable(room, [(inner - .02, -.13, .24), (.03, -.165, .23), (.03, -.165, .12), (.04, -.15, .09)], .006, "#1a1a1b")
