"""Hand tools and how they are kept. Each hangs with its middle at x = 0 and its hook at z = 0, facing -y."""
import math
import random

from workshop_parts import IRON

HANDLE = "#c39a66"


def wall_of_tools(room, low):
    """A pegboard over the bench, tools in the order a hand reaches for them, one missing."""
    width, tall = 2.36, 1.02
    with room.lightmap(1.3):
        room.box("Pegboard", (0, -.03, low + tall / 2), (width, .008, tall), 0)
    for s in (-1, 1):
        room.box("Oak", (0, -.03, low + tall / 2 + s * (tall / 2 + .02)), (width + .08, .05, .04), .004, omit="back", tint="#a88a63")
        room.box("Oak", (s * (width / 2 + .02), -.03, low + tall / 2), (.04, .05, tall), .004, omit="back top bottom", tint="#a88a63")
    top = low + tall - .1
    with room.at((0, -.036, 0)):
        rows = ((-1.05, top, hammer), (-.89, top, mallet), (-.55, top - .04, saw), (-.10, top, square), (.17, top, level), (.62, top, clamp), (.76, top, clamp),
                (1.02, top - .05, tape), (-1.06, top - .50, pliers), (-.92, top - .50, pliers), (-.78, top - .50, snips))
        for x, z, draw in rows:
            hook(room, x, z)
            with room.at((x, -.012, z)):
                draw(room)
        for i, x in enumerate((-.60, -.535, -.47, -.405, -.34, -.21)):
            hook(room, x, top - .5)
            with room.at((x, -.012, top - .5)):
                spanner(room, .30 - i * .026)
        # Screwdrivers and chisels stand in a drilled rail.
        room.box("Oak", (.36, -.045, top - .56), (.62, .075, .03), .004, omit="back", tint="#a88a63")
        rng = random.Random(6)
        for i in range(8):
            with room.at((.11 + i * .072, -.045, top - .545)):
                driver(room, rng.uniform(.13, .20), ("#7a2b20", "#2c3b46", "#a8862f", "#7a2b20", "#2c3b46", HANDLE, HANDLE, HANDLE)[i])
        for x, tint in ((.86, "#232425"), (1.03, "#7a4a1c")):
            hook(room, x, top - .46)
            with room.at((x, -.03, top - .56), tilt=math.pi / 2):
                room.lathe("Plastic", [(.060, -.015), (.075, -.008), (.075, .008), (.060, .015)], segments=20, tint=tint)
                room.lathe("Plastic", [(.058, .015), (.052, 0), (.058, -.015)], segments=20, tint=tint)


def hook(room, x, z):
    room.tube("Steel", [(x, 0, z + .012), (x, -.045, z + .012), (x, -.05, z + .03)], .0035, 5)


def hammer(room):
    room.tube("Oak", [(0, 0, .02), (0, 0, -.12), (0, 0, -.31)], [.012, .013, .016], 9, tint=HANDLE)
    room.tube("Steel", [(-.055, 0, .035), (.02, 0, .035)], [.016, .013], 10)
    room.curve("Steel", [(.015, 0, .036), (.05, 0, .034), (.082, 0, .012)], [.012, .010, .008, .007, .006, .005, .004, .004, .003][:9] if room.high else .008, 4, segments=7)


def mallet(room):
    room.tube("Oak", [(0, 0, 0), (0, 0, -.27)], .013, 9, tint=HANDLE)
    room.box("Oak", (0, 0, .03), (.13, .065, .085), .008, tint="#b08a5c")


def saw(room):
    blade = [(-.06, 0, -.02), (.40, 0, .035), (.40, 0, .075), (-.06, 0, .10)]
    for y, n in ((-.001, -1), (.001, 1)):
        room.add("Steel", [(x, y, z) for x, _, z in blade], [(0, 1, 2, 3)], [(0, n, 0)] * 4, tint="#d0d0ce")
    room.curve("Oak", [(-.05, 0, -.01), (-.13, 0, -.03), (-.155, 0, .03), (-.12, 0, .095), (-.05, 0, .09)], .014, 5, segments=9, tint=HANDLE)


