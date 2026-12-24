"""Render the evening city outside the Company's windows as one wide panorama.

    PYTHONDONTWRITEBYTECODE=1 Blender -b --factory-startup --python-exit-code 1 --python company_city.py -- SKY_HDR OUT.exr [WIDTH] [SAMPLES]
    python3 company_textures.py --city OUT.exr.npy

A real city model: streets on a grid, a river, a few thousand buildings, haze that grows with distance.
The camera hangs where the office is, 118 m up. The panorama runs from 160 degrees left of the far wall to
70 degrees right of it, and from LOW to HIGH degrees of elevation, evenly in both. company_textures.py lays it out for
the game as company_view.py says.
"""
import math
from pathlib import Path
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from company_view import HIGH, LEFT, LOW, RIGHT  # noqa: E402

EYE = 118
STOREY, BAY = 3.6, 3.0
GLOW = math.radians(27)  # Where the sun went down, left of the far wall.


class Blocks:
    """Boxes gathered in one mesh. Walls carry UVs in bays and storeys, and each building its own numbers."""

    def __init__(self):
        self.points, self.faces, self.uvs, self.looks, self.tints = [], [], [], [], []

    def box(self, x, y, z, width, depth, height, turn=0.0, look=(0, 0, 0), tint=(.2, .2, .2), windows=True):
        c, s = math.cos(turn), math.sin(turn)
        start = len(self.points)
        ring = [(-width / 2, -depth / 2), (width / 2, -depth / 2), (width / 2, depth / 2), (-width / 2, depth / 2)]
        self.points += [(x + a * c - b * s, y + a * s + b * c, z + up) for up in (0, height) for a, b in ring]
        across = 0
        for i in range(4):
            j, span = (i + 1) % 4, width if i % 2 == 0 else depth
            bays = max(1, round(span / BAY)) if windows else 0
            self.faces.append((start + i, start + j, start + 4 + j, start + 4 + i))
            low, top = (z / STOREY, (z + height) / STOREY) if windows else (0, 0)
            self.uvs += [(across, low), (across + bays, low), (across + bays, top), (across, top)]
            across += bays + 3
        self.faces.append(tuple(start + 4 + i for i in range(4)))
        self.uvs += [(-1, -1)] * 4
        self.looks += [look] * 5
        self.tints += [tint] * 5

    def build(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(self.uvs, np.float32).ravel())
        for title, values in (("Look", self.looks), ("Tint", self.tints)):
            data = np.ones((len(values), 4), np.float32)
            data[:, :3] = values
            mesh.color_attributes.new(title, "FLOAT_COLOR", "CORNER").data.foreach_set("color", data.repeat(4, 0).ravel())
        mesh.materials.append(material)
        item = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(item)
        return item


class Nodes:
    """Short names for the shader arithmetic below."""

    def __init__(self, tree):
        self.tree = tree

    def new(self, kind, **settings):
        node = self.tree.nodes.new(f"ShaderNode{kind}")
        for key, value in settings.items():
            setattr(node, key, value)
        return node

    def put(self, socket, value):
        if hasattr(value, "links"):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def math(self, operation, a, b=0.0, c=0.0):
        node = self.new("Math", operation=operation)
        for socket, value in zip(node.inputs, (a, b, c)):
            self.put(socket, value)
        return node.outputs[0]

    def step(self, value, low, high):
        node = self.new("MapRange", interpolation_type="SMOOTHSTEP")
        for index, item in enumerate((value, low, high)):
            self.put(node.inputs[index], item)
        return node.outputs[0]

    def noise(self, *parts):
        """Random 0..1 for a cell."""
        vector = self.new("CombineXYZ")
        for socket, value in zip(vector.inputs, parts):
            self.put(socket, value)
        node = self.new("TexWhiteNoise", noise_dimensions="3D")
        self.put(node.inputs["Vector"], vector.outputs[0])
        return node.outputs["Value"]

    def mix(self, share, a, b, blend="MIX"):
        node = self.new("Mix", data_type="RGBA", blend_type=blend)
        for socket, value in ((node.inputs[0], share), (node.inputs[6], a), (node.inputs[7], b)):
            self.put(socket, value)
        return node.outputs[2]

    def ramp(self, value, stops):
        node = self.new("ValToRGB")
        elements = node.color_ramp.elements
        while len(elements) < len(stops):
            elements.new(.5)
        for element, (at, color) in zip(elements, stops):
            element.position, element.color = at, (*color, 1)
        self.put(node.inputs[0], value)
        return node.outputs["Color"]


