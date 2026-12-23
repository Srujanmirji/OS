"""Generate the textures only grounds.py uses: foliage sprays, lawn and the city atlas.

    python3 ground_textures.py [foliage] [lawn] [city]

Needs numpy and Pillow (system Python). Everything is drawn here; nothing is sampled
from photographs.
"""
import math
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
WANTED, sys.argv = sys.argv[1:], sys.argv[:1]

from textures import OUT, mix, noise, rgb, smooth  # noqa: E402


def save(name, image, quality):
    data = (np.clip(image, 0, 1) * 255 + 0.5).astype(np.uint8)
    path = OUT / f"{name}.webp"
    Image.fromarray(data).save(path, quality=quality, method=6, exact=data.shape[-1] == 4)
    print(f"{name:14}{data.shape[1]:5}  {path.stat().st_size / 1024:6.0f} KB")


# ---- foliage ---------------------------------------------------------------

CELL, SCALE = 512, 3


def leaf(draw, base, angle, length, width, color, curl=0.0):
    """One leaf: lit and shaded halves, side veins and a pale midrib. Pixels of one cell."""
    c, s = math.cos(angle), math.sin(angle)

    def place(along, side):
        side += curl * length * (along / length) ** 2
        return ((base[0] + along * c - side * s) * SCALE, (base[1] + along * s + side * c) * SCALE)

    rim = [(t / 12, math.sin(math.pi * (t / 12) ** 0.72) ** 0.9 * width) for t in range(13)]
    tone = lambda shade: tuple(int(np.clip(v * shade, 0, 1) * 255) for v in color) + (255,)
    spine = [place(t * length, 0) for t, _ in rim]
    # The half that faces up the page is the lit one, whichever way the leaf points.
    up = -1 if c > 0 else 1
    for side in (1, -1):
        draw.polygon(spine + [place(t * length, side * w) for t, w in rim][::-1], fill=tone(1.13 if side == up else 0.80))
    for t, w in rim[2:10:2]:
        for side in (1, -1):
            draw.line([place(t * length, 0), place(min(1, t + 0.13) * length, side * w * 0.8)], fill=tone(0.93), width=SCALE // 2 + 1)
    draw.line(spine, fill=tone(1.35), width=max(1, SCALE // 2 + 1))


def spray(rng, stems, spacing, size, palette):
    """A leafy branch tip that grows from the bottom centre of its cell."""
    image = Image.new("RGBA", (CELL * SCALE, CELL * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    root, items = np.array([CELL / 2, CELL - 6.0]), []

    def grow(start, angle, length, thick):
        points, point, heading = [start], start, angle
        steps = max(3, int(length / 14))
        for _ in range(steps):
            heading += rng.uniform(-0.10, 0.10)
            point = point + np.array([math.cos(heading), math.sin(heading)]) * length / steps
            points.append(point)
        draw.line([tuple(p * SCALE) for p in points], fill=(58, 45, 34, 255), width=max(2, int(thick * SCALE)), joint="curve")
        return points, heading

    main, _ = grow(root, -math.pi / 2, CELL * 0.86, 5)
    limbs = [(main, 0.25)]
    for index in range(stems):
        at = main[int(len(main) * (0.14 + 0.74 * index / stems))]
        side = 1 if index % 2 else -1
        reach = CELL * (0.45 - 0.22 * index / stems) * rng.uniform(0.85, 1.08)
        points, _ = grow(at, -math.pi / 2 + side * rng.uniform(0.75, 1.15), reach, 2.6)
        limbs.append((points, 0.0))
    for points, skip in limbs:
        run = np.concatenate(([0], np.cumsum([np.hypot(*(b - a)) for a, b in zip(points, points[1:])])))
        count = max(4, int(run[-1] / spacing))
        for index in range(count + 1):
            t = skip + (1 - skip) * index / count
            place = np.array([np.interp(t * run[-1], run, [p[axis] for p in points]) for axis in (0, 1)])
            after = np.array([np.interp(min(1, t + 0.05) * run[-1] + 1, run, [p[axis] for p in points]) for axis in (0, 1)])
            before = np.array([np.interp(max(0, t - 0.05) * run[-1] - 1, run, [p[axis] for p in points]) for axis in (0, 1)])
            heading = math.atan2(*(after - before)[::-1])
            for side in (-1, 1) if index < count else (0,):
                items.append((place, heading + side * rng.uniform(0.55, 1.15), rng.uniform(*size)))
    rng.shuffle(items)
    margin = 5
    for order, (place, angle, length) in enumerate(items):
        tip = place + np.array([math.cos(angle), math.sin(angle)]) * length
        if not (margin < tip[0] < CELL - margin and margin < tip[1] < CELL - margin):
            continue
        depth = order / len(items)
        tint = mix(rgb(palette[0]), rgb(palette[1]), np.array(rng.uniform(0, 1) ** 1.5))
        if rng.random() < 0.025:
            tint = rgb(palette[2])
        leaf(draw, place, angle, length, length * rng.uniform(0.25, 0.31), tint * (0.46 + 0.58 * depth), rng.uniform(-0.16, 0.16))
    return image


def tuft(rng):
    """Ornamental grass, rooted at the bottom centre: dark blades behind, bright tips in front."""
    image = Image.new("RGBA", (CELL * SCALE, CELL * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    count = 135
    for index in range(count):
        depth = index / count
        lean = rng.uniform(-1, 1) * (1.1 - 0.35 * depth)
        height = CELL * rng.uniform(0.60, 0.95) * (1 - 0.32 * abs(lean)) * (1 - 0.15 * depth)
        foot = CELL / 2 + lean * CELL * 0.13 + rng.uniform(-10, 10)
        reach, droop = lean * CELL * 0.33, rng.uniform(0.0, 0.18)
        tint = mix(rgb("5f7242"), rgb("b0a963"), np.array(rng.uniform(0, 1))) * (0.45 + 0.65 * depth)
        middle = [(foot + reach * t ** 1.8, CELL - 2 - height * (t - droop * t ** 3)) for t in np.linspace(0, 1, 12)]
        width = rng.uniform(3.4, 6.0)
        for i in range(11):
            a, b = middle[i], middle[i + 1]
            wa, wb = width * (1 - (i / 11) ** 1.6), width * (1 - ((i + 1) / 11) ** 1.6)
            tone = tuple(int(np.clip(v * (0.55 + 0.75 * i / 11), 0, 1) * 255) for v in tint) + (255,)
            draw.polygon([(max(0, x) * SCALE, y * SCALE) for x, y in ((a[0] - wa, a[1]), (a[0] + wa, a[1]), (b[0] + wb, b[1]), (b[0] - wb, b[1]))], fill=tone)
    return image


def clipped(rng):
    """Dense small-leaved shrub that fills its cell with a ragged edge, for hedges and box balls."""
    image = Image.new("RGBA", (CELL * SCALE, CELL * SCALE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    middle, count = CELL / 2, 1500
    for index in range(count):
        depth = index / count
        angle, away = rng.uniform(0, math.tau), math.sqrt(rng.uniform(0, 1))
        square = 1 / max(abs(math.cos(angle)), abs(math.sin(angle)))
        limit = (0.76 + 0.24 * square) * middle * 0.86 * (0.90 + 0.10 * math.sin(angle * 9 + 1.3) * math.sin(angle * 5))
        spot = np.array([middle + math.cos(angle) * away * limit, middle + math.sin(angle) * away * limit])
        tint = mix(rgb("46643c"), rgb("8fa75f"), np.array(rng.uniform(0, 1) ** 1.8)) * (0.40 + 0.68 * depth)
        leaf(draw, spot, rng.uniform(0, math.tau), rng.uniform(22, 34), rng.uniform(6.5, 9.5), tint, rng.uniform(-0.2, 0.2))
    return image


def foliage():
    """2 x 2 atlas: broad leaves, fine leaves / grass tuft, clipped shrub."""
    rng = np.random.default_rng(23)
    atlas = np.zeros((CELL * 2, CELL * 2, 4))
    cells = (spray(rng, 15, 14, (34, 50), ("577844", "a3b364", "b08a48")),
             spray(rng, 19, 10, (20, 30), ("63804a", "b3b768", "c49a4c")), tuft(rng), clipped(rng))
    for index, image in enumerate(cells):
        small = np.asarray(image.resize((CELL, CELL), Image.LANCZOS), dtype=float) / 255
        x, y = index % 2 * CELL, index // 2 * CELL
        # Bleed each cell's own colour under its cut-out, so mipmaps never grow a dark halo.
        solid = small[..., 3:] > 0.5
        mean = (small[..., :3] * solid).sum((0, 1)) / solid.sum()
        blurred = np.asarray(image.resize((CELL, CELL), Image.LANCZOS).filter(ImageFilter.GaussianBlur(6)), dtype=float) / 255
        near = blurred[..., :3] / np.maximum(blurred[..., 3:], 0.02)
        fill = np.where(blurred[..., 3:] > 0.02, np.clip(near, 0, 1), mean)
        small[..., :3] = np.where(solid, small[..., :3], fill)
        atlas[y:y + CELL, x:x + CELL] = small
        print("cover", index, round(float(solid.mean()), 2))
    save("foliage-d", atlas, 74)


def lawn():
    """Mown turf seen from above, tile 2 m: short overlapping blades with clover and wear."""
    size = 512
    rng = np.random.default_rng(29)
    image = Image.new("RGB", (size * 2, size * 2), (58, 72, 40))
    draw = ImageDraw.Draw(image)
    wear = noise(size, 2.4, 1, 14, 31)
    for index in range(26000):
        x, y = rng.uniform(0, size * 2, 2)
        angle, length = rng.uniform(0, math.tau), rng.uniform(9, 21)
        dry = wear[int(y / 2) % size, int(x / 2) % size]
        tint = mix(rgb("4f6b35"), rgb("98a552"), np.array(np.clip(rng.uniform(0, 0.8) + (dry - 0.5) * 0.5, 0, 1)))
        tint = tint * (0.55 + 0.6 * index / 26000)
        tone = tuple(int(v * 255) for v in np.clip(tint, 0, 1))
        for ox in (-size * 2, 0, size * 2) if min(x, size * 2 - x) < 22 else (0,):
            for oy in (-size * 2, 0, size * 2) if min(y, size * 2 - y) < 22 else (0,):
                draw.line([(x + ox, y + oy), (x + ox + math.cos(angle) * length, y + oy + math.sin(angle) * length)], fill=tone, width=2)
    save("lawn-d", np.asarray(image.resize((size, size), Image.LANCZOS), dtype=float) / 255, 66)


# ---- city ------------------------------------------------------------------

STYLES, BAYS, FLOORS = 4, 8, 32
# The lowest three floors hold a two-floor shopfront and one row of plain swatches.
SWATCHES = (("26272d", None), ("5c6068", None), ("23292f", None), ("3a3d44", None),
            ("200808", "ff2a18"), ("30200f", "ffb469"), ("262a30", "dfe8ff"), ("4a4238", None))


def city():
    """Four facade systems side by side, 8 bays of 2.7 m x 29 floors each, over shopfronts and swatches."""
    wide, tall = 4096, 2048
    rng = np.random.default_rng(37)
    yy, xx = np.mgrid[0:tall, 0:wide] + 0.5
    floor_px, bay_px = tall / FLOORS, wide / STYLES / BAYS
    row, column = (yy / floor_px).astype(int), (xx / bay_px).astype(int)
    fv, fu = yy / floor_px - row, xx / bay_px - column
    style = column // BAYS
    box = lambda f, a, b, soft=0.03: smooth(a - soft, a + soft, f) * smooth(b + soft, b - soft, f)
    half = (fu * 2) % 1
    # Curtain wall, punched windows, ribbon windows, narrow pairs between deep piers.
    panes = (box(half, 0.05, 0.95) * box(fv, 0.30, 0.94) * (1 - 0.75 * box(fv, 0.42, 0.45)), box(fu, 0.27, 0.73) * box(fv, 0.28, 0.80) * (1 - 0.8 * box(fu, 0.485, 0.515)),
             box(half, 0.03, 0.97) * box(fv, 0.34, 0.78), (box(fu, 0.17, 0.44) + box(fu, 0.56, 0.83)) * box(fv, 0.18, 0.86))
    walls = ("545c69", "74675f", "7b7c80", "5c5d64")
    pane, wall = np.zeros((tall, wide)), np.zeros((tall, wide, 3))
    grain = 0.88 + np.tile(noise(2048, 2.0, 1, 300, 41), 2) * 0.24
    for index in range(STYLES):
        here = style == index
        pane[here], wall[here] = panes[index][here], rgb(walls[index])
    # Slab edges and soot under the sills keep unlit walls from reading as flat paint.
    wall = wall * (grain * (1 - 0.25 * box(fv, 0.94, 1.0)) * (1 + 0.22 * box(fv, 0.02, 0.08)))[..., None]
    # Sills, lintels, spandrel joints and pier edges give each system some relief.
    relief = (style == 1) * (0.55 * box(fu, 0.22, 0.78, 0.01) * box(fv, 0.82, 0.87, 0.01) + 0.25 * box(fu, 0.22, 0.78, 0.01) * box(fv, 0.20, 0.26, 0.01))
    relief = relief - (style == 2) * 0.35 * box(fu, 0.0, 0.02, 0.005) - (style != 1) * 0.30 * box(fv, 0.97, 1.0, 0.005)
    relief = relief + (style == 3) * 0.40 * (box(fu, 0.0, 0.05, 0.01) + box(fu, 0.95, 1.0, 0.01))
    wall = wall * (1 + relief)[..., None]
    shape = (FLOORS, STYLES * BAYS)
    glass = mix(rgb("07090e"), rgb("26324a"), rng.uniform(0, 1, shape)[row, column] * 0.6 + 0.4 * (1 - fv))
    color = mix(wall, glass, pane)

    lamps = np.array([rgb(c) for c in ("ffb163", "ffd6a2", "ff9a4c", "cfdcff", "fff0dc")])
    lit = rng.random(shape) < np.array([0.36, 0.44, 0.24, 0.38]).repeat(BAYS)[None] * rng.uniform(0.25, 1.8, (FLOORS, 1))
    office = np.repeat(np.array([True, False, True, True]), BAYS)
    # Offices leave whole runs of bays on; flats light one window at a time.
    for floor in range(FLOORS):
        for part in range(STYLES):
            if office[part * BAYS] and rng.random() < 0.20:
                start, run = rng.integers(0, 5), rng.integers(3, 9)
                lit[floor, part * BAYS + start:min((part + 1) * BAYS, part * BAYS + start + run)] = True
    hue = np.where(office[None], rng.choice(5, shape, p=(.26, .28, .08, .18, .20)), rng.choice(5, shape, p=(.42, .26, .24, .02, .06)))
    light = lamps[hue][row, column] * (rng.uniform(0.42, 1.0, shape) ** 1.4 * lit)[row, column][..., None]
    # Bright ceilings, dimmer desks, a few dark shapes on the sill and blinds drawn to different heights.
    pick = lambda low, high, chance: (rng.uniform(low, high, shape) * (rng.random(shape) < chance))[row, column]
    fall = 1.05 - 0.75 * smooth(0.28, 0.85, fv)
    middle, spread, top = pick(0.2, 0.8, 1), pick(0.08, 0.26, 0.7), pick(0.10, 0.32, 1)
    furniture = 1 - 0.8 * box((np.abs(fu - middle) < spread) * 1.0, 0.5, 1.5, 0.01) * (fv > 0.80 - top)
    veil = 1 - 0.55 * (fv < 0.28 + 0.55 * pick(0.1, 0.8, 0.4))
    glow = light * (pane * fall * furniture * veil)[..., None]

    # Shopfronts: two floors of glazing under a narrow sign band, each pair of bays a different trade.
    top, bottom = int(tall - 3 * floor_px), int(tall - floor_px)
    shop = (yy >= top) & (yy < bottom)
    sv, su, unit = (yy - top) / (bottom - top), (xx / bay_px / 2) % 1, (xx / bay_px / 2).astype(int)
    window = box(su, 0.06, 0.94, 0.006) * box(sv, 0.34, 0.95, 0.01) * (1 - 0.85 * box((su * 4) % 1, 0.0, 0.045, 0.01)) * (1 - 0.8 * box(sv, 0.455, 0.47, 0.004))
    # Lettering, as blocks of different widths with gaps between words. city.py stands a fascia board here.
    letters = (rng.random(64 * STYLES * BAYS // 2) < 0.66)[(xx / bay_px / 2 * 64).astype(int)]
    band = box(su, 0.28, 0.72, 0.004) * box(sv, 0.185, 0.235, 0.006) * letters
    count = STYLES * BAYS // 2
    tones = lamps[rng.choice(5, count, p=(.4, .3, .1, .1, .1))] * rng.uniform(0.35, 0.9, count)[:, None]
    signs = np.array([rgb(c) for c in ("ff9a5a", "e9efff", "ffcf8a")])[rng.integers(0, 3, count)] * (rng.random(count) < 0.6)[:, None]
    # Shelving, pendant lamps, counters and people inside, all as soft silhouettes.
    shelves = 1 - 0.45 * box((sv * 9 + rng.uniform(0, 1, count)[unit]) % 1, 0.0, 0.16, 0.03) * (rng.random(count) < 0.6)[unit]
    pendants = 1 + 1.3 * np.exp(-(((su * 6) % 1 - 0.5) ** 2 * 60 + (sv - 0.50) ** 2 * 500))
    people = np.ones_like(sv)
    for at in range(count):
        for _ in range(rng.integers(1, 4)):
            centre, girth, head = at + rng.uniform(0.12, 0.88), rng.uniform(0.018, 0.028), rng.uniform(0.66, 0.70)
            body = np.exp(-((xx / bay_px / 2 - centre) / girth) ** 4) * smooth(head, head + 0.05, sv)
            people *= 1 - 0.85 * body
    room = window * shelves * pendants * people * (0.95 - 0.55 * smooth(0.55, 0.95, sv))
    # One shop in eight has closed for the night: a ribbed shutter with a lamp above it, never a blank wall.
    closed = (rng.random(count) < 0.12)[unit]
    shutter = rgb("4a4d54") * (0.62 + 0.38 * box((sv * 34) % 1, 0.0, 0.6, 0.15))[..., None]
    front = mix(np.broadcast_to(rgb("2c2d32"), color.shape) * (grain * (1 - 0.3 * box(sv, 0.29, 0.31, 0.004)))[..., None], rgb("14120f"), window)
    color[shop] = np.where((closed * window > 0.5)[..., None], shutter, front)[shop]
    lamp = 0.35 * np.exp(-((su - 0.5) ** 2 * 14 + (sv - 0.36) ** 2 * 18)) * window
    room = np.where(closed, 0, room)
    glow[shop] = (tones[unit] * room[..., None] + lamps[1] * (lamp * closed)[..., None] * 0.6 + signs[unit] * (band * 0.9)[..., None])[shop]

    for index, (paint, lamp) in enumerate(SWATCHES):
        here = (yy >= bottom) & ((xx / (wide / len(SWATCHES))).astype(int) == index)
        color[here] = rgb(paint)
        glow[here] = rgb(lamp) if lamp else 0
    # High sees the front row up close, so it gets the sharp pair. Low keeps the small one.
    for size, name, quality in ((2048, "city", 62), (1024, "city-low", 70)):
        for part, image in (("d", color), ("e", glow)):
            small = Image.fromarray((np.clip(image, 0, 1) * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
            save(f"{name}-{part}", np.asarray(small, dtype=float) / 255, quality)


if __name__ == "__main__":
    for name in WANTED or ("foliage", "lawn", "city"):
        {"foliage": foliage, "lawn": lawn, "city": city}[name]()