def square(room):
    room.box("Oak", (0, 0, 0), (.022, .018, .15), .003, tint="#7a5236")
    room.box("Steel", (.105, 0, .06), (.21, .002, .045), 0)


def level(room):
    room.box("Enamel", (0, 0, -.27), (.055, .024, .62), .003, tint="#9a8436")
    for z in (-.05, -.27, -.49):
        room.box("Plastic", (0, -.0125, z), (.03, .003, .05), .001, omit="back", tint="#aebf6a")


def clamp(room):
    room.box("Steel", (0, 0, -.22), (.022, .009, .52), .002)
    for z, tint in ((.02, "#2b2d30"), (-.30, "#2b2d30")):
        room.box("Enamel", (.05, 0, z), (.12, .02, .032), .004, tint=tint)
    room.tube("Steel", [(.10, 0, -.29), (.10, 0, -.16)], .006, 7)
    room.tube("Oak", [(.10, 0, -.40), (.10, 0, -.31)], .014, 9, tint=HANDLE)


def tape(room):
    with room.at((0, -.012, -.03), tilt=math.pi / 2):
        room.lathe("Enamel", [(0, 0), (.042, 0), (.046, .006), (.046, .03), (.042, .036), (0, .036)], segments=20, tint="#a8862f")
        room.lathe("Steel", [(.02, .036), (.018, .038), (0, .038)], segments=14)


def pliers(room, tint="#7a2b20"):
    for s in (-1, 1):
        room.curve("Plastic", [(s * .006, 0, -.055), (s * .024, 0, -.09), (s * .020, 0, -.17)], .007, 4, segments=6, tint=tint)
        room.bar("Steel", (s * .008, 0, -.06), (s * .003, 0, .02), .014, .012, .002)


def snips(room):
    pliers(room, "#2c3b46")


def spanner(room, length):
    room.box("Steel", (0, 0, -length / 2), (.014, .006, length - .03), .002)
    for z, r in ((0, .018), (-length, .016)):
        ring = [(math.cos(a) * r, 0, z + math.sin(a) * r) for a in (math.radians(v) for v in (range(0, 361, 60) if z == 0 else range(-230, 51, 56)))]
        room.tube("Steel", ring, .0055, 5, caps=z != 0)


def driver(room, length, tint):
    room.tube("Steel", [(0, 0, .02), (0, 0, -length)], .004, 6)
    room.lathe("Plastic" if tint != HANDLE else "Oak", [(.008, .01), (.013, .025), (.015, .06), (.013, .10), (.007, .112), (0, .114)], segments=10, tint=tint)


# ---- on the bench ----------------------------------------------------------------------

def vice(room):
    """An engineer's vice bolted to the front edge, jaws a finger apart."""
    paint = "#3f5560"
    room.lathe("Enamel", [(.085, 0), (.085, .016), (.05, .024), (.045, .06), (.055, .07)], segments=22, tint=paint)
    room.box("Enamel", (0, .03, .10), (.09, .17, .07), .012, tint=paint)
    room.box("Enamel", (0, .015, .155), (.15, .05, .05), .008, tint=paint)
    room.box("Enamel", (0, -.075, .10), (.075, .07, .06), .010, tint=paint)
    room.box("Enamel", (0, -.062, .155), (.15, .045, .05), .008, tint=paint)
    for y in (-.008 - .002, -.040):
        room.box("Steel", (0, y, .168), (.152, .008, .03), .002)
    room.tube("Steel", [(0, -.10, .10), (0, -.20, .10)], .012, 10)
    room.tube("Steel", [(-.10, -.19, .13), (.10, -.19, .07)], .006, 7)
    for x, z in ((-.10, .13), (.10, .07)):
        room.lathe("Steel", [(0, -.009), (.009, -.004), (.009, .004), (0, .009)], (x, -.19, z), 8)


