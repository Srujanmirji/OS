"""The Contact room's own pictures: record sleeves, lit dials, the rug and foam. Everything is generated here.

    python3 contact_textures.py      (system Python with numpy and Pillow)
"""
import math
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[4] / "art/exports/rooms/contact"
SLEEVES = ("#1f2a33", "#7c2f22", "#c9b58c", "#23221f", "#a8642c", "#46583f", "#d8cfbd", "#2f4a5c", "#5b2b34", "#8b8576", "#b98f3e", "#31302e", "#5f7480")


def rgb(color):
    return tuple(int(color[i:i + 2], 16) for i in (1, 3, 5))


def shade(color, by):
    return tuple(max(0, min(255, round(v * by))) for v in rgb(color))


def save(name, picture, quality=80):
    picture.convert("RGB").save(OUT / f"{name}.webp", quality=quality, method=6)
    print(f"{name:16}{picture.width}x{picture.height} {(OUT / f'{name}.webp').stat().st_size / 1024:.0f} KB")


def grain(picture, amount, seed):
    pixels = np.asarray(picture.convert("RGB"), dtype=float)
    noise = np.random.default_rng(seed).normal(0, amount, pixels.shape[:2])
    return Image.fromarray(np.clip(pixels + noise[..., None], 0, 255).astype(np.uint8))


# ---- sleeves: two rows of spines (0.8 m by 0.315 m each) over four covers ----

