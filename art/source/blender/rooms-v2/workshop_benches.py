"""Workbenches along the side walls, one beside each project's display, and the stores at the far end.

The scanning bench belongs to Vision3D, the network bench to Trust Analyzer, the layout bench to Tanvo.
"""
import math
import random

import fittings as fit
import furniture as fur

from workshop_parts import (IRON, SOFT, batten, bin_box, binder, cable_drum, case, coil, crate, drawer_unit, notebook, pallet, roll, spool, tin, wall_dome)
import workshop_tools as tools

TOP, DEEP = .88, .72
SCAN, NET, LAYOUT, TOOLS = -4.95, 2.075, .93, 4.925  # Middles of the benches in their wall's own frame.


def benches(room):
    with room.wall("left"):
        with room.at((SCAN, 0, 0)):
            scan_bench(room)
        with room.at((LAYOUT, 0, 0)):
            layout_bench(room)
    with room.wall("right"):
        with room.at((TOOLS, 0, 0)):
            tool_bench(room)
        with room.at((NET, 0, 0)):
            network_bench(room)


def bench(room, width, drawers=0, shelf=True, tint="#c7ab86", legs="#4d5754"):
    """A steel-legged bench with a thick laminated top, its back against the wall."""
    x, front, back = width / 2 - .07, -DEEP + .06, -.10
    with room.lightmap(1.5):
        room.box("Oak", (0, -DEEP / 2 - .01, TOP - .03), (width, DEEP, .06), .006, tint=tint)
    for sx in (-1, 1):
        for y in (front, back):
            room.box("Enamel", (sx * x, y, (TOP - .06) / 2), (.07, .07, TOP - .06), .005, omit="top bottom", tint=legs)
            room.box("Steel", (sx * x, y, .006), (.11, .11, .012), 0, omit="bottom")
        for z in (.2, TOP - .1):
            room.box("Enamel", (sx * x, (front + back) / 2, z), (.045, back - front - .07, .07), .004, omit="front back", tint=legs)
    for y in (front, back):
        room.box("Enamel", (0, y, TOP - .1), (x * 2 - .07, .045, .08), .004, omit="left right", tint=legs)
    if shelf:
        room.box("Oak", (0, -DEEP / 2 - .01, .24), (x * 2 - .05, DEEP - .16, .024), 0, tint="#b39a78")
    if drawers:
        side = 1 if drawers > 0 else -1
        with room.at((side * (x - .33), 0, 0)):
            room.box("Enamel", (0, -DEEP / 2 + .02, TOP - .27), (.5, DEEP - .14, .40), .005, omit="top", tint="#5b6662")
            for k, (z, tall) in enumerate(((TOP - .195, .11), (TOP - .32, .12), (TOP - .425, .07))):
                room.box("Enamel", (0, -DEEP + .078, z), (.47, .02, tall), .004, omit="back", tint="#66726d")
                room.box("Steel", (0, -DEEP + .058, z + tall * .28), (.3, .022, .018), .004)
    room.solid((0, -DEEP / 2 - .01, TOP / 2), (width, DEEP, TOP))


def bench_monitor(room, name, width=.58):
    """A desk screen that shows a real project page, painted by the game."""
    height = width * .625
    room.box(IRON, (0, .05, .006), (.25, .19, .012), .004)
    room.box(IRON, (0, .07, .16), (.05, .018, .3), 0)
    with room.at((0, 0, .14), tilt=-.07):
        room.box("Plastic", (0, .014, height / 2), (width + .022, .028, height + .026), .005, tint="#17181a")
        room.print(name, "Sign", 0, 0, width, height, -.0012, tint=(.06, .065, .08))
        room.area((0, -.02, height / 2), (0, -1, height / 2 - .35), (width, height), 2.6, (.80, .88, 1))


# ---- Vision3D: photograph, scan, print ------------------------------------------------