def sky_color(n, direction):
    """Clear evening air: peach where the sun went, mauve round the horizon, deep blue overhead."""
    split = n.new("SeparateXYZ")
    n.put(split.inputs[0], direction)
    x, y, z = split.outputs
    high = n.ramp(n.math("ADD", n.math("MULTIPLY", z, 1.5), .06), [
        (0, (.17, .115, .16)), (.10, (.19, .125, .175)), (.22, (.098, .092, .175)), (.42, (.036, .054, .135)), (1, (.012, .024, .075))])
    toward = n.math("ADD", n.math("MULTIPLY", x, -math.sin(GLOW)), n.math("MULTIPLY", y, math.cos(GLOW)))
    low = n.math("SUBTRACT", 1, n.step(z, -.06, .46))
    glow = n.math("MULTIPLY", n.math("POWER", n.math("MAXIMUM", toward, 0), 4.5), n.math("POWER", low, 3.2))
    return n.mix(n.math("MULTIPLY", glow, .90), high, (.92, .40, .25, 1))


def hazed(n, shader, thickness=2400):
    """Air between here and there takes on the colour of the sky behind it."""
    camera, position, geometry = n.new("CameraData"), n.new("NewGeometry"), n.new("VectorMath", operation="SCALE")
    n.put(geometry.inputs[0], position.outputs["Incoming"])
    geometry.inputs["Scale"].default_value = -1
    split = n.new("SeparateXYZ")
    n.put(split.inputs[0], geometry.outputs[0])
    level = n.new("CombineXYZ")
    n.put(level.inputs[0], split.outputs[0])
    n.put(level.inputs[1], split.outputs[1])
    n.put(level.inputs[2], .02)
    air = n.new("Emission")
    n.put(air.inputs[0], n.mix(.18, sky_color(n, level.outputs[0]), (.05, .06, .13, 1)))
    air.inputs[1].default_value = .8
    mix = n.new("MixShader")
    n.put(mix.inputs[0], n.math("SUBTRACT", 1, n.math("EXPONENT", n.math("DIVIDE", camera.outputs["View Distance"], -thickness))))
    n.put(mix.inputs[1], shader)
    n.put(mix.inputs[2], air.outputs[0])
    return mix.outputs[0]


def material(name):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    made.cycles.emission_sampling = "NONE"
    made.node_tree.nodes.clear()
    n = Nodes(made.node_tree)
    return made, n, n.new("OutputMaterial")


