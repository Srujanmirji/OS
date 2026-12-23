"""Four short bays for the finishes sample_bay.py does not use. A demonstration only: the export leaves it out."""
import math

WIDTH, HEIGHT, DEPTH = 18.0, 7.2, 4.0


def build(kit):
    m = kit.module("Sample sheet")
    front = -DEPTH / 2
    with m.face("front", WIDTH, DEPTH):
        # Company: curtain wall with fins and lit floors over a tall glazed base.
        m.curtain_wall(-9, -4.6, 0, (3.6, 3.4), 5, transom=0.28)
        m.box("Blackened steel", (-6.8, 0.2, 7.1), (4.5, 0.6, 0.2), 0.01)
        m.railing([(-8.9, 0.3, 7.2), (-4.7, 0.3, 7.2)], infill="glass")
        # Workshop: brick, corten and a glazed roller door.
        door = (-2.2, 0, 2.7, 3.0)
        side = (-0.15, 1.05, 0.9, 1.95)
        m.wall("Brick", -4.5, 0.4, 0, 4.5, [door, side], 0.3)
        m.window(side, 0.3, 2, (0.33, 0.66), sill="Granite", kind="workshop", lit=True, blind=0)
        m.frame_bars("Blackened steel", door, 0.2, 0.07, 0.09, 4, (0.2, 0.4, 0.6, 0.8))
        m.panel("Clear glass", -2.2, 0, 2.7, 3.0, 0.24)
        m.room(door, 0.3, 4, "workshop", True, 0, drop=0)
        m.box("Corten", (-2.05, -0.02, 5.2), (4.9, 0.12, 1.4), 0.01)
        m.box("Blackened steel", (-2.05, -0.06, 4.5), (4.9, 0.16, 0.18), 0.01)
        m.gutter([(-4.5, -0.02, 5.9), (0.4, -0.02, 5.9)])
        m.downpipe(-4.2, 0, 5.8)
        m.wall_light(-0.15, 3.6)
        # Contact: walnut, board-marked concrete, a deep canopy and a solid door.
        single = (1.6, 0, 1.0, 2.75)
        m.wall("Walnut", 0.5, 2.7, 0, 3.6, [single], 0.2)
        m.door(1.6, 0, 1.0, 2.3, 0.2, leaves=1, solid=True, finish="Walnut", handle="Brushed steel", room="lounge")
        glazed = (3.65, 0.1, 1.7, 3.3)
        m.wall("Board concrete", 2.7, 4.6, 0, 3.6, [glazed], 0.35)
        m.window(glazed, 0.35, 2, sill=None, kind="lounge", lit=True, blind=0)
        m.box("Concrete", (2.55, -0.4, 3.75), (4.2, 1.6, 0.3), 0.015)
        m.quad("Walnut", (0.45, 0.4, 3.595), (4.65, 0.4, 3.595), (4.65, -1.2, 3.595), (0.45, -1.2, 3.595))
        for x in (1.2, 2.5, 3.8):
            m.downlight(x, -0.6, 3.59)
        m.strip((0.5, -1.17, 3.59), (4.6, -1.17, 3.59), 0.02)
    # Tree, granite planter and a wall-height hedge.
    x, y = 7.0, front - 0.6
    m.lathe("Bark", ((0.21, 0.4), (0.15, 0.9), (0.13, 2.6), (0.05, 4.2)), (x, y, 0), 10)
    for index in range(5):
        turn = index * 2.4
        m.tube("Bark", [(x, y, 2.3 + index * 0.2), (x + math.cos(turn) * 0.7, y + math.sin(turn) * 0.7, 3.3 + index * 0.2),
                        (x + math.cos(turn) * 1.2, y + math.sin(turn) * 1.2, 4.3 + index * 0.15)], 0.04, 6)
    m.leaf_cards((x, y, 4.6), (1.75, 1.75, 1.45), 90, 1.25, 1)
    with m.high():
        m.leaf_cards((x, y, 4.7), (1.9, 1.9, 1.6), 160, 0.95, 2)
    m.box("Granite", (x, y, 0.21), (2.4, 2.4, 0.42), 0.02, "bottom")
    m.slab("Planting soil", [(x - 1.05, y - 1.05), (x + 1.05, y - 1.05), (x + 1.05, y + 1.05), (x - 1.05, y + 1.05)], 0.43)
    m.leaf_cards((x, y, 0.6), (0.95, 0.95, 0.3), 60, 0.5, 3)
    m.quad("Distant facade", (5, 2, 0), (9, 2, 0), (9, 2, 7), (5, 2, 7))
    m.lamp((x - 1.4, y - 1.4, 1.2), 160)
    m.lamp((2.5, front - 0.6, 3.2), 160)
    m.lamp((-2.2, front - 1.6, 3.4), 160)
    return kit.finish(m)