def scan_bench(room):
    bench(room, 2.4, tint="#c9b08c")
    batten(room, 0, 1.98, 1.7, 26)
    with room.at((0, 0, TOP)):
        # A roll of white paper sweeps down behind the turntable.
        points = [(-.62, .52), (-.62, .28), (-.60, .14), (-.52, .05), (-.40, .012), (-.12, .004)]
        x0, x1 = -1.02, -.18
        rows = [(-.09 - (.62 + a) * 1.0, b) for a, b in points]
        for (y0, z0), (y1, z1) in zip(rows, rows[1:]):
            n = (0, -(z0 - z1) - 1e-6, (y0 - y1))
            room.add("Paper", [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], [(0, 1, 2, 3)], [n if n[2] >= 0 else tuple(-v for v in n)] * 4, tint="#aaa69d")
        with room.at(((x0 + x1) / 2, -.08, .54)):
            roll(room, .96, .03, "#ece7dc")
        for x in (x0 - .05, x1 + .05):
            room.box("Steel", (x, -.08, .27), (.022, .022, .56), 0)
            room.box("Steel", (x, -.12, .005), (.05, .2, .01), 0)
        with room.at(((x0 + x1) / 2, -.37, 0)):
            room.lathe("Plastic", [(.15, .004), (.155, .012), (.155, .04), (.148, .046), (0, .046)], segments=36, tint="#1d1e20")
            room.lathe("Steel", [(.139, .046), (.139, .052), (0, .052)], segments=36, tint="#c9c9c7")
            room.anchor("turntable", (0, 0, .053))
        for x, yaw in ((-1.10, -.62), (-.10, .62)):
            with room.at((x, -.55, 0), yaw):
                light_panel(room)
        with room.at((-.60, -.665, 0)):
            camera_stand(room)
        with room.at((.30, -.30, 0), -.10):
            bench_monitor(room, "vision3d bench")
        with room.at((.30, -.58, 0), -.06):
            fit.keyboard(room)
        with room.at((.60, -.58, 0), -.2):
            fit.mouse(room)
        with room.at((.90, -.34, 0)):
            printer(room)
        fit.cable(room, [(.3, -.18, .02), (.12, -.10, .008), (-.05, -.13, .006), (-.12, -.07, .01), (-.12, -.03, -.05)], .0045)
    with room.at((0, -DEEP / 2, .252)):
        for i, (x, tint) in enumerate(((-.95, "#c9bda4"), (-.73, "#6e7f86"), (-.51, "#2f3134"))):
            with room.at((x, .02 + .03 * (i % 2), 0)):
                spool(room, tint)
                if i != 1:
                    with room.at((.01, .01, .07), 1):
                        spool(room, ("#a5603a", "", "#8b9a86")[i])
        with room.at((-.05, 0, 0), .05):
            crate(room, .62, .42, .3, lid=False)
        with room.at((.66, .02, 0), -.04):
            case(room, .46, .24, .24, "#4a5350")
    with room.at((1.62, -.42, 0)):
        fur.stool(room, .62, .17, "Oak", legs=IRON)
    # Contact sheets of the chair from every side.
    for i, (x, z) in enumerate(((.18, 1.62), (.42, 1.66), (.66, 1.60), (.90, 1.64))):
        contact_sheet(room, x, z, i)


def light_panel(room):
    """A small LED panel on a light stand, facing +y."""
    for turn in (0, 2.1, 4.2):
        room.tube(IRON, [(0, 0, .09), (math.cos(turn) * .10, math.sin(turn) * .10, .006)], .006, 6)
    room.tube(IRON, [(0, 0, .05), (0, 0, .47)], .0075, 7)
    with room.at((0, 0, .54), math.pi, .1):
        room.box("Plastic", (0, .012, 0), (.25, .03, .19), .005, tint="#1b1c1e")
        room.panel("Bulb", 0, -.082, .226, .164, -.0036, tint="#b9b4ac")
        room.area((0, -.02, 0), (0, -1, -.5), (.22, .16), 2.6, SOFT)