def facade():
    """Look holds: a random number, the share of lit windows, and the kind of wall (0 glass, .5 ribbon, 1 punched)."""
    made, n, output = material("Facade")
    uv, look, tint = n.new("UVMap"), n.new("VertexColor", layer_name="Look"), n.new("VertexColor", layer_name="Tint")
    split, own = n.new("SeparateXYZ"), n.new("SeparateColor")
    n.put(split.inputs[0], uv.outputs[0])
    n.put(own.inputs[0], look.outputs[0])
    u, v = split.outputs[0], split.outputs[1]
    seed, share, kind = (n.math("MULTIPLY", own.outputs[0], 97), own.outputs[1], own.outputs[2])
    bay, floor = n.math("FLOOR", u), n.math("FLOOR", v)
    a, b = n.math("FRACT", u), n.math("FRACT", v)
    punched, ribbon = n.math("GREATER_THAN", kind, .75), n.math("GREATER_THAN", kind, .25)
    side = n.math("ADD", n.math("SUBTRACT", .035, n.math("MULTIPLY", ribbon, .02)), n.math("MULTIPLY", punched, .22))
    foot = n.math("ADD", .16, n.math("MULTIPLY", ribbon, .16))
    head = n.math("SUBTRACT", .97, n.math("MULTIPLY", ribbon, .10))
    inside = lambda value, low, high: n.math("MULTIPLY", n.math("GREATER_THAN", value, low), n.math("LESS_THAN", value, high))
    pane = n.math("MULTIPLY", inside(a, side, n.math("SUBTRACT", 1, side)), inside(b, foot, head))
    pane = n.math("MULTIPLY", pane, n.math("GREATER_THAN", u, -.5))
    # Offices light whole runs of bays, homes light single windows.
    run = n.math("FLOOR", n.math("DIVIDE", bay, n.math("ADD", 1, n.math("MULTIPLY", n.math("SUBTRACT", 1, punched), 4))))
    lit = n.math("LESS_THAN", n.math("ADD", n.math("MULTIPLY", n.noise(run, floor, seed), .72), n.math("MULTIPLY", n.noise(bay, floor, n.math("ADD", seed, 5)), .28)),
                 n.math("ADD", .06, n.math("MULTIPLY", share, .8)))
    warmth = n.ramp(n.math("ADD", n.math("MULTIPLY", n.noise(run, floor, n.math("ADD", seed, 9)), .55), n.math("MULTIPLY", n.noise(seed, 1, 1), .45)),
                    [(0, (1, .50, .20)), (.45, (1, .66, .36)), (.72, (1, .84, .62)), (1, (.72, .86, 1))])
    level = n.math("POWER", n.noise(bay, floor, n.math("ADD", seed, 13)), 2.2)
    ceiling = n.math("ADD", .35, n.math("MULTIPLY", n.step(b, .3, .95), .65))
    strength = n.math("MULTIPLY", n.math("MULTIPLY", n.math("MULTIPLY", pane, lit), ceiling), n.math("ADD", .08, n.math("MULTIPLY", level, .95)))
    skin = n.new("BsdfPrincipled")
    n.put(skin.inputs["Base Color"], n.mix(pane, tint.outputs[0], (.02, .026, .035, 1)))
    n.put(skin.inputs["Roughness"], n.math("SUBTRACT", .85, n.math("MULTIPLY", pane, .77)))
    n.put(skin.inputs["Specular IOR Level"], n.math("ADD", .3, n.math("MULTIPLY", pane, .7)))
    n.put(skin.inputs["Emission Color"], warmth)
    n.put(skin.inputs["Emission Strength"], strength)
    # Street lamps wash the lowest storeys.
    place = n.new("SeparateXYZ")
    n.put(place.inputs[0], n.new("NewGeometry").outputs["Position"])
    street, both = n.new("Emission"), n.new("AddShader")
    n.put(street.inputs[0], n.mix(1, tint.outputs[0], (1, .52, .22, 1), "MULTIPLY"))
    n.put(street.inputs[1], n.math("MULTIPLY", n.math("EXPONENT", n.math("DIVIDE", place.outputs[2], -9)), .55))
    n.put(both.inputs[0], skin.outputs[0])
    n.put(both.inputs[1], street.outputs[0])
    n.put(output.inputs[0], hazed(n, both.outputs[0]))
    return made


def plain(name, color, strength=0.0, roughness=.9, thickness=2400):
    made, n, output = material(name)
    skin = n.new("BsdfPrincipled")
    n.put(skin.inputs["Base Color"], (*color, 1))
    n.put(skin.inputs["Roughness"], roughness)
    n.put(skin.inputs["Emission Color"], (*color, 1))
    n.put(skin.inputs["Emission Strength"], strength)
    n.put(output.inputs[0], hazed(n, skin.outputs[0], thickness))
    return made


