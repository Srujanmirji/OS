"""Studio equipment for the Contact room: microphones, mixer, loudspeakers, tape machine, records and foam.

Like the kit's parts, each stands on z = 0 with its front towards -y. Equipment carries no names or labels.
"""
from contextlib import contextmanager
import math
import random

from mathutils import Vector

# Cells of contact-dials.webp and contact-sleeves.webp: (u0, v0, u1, v1).
METERS = ((.008, .762, .359, .992), (.383, .762, .734, .992))
TIMELINE, LAMPS = (0, .002, 1, .498), (.764, .858, .996, .966)
FOAM, CASE, DARK = "#47474a", "#26282b", "#1c1d1f"


@contextmanager
def graded(room, finish, shade):
    """Multiply the tint of whatever is added to `finish` inside by shade(point), a number or an (r, g, b). Points are in room coordinates."""
    group = room.groups[finish]
    start = len(group.tints)
    yield
    for i in range(start, len(group.tints)):
        by = shade(group.points[i])
        by = by if isinstance(by, tuple) else (by,) * 3
        group.tints[i] = tuple(min(1, v * b) for v, b in zip(group.tints[i], by))


def ladder(first, count):
    """Level bars from the dial atlas."""
    return (.004 + first * .03047, .516, .004 + (first + count) * .03047 - .004, .738)


def prism(room, finish, outline, x0, x1, **options):
    """An (y, z) outline, counter-clockwise from the right, stretched along x. For wedges and cheeks."""
    count = len(outline)
    for i, (y, z) in enumerate(outline):
        y1, z1 = outline[(i + 1) % count]
        room.quad(finish, (x0, y, z), (x1, y, z), (x1, y1, z1), (x0, y1, z1), **options)
    room.add(finish, [(x0, y, z) for y, z in outline], [tuple(range(count))], [(-1, 0, 0)] * count, **options)
    room.add(finish, [(x1, y, z) for y, z in outline], [tuple(range(count))], [(1, 0, 0)] * count, **options)


def wedge(room, finish, x, z, width, depth, low, high, **options):
    """A box whose top slopes up towards the back, its sides facing outwards."""
    l, r, a, b = x - width / 2, x + width / 2, -depth / 2, depth / 2
    quads = (((l, a, z), (r, a, z), (r, a, z + low), (l, a, z + low)), ((r, b, z), (l, b, z), (l, b, z + high), (r, b, z + high)),
             ((l, a, z + low), (r, a, z + low), (r, b, z + high), (l, b, z + high)),
             ((r, a, z), (r, b, z), (r, b, z + high), (r, a, z + low)), ((l, b, z), (l, a, z), (l, a, z + low), (l, b, z + high)))
    for quad in quads:
        room.quad(finish, *quad, **options)


def knob(room, at, radius=.008, height=.014, tint="#2a2b2d", mark=True):
    """A control knob standing on z of the current frame."""
    x, y, z = at
    if not room.high:
        room.box("Plastic", (x, y, z + height / 2), (radius * 1.7, radius * 1.7, height), omit="bottom", tint=tint)
        return
    room.lathe("Plastic", [(radius, 0), (radius * .96, height * .9), (radius * .8, height), (0, height)], (x, y, z), 8, tint=tint)
    if mark:
        room.quad("Plastic", *[(x + a, y + b, z + height + .0004) for a, b in ((-.001, 0), (.001, 0), (.001, radius * .8), (-.001, radius * .8))], tint="#e8dfcc")


# ---- microphones and headphones ------------------------------------------------