def camera_stand(room):
    """A camera on a short tripod, looking +y at the turntable."""
    for turn in (.5, 2.6, 4.71):
        room.tube(IRON, [(0, 0, .15), (math.cos(turn) * .085, math.sin(turn) * .06, 0)], .0065, 7)
    room.tube(IRON, [(0, 0, .13), (0, 0, .22)], .010, 8)
    room.box(IRON, (0, 0, .228), (.05, .05, .02), .004)
    room.box("Plastic", (0, 0, .285), (.132, .055, .09), .012, tint="#202124")
    room.box("Plastic", (0, 0, .338), (.055, .05, .03), .010, tint="#202124")
    with room.at((0, .028, .283), math.pi, math.pi / 2):
        room.lathe("Plastic", [(.034, 0), (.034, .03), (.037, .034), (.037, .07), (.033, .074), (.029, .066)], segments=22, tint="#17181a")
        room.disc("Glass", (0, 0, .064), .03, 20)
    room.panel("Plastic", 0, .252, .08, .055, -.0285, tint="#0b0c10")


def printer(room):
    """An open-frame printer that has got half way through the chair it was sent."""
    size, tall, bar = .42, .46, .024
    room.box("Plastic", (0, 0, .035), (size, size, .07), .006, omit="bottom", tint="#26282b")
    for sx in (-1, 1):
        room.box(IRON, (sx * (size - bar) / 2, .05, .07 + tall / 2), (bar, bar * 1.4, tall), 0, omit="bottom")
        room.tube("Steel", [(sx * .15, .02, .07), (sx * .15, .02, .07 + tall - .02)], .005, 6)
    room.box(IRON, (0, .05, .07 + tall), (size, bar * 1.4, bar), 0)
    room.box("Enamel", (0, -.02, .098), (.27, .27, .012), 0, tint="#8c7a4c")
    room.box("Plastic", (0, -.02, .1065), (.255, .255, .005), .001, tint="#1b1c20")
    # The print: seat, one arm and the first layers of the back.
    for at, wide in (((0, -.03, .131), (.10, .10, .040)), ((-.056, -.03, .142), (.022, .10, .062)), ((.056, -.03, .142), (.022, .10, .062)), ((0, .028, .150), (.134, .026, .078))):
        room.box("Paper", at, wide, .006, omit="bottom", tint="#ddd2bb")
    z = .245
    room.tube("Steel", [(-size / 2 + .02, .02, z), (size / 2 - .02, .02, z)], .006, 7)
    room.tube("Steel", [(-size / 2 + .02, .02, z + .035), (size / 2 - .02, .02, z + .035)], .006, 7)
    for sx in (-1, 1):
        room.box("Plastic", (sx * .165, .02, z + .018), (.04, .045, .07), .004, tint="#26282b")
    room.anchor("printer", (0, -.004, z + .018))
    room.box("Plastic", (.10, -.2125, .035), (.1, .006, .045), 0, tint="#14202a")
    with room.at((0, .11, .07 + tall + .115), tilt=math.pi / 2):
        spool(room, "#ddd2bb", .1, .06)
    room.box(IRON, (0, .08, .07 + tall + .06), (.03, .02, .12), 0)


def contact_sheet(room, x, z, seed):
    """Small pictures of the chair on one page, curling a little off the wall."""
    with room.at((x, -.004, z), roll=(-.03, .02, -.015, .035)[seed]):
        room.quad("Paper", (-.095, 0, -.13), (.095, 0, -.13), (.095, -.006, .13), (-.095, -.006, .13), tint="#ddd8cc")
        for i in range(3):
            for j in range(4):
                cx, cz = -.06 + i * .06, -.095 + j * .062
                room.panel("Paper", cx, cz - .024, .05, .05, -.007, tint="#7b8288")
                room.panel("Paper", cx + (seed - 1.5) * .002, cz - .012, .02 + .004 * ((i + j + seed) % 3), .022, -.0076, tint="#d8ccb2")
        room.box("Steel", (0, -.010, .124), (.012, .006, .012), 0)


# ---- Trust Analyzer: a rack under test --------------------------------------------------

