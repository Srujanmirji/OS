"""Generate the campus texture set as tileable WebP files.

    python3 textures.py <poly-haven-folder> [name ...]

Needs numpy and Pillow (system Python, not Blender). Sources are Poly Haven CC0
scans; everything else is generated here. Normal maps are OpenGL (+Y up). In the
`-arm` files red is occlusion, green is roughness, blue is unused.
"""
from pathlib import Path
import math
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "art/exports/universe/textures"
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


def blocks(size, rows, columns, shift=0.5, wobble=None):
    """Running bond. Returns a block id and the distance to its edges in tile units."""
    axis = (np.arange(size) + 0.5) / size
    u, v = np.meshgrid(axis, axis)
    if wobble is not None:
        u, v = u + wobble[0], v + wobble[1]
    row = np.floor(v * rows)
    across = u * columns + (row % 2) * shift
    column = np.floor(across)
    fu, fv = across - column, v * rows - row
    edge = np.minimum(np.minimum(fu, 1 - fu) / columns, np.minimum(fv, 1 - fv) / rows)
    identity = (row.astype(int) % rows) * columns + column.astype(int) % columns
    return identity, edge, fu, fv


def per_block(identity, count, seed, low=0.0, high=1.0):
    return np.random.default_rng(seed).uniform(low, high, count)[identity]


def load(name, size=1024):
    image = Image.open(POLY / f"{name}_1k.jpg").convert("RGB")
    return np.asarray(image.resize((size, size), Image.LANCZOS), dtype=float) / 255


def grade(image, target, contrast=1.0, saturation=1.0):
    """Move a scan's average to a target sRGB colour and keep its detail."""
    detail = image / image.mean((0, 1)) - 1
    grey = detail.mean(-1, keepdims=True)
    return rgb(target) * (1 + (grey + (detail - grey) * saturation) * contrast)


def save(name, image, size=None, quality=80):
    data = (np.clip(image, 0, 1) * 255 + 0.5).astype(np.uint8)
    picture = Image.fromarray(data)
    if size and size != picture.width:
        picture = picture.resize((size, size), Image.LANCZOS)
    picture.save(OUT / f"{name}.webp", quality=quality, method=6, exact=picture.mode == "RGBA")
    print(f"{name:22}{picture.width:5}  {(OUT / f'{name}.webp').stat().st_size / 1024:6.0f} KB")


def arm(name, occlusion, roughness, size=512):
    save(f"{name}-arm", np.stack((occlusion, roughness, np.zeros_like(roughness)), -1), size, 88)


# ---- stone and concrete ----------------------------------------------------

def stone_grain(size, seed):
    """Sawn limestone: soft bedding, small shell pits and pale flecks."""
    bed = noise(size, 2.2, 2, 90, seed, (0.35, 1.6))
    cloud = noise(size, 2.6, 1, 24, seed + 1)
    fleck = noise(size, 0.4, 60, 260, seed + 2)
    pits = smooth(0.80, 0.92, noise(size, 0.9, 40, 190, seed + 3))
    tone = 1 + (bed - 0.5) * 0.09 + (cloud - 0.5) * 0.08 + (fleck - 0.5) * 0.12 - pits * 0.20
    return tone, pits


def limestone():
    size = 512
    tone, pits = stone_grain(size, 11)
    save("stone-d", rgb("c8b79c") * tone[..., None], quality=78)
    height = -pits * 0.0011 + noise(size, 1.2, 30, 200, 15) * 0.0005
    save("stone-n", normal_map(height, 1.2, 1.5), quality=90)


def ashlar():
    """Large sawn blocks, 1.2 x 0.6 m, with 6 mm recessed joints. Tile is 2.4 m."""
    size = 1024
    identity, edge, _, fv = blocks(size, 4, 2)
    edge = edge * 2.4
    tone, pits = stone_grain(size, 21)
    warm = per_block(identity, 8, 3)
    base = mix(rgb("b9a68a"), rgb("d3c4aa"), warm)
    joint = smooth(0.0075, 0.0035, edge)
    grime = smooth(0.55, 1, noise(size, 2.4, 1, 30, 25, (2.4, 0.5))) * 0.13
    drip = smooth(0.0, 0.18, 1 - fv) * 0.05
    color = base * (tone * (1 - grime - drip) * per_block(identity, 8, 4, 0.93, 1.05))[..., None]
    color = mix(color, rgb("6b5f50"), joint * 0.85)
    save("ashlar-d", color, quality=80)
    height = -joint * 0.005 - pits * 0.0010 + per_block(identity, 8, 5) * 0.001 * (1 - joint)
    save("ashlar-n", normal_map(height, 2.4, 1.3), quality=90)


