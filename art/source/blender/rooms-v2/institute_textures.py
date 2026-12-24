"""Generate the Institute's own textures: carpet, polished timber, worn walls, floor wax, leather and window view.

    python3 institute_textures.py POLY_HAVEN_FOLDER [name ...]      (system Python with numpy and Pillow; no downloads)
    python3 institute_textures.py POLY_HAVEN_FOLDER outlook OUT_FOLDER      (after institute_outlook.mjs)
"""
import math
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw

import textures as kit

kit.OUT = OUT = Path(__file__).resolve().parents[4] / "art/exports/rooms/institute"
TIMBER = (1.24, .62)  # Metres along and across the grain; institute_finish.py has the same.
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


def rug():
    """An old Persian-style carpet, wool, worn along the aisle."""
    y, x = np.mgrid[0:HEIGHT, 0:WIDTH].astype(float)
    x, y = x - (WIDTH - 1) / 2, y - (HEIGHT - 1) / 2
    knots = wear(borders(field(x, y), x, y))
    picture = Image.fromarray(np.clip(knots, 0, 255).astype(np.uint8)).resize((640, 1024), Image.BICUBIC)
    pile = noise((1024, 640), .3, 5)[..., None]
    picture = Image.fromarray(np.clip(np.asarray(picture, float) * (.84 + pile * .32), 0, 255).astype(np.uint8))
    picture.save(OUT / "institute-rug-d.webp", quality=58, method=6)


def wood():
    """Fumed oak for all the joinery, grain along U, tile TIMBER metres; finishes tint it to oak or walnut.

    One tile is one flat-sawn board, cut the way a board really is: every ring is a circle round a pith that lies below the
    face and drifts in depth, so the grain runs straight and close at the edges (V = 0) and opens into pointed flames in the
    middle (V = .5). institute_finish.py lays rails and stiles on the edge and panels on the middle. The fine figure is the
    CC0 walnut veneer scan. Pores are short grooves, so they are dark, rough and sunk.
    """
    size, ring = 1024, .0046
    v, u = np.mgrid[0:size, 0:size] / size
    pith = .060 + .030 * np.sin((u + .12) * math.tau) + .006 * np.sin((u * 2 + .4) * math.tau) + .0016 * np.sin((u * 7 + .7) * math.tau)
    across = (v - .5) * TIMBER[1] + (kit.noise(size, 3.4, 1, 4, 201, (2, 1)) - .5) * .020
    rings = np.hypot(across, pith) / ring + (kit.noise(size, 2.0, 4, 80, 202, (9, 1)) - .5) * 1.4
    phase = rings % 1
    year = np.random.default_rng(208).uniform(.15, 1, 200)[np.floor(rings).astype(int) % 200]
    late = kit.smooth(.10, .88, phase) * kit.smooth(1, .92, phase) * year
    pores = kit.smooth(.68, .93, kit.noise(size, .1, 60, 512, 203, (14, 1))) * (1 - late * .7)
    fibre, cloud = kit.noise(size, .7, 20, 480, 204, (16, 1)), kit.noise(size, 2.4, 1, 14, 205, (3, 1))
    ray = kit.smooth(.82, .97, kit.noise(size, 1.1, 14, 220, 209, (1.2, 2.6))) * kit.smooth(.22, .40, np.abs(v - .5))
    scan = kit.load("american_walnut_veneer_diff").mean(-1)
    tone = 1.09 - late * .17 - pores * .30 + ray * .08 + (fibre - .5) * .24 + (cloud - .5) * .20 + (scan / scan.mean() - 1) * 1.2
    pale, deep = kit.rgb("ab8f6e"), kit.rgb("8a6a4a")
    kit.save("institute-wood-d", kit.mix(pale, deep, np.clip(late * .7 + (cloud - .5) * .6 + .25, 0, 1)) * tone[..., None], 768, 60)
    height = late * .00018 - pores * .0006 + (fibre - .5) * .0004 + (scan - scan.mean()) * .0012 + cloud * .0007
    kit.save("institute-wood-n", kit.normal_map(height, TIMBER[1], 1.5), 512, 80)
    # Beeswax and hands: smooth in broad patches, dull where it has dried out or lies in a pore.
    wax, smear = kit.noise(size, 2.3, 1, 24, 206), kit.noise(size, 1.4, 6, 160, 207, (3, 1))
    kit.arm("institute-wood", np.clip(.50 + (wax - .5) * .34 + (smear - .5) * .16 + pores * .20 - late * .05, 0, 1), 1 - pores * .25, 512, 74)


