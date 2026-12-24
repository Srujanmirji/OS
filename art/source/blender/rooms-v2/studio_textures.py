"""The studio's own textures, beside its GLB. Shared ones come from textures.py.

    python3 studio_textures.py <poly-haven-folder> [name ...]      (system Python with numpy and Pillow)

oakfloor starts from the CC0 veneer scan; the rug and the wall prints are generated here from nothing.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import textures as tx
from textures import arm, load, mix, noise, normal_map, rgb, save, smooth, veneer

tx.OUT = tx.ROOT / "art/exports/rooms/studio"


def oakfloor():
    """Oiled oak boards, 160 mm wide and up to 2.4 m long, running along U. Tile 2.4 m."""
    size, rows = 1024, 15
    axis = (np.arange(size) + .5) / size
    u, v = np.meshgrid(axis, axis)
    row = np.floor(v * rows).astype(int)
    rng = np.random.default_rng(12)
    joint = rng.uniform(0, 1, rows)
    second = (joint + rng.uniform(.32, .68, rows)) % 1
    low, high = np.minimum(joint, second)[row], np.maximum(joint, second)[row]
    board = row * 2 + ((u > low) & (u < high))
    pick = lambda a, b: rng.uniform(a, b, rows * 2)[board]
    ends = np.minimum.reduce([np.abs(u - at + wrap) for at in (low, high) for wrap in (-1, 0, 1)]) * 2.4
    fv = v * rows - row
    edge = np.minimum(np.minimum(fv, 1 - fv) * .16, ends)
    source = veneer("a3835f", 1.45, .30, 61)
    across = ((fv * .16 / 1.1 * 1.9 + pick(0, 1)) % 1 * size).astype(int) % size
    along = ((u * 2.4 / 1.1 + pick(0, 1)) % 1 * size).astype(int) % size
    wood = source[across, along]
    # Every plank came from another tree: some are honey, some paler, a few darker.
    hue = mix(np.array([1.03, .995, .94]), np.array([.98, 1, 1.01]), pick(0, 1))
    wear, scratch = noise(size, 2.1, 1, 30, 63), noise(size, .5, 60, 500, 64, (16, .6))
    color = wood * hue * (pick(.88, 1.07) * (.94 + wear * .12) * (.985 + scratch * .03))[..., None]
    # Knots, a handful of them.
    for _ in range(6):
        cx, cy, r = rng.uniform(0, 1), rng.integers(rows), rng.uniform(.004, .009)
        dx = np.abs(u - cx)
        away = np.hypot(np.minimum(dx, 1 - dx) * .55, v - (cy + rng.uniform(.3, .7)) / rows)
        color = mix(color, rgb("4b3322"), smooth(r * 1.5, r * .35, away) * .5)
    gap = smooth(.0026, .0008, edge)
    save("oakfloor-d", mix(color, rgb("2e2115"), gap * .62), quality=76)
    height = -smooth(.0050, .0006, edge) * .0014 + wood.mean(-1) * .0016 + pick(0, 1) * .0005
    save("oakfloor-n", normal_map(height, 2.4, 1.3), 1024, 86)
    polish = noise(size, 2.3, 1, 26, 65)
    arm("oakfloor", np.clip(.62 + (polish - .5) * .36 + pick(-.07, .07) + gap * .3 + scratch * .05, 0, 1), 1 - gap * .6, 512, 74)


def limewash():
    """Hand-trowelled wall paint, neutral: broad sweeps, a little grain from the CC0 concrete scan. Tile 2.6 m."""
    size = 1024
    # Two directions of sweep, each where the painter happened to work that way.
    rising, level, where = noise(size, 1.9, 3, 90, 111, (.45, 1.8)), noise(size, 1.9, 3, 90, 112, (1.7, .5)), noise(size, 2.4, 1, 7, 113)
    sweep = rising + (level - rising) * smooth(.35, .65, where)
    cloud, stipple = noise(size, 2.0, 2, 24, 114), noise(size, .5, 120, 480, 115)
    scan = load("brushed_concrete_diff").mean(-1)
    soft = np.asarray(Image.fromarray((scan * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(24)), float) / 255
    tone = .95 + (cloud - .5) * .085 + (sweep - .5) * .075 + (stipple - .5) * .03 + np.clip(scan - soft, -.12, .12) * .30
    warm = mix(np.array([1.0, .992, .978]), np.array([.985, .992, 1.0]), cloud)
    save("limewash-d", warm * tone[..., None], quality=80)
    save("limewash-n", normal_map(sweep * .0035 + cloud * .004 + stipple * .00022, 2.6), 512, 88)


def loomrug():
    """A hand-knotted rug in faded ink blue: a border, broad brushed bands and years of footsteps. 2.9 x 2.1 m."""
    wide, tall = 1024, 1024
    y, x = np.mgrid[0:tall, 0:wide] / 1024
    drift, fine, abrash = noise(1024, 2.2, 1, 12, 71), noise(1024, .3, 120, 500, 72), noise(1024, 1.4, 2, 90, 73, (.25, 4))
    ink, slate, mist, bone = (rgb(c) for c in ("2d3a48", "4d5d69", "8d9797", "c2b9a6"))
    color = mix(ink, slate, smooth(.25, .75, abrash))
    # Overlapping washes. Each knot is either one colour or the other, so an edge frays into single knots.
    knot = noise(1024, .15, 150, 512, 74, (.55, 1.4))
    for cx, cy, w, h, tone, amount, seed in ((.34, .30, .46, .30, mist, .55, 81), (.70, .55, .40, .42, bone, .42, 82), (.30, .76, .42, .24, slate, .8, 83), (.76, .20, .28, .18, ink, .85, 84)):
        drawn = np.maximum(np.abs(x - cx) - w / 2, np.abs(y - cy) - h / 2) + (noise(1024, 2.2, 1, 40, seed, (.6, 1.6)) - .5) * .16
        inside = smooth(.30, .70, .5 - drawn / .075 + (knot - .5) * 1.1)
        color = mix(color, tone, inside * amount * (.55 + abrash * .6).clip(0, 1))
    edge = np.minimum(np.minimum(x, 1 - x) * 2.9, np.minimum(y, 1 - y) * 2.1)
    color = mix(color, bone, smooth(.004, .0, np.abs(edge - .11) - .008) * .75)
    color = mix(color, ink, smooth(.004, .0, np.abs(edge - .02) - .02) * .8)
    worn = smooth(.55, .95, drift) * .30
    color = mix(color, rgb("8f9290"), worn)
    knots = .5 + .25 * np.cos(x * 2 * np.pi * 290) + .25 * np.cos(y * 2 * np.pi * 256)
    save("loomrug-d", color * (.86 + knots * .14 + (fine - .5) * .20)[..., None], quality=80)


def _paper(size, seed, tone):
    return np.full((size, size, 3), rgb(tone)) * (.97 + noise(size, 1.0, 20, 400, seed) * .06)[..., None]


def _soft(draw_on, size, radius=0.8):
    mask = Image.new("L", (size * 2, size * 2), 0)
    draw_on(ImageDraw.Draw(mask), size * 2)
    return np.asarray(mask.resize((size, size), Image.LANCZOS).filter(ImageFilter.GaussianBlur(radius)), float) / 255


def _enso(n):
    """A circle in one pull of a wide dry brush. Works in the stroke's own axes, so the bristles follow the curve."""
    big = n * 2
    y, x = np.mgrid[0:big, 0:big] / big
    turn = (np.arctan2(y - .49, x - .5) / (2 * np.pi) + .62) % 1
    wobble = .012 * np.sin(turn * 7.1 + .6) + .006 * np.sin(turn * 17 + 2)
    width = .058 * (1 - .50 * smooth(.25, 1, turn)) * smooth(-.02, .03, turn) ** .5
    across = (np.hypot(x - .5, (y - .49) * 1.03) - .285 - wobble) / width
    bristles, blots = noise(1024, .7, 5, 420, 95, (1, 14)), noise(1024, 1.6, 3, 120, 94, (1, 3))
    at = ((turn * .98 * 1023).astype(int), np.clip((across * .5 + .5) * 700 + 160, 0, 1023).astype(int))
    # The brush runs dry along the way, first at its edges, and lifts off in a few last hairs.
    dry = -.25 + .80 * turn ** 1.3 + .22 * np.abs(across) ** 3 + .9 * smooth(.88, 1, turn)
    ink = smooth(dry - .05, dry + .05, bristles[at] * .8 + blots[at] * .2)
    ink = ink * smooth(1.02, .97, np.abs(across) + (blots[at] - .5) * .12)
    # He sets the brush down with a round, uneven end.
    ink = ink * smooth(0, .004, turn - .022 * across ** 2 - .012 * blots[at])
    spots = noise(big, .2, 90, 260, 96)
    spatter = smooth(.985, .995, spots) * smooth(3.2, 1, np.abs(across)) * .8
    whole = Image.fromarray((np.maximum(ink, spatter) * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS)
    return np.asarray(whole, float) / 255


def prints():
    """Six pictures, 3 x 2: arcs, contour lines, a leaf / a brushed ink circle, a coast after sunset, tall bands."""
    n = 768
    y, x = np.mgrid[0:n, 0:n] / n
    arcs = _paper(n, 91, "d9cdb8")
    for cx, cy, radius, tone in ((.36, .62, .30, "2c3b49"), (.36, .62, .20, "b0663c"), (.36, .62, .10, "d9cdb8"), (.70, .30, .17, "8b8f7a")):
        shape = _soft(lambda d, s, c=(cx, cy, radius): d.pieslice([(c[0] - c[2]) * s, (c[1] - c[2]) * s, (c[0] + c[2]) * s, (c[1] + c[2]) * s], 180, 360, fill=255), n)
        arcs = mix(arcs, rgb(tone), shape * .93)
    arcs = mix(arcs, rgb("2c3b49"), _soft(lambda d, s: d.rectangle([.06 * s, .665 * s, .92 * s, .675 * s], fill=255), n))

    hills = noise(n, 2.9, 1, 9, 92)
    lines = np.abs((hills * 22) % 1 - .5) * 2
    slope = np.hypot(*np.gradient(hills * 22)) + 1e-4
    contour = smooth(2.2, .8, (1 - lines) / 2 / slope)
    contour = mix(_paper(n, 93, "28343d"), rgb("cdbf9f"), contour * .8)

    ink = mix(_paper(n, 96, "e2dac9"), rgb("1f1f22"), _enso(n) * .95)

    swell = noise(n, 1.5, 2, 200, 97, (5, .35))
    sky = mix(np.broadcast_to(rgb("2f3f55"), (n, n, 3)), rgb("d39a72"), smooth(.05, .56, y + (noise(n, 2.4, 1, 20, 98, (2, .4)) - .5) * .12) ** 1.6)
    water = mix(np.broadcast_to(rgb("9a6f58"), (n, n, 3)), rgb("16202c"), smooth(.56, .98, y)) * (.72 + swell * .5)[..., None]
    coast = np.where((y < .56)[..., None], sky, water)
    ridge = .56 - .075 * smooth(.35, 1, x) * (.6 + noise(n, 2.2, 2, 60, 99)[0] * .8)
    coast = mix(coast, rgb("1b2230"), smooth(-.004, .004, y - ridge) * smooth(.562, .556, y))

    # A pressed leaf, and three bands of dry colour.
    leaf = _paper(n, 101, "d7d0bf")
    up = (.92 - y) / .80
    across = (x - .5 - .05 * np.sin(up * 3)) / np.maximum(.30 * np.sin(np.pi * np.clip(up, 0, 1) ** .8), 1e-3)
    inside = smooth(1, .985, np.abs(across)) * (up > 0) * (up < 1)
    veins = np.abs((up * 13 - np.abs(across) * 2.6) % 1 - .5) * 2
    cut = np.maximum(smooth(.80, .94, veins), smooth(.030, .012, np.abs(across)))
    dabs = noise(n, 1.3, 4, 200, 102, (.6, 2))
    leaf = mix(leaf, mix(rgb("3e5547"), rgb("6d8068"), dabs), inside * (1 - cut) * (.80 + dabs * .2))
    bands = _paper(n, 103, "e3d9c6")
    grain = noise(n, .8, 8, 300, 104, (3, .5))
    for left, right, top, tone, seed in ((.12, .36, .30, "31465a", 105), (.38, .62, .12, "c08a4c", 106), (.64, .88, .44, "7e4634", 107)):
        torn = (noise(n, 1.4, 2, 90, seed) - .5) * .018
        shape = smooth(.004, -.004, np.maximum(np.abs(x - (left + right) / 2) - (right - left) / 2, np.maximum(top - y, y - .90)) + torn)
        bands = mix(bands, rgb(tone), shape * smooth(-.15, .45, grain) * .94)
    sheet = np.concatenate([np.concatenate(row, 1) for row in ((arcs, contour, leaf), (ink, coast, bands))], 0)
    save("prints-d", sheet, quality=80)


CITY_GLOW = 1.3  # The finish "City" shines this many times white, so that lit windows keep their colour.


def city(path):
    """The render of studio_city.py, graded from dusk to night: the haze turns blue and lit windows stay warm."""
    found = np.load(path)
    bright = found.mean(-1, keepdims=True)
    lamps = smooth(.10, .34, bright)
    found = found * mix(np.array([.40, .66, 1.08]), np.array([1.15, 1.0, .82]), lamps[..., 0])
    light = np.clip(found * (.55 + 1.5 * np.sqrt(bright)) / CITY_GLOW, 0, 1)
    coded = np.where(light <= .0031308, light * 12.92, 1.055 * np.maximum(light, 1e-9) ** (1 / 2.4) - .055)
    # A long evening gradient shows bands without a little noise.
    coded += np.random.default_rng(1).uniform(-.5, .5, coded.shape[:2])[..., None] / 255
    picture = Image.fromarray((np.clip(coded, 0, 1) * 255 + .5).astype(np.uint8))
    picture.save(tx.OUT / "nightcity-d.webp", quality=82, method=6)
    print(f"nightcity-d      {picture.size}  {(tx.OUT / 'nightcity-d.webp').stat().st_size / 1024:6.0f} KB")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--city"]:
        sys.exit(city(sys.argv[2]))
    for name in sys.argv[2:] or ("oakfloor", "limewash", "loomrug", "prints"):
        globals()[name]()
