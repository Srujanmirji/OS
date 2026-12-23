"""Everything outdoors except the four buildings: paving, planting, street furniture and the city.

Built in campus coordinates (Blender x, y = game x, -z). city.py draws everything beyond the lawns.

Ground levels, each 8 mm above the last: field -0.006, bands, paths, circle, medallion, brass, light pools.
Overlays stop at the building footprints, so they never show through a lobby floor.

Wind: every Foliage card carries its sway in whole-number UV offsets, which RepeatWrapping makes invisible:
    float sway = floor(uv.x);  // 0 still .. 3 crown edge
    float phase = floor(uv.y); // 0 .. 7, the card's place in the gust
COLOR_0 alpha cannot carry it, because three multiplies it into the alpha test.

build_campus.py exports colliders() for the parts that stand on the walking area.
"""
import math
import random
import sys

from mathutils import Matrix, Vector

from city import shade, skyline
from kit import UNSHADED
from mesh import CORE, HIGH, LOW, Geometry

WIDTH, HEIGHT, DEPTH = 40, 9, 30

GROUND = ("Paving", "Light paving", "Asphalt", "Kerb", "Lawn")
FIELD, BAND, PATH, CIRCLE, MEDAL, BRASS, POOL = (-0.006 + 0.008 * step for step in range(7))

PLAZA_EDGE, LAWN_EDGE = 29.0, 39.75
CIRCLE_RADIUS = 7.2
PATH_HALF = 1.95
BAND_LINES = (9.6, 17.4, 24.0)
PLANTER, PLANTER_HALF, PLANTER_RISE = 13.5, 3.0, 0.46
BOLLARDS = tuple((run, side * 2.28) for run in (8.9, 12.0, 15.1) for side in (-1, 1))
# (angle from the diagonal in degrees, distance): a pair of benches flanks each lamp.
BENCH_SPOTS = ((-15.5, 9.35), (15.5, 9.35))
BIN_SPOTS = ((-24.5, 9.45), None, (24.5, 9.45), None)
RACK = (-18.2, 8.1)
GROVES = ((33.6, 33.2), (-33.0, 34.0), (-34.2, -33.4), (33.4, -34.2))
# Off every line from a visitor to a door sign, and in open sky from the spawn. The check script tests the first part.
SIGNPOST = (-6.9, 3.6)
# Finger plates: centre heights by building order in buildings.ts, then the plate itself. All hang above the follow camera.
BOARD_HEIGHTS, BOARD, BOARD_CENTRE = (3.93, 3.52, 3.11, 2.70), (1.20, 0.375, 0.05), 0.72

# Leaves stay above this. The follow camera rides about 2.2 m up and floats over the planters.
CANOPY = 3.05

DARK, SLATE, PALE = (0.50, 0.51, 0.54), (0.72, 0.73, 0.76), (1.0, 0.98, 0.95)


def yaw_out(item):
    """Turn that points local +Y from the plaza centre towards a building."""
    x, _, z = item["position"]
    return math.atan2(-x, -z)


def reach(item):
    x, _, z = item["position"]
    return math.hypot(x, z) - item["size"][2] / 2


def footprints(kit):
    boxes = []
    for item in kit.buildings.values():
        (x, _, z), (width, _, depth) = item["position"], item["size"]
        if abs(math.sin(item["facing"])) > 0.5:
            width, depth = depth, width
        boxes.append((x - width / 2, x + width / 2, -z - depth / 2, -z + depth / 2))
    return boxes


def benches():
    """(x, y, yaw) of the eight free-standing benches, all facing the medallion."""
    spots = []
    for quarter in range(4):
        for offset, distance in BENCH_SPOTS:
            angle = math.radians(45 + 90 * quarter + offset)
            spots.append((math.cos(angle) * distance, math.sin(angle) * distance, angle + math.pi / 2))
    return spots


def bins():
    spots = []
    for quarter, spot in enumerate(BIN_SPOTS):
        if spot:
            angle = math.radians(45 + 90 * quarter + spot[0])
            spots.append((math.cos(angle) * spot[1], math.sin(angle) * spot[1]))
    return spots


def colliders(kit):
    """Boxes the game needs besides those it has: centre, half size and yaw in game axes (metres, Y up).

    Boxes end below 1.25 m, where the camera's own test starts. They stop the visitor without jerking the camera in.
    """
    boxes = []

    def box(name, x, y, half, yaw=0.0):
        boxes.append({"name": name, "position": [round(x, 3), half[1], round(-y, 3)], "half": list(half), "yaw": round(yaw, 4)})

    for x in (-PLANTER, PLANTER):
        for y in (-PLANTER, PLANTER):
            # Two crossed boxes and two diagonal ones follow the rounded corners of the wall.
            long, short = PLANTER_HALF + 0.05, PLANTER_HALF - 0.80
            box("planter", x, y, (long, 0.25, short))
            box("planter", x, y, (short, 0.25, long))
            for turn in (math.pi / 4, -math.pi / 4):
                box("planter", x, y, (3.9, 0.25, 0.35), turn)
    for x, y, yaw in benches():
        box("bench", x, y, (1.0, 0.24, 0.24), yaw)
    for x, y in bins():
        box("bin", x, y, (0.24, 0.45, 0.24))
    for item in kit.buildings.values():
        turn = Matrix.Rotation(yaw_out(item), 3, "Z")
        for run, side in BOLLARDS:
            spot = turn @ Vector((side, run, 0))
            box("bollard", spot.x, spot.y, (0.07, 0.46, 0.07))
    for x, y in GROVES:
        box("grove tree", x, y, (0.17, 0.6, 0.17))
    shrubs = [(spot, size) for index in range(len(GROVES)) for is_shrub, spot, size, _ in grove_plants(index) if is_shrub]
    shrubs += [(spot, size) for bed in wall_beds() for kind, spot, size, _ in bed["plants"] if kind == "shrub"]
    for (x, y), size in shrubs:
        box("shrub", x, y, (round(size * 0.75, 3), round(size * 0.6, 3), round(size * 0.75, 3)))
    # Long enough for the handlebars, and it closes the gap to the Workshop's side wall.
    box("bike rack", RACK[0], RACK[1] - 0.05, (0.95, 0.5, 2.05))
    box("signpost", *SIGNPOST, (0.14, 0.6, 0.14))
    return boxes


def check_routes(kit, clear=0.35):
    """Fail the build if anything solid stands on the spawn, a doorstep or a path, with room for the player's body."""
    spots = [(0.0, 4.0)]
    for item in kit.buildings.values():
        (x, _, z), end = item["position"], reach(item)
        size = math.hypot(x, z)
        spots += [(x / size * run / 10, z / size * run / 10) for run in range(15, int(end * 10))]
        # The full 3.9 m width, not just its middle.
        spots += [(x / size * run - z / size * side, z / size * run + x / size * side) for run in range(8, int(end)) for side in (-1.55, 1.55)]
    for part in colliders(kit):
        (x, _, z), (half_x, _, half_z), yaw = part["position"], part["half"], part["yaw"]
        for px, pz in spots:
            # Game yaw turns about Y, so undo it before comparing with the box.
            dx, dz = px - x, pz - z
            across, along = dx * math.cos(yaw) - dz * math.sin(yaw), dx * math.sin(yaw) + dz * math.cos(yaw)
            if abs(across) < half_x + clear and abs(along) < half_z + clear:
                raise ValueError(f"{part['name']} at ({x}, {z}) blocks the way at ({px:.1f}, {pz:.1f})")


# ---- small helpers ----------------------------------------------------------

def subtract(rect, hole):
    x0, x1, y0, y1 = rect
    a0, a1, b0, b1 = hole
    if a0 >= x1 or a1 <= x0 or b0 >= y1 or b1 <= y0:
        return [rect]
    pieces = [(x0, a0, y0, y1), (a1, x1, y0, y1), (max(x0, a0), min(x1, a1), y0, b0), (max(x0, a0), min(x1, a1), b1, y1)]
    return [p for p in pieces if p[1] - p[0] > 1e-3 and p[3] - p[2] > 1e-3]