def network_bench(room):
    bench(room, 2.4, drawers=-1)
    batten(room, .1, 2.02, 1.7, 26)
    with room.at((0, 0, TOP)):
        with room.at((.84, -.34, 0)):
            rack(room)
        with room.at((-.05, -.28, 0), .08):
            bench_monitor(room, "trust-analyzer bench", .62)
        with room.at((-.08, -.57, 0), .04):
            fit.keyboard(room)
        with room.at((.24, -.57, 0), .3):
            fit.mouse(room)
        with room.at((-.78, -.30, 0), 2.7):
            fit.desk_lamp(room, 8, tint="#2b3230")
        with room.at((-.80, -.52, 0), .12):
            fit.papers(room, 3)
        with room.at((-.52, -.60, 0), -.35):
            notebook(room, "#33413f")
        with room.at((-.44, -.22, 0), .8):
            fit.mug(room, "#55625c")
        with room.at((-1.02, -.60, 0)):
            fit.pen_pot(room)
        fit.cable(room, [(.55, -.18, .02), (.42, -.12, .008), (.2, -.10, .008), (0, -.14, .01)], .0045)
    evidence_line(room)
    with room.at((0, -DEEP / 2, .252)):
        for i in range(6):
            with room.at((.98 - i * .066, .06, 0)):
                binder(room, .06, ("#3b4652", "#3b4652", "#5b4037", "#3b4652", "#4a5a4c", "#2a2d31")[i])
        with room.at((.32, .02, 0), .1):
            fit.carton(room, .38, .30, .26)
        with room.at((-.08, -.02, 0)):
            coil(room, .14, 4, .010, "#24303c", 2)


def rack(room):
    """A short open 19-inch rack: patch panel, switches, two servers, and the leads between them."""
    width, tall, deep, unit = .50, .66, .46, .0445
    for sx in (-1, 1):
        for y in (-deep / 2, deep / 2):
            room.box(IRON, (sx * (width - .03) / 2, y, tall / 2), (.03, .03, tall), 0, omit="bottom")
        for z in (.02, tall - .015):
            room.box(IRON, (sx * (width - .03) / 2, 0, z), (.03, deep - .03, .03), 0, omit="front back")
    for y in (-deep / 2, deep / 2):
        for z in (.02, tall - .015):
            room.box(IRON, (0, y, z), (width - .06, .03, .03), 0, omit="left right")
    front = -deep / 2 - .012
    layout = (("server", 2), ("server", 2), ("blank", 1), ("switch", 1), ("patch", 1), ("switch", 1), ("patch", 1), ("shelf", 2))
    z, sockets = .055, []
    for kind, units in layout:
        high, middle = unit * units, z + unit * units / 2
        if kind == "shelf":
            z += high
            continue
        tone = {"server": "#2a2d31", "blank": "#1f2023", "switch": "#39424a", "patch": "#232528"}[kind]
        room.box("Enamel", (0, front + .2, middle), (width - .07, .40, high - .003), 0, omit="", tint=tone)
        if room.high:
            if kind == "server":
                for i in range(4):
                    room.box(IRON, (-.13 + i * .087, front - .004, middle), (.08, .01, high - .018), 0, omit="back")
                    room.box("Bulb", (-.165 + i * .087, front - .0095, middle + high * .3), (.006, .002, .004), 0, omit="back", tint="#1d5a34")
                room.box("Bulb", (.195, front - .001, middle + high * .22), (.007, .003, .007), 0, omit="back", tint="#2a4d7a")
            if kind in ("switch", "patch"):
                for i in range(12):
                    room.panel("Plastic", -.165 + i * .029, middle - .008, .018, .014, front - .0006, tint="#08090a")
                    if kind == "switch" and i % 3 != 1:
                        room.box("Bulb", (-.172 + i * .029, front - .001, middle + .0125), (.005, .002, .004), 0, omit="back", tint="#7a4d10" if i % 4 == 0 else "#1d5a34")
                sockets.append(middle)
        z += high
    rng = random.Random(4)
    colors = ("#33506e", "#33506e", "#8a8d8c", "#8a4a22", "#33506e", "#4d5d4b")
    pairs = [(sockets[0], sockets[1]), (sockets[2], sockets[3])] if len(sockets) == 4 else []
    for low, top in pairs:
        for i in range(12):
            if rng.random() < .25:
                continue
            j = min(11, max(0, i + rng.choice((-1, 0, 0, 1))))
            x0, x1, out = -.165 + i * .029, -.165 + j * .029, rng.uniform(.045, .075)
            room.curve("Plastic", [(x0, front, low), (x0, front - out * .7, low - .004), ((x0 + x1) / 2 + rng.uniform(-.01, .01), front - out, (low + top) / 2 - .012), (x1, front - out * .7, top - .006), (x1, front, top)],
                       .0036, 3, segments=5, caps=False, tint=rng.choice(colors))
    with room.at((.02, -.02, tall)):
        room.box("Enamel", (0, 0, .024), (.26, .20, .04), .006, omit="bottom", tint="#3a4046")
        for s in (-1, 1):
            room.tube("Plastic", [(s * .11, .08, .03), (s * .12, .09, .20)], .006, 7, tint="#17181a")


