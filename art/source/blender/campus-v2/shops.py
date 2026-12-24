"""Sixteen painted shopfronts for the city atlas, used by ground_textures.py.

Each picture stands for 5.4 m of street and 5.2 m of height: fascia lettering, glazing and a lit interior.
Every trade is a generic word, so no real business is named.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SIZE = 768
# The site's own typeface, under the SIL Open Font License.
FONT = Path(__file__).resolve().parents[4] / "src/app/fonts/archivo.woff2"
TOP, FOOT, BACK, FLOOR = 0.35, 0.945, 0.76, 0.80  # glazing, then the back of the room, as shares of the height
WARM, SOFT, COOL = (255, 196, 128), (255, 220, 176), (214, 228, 255)
WOOD, DARK, CREAM = (104, 66, 38), (34, 28, 26), (226, 208, 178)
BOOKS = ((150, 58, 44), (52, 84, 110), (214, 196, 160), (92, 110, 66), (196, 142, 62), (60, 50, 60))
BREAD = ((206, 142, 74), (178, 108, 50), (226, 176, 108))
FRUIT = ((206, 62, 40), (232, 146, 44), (98, 140, 52), (222, 196, 70), (120, 48, 84))
JARS = ((206, 212, 214), (92, 142, 162), (226, 120, 70), (240, 236, 226))
CLOTH = ((44, 52, 74), (120, 108, 94), (160, 74, 54), (208, 200, 186), (60, 74, 62))

# word, light, wall, what stands inside
SHOPS = (
    ("Bookshop", WARM, (120, 84, 56), "shelves", BOOKS), ("Café", WARM, (98, 60, 42), "counter", BREAD),
    ("Bakery", SOFT, (164, 120, 78), "loaves", BREAD), ("Florist", SOFT, (92, 104, 84), "flowers", FRUIT),
    ("Grocer", SOFT, (128, 118, 92), "crates", FRUIT), ("Records", WARM, (86, 52, 58), "records", BOOKS),
    ("Pharmacy", COOL, (150, 168, 172), "shelves", JARS), ("Tailor", WARM, (92, 80, 74), "clothes", CLOTH),
    ("Noodles", WARM, (112, 44, 34), "counter", FRUIT), ("Gallery", COOL, (176, 174, 170), "pictures", CLOTH),
    ("Cycles", COOL, (104, 112, 118), "wheels", CLOTH), ("Laundry", COOL, (142, 158, 170), "drums", JARS),
    ("Barber", SOFT, (112, 92, 78), "mirrors", JARS), ("Tea house", WARM, (82, 88, 62), "loaves", JARS),
    ("Hardware", None, None, None, None), ("Printer", None, None, None, None),
)


def tone(color, level):
    return tuple(int(min(255, max(0, c * level))) for c in color)


class Front:
    """Draws in shares of the picture, so the layout reads as metres / 5.4 across and / 5.2 down."""

    def __init__(self, color):
        self.image = Image.new("RGB", (SIZE, SIZE), color)
        self.draw = ImageDraw.Draw(self.image)

    def box(self, x0, y0, x1, y1, color):
        if x1 > x0 and y1 > y0:
            self.draw.rectangle([x0 * SIZE, y0 * SIZE, x1 * SIZE - 1, y1 * SIZE - 1], fill=color)

    def disc(self, x, y, radius, color, width=0):
        area = [(x - radius) * SIZE, (y - radius) * SIZE, (x + radius) * SIZE, (y + radius) * SIZE]
        self.draw.ellipse(area, fill=None if width else color, outline=color, width=width)

    def shape(self, points, color):
        self.draw.polygon([(x * SIZE, y * SIZE) for x, y in points], fill=color)


def goods(front, rng, x0, x1, rows, top, pitch, palette, dim):
    """Shelves of small things. `dim` fades them into the back of the room."""
    for row in range(rows):
        floor = top + pitch * (row + 1)
        x = x0 + 0.006
        while x < x1 - 0.012:
            wide, tall = rng.uniform(0.006, 0.018), pitch * rng.uniform(0.5, 0.80)
            if rng.random() > 0.10:
                front.box(x, floor - tall, x + wide * 0.86, floor, tone(palette[rng.integers(len(palette))], dim * rng.uniform(0.6, 1.0)))
            x += wide
        front.box(x0, floor, x1, floor + 0.007, tone(WOOD, dim * 0.9))


def person(front, x, foot, tall, color):
    """A figure seen against the light."""
    at = lambda side, up: (x + side * tall, foot - up * tall)
    front.draw.ellipse([v * SIZE for v in (*at(-0.050, 1.0), *at(0.050, 0.865))], fill=color)
    front.box(*at(-0.03, 0.88), *at(0.03, 0.80), color)
    front.shape([at(-0.05, 0.83), at(0.05, 0.83), at(0.125, 0.78), at(0.145, 0.46), at(0.115, 0.44), at(0.095, 0.64), at(0.09, 0.46),
                 at(-0.09, 0.46), at(-0.095, 0.64), at(-0.115, 0.44), at(-0.145, 0.46), at(-0.125, 0.78)], color)
    for side in (-1, 1):
        front.shape([at(side * 0.09, 0.47), at(0, 0.47), at(side * 0.015, 0.0), at(side * 0.075, 0.0)], color)


def interior(front, rng, light, wall, kind, palette):
    """One-point perspective room: ceiling, side walls, back wall and floor, then the stock."""
    left, right, head = 0.17, 0.83, 0.43
    front.box(0.05, TOP, 0.95, FOOT, tone(wall, 0.40))
    front.shape([(0.05, TOP), (0.95, TOP), (right, head), (left, head)], tone(wall, 0.34))
    front.shape([(0.05, FOOT), (0.95, FOOT), (right, BACK), (left, BACK)], tone((120, 88, 62), 0.42))
    for band in range(22):  # the back wall falls off below the lamps
        y = head + (BACK - head) * band / 22
        front.box(left, y, right, y + (BACK - head) / 22 + 0.002, tone(wall, 0.92 - 0.42 * band / 22))
    if kind == "shelves":
        goods(front, rng, left + 0.01, right - 0.01, 6, head + 0.015, 0.052, palette, 0.95)
        front.box(0.36, 0.70, 0.64, 0.86, tone(WOOD, 0.62))
        goods(front, rng, 0.37, 0.63, 1, 0.655, 0.045, palette, 1.05)
    elif kind in ("counter", "loaves"):
        for board in range(3):
            front.box(0.24 + board * 0.18, 0.455, 0.39 + board * 0.18, 0.535, (30, 28, 28))
            for line in range(4):
                front.box(0.252 + board * 0.18, 0.468 + line * 0.015, 0.252 + board * 0.18 + rng.uniform(0.05, 0.12), 0.473 + line * 0.015, tone(CREAM, 0.62))
        goods(front, rng, left + 0.02, right - 0.02, 2 if kind == "counter" else 3, 0.548, 0.05, palette, 0.85)
        front.box(0.20, 0.72, 0.74, 0.87, tone(WOOD, 0.72))
        front.box(0.19, 0.712, 0.75, 0.724, tone(CREAM, 0.82))
        if kind == "loaves":
            for index in range(13):
                front.disc(0.225 + index * 0.040, 0.705, 0.014, tone(palette[index % len(palette)], 0.95))
        else:
            for x in (0.27, 0.40, 0.53, 0.66):
                front.box(x - 0.003, 0.815, x + 0.003, 0.92, DARK)
                front.box(x - 0.026, 0.803, x + 0.026, 0.816, tone(WOOD, 0.95))
    elif kind in ("flowers", "crates"):
        for row, (y, scale) in enumerate(((0.70, 0.8), (0.79, 1.0), (0.885, 1.2))):
            for index in range(8):
                x, color = 0.14 + index * 0.092 + row % 2 * 0.03, palette[rng.integers(len(palette))]
                if kind == "crates":
                    front.box(x - 0.040, y, x + 0.040, y + 0.045 * scale, tone(WOOD, 0.95))
                for _ in range(22):
                    spread, lift = (0.036, 0.020) if kind == "crates" else (0.040, 0.075)
                    px, py = x + rng.uniform(-spread, spread), y - rng.uniform(0, lift) * scale
                    leaf = kind == "flowers" and rng.random() < 0.45
                    front.disc(px, py, 0.0095 * scale, tone((70, 104, 52) if leaf else color, rng.uniform(0.55, 1.0)))
                if kind == "flowers":
                    front.shape([(x - 0.026, y), (x + 0.026, y), (x + 0.019, y + 0.05 * scale), (x - 0.019, y + 0.05 * scale)], tone((120, 126, 130), 0.7))
    elif kind == "records":
        for row in range(3):
            for index in range(9):
                x, y = 0.20 + index * 0.068, 0.455 + row * 0.072
                front.box(x, y, x + 0.056, y + 0.058, tone(palette[rng.integers(len(palette))], rng.uniform(0.6, 1.0)))
                front.disc(x + 0.028, y + 0.029, 0.013, tone(palette[rng.integers(len(palette))], 0.9))
        for x in (0.16, 0.40, 0.64):
            front.box(x, 0.755, x + 0.20, 0.87, tone(WOOD, 0.80))
            goods(front, rng, x + 0.004, x + 0.196, 1, 0.712, 0.044, palette, 0.9)
    elif kind == "clothes":
        for x0, x1, y in ((0.18, 0.46, 0.50), (0.54, 0.82, 0.50)):
            front.box(x0, y, x1, y + 0.005, tone(CREAM, 0.7))
            x = x0 + 0.01
            while x < x1 - 0.02:
                front.box(x, y + 0.012, x + 0.017, y + rng.uniform(0.13, 0.19), tone(palette[rng.integers(len(palette))], rng.uniform(0.5, 0.95)))
                x += 0.021
        for x in (0.24, 0.50, 0.76):
            person(front, x, 0.90, 0.36, tone(palette[rng.integers(len(palette))], 0.8))
    elif kind == "pictures":
        for x, wide in ((0.21, 0.15), (0.41, 0.19), (0.65, 0.14)):
            front.box(x - 0.006, 0.476, x + wide + 0.006, 0.654, (30, 30, 32))
            front.box(x, 0.482, x + wide, 0.648, CREAM)
            for _ in range(7):
                a, b = x + rng.uniform(0.02, wide - 0.06), rng.uniform(0.50, 0.60)
                front.box(a, b, a + rng.uniform(0.02, 0.04), b + rng.uniform(0.015, 0.04), tone(((190, 78, 44), (48, 80, 112), (214, 168, 74))[rng.integers(3)], 0.95))
    elif kind == "wheels":
        for x, y, radius in ((0.26, 0.53, 0.050), (0.40, 0.53, 0.050), (0.60, 0.53, 0.050), (0.74, 0.53, 0.050), (0.24, 0.835, 0.075), (0.44, 0.835, 0.075), (0.60, 0.835, 0.075), (0.80, 0.835, 0.075)):
            front.disc(x, y, radius, (24, 24, 26), 6)
        for x in (0.24, 0.60):
            frame = [(x, 0.835), (x + 0.07, 0.72), (x + 0.16, 0.72), (x + 0.20, 0.835)]
            front.draw.line([(a * SIZE, b * SIZE) for a, b in [*frame[:3], (x + 0.09, 0.835), frame[1]]], fill=(196, 74, 40), width=8)
            front.draw.line([(a * SIZE, b * SIZE) for a, b in (frame[2], frame[3])], fill=(196, 74, 40), width=8)
    elif kind == "drums":
        for row in range(2):
            for index in range(6):
                x, y = 0.195 + index * 0.105, 0.50 + row * 0.13
                front.box(x, y, x + 0.095, y + 0.122, (206, 212, 216))
                front.disc(x + 0.0475, y + 0.068, 0.034, (120, 130, 138))
                front.disc(x + 0.0475, y + 0.068, 0.026, tone(((60, 84, 110), (150, 70, 60), (190, 180, 160))[rng.integers(3)], 0.8))
        front.box(0.24, 0.825, 0.76, 0.85, tone(WOOD, 1.0))
    elif kind == "mirrors":
        for x in (0.22, 0.43, 0.64):
            front.box(x - 0.005, 0.475, x + 0.145, 0.665, tone(WOOD, 0.7))
            front.box(x, 0.48, x + 0.14, 0.66, (186, 196, 200))
            front.box(x - 0.005, 0.69, x + 0.145, 0.705, tone(WOOD, 1.0))
            front.box(x + 0.035, 0.735, x + 0.105, 0.85, (92, 36, 30))
            front.box(x + 0.02, 0.83, x + 0.12, 0.865, (112, 44, 36))
            front.box(x + 0.062, 0.865, x + 0.078, 0.91, (150, 150, 152))
    for x in (0.26, 0.42, 0.58, 0.74):
        front.box(x - 0.0015, TOP, x + 0.0015, 0.425, DARK)
        front.shape([(x - 0.022, 0.437), (x + 0.022, 0.437), (x + 0.008, 0.42), (x - 0.008, 0.42)], DARK)
        front.box(x - 0.018, 0.437, x + 0.018, 0.443, tone(light, 1.2))
    for _ in range(rng.integers(1, 3)):
        person(front, rng.uniform(0.18, 0.80), rng.uniform(0.90, 0.93), rng.uniform(0.33, 0.37), tone(((46, 40, 44), (62, 54, 50), (40, 48, 60))[rng.integers(3)], 0.8))


def picture(index, rng):
    """(paint, light) of one shop as float arrays, 0 to 1."""
    word, light, wall, kind, palette = SHOPS[index]
    paint, glow = Front((44, 45, 50)), Front((0, 0, 0))
    paint.box(0, 0.32, 1, 0.335, (30, 30, 34))
    paint.box(0, FOOT + 0.01, 1, 1, (26, 27, 30))
    if light:
        paint.box(0.05, TOP, 0.95, FOOT, (18, 16, 15))
        interior(glow, rng, light, wall, kind, palette)
        lamps = Image.new("L", (SIZE, SIZE), 0)
        spots = ImageDraw.Draw(lamps)
        for x in (0.26, 0.42, 0.58, 0.74):
            spots.ellipse([(x - 0.05) * SIZE, 0.40 * SIZE, (x + 0.05) * SIZE, 0.50 * SIZE], fill=150)
        shine = np.asarray(lamps.filter(ImageFilter.GaussianBlur(26)), dtype=float)[..., None] / 255
        room = np.asarray(glow.image, dtype=float) / 255
        tint = np.array(light, dtype=float) / 255
        lit = np.clip(room * tint * (1.40 + 1.2 * shine) + tint * shine * 0.18, 0, 1)
        glow.image = Image.fromarray((lit * 255).astype(np.uint8))
        glow.draw = ImageDraw.Draw(glow.image)
        # Frames, a glazed door on one side and a stall riser, all dark against the room.
        side = 0.05 if index % 2 else 0.73
        bars = [(0.05, TOP, 0.062, FOOT), (0.938, TOP, 0.95, FOOT), (0.05, TOP, 0.95, TOP + 0.012), (0.05, 0.452, 0.95, 0.460), (side, TOP, side + 0.012, 1), (side + 0.208, TOP, side + 0.22, 1),
                (side, 0.90, side + 0.22, 0.912), (side + (0.18 if index % 2 else 0.03), 0.66, side + (0.188 if index % 2 else 0.038), 0.76), (0.50 + (0.13 if index % 2 else -0.13), TOP, 0.508 + (0.13 if index % 2 else -0.13), FOOT),
                (0.05, FOOT - 0.045, 0.95, FOOT)]
        for bar in bars:
            glow.box(*bar, (0, 0, 0))
            paint.box(*bar, (38, 36, 36))
    else:
        for slat in range(46):
            y = TOP + (FOOT - TOP) * slat / 46
            paint.box(0.06, y, 0.94, y + 0.009, (96, 100, 108))
            paint.box(0.06, y + 0.009, 0.94, y + 0.0132, (52, 55, 60))
        cone = Image.new("L", (SIZE, SIZE), 0)
        ImageDraw.Draw(cone).polygon([(0.46 * SIZE, 0.34 * SIZE), (0.54 * SIZE, 0.34 * SIZE), (0.74 * SIZE, 0.80 * SIZE), (0.26 * SIZE, 0.80 * SIZE)], fill=70)
        soft = np.asarray(cone.filter(ImageFilter.GaussianBlur(44)), dtype=float)[..., None] / 255
        glow.image = Image.fromarray((np.clip(soft * np.array([1, 0.72, 0.44]) * np.asarray(paint.image) / 100, 0, 1) * 255).astype(np.uint8))
        glow.draw = ImageDraw.Draw(glow.image)
    # Fascia lettering, kept dimmer than the four campus signs.
    font = ImageFont.truetype(str(FONT), int(SIZE * 0.082))
    font.set_variation_by_axes([720, 112])
    letters = tone(((255, 196, 140), (226, 232, 246), (255, 224, 176))[index % 3], 0.62 if light else 0.20)
    paint.box(0.05, 0.150, 0.95, 0.270, tone(((40, 48, 46), (56, 34, 30), (32, 38, 54), (48, 44, 40))[index % 4], 1.0))
    for layer, color in ((paint, (196, 188, 176)), (glow, letters)):
        layer.draw.text((SIZE / 2, 0.209 * SIZE), word, font=font, fill=color, anchor="mm")
    return tuple(np.asarray(layer.image, dtype=float) / 255 for layer in (paint, glow))
