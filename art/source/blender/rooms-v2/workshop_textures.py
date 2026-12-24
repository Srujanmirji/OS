"""The Workshop's own textures: old brick, a sealed concrete floor and a pegboard.

    python3 workshop_textures.py <poly-haven-folder> [brick|slab|pegboard ...]
"""
import sys

import numpy as np

import textures as kit
from textures import arm, grade, load, mix, noise, normal_map, rgb, save, smooth

kit.OUT = kit.ROOT / "art/exports/rooms/workshop"

BRICKS = ("8a5c49", "7d5040", "936855", "74493b", "9b7461", "845848", "6a4538", "a07d69", "7a5547")


def brick():
    """Old soft reds in an English garden wall bond: three stretcher courses to one of headers. Tile 1.8 m."""
    size, rows, columns = 1024, 24, 8
    axis = (np.arange(size) + .5) / size
    u, v = np.meshgrid(axis, axis)
    row = np.floor(v * rows).astype(int)
    header = row % 4 == 3
    wide = np.where(header, columns * 2, columns)
    along = u * wide + np.where(header, .25, (row % 2) * .5)
    index = np.floor(along).astype(int) % wide
    identity = row * columns * 2 + index
    rng = np.random.default_rng(301)
    count = rows * columns * 2
    pick = lambda low, high: rng.uniform(low, high, count)[identity]
    # Distance in metres to the nearest edge of the brick, roughened so no arris is straight.
    ragged = (noise(size, 1.2, 8, 260, 302) - .5) * .007
    side = np.minimum(along % 1, 1 - along % 1) * 1.8 / wide
    course = np.minimum(v * rows % 1, 1 - v * rows % 1) * 1.8 / rows
    corner = .009
    edge = np.where((side < corner) & (course < corner), corner - np.hypot(corner - side, corner - course), np.minimum(side, course)) + ragged
    face = smooth(.0035, .0065, edge)
    grit = load("brushed_concrete_diff").mean(-1)
    grit = np.roll(grit / grit.mean(), 211, 1)
    fine, cloud = noise(size, .5, 60, 500, 303), noise(size, 1.8, 2, 60, 304)
    shades = np.array([rgb(name) for name in BRICKS])[rng.integers(len(BRICKS), size=count)]
    burnt = rng.random(count) < .035
    shades = np.where(burnt[:, None], shades * .66, shades)
    pits = smooth(.80, .95, noise(size, .7, 30, 300, 305))
    clay = shades[identity] * (pick(.88, 1.1) * (.80 + .20 * grit + (fine - .5) * .26 + (cloud - .5) * .22) * (1 - pits * .38))[..., None]
    lime = rgb("a89d8e") * (.74 + fine * .30 + (cloud - .5) * .24)[..., None]
    # Lime smears where the joints were pointed by hand, and soot settles on some courses.
    smear = smooth(.62, .95, noise(size, 1.6, 3, 90, 306)) * smooth(.030, .006, edge) * .55
    picture = mix(lime * (.62 + .38 * smooth(-.004, .004, edge))[..., None], mix(clay, rgb("b3a798"), smear), face)
    soot = smooth(.45, 1, noise(size, 2.2, 1, 12, 307)) * .20
    save("brick-d", picture * (1 - soot)[..., None], quality=52)
    height = face * .006 + pick(-.0012, .0012) * face + grit * .0008 + fine * .0009 - pits * .0014 * face
    save("brick-n", normal_map(height, 1.8, .9), 512, 78)


def slab():
    """Power-floated concrete, sealed years ago: trowel arcs, stains, fine cracks. Tile 4 m."""
    size = 1024
    y, x = np.mgrid[0:size, 0:size] / size
    scan = np.tile(grade(load("brushed_concrete_diff", 512), "8c867d", .75, .5), (2, 2, 1))
    cloud, blotch, fine = noise(size, 2.4, 1, 20, 311), noise(size, 1.7, 3, 60, 312), noise(size, .3, 90, 480, 313)
    rng = np.random.default_rng(314)
    trowel = np.zeros((size, size))
    for _ in range(70):
        dx, dy = ((v - rng.random() + .5) % 1 - .5 for v in (x, y))
        radius, reach = np.hypot(dx, dy), rng.uniform(.05, .13)
        sweep = np.arctan2(dy, dx) - rng.uniform(-np.pi, np.pi)
        trowel += np.exp(-((radius - reach) / .0035) ** 2) * smooth(-.4, .8, np.cos(sweep)) * rng.uniform(-1, 1)
    vein = np.abs(noise(size, 2.6, 1, 60, 315) - .5)
    crack = smooth(.0045, .0008, vein) * smooth(.60, .75, noise(size, 2.6, 1, 8, 316))
    spill = smooth(.62, .92, noise(size, 2.6, 2, 40, 317))
    drops = smooth(.955, .985, noise(size, 1.2, 14, 90, 318))
    tone = .90 + (cloud - .5) * .17 + (blotch - .5) * .13 + (fine - .5) * .10 + trowel * .05
    picture = scan * (tone * (1 - spill * .09) * (1 - drops * .12) * (1 - crack * .55))[..., None]
    warm = mix(np.array([1, 1, 1.]), np.array([1.05, .985, .90]), smooth(.4, .9, noise(size, 2.3, 1, 14, 319)))
    save("slab-d", picture * warm, quality=54)
    # Feet polish it, spills and dust dull it.
    dull = .42 + (cloud - .5) * .34 + (blotch - .5) * .24 + (fine - .5) * .08 + np.abs(trowel) * .10 - spill * .16 + crack * .3
    arm("slab", np.clip(dull, .22, 1), 1 - crack * .4, 512, 74)


def pegboard():
    """Four holes a side, 25 mm apart. Tile 0.1 m."""
    size = 128
    axis = (np.arange(size) + .5) / size * 4 % 1 - .5
    u, v = np.meshgrid(axis, axis)
    hole = smooth(.15, .11, np.hypot(u, v))
    rim = smooth(.21, .16, np.hypot(u, v)) * (1 - hole)
    fibre = noise(size, .6, 2, 60, 321)
    save("pegboard-d", mix(rgb("a98e6c") * (.88 + fibre * .2)[..., None] * (1 - rim * .2)[..., None], rgb("120d0a"), hole), quality=80)


if __name__ == "__main__":
    kit.POLY = kit.Path(sys.argv[1])
    for generator in (brick, slab, pegboard):
        if not sys.argv[2:] or generator.__name__ in sys.argv[2:]:
            generator()