def water():
    made, n, output = material("Water")
    skin, waves, bump = n.new("BsdfPrincipled"), n.new("TexNoise"), n.new("Bump")
    stretch, place = n.new("Mapping"), n.new("NewGeometry")
    n.put(stretch.inputs[0], place.outputs["Position"])
    stretch.inputs["Scale"].default_value = (.10, .22, 1)
    n.put(waves.inputs["Vector"], stretch.outputs[0])
    waves.inputs["Detail"].default_value = 5
    n.put(bump.inputs["Height"], waves.outputs[0])
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = .5, .9
    n.put(skin.inputs["Base Color"], (.008, .012, .02, 1))
    skin.inputs["Roughness"].default_value = .06
    n.put(skin.inputs["Normal"], bump.outputs[0])
    n.put(output.inputs[0], hazed(n, skin.outputs[0]))
    return made


# ---- the plan of the city ----------------------------------------------------

BLOCK, STREET = 74, 17
RIVER = lambda x: 372 + 34 * math.sin(x / 260 + .6)  # Middle of the river, which crosses the view.
RIVER_HALF = 52
BRIDGES = (-1 * (BLOCK + STREET) - STREET / 2 - BLOCK / 2 + 0, 2 * (BLOCK + STREET) - STREET / 2 - BLOCK / 2)


def polar(degrees_left, distance):
    turn = math.radians(degrees_left)
    return -math.sin(turn) * distance, math.cos(turn) * distance


# Middle, reach and height of the districts with towers: (degrees left of the far wall, metres away, reach, storeys).
DISTRICTS = [(23, 760, 210, 62), (-19, 640, 170, 50), (44, 1150, 240, 58), (72, 700, 200, 44), (112, 620, 200, 50), (-46, 900, 260, 44), (4, 1500, 300, 52)]


def storeys_at(x, y, rng):
    away = math.hypot(x, y)
    tall = max(height * math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / reach ** 2)
               for angle, distance, reach, height in DISTRICTS for cx, cy in [polar(angle, distance)])
    low = 4 + rng.random() ** 2 * 9
    tower = rng.random() ** 1.7
    found = low + tall * (.18 + tower * .95)
    # Nothing next door may hide the view.
    return max(3, min(found, 5 + away / 24) if away < 330 else found)


STONE = [(.30, .27, .24), (.22, .21, .21), (.26, .20, .17), (.16, .17, .19), (.34, .32, .30), (.12, .13, .15)]


def tower(blocks, tops, x, y, width, depth, storeys, rng, near):
    kind = rng.choice((0, 0, .5, 1) if storeys > 16 else (.5, 1, 1, 1))
    # Against the afterglow a city is mostly silhouette, and its windows would compete with the boards.
    toward = max(0, math.cos(math.atan2(-x, y) - GLOW)) ** 6
    busy = (.72 - .24 * toward) * (rng.uniform(.10, .52) if kind < 1 else rng.uniform(.14, .42))
    look = (rng.random(), busy, kind)
    tint = [value * rng.uniform(.7, 1.1) for value in rng.choice(STONE)]
    z, wide, deep = 0, width, depth
    parts = [1] if storeys < 14 else rng.choice(([1], [.7, .3], [.12, .6, .28], [.55, .27, .18]))
    for index, part in enumerate(parts):
        height = max(1, round(storeys * part)) * STOREY
        blocks.box(x, y, z, wide, deep, height, 0, look, tint)
        z += height
        if near:
            relief(blocks, x, y, z, wide, deep, height, kind, look, tint)
        parapet(blocks, x, y, z, wide, deep, look, tint, near)
        if index < len(parts) - 1:
            wide, deep = wide * rng.uniform(.68, .9), deep * rng.uniform(.68, .9)
    plant_room(blocks, x, y, z, wide, deep, rng, tint, look, near)
    if storeys > 34 and rng.random() < .6:
        mast = rng.uniform(12, 38)
        blocks.box(x, y, z, 1.1, 1.1, mast, 0, look, (.1, .1, .1), windows=False)
        tops.append((x, y, z + mast))
    elif storeys > 30 and rng.random() < .35:
        tops.append((x + wide * .45, y - deep * .45, z + 3))