def rect(m, finish, x0, x1, y0, y1, z, holes=(), **options):
    pieces = [(x0, x1, y0, y1)]
    for hole in holes:
        pieces = [left for piece in pieces for left in subtract(piece, hole)]
    for a, b, c, d in pieces:
        m.slab(finish, [(a, c), (b, c), (b, d), (a, d)], z, **options)


def ring(m, finish, inner, outer, z, segments=64, tint=(1, 1, 1), turn=False, span=(0, math.tau), courses=1):
    """Flat ring whose texture follows the curve, so slabs fan out around the centre."""
    tile = m.tiles.get(finish) or 1
    share = (span[1] - span[0]) / math.tau
    across = max(1, round((inner + outer) * math.pi * share / tile))
    points, uvs = [], []
    for step in range(segments + 1):
        angle = span[0] + (span[1] - span[0]) * step / segments
        for radius in (inner, outer):
            points.append((math.cos(angle) * radius, math.sin(angle) * radius, z))
            uv = (step / segments * across, (radius - inner) / tile * courses)
            uvs.append(uv[::-1] if turn else uv)
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(segments)]
    m.add(finish, points, faces, [(0, 0, 1)] * len(points), uvs, tint=tint)


def limb(m, path, radii, sides, finish="Bark"):
    """Tapered round branch with smooth normals and bark running along it."""
    path = [Vector(p) for p in path]
    points, normals, uvs, faces, run = [], [], [], [], 0.0
    side = (path[1] - path[0]).orthogonal().normalized()
    girth = max(1, round(math.tau * radii[0] / 0.9 * 2)) / 2
    for i, (point, radius) in enumerate(zip(path, radii)):
        along = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = (side - along * side.dot(along)).normalized()
        other = along.cross(side)
        run += (point - path[i - 1]).length if i else 0
        for j in range(sides + 1):
            angle = math.tau * j / sides
            normal = side * math.cos(angle) + other * math.sin(angle)
            points.append(point + normal * radius)
            normals.append(normal)
            uvs.append((j / sides * girth, run / 0.9))
    width = sides + 1
    for i in range(len(path) - 1):
        faces += [(i * width + j, i * width + j + 1, (i + 1) * width + j + 1, (i + 1) * width + j) for j in range(sides)]
    m.add(finish, points, faces, normals, uvs)


BROAD, FINE, TUFT, CLIPPED = (0, 0), (1, 0), (0, 1), (1, 1)


def card(m, cell, root, along, facing, length, width, normal, tint, sway=0, phase=0):
    """One cut-out card that grows from `root` along `along`. Its normals fan out so clumps light as volumes."""
    along = along.normalized()
    right = along.cross(facing)
    right = right.normalized() if right.length > 1e-4 else along.orthogonal().normalized()
    left, low, inset = cell[0] / 2 + sway, 1 - (cell[1] + 1) / 2 + phase, 0.003
    points, uvs, normals = [], [], []
    for a, b in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
        points.append(root + right * a * width / 2 + along * b * length)
        uvs.append((left + inset + (a + 1) / 2 * (0.5 - 2 * inset), low + inset + b * (0.5 - 2 * inset)))
        normals.append((normal + right * a * 0.35 + along * (b - 0.4) * 0.5).normalized())
    m.add("Foliage", points, [(0, 1, 2, 3)], normals, uvs, tint=tint)


def alternate(m, index):
    """Every second card belongs to High only; parts already inside m.high() stay there."""
    return m.level(HIGH if index % 2 else m.tier)


# ---- paving -----------------------------------------------------------------

def paving(m, kit):
    holes = footprints(kit)
    edge = PLAZA_EDGE
    m.slab("Asphalt", [(math.cos(i * math.tau / 32) * 126, math.sin(i * math.tau / 32) * 126) for i in range(32)], -0.06, tint=(0.8, 0.8, 0.85))
    lines = sorted({-edge, edge, *BAND_LINES, *(-v for v in BAND_LINES), 0})
    rng = random.Random(5)
    for a, b in zip(lines, lines[1:]):
        for c, d in zip(lines, lines[1:]):
            # Neighbouring bays lay their slabs at right angles, as a paving contractor would.
            tone = rng.uniform(0.90, 1.0)
            m.slab("Paving", [(a, c), (b, c), (b, d), (a, d)], FIELD, turn=(lines.index(a) + lines.index(c)) % 2 == 0, tint=(tone, tone, tone))
    cross = [(-PATH_HALF, PATH_HALF, -18.6, 18.6), (-18.6, 18.6, -PATH_HALF, PATH_HALF)]
    north_south = [(at - 0.3, at + 0.3, -edge, edge) for line in BAND_LINES for at in (-line, line)]
    for x0, x1, y0, y1 in north_south:
        rect(m, "Paving", x0, x1, y0, y1, BAND, holes + cross, tint=DARK, turn=True)
        rect(m, "Paving", y0, y1, x0, x1, BAND, holes + cross + north_south, tint=DARK)
    aprons(m, kit)
    for item in kit.buildings.values():
        with m.at(yaw=yaw_out(item)):
            path(m, reach(item))


def aprons(m, kit):
    """Granite course round each building, darker at the wall so walls meet the ground without floating."""
    for item in kit.buildings.values():
        (x, _, z), (width, _, depth) = item["position"], item["size"]
        with m.at((x, -z, 0), item["facing"]):
            skirt(m, width / 2, depth / 2, 0.62, PATH, gap=PATH_HALF)


def skirt(m, half_x, half_y, wide, z, gap=0.0):
    """Paving course around a box, with its inner edge shaded. `gap` leaves the path free on the -Y side."""
    inner = [(-half_x, -half_y), (half_x, -half_y), (half_x, half_y), (-half_x, half_y)]
    outer = [(-half_x - wide, -half_y - wide), (half_x + wide, -half_y - wide), (half_x + wide, half_y + wide), (-half_x - wide, half_y + wide)]
    for i in range(4):
        j = (i + 1) % 4
        pieces = [(0, 1)] if i or not gap else [(0, 0.5 - gap / 2 / half_x), (0.5 + gap / 2 / half_x, 1)]
        for a, b in pieces:
            corner = lambda ends, t: Vector((*ends[i], z)).lerp(Vector((*ends[j], z)), t)
            wide_t = lambda t: t if t in (0, 1) else (t * 2 * half_x + wide) / (2 * half_x + 2 * wide)
            points = [corner(outer, wide_t(a)), corner(outer, wide_t(b)), corner(inner, b), corner(inner, a)]
            m.quad("Paving", *points, turn=i % 2 == 0, tint=[(0.62,) * 3, (0.62,) * 3, (0.26, 0.26, 0.28), (0.26, 0.26, 0.28)])


def slot_drain(m, x, y0, y1, z):
    """Slot channel: a dark gap between two steel lips."""
    m.slab("Blackened steel", [(x - 0.06, y0), (x + 0.06, y0), (x + 0.06, y1), (x - 0.06, y1)], z, tint=(0.12, 0.12, 0.13))
    for side in (-1, 1):
        a, b = sorted((x + side * 0.012, x + side * 0.055))
        m.slab("Brushed steel", [(a, y0), (b, y0), (b, y1), (a, y1)], z + 0.008, tint=(0.55, 0.56, 0.6))


