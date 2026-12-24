"""The curved presenter's desk of the Contact room and everything lying on it.

Its plan is a piece of a ring round the presenter, who sits between the desk and the far wall and looks at
the door. Angles run from the middle of the front (0) to the right as the visitor sees it.
"""
import math

import contact_gear as gear
import fittings as fit

OUTER, INNER, HALF = 2.3, 1.52, math.radians(40)
HEIGHT, TOP = .74, .036
STEPS = 28
TIMBER = "#d8d1ca"  # Takes a little orange out of the walnut under warm lamps.


def ring(radius, half, steps, z=0.0):
    """Points along the front from left to right."""
    return [(math.sin(a) * radius, -math.cos(a) * radius, z) for a in (half * (2 * i / steps - 1) for i in range(steps + 1))]


def desk(room, centre):
    """centre is the middle of the ring on the floor."""
    with room.at((*centre, 0)):
        _top(room)
        _front(room)
        _ends(room)
        for angle in (-.52, 0, .52):
            with room.at(yaw=angle):
                room.solid((0, -(OUTER + INNER) / 2, HEIGHT / 2), (1.02, OUTER - INNER, HEIGHT))
        _things(room)


def spot(angle, radius, z=HEIGHT):
    return math.sin(angle) * radius, -math.cos(angle) * radius, z


def _top(room):
    steps = STEPS if room.high else 12
    edge = .006
    outline = lambda inset: ring(OUTER - inset, HALF - inset / OUTER, steps) + ring(INNER + inset, HALF - inset / INNER, steps)[::-1]
    with room.lightmap(1.5):
        room.slab("Walnut", outline(edge), HEIGHT, tint=TIMBER)
    room.slab("Walnut", outline(.002), HEIGHT - TOP, down=True)
    room.extrude("Walnut", [(-.004, HEIGHT - TOP), (0, HEIGHT - TOP + .004), (0, HEIGHT - edge), (-edge, HEIGHT)], [p[:2] for p in outline(0)], closed=True, tint=TIMBER)


def _front(room):
    steps = 20 if room.high else 10
    half, face = HALF - .045, OUTER - .085
    metal = lambda r, low, high, bump=.0: room.extrude("Black metal", [(0, low), (bump, low + .003), (bump, high - .003), (0, high)], [p[:2] for p in ring(r, half, steps)], caps=False)
    metal(face - .03, 0, .075, .002)
    metal(face, .07, HEIGHT - TOP, 0)
    metal(face + .024, .070, .088, .003)
    metal(face + .024, HEIGHT - TOP - .02, HEIGHT - TOP, .003)
    # Fluted walnut between the metal bands.
    count = round(2 * half * face / .056)
    with room.lightmap(.8):
        for i in range(count):
            with room.at(yaw=half * (2 * (i + .5) / count - 1)):
                room.box("Walnut", (0, -face - .012, .379), (.038, .026, .582), .005, omit="back top bottom", tint=TIMBER)


def _ends(room):
    for side in (-1, 1):
        with room.at(yaw=side * (HALF - .03)):
            middle, deep = -(OUTER + INNER) / 2, OUTER - INNER - .12
            room.box("Black metal", (0, middle, (HEIGHT - TOP) / 2), (.045, deep, HEIGHT - TOP), .004, omit="top bottom")
            room.box("Walnut", (side * .026, middle, .385), (.016, deep - .07, .56), .004, omit="right" if side < 0 else "left", grain=1, tint=TIMBER)


def _things(room):
    def on(angle, radius, turn=0.0, z=HEIGHT):
        return room.at(spot(angle, radius, z), angle + turn)

    # The presenter's side is +y, so equipment is turned round.
    with on(.33, 1.86, math.pi + .12):
        gear.mixer(room)
    with on(-.30, 1.80, math.pi + .10):
        _laptop(room)
    with on(-.08, 1.64, math.pi + .1):
        fit.papers(room, 4, seed=3)
    with on(.10, 1.60, 0):
        # The presenter's own microphone, swung in from the right.
        gear.boom_arm(room, (.10, .02, .46), (-.24, .08, .56), math.pi / 2)
    with on(-.50, 2.06, 0):
        # The guest's: it points at whoever stands in front of the desk.
        gear.boom_arm(room, (-.02, .16, .42), (.34, -.02, .37), -math.pi / 2 - .35, tint="#66676a")
    with on(-.36, 2.09, .5):
        with room.at((0, 0, .022), tilt=-math.pi / 2 + .08):
            gear.headphones(room)
    with on(.02, 2.02, .35):
        gear.notebook(room, "#6d3527")
        with room.at((.02, 0, .017), .7):
            room.tube("Plastic", [(-.07, 0, .004), (.07, 0, .004)], .004, 6, tint="#1d2b3f")
    with on(-.10, 2.12, .2):
        fit.papers(room, 2, seed=8)
    with on(.115, 2.10, 0):
        fit.mug(room, "#8d4a2c", handle=2.4)
    with on(.60, 2.10, 0):
        fit.mug(room, "#d5ccba", handle=.6)
    with on(.63, 1.72, math.pi * .62):
        fit.desk_lamp(room, 11, tint="#1d1f22", reach=.27)
    with on(-.62, 1.72, 0):
        fit.pen_pot(room, "#33383a")
    # Leads run along the desk and drop off its back edge.
    fit.cable(room, [spot(.33, 1.72, HEIGHT + .005), spot(.37, 1.64, HEIGHT + .004), spot(.36, 1.56, HEIGHT + .004), spot(.35, 1.51, HEIGHT - .05), spot(.34, 1.50, .2)], .004)
    fit.cable(room, [spot(-.36, 2.00, HEIGHT + .005), spot(-.40, 1.86, HEIGHT + .004), spot(-.33, 1.72, HEIGHT + .004), spot(-.42, 1.6, HEIGHT + .004), spot(-.43, 1.51, HEIGHT - .04), spot(-.42, 1.5, .3)], .003)


def _laptop(room):
    """The kit's laptop with an editing timeline on its screen."""
    fit.laptop(room, tint="#6f7276")
    with room.at((0, .112, .016), tilt=-.30):
        room.picture("Dials", 0, .012, .302, .19, -.0012, cell=gear.TIMELINE)
        room.area((0, -.02, .1), (0, -1, .1), (.3, .19), .5, (.55, .72, 1))