def granite():
    size = 1024
    diffuse = grade(load("granite_tile_diff"), "4a4b50", 1.15, 0.5)
    fleck = noise(size, 0.2, 90, 400, 31)
    diffuse = diffuse * (1 + (fleck[..., None] - 0.5) * 0.36) + (smooth(0.9, 0.98, fleck) * 0.10)[..., None]
    save("granite-d", diffuse, quality=76)
    save("granite-n", load("granite_tile_nor_gl"), 512, 95)
    scan = load("granite_tile_arm")
    arm("granite", scan[..., 0], np.clip(scan[..., 1] * 0.72, 0.2, 1))


def concrete():
    save("concrete-d", grade(load("brushed_concrete_diff"), "8d8a84", 0.85, 0.6), quality=74)
    save("concrete-n", load("brushed_concrete_nor_gl"), 512, 90)
    board = grade(load("concrete_slab_wall_diff"), "85817a", 1.15, 0.6)
    normal = load("concrete_slab_wall_nor_gl")
    save("board-concrete-d", board, quality=74)
    save("board-concrete-n", normal, 512, 92)


def paving():
    """Flamed granite slabs, 1.2 x 0.6 m, tile 2.4 m, each slab cut from a different spot."""
    size = 1024
    identity, edge, _, _ = blocks(size, 4, 2)
    edge = edge * 2.4
    scan = grade(load("brushed_concrete_diff"), "6d6a6b", 0.8, 0.4)
    picked = np.zeros_like(scan)
    for block in range(8):
        shifted = np.roll(np.rot90(scan, block % 4), (block * 131, block * 257), (0, 1))
        picked[identity == block] = shifted[identity == block]
    fleck = noise(size, 0.3, 70, 330, 41)
    tone = per_block(identity, 8, 8, 0.80, 1.16) * (1 + (fleck - 0.5) * 0.34)
    joint = smooth(0.007, 0.003, edge)
    color = mix(picked * tone[..., None], rgb("2a2829"), joint * 0.9)
    save("paving-d", color, quality=78)
    lip = smooth(0.012, 0.004, edge)
    height = -joint * 0.004 - lip * 0.001 + fleck * 0.0006 + per_block(identity, 8, 9) * 0.0012 * (1 - joint)
    save("paving-n", normal_map(height, 2.4, 1.3), quality=88)
    rough = 0.62 + (fleck - 0.5) * 0.18 + per_block(identity, 8, 10, -0.08, 0.08) + joint * 0.25
    arm("paving", 1 - joint * 0.6, np.clip(rough, 0, 1))
    save("herringbone-d", grade(load("herringbone_pavement_diff"), "6a5d52", 1.0, 0.7), quality=74)
    save("herringbone-n", load("herringbone_pavement_nor_gl"), 512, 88)


def asphalt():
    size = 512
    stones = noise(size, 0.1, 50, 170, 51)
    wear = noise(size, 2.4, 1, 16, 52)
    color = mix(rgb("2b2c2f"), rgb("56565a"), smooth(0.55, 0.95, stones)) * (0.85 + wear * 0.3)[..., None]
    save("asphalt-d", color, quality=70)
    save("asphalt-n", normal_map(stones * 0.004, 1.5), quality=66)
    # Ballast roof: the same generator at a coarser grain, laid over dark membrane.
    gravel = noise(size, 1.1, 14, 200, 53)
    color = mix(rgb("34353a"), rgb("5f5e5d"), smooth(0.25, 0.95, gravel))
    save("roof-d", color * (0.86 + noise(size, 2.4, 1, 12, 54) * 0.26)[..., None], quality=68)
    save("roof-n", normal_map(gravel * 0.007, 1.5), quality=74)
    lumps = noise(size, 1.5, 4, 150, 55)
    color = mix(rgb("231a14"), rgb("4b392b"), lumps)
    chips = smooth(0.86, 0.94, noise(size, 0.6, 24, 90, 56, (0.5, 1.4)))
    save("soil-d", mix(color, rgb("7a5a3c"), chips * 0.7), quality=68)