def path(m, end):
    """One approach in local axes: +Y runs from the plaza circle to a door."""
    start = CIRCLE_RADIUS + 0.02
    m.slab("Light paving", [(-1.35, start), (1.35, start), (1.35, end), (-1.35, end)], PATH)
    for side in (-1, 1):
        a, b = sorted((side * 1.35, side * PATH_HALF))
        m.slab("Paving", [(a, start), (b, start), (b, end), (a, end)], PATH, tint=SLATE)
        a, b = sorted((side * 1.325, side * 1.375))
        m.slab("Bronze", [(a, start - 0.3), (b, start - 0.3), (b, end), (a, end)], BRASS)
        slot_drain(m, side * (PATH_HALF + 0.06), start + 0.1, end - 0.7, PATH + 0.008)
        run = start + 0.9
        while run < end - 1.0:
            # Flush amber lenses in bronze frames pick out the way to the door after dark.
            x = side * 1.66
            m.slab("Bronze", [(x - 0.05, run - 0.21), (x + 0.05, run - 0.21), (x + 0.05, run + 0.21), (x - 0.05, run + 0.21)], MEDAL)
            m.slab("Amber light", [(x - 0.026, run - 0.18), (x + 0.026, run - 0.18), (x + 0.026, run + 0.18), (x - 0.026, run + 0.18)], BRASS, tint=(0.8, 0.8, 0.8))
            run += 1.55
    run = start + 2.45
    while run < end - 1.4:
        # A pale stone inlay between two bronze lines.
        for low, high, finish, z in ((-0.075, 0.075, "Paving", CIRCLE), (-0.095, -0.075, "Bronze", MEDAL), (0.075, 0.095, "Bronze", MEDAL)):
            m.slab(finish, [(-1.32, run + low), (1.32, run + low), (1.32, run + high), (-1.32, run + high)], z)
        run += 3.1


def circle(m):
    """Fanned slabs in three courses, a graduated brass ring, a slot drain and the compass medallion."""
    ring(m, "Paving", 1.62, 4.02, CIRCLE, 64, tint=PALE)
    ring(m, "Paving", 4.02, 4.38, CIRCLE, 64, tint=DARK, turn=True)
    ring(m, "Paving", 4.38, 6.78, CIRCLE, 64, tint=(0.88, 0.88, 0.90))
    ring(m, "Paving", 6.78, CIRCLE_RADIUS - 0.12, CIRCLE, 64, tint=DARK)
    ring(m, "Blackened steel", CIRCLE_RADIUS - 0.12, CIRCLE_RADIUS + 0.03, CIRCLE, 64, tint=(0.12, 0.12, 0.13))
    for inner, outer in ((CIRCLE_RADIUS - 0.115, CIRCLE_RADIUS - 0.065), (CIRCLE_RADIUS - 0.025, CIRCLE_RADIUS + 0.025)):
        ring(m, "Brushed steel", inner, outer, MEDAL, 64, tint=(0.55, 0.56, 0.6))
    ring(m, "Bronze", 4.18, 4.225, BRASS, 64)
    ring(m, "Paving", 0.0, 1.62, MEDAL, 48, tint=(0.34, 0.35, 0.38))
    ring(m, "Bronze", 1.50, 1.58, BRASS, 48)
    ring(m, "Bronze", 1.05, 1.075, BRASS, 48)
    for index in range(72):
        angle = math.tau * index / 72
        if index % 18 in (17, 0, 1):
            continue
        long = 0.30 if index % 9 == 0 else 0.16 if index % 3 == 0 else 0.09
        flat_bar(m, angle, 6.66 - long, 6.66, 0.035 if index % 9 else 0.06)
    # Long points aim at the four doors; each is split along its spine into a bright and a dark face.
    for index in range(8):
        angle = math.tau * index / 8
        length, width = (1.46, 0.23) if index % 2 == 0 else (0.98, 0.15)
        z = BRASS + (0.008 if index % 2 == 0 else 0)
        out, across = Vector((math.cos(angle), math.sin(angle), 0)), Vector((-math.sin(angle), math.cos(angle), 0))
        shoulder = out * width * 1.15
        for side, tone in ((1, 1.0), (-1, 0.42)):
            points = [Vector((0, 0, z)), out * length + Vector((0, 0, z)), shoulder + across * side * width / 1.6 + Vector((0, 0, z))]
            m.add("Bronze", points, [(0, 1, 2)], [(0, 0, 1)] * 3, tint=(tone,) * 3)
    m.lathe("Bronze", ((0.14, 0.0), (0.13, 0.008), (0.0, 0.012)), (0, 0, BRASS + 0.012), 24)


def flat_bar(m, angle, inner, outer, width, finish="Bronze", z=BRASS):
    out, across = Vector((math.cos(angle), math.sin(angle))), Vector((-math.sin(angle), math.cos(angle)))
    m.slab(finish, [out * inner - across * width / 2, out * outer - across * width / 2, out * outer + across * width / 2, out * inner + across * width / 2], z)


def lawns(m):
    m.lod(lambda: turf(m, (0, 0.9, 2.6, 4.6, 6.6, 8.4, 9.6)), lambda: turf(m, (0, 0.9, 9.6)))
    corners = [(-PLAZA_EDGE, -PLAZA_EDGE), (PLAZA_EDGE, -PLAZA_EDGE), (PLAZA_EDGE, PLAZA_EDGE), (-PLAZA_EDGE, PLAZA_EDGE)]
    m.extrude("Kerb", ((0.15, -0.02), (0.15, 0.028), (0.14, 0.034), (0.01, 0.034), (0, 0.028), (0, -0.01)), corners, closed=True)


def turf(m, stops):
    """The lawn ring, mown in stripes that run from the plaza to the wall, with worn and damp patches."""
    inner, outer = PLAZA_EDGE + 0.14, LAWN_EDGE + 0.15  # The turf runs in under the wall, so the joint never shows wet ground.
    waves = ((0.21, 0.13, 0.4), (-0.16, 0.27, 2.1), (0.47, -0.38, 4.0), (0.83, 0.71, 1.3))

    def tone(x, y, stripe):
        away = max(abs(x), abs(y))
        patch = sum(math.sin(x * u + y * v + p) for u, v, p in waves) / len(waves)
        # Turf thins and darkens where it meets the kerb and the wall.
        rim = min(1, (away - inner) / 0.9, (LAWN_EDGE - away) / 1.2)
        level = (0.76 + 0.24 * patch) * (1 + 0.20 * stripe) * (0.62 + 0.38 * max(0, rim))
        return (level * (1 + 0.20 * patch), level, level * (1 - 0.12 * patch))

    depths = [inner + stop for stop in stops] + [outer]
    for side, end in ((0, outer), (1, inner), (2, outer), (3, inner)):
        turn = Matrix.Rotation(side * math.pi / 2, 2)
        count = round(end * 2 / 1.7)
        for index in range(count):
            edges = [-end + end * 2 * (index + step) / count for step in (0, 1)]
            spots = [turn @ Vector((x, y)) for y in depths for x in edges]
            faces = [(row * 2, row * 2 + 1, row * 2 + 3, row * 2 + 2) for row in range(len(depths) - 1)]
            m.add("Lawn", [(p.x, p.y, -0.012) for p in spots], faces, [(0, 0, 1)] * len(spots), tint=[tone(p.x, p.y, 1 if index % 2 else -1) for p in spots])


def wall_beds():
    """Planted beds along the boundary wall, three a side: their turn, middle, reach and plants in campus coordinates."""
    beds = []
    for index in range(12):
        side, rng = index // 3, random.Random(4100 + index)
        turn = Matrix.Rotation(side * math.pi / 2, 2)
        middle, reach = (index % 3 - 1) * 23.5 + rng.uniform(-3.0, 3.0), rng.uniform(3.0, 4.4)
        plants = []
        for kind, count, near, far, sizes in (("tall", 9, 0.35, 0.75, (0.75, 1.10)), ("shrub", 4, 0.80, 1.15, (0.42, 0.62)), ("low", 13, 1.05, 1.70, (0.34, 0.52))):
            for step in range(count):
                share = (step + rng.uniform(0.2, 0.8)) / count * 2 - 1
                # The bed tapers towards its ends.
                deep = rng.uniform(near, far) * (1 - 0.45 * share * share)
                plants.append((kind, tuple(turn @ Vector((middle + share * reach * 0.94, LAWN_EDGE - deep))), rng.uniform(*sizes), index * 50 + len(plants)))
        beds.append({"turn": turn, "middle": middle, "reach": reach, "plants": plants})
    return beds