def microphone(room, tint="#3a3c3f"):
    """A broadcast microphone lying along x: it listens towards -x. The origin is its yoke."""
    with room.at(roll=-math.pi / 2):
        room.lathe("Enamel", [(0, -.085), (.017, -.085), (.024, -.078), (.026, -.06), (.026, .028)], segments=20, tint=tint)
        room.lathe("Black metal", [(.0275, -.05), (.0275, -.042)], segments=20)
        room.lathe("Fabric", [(.030, .024), (.034, .032), (.035, .080), (.030, .102), (.017, .114), (0, .117)], segments=20, soft=True, tint="#34353a")
    ring = [(0, math.cos(a) * .042, math.sin(a) * .042) for a in (math.pi * i / 10 for i in range(-1, 12))]
    room.tube("Black metal", ring, .0055, 8)
    room.tube("Black metal", [(0, 0, .042), (0, 0, .066)], .008, 8)


def boom_arm(room, elbow, head, aim, tint="#3a3c3f"):
    """A sprung desk arm. elbow and head are (x, y, z) from its foot; the microphone listens along the heading `aim`."""
    foot, elbow, head = Vector((0, 0, .10)), Vector(elbow), Vector(head)
    room.box("Black metal", (0, 0, .012), (.07, .07, .024), .005)
    room.lathe("Black metal", [(.020, .02), (.020, .085), (.014, .10), (0, .10)], segments=16)
    for start, end in ((foot, elbow), (elbow, head)):
        along = (end - start).normalized()
        across = Vector((-along.y, along.x, 0)).normalized()
        for side in (-1, 1) if room.high else (0,):
            room.tube("Black metal", [start + across * side * .011, end + across * side * .011], .0065 if room.high else .012, 8)
        if room.high:
            _spring(room, start + along * .06 + Vector((0, 0, .022)), start + along * .24 + Vector((0, 0, .022)))
    for joint in (foot, elbow, head):
        with room.at(joint, math.atan2((head - foot).y, (head - foot).x), math.pi / 2):
            room.lathe("Black metal", [(0, -.021), (.019, -.021), (.021, -.018), (.021, .018), (.019, .021), (0, .021)], segments=16)
    with room.at(head + Vector((0, 0, -.066)), aim + math.pi, roll=.22):
        microphone(room, tint)
    # The lead follows the arm, loose at the elbow.
    lift = Vector((0, 0, .02))
    room.curve("Plastic", [head + Vector((0, 0, -.02)), head.lerp(elbow, .3) - lift, head.lerp(elbow, .7) - lift * 1.6, elbow + lift * 2,
                           elbow.lerp(foot, .4) - lift, foot + Vector((.03, .02, -.03)), (.06, .05, .004)], .0042, 5, segments=6, tint="#141414")


def _spring(room, start, end):
    along = end - start
    side = along.orthogonal().normalized()
    other = along.normalized().cross(side)
    turns = 11
    path = [start + along * (i / (turns * 5)) + (side * math.cos(i * math.tau / 5) + other * math.sin(i * math.tau / 5)) * .0065 for i in range(turns * 5 + 1)]
    room.tube("Steel", path, .0018, 4)


def headphones(room, pads="#2a2a2c", shell="#1f2022"):
    """Standing on its cups, band up, facing -y. Lay it down with a tilt."""
    band = [(math.cos(a) * .078, 0, .105 + math.sin(a) * .088) for a in (math.pi * i / 14 for i in range(15))]
    room.tube("Black metal", [(.082, 0, .055), *band, (-.082, 0, .055)], .0065, 8)
    room.tube("Hide", [(x * .97, y, z - .008) for x, y, z in band[4:11]], .013, 8, tint="#4a4440")
    for side in (-1, 1):
        with room.at((side * .072, 0, .052), roll=side * math.pi / 2):
            room.lathe("Plastic", [(.034, .006), (.041, .012), (.041, .022), (.033, .032), (0, .034)], segments=22, tint=shell)
            room.lathe("Hide", [(.016, -.016), (.030, -.020), (.043, -.012), (.043, .004), (.034, .010)], segments=22, soft=True, tint=pads)
            room.disc("Fabric", (0, 0, -.012), .024, 16, down=True, tint="#26272a")


# ---- desk electronics ----------------------------------------------------------