# ---- brick, metal, wood ----------------------------------------------------

def brick():
    """Hand-made stock brick: 225 x 75 mm module, 10 mm joints, tile 1.8 m."""
    size, rows, columns = 1024, 24, 8
    wobble = [(noise(size, 1.8, 6, 90, seed) - 0.5) * 0.0032 for seed in (61, 62)]
    identity, edge, _, _ = blocks(size, rows, columns, wobble=wobble)
    edge = edge * 1.8
    count = rows * columns
    palette = np.array([rgb(c) for c in ("74443a", "7d4b3d", "663b33", "8a5644", "543632", "6f4137", "7a4a40", "453331")])
    choice = np.random.default_rng(6).choice(8, count, p=(.2, .2, .16, .1, .07, .14, .1, .03))
    grain = noise(size, 0.9, 20, 330, 63)
    cloud = noise(size, 2.0, 3, 60, 64)
    burn = smooth(0.72, 0.95, noise(size, 2.2, 3, 60, 65)) * 0.22
    color = palette[choice][identity] * per_block(identity, count, 7, 0.86, 1.12)[..., None]
    color = color * (1 + (grain - 0.5) * 0.40 + (cloud - 0.5) * 0.26 - burn)[..., None]
    face = smooth(0.0035, 0.0068, edge)
    mortar = rgb("7d766c") * (0.82 + grain * 0.3)[..., None]
    bloom = smooth(0.7, 1, noise(size, 2.6, 1, 14, 66)) * 0.22
    save("brick-d", mix(mix(mortar, color, face), rgb("b7aa9b"), bloom * face), quality=80)
    pits = smooth(0.82, 0.95, noise(size, 0.8, 40, 220, 67))
    height = face * (0.007 + per_block(identity, count, 8) * 0.002) - pits * face * 0.0016 + grain * 0.0007
    save("brick-n", normal_map(height, 1.8, 0.8), quality=80)


def corten():
    size = 512
    cloud = noise(size, 2.3, 1, 60, 71)
    grain = noise(size, 0.8, 30, 250, 72)
    drips = noise(size, 1.9, 3, 120, 73, (1.0, 6.0))
    color = mix(rgb("5f3525"), rgb("a8643b"), smooth(0.15, 0.9, drips * 0.35 + cloud * 0.65))
    color = mix(color, rgb("3a241c"), smooth(0.66, 0.95, noise(size, 2.2, 2, 90, 74)) * 0.55)
    save("corten-d", color * (0.86 + grain * 0.28)[..., None], quality=76)
    save("corten-n", normal_map(grain * 0.0016 + cloud * 0.004, 2.0), quality=88)


def metal():
    """Shared roughness breakup for painted and brushed metal."""
    size = 512
    smear = noise(size, 2.0, 2, 90, 81, (0.6, 1.3))
    brushed = noise(size, 0.6, 4, 250, 82, (0.04, 1.0))
    arm("metal", np.ones((size, size)), 0.40 + smear * 0.09 + (brushed - 0.5) * 0.10)


def walnut():
    """Vertical tongue-and-groove boards, 150 mm wide, tile 1.2 m."""
    size = 1024
    axis = (np.arange(size) + 0.5) / size
    u = np.broadcast_to(axis, (size, size))
    board = np.floor(u * 8).astype(int)
    fu = u * 8 - board
    veneer = np.rot90(grade(load("american_walnut_veneer_diff"), "69452d", 1.6, 0.8))
    picked = np.zeros_like(veneer)
    for index in range(8):
        mask = board == index
        picked[mask] = np.roll(veneer, (index * 211, index * 97), (0, 1))[mask]
    tone = np.random.default_rng(9).uniform(0.80, 1.16, 8)[board]
    warm = np.random.default_rng(10).uniform(0, 1, 8)[board]
    color = picked * tone[..., None] * mix(np.array([1, 1, 1.0]), np.array([1.05, 0.97, 0.90]), warm)
    edge = np.minimum(fu, 1 - fu) * 0.15
    groove = smooth(0.0045, 0.0015, edge)
    save("walnut-d", mix(color, rgb("1d110b"), groove * 0.92), quality=78)
    grain = np.rot90(load("american_walnut_veneer_diff")).mean(-1)
    height = -smooth(0.006, 0.0008, edge) * 0.004 + grain * 0.0012
    save("walnut-n", normal_map(height, 1.2, 1.4), 512, 92)