def meadow(m):
    """Planted beds under the wall, a ragged edge of longer grass, and fallen leaves."""
    for bed in wall_beds():
        rim = [(bed["middle"] - math.cos(t * math.pi / 12) * bed["reach"], LAWN_EDGE - 0.25 - math.sin(t * math.pi / 12) ** 0.6 * 1.55) for t in range(13)]
        outline = [bed["turn"] @ Vector(spot) for spot in [*rim, (bed["middle"] + bed["reach"], LAWN_EDGE + 0.1), (bed["middle"] - bed["reach"], LAWN_EDGE + 0.1)]]
        m.slab("Bark", outline, -0.002, tint=(0.62, 0.53, 0.44))
        for kind, spot, size, seed in bed["plants"]:
            if kind == "tall":
                grasses(m, *spot, -0.03, size, seed, 6)
            elif kind == "shrub":
                shrub(m, *spot, -0.02, size, size * 1.35, seed, 14, CLIPPED if seed % 3 else FINE, (0.86, 0.95, 0.80) if seed % 3 else (1.0, 0.84, 0.58))
            else:
                grasses(m, *spot, -0.03, size, seed, 4, (0.66, 0.80, 0.52))
    rng = random.Random(818)
    with m.high():
        for side in range(4):
            with m.at(yaw=side * math.pi / 2):
                # The mower never reaches the kerb or the wall.
                for at, out, tall in ((PLAZA_EDGE + 0.17, 1, (0.07, 0.17)), (LAWN_EDGE - 0.02, -1, (0.12, 0.34))):
                    run = -at
                    while run < at:
                        # It grows in drifts, with worn gaps between them.
                        thick = 0.5 + 0.5 * math.sin(run * 0.83 + side * 2.1) * math.sin(run * 0.31 + at)
                        size = (tall[0] + (tall[1] - tall[0]) * thick) * rng.uniform(0.7, 1.2)
                        card(m, TUFT, Vector((run, at + out * rng.uniform(0, 0.10 + 0.16 * thick), -0.02)), Vector((rng.uniform(-0.25, 0.25), out * 0.25, 1)),
                             Vector((rng.uniform(-0.9, 0.9), -1, 0)), size, rng.uniform(0.40, 0.62), Vector((0, -0.2, 1)), shade((0.36, 0.60, 0.34), rng.uniform(0.60, 1.0)), 0, 0)
                        run += rng.uniform(0.16, 0.30) if thick > 0.45 else rng.uniform(0.5, 1.6)
        # Leaves gather under the street trees and against the kerb.
        for index in range(230):
            side, run = index % 4, rng.uniform(-38.5, 38.5)
            deep = PLAZA_EDGE + 0.25 + abs(rng.gauss(0, 0.5)) if index % 3 == 0 else LAWN_EDGE - 0.1 - abs(rng.gauss(0, 2.6))
            turn = rng.uniform(0, math.tau)
            with m.at(yaw=side * math.pi / 2):
                size = rng.uniform(0.22, 0.42)
                card(m, BROAD, Vector((run, max(PLAZA_EDGE + 0.2, deep), 0.006)), Vector((math.cos(turn), math.sin(turn), 0.03)), Vector((0, 0, 1)), size, size,
                     Vector((0, 0, 1)), shade(rng.choice(((1.0, 0.66, 0.34), (0.95, 0.52, 0.26), (0.90, 0.78, 0.42))), rng.uniform(0.6, 1.0)))


def covers(m):
    """Cast covers, square gullies and a cable hatch, where services would really run."""
    for x, y in ((7.75, -3.1), (-9.0, 14.9), (19.5, 12.2)):
        with m.at((x, y, 0), 0.4):
            z, worn = BAND + 0.004, (0.44, 0.43, 0.44)
            # Worn iron, painted on the matt concrete finish: bare metal only mirrors the dark sky up here.
            # Both tiers keep 24 sides, because the outline is what the eye checks.
            ring(m, "Concrete", 0.31, 0.37, z + 0.008, 24, tint=worn)
            ring(m, "Concrete", 0.285, 0.31, z, 24, tint=(0.06,) * 3)
            m.slab("Concrete", [(math.cos(i * math.tau / 24) * 0.285, math.sin(i * math.tau / 24) * 0.285) for i in range(24)], z, tint=(0.24, 0.24, 0.25))
            for row in range(-4, 5):
                for column in range(-4, 5):
                    a, b = column * 0.06, row * 0.06
                    if math.hypot(a, b) > 0.25:
                        continue
                    # Raised pads that turn at every step, as cast tread does.
                    long, thin = (0.021, 0.009) if (row + column) % 2 else (0.009, 0.021)
                    m.slab("Concrete", [(a - long, b - thin), (a + long, b - thin), (a + long, b + thin), (a - long, b + thin)], z + 0.008, tint=worn)
    for x, y in ((3.6, 9.6), (-9.6, -3.9), (9.6, 5.2), (-4.4, -9.6)):
        m.slab("Blackened steel", [(x - 0.2, y - 0.2), (x + 0.2, y - 0.2), (x + 0.2, y + 0.2), (x - 0.2, y + 0.2)], BAND + 0.008, tint=(0.10, 0.10, 0.11))
        with m.high():
            for bar in range(6):
                at = x - 0.175 + bar * 0.07
                m.slab("Brushed steel", [(at - 0.017, y - 0.19), (at + 0.017, y - 0.19), (at + 0.017, y + 0.19), (at - 0.017, y + 0.19)], BAND + 0.016, tint=(0.4, 0.4, 0.43))


# ---- planting ---------------------------------------------------------------

SPECIES = (
    {"name": "lime", "height": 7.3, "fork": 3.0, "spread": (2.15, 2.05), "limbs": 7, "rise": 0.55, "cell": BROAD,
     "tint": (0.92, 1.0, 0.84), "leaf": (0.56, 0.84), "girth": 0.155, "droop": 0.12},
    {"name": "hornbeam", "height": 8.2, "fork": 3.0, "spread": (1.65, 2.45), "limbs": 8, "rise": 0.95, "cell": FINE,
     "tint": (0.96, 0.98, 0.78), "leaf": (0.50, 0.74), "girth": 0.135, "droop": 0.0},
    {"name": "birch", "height": 6.9, "fork": 2.8, "spread": (2.00, 1.85), "limbs": 6, "rise": 0.70, "cell": FINE,
     "tint": (1.0, 0.90, 0.60), "leaf": (0.46, 0.68), "girth": 0.115, "droop": 0.25},
)