def drill(room):
    """A cordless drill standing on its battery."""
    room.box("Plastic", (0, 0, .025), (.075, .11, .05), .008, omit="bottom", tint="#1f2022")
    room.bar("Plastic", (0, .005, .045), (0, .02, .14), .036, .045, .012, tint="#2a2c2f")
    with room.at((0, .01, .175), tilt=math.pi / 2):
        room.lathe("Enamel", [(0, -.085), (.026, -.082), (.031, -.06), (.031, .045), (.026, .055)], segments=18, tint="#4a5a58")
        room.lathe("Plastic", [(.024, .055), (.026, .075), (.020, .10), (.008, .108), (0, .108)], segments=16, tint="#1f2022")
        room.lathe("Steel", [(.004, .108), (.004, .18), (0, .184)], segments=7)


def plank_job(room):
    """A board marked up and half cut, with its offcut and a pencil."""
    room.box("Oak", (0, 0, .011), (.52, .14, .022), .002, omit="bottom", tint="#e2c79f")
    with room.at((.36, -.03, 0), .4):
        room.box("Oak", (0, 0, .011), (.12, .14, .022), .002, omit="bottom", tint="#e2c79f")
    room.quad("Paper", (.12, -.07, .0226), (.123, -.07, .0226), (.123, .07, .0226), (.12, .07, .0226), tint="#3a3632")
    with room.at((.02, .02, .0265), .5):
        room.tube("Oak", [(-.08, 0, 0), (.08, 0, 0)], .0042, 6, tint="#a8862f")


# ---- against the wall ---------------------------------------------------------------------

def timber_rack(room):
    """Boards and tubes stood on end between two steel arms."""
    rng = random.Random(17)
    for z in (.5, 1.7):
        room.box(IRON, (0, -.33, z), (1.7, .035, .035), .003)
        for x in (-.85, -.28, .28, .85):
            room.box(IRON, (x, -.165, z), (.035, .33, .035), .003, omit="front back")
    x = -.80
    while x < .78:
        wide = rng.choice((.07, .10, .14, .18))
        if abs(x + wide / 2 - .28) < wide / 2 + .02 or abs(x + wide / 2 + .28) < wide / 2 + .02:
            x += .06
            continue
        tall, foot = rng.uniform(1.85, 2.3), rng.uniform(-.27, -.20)
        if x + wide > .82:
            break
        tilt = -math.atan2(-foot - .05, tall)
        with room.at((x + wide / 2, foot, 0), tilt=tilt):
            if rng.random() < .22:
                room.tube("Steel", [(0, 0, 0), (0, 0, tall)], .02, 10)
            else:
                room.box("Oak", (0, 0, tall / 2), (wide - .006, .022, tall), .002, tint=rng.choice(("#e2c79f", "#cbb18a", "#b39470", "#d8bd96")))
        x += wide + rng.uniform(.004, .03)
    room.solid((0, -.175, 1.05), (1.76, .35, 2.1))


def ladder(room):
    """A folded stepladder leaning on the brick."""
    lean = -.10
    with room.at((0, -.30, 0), tilt=lean):
        for s in (-1, 1):
            room.box("Steel", (s * .21, 0, 1.0), (.03, .07, 2.0), .004, tint="#b9babb")
            room.box("Steel", (s * .19, .06, .92), (.025, .04, 1.84), .003, tint="#a5a6a7")
        for i in range(7):
            room.box("Steel", (0, -.01, .25 + i * .27), (.40, .085, .022), .003, omit="left right", tint="#c4c5c6")
        room.box("Plastic", (0, 0, 2.0), (.47, .11, .03), .006, tint="#7a2b20")
    room.solid((0, -.18, 1.0), (.5, .34, 2.0))