def spines(draw, top, height, width, rng):
    x = 0
    while x < width:
        thick, color, light = rng.choice((4, 5, 5, 6, 7, 9)), rng.choice(SLEEVES), rng.uniform(.75, 1.15)
        lower = top + rng.choice((0, 0, 1, 2))
        draw.rectangle((x, lower, x + thick - 1, top + height), fill=shade(color, light))
        draw.line((x + thick - 1, top, x + thick - 1, top + height), fill=(16, 14, 13))
        if thick > 4:
            # Marks where a title would be. They are strokes, not letters.
            ink = (214, 204, 182) if sum(rgb(color)) < 330 else (52, 44, 38)
            y = top + rng.randint(8, 22)
            for _ in range(rng.randint(1, 3)):
                run = rng.randint(8, 30)
                draw.line((x + thick // 2, y, x + thick // 2, min(top + height - 6, y + run)), fill=ink)
                y += run + rng.randint(4, 12)
        x += thick


def covers(draw, top, size):
    def field(index, color):
        x = index * size
        draw.rectangle((x, top, x + size, top + size), fill=rgb(color))
        return x + size / 2, top + size / 2

    x, y = field(0, "#d6c7a6")
    for radius, color in ((92, "#a5532a"), (68, "#d6c7a6"), (50, "#2b3a44"), (26, "#d6c7a6")):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=rgb(color))
    x, y = field(1, "#26333b")
    for i in range(9):
        draw.rectangle((size + 28, top + 34 + i * 22, size + 28 + 40 + abs(math.sin(i * 1.3)) * 150, top + 44 + i * 22), fill=rgb("#c8a765" if i % 3 else "#9c4a2c"))
    x, y = field(2, "#7f8b84")
    draw.polygon((2 * size, top + size, 2 * size, top + 150, 2 * size + 110, top + 96, 3 * size, top + 176, 3 * size, top + size), fill=rgb("#33413f"))
    draw.ellipse((x + 18, top + 40, x + 74, top + 96), fill=rgb("#e0cfa4"))
    x, y = field(3, "#8f3b2a")
    draw.pieslice((x - 90, y - 90, x + 90, y + 90), 200, 20, fill=rgb("#dcc9a0"))
    draw.pieslice((x - 90, y - 90, x + 90, y + 90), 20, 200, fill=rgb("#241f1d"))


def sleeves():
    picture = Image.new("RGB", (1024, 512))
    draw, rng = ImageDraw.Draw(picture), random.Random(8)
    for row in range(2):
        spines(draw, row * 128, 127, 1024, rng)
    covers(draw, 256, 256)
    # Handling wears a pale ring and pale edges into card.
    wear = Image.new("L", picture.size)
    ring = ImageDraw.Draw(wear)
    for i in range(4):
        ring.ellipse((i * 256 + 14, 270, i * 256 + 242, 498), outline=60, width=3)
        ring.rectangle((i * 256, 256, i * 256 + 255, 511), outline=120, width=3)
    picture.paste((222, 214, 198), mask=wear.filter(ImageFilter.GaussianBlur(1.6)))
    save("contact-sleeves", grain(picture, 4, 3), 70)


# ---- dials: what glows on the equipment. No words, and only tick marks for numbers ----

def meter(draw, x, y, w, h, turn):
    draw.rectangle((x, y, x + w, y + h), fill=(244, 206, 138))
    cx, cy, r = x + w / 2, y + h * 1.02, h * .74
    for i in range(21):
        a = math.radians(-48 + 96 * i / 20)
        long = .15 if i % 5 == 0 else .08
        draw.line((cx + math.sin(a) * r, cy - math.cos(a) * r, cx + math.sin(a) * r * (1 + long), cy - math.cos(a) * r * (1 + long)),
                  fill=(150, 34, 18) if i > 15 else (44, 32, 22), width=2)
    draw.arc((cx - r, cy - r, cx + r, cy + r), 222, 291, fill=(44, 32, 22), width=2)
    draw.arc((cx - r, cy - r, cx + r, cy + r), 291, 318, fill=(150, 34, 18), width=5)
    a = math.radians(turn)
    draw.line((cx, cy, cx + math.sin(a) * r * 1.05, cy - math.cos(a) * r * 1.05), fill=(24, 18, 14), width=3)


def dials():
    size = 512
    picture = Image.new("RGB", (size, size), (7, 8, 10))
    draw, rng = ImageDraw.Draw(picture), random.Random(5)
    meter(draw, 4, 4, 180, 118, -14)
    meter(draw, 196, 4, 180, 118, 9)
    # Level ladders, 24 of them, for faceplates and the mixer's bridge.
    for i in range(24):
        level = 4 + int(9 * abs(math.sin(i * 1.7 + .4)))
        for k in range(14):
            color = (232, 78, 34) if k > 11 else (236, 176, 62) if k > 8 else (96, 190, 108)
            y = 246 - k * 8
            draw.rectangle((4 + i * 15.6, y - 5, 4 + i * 15.6 + 10, y), fill=color if k < level else tuple(v // 9 for v in color))
    # Status lamps in a row.
    for i in range(8):
        color = ((102, 200, 116), (238, 170, 60), (102, 200, 116), (70, 74, 78))[i % 4]
        draw.ellipse((394 + i % 4 * 28, 20 + i // 4 * 40, 408 + i % 4 * 28, 34 + i // 4 * 40), fill=color)
    # An editing timeline: tracks of sound with a playhead.
    draw.rectangle((0, 256, 512, 512), fill=(20, 24, 30))
    draw.rectangle((0, 256, 512, 272), fill=(33, 39, 47))
    for track, color in enumerate(("#d98b45", "#7f9fb0", "#c9b78e", "#8c6f9c")):
        y0 = 282 + track * 56
        draw.rectangle((0, y0, 44, y0 + 48), fill=(40, 47, 56))
        draw.rectangle((10, y0 + 12, 34, y0 + 16), fill=(120, 130, 138))
        x = 50 + rng.randint(0, 40)
        while x < 505:
            run = min(505, x + rng.randint(60, 190))
            draw.rectangle((x, y0, run, y0 + 48), fill=shade(color, .34))
            for at in range(x + 2, run - 1, 2):
                tall = 21 * abs(math.sin(at * .043 + track) * math.sin(at * .31 + track * 2)) * rng.uniform(.5, 1) + 1
                draw.line((at, y0 + 24 - tall, at, y0 + 24 + tall), fill=rgb(color))
            x = run + rng.randint(8, 40)
    draw.line((302, 262, 302, 512), fill=(255, 240, 214), width=2)
    save("contact-dials", picture, 84)


# ---- rug: oat wool with charcoal and rust bands at the ends ----

def rug():
    wide, tall = 512, 768
    y, x = np.mgrid[0:tall, 0:wide].astype(float)
    oat, charcoal, rust = (np.array(rgb(c), float) for c in ("#7c7466", "#3c3936", "#66463a"))
    base = np.empty((tall, wide, 3))
    base[:] = oat
    span = np.minimum(y, tall - 1 - y)
    step = np.floor(np.abs((x % 64) - 32) / 8) * 4
    for low, high, color, stepped in ((0, 22, charcoal, 0), (30, 34, charcoal, 0), (44, 84, charcoal, 0), (54, 62, rust, 1), (94, 98, charcoal, 0), (118, 121, rust, 0)):
        edge = step * stepped
        base[(span >= low + edge) & (span < high + edge)] = color
    rng = np.random.default_rng(12)
    weave = 1 + .09 * np.sin(y * math.pi / 1.5) + .05 * np.sin(x * math.pi / 2)
    # Hand-dyed yarn: every few rows are a little darker or lighter, some only part of the way across.
    yarn = np.repeat(rng.normal(1, .025, (tall // 2, 1)), 2, 0) * np.repeat(rng.normal(1, .09, (tall, wide // 4)), 4, 1)
    dye = np.asarray(Image.fromarray((rng.random((64, 3)) * 255).astype(np.uint8)).resize((wide, tall), Image.BICUBIC), float) / 255
    blotch = np.asarray(Image.fromarray((rng.random((12, 8)) * 255).astype(np.uint8)).resize((wide, tall), Image.BICUBIC), float) / 255
    result = base * (weave * yarn * (1 + (dye - .5) * .07) * (1 + (blotch - .5) * .2))[..., None]
    save("contact-rug", Image.fromarray(np.clip(result, 0, 255).astype(np.uint8)), 58)


# ---- foam: open cells about 2 mm across, 0.16 m to the tile ----

def foam():
    size = 256
    rng = np.random.default_rng(31)
    y, x = np.mgrid[0:size, 0:size].astype(float)
    near = np.full((size, size), 1e9)
    # Distance to the nearest of many pores, wrapped so that the tile repeats.
    grid = 56
    for i in range(grid):
        for j in range(grid):
            px, py = ((i + rng.random()) * size / grid, (j + rng.random()) * size / grid)
            reach = 9
            xs = (np.arange(int(px) - reach, int(px) + reach + 1)) % size
            ys = (np.arange(int(py) - reach, int(py) + reach + 1)) % size
            dx = (xs - px + size / 2) % size - size / 2
            dy = (ys - py + size / 2) % size - size / 2
            patch = np.hypot(dx[None, :], dy[:, None]) * rng.uniform(.8, 1.35)
            near[np.ix_(ys, xs)] = np.minimum(near[np.ix_(ys, xs)], patch)
    height = np.clip(near / 3.2, 0, 1) ** .8
    spread = np.fft.ifft2(np.fft.fft2(rng.normal(0, 1, (size, size))) * np.exp(-(np.hypot(*np.meshgrid(np.fft.fftfreq(size), np.fft.fftfreq(size))) * 34) ** 2)).real
    tone = 176 + 62 * height + 16 * spread / np.abs(spread).max()
    save("contact-foam", Image.fromarray(np.clip(np.repeat(tone[..., None], 3, 2), 0, 255).astype(np.uint8)), 60)
    dx = np.roll(height, -1, 1) - np.roll(height, 1, 1)
    dy = np.roll(height, -1, 0) - np.roll(height, 1, 0)
    normal = np.dstack((-dx, dy, np.full_like(dx, 1.6)))
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    save("contact-foam-n", Image.fromarray(np.round(normal * 127.5 + 127.5).astype(np.uint8)), 60)


OUT.mkdir(parents=True, exist_ok=True)
sleeves()
dials()
rug()
foam()