def relief(blocks, x, y, top, wide, deep, height, kind, look, tint):
    """Ledges at every floor and piers between the windows, for the buildings that are seen from close by."""
    stone, dark = [v * 1.25 for v in tint], [v * .7 for v in tint]
    for floor in range(1, round(height / STOREY) + 1):
        blocks.box(x, y, top - height + floor * STOREY - .22, wide + .5, deep + .5, .34, 0, look, stone, windows=False)
    for span, across, turn in ((wide, deep, 0), (deep, wide, math.pi / 2)):
        count = max(1, round(span / BAY))
        for i in range(0, count + 1, 1 if kind == 1 else 2):
            at = -span / 2 + i * span / count
            for side in (-1, 1):
                px, py = (at, side * across / 2) if not turn else (side * across / 2, at)
                blocks.box(x + px, y + py, top - height, .5 if kind == 1 else .22, .5 if kind == 1 else .22, height, 0, look, stone if kind == 1 else dark, windows=False)


def parapet(blocks, x, y, z, wide, deep, look, tint, near):
    if not near:
        blocks.box(x, y, z, wide + .5, deep + .5, 1.1, 0, look, [v * .8 for v in tint], windows=False)
        return
    blocks.box(x, y, z, wide, deep, .12, 0, look, (.30, .29, .28), windows=False)
    for side in (-1, 1):
        blocks.box(x, y + side * deep / 2, z, wide + .6, .45, 1.15, 0, look, tint, windows=False)
        blocks.box(x + side * wide / 2, y, z, .45, deep + .6, 1.15, 0, look, tint, windows=False)


def plant_room(blocks, x, y, z, wide, deep, rng, tint, look, near):
    """What stands on the roof: the office looks down on it."""
    grey = lambda: [rng.uniform(.14, .42)] * 3
    blocks.box(x + wide * rng.uniform(-.15, .15), y + deep * rng.uniform(-.15, .15), z, wide * .38, deep * .34, 4.2, 0, look, tint, windows=False)
    for _ in range(16 if near else 2):
        size = rng.uniform(1.2, 3.6)
        blocks.box(x + wide * rng.uniform(-.42, .42), y + deep * rng.uniform(-.42, .42), z, size, size * rng.uniform(.6, 1.6), rng.uniform(1, 2.4), 0, look, grey(), windows=False)
    if near:
        for side in (-1, 1):
            blocks.box(x + side * wide * .22, y + deep * .1, z + .6, .5, deep * .6, .5, 0, look, grey(), windows=False)


def city(rng):
    blocks, tops, lamps, cars = Blocks(), [], [], ([], [])
    step = BLOCK + STREET
    for column in range(-26, 27):
        for row in range(-24, 27):
            cx, cy = (column + .5) * step, (row + .5) * step
            away = math.hypot(cx, cy)
            bearing = math.degrees(math.atan2(-cx, cy))
            if away > 2300 or away < 62 or not RIGHT - 14 < (bearing if bearing > -150 else bearing + 360) < LEFT + 14:
                continue
            if abs(cy - RIVER(cx)) < RIVER_HALF + BLOCK * .5 + 6:
                continue
            fill(blocks, tops, cx, cy, away, rng)
            if away < 1500:
                street(lamps, cars, cx, cy, step, rng, away)
    return blocks, tops, lamps, cars


def fill(blocks, tops, cx, cy, away, rng):
    """One city block: two to six buildings round a yard, or a single tower on its plot."""
    if storeys_at(cx, cy, random.Random(cx * 7 + cy)) > 26 and rng.random() < .75:
        tower(blocks, tops, cx, cy, rng.uniform(26, 42), rng.uniform(26, 42), storeys_at(cx, cy, rng) + 8, rng, away < 420)
        blocks.box(cx, cy, 0, BLOCK * .92, BLOCK * .92, 3 * STOREY, 0, (rng.random(), .5, .5), rng.choice(STONE))
        return
    across, along = rng.choice(((2, 2), (3, 2), (2, 3), (2, 2)))
    for i in range(across):
        for j in range(along):
            if rng.random() < .07:
                continue
            wide, deep = BLOCK / across, BLOCK / along
            x, y = cx - BLOCK / 2 + (i + .5) * wide, cy - BLOCK / 2 + (j + .5) * deep
            tower(blocks, tops, x, y, wide - rng.uniform(1, 5), deep - rng.uniform(1, 5), round(storeys_at(x, y, rng)), rng, away < 420)