def mixer(room, channels=12, tint="#3a3d42"):
    """A small analogue desk, 0.62 m wide, between walnut cheeks. The operator stands at -y."""
    width, depth = .62, .50
    low, high = .040, .115
    wedge(room, "Enamel", 0, 0, width, depth, low, high, tint=tint)
    for side in (-1, 1):
        prism(room, "Walnut", [(-depth / 2 - .012, 0), (depth / 2 + .012, 0), (depth / 2 + .012, high + .014), (-depth / 2 + .02, low + .018), (-depth / 2 - .012, low + .006)],
              side * (width / 2 + .011) - .011, side * (width / 2 + .011) + .011)
    slope = math.atan2(high - low, depth)
    with room.at((0, 0, (low + high) / 2 + .0005), tilt=slope):
        _strips(room, channels, width)
    # The meter bridge along the back leans towards the operator.
    with room.at((0, depth / 2 + .02, high - .01), tilt=-.22):
        room.box("Enamel", (0, .02, .055), (width + .02, .045, .11), .005, tint=tint)
        for i, cell in enumerate(METERS):
            room.picture("Dials", -.215 + i * .13, .022, .115, .070, -.0035, cell=cell)
        room.picture("Dials", .13, .022, .24, .068, -.0035, cell=ladder(0, 12))
    _sockets(room, width, depth / 2 + .0005, high)


def _sockets(room, width, back, high):
    """The back that visitors see: a pale panel, a row of leads and a power switch."""
    with room.at((0, back, 0), math.pi):
        room.box("Enamel", (0, -.003, high / 2 + .004), (width - .02, .008, high - .02), .002, omit="back", tint="#6b6f72")
        for i in range(9):
            x = -.25 + i * .05
            with room.at((x, -.007, .068), tilt=math.pi / 2):
                room.lathe("Black metal", [(.0125, 0), (.0125, .005), (.009, .006), (0, .004)], segments=14)
            if i in (0, 1, 3, 4, 7):
                room.curve("Plastic", [(x, -.008, .068), (x, -.045, .066), (x + .012 * (i - 4), -.066, .030), (x * .9 + .01, -.060, .006)], .0055, 5, segments=6,
                           tint=("#17181a", "#17181a", "", "#7a3a22", "#17181a", "", "", "#33506a")[i])
        room.box("Plastic", (.245, -.009, .066), (.022, .010, .032), .002, omit="back", tint="#141416")


def _strips(room, channels, width):
    pitch = (width - .05) / channels
    caps = random.Random(4)
    room.quad("Plastic", (-width / 2 + .012, -.225, .0006), (width / 2 - .012, -.225, .0006), (width / 2 - .012, -.065, .0006), (-width / 2 + .012, -.065, .0006), tint="#24262a")
    for i in range(channels):
        x = -width / 2 + .025 + (i + .5) * pitch
        room.quad("Plastic", (x - .0016, -.205, .0010), (x + .0016, -.205, .0010), (x + .0016, -.085, .0010), (x - .0016, -.085, .0010), tint="#08090a")
        y = -.195 + caps.uniform(0, .1)
        room.box("Plastic", (x, y, .008), (.015, .028, .015), .003, omit="bottom", tint="#c96a2c" if i == channels - 1 else "#d9d2c2")
        for row, color in enumerate(("#d9d2c2", "#7c8a91", "#7c8a91", "#46484c", "#a4502c")):
            if room.high or row % 2 == 0:
                knob(room, (x, -.035 + row * .052, .0006), .0095, .014, color, mark=room.high and row < 3)