def evidence_line(room):
    """Findings printed out and clipped to a wire, some struck through in pencil. No words, only layout."""
    z, x0, x1 = 1.80, -1.05, .62
    room.tube("Steel", [(x0, -.03, z), ((x0 + x1) / 2, -.03, z - .02), (x1, -.03, z)], .004, 5)
    for x in (x0, x1):
        room.box("Steel", (x, -.015, z), (.03, .03, .03), .004, omit="back")
    rng = random.Random(9)
    for i in range(6):
        x = x0 + .17 + i * .265
        lean, wide, tall = rng.uniform(-.03, .03), .21, .297 if i % 3 else .21
        with room.at((x, -.034, z - .012), roll=lean):
            room.quad("Paper", (-wide / 2, .004, -tall), (wide / 2, .004, -tall), (wide / 2, 0, 0), (-wide / 2, 0, 0), tint=rng.choice(("#ddd7ca", "#d6d3cb", "#e0dccf")))
            for k in range(round(tall / .034)):
                y = -.0012 + .004 * (k * .034 + .03) / tall
                room.panel("Paper", -wide * .12 + rng.uniform(-.004, .004), -.034 - k * .031, wide * rng.uniform(.42, .62), .006, y - .0012, tint="#8d8b86")
                dot = rng.choice(("#4d6b52", "#4d6b52", "#a5733a", "#8a3b2c"))
                room.panel("Paper", wide * .38, -.036 - k * .031, .012, .010, y - .0012, tint=dot)
            room.box(IRON, (0, -.004, .004), (.024, .014, .02), 0)


# ---- Tanvo: pages laid out by hand first ---------------------------------------------------

def layout_bench(room):
    bench(room, 2.3, drawers=1, tint="#cdb694")
    batten(room, 0, 2.10, 1.8, 26)
    pin_board(room)
    with room.at((0, 0, TOP)):
        with room.at((-.62, -.30, 0), -.12):
            bench_monitor(room, "tanvo bench", .6)
        with room.at((-.62, -.58, 0), -.06):
            fit.keyboard(room, "#c9c6bf", "#dedbd3")
        with room.at((-.28, -.58, 0), .1):
            fit.mouse(room, "#d8d5cd")
        # A cutting mat with one page half built on it.
        with room.at((.42, -.42, 0), .05):
            room.box("Plastic", (0, 0, .0015), (.62, .45, .003), .001, omit="bottom", tint="#36524a")
            page(room, (-.10, .01), .23, .32, .0034, 3)
            for i, (x, y, w, d, tint) in enumerate(((.12, .10, .10, .05, "#c9743c"), (.17, .0, .13, .06, "#ded8cb"), (.13, -.10, .08, .08, "#51606b"), (.24, -.14, .06, .045, "#ded8cb"))):
                with room.at((x, y, .0034), (-.3, .2, -.1, .5)[i]):
                    room.box("Paper", (0, 0, .0008), (w, d, .0014), 0, omit="bottom", tint=tint)
            with room.at((-.02, -.195, .003), .02):
                room.box("Steel", (0, 0, .001), (.5, .03, .0016), 0, omit="bottom", tint="#c9c9c7")
            with room.at((.25, .13, .008), .9):
                room.box("Enamel", (0, 0, 0), (.13, .016, .012), 0, tint="#a8862f")
                room.box("Steel", (.075, 0, 0), (.03, .009, .002), 0)
        with room.at((.95, -.52, 0), -.5):
            swatches(room)
        with room.at((.98, -.20, 0), .5):
            fit.mug(room, "#ddd6c8")
        with room.at((.84, -.16, 0)):
            fit.pen_pot(room, "#5a4538")
        with room.at((.10, -.16, 0), .15):
            notebook(room, "#8a5a34", (.21, .15))
    with room.at((-.72, -DEEP / 2, .252)):
        rng = random.Random(2)
        for i in range(9 if room.high else 5):
            with room.at((-.1 + rng.uniform(-.06, .06), .19 - (i % 5) * .078, .004 + (.066 if i > 4 else 0)), rng.uniform(-.05, .05)):
                roll(room, rng.uniform(.6, .75), .034)
    with room.at((.02, -DEEP / 2, .252), .06):
        fit.carton(room, .34, .3, .22, "#a98a63")
    with room.at((-1.55, -.42, 0)):
        fur.stool(room, .62, .17, "Oak", legs=IRON)