def street(lamps, cars, cx, cy, step, rng, away):
    left, low = cx - step / 2, cy - step / 2
    for i in range(4):
        along = (i + .5) * step / 4
        lamps += [(left + side * 6, low + along, 8) for side in (-1, 1)] + [(left + along, low + side * 6, 8) for side in (-1, 1)]
    for lane, group in ((-3, 0), (3, 1)):
        for _ in range(rng.randrange(2, 7)):
            cars[group].append((left + lane, low + rng.random() * step, .8, 0))
        for _ in range(rng.randrange(0, 4)):
            cars[group].append((left + rng.random() * step, low + lane, .8, 1))


def bridge(blocks, lamps, cars, x, rng):
    middle = RIVER(x)
    look = (.3, 0, 1)
    blocks.box(x, middle, 9, 15, RIVER_HALF * 2 + 70, 1.6, 0, look, (.3, .3, .32), windows=False)
    for end in (-1, 1):
        for side in (-1, 1):
            blocks.box(x + side * 7.4, middle + end * RIVER_HALF * .55, 0, 1.6, 2.4, 40, 0, look, (.34, .33, .33), windows=False)
        blocks.box(x, middle + end * RIVER_HALF * .55, 33, 15, 2, 2, 0, look, (.34, .33, .33), windows=False)
    for i in range(18):
        y = middle - 80 + i * 9.4
        lamps += [(x - 7.6, y, 14), (x + 7.6, y, 14)]
        cars[i % 2].append((x + (3 if i % 2 else -3), y + rng.uniform(-3, 3), 11.4, 0))


def sprinkle(name, places, size, made):
    """Small glowing things: one mesh of tiny boxes."""
    blocks = Blocks()
    for x, y, z, *turned in places:
        away = max(1, math.hypot(x, y) / 420)  # Far lamps bloom in the air, or they would fall between pixels.
        wide, deep, tall = (value * away for value in size)
        if turned and turned[0]:
            wide, deep = deep, wide
        blocks.box(x, y, z, wide, deep, tall, windows=False)
    blocks.build(name, made)


def ground():
    """Asphalt, pavements, lane marks and a pool of light under every street lamp of street()."""
    made, n, output = material("Ground")
    skin, split = n.new("BsdfPrincipled"), n.new("SeparateXYZ")
    n.put(split.inputs[0], n.new("NewGeometry").outputs["Position"])
    step, gap = BLOCK + STREET, (BLOCK + STREET) / 4
    pools, marks, roads = 0, 0, 0
    for across, along in ((split.outputs[0], split.outputs[1]), (split.outputs[1], split.outputs[0])):
        off = n.math("ABSOLUTE", n.math("WRAP", across, step / 2, -step / 2))
        near = n.math("WRAP", n.math("SUBTRACT", along, gap / 2), gap / 2, -gap / 2)
        square = lambda value: n.math("MULTIPLY", value, value)
        pools = n.math("ADD", pools, n.math("EXPONENT", n.math("DIVIDE", n.math("ADD", square(n.math("SUBTRACT", off, 6)), square(near)), -34)))
        dash = n.math("LESS_THAN", n.math("FRACT", n.math("DIVIDE", along, 7)), .45)
        marks = n.math("ADD", marks, n.math("MULTIPLY", n.math("LESS_THAN", off, .14), dash))
        roads = n.math("MAXIMUM", roads, n.math("LESS_THAN", off, 5.4))
    color = n.mix(n.math("MINIMUM", marks, 1), n.mix(roads, (.17, .165, .16, 1), (.05, .05, .055, 1)), (.7, .7, .66, 1))
    n.put(skin.inputs["Base Color"], color)
    n.put(skin.inputs["Emission Color"], n.mix(1, color, (1, .52, .22, 1), "MULTIPLY"))
    n.put(skin.inputs["Emission Strength"], n.math("ADD", .22, n.math("MULTIPLY", pools, 2.6)))
    skin.inputs["Roughness"].default_value = .45
    n.put(output.inputs[0], hazed(n, skin.outputs[0]))
    bpy.ops.mesh.primitive_plane_add(size=9000)
    bpy.context.object.data.materials.append(made)