def loudspeaker(room, tint="#ffffff"):
    """A two-way near-field speaker, 0.33 m tall, in walnut with a dark baffle."""
    room.box("Walnut", (0, 0, .165), (.21, .25, .33), .006, omit="bottom", grain=2, tint=tint)
    with room.at((0, -.1265, 0), tilt=math.pi / 2):
        # Now z points out of the front, and y up.
        room.box("Plastic", (0, .165, .002), (.194, .314, .006), .002, omit="bottom", tint="#222325")
        for y, radius in ((.115, .073), (.252, .030)):
            at = (0, y, .005)
            room.lathe("Black metal", [(radius + .012, 0), (radius + .011, .005), (radius, .006), (radius * .97, .002)], at, 28)
            room.lathe("Plastic", [(radius * .97, .002), (radius * .84, .007), (radius * .72, .002)], at, 28, soft=True, tint="#17181a")
            room.lathe("Plastic", [(radius * .72, .002), (radius * .32, -.0005), (radius * .30, .004), (radius * .14, .009), (0, .010)], at, 28, tint="#4b4c4e" if radius > .05 else "#6a675f")
        room.disc("Dials", (.075, .030, .0055), .0035, 8, uvs=[(.79, .944)] * (8 if room.high else 16))


def turntable(room, record="#131314", label="#b0572c"):
    """Plinth, platter with a record on it, and a resting arm."""
    room.box("Walnut", (0, 0, .045), (.45, .36, .06), .006, omit="bottom")
    for x in (-.18, .18):
        for y in (-.13, .13):
            room.box("Plastic", (x, y, .008), (.04, .04, .016), omit="top bottom", tint="#161616")
    room.lathe("Steel", [(.152, .076), (.156, .080), (.156, .094), (.150, .098), (0, .098)], (-.05, 0, 0), 40)
    room.lathe("Ceramic", [(.150, .099), (.150, .1015), (.146, .102), (.055, .1015), (.05, .102)], (-.05, 0, 0), 40, tint=record)
    room.disc("Paper", (-.05, 0, .1022), .051, 28, tint=label)
    room.lathe("Steel", [(.0035, .102), (.003, .110), (0, .111)], (-.05, 0, 0), 8)
    room.lathe("Black metal", [(.030, .075), (.030, .092), (.018, .096), (.016, .118), (0, .118)], (.165, .11, 0), 20)
    room.curve("Steel", [(.165, .135, .122), (.165, .09, .122), (.163, -.05, .118), (.140, -.105, .112)], .0055, 6, segments=8)
    room.box("Black metal", (.136, -.113, .108), (.018, .034, .010), .002)
    knob(room, (-.19, -.14, .075), .012, .012, "#c9c2b2", False)
    knob(room, (.18, -.13, .075), .010, .012, "#c9c2b2", False)


def tape_machine(room):
    """An upright reel-to-reel recorder. The game hangs two turning reels on the anchors."""
    room.box("Walnut", (0, .10, .225), (.46, .20, .45), .008, omit="bottom", grain=2)
    room.box("Steel", (0, -.003, .235), (.425, .012, .41), .003, omit="back", tint="#c9c6bf")
    with room.at((0, -.009, 0), tilt=math.pi / 2):
        for side, name in ((-1, "Left reel"), (1, "Right reel")):
            room.lathe("Black metal", [(.022, 0), (.020, .010), (.008, .012), (.007, .034), (0, .035)], (side * .108, .315, 0), 18)
        room.box("Black metal", (0, .165, .012), (.15, .05, .024), .004, omit="bottom")
        for x in (-.10, .10):
            room.lathe("Steel", [(.010, 0), (.010, .022), (.006, .024), (0, .024)], (x, .17, 0), 14)
        for i in range(4):
            knob(room, (-.185 + i * .034, .075, 0), .012, .016, "#2a2b2d")
        for i in range(5):
            room.box("Plastic", (.045 + i * .034, .062, .005), (.026, .030, .012), .003, omit="bottom", tint="#c06a34" if i == 4 else "#e0d8c6")
    for side, name in ((-1, "Left reel"), (1, "Right reel")):
        room.anchor(name, (side * .108, -.036, .315))
        # Tape from each reel to the heads.
        room.bar("Plastic", (side * .108 + side * .055, -.030, .270), (side * .10, -.024, .172), .002, .007, tint="#3a2418")
    room.bar("Plastic", (-.10, -.034, .182), (.10, -.034, .182), .002, .007, tint="#3a2418")
    for i, cell in enumerate(METERS):
        room.picture("Dials", -.012 + i * .0 - .145 + i * .29 - .0, .108, .105, .046, -.0105, cell=cell)