def tree(m, x, y, z, spec, seed, high=33, core=6, scale=1.0):
    """Trunk with a root flare, forking limbs and twigs; leaf sprays grow from the twigs, not from a ball."""
    rng = random.Random(seed)
    height, girth = spec["height"] * scale * rng.uniform(0.94, 1.06), spec["girth"] * scale
    wide, tall = (value * scale for value in spec["spread"])
    lean = Vector((rng.uniform(-0.04, 0.04), rng.uniform(-0.04, 0.04), 1))
    base = Vector((x, y, z))
    middle = base + Vector((0, 0, height - tall)) + lean * 0.2
    stem = lambda t: base + Vector((lean.x * t * height + 0.05 * math.sin(t * 5 + seed), lean.y * t * height + 0.05 * math.cos(t * 4 + seed), t * height))
    ts = (0, 0.03, 0.10, 0.22, spec["fork"] * scale / height, 0.58, 0.76, 0.90)
    thick = (1.75, 1.22, 1.0, 0.90, 0.82, 0.52, 0.28, 0.08)
    m.lod(lambda: limb(m, [stem(t) for t in ts], [girth * k for k in thick], 9),
          lambda: limb(m, [stem(t) for t in (ts[0], ts[2], ts[4], ts[6])], [girth * thick[i] for i in (0, 2, 4, 6)], 5))
    tips = [(stem(0.90), Vector((0, 0, 1)))]
    for index in range(spec["limbs"]):
        share = index / (spec["limbs"] - 1)
        start = stem(spec["fork"] * scale / height * (1 - share) + 0.72 * share)
        turn = seed + index * 2.4 + rng.uniform(-0.25, 0.25)
        flat = Vector((math.cos(turn), math.sin(turn), 0))
        length = wide * (1.0 - 0.42 * share) * rng.uniform(0.86, 1.08)
        climb = spec["rise"] * (0.55 + 0.6 * share)
        spots = [start, start + flat * length * 0.38 + Vector((0, 0, length * climb * 0.30)),
                 start + flat * length * 0.72 + Vector((0, 0, length * climb * 0.72)), start + flat * length + Vector((0, 0, length * climb * 1.12))]
        size = girth * (0.46 - 0.16 * share)
        m.lod(lambda: limb(m, spots, [size, size * 0.72, size * 0.45, size * 0.18], 5),
              lambda: limb(m, [spots[0], spots[2]], [size, size * 0.4], 3))
        tips.append((spots[3], (spots[3] - spots[2]).normalized()))
        for side in (-1, 1):
            root = spots[1 if side > 0 else 2]
            away = (flat + Vector((-flat.y, flat.x, 0)) * side * rng.uniform(0.7, 1.1) + Vector((0, 0, climb * rng.uniform(0.5, 1.3)))).normalized()
            end = root + away * length * rng.uniform(0.42, 0.62)
            with m.high():
                limb(m, [root, root.lerp(end, 0.55) + Vector((0, 0, 0.05)), end], [size * 0.42, size * 0.28, size * 0.1], 3)
            tips.append((end, away))
    for order, (tip, away) in enumerate(tips):
        for index in range(core + high + 4):
            big, far = index < core, index >= core + high
            # Low trades the many small sprays for a few more large ones.
            with m.level(LOW if far else m.tier if big else HIGH):
                spray(m, spec, rng, tip, away, middle, (wide, wide, tall), big or far, order, scale)


def spray(m, spec, rng, tip, away, middle, radii, big, order, scale):
    spread = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 0.8)))
    root = tip - away * rng.uniform(0, 0.55) * radii[0] * 0.5 + spread * 0.30 * scale
    offset = root - middle
    depth = math.sqrt(sum((o / r) ** 2 for o, r in zip(offset, radii)))
    out = Vector(tuple(o / r for o, r in zip(offset, radii)))
    out = out.normalized() if out.length > 1e-3 else Vector((0, 0, 1))
    if depth > 1.02:
        root = middle + offset / depth * rng.uniform(0.86, 1.0)
        depth = 0.95
    along = (out * 0.9 + away * 0.5 + Vector((rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8), rng.uniform(-0.5, 0.6) - spec["droop"]))).normalized()
    # Seen from below, a spray that hangs straight down is plainly a flat card, so low ones reach outwards instead.
    along.z = max(along.z, -0.25)
    facing = (out + Vector((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), rng.uniform(0.0, 0.9)))).normalized()
    size = rng.uniform(*spec["leaf"]) * scale * (1.45 if big else 1.0)
    along.normalize()
    right = along.cross(facing).normalized()
    # A card swings a little in the wind, so leave it some room.
    lowest = root.z + min(0, along.z * size) - abs(right.z) * size * 0.46
    root.z += max(0, CANOPY - lowest)
    # Sprays inside the crown sit in its shade, and the underside is darker than the top.
    level = (0.30 + 0.70 * min(1, depth) ** 1.7) * (0.82 + 0.18 * out.z) * rng.uniform(0.70, 1.12) * (0.70 if big else 1.0)
    warm = rng.uniform(-0.05, 0.05)
    tint = shade((spec["tint"][0] + warm, spec["tint"][1], spec["tint"][2] - warm), level)
    card(m, spec["cell"], root, along, facing, size, size * 0.92, (out + facing * 0.7).normalized(), tint, min(3, 1 + int(depth * 2.2)), (order * 3 + int(rng.random() * 2)) % 8)


def shrub(m, x, y, z, radius, height, seed, cards=16, cell=CLIPPED, tint=(0.86, 0.95, 0.80)):
    """Rounded shrub: a dark core and leafy cards standing off it."""
    rng = random.Random(seed)
    centre = Vector((x, y, z + height * 0.35))
    for index in range(cards):
        lift = 1 - 1.15 * (index + 0.5) / cards
        turn, flat = index * 2.399963 + rng.uniform(-0.3, 0.3), math.sqrt(max(0, 1 - lift * lift))
        out = Vector((math.cos(turn) * flat, math.sin(turn) * flat, lift))
        spot = centre + Vector((out.x * radius * 0.72, out.y * radius * 0.72, out.z * height * 0.45))
        along = (Vector((0, 0, 1)) - out * 0.35 + Vector((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), 0))).normalized()
        size = radius * rng.uniform(1.15, 1.5)
        level = (0.52 + 0.42 * max(0, lift)) * rng.uniform(0.85, 1.1)
        with alternate(m, index):
            card(m, cell, spot - along * size * 0.5, along, out, size, size, out, shade(tint, level), 1, index % 8)


def grasses(m, x, y, z, height, seed, cards=6, tint=(0.95, 0.92, 0.78)):
    """Tuft of arching grass: cards round its foot, each leaning outwards."""
    rng = random.Random(seed)
    start = rng.uniform(0, math.tau)
    for index in range(cards):
        turn = start + index * math.tau / cards * 1.0 + rng.uniform(-0.2, 0.2)
        out = Vector((math.cos(turn), math.sin(turn), 0))
        along = Vector((out.x * 0.28, out.y * 0.28, 1))
        tall = height * rng.uniform(0.82, 1.1)
        with alternate(m, index):
            card(m, TUFT, Vector((x, y, z)) + out * 0.04 * height, along, out, tall, tall * 1.05, (out * 0.6 + Vector((0, 0, 0.8))).normalized(),
                 shade(tint, rng.uniform(0.75, 1.0)), 1, index % 8)


def hedge(m, start, end, z, height, thick, spacing, seed, size=0.55, back=True):
    """Clipped hedge: a leafy solid heart, with cards standing proud of its sides and top."""
    rng = random.Random(seed)
    start, end = Vector((*start, z)), Vector((*end, z))
    along = (end - start).normalized()
    out = Vector((along.y, -along.x, 0))
    length = (end - start).length
    # The heart wears the opaque middle of the clipped-shrub picture, so a gap between cards shows shaded leaves.
    deep, top, green = thick * 0.36, height * 0.90, (0.80, 0.92, 0.76)
    parts = max(1, round(length / 0.9))
    for part in range(parts):
        a, b = start.lerp(end, part / parts), start.lerp(end, (part + 1) / parts)
        u0, u1 = (0.60, 0.90) if part % 2 else (0.90, 0.60)
        for face in (out, -out) if back else (out,):
            foot = [a + face * deep, b + face * deep] if face is out else [b + face * deep, a + face * deep]
            m.quad("Foliage", foot[0], foot[1], foot[1] + Vector((0, 0, top)), foot[0] + Vector((0, 0, top)),
                   uvs=[(u0, 0.11), (u1, 0.11), (u1, 0.39), (u0, 0.39)], tint=[shade(green, 0.30)] * 2 + [shade(green, 0.62)] * 2)
        lift = Vector((0, 0, top))
        m.quad("Foliage", a + out * deep + lift, b + out * deep + lift, b - out * deep + lift, a - out * deep + lift,
               uvs=[(u0, 0.12), (u1, 0.12), (u1, 0.38), (u0, 0.38)], tint=shade(green, 0.70))
    for spot, face in ((start, -along), (end, along)):
        side = Vector((-face.y, face.x, 0)) * deep
        m.quad("Foliage", spot - side, spot + side, spot + side + Vector((0, 0, top)), spot - side + Vector((0, 0, top)),
               uvs=[(0.62, 0.11), (0.88, 0.11), (0.88, 0.39), (0.62, 0.39)], tint=[shade(green, 0.30)] * 2 + [shade(green, 0.62)] * 2)
    count = max(2, round(length / spacing))
    faces = [(out, 0.30), (out, 0.72), (Vector((0, 0, 1)), 1.0)] + ([(-out, 0.5)] if back else [])
    for index in range(count + 1):
        for row, (face, level) in enumerate(faces):
            t = min(1, max(0, (index + (0.5 if row % 2 else 0) + rng.uniform(-0.2, 0.2)) / count))
            spot = start.lerp(end, t) + Vector((0, 0, height * level)) + (face * thick * 0.44 if face.z < 0.5 else out * rng.uniform(-0.25, 0.25) * thick)
            grow = Vector((0, 0, 1)) if face.z < 0.5 else (along if rng.random() < 0.5 else -along)
            grow = (grow + along * rng.uniform(-0.22, 0.22) + face * rng.uniform(-0.15, 0.40)).normalized()
            tall = size * rng.uniform(0.85, 1.15)
            bright = (0.50 + 0.42 * level) * rng.uniform(0.85, 1.1)
            # Low keeps the whole face people see and thins only the rest.
            with alternate(m, 0 if row == 0 else index + row):
                card(m, CLIPPED, spot - grow * tall / 2, grow, (face + along * rng.uniform(-0.45, 0.45)).normalized(), tall, tall * 1.1, (face + Vector((0, 0, 0.4))).normalized(), shade((0.80, 0.92, 0.76), bright), 0, index % 8)


