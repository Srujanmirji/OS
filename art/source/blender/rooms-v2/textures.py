"""Generate the shared room textures as tileable WebP files.

    python3 textures.py <poly-haven-folder> [name ...]      (system Python with numpy and Pillow)

Sources are Poly Haven CC0 scans; everything else is generated here. Record every file in licences.json.
Normal maps are OpenGL (+Y up). In the `-arm` files red is occlusion and green is roughness.
Neutral maps (plaster, fabric, leather, carpet) average mid grey-white, so a finish's colour does the tinting.
"""
from pathlib import Path
import math
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "art/exports/rooms/textures"
POLY = Path(sys.argv[1]) if len(sys.argv) > 1 else None


# ---- helpers ---------------------------------------------------------------

def noise(size, beta, lo=1, hi=None, seed=0, stretch=(1, 1)):
    """Periodic spectral noise, normalised to 0..1. Higher beta is smoother."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(size)[:, None] * size * stretch[1]
    fx = np.fft.fftfreq(size)[None, :] * size * stretch[0]
    radius = np.hypot(fx, fy)
    band = (radius >= lo) & (radius <= (hi or size))
    amplitude = np.where(band, np.maximum(radius, 1e-6) ** (-beta / 2), 0)
    field = np.fft.ifft2(np.fft.fft2(rng.standard_normal((size, size))) * amplitude).real
    low, high = np.percentile(field, (0.5, 99.5))
    return np.clip((field - low) / (high - low), 0, 1)


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)
    return np.asarray(a) * (1 - t[..., None]) + np.asarray(b) * t[..., None]


def rgb(hex_color):
    return np.array([int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def normal_map(height, metres, strength=1.0):
    """Height in metres over a square tile of the given width."""
    scale = height.shape[0] / metres * strength
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2 * scale
    dy = (np.roll(height, 1, 0) - np.roll(height, -1, 0)) / 2 * scale
    length = np.sqrt(dx * dx + dy * dy + 1)
    return np.stack((-dx / length, -dy / length, 1 / length), -1) / 2 + 0.5


def load(name, size=1024):
    image = Image.open(POLY / f"{name}_1k.jpg").convert("RGB")
    return np.asarray(image.resize((size, size), Image.LANCZOS), dtype=float) / 255


def grade(image, target, contrast=1.0, saturation=1.0):
    """Move a scan's average to a target sRGB colour and keep its detail."""
    detail = image / image.mean((0, 1)) - 1
    grey = detail.mean(-1, keepdims=True)
    return rgb(target) * (1 + (grey + (detail - grey) * saturation) * contrast)