def rack(room, height=1.12):
    """A 19 inch rack of processors with its patch leads."""
    width, depth = .56, .46
    for x in (-1, 1):
        room.box("Black metal", (x * (width / 2 - .012), 0, height / 2 + .03), (.024, depth, height - .06), .004, omit="bottom")
    room.box("Walnut", (0, 0, height + .012), (width + .02, depth + .02, .026), .005)
    room.box("Black metal", (0, 0, .045), (width, depth, .03), .003)
    room.panel("Black metal", 0, .06, width - .05, height - .06, depth / 2 - .01)
    face, z, rng = -depth / 2 + .012, .07, random.Random(3)
    units = ((3, "lamps", "#2f3338"), (2, "meters", "#8b8c88"), (1, "knobs", "#26282b"), (2, "patch", "#1f2124"), (1, "bars", "#3b4046"),
             (2, "knobs", "#5d6b70"), (3, "meters", "#2a2c2f"), (1, "bars", "#26282b"), (2, "knobs", "#8b8c88"), (2, "patch", "#1f2124"), (2, "lamps", "#33373c"))
    for size, kind, tint in units:
        tall = size * .0505
        if z + tall > height - .01:
            break
        with room.at((0, face, z)):
            room.box("Enamel", (0, .01, tall / 2), (width - .052, .02, tall - .003), .002, omit="back", tint=tint)
            _unit(room, kind, tall, rng)
        z += tall
    room.solid((0, -.03, height / 2), (width, depth + .06, height))


def _unit(room, kind, tall, rng):
    middle = tall / 2
    if kind == "meters":
        for i, cell in enumerate(METERS):
            wide = min(.15, (tall - .02) * 1.6)
            room.picture("Dials", -.13 + i * .17, middle - wide / 3.2, wide, wide / 1.6, -.0015, cell=cell)
        columns = (.17, .205)
    elif kind == "bars":
        room.picture("Dials", -.05, .009, .24, tall - .018, -.0015, cell=ladder(8, 14))
        columns = (.12, .16, .20)
    elif kind == "lamps":
        room.picture("Dials", -.17, middle - .018, .085, .036, -.0015, cell=LAMPS)
        columns = (.05, .10, .15, .20)
    elif kind == "patch":
        for row in range(2):
            for i in range(24 if room.high else 0):
                room.panel("Plastic", -.21 + i * .0183, middle - .022 + row * .028, .008, .008, -.0012, tint="#c7a15a")
        for i in range(5 if room.high else 2):
            a, b = rng.uniform(-.2, .05), rng.uniform(.0, .2)
            sag = rng.uniform(.06, .16)
            room.curve("Plastic", [(a, 0, middle), (a, -.035, middle - .004), ((a + b) / 2, -.055, middle - sag), (b, -.035, middle), (b, 0, middle + .01)], .0042, 5, segments=5,
                       tint=rng.choice(("#9c4a2c", "#2f4a5c", "#c9a24e", "#1a1a1a")))
        return
    else:
        columns = [-.2 + i * .05 for i in range(9)]
    with room.at((0, 0, middle), tilt=math.pi / 2):
        for x in columns:
            knob(room, (x, 0, 0), min(.014, tall * .28), .016, "#d8d0be" if kind == "knobs" else "#1a1b1d")


# ---- records, tape and boxes -----------------------------------------------------