def rounded(half, radius, steps):
    points = []
    for cx, cy, start in ((1, -1, -0.5), (1, 1, 0), (-1, 1, 0.5), (-1, -1, 1)):
        for step in range(steps + 1):
            angle = math.pi * (start + 0.5 * step / steps)
            points.append((cx * (half - radius) + math.cos(angle) * radius, cy * (half - radius) + math.sin(angle) * radius))
    return points


def planter(m, kit, cx, cy):
    """Granite seat wall round four trees, with a lit shadow gap, timber seats and layered planting."""
    half, rise = PLANTER_HALF, PLANTER_RISE
    seed = int(cx > 0) * 2 + int(cy > 0)
    wall = ((-0.045, 0.0), (-0.045, 0.075), (0.0, 0.075), (0.0, rise - 0.10), (0.018, rise - 0.10), (0.018, rise - 0.012), (0.006, rise),
            (-0.332, rise), (-0.344, rise - 0.012), (-0.344, rise - 0.12))
    with m.at((cx, cy, 0)):
        m.lod(lambda: m.extrude("Granite", wall, rounded(half, 0.85, 5), closed=True),
              lambda: m.extrude("Granite", ((0, 0), (0, rise), (-0.34, rise), (-0.34, rise - 0.12)), rounded(half, 0.85, 2), closed=True))
        skirt(m, half - 0.02, half - 0.02, 0.45, PATH)
        inner = [(x, y) for x, y in rounded(half - 0.33, 0.55, 3)]
        soil(m, inner, rise - 0.10)
        # The two sides that face the plaza carry a warm strip under the lip and a timber seat.
        for side in (0, 1):
            turn = (0 if cy > 0 else math.pi) if side == 0 else (-math.pi / 2 if cx > 0 else math.pi / 2)
            with m.at(yaw=turn):
                m.box("Strip light", (0, -half + 0.036, 0.06), (4.1, 0.012, 0.018), omit="back top left right")
                glow(m, 0, -half - 0.02, 4.4, 0.85)
                timber_seat(m, 0.55 if side else -0.55, -half, rise)
    trees_here = [(x, y) for x, y in kit.planting if abs(x - cx) < 3 and abs(y - cy) < 3]
    for index, (x, y) in enumerate(trees_here):
        spec = SPECIES[(index + seed * 2 + 1) % 3]
        tree(m, x, y, rise - 0.12, spec, seed * 17 + index * 5 + 3)
    underplanting(m, cx, cy, rise - 0.08, trees_here, seed)


def soil(m, outline, z):
    """Mounded mulch: a rim at wall height rising to a low crown."""
    points = [(x, y, z) for x, y in outline] + [(x * 0.55, y * 0.55, z + 0.10) for x, y in outline] + [(0, 0, z + 0.14)]
    count = len(outline)
    faces = [(i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count)]
    faces += [(count + i, count + (i + 1) % count, 2 * count) for i in range(count)]
    normals = [Vector((-0.03 * p[0], -0.03 * p[1], 1)).normalized() for p in points]
    # The bark finish laid flat reads as bark mulch, and stays visible at dusk where bare soil goes black.
    m.add("Bark", points, faces, normals, tint=[(0.42, 0.36, 0.30)] * count + [(0.80, 0.68, 0.56)] * (count + 1))


def glow(m, x, y, width, deep, strength=0.75):
    """Half of the ground pool laid along a wall foot: light spilling from the shadow gap."""
    a, b = x - width / 2, x + width / 2
    m.quad("Light wash", (a, y - deep, POOL), (b, y - deep, POOL), (b, y, POOL), (a, y, POOL),
           uvs=[(0.505, 0.99), (0.995, 0.99), (0.995, 0.5), (0.505, 0.5)], tint=(strength,) * 3)


def plank(m, at, size, index=0, bevel=0.006):
    """Sawn walnut length running along local X. Its UVs follow the board, whichever way the bench is turned."""
    scratch = Geometry("plank", m.tiles)
    scratch.box("Walnut", at, size, bevel)
    corner = Vector(at) - Vector(size) / 2
    for (tier, finish), part in scratch.groups.items():
        # One 150 mm board of the texture per plank, clear of its tongue-and-groove joints.
        uvs = [((index % 8 + 0.12 + 0.76 * min(1, ((p.y - corner.y) + (p.z - corner.z)) / (size[1] + size[2]))) / 8, p.x / 1.2 + index * 0.37) for p in part.points]
        with m.level(tier if m.tier == CORE else m.tier):
            m.add(finish, part.points, part.faces, part.normals, uvs, tint=(0.80, 0.84, 0.88))


def timber_seat(m, x, y, z, length=2.3):
    for index in range(4):
        plank(m, (x, y + 0.028 + index * 0.098, z + 0.045), (length, 0.084, 0.04), index + int(x > 0) * 3)
    for side in (-0.42, 0, 0.42):
        m.box("Blackened steel", (x + side * length, y + 0.175, z + 0.0125), (0.05, 0.36, 0.025), omit="bottom")


