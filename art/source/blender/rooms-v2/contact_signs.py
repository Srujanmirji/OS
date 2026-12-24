"""The far wall's screen and signs. The email is a studio display on a bracket; the profiles are light boxes
on stand-offs. They are built as two different kinds of object, so they do not read as three banners."""
import math

import fittings as fit
from mesh import linear

SCREEN = (2.2, 1.24, 1.60)  # Width, height and the bottom edge.
SIGN = (1.4, .92, 1.76)
SIGN_X = SCREEN[0] / 2 + .09 + SIGN[0] / 2
SLATS = -.038  # How far the timber stands off the wall.
RIM, CHIN = .014, .062


def studio_display(room, name, x):
    """A slim metal case with a chin of buttons, a bracket behind it and leads below."""
    wide, tall, low = SCREEN
    bottom, front = low - CHIN, -.150
    middle, height = low + (tall - CHIN + RIM) / 2, tall + CHIN + RIM
    room.box("Plastic", (x, -.108, middle), (wide + .01, .066, height - .01), .006, tint="#1b1c1f")
    metal = dict(omit="back", tint="#b4b7bd")
    for side in (-1, 1):
        room.box("Steel", (x + side * (wide + RIM) / 2, -.128, middle), (RIM, .058, height), .003, **metal)
    room.box("Steel", (x, -.128, low + tall + RIM / 2), (wide, .058, RIM), .003, **metal)
    room.box("Steel", (x, -.128, low - CHIN / 2), (wide, .058, CHIN), .003, **metal)
    room.print(name, "Display", x, low, wide, tall, -.1425, tint=linear("#1c1d20"))
    for i in range(5):
        room.box("Black metal", (x + wide / 2 - .34 + i * .055, -.159, low - CHIN / 2), (.032, .006, .012), .002, omit="back")
    room.panel("Bulb", x + wide / 2 - .045, low - CHIN / 2 - .004, .008, .008, -.1575, tint=linear("#4fae6a"))
    # Bracket: a plate on the timber and two arms, seen from the desk's side.
    room.box("Black metal", (x, SLATS - .006, middle), (.62, .012, .46), .003, omit="back")
    for side in (-1, 1):
        room.box("Black metal", (x + side * .24, -.060, middle), (.045, .034, .62), .003)
    room.area((x, -.17, low + tall / 2), (x, -2, low + tall / 2 - .4), (wide, tall), 9, linear("#5b5a58"))
    _leads(room, x + .62, bottom)


def _leads(room, x, top):
    """Two leads clipped down the timber to the back of the desk."""
    for shift, tint in ((0, "#121213"), (.026, "#2b2c2e")):
        a = x + shift
        fit.cable(room, [(a, -.10, top + .02), (a + .004, -.075, top - .10), (a - .006, SLATS - .010, top - .30), (a + .008, SLATS - .009, .95), (a, SLATS - .010, .30)], .0065, tint)
    for z in (1.18, .72):
        room.box("Black metal", (x + .013, SLATS - .012, z), (.058, .022, .014), .003, omit="back")


def light_box(room, name, x):
    """A metal tray with a lit face, held off the timber. The strips behind it draw a halo on the slats."""
    wide, tall, low = SIGN
    middle, back, front = low + tall / 2, -.075, -.165
    room.box("Black metal", (x, (back + front) / 2, middle), (wide + .02, back - front, tall + .02), .004)
    edge = dict(omit="back", tint="#d6c3a4")
    for side in (-1, 1):
        room.box("Steel", (x + side * (wide / 2 + .008), front - .001, middle), (.016, .018, tall + .032), .003, **edge)
        room.box("Steel", (x, front - .001, middle + side * (tall / 2 + .008)), (wide, .018, .016), .003, **edge)
        for up in (-1, 1):
            with room.at((x + side * (wide / 2 - .10), SLATS, middle + up * (tall / 2 - .10)), tilt=math.pi / 2):
                room.lathe("Steel", [(.012, 0), (.012, .04), (0, .04)], segments=12)
    room.print(name, "Sign", x, low, wide, tall, front - .004, tint=(.02, .02, .025))
    warm = (1, .72, .46)
    for side in (-1, 1):
        room.area((x, back + .012, middle + side * (tall / 2 - .03)), (x, 0, middle + side * (tall / 2 + .10)), (wide * .94, .02), 21, warm)
        room.area((x + side * (wide / 2 - .03), back + .012, middle), (x + side * (wide / 2 + .10), 0, middle), (.02, tall * .8), 5, warm)