def records(room, width, seed=1, deep=.315, fill=.9):
    """Long-playing records on a shelf from -width / 2, in uneven groups. The shelf needs 0.34 m of height."""
    rng = random.Random(seed)
    x, end, open_side = -width / 2 + .006, width / 2 - .006, True
    with room.lightmap(.5):
        while x < end - .05:
            if rng.random() > fill:
                x, open_side = x + rng.uniform(.06, .16), True
                continue
            run, back, low = min(end - x, rng.uniform(.05, .19)), rng.uniform(0, .022), 0
            row, u = rng.choice((.5, .75)), rng.uniform(0, 1 - run / .8)
            lean = rng.choice((0, 0, 0, .05, -.04)) if run < .1 else 0
            gap = rng.choice((.0015, .0015, .003, .03))
            sides = [side for side, seen in ((-1, open_side or lean), (1, gap > .01 or lean or x + run + gap >= end - .05)) if seen]
            with room.at((x + run / 2, back, low), roll=lean):
                room.picture("Sleeves", 0, 0, run, .312, cell=(u, row, u + run / .8, row + .249))
                l, r = -run / 2, run / 2
                room.quad("Paper", (l, 0, .312), (r, 0, .312), (r, deep, .312), (l, deep, .312), tint="#5c544a")
                for side in sides:
                    # The quad's order decides which way it faces.
                    a, near, far = (l, 0, deep) if side < 0 else (r, deep, 0)
                    u0 = rng.randrange(4) / 4
                    room.quad("Sleeves", (a, far, 0), (a, near, 0), (a, near, .312), (a, far, .312), tint="#a9a49c",
                              uvs=[(u0 + .01, .01), (u0 + .24, .01), (u0 + .24, .49), (u0 + .01, .49)])
            x, open_side = x + run + gap, gap > .01


def sleeve(room, cover=0):
    """One record cover, upright and facing -y, leaning back with the caller's tilt."""
    room.box("Paper", (0, .003, .157), (.313, .005, .313), omit="front", tint="#4a443c")
    room.picture("Sleeves", 0, .0005, .312, .312, cell=(cover / 4 + .004, .006, cover / 4 + .246, .494))


def archive_box(room, tint="#8b8f8e", size=(.31, .30, .25)):
    """A lidded card archive box with a blank label and a finger hole."""
    w, d, h = size
    room.box("Paper", (0, 0, h / 2 - .02), (w - .008, d - .008, h - .04), .002, omit="bottom top", tint=tint)
    room.box("Paper", (0, 0, h - .03), (w, d, .06), .004, tint=tint)
    front = -d / 2 + .004
    room.panel("Paper", 0, h * .34, .11, .062, front - .0006, tint="#ddd3bd")
    for i in range(3 if room.high else 0):
        room.panel("Paper", -.012 * (i % 2), h * .34 + .046 - i * .014, .08 - .02 * (i % 2), .003, front - .0012, tint="#6d675c")
    with room.at((0, front - .0006, h * .20), tilt=math.pi / 2):
        room.disc("Plastic", (0, 0, 0), .013, 14, tint="#15130f")


def tape_boxes(room, count=6, seed=1):
    """Tape reels in square card boxes, on edge."""
    rng, x = random.Random(seed), 0
    for _ in range(count):
        thick = rng.uniform(.019, .024)
        room.box("Paper", (x + thick / 2, .092 + rng.uniform(0, .02), .092), (thick - .001, .184, .184), .0015, omit="bottom back", tint=rng.choice(("#c5b594", "#a8714a", "#566470", "#d9cfb8", "#37393b")))
        room.panel("Paper", x + thick / 2, .05, thick * .6, .09, -.0008, tint="#ece3cf")
        x += thick


# ---- lamps with cloth shades ---------------------------------------------------------