def trees(rng):
    """Round crowns along the nearer pavements, lit from below."""
    made, n, output = material("Trees")
    skin, noise, place = n.new("BsdfPrincipled"), n.new("TexNoise"), n.new("NewGeometry")
    n.put(noise.inputs["Vector"], place.outputs["Position"])
    noise.inputs["Scale"].default_value = 1.1
    n.put(skin.inputs["Base Color"], n.mix(noise.outputs[0], (.03, .045, .02, 1), (.14, .16, .06, 1)))
    n.put(skin.inputs["Emission Color"], (1, .62, .22, 1))
    n.put(skin.inputs["Emission Strength"], n.math("MULTIPLY", n.step(noise.outputs[0], .4, .7), .10))
    n.put(output.inputs[0], hazed(n, skin.outputs[0]))
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1)
    crown = bpy.context.object
    crown.data.materials.append(made)
    lump = bpy.data.textures.new("Lumps", "CLOUDS")
    lump.noise_scale = .55
    change = crown.modifiers.new("Lumps", "DISPLACE")
    change.texture, change.strength = lump, .7
    step = BLOCK + STREET
    for column in range(-5, 6):
        for row in range(-3, 6):
            for i in range(7):
                for x, y in ((column * step + 8.2, row * step + 12 + i * 11.2), (column * step - 8.2, row * step + 12 + i * 11.2)):
                    if rng.random() < .35 or abs(y - RIVER(x)) < RIVER_HALF + 6:
                        continue
                    copy = bpy.data.objects.new("Tree", crown.data)
                    change = copy.modifiers.new("Lumps", "DISPLACE")
                    change.texture, change.strength = lump, .7
                    size = rng.uniform(2.2, 3.6)
                    copy.location, copy.scale, copy.rotation_euler.z = (x, y, 4.6), (size, size, size * 1.1), rng.random() * 6
                    bpy.context.scene.collection.objects.link(copy)
    crown.hide_render = True


def river():
    xs = range(-3000, 3001, 60)
    points = [(x, RIVER(x) + side * RIVER_HALF, .4) for x in xs for side in (-1, 1)]
    mesh = bpy.data.meshes.new("River")
    mesh.from_pydata(points, [], [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(len(xs) - 1)])
    mesh.materials.append(water())
    bpy.context.scene.collection.objects.link(bpy.data.objects.new("River", mesh))


def hills():
    rng = random.Random(5)
    for radius, rise, thickness in ((3400, 190, 1900), (2900, 110, 1700)):
        waves = [(n, rng.uniform(0, math.tau), 1 / n ** .9) for n in (3, 5, 8, 13, 21, 34)]
        ring = [math.tau * i / 360 for i in range(361)]
        height = [rise * max(.12, .5 + .5 * sum(math.sin(n * a + p) * w for n, p, w in waves)) for a in ring]
        points = [(math.cos(a) * radius, math.sin(a) * radius, z) for a, top in zip(ring, height) for z in (-20, top)]
        mesh = bpy.data.meshes.new("Hills")
        mesh.from_pydata(points, [], [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(360)])
        mesh.materials.append(plain("Hills", (.03, .035, .05), thickness=thickness))
        bpy.context.scene.collection.objects.link(bpy.data.objects.new("Hills", mesh))