def save(name, image, size=None, quality=None):
    # Relief is a faint signal, and WebP would smooth it away at the quality that suits colour.
    quality = quality or (90 if name.endswith("-n") else 78)
    OUT.mkdir(parents=True, exist_ok=True)
    picture = Image.fromarray((np.clip(image, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size and size != picture.width:
        picture = picture.resize((size, size), Image.LANCZOS)
    picture.save(OUT / f"{name}.webp", quality=quality, method=6)
    print(f"{name:16}{picture.width:5}  {(OUT / f'{name}.webp').stat().st_size / 1024:6.0f} KB")


def arm(name, roughness, occlusion=None, size=256, quality=80):
    save(f"{name}-arm", np.stack((np.ones_like(roughness) if occlusion is None else occlusion, roughness, np.zeros_like(roughness)), -1), size, quality)


# ---- timber ----------------------------------------------------------------

def veneer(target, contrast, streak, seed):
    """The veneer scan with broad cathedral bands added, since furniture shows more of a board than the scan does."""
    size = 1024
    scan = grade(load("american_walnut_veneer_diff"), target, contrast, 0.9)
    band = noise(size, 1.6, 2, 60, seed, (6, 0.7))
    fine = noise(size, 0.6, 40, 400, seed + 1, (14, 0.8))
    return scan * (1 + (band - 0.5) * streak + (fine - 0.5) * streak * 0.7)[..., None]


def walnut():
    """Oiled walnut, grain along U. Tile 1.1 m."""
    save("walnut-d", veneer("6b452e", 1.5, 0.42, 1), 512, 76)
    scan = load("american_walnut_veneer_diff").mean(-1)
    save("walnut-n", normal_map(scan * 0.0011, 1.1, 1.3), 512)
    worn = noise(512, 2.2, 1, 40, 5) * 0.6 + noise(512, 0.8, 8, 200, 6, (8, 1)) * 0.4
    arm("wood", 0.78 + (worn - 0.5) * 0.44)


def oak():
    """Pale oak, grain along U. Tile 1.1 m. Relief and roughness come from walnut-n and wood-arm."""
    save("oak-d", veneer("a98359", 1.3, 0.26, 11), 512, 76)


def parquet():
    """Herringbone blocks, 90 x 450 mm, tile 1.8 m. Lay it with UVs turned by 45 degrees."""
    size, long, units = 1024, 5, 20
    axis = (np.arange(size) + 0.5) / size * units
    x, y = np.meshgrid(axis, axis)
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    k = (i - j) % (2 * long)
    flat = k < long
    along = np.where(flat, x - i + k, y - j + (2 * long - 1 - k))
    across = np.where(flat, y - j, x - i)
    head = np.where(flat, i - k, i) % units
    tail = np.where(flat, j, j - (2 * long - 1 - k)) % units
    identity = head * units + tail + flat * units * units
    rng = np.random.default_rng(21)
    count = 2 * units * units
    pick = lambda low, high: rng.uniform(low, high, count)[identity]
    source = veneer("73573f", 1.3, 0.30, 31)
    u = (along / long * 0.36 + pick(0, 1)) % 1
    v = (across * 0.075 + pick(0, 1)) % 1
    wood = source[(v * size).astype(int) % size, (u * size).astype(int) % size]
    warm = mix(np.array([1, 1, 1.0]), np.array([1.05, 0.98, 0.90]), pick(0, 1))
    edge = np.minimum(np.minimum(across, 1 - across), np.minimum(along, long - along)) * 0.09
    gap = smooth(0.0022, 0.0006, edge)
    scuff = noise(size, 2.0, 2, 60, 23)
    color = wood * warm * (pick(0.80, 1.10) * (0.92 + scuff * 0.16))[..., None]
    save("parquet-d", mix(color, rgb("1c120c"), gap * 0.88), quality=74)
    height = -smooth(0.0045, 0.0004, edge) * 0.0012 + wood.mean(-1) * 0.0012 + pick(0, 1) * 0.0004
    save("parquet-n", normal_map(height, 1.8, 1.2), 512)
    polish = noise(size, 2.4, 1, 24, 24)
    arm("parquet", np.clip(0.66 + (polish - 0.5) * 0.42 + pick(-0.08, 0.08) + gap * 0.3, 0, 1), 1 - gap * 0.6, 512, 72)


def planks():
    """Old wide floorboards, 200 mm, running along U. Tile 2.4 m."""
    size, rows = 1024, 12
    axis = (np.arange(size) + 0.5) / size
    u, v = np.meshgrid(axis, axis)
    row = np.floor(v * rows).astype(int)
    rng = np.random.default_rng(41)
    shift = rng.uniform(0, 1, rows)
    run = (u + shift[row]) % 1
    board = row * 2 + (run > rng.uniform(0.4, 0.6, rows)[row])
    fv = v * rows - row
    ends = np.minimum(np.abs(run - rng.uniform(0.4, 0.6, rows)[row]), np.minimum(run, 1 - run)) * 2.4
    edge = np.minimum(np.minimum(fv, 1 - fv) * 0.2, ends)
    source = veneer("6f523c", 1.5, 0.5, 43)
    pick = lambda low, high: rng.uniform(low, high, rows * 2)[board]
    wood = source[((v * 1.9 + pick(0, 1)) % 1 * size).astype(int) % size, ((u * 2 + pick(0, 1)) % 1 * size).astype(int) % size]
    gap = smooth(0.0035, 0.001, edge)
    wear = noise(size, 2.3, 1, 30, 44)
    color = mix(wood * pick(0.78, 1.14)[..., None], rgb("8d7b69"), smooth(0.6, 1, wear) * 0.35)
    save("planks-d", mix(color, rgb("140d09"), gap * 0.92), quality=74)
    height = -smooth(0.007, 0.0005, edge) * 0.0025 + wood.mean(-1) * 0.0022
    save("planks-n", normal_map(height, 2.4, 1.3), 512)
    arm("planks", np.clip(0.74 + (wear - 0.5) * 0.34 + gap * 0.2, 0, 1), 1 - gap * 0.6, 512, 72)


# ---- walls -------------------------------------------------------------------

def plaster():
    """Painted plaster, neutral. Roller stipple, long trowel waves and a little dirt. Tile 2 m."""
    size = 512
    wave, stipple = noise(size, 2.6, 1, 14, 51), noise(size, 0.7, 40, 200, 52)
    grime = noise(size, 2.2, 2, 50, 53)
    save("plaster-d", rgb("ece9e4") * (0.95 + (wave - 0.5) * 0.07 + (stipple - 0.5) * 0.035 - smooth(0.7, 1, grime) * 0.05)[..., None], quality=70)
    save("plaster-n", normal_map(stipple * 0.0007 + wave * 0.006, 2.0))


def concrete():
    save("concrete-d", grade(load("brushed_concrete_diff"), "9b9791", 0.8, 0.5), 512, 74)
    save("concrete-n", load("brushed_concrete_nor_gl"), 512)
    save("boardform-d", grade(load("concrete_slab_wall_diff"), "9a958d", 1.1, 0.55), 512, 74)
    save("boardform-n", load("concrete_slab_wall_nor_gl"), 512)


def stone():
    """Honed dark stone in 0.6 m slabs, for hearths, plinths and sills. Tile 3 m."""
    fleck = noise(1024, 0.2, 90, 400, 61)
    save("stone-d", grade(load("granite_tile_diff"), "5d5c5b", 1.1, 0.4) * (0.86 + fleck * 0.28)[..., None], 512, 74)
    save("stone-n", load("granite_tile_nor_gl"), 512)


# ---- soft goods ----------------------------------------------------------------

def leather():
    """Neutral, so black, tan and oxblood share it. Tile 0.6 m."""
    crease = smooth(0.62, 0.9, noise(1024, 1.8, 4, 80, 71))
    save("leather-d", grade(load("brown_leather_albedo"), "cfcac4", 1.0, 0.25) * (1 - crease * 0.10)[..., None], 512, 60)
    save("leather-n", load("brown_leather_nor_gl"), 512)
    scan = load("brown_leather_arm")
    arm("leather", np.clip(scan[..., 1] * 1.15 - crease * 0.12, 0, 1), scan[..., 0])


def fabric():
    """Upholstery cloth: a coarse basket weave over the terlenka scan. Neutral. Tile 0.32 m."""
    size = 512
    axis = np.arange(size) / size * math.tau * 32
    u, v = np.meshgrid(axis, axis)
    over = np.sin(u / 2) * np.sin(v / 2) > 0
    thread = np.where(over, np.abs(np.sin(v)), np.abs(np.sin(u)))
    slub = noise(size, 1.0, 6, 120, 81, (0.3, 3)) * over + noise(size, 1.0, 6, 120, 82, (3, 0.3)) * ~over
    cloud = noise(size, 2.2, 1, 12, 83)
    scan = load("terlenka_diff", size).mean(-1)
    tone = 0.70 + thread * 0.24 + (slub - 0.5) * 0.26 + (cloud - 0.5) * 0.08 + (scan - scan.mean()) * 0.8
    save("fabric-d", rgb("dedad4") * tone[..., None], quality=66)
    save("fabric-n", normal_map(thread * 0.0010 + slub * 0.0005, 0.32, 0.8))


def carpet():
    """Loop-pile carpet, neutral. Tile 0.8 m."""
    size = 512
    loops = noise(size, 0.2, 60, 130, 91)
    cloud = noise(size, 2.0, 1, 30, 92)
    save("carpet-d", rgb("d8d4ce") * (0.62 + loops * 0.42 + (cloud - 0.5) * 0.12)[..., None], quality=62)
    save("carpet-n", normal_map(loops * 0.0035, 0.8))


def rug():
    """A whole worn wool rug, UV 0 to 1: navy field, brick borders. Meant for about 2 x 3 m."""
    width, height = 680, 1024
    y, x = np.mgrid[0:height, 0:width].astype(float)
    a, b = np.minimum(x, width - 1 - x), np.minimum(y, height - 1 - y)
    edge = np.minimum(a, b)
    navy, brick, sand, teal = rgb("26303f"), rgb("70392c"), rgb("b39f80"), rgb("40545a")
    cx, cy = np.abs(x - width / 2), np.abs(y - height / 2)
    star = lambda u, v, period: np.abs((u / period) % 1 - .5) + np.abs((v / period) % 1 - .5)
    field = star(cx, cy, 68)
    color = np.broadcast_to(navy, (height, width, 3)).copy()
    color = np.where((field < .16)[..., None], brick, color)
    color = np.where(((field > .44) & (field < .5))[..., None], teal, color)
    color = np.where((field < .055)[..., None], sand, color)
    for reach, line in ((1.0, sand), (.95, brick), (.62, sand), (.57, navy), (.30, brick), (.12, sand)):
        color = np.where((cx / 210 + cy / 330 < reach)[..., None], line, color)
    border = star(np.where(a < b, y - height / 2, x - width / 2), edge - 46, 46)
    band = np.where((border < .2)[..., None], sand, np.where((border < .3)[..., None], navy, brick))
    color = np.where((edge < 92)[..., None], band, color)
    for near, far, line in ((92, 98, sand), (98, 112, teal), (112, 116, sand), (16, 23, sand), (0, 16, navy)):
        color = np.where(((edge >= near) & (edge < far))[..., None], line, color)
    # Weavers count knots, not pixels, so every edge steps.
    knots = color[::4, ::4].repeat(4, 0).repeat(4, 1)[:height, :width]
    wear = noise(1024, 2.0, 1, 60, 95)[:height, :width]
    abrash = noise(1024, 1.6, 1, 40, 96, (0.05, 1))[:height, :width]
    pile = noise(1024, 0.2, 120, 420, 97)[:height, :width]
    knots = mix(knots, rgb("8a7f72"), smooth(.45, 1, wear) * .42)
    picture = knots * (.76 + pile * .30 + (abrash - .5) * .22)[..., None]
    image = Image.fromarray((np.clip(picture, 0, 1) * 255).astype(np.uint8)).resize((512, 768), Image.LANCZOS)
    image.save(OUT / "rug-d.webp", quality=72, method=6)
    print(f"rug-d             512  {(OUT / 'rug-d.webp').stat().st_size / 1024:6.0f} KB")


# ---- metal ---------------------------------------------------------------------

def metal():
    """Shared roughness breakup for painted and brushed metal: smears, brush lines, fingerprints. Tile 0.6 m."""
    size = 512
    smear, brushed = noise(size, 2.0, 2, 90, 101, (0.6, 1.3)), noise(size, 0.6, 4, 250, 102, (0.04, 1.0))
    arm("metal", 0.72 + (smear - 0.5) * 0.36 + (brushed - 0.5) * 0.20)


# ---- things --------------------------------------------------------------------

BOOK_COLUMNS, BOOK_ROWS = 20, 3


def books():
    """60 spines in three rows, then a row of page edges (left half) and plain cloth covers (right half).

    Row 0 is at the top of the picture. No titles: a spine carries bands, a label patch and gilt rules only.
    """
    size = 1024
    rng = np.random.default_rng(111)
    cloth = ("5b2a25", "2c3a4c", "3b4a3a", "7a6a52", "8d8371", "2a2523", "6d4a2e", "4c3a44", "a3967e", "37474c", "7d3b2d", "24303a", "b8ab92", "56503f", "463029")
    picture = np.zeros((size, size, 3))
    weave, cloud = noise(size, 0.2, 180, 480, 112), noise(size, 2.0, 2, 80, 113)
    wide, tall = size / BOOK_COLUMNS, 288
    for row in range(BOOK_ROWS):
        for column in range(BOOK_COLUMNS):
            left, right, top = int(column * wide), int((column + 1) * wide), row * tall
            v, u = np.mgrid[0:tall, 0:right - left] / np.array([tall, right - left])[:, None, None]
            base = rgb(cloth[rng.integers(len(cloth))]) * rng.uniform(.8, 1.15)
            spine = np.broadcast_to(base, (*u.shape, 3)).copy()
            gilt = rgb("b08d4f") if rng.random() < .7 else rgb("d6ccb4")
            kind = rng.random()
            if kind < .45:  # Leather with raised bands
                for band in np.linspace(.12, .88, int(rng.integers(4, 7))):
                    spine *= (1 + .5 * np.exp(-((v - band) / .008) ** 2) - .45 * np.exp(-((v - band - .014) / .008) ** 2))[..., None]
                    spine = np.where((np.abs(v - band + .02) < .002)[..., None], gilt, spine)
            if kind < .8:  # A label with ruled lines where the title would be
                low = rng.uniform(.16, .3)
                deep = rng.uniform(.10, .24)
                patch = (v > low) & (v < low + deep) & (np.abs(u - .5) < .40)
                if rng.random() < .5:
                    spine = np.where(patch[..., None], rgb(cloth[rng.integers(len(cloth))]) * .8, spine)
                spine = np.where((patch & ((v - low < .005) | (low + deep - v < .005)))[..., None], gilt, spine)
                for line in range(int(rng.integers(1, 4))):
                    at = low + deep * (.3 + line * .2)
                    spine = np.where(((np.abs(v - at) < .008) & (np.abs(u - .5) < rng.uniform(.14, .3)))[..., None], gilt * .9, spine)
            if rng.random() < .5:
                spine = np.where(((np.abs(v - .93) < .003) | (np.abs(v - .955) < .0015) | (np.abs(v - .045) < .003))[..., None], gilt, spine)
            worn = smooth(.03, 0, np.minimum(v, 1 - v)) * .4 + smooth(.09, 0, np.minimum(u, 1 - u)) * .22
            spine = mix(spine, rgb("a8977c"), np.clip(worn * rng.uniform(.3, 1), 0, 1))
            picture[top:top + tall, left:right] = spine * (1 - .22 * (2 * np.abs(u - .5)) ** 3)[..., None]
    v, u = np.mgrid[0:size - 3 * tall, 0:size // 2]
    leaves = np.random.default_rng(114).uniform(.72, 1, size // 2)
    picture[3 * tall:, :size // 2] = rgb("d9ccb0") * leaves[None, :, None]
    for index in range(8):
        left = size // 2 + index * 64
        picture[3 * tall:, left:left + 64] = rgb(cloth[index]) * .95
    save("books-d", picture * (.86 + weave * .2 + (cloud - .5) * .16)[..., None], quality=80)


def leaf():
    """Two leaves side by side, stem at the bottom: broad rubber plant, long palm-like blade. The mesh has the outline."""
    width, height = 256, 512
    v, u = np.mgrid[0:height, 0:width]
    up, across = 1 - (v + .5) / height, np.abs((u + .5) / width - .5) * 2
    pictures = []
    for color, pale, count, slope, seed in (("2e4a2c", "7f9a5c", 13, .55, 121), ("3f5f33", "93a866", 30, 1.6, 122)):
        rib = smooth(.035, .008, across)
        phase = (up * count - across * slope * count / 8) % 1
        vein = smooth(.10, .02, np.minimum(phase, 1 - phase)) * smooth(1, .7, across)
        mottle = noise(512, 1.8, 2, 80, seed)[:, :width]
        shade = .82 + .30 * phase * smooth(0, .2, across) + (mottle - .5) * .3
        tone = mix(rgb(color) * shade[..., None], rgb(pale), np.clip(rib * .8 + vein * .28, 0, 1))
        pictures.append(mix(tone, rgb("6e7040"), smooth(.9, 1, across) * .35))
    save("leaf-d", np.concatenate(pictures, 1), quality=76)


def outlook(path):
    """The window view from outlook.py, softened so that it sits behind the glass."""
    picture = Image.open(path).convert("RGB").filter(ImageFilter.GaussianBlur(1.6)).resize((1024, 328), Image.LANCZOS)
    picture.save(OUT / "outlook-d.webp", quality=80, method=6)


GENERATORS = (walnut, oak, parquet, planks, plaster, concrete, stone, leather, fabric, carpet, rug, metal, books, leaf)

if __name__ == "__main__":
    if sys.argv[1:2] == ["--outlook"]:
        sys.exit(outlook(sys.argv[2]))
    if POLY is None or not POLY.is_dir():
        sys.exit(__doc__)
    wanted = set(sys.argv[2:])
    unknown = wanted - {generator.__name__ for generator in GENERATORS}
    if unknown:
        sys.exit(f"Unknown texture generators: {', '.join(sorted(unknown))}")
    for generator in GENERATORS:
        if not wanted or generator.__name__ in wanted:
            generator()
    files = list(OUT.glob("*.webp"))
    print(f"{len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.2f} MB")