def cloth_shade(room, low_radius, top_radius, low, top, bulb):
    """Cloth lit from inside: hottest beside the bulb, dimmer and redder towards the hoops."""
    base = room.world((0, 0, 0)).z
    steps = 6 if room.high else 5

    def glow(point):
        away = abs(point.z - base - bulb) / (top - low)
        heat = .24 + .76 * math.exp(-(away / .34) ** 2)
        return heat, heat ** 1.14, heat ** 1.4

    with graded(room, "Lit cloth", glow):
        for side in (1, .985):
            rows = [(side * (low_radius + (top_radius - low_radius) * i / steps), low + (top - low) * i / steps) for i in range(steps + 1)]
            room.lathe("Lit cloth", rows if side == 1 else rows[::-1], segments=28)
    for radius, z in ((low_radius, low), (top_radius, top)):
        room.lathe("Fabric", [(radius + .0005, z - .006), (radius + .003, z - .004), (radius + .003, z + .004), (radius + .0005, z + .006)], segments=28, tint="#b59a72")


def floor_lamp(room, height=1.62, power=46, radius=.21):
    """The kit's lamp with a graded shade and a collider as wide as the shade."""
    low, top = height - .30, height
    room.lathe("Black metal", [(.14, 0), (.142, .008), (.135, .02), (.03, .03), (.012, .05), (.010, height - .3), (.010, height - .05)], segments=28)
    cloth_shade(room, radius, radius * .78, low, top, low + .14)
    room.lathe("Bulb", [(0, low + .06), (.03, low + .08), (.03, low + .12), (.014, low + .16)], segments=12)
    room.lamp((0, 0, low + .14), power, (1, .74, .48), .06)
    room.solid((0, 0, height / 2), (radius * 2, radius * 2, height))


def table_lamp(room, height=.5, power=12, tint="#3d4f52", radius=.15):
    body = height * .52
    room.lathe("Ceramic", [(.05, 0), (.055, .008), (.05, .02), (.085, body * .4), (.075, body * .7), (.022, body), (.014, body + .02)], segments=32, soft=True, tint=tint)
    room.tube("Brass", [(0, 0, body), (0, 0, height - .05)], .006, 8)
    cloth_shade(room, radius, radius * .72, height * .56, height, height * .74)
    room.lamp((0, 0, height * .74), power, (1, .74, .48), .05)


# ---- walls and floor --------------------------------------------------------------

def foam(room, x, z, columns, rows, tile=.5, tint=FOAM, seed=1):
    """Wedge foam tiles on the wall, each turned a quarter against its neighbours."""
    ridges, deep, back = 7, .055, .014
    rng = random.Random(seed)
    for i in range(columns):
        for j in range(rows):
            shade = rng.uniform(.9, 1.06)
            color = tuple(min(1, v * shade) for v in _linear(tint))
            with room.at((x + (i - (columns - 1) / 2) * tile, 0, z + (j + .5) * tile), roll=math.pi / 2 if (i + j) % 2 else 0):
                _wedges(room, tile - .004, ridges, deep, back, color)


def _wedges(room, tile, ridges, deep, back, color):
    half, step = tile / 2, tile / ridges
    flat = .0035 if room.high else 0  # Cut foam has a soft tip, not a knife edge.
    points, faces = [], []

    def face(*corners):
        faces.append(tuple(range(len(points), len(points) + len(corners))))
        points.extend(corners)

    for k in range(ridges):
        a, m, b = -half + k * step, -half + (k + .5) * step, -half + (k + 1) * step
        l, r = m - flat, m + flat
        face((a, -back, -half), (l, -deep, -half), (l, -deep, half), (a, -back, half))
        face((r, -deep, -half), (b, -back, -half), (b, -back, half), (r, -deep, half))
        if flat:
            face((l, -deep, -half), (r, -deep, -half), (r, -deep, half), (l, -deep, half))
        for z, order in ((-half, 1), (half, -1)):
            tip = [(r, -deep, z), (l, -deep, z)] if flat else [(m, -deep, z)]
            face(*[(a, 0, z), (b, 0, z), (b, -back, z), *tip, (a, -back, z)][::order])
    face((-half, 0, -half), (-half, -back, -half), (-half, -back, half), (-half, 0, half))
    face((half, -back, -half), (half, 0, -half), (half, 0, half), (half, -back, half))
    # Dust and handling pale the ridges; the valleys stay dark.
    inverse = room.frame.inverted()
    with graded(room, "Open-cell foam", lambda p: .72 + .50 * max(0, (-(inverse @ p).y - back) / (deep - back))):
        room.add("Open-cell foam", points, faces, [n for f in faces for n in [_normal([points[i] for i in f])] * len(f)], tint=color)