def page(room, at, width, tall, z, seed):
    """A page mocked up in cut paper: a band, a headline, two buttons, three cards."""
    x, y = at
    lay = lambda dx, dy, w, d, tint, up=0.0: room.box("Paper", (x + dx, y + dy, z + .0008 + up), (w, d, .0014), 0, omit="bottom", tint=tint)
    lay(0, 0, width, tall, "#e2ddd1")
    lay(0, tall * .44, width * .92, tall * .07, "#39434c", .0012)
    lay(-width * .16, tall * .28, width * .56, tall * .05, "#39434c", .0012)
    lay(-width * .22, tall * .20, width * .44, tall * .03, "#9a968c", .0012)
    lay(-width * .32, tall * .11, width * .22, tall * .05, "#c9743c", .0012)
    lay(width * .27, tall * .20, width * .32, tall * .24, "#7d8a92", .0012)
    for i in range(3):
        lay(width * (-.31 + i * .31), -tall * .22, width * .27, tall * .3, ("#c9c2b3", "#b9b3a6", "#c9c2b3")[(i + seed) % 3], .0012)


def pin_board(room):
    """Cork in a steel frame. Every sheet is a layout, no two at quite the same angle."""
    width, tall, low = 1.86, .82, 1.14
    room.box("Paper", (0, -.012, low + tall / 2), (width, .02, tall), 0, omit="back", tint="#8f6f4c")
    for s in (-1, 1):
        room.box(IRON, (s * (width / 2 + .01), -.014, low + tall / 2), (.024, .032, tall + .044), 0, omit="back")
        room.box(IRON, (0, -.014, low + tall / 2 + s * (tall / 2 + .01)), (width, .032, .024), 0, omit="back left right")
    rng = random.Random(14)
    for i in range(6):
        x, z = -.76 + i * .30 + rng.uniform(-.02, .02), low + (.46 if i % 2 else .38) + rng.uniform(-.03, .03)
        with room.at((x, -.0245, z), 0, math.pi / 2, rng.uniform(-.05, .05)):
            page(room, (0, 0), .22, .31, 0, i)


def swatches(room):
    """A fan of paper samples riveted at one corner."""
    tones = ("#5a4a3f", "#8c7a63", "#b7a48a", "#6d7a78", "#44525a", "#a3643c", "#c9bfae", "#7b8570")
    for i, tint in enumerate(tones):
        with room.at((0, 0, .001 + i * .0022), i * .13):
            room.box("Paper", (.09, 0, 0), (.2, .055, .002), 0, omit="bottom", tint=tint)


# ---- the tool bench --------------------------------------------------------------------------