def parquet():
    """Wax for the shared herringbone, tile 1.8 m: every block polished a little differently, seams dull, broad worn patches."""
    size = 512
    shared = np.asarray(Image.open(Path(__file__).resolve().parents[4] / "art/exports/rooms/textures/parquet-arm.webp").convert("RGB"), float) / 255
    blocks, worn, scratch = shared[..., 1], kit.noise(size, 2.6, 1, 9, 211), kit.noise(size, .8, 20, 250, 212, (.5, 1))
    rough = .33 + (blocks - blocks.mean()) * .55 + kit.smooth(.5, .95, worn) * .20 - kit.smooth(.5, .1, worn) * .07 + (scratch - .5) * .10
    kit.arm("institute-parquet", np.clip(rough + (1 - shared[..., 0]) * .4, 0, 1), shared[..., 0], size, 72)


def wall():
    """Distemper on the walls, floor to ceiling in one tile of 4.1 m: roller marks, a few rubs where shoulders and chair backs pass, soot under the cornice."""
    size = 1024
    up = 4.1 * (1 - (np.arange(size)[:, None] + .5) / size)
    roller, cloud = kit.noise(size, .9, 30, 420, 221, (2.4, 1)), kit.noise(size, 2.5, 1, 16, 222)
    drips, rubs = kit.noise(size, 1.2, 6, 120, 223, (1, .10)), kit.noise(size, 2.6, 2, 24, 224, (1, 2))
    height = np.exp(-((up - 1.12) / .20) ** 2)
    tone = .945 + (roller - .5) * .050 + (cloud - .5) * .115
    tone = tone - kit.smooth(2.7, 3.9, up) * .10 - kit.smooth(.62, .95, drips) * .035 * kit.smooth(1.4, 3.4, up)
    tone = tone - kit.smooth(.62, .95, rubs) * height * .07 - height * .025
    kit.save("institute-wall-d", kit.mix(kit.rgb("fbf8f2"), kit.rgb("d8c9ae"), np.clip((cloud - .4) * .6 + kit.smooth(2.6, 4, up) * .35, 0, 1)) * tone[..., None], 768, 88)


def leather():
    """The kit's tan hide at half the size: nobody gets closer to these seats than a metre."""
    crease = kit.smooth(.62, .9, kit.noise(1024, 1.8, 4, 80, 71))
    worn = kit.noise(1024, 2.2, 1, 12, 231)
    kit.save("institute-leather-d", kit.grade(kit.load("brown_leather_albedo"), "cfcac4", 1.1, .25) * (.93 + worn * .16 - crease * .16)[..., None], 384, 50)
    kit.save("institute-leather-n", kit.load("brown_leather_nor_gl"), 256, 88)
    # Polished by coats and elbows. Occlusion stays 1: the lightmap has it.
    kit.arm("institute-leather", np.clip(.56 + (kit.load("brown_leather_arm")[..., 1] - .72) * .6 - (worn - .5) * .22 + crease * .10, 0, 1), None, 256, 70)


def _type(pen, rng, x, y, reach, tall, ink):
    """Upright strokes of uneven height, close enough to read as type a metre away."""
    while x < reach:
        end = min(reach, x + rng.uniform(1.6, 6.5) * tall)
        while x < end:
            pen.rectangle((x, y - tall * (1.45 if rng.random() < .22 else 1), x + tall * .22, y), fill=ink)
            pen.line((x, y - tall * rng.choice((0, .5, 1)), x + tall * .5, y - tall * rng.choice((0, .5, 1))), fill=ink, width=2)
            x += tall * .62
        x += tall * .75


def _printed(pen, rng, x, y, right, bottom, tall, head):
    if head:
        _type(pen, rng, x + (right - x) * .22, y, x + (right - x) * .75, tall * 1.5, 40)
        y += tall * 5
    row = 0
    while y < bottom:
        row += 1
        _type(pen, rng, x + (tall * 2 if row % 7 == 1 else 0), y, x + (right - x) * (1 if row % 7 else rng.uniform(.3, .7)), tall, 70)
        y += tall * 2.5


def _scrawl(pen, rng, x, y, reach, tall):
    while x < reach:
        end, dots = min(reach, x + rng.uniform(3, 8) * tall), []
        while x < end:
            dots.append((x, y - rng.uniform(0, 1.1) * tall))
            x += tall * .38
        if len(dots) > 1:
            pen.line(dots, fill=84, width=5, joint="curve")
        x += tall * .9