# ---- planting --------------------------------------------------------------

def bark():
    size = 512
    # Ridges run up the trunk, so stretch the noise vertically.
    ridge = np.abs(noise(size, 2.0, 4, 90, 91, (1.0, 5.0)) - 0.5) * 2
    crack = smooth(0.26, 0.04, ridge)
    grain = noise(size, 1.0, 20, 230, 92, (1, 2.5))
    color = mix(rgb("5d5046"), rgb("2a211b"), crack) * (0.8 + grain * 0.4)[..., None]
    moss = smooth(0.7, 0.95, noise(size, 2.2, 1, 20, 93)) * 0.4 * (1 - crack)
    save("bark-d", mix(color, rgb("5a6140"), moss), quality=72)
    save("bark-n", normal_map((1 - crack) * 0.012 + grain * 0.003, 0.9), quality=68)


def leaf(draw, base, angle, length, color, scale):
    """One pointed leaf: two shaded halves and a pale midrib."""
    c, s = math.cos(angle), math.sin(angle)
    width = length * 0.27
    profile = [(t / 10, math.sin(math.pi * (t / 10) ** 0.78) * width) for t in range(11)]
    place = lambda a, b: ((base[0] + a * c - b * s) * scale, (base[1] + a * s + b * c) * scale)
    spine = [place(t * length, 0) for t, _ in profile]
    for side, shade in ((1, 1.08), (-1, 0.88)):
        rim = [place(t * length, side * w) for t, w in profile]
        tone = tuple(int(np.clip(v * shade, 0, 1) * 255) for v in color)
        draw.polygon(spine + rim[::-1], fill=tone + (255,))
    rib = tuple(int(np.clip(v * 1.25, 0, 1) * 255) for v in color)
    draw.line(spine, fill=rib + (255,), width=max(1, int(scale * 1.3)))
    for t, w in profile[2:9]:
        for side in (1, -1):
            draw.line([place(t * length, 0), place(t * length + w * 0.8, side * w * 0.85)],
                      fill=tuple(int(np.clip(v * 0.84, 0, 1) * 255) for v in color) + (255,), width=max(1, scale // 2))


def leaves():
    """Four round leaf clusters in a 2 x 2 atlas with an alpha cut-out."""
    cell, scale = 512, 3
    rng = np.random.default_rng(14)
    atlas = np.zeros((cell * 2, cell * 2, 4))
    middle = np.array([cell / 2, cell / 2])
    for index in range(4):
        image = Image.new("RGBA", (cell * scale, cell * scale), (0, 0, 0, 0))
        draw = ImageDraw.Draw(image)
        spots = []
        for stem in range(13):
            angle = math.tau * (stem + rng.uniform(-0.3, 0.3)) / 13
            tip = middle + np.array([math.cos(angle), math.sin(angle)]) * rng.uniform(0.28, 0.39) * cell
            draw.line([tuple(middle * scale), tuple(tip * scale)], fill=(52, 42, 32, 255), width=3 * scale)
            spots += [(middle + (tip - middle) * t, angle) for t in np.linspace(0.12, 1, 11)]
        rng.shuffle(spots)
        for order, (point, angle) in enumerate(spots):
            depth = order / len(spots)
            for side in (-1, 0, 1):
                tint = mix(rgb("48613a"), rgb("80904f"), np.array(rng.uniform(0, 1) ** 1.6))
                if rng.random() < 0.05:
                    tint = rgb("8a7040")
                color = tint * (0.45 + 0.6 * depth) * rng.uniform(0.9, 1.1)
                turn = angle + side * rng.uniform(0.4, 1.3) + rng.uniform(-0.2, 0.2)
                leaf(draw, point, turn, rng.uniform(30, 50), color, scale)
        small = np.asarray(image.resize((cell, cell), Image.LANCZOS), dtype=float) / 255
        x, y = index % 2 * cell, index // 2 * cell
        atlas[y:y + cell, x:x + cell] = small
    # Bleed leaf colour under the cut-out so mipmaps do not grow a dark halo.
    solid = atlas[..., 3:] > 0.5
    fill = (atlas[..., :3] * solid).sum((0, 1)) / solid.sum()
    atlas[..., :3] = np.where(solid, atlas[..., :3], fill)
    print("leaf cover", round(float(solid.mean()), 3))
    save("leaves-d", atlas, quality=78)


# ---- skyline ---------------------------------------------------------------

def facade():
    """Distant office elevation: 12 bays by 12 floors, tile 38.4 m. Lit panes go in the emissive map."""
    size, count = 1024, 12
    rng = np.random.default_rng(15)
    axis = (np.arange(size) + 0.5) / size * count
    u, v = np.meshgrid(axis, axis)
    column, row = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - column, v - row
    pane = (smooth(0.05, 0.09, fu) * smooth(0.95, 0.91, fu)) * (smooth(0.20, 0.23, fv) * smooth(0.90, 0.87, fv))
    pane = pane * (1 - smooth(0.022, 0.012, np.abs(fu - 0.5)))
    wall = rgb("47444a") * (0.85 + noise(size, 2.2, 1, 80, 16) * 0.3)[..., None]
    sky = mix(rgb("171b24"), rgb("2d3444"), rng.uniform(0, 1, (count, count))[row, column])
    save("facade-d", mix(wall, sky, pane), 512, 74)
    lit = rng.random((count, count)) < 0.36
    lit[rng.integers(0, count, 2)] = True
    lamps = np.array([rgb(c) for c in ("ffb469", "ffd19a", "ff9d50", "d7e2ff")])
    color = lamps[rng.choice(4, (count, count), p=(.42, .3, .2, .08))] * rng.uniform(0.35, 1, (count, count))[..., None]
    # Ceilings are brighter than desks, and blinds cut off part of some panes.
    fall = 1.0 - 0.55 * smooth(0.23, 0.9, fv)
    blind = rng.uniform(0, 0.75, (count, count)) * (rng.random((count, count)) < 0.4)
    veil = 1 - 0.45 * (fv < (0.22 + 0.68 * blind[row, column]))
    clutter = 0.72 + 0.4 * noise(size, 0.9, 10, 200, 17)
    save("facade-e", color[row, column] * (lit[row, column] * pane * fall * veil * clutter)[..., None], quality=72)


def wash():
    """Baked lamplight for additive decals: a wall scallop on the left, a ground pool on the right."""
    size = 256
    v, u = np.mgrid[0:size, 0:size] / (size - 1)
    x, down = (u - 0.5) * 2, 1 - v
    spread = 0.16 + 0.80 * down ** 0.62
    scallop = np.exp(-(x / spread) ** 2 * 2.6) * np.exp(-down * 2.5) * smooth(0, 0.035, down)
    scallop = scallop * smooth(1, 0.72, np.abs(x)) * smooth(1, 0.7, down)
    radius = np.hypot(x, (v - 0.5) * 2)
    pool = np.exp(-(radius * 1.75) ** 2) * smooth(1, 0.6, radius)
    warm = np.concatenate((scallop / scallop.max(), pool), 1)[..., None]
    save("wash-d", (warm * np.array([1.0, 0.58, 0.27])) ** (1 / 2.2), quality=88)


GENERATORS = (limestone, ashlar, granite, concrete, paving, asphalt, brick, corten, metal, walnut, bark, leaves, facade, wash)

if __name__ == "__main__":
    if POLY is None or not POLY.is_dir():
        sys.exit(__doc__)
    OUT.mkdir(parents=True, exist_ok=True)
    wanted = set(sys.argv[2:])
    unknown = wanted - {generator.__name__ for generator in GENERATORS}
    if unknown:
        sys.exit(f"Unknown texture generators: {', '.join(sorted(unknown))}")
    for generator in GENERATORS:
        if not wanted or generator.__name__ in wanted:
            generator()
    files = list(OUT.glob("*.webp"))
    print(f"{len(files)} files, {sum(f.stat().st_size for f in files) / 1e6:.2f} MB")