def _normal(corners):
    from mesh import newell
    normal = newell([Vector(c) for c in corners])
    centre = sum((Vector(c) for c in corners), Vector()) / len(corners)
    # Every face of a tile looks away from a line behind the wall.
    out = Vector((centre.x, centre.y - .2, centre.z)) if abs(normal.y) < .01 else Vector((0, -1, 0))
    return normal if normal.dot(out) > 0 else -normal


def _linear(color):
    from mesh import linear
    return linear(color)


def notebook(room, tint):
    """The kit's notebook, bound in this room's leather."""
    room.box("Hide", (0, 0, .008), (.15, .21, .016), .003, omit="bottom", tint=tint)
    room.box("Paper", (.0015, 0, .008), (.15, .202, .010), omit="bottom top left", tint="#e6dcc6")


def cable_coil(room, radius=.13, turns=4, tint="#161616"):
    """A coiled lead hanging from a hook at the origin, against the wall."""
    room.tube("Black metal", [(0, 0, 0), (0, -.05, 0), (0, -.06, .02)], .006, 8)
    rng = random.Random(round(radius * 1000) + turns)
    for k in range(turns):
        r, dx = radius * rng.uniform(.93, 1.04), rng.uniform(-.01, .01)
        path = [(math.sin(a) * r * .86 + dx, -.022 - k * .009, -r + math.cos(a) * r * (1.06 if math.cos(a) < 0 else 1)) for a in (math.tau * i / 20 for i in range(21))]
        room.tube("Plastic", path, .0052, 6, caps=False, tint=tint)


def road_case(room, width=.78, depth=.48, height=.52, tint=CASE, solid=True):
    """A flight case on castors: laminate panels, metal edges, ball corners and two latches."""
    lift = .09
    with room.at((0, 0, lift)):
        room.box("Enamel", (0, 0, height / 2), (width - .012, depth - .012, height - .012), tint=tint)
        for sx in (-1, 1):
            for sy in (-1, 1):
                room.box("Steel", (sx * width / 2, sy * depth / 2, height / 2), (.028, .028, height), .005)
                for z in (0, height) if room.high else ():
                    room.lathe("Steel", [(0, -.024), (.018, -.017), (.025, 0), (.018, .017), (0, .024)], (sx * width / 2, sy * depth / 2, z), 12)
        for z in (0, height * .68, height):
            for s in (-1, 1):
                room.box("Steel", (0, s * depth / 2, z), (width, .026, .026), .004)
                room.box("Steel", (s * width / 2, 0, z), (.026, depth, .026), .004)
        for x in (-.2, .2):
            room.box("Steel", (x, -depth / 2 - .012, height * .68), (.075, .014, .085), .004, omit="back")
            room.box("Black metal", (x, -depth / 2 - .021, height * .68), (.03, .010, .035), .003, omit="back")
    for sx in (-1, 1):
        for sy in (-1, 1):
            with room.at((sx * (width / 2 - .08), sy * (depth / 2 - .08), .042), roll=math.pi / 2):
                room.lathe("Plastic", [(0, -.016), (.040, -.016), (.042, -.012), (.042, .012), (.040, .016), (0, .016)], segments=16, tint="#1a1a1b")
    if solid:
        room.solid((0, 0, (height + lift) / 2), (width, depth, height + lift))
