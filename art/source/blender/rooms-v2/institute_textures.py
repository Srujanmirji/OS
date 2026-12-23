"""Generate the Institute's own texture: an old Persian-style carpet, wool, worn along the aisle.

    python3 institute_textures.py      (system Python with numpy and Pillow; no downloads)
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[4] / "art/exports/rooms/institute/institute-rug-d.webp"
WIDTH, HEIGHT = 240, 384  # Knots. The carpet is 2.1 x 3.36 m, so a knot is about 9 mm.
MADDER, INDIGO, IVORY, GOLD, OLIVE, DARK = ((104, 48, 38), (38, 46, 60), (168, 150, 120), (138, 104, 62), (84, 84, 62), (40, 28, 26))


def noise(shape, beta, seed, stretch=(1, 1)):
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(shape[0])[:, None] * shape[0] * stretch[1]
    fx = np.fft.fftfreq(shape[1])[None] * shape[1] * stretch[0]
    radius = np.hypot(fx, fy)
    radius[0, 0] = np.inf
    field = np.fft.ifft2(np.fft.fft2(rng.standard_normal(shape)) * radius ** (-beta / 2)).real
    low, high = np.percentile(field, (1, 99))
    return np.clip((field - low) / (high - low), 0, 1)


def flower(picture, u, v, petals, size, outer, inner, heart):
    """Rosettes wherever (u, v) is near zero: petals, a ring and a heart."""
    reach, turn = np.hypot(u, v), np.arctan2(v, u)
    edge = size * (.78 + .22 * np.cos(turn * petals))
    for mask, color in ((reach < edge + 1.1, DARK), (reach < edge, outer), (reach < size * .56, inner), (reach < size * .25, heart)):
        picture[mask] = color


def vines(picture, x, y, period, stem_color, leaf_color):
    """Scrolling stems with leaves on both sides, the filling of the field."""
    column = (x + period / 2) % period - period / 2
    for shift, sign in ((0, 1), (.5, -1)):
        stem = np.sin((y / period + shift) * math.tau) * period * .34 * sign
        picture[np.abs(column - stem) < .8] = stem_color
        picture[(np.abs((y / period * 6) % 1 - .5) < .30) & (np.abs(np.abs(column - stem) - 3.2) < 1.5)] = leaf_color


def field(x, y):
    """The middle: a pointed medallion in a madder ground, quarter medallions in the corners."""
    picture = np.empty((HEIGHT, WIDTH, 3))
    picture[:] = MADDER
    ax, ay = np.abs(x), np.abs(y)
    vines(picture, x, y, 34, OLIVE, GOLD)
    flower(picture, (ax + 17) % 34 - 17, (ay + 21) % 42 - 21, 6, 6.2, IVORY, INDIGO, GOLD)
    turn, reach = np.arctan2(ay, ax * 1.55), np.hypot(ax * 1.55, ay)
    lobes = 1 + .075 * np.abs(np.sin(turn * 6)) + .16 * np.maximum(0, np.sin(turn)) ** 6
    for size, color in ((104, DARK), (101, GOLD), (97, INDIGO)):
        picture[reach < size * lobes] = color
    layer = picture.copy()
    vines(layer, x, y, 26, OLIVE, MADDER)
    flower(layer, (ax + 13) % 26 - 13, (ay + 15) % 30 - 15, 5, 4.6, GOLD, MADDER, IVORY)
    picture = np.where((reach < 92 * lobes)[..., None], layer, picture)
    for size, color in ((52, DARK), (50, IVORY), (46, MADDER), (30, DARK), (28, GOLD), (25, INDIGO)):
        picture[reach < size * lobes] = color
    flower(picture, x, y, 8, 17, IVORY, MADDER, GOLD)
    return corners(picture, ax, ay)


def corners(picture, ax, ay):
    cx, cy = WIDTH / 2 - 40 - ax, HEIGHT / 2 - 40 - ay
    reach = np.hypot(cx * 1.3, cy)
    scallop = 1 + .06 * np.abs(np.sin(np.arctan2(cy, cx) * 8))
    for size, color in ((74, DARK), (72, GOLD), (69, INDIGO)):
        picture[reach < size * scallop] = color
    layer = picture.copy()
    flower(layer, (ax + 9) % 24 - 12, (ay + 5) % 26 - 13, 5, 4.6, GOLD, MADDER, IVORY)
    return np.where((reach < 62)[..., None], layer, picture)


def borders(picture, x, y):
    ax, ay = WIDTH / 2 - np.abs(x), HEIGHT / 2 - np.abs(y)
    edge, along = np.minimum(ax, ay), np.where(ax < ay, np.abs(y), np.abs(x))
    lines = ((0, 4, DARK), (4, 6, GOLD), (6, 12, INDIGO), (12, 14, GOLD), (14, 32, INDIGO), (32, 34, GOLD), (34, 39, MADDER), (39, 40, IVORY))
    for near, far, color in lines:
        picture[(edge >= near) & (edge < far)] = color
    picture[(np.abs(edge - 9) < 1.8) & ((along % 8) < 4)] = IVORY
    layer = picture.copy()
    layer[np.abs(edge - 23 - np.sin(along / 24 * math.tau) * 5) < .9] = OLIVE
    flower(layer, (along + 6) % 24 - 12, edge - 23, 6, 6.8, MADDER, IVORY, GOLD)
    layer[(np.abs((along + 18) % 24 - 12) < 2.4) & (np.abs(edge - 23) < 3.6)] = GOLD
    picture = np.where(((edge >= 14) & (edge < 32))[..., None], layer, picture)
    picture[(np.abs(edge - 36.5) < 1) & ((along % 6) < 3)] = GOLD
    return picture


def wear(knots):
    """Dye that ran out part way, traffic down the middle, and every knot a little different."""
    shape = knots.shape[:2]
    abrash, blotch = noise(shape, 1.4, 1, (.04, 1)), noise(shape, 2.0, 2)
    path = np.exp(-((np.arange(shape[1]) / shape[1] - .5) / .28) ** 2)[None] * noise(shape, 1.7, 3)
    faded = np.clip(path * .62 + (blotch - .6).clip(0) * .7, 0, .62)[..., None]
    worn = knots * (1 - faded) + np.array((112, 98, 82)) * faded
    speck = np.random.default_rng(4).uniform(.84, 1.12, shape)[..., None]
    return worn * (.80 + abrash * .28)[..., None] * speck


def main():
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH].astype(float)
    x, y = x - (WIDTH - 1) / 2, y - (HEIGHT - 1) / 2
    knots = wear(borders(field(x, y), x, y))
    picture = Image.fromarray(np.clip(knots, 0, 255).astype(np.uint8)).resize((640, 1024), Image.BICUBIC)
    pile = noise((1024, 640), .3, 5)[..., None]
    picture = Image.fromarray(np.clip(np.asarray(picture, float) * (.84 + pile * .32), 0, 255).astype(np.uint8))
    picture.save(OUT, quality=58, method=6)
    print(f"{OUT.name}: {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