def page():
    """Two leaves of a book, a sheet of notes and a typed sheet, for the tables. Every word is a row of strokes and says nothing."""
    size, cell, rng = 512, 1024, np.random.default_rng(241)
    sheet = Image.new("L", (cell * 2, cell * 2), 255)
    pen, edge = ImageDraw.Draw(sheet), cell * .11
    _printed(pen, rng, edge, edge * 1.3, cell - edge * .8, cell - edge, 13, True)
    _printed(pen, rng, cell + edge * .8, edge * 1.3, cell * 2 - edge, cell * .50, 13, False)
    # A figure on the right-hand leaf: a curve on its axes.
    x0, y0, x1, y1 = cell * 1.18, cell * .56, cell * 1.82, cell * .84
    pen.line([(x0, y0), (x0, y1), (x1, y1)], fill=60, width=6)
    pen.line([(x0 + (x1 - x0) * t / 60, y1 - (y1 - y0) * (.12 + .8 * math.exp(-((t - 30) / 11) ** 2))) for t in range(61)], fill=50, width=7)
    _type(pen, rng, cell * 1.3, cell * .905, cell * 1.7, 10, 80)
    for row in range(17):
        if row % 6 != 5:
            _scrawl(pen, rng, edge * rng.uniform(.8, 1.1), cell + edge * 1.2 + row * cell * .049, cell * rng.uniform(.6, .9), 20)
    _printed(pen, rng, cell + edge, cell + edge * 1.6, cell * 2 - edge, cell * 2 - edge * 2, 12, True)
    ink = np.asarray(sheet.resize((size, size), Image.LANCZOS), float)[..., None] / 255
    paper = np.array((255, 250, 240)) * (.93 + kit.noise(size, 2.2, 2, 40, 242)[..., None] * .09)
    Image.fromarray((paper * (.30 + .70 * ink)).clip(0, 255).astype(np.uint8)).save(OUT / "institute-page-d.webp", quality=40, method=6)


def outlook(folder):
    """Three upright pictures side by side, and the ground below them, laid flat. institute_finish.py reads the same cells."""
    wide, tall, low = OUTLOOK
    sheet = Image.new("RGB", (wide * 3, tall + low))
    shots = [[Image.open(Path(folder) / f"{name}-{part}.png").convert("RGB") for part in ("view", "ground")] for name in ("left", "middle", "right")]
    for index, (view, _) in enumerate(shots):
        sheet.paste(view.resize((wide, tall), Image.LANCZOS), (wide * index, 0))
    sheet.paste(ground([np.asarray(part, float) for _, part in shots], wide * 3, low), (0, tall))
    sheet.save(OUT / "institute-outlook-d.webp", quality=64, method=6)


def ground(shots, width, height, reach=7.0, eye=2.0, deepest=12.0):
    """The paving seen from the middle of the wall, stretched back to a plan of it: wall along the bottom, 4 half-pictures wide."""
    half = reach * math.tan(math.radians(30))
    x, y = np.meshgrid(((np.arange(width) + .5) / width - .5) * half * 4, (1 - (np.arange(height) + .5) / height) * reach)
    plan = np.zeros((height, width, 3))
    for index, shot in enumerate(shots):
        turn = math.radians(60) * (1 - index)
        ahead, aside = y * math.cos(turn) - x * math.sin(turn), x * math.cos(turn) + y * math.sin(turn)
        ahead = np.maximum(ahead, .01)
        mine = np.abs(aside / ahead) <= math.tan(math.radians(30.5))
        rows, columns = shot.shape[:2]
        across = np.clip((aside / ahead * reach / half + 1) / 2 * columns, 0, columns - 1).astype(int)
        down = np.clip((eye * reach / ahead - eye) / (deepest - eye) * rows, 0, rows - 1).astype(int)
        plan[mine] = shot[down, across][mine]
    return Image.fromarray(plan.astype(np.uint8))


OUTLOOK = (608, 527, 400)  # Pixels: width and height of an upright picture, height of the ground.
GENERATORS = (rug, wood, parquet, wall, leather, page)

if __name__ == "__main__":
    if kit.POLY is None or not kit.POLY.is_dir():
        sys.exit(__doc__)
    wanted = sys.argv[2:]
    if wanted[:1] == ["outlook"]:
        outlook(wanted[1])
    else:
        for generator in GENERATORS:
            if not wanted or generator.__name__ in wanted:
                generator()
    for file in sorted(OUT.glob("institute-*.webp")):
        print(f"{file.name}: {file.stat().st_size / 1024:.0f} KB")