def underplanting(m, cx, cy, z, trees_here, seed):
    rng = random.Random(40 + seed)
    away_x, away_y = math.copysign(1, cx), math.copysign(1, cy)
    # A clipped hedge backs the two far sides, so the planter has a front and a back.
    corner = (cx + away_x * 2.35, cy + away_y * 2.35)
    hedge(m, (cx - away_x * 2.2, corner[1]), corner, z, 0.62, 0.55, 0.36, seed, 0.52)
    hedge(m, corner, (corner[0], cy - away_y * 2.2), z, 0.62, 0.55, 0.36, seed + 9, 0.52)
    clear = lambda x, y, gap: all(math.hypot(x - a, y - b) > gap for a, b in trees_here)
    placed = []
    tries = 0
    while len(placed) < 15 and tries < 400:
        tries += 1
        x, y = cx + rng.uniform(-2.25, 2.0) * away_x, cy + rng.uniform(-2.25, 2.0) * away_y
        size = rng.uniform(0.30, 0.46)
        if not clear(x, y, size + 0.12) or any(math.hypot(x - a, y - b) < (size + s) * 0.82 for a, b, s in placed):
            continue
        placed.append((x, y, size))
        if len(placed) % 5 < 2:
            shrub(m, x, y, z, size, size * 1.45, seed * 50 + tries, 14)
        elif len(placed) % 5 < 4:
            grasses(m, x, y, z, size * 1.9, seed * 50 + tries, 6)
        else:
            shrub(m, x, y, z, size * 0.9, size * 1.2, seed * 50 + tries, 12, FINE, (1.0, 0.84, 0.58))
    for index in range(56):
        # Creeping ground cover: cards laid almost flat, so little bare mulch shows between the shrubs.
        x, y = cx + rng.uniform(-2.3, 2.3), cy + rng.uniform(-2.3, 2.3)
        turn, size = rng.uniform(0, math.tau), rng.uniform(0.55, 0.85)
        along = Vector((math.cos(turn), math.sin(turn), rng.uniform(0.05, 0.22)))
        with alternate(m, index):
            card(m, CLIPPED, Vector((x, y, z + 0.05 + 0.10 * (1 - max(abs(x - cx), abs(y - cy)) / 2.6))), along, Vector((0, 0, 1)), size, size,
                 Vector((0, 0, 1)), shade((0.62, 0.80, 0.55), rng.uniform(0.55, 0.85)), 0, 0)
    with m.high():
        # Low grasses spill over the front edges.
        for index in range(9):
            t = -2.1 + index * 0.53 + rng.uniform(-0.2, 0.2)
            grasses(m, cx + t, cy - away_y * 2.42, z - 0.03, rng.uniform(0.26, 0.42), index + seed * 7, 3)
            grasses(m, cx - away_x * 2.42, cy + t, z - 0.03, rng.uniform(0.26, 0.42), index + seed * 7 + 90, 3)


def borders(m):
    """The campus edge: a low wall, a hedge and a line of street trees that hide where the city starts."""
    edge = LAWN_EDGE
    face = edge + 0.05
    # Clockwise, so the profile faces the campus.
    m.extrude("Granite", ((0.03, 0), (0.03, 0.55), (0.05, 0.55), (0.05, 0.62), (-0.35, 0.62)),
              [(-face, -face), (-face, face), (face, face), (face, -face)], closed=True)
    middle = edge + 0.95
    rng = random.Random(77)
    for side in range(4):
        with m.at(yaw=side * math.pi / 2):
            for part in range(4):
                a = -middle + part * middle / 2
                hedge(m, (a, middle), (a + middle / 2, middle), 0, rng.uniform(1.35, 1.5), 1.0, 0.78, side * 10 + part, 1.2, back=False)
            for index in range(9):
                x = -edge + (index + 0.5) * edge * 2 / 9 + rng.uniform(-1.2, 1.2)
                far_tree(m, x, edge + 2.6 + rng.uniform(0, 1.4), side * 20 + index)


def grove_plants(index):
    """(is a shrub, spot, size, number) of the planting round one grove tree. Shrubs are solid, grasses are not."""
    (x, y), rng = GROVES[index], random.Random(600 + index)
    for part in range(16):
        turn, away = part * 2.399963, 0.9 + 2.1 * math.sqrt(part / 16)
        yield part % 5 in (0, 2), (x + math.cos(turn) * away, y + math.sin(turn) * away), rng.uniform(0.42, 0.68), part


def groves(m):
    """A birch over massed shrubs and grasses in each corner of the lawn, seen down the diagonals of the plaza."""
    for index, (x, y) in enumerate(GROVES):
        tree(m, x, y, -0.02, SPECIES[2], 900 + index * 7, high=20, core=5, scale=1.12)
        for is_shrub, spot, size, part in grove_plants(index):
            if is_shrub:
                shrub(m, *spot, -0.02, size, size * 1.35, part + index * 31, 14, CLIPPED if part % 2 else FINE)
            else:
                grasses(m, *spot, -0.03, size * 1.7, part + index * 31, 6)


def far_tree(m, x, y, seed):
    """Street tree beyond the wall. Its crown is five clumps on visible limbs, and its cards face the campus (local -Y)."""
    rng = random.Random(seed)
    height, wide = rng.uniform(6.4, 8.6), rng.uniform(1.9, 2.5)
    fork = Vector((x + rng.uniform(-0.15, 0.15), y, height * 0.40))
    limb(m, [(x, y, 0), fork, (x + rng.uniform(-0.2, 0.2), y, height * 0.78)], [0.17, 0.12, 0.04], 5)
    crown = Vector((x, y, height * 0.70))
    tint = rng.choice(((0.66, 0.80, 0.62), (0.74, 0.78, 0.58), (0.62, 0.78, 0.64)))
    for clump in range(5):
        turn = seed + clump * 2.4
        out = Vector((math.cos(turn) * wide * 0.58, math.sin(turn) * wide * 0.45, (clump / 4 - 0.45) * height * 0.36)) if clump < 4 else Vector((0, 0, height * 0.19))
        centre, radius = crown + out, wide * rng.uniform(0.50, 0.64)
        if clump < 4:
            limb(m, [fork.lerp(crown, clump / 5), centre], [0.07, 0.025], 3)

        def leaves(count, grow):
            for index in range(count):
                lift = 1 - 2 * (index + 0.5) / count
                angle, flat = index * 2.399963 + clump, math.sqrt(1 - lift * lift)
                away = Vector((math.cos(angle) * flat, math.sin(angle) * flat, lift))
                size = radius * rng.uniform(0.95, 1.30) * grow
                along = (away * 0.6 + Vector((rng.uniform(-0.7, 0.7), rng.uniform(-0.3, 0.3), rng.uniform(-0.2, 0.9)))).normalized()
                facing = Vector((rng.uniform(-0.55, 0.55), -1, rng.uniform(-0.35, 0.45)))
                bright = (0.52 + 0.40 * (away.z * 0.5 + 0.5)) * rng.uniform(0.74, 1.12) * (0.82 + 0.18 * clump / 4)
                card(m, BROAD if seed % 2 else FINE, centre + away * radius * rng.uniform(0.35, 0.72) - along * size * 0.5, along, facing, size, size,
                     (away + out.normalized() * 0.6).normalized(), shade(tint, bright), 2, index % 8)

        m.lod(lambda: leaves(13, 1.0), lambda: leaves(7, 1.35))


# ---- street furniture -------------------------------------------------------

def pool(m, radius, high, low):
    """Lamplight on the paving. Low has no point lights, so its decal carries the whole effect."""
    m.lod(lambda: m.pool(0, 0, radius, POOL, high), lambda: m.pool(0, 0, radius, POOL, low))


def lamp_post(m, x, y):
    """Slim square post with a glazed lantern, centred on the 3.5 m light the game already places there."""
    with m.at((x, y, 0), math.pi / 4):
        m.box("Granite", (0, 0, 0.03), (0.30, 0.30, 0.075), 0.01, "bottom")
        m.box("Blackened steel", (0, 0, 0.09), (0.19, 0.19, 0.045), 0.006, "bottom")
        m.box("Blackened steel", (0, 0, 1.62), (0.095, 0.095, 3.05), 0.008, "bottom")
        m.box("Bronze", (0, 0, 3.10), (0.125, 0.125, 0.035), 0.005)
        m.box("Blackened steel", (0, 0, 3.15), (0.19, 0.19, 0.05), 0.008)
        m.box("Amber light", (0, 0, 3.48), (0.125, 0.125, 0.60), omit="top bottom")
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            m.box("Blackened steel", (a * 0.08, b * 0.08, 3.48), (0.022, 0.022, 0.62), omit="top bottom")
        with m.high():
            for level in (3.33, 3.48, 3.63):
                m.box("Blackened steel", (0, 0, level), (0.158, 0.158, 0.008))
            m.box("Blackened steel", (0, -0.049, 0.62), (0.07, 0.006, 0.30), 0.002, "back")
        m.box("Blackened steel", (0, 0, 3.80), (0.23, 0.23, 0.05), 0.012)
        m.box("Blackened steel", (0, 0, 3.84), (0.12, 0.12, 0.04), 0.01, "bottom")
        pool(m, 2.7, 0.38, 1.0)
        m.lamp((0, 0, 3.5), 1026, "ffa45c")