def tool_bench(room):
    bench(room, 2.6, drawers=1, tint="#b4946d")
    tools.wall_of_tools(room, 1.22)
    wall_dome(room, -.62, 2.62, 30)
    wall_dome(room, .62, 2.62, 30)
    with room.at((0, 0, TOP)):
        with room.at((-.78, -.60, 0)):
            tools.vice(room)
        with room.at((.98, -.12, 0)):
            drawer_unit(room, 5, 7, .42, .30, .18)
        with room.at((.28, -.34, 0), .12):
            tools.drill(room)
        with room.at((-.28, -.42, 0), -.25):
            tools.plank_job(room)
        with room.at((.60, -.50, 0), -.5):
            case(room, .36, .19, .17, "#7a3a26")
        with room.at((-1.10, -.20, 0)):
            tin(room, .06, .15, "#8c8f8d", "#33424b")
        with room.at((-.95, -.17, 0)):
            tin(room, .05, .12, "#7d6a4e")
        with room.at((-.52, -.18, 0)):
            fit.mug(room, "#b8b0a0")
    with room.at((0, -DEEP / 2, .252)):
        for i, x in enumerate((-.98, -.70)):
            with room.at((x, .02, 0), (.05, -.04)[i]):
                tin(room, .11, .26, ("#8a8f90", "#9a9c98")[i], ("#5a6a62", "#a08a5e")[i])
        with room.at((-.24, 0, 0), .03):
            crate(room, .52, .40, .28, lid=False)
        with room.at((.22, .02, 0)):
            coil(room, .13, 5, .011, "#8a4316", 5)
    # Somebody has been sawing.
    with room.at((-.35, -1.35, 0), .35):
        fur.stool(room, .60, .17, "Oak", legs=IRON, solid=False)
    room.solid((-.35, -1.35, .3), (.36, .36, .6))


# ---- stores ------------------------------------------------------------------------------------

def shelving(room, width, tall, rows, seed, depth=.46):
    """Bolted steel shelving, filled the way real shelves fill: heavy low, light high, one gap."""
    rng = random.Random(seed)
    for sx in (-1, 1):
        for y in (-.03, -depth + .03):
            room.box("Enamel", (sx * (width / 2 - .02), y, tall / 2), (.04, .04, tall), 0, omit="bottom", tint="#6a7072")
    levels = [.10 + (tall - .16) * i / (rows - 1) for i in range(rows)]
    for index, z in enumerate(levels):
        room.box("Enamel", (0, -depth / 2, z), (width - .01, depth, .035), 0, tint="#7a8082")
        space = (levels[index + 1] - z - .05) if index < rows - 1 else .34
        with room.at((0, -depth / 2, z + .0176)), room.lightmap(.55):
            fill_shelf(room, width - .12, space, index, rng)
    room.solid((0, -depth / 2, tall / 2), (width, depth, tall))