def sky(path):
    """The gradient of sky_color with the clouds of the Poly Haven sky laid over it."""
    world = bpy.context.scene.world = bpy.data.worlds.new("Dusk")
    world.use_nodes = True
    world.node_tree.nodes.clear()
    n = Nodes(world.node_tree)
    output, light, place, turn, clouds = n.new("OutputWorld"), n.new("Background"), n.new("TexCoord"), n.new("Mapping"), n.new("TexEnvironment")
    clouds.image = bpy.data.images.load(str(path))
    n.put(turn.inputs[0], place.outputs["Generated"])
    turn.inputs["Rotation"].default_value = (0, 0, math.radians(118))
    n.put(clouds.inputs[0], turn.outputs[0])
    grey = n.new("RGBToBW")
    n.put(grey.inputs[0], clouds.outputs[0])
    split = n.new("SeparateXYZ")
    n.put(split.inputs[0], place.outputs["Generated"])
    base = sky_color(n, place.outputs["Generated"])
    cover = n.math("MULTIPLY", n.step(grey.outputs[0], .22, .50), n.step(split.outputs[2], .03, .16))
    # Clouds hold the last warm light on their undersides and stay darker than the air near the glow.
    lit = n.mix(1, base, (1.9, 1.25, 1.12, 1), "MULTIPLY")
    n.put(light.inputs[0], n.mix(n.math("MULTIPLY", cover, .95), base, lit))
    n.put(output.inputs[0], light.outputs[0])


def shoot(out, width, samples):
    scene = bpy.context.scene
    settings = bpy.context.preferences.addons["cycles"].preferences
    settings.compute_device_type = "METAL"
    settings.refresh_devices()
    for device in settings.devices:
        device.use = device.type == "METAL"
    scene.render.engine, scene.cycles.device = "CYCLES", "GPU"
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = samples, True, 3
    scene.cycles.sample_clamp_indirect = 3
    data = bpy.data.cameras.new("Office")
    data.type, data.panorama_type = "PANO", "EQUIRECTANGULAR"
    half = math.radians(LEFT - RIGHT) / 2
    data.longitude_min, data.longitude_max = -half, half
    data.latitude_min, data.latitude_max = math.radians(LOW), math.radians(HIGH)
    data.clip_end = 8000
    camera = bpy.data.objects.new("Office", data)
    camera.location = (0, 0, EYE)
    camera.rotation_euler = (math.pi / 2, 0, math.radians((LEFT + RIGHT) / 2))
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = width, round(width * (HIGH - LOW) / (LEFT - RIGHT))
    scene.render.image_settings.file_format, scene.render.image_settings.color_depth = "OPEN_EXR", "32"
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(out))
    pixels = np.zeros(image.size[0] * image.size[1] * image.channels, np.float32)
    image.pixels.foreach_get(pixels)
    np.save(f"{out}.npy", pixels.reshape(image.size[1], image.size[0], image.channels)[::-1, :, :3])


def main():
    source, out, *rest = sys.argv[sys.argv.index("--") + 1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = random.Random(41)
    blocks, tops, lamps, cars = city(rng)
    for x in BRIDGES:
        bridge(blocks, lamps, cars, x, rng)
    blocks.build("City", facade())
    sprinkle("Street lamps", lamps, (.55, .55, .35), plain("Lamp", (1, .55, .22), 9))
    sprinkle("White cars", cars[0], (1.5, .5, .4), plain("Head", (1, .88, .7), 7))
    sprinkle("Red cars", cars[1], (1.5, .4, .35), plain("Tail", (1, .05, .02), 4))
    sprinkle("Warning lights", tops, (.95, .95, .95), plain("Warning", (1, .03, .02), 6))
    ground()
    trees(rng)
    river()
    hills()
    sky(Path(source))
    print(f"[city] {len(blocks.faces)} faces")
    shoot(Path(out), int(rest[0]) if rest else 3072, int(rest[1]) if len(rest) > 1 else 256)


main()