def bollard(m, x, y):
    with m.at((x, y, 0)):
        m.box("Granite", (0, 0, 0.022), (0.20, 0.20, 0.052), omit="bottom")
        m.box("Blackened steel", (0, 0, 0.35), (0.12, 0.12, 0.70), 0.006, "bottom")
        m.box("Amber light", (0, 0, 0.775), (0.082, 0.082, 0.15), omit="top bottom", tint=(0.75, 0.75, 0.75))
        with m.high():
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                m.box("Blackened steel", (a * 0.052, b * 0.052, 0.775), (0.012, 0.012, 0.15), omit="top bottom")
        m.box("Blackened steel", (0, 0, 0.885), (0.13, 0.13, 0.07), 0.008)
        pool(m, 1.0, 0.55, 0.8)


def bench(m, x, y, yaw):
    """Slatted walnut on two steel frames; every other bench has a back."""
    with m.at((x, y, 0), yaw):
        for side in (-0.78, 0.78):
            m.box("Blackened steel", (side, 0, 0.405), (0.06, 0.44, 0.03), omit="top")
            for leg in (-0.18, 0.18):
                m.box("Blackened steel", (side, leg, 0.20), (0.06, 0.035, 0.40), omit="top bottom")
            m.box("Blackened steel", (side, 0, 0.012), (0.08, 0.46, 0.024), omit="bottom")
        for index in range(5):
            plank(m, (0, -0.19 + index * 0.095, 0.443), (2.0, 0.08, 0.04), index + int(x * 3) % 5)


def litter_bin(m, x, y):
    m.lathe("Blackened steel", ((0.20, 0.0), (0.205, 0.05), (0.205, 0.80), (0.235, 0.80), (0.235, 0.86), (0.21, 0.885), (0.13, 0.885), (0.12, 0.80), (0.0, 0.80)), (x, y, 0), 20)
    for index in range(16):
        angle = math.tau * index / 16
        with m.at((x, y, 0), angle), m.high():
            m.box("Walnut", (0, -0.215, 0.43), (0.062, 0.022, 0.66), 0.004, "back")


def bike(m, frame):
    """City bike: wheels, diamond frame, bars, saddle and a rear rack. High only."""
    tube = lambda a, b, r=0.014, finish="Blackened steel": m.tube(finish, [a, b], r, 6, caps=False, tint=frame if finish == "Blackened steel" else (1, 1, 1))
    for centre in (-0.52, 0.52):
        hoop = [(0, centre + math.cos(t * math.tau / 20) * 0.33, 0.345 + math.sin(t * math.tau / 20) * 0.33) for t in range(21)]
        m.tube("Blackened steel", hoop, 0.017, 5, caps=False, tint=(0.35, 0.35, 0.36))
        for spoke in range(6):
            angle = spoke * math.pi / 6
            across = Vector((0, math.cos(angle) * 0.32, math.sin(angle) * 0.32))
            m.tube("Brushed steel", [Vector((0, centre, 0.345)) - across, Vector((0, centre, 0.345)) + across], 0.0025, 3, caps=False)
        m.tube("Blackened steel", [(-0.05, centre, 0.345), (0.05, centre, 0.345)], 0.02, 6)
    crank, seat, head, hub = (0, -0.10, 0.29), (0, -0.27, 0.80), (0, 0.36, 0.80), (0, -0.52, 0.345)
    tube(crank, seat, 0.016), tube(crank, head, 0.018), tube(seat, head, 0.016), tube(crank, hub, 0.011), tube(seat, hub, 0.010)
    tube((0, 0.33, 0.92), (0, 0.42, 0.62), 0.018), tube((0, 0.42, 0.62), (0, 0.52, 0.345), 0.013), tube(seat, (0, -0.30, 0.92), 0.012, "Brushed steel")
    m.tube("Brushed steel", [(-0.29, 0.24, 0.98), (-0.16, 0.36, 0.99), (0, 0.33, 0.97), (0.16, 0.36, 0.99), (0.29, 0.24, 0.98)], 0.011, 6)
    m.box("Blackened steel", (0, -0.32, 0.945), (0.15, 0.26, 0.05), 0.02, tint=(0.5, 0.4, 0.34))
    m.box("Blackened steel", (0, -0.60, 0.72), (0.13, 0.36, 0.015))
    m.box("Amber light", (0, 0.45, 0.80), (0.04, 0.03, 0.04), tint=(0.5, 0.5, 0.5))


def bike_rack(m):
    with m.at((*RACK, 0)):
        for index in range(4):
            y = -1.35 + index * 0.9
            hoop = [(-0.38, y, 0.0), (-0.38, y, 0.70), (-0.30, y, 0.80), (0.30, y, 0.80), (0.38, y, 0.70), (0.38, y, 0.0)]
            m.tube("Brushed steel", hoop, 0.024, 8, caps=False)
            for side in (-0.38, 0.38):
                m.box("Brushed steel", (side, y, 0.006), (0.12, 0.10, 0.012), omit="bottom")
        with m.high():
            for index, (y, frame) in enumerate(((-1.22, (0.9, 0.42, 0.16)), (-0.31, (0.55, 0.75, 0.85)), (1.48, (0.9, 0.88, 0.8)))):
                with m.at((0.06 * index, y, 0), math.pi / 2 + (0.05, -0.04, 0.06)[index]):
                    bike(m, frame)


def signpost(m, kit):
    """Night-plate finger post. The game paints each board's face; these are the plates, post and lights."""
    long, tall, thick = BOARD
    with m.at((*SIGNPOST, 0)):
        m.box("Granite", (0, 0, 0.04), (0.46, 0.46, 0.10), 0.015, "bottom")
        m.box("Bronze", (0, 0, 0.10), (0.20, 0.20, 0.025), 0.006, "bottom")
        m.box("Blackened steel", (0, 0, 2.17), (0.12, 0.12, 4.14), 0.01, "bottom")
        m.box("Bronze", (0, 0, 4.26), (0.14, 0.14, 0.03), 0.005)
        m.box("Amber light", (0, 0, 4.32), (0.09, 0.09, 0.09), omit="top bottom", tint=(0.7, 0.7, 0.7))
        m.box("Blackened steel", (0, 0, 4.38), (0.15, 0.15, 0.03), 0.006)
        for item, z in zip(kit.buildings.values(), BOARD_HEIGHTS):
            x, _, z_game = item["position"]
            with m.at(yaw=math.atan2(-z_game, x)):
                m.box("Blackened steel", (BOARD_CENTRE, 0, z), (long + 0.05, thick, tall + 0.05), 0.008)
                for side in (-1, 1):
                    m.box("Bronze", (0.085, side * 0.034, z), (0.06, 0.012, tall * 0.7), 0.003)
        m.lamp((0, -0.5, 4.6), 60)


# ---- module -----------------------------------------------------------------

def build(kit):
    check_routes(kit)
    m = kit.module("Grounds")
    paving(m, kit)
    circle(m)
    lawns(m)
    meadow(m)
    covers(m)
    for x in (-PLANTER, PLANTER):
        for y in (-PLANTER, PLANTER):
            planter(m, kit, x, y)
    borders(m)
    groves(m)
    for x, y in kit.lamps:
        lamp_post(m, x, y)
    for item in kit.buildings.values():
        with m.at(yaw=yaw_out(item)):
            for run, side in BOLLARDS:
                bollard(m, side, run)
    for x, y, yaw in benches():
        bench(m, x, y, yaw)
    for x, y in bins():
        litter_bin(m, x, y)
    bike_rack(m)
    signpost(m, kit)
    skyline(m)
    m.anchor("Spawn_Plaza", (0, -4, 0))
    m.anchor("Plaza_Signpost", (*SIGNPOST, 0))
    # Foliage paints its own depth, and large ground slabs would smear occlusion between far corners.
    if "--fast" not in sys.argv:
        m.bake_occlusion((*UNSHADED, *GROUND, "Foliage"))
    return kit.finish(m, occlusion=False)