def fill_shelf(room, width, space, index, rng):
    x, end = -width / 2, width / 2
    kinds = ("crates", "tins", "bins", "mixed", "cartons")
    kind = kinds[index % len(kinds)]
    while x < end - .1:
        pick = kind if kind != "mixed" else rng.choice(("binders", "case", "spools", "bins"))
        lean, y = rng.uniform(-.05, .05), rng.uniform(-.02, .03)
        if pick == "crates" and x + .5 <= end:
            wide = .5
            with room.at((x + wide / 2, y, 0), lean):
                crate(room, wide, .38, min(.32, space - .02), lid=rng.random() < .5)
        elif pick == "bins" and x + .17 <= end:
            wide = .17
            with room.at((x + wide / 2, -.07 + y * .3, 0)):
                bin_box(room, .16, .28, min(.14, space), rng.choice(("#47586a", "#47586a", "#6b5a3f", "#59605f")))
                if rng.random() < .75 and space > .3 and room.high:
                    with room.at((0, .01, .142)):
                        bin_box(room, .16, .26, .13, rng.choice(("#47586a", "#59605f")))
        elif pick == "tins" and x + .2 <= end:
            wide = .2
            with room.at((x + wide / 2, y, 0)):
                tin(room, rng.uniform(.07, .09), rng.uniform(.17, .24), rng.choice(("#8a8f90", "#9a9c98", "#7f7a70")), rng.choice(("#5a6a62", "#a08a5e", "#6e3a2a", "#33424b", None)))
        elif pick == "binders" and x + .3 <= end and space > .33:
            wide = .3
            for k in range(4):
                with room.at((x + .04 + k * .064, .02, 0)):
                    binder(room, .06, rng.choice(("#3b4652", "#5b4037", "#4a5a4c", "#2a2d31")))
        elif pick == "case" and x + .44 <= end:
            wide = .44
            with room.at((x + wide / 2, y, 0), lean):
                case(room, .40, .2, .2, rng.choice(("#4a5350", "#6b3a28", "#39444d")))
        elif pick == "spools" and x + .22 <= end:
            wide = .22
            for k in range(rng.randint(1, 3)):
                with room.at((x + wide / 2, y, k * .071)):
                    spool(room, rng.choice(("#c9bda4", "#6e7f86", "#2f3134", "#a5603a", "#8b9a86")))
        elif x + .3 <= end:
            wide = rng.uniform(.26, .4)
            with room.at((x + wide / 2, y, 0), lean):
                fit.carton(room, wide - .03, .32, min(rng.uniform(.18, .30), space - .02), rng.choice(("#b08a5c", "#a27f55", "#b99868")))
        else:
            break
        x += wide + rng.uniform(.01, .07)


def stores(room):
    with room.wall("right"):
        with room.at((-3.625, 0, 0)):
            shelving(room, 1.9, 2.08, 5, 21)
        with room.at((-6.475, 0, 0)):
            shelving(room, 1.9, 2.08, 5, 8)
    with room.wall("left"):
        with room.at((6.475, 0, 0)):
            shelving(room, 1.9, 2.08, 5, 34)
        with room.at((3.60, 0, 0)):
            tools.timber_rack(room)
    goods_in(room)
    spares(room)


def goods_in(room):
    """What came through the goods door: a pallet of crates in one corner, cable and ladders in the other."""
    with room.at((5.22, -7.52, 0)):
        pallet(room, 1.0, .8)
        with room.at((-.14, .04, .13), .04):
            crate(room, .64, .56, .46)
        with room.at((.30, .06, .13), -.05):
            fit.carton(room, .30, .44, .30, "#a98a63")
        with room.at((-.14, .02, .608), -.10):
            crate(room, .52, .42, .32)
        with room.at((-.10, .02, .946), .3):
            coil(room, .14, 4, .012, "#1c1c1d", 7)
        room.solid((0, 0, .5), (1.0, .8, 1.0))
    with room.at((-5.62, -7.35, 0)):
        cable_drum(room, .40, .40)
        room.solid((0, 0, .4), (.44, .8, .8))
    with room.wall("left"):
        with room.at((-7.85, 0, 0)):
            tools.ladder(room)


def spares(room):
    """The far right corner: two spare display frames against the brick and a crate of modules under the lamp."""
    with room.wall("back"):
        for x, lean, yaw, tint in ((4.92, -.13, .03, "#5a5f63"), (5.02, -.17, -.02, "#4b4f52")):
            with room.at((x, -.34 if lean > -.15 else -.47, 0), yaw, lean):
                for s in (-1, 1):
                    room.box("Enamel", (s * .47, 0, .93), (.05, .04, 1.86), .004, tint=tint)
                for z in (.03, .93, 1.83):
                    room.box("Enamel", (0, 0, z), (.89, .04, .05), .004, omit="left right", tint=tint)
        room.solid((4.97, -.30, .95), (1.05, .5, 1.9))
        with room.at((3.75, -.42, 0), .12):
            crate(room, .62, .46, .36, lid=False)
            for i in range(4 if room.high else 2):
                with room.at((-.21 + i * .135, 0, .10), 0, 0, .05 * (i % 3 - 1)):
                    room.box("Enamel", (0, 0, .2), (.06, .36, .40), 0, omit="bottom", tint="#3a3e43")
        room.solid((3.75, -.42, .25), (.66, .52, .5))
