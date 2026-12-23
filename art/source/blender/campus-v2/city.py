"""The city around the campus: tower blocks on a street grid, two cranes, street lights and hills.

Built in campus coordinates by grounds.py. Everything shares one atlas, so it costs one draw a tier.
"""
import math
import random


def shade(color, level):
    return tuple(min(1.0, c * level) for c in color)


CITY = "Distant city"
STOREY, BAY = 3.2, 2.7
ROOF_GREY, STEEL, HILL, WALL_GREY, RED, AMBER, COOL, MASONRY = range(8)


def swatch(index):
    return ((index + 0.5) / 8, 0.5 / 32)


def plain(m, at, size, index, omit="", tint=(1, 1, 1)):
    for side in ("left", "right", "front", "back", "top", "bottom"):
        if side not in omit:
            others = " ".join(s for s in ("left", "right", "front", "back", "top", "bottom") if s != side)
            m.box(CITY, at, size, omit=others, uvs=[swatch(index)] * 4, tint=tint)


def rod(m, a, b, width, index=STEEL, tint=(1, 1, 1)):
    m.bar(CITY, a, b, width, width, uvs=[swatch(index)] * 8, tint=tint)


def hidden_sides(x, y):
    """Faces turned away from everywhere the camera can go."""
    return " ".join(name for name, away in (("right", x > 42), ("left", x < -42), ("back", y > 42), ("front", y < -42)) if away)


def relief(m, rng, half, bays, z, storeys, style, tint):
    """Sills, hoods, ledges and piers standing off one painted face, lined up with its windows. High only, for the front row."""
    pitch, top = half * 2 / bays, z + storeys * STOREY
    stone = MASONRY if style == 1 else WALL_GREY
    trim, dark = shade(tint, 1.0), shade(tint, 0.7)

    def part(a, b, low, high, out, omit="back", index=stone, tone=trim):
        plain(m, ((a + b) / 2, -out / 2, (low + high) / 2), (b - a, out, high - low), index, omit, tone)

    for bay in range(bays + 1):
        at = -half + bay * pitch
        if style == 3:
            part(at - 0.17, at + 0.17, z, top, 0.34, "back bottom top")
        elif style == 0:
            part(at - 0.05, at + 0.05, z, top, 0.20, "back bottom top", STEEL, dark)
    for storey in range(storeys):
        floor = z + storey * STOREY
        if style in (0, 2):
            # Continuous ledges at the head and foot of the glazing.
            for at, thick, out in ((0.18, 0.14, 0.26), (0.70, 0.10, 0.18)) if style == 2 else ((0.02, 0.12, 0.16),):
                part(-half, half, floor + at * STOREY - thick / 2, floor + at * STOREY + thick / 2, out)
            continue
        if style == 3:
            part(-half, half, floor - 0.08, floor + 0.10, 0.16)
            continue
        if storey:
            part(-half, half, floor - 0.05, floor + 0.05, 0.10)
        for bay in range(bays):
            a, b = -half + (bay + 0.26) * pitch, -half + (bay + 0.74) * pitch
            low, high = floor + 0.19 * STOREY, floor + 0.73 * STOREY
            part(a - 0.14, b + 0.14, low - 0.13, low, 0.22)
            part(a - 0.14, b + 0.14, high, high + 0.16, 0.18)
            part(a - 0.13, a, low, high, 0.13, "back top bottom")
            part(b, b + 0.13, low, high, 0.13, "back top bottom")
    part(-half - 0.2, half + 0.2, top - 0.28, top + 0.05, 0.38)


def shopfront(m, rng, half, bays, slot, tint):
    """Stone piers, fascia boards and canopies over the painted shops. A shop is two bays wide."""
    pitch = half * 2 / bays

    def part(a, b, low, high, near, far, index, tone, omit="back"):
        plain(m, ((a + b) / 2, -(near + far) / 2, (low + high) / 2), (b - a, far - near, high - low), index, omit, tone)

    part(-half - 0.1, half + 0.1, 4.95, 5.4, 0.0, 0.55, WALL_GREY, shade(tint, 1.0))
    part(-half - 0.05, half + 0.05, 0.0, 0.32, 0.0, 0.24, WALL_GREY, shade(tint, 0.6), "back bottom")
    first = -(slot % 2)
    for unit in range(first, bays + 1, 2):
        a, b = max(-half, -half + unit * pitch), min(half, -half + (unit + 2) * pitch)
        part(max(-half, a - 0.2), a + 0.2, 0.0, 4.95, 0.0, 0.36, MASONRY, shade(tint, 1.0), "back bottom top")
        if b - a < 1.0:
            continue
        # The painted lettering lies on a real board, over one of three kinds of canopy.
        low, high = 5.2 * (1 - 0.27), 5.2 * (1 - 0.15)
        part(a + 0.35, b - 0.35, low - 0.06, high + 0.06, 0.0, 0.30, ROOF_GREY, shade(tint, 1.0))
        u0, u1 = (slot + (a + 0.35 + half) / pitch) / 32, (slot + (b - 0.35 + half) / pitch) / 32
        v0, v1 = (3 - 2 * 0.27) / 32, (3 - 2 * 0.15) / 32
        m.quad(CITY, (a + 0.39, -0.31, low), (b - 0.39, -0.31, low), (b - 0.39, -0.31, high), (a + 0.39, -0.31, high), uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        kind = rng.randrange(3)
        if kind == 0:
            part(a + 0.3, b - 0.3, 3.52, 3.62, 0.0, 1.25, STEEL, shade(tint, 0.6))
        elif kind == 1:
            cloth = rng.choice(((0.62, 0.28, 0.20), (0.30, 0.42, 0.36), (0.75, 0.66, 0.50)))
            corners = (a + 0.3, -0.12, 3.68), (b - 0.3, -0.12, 3.68), (b - 0.3, -1.3, 3.02), (a + 0.3, -1.3, 3.02)
            m.quad(CITY, corners[3], corners[2], corners[1], corners[0], uvs=[swatch(STEEL)] * 4, tint=cloth)
            m.quad(CITY, *corners, uvs=[swatch(STEEL)] * 4, tint=shade(cloth, 0.6))
            part(a + 0.3, b - 0.3, 2.80, 3.02, 1.29, 1.31, STEEL, cloth, "back top bottom")


def block(m, rng, x, y, width, depth, z, storeys, style, tint, shop=False):
    """One tower volume. Every face picks its own run of floors and bays, so lit windows never line up."""
    top = z + storeys * STOREY
    omit = hidden_sides(x, y)
    front_row = max(abs(x), abs(y)) < 64
    carve = random.Random(f"{x:.2f} {y:.2f} {z:.2f}")
    for side, (centre, turn, across) in {"front": ((x, y - depth / 2), 0, width), "right": ((x + width / 2, y), math.pi / 2, depth),
                                         "back": ((x, y + depth / 2), math.pi, width), "left": ((x - width / 2, y), -math.pi / 2, depth)}.items():
        if side in omit:
            continue
        bays = max(1, min(8, round(across / BAY)))
        first, start = rng.randrange(9 - bays), rng.randrange(max(1, 29 - storeys))
        u0, u1 = (style * 8 + first) / 32 + 0.0012, (style * 8 + first + bays) / 32 - 0.0012
        v0, v1 = 1 - (start + storeys) / 32 + 0.0006, 1 - start / 32 - 0.0006
        base = shade(tint, 0.80)
        with m.at((*centre, 0), turn):
            half = across / 2
            m.quad(CITY, (-half, 0, z), (half, 0, z), (half, 0, top), (-half, 0, top), uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)], tint=[base, base, tint, tint])
            if shop:
                slot = rng.randrange(max(1, 33 - bays))
                a, b = slot / 32, (slot + bays) / 32
                m.quad(CITY, (-half - 0.05, -0.12, 0), (half + 0.05, -0.12, 0), (half + 0.05, -0.12, 5.2), (-half - 0.05, -0.12, 5.2),
                       uvs=[(a, 1.04 / 32), (b, 1.04 / 32), (b, 2.96 / 32), (a, 2.96 / 32)], tint=(0.95,) * 3)
            if front_row:
                with m.high():
                    # Two shop floors hide the first run of windows.
                    skip = 2 if shop else 0
                    if storeys > skip:
                        relief(m, carve, half, bays, z + skip * STOREY, storeys - skip, style, tint)
                    if shop:
                        shopfront(m, carve, half, bays, slot, tint)
    return top


def crown(m, rng, x, y, width, depth, z, kind, tint):
    """Parapet and whatever the roof carries: plant room, tanks, masts, fins or a lit crown."""
    omit = hidden_sides(x, y) + " bottom top"
    plain(m, (x, y, z + 0.4), (width + 0.5, depth + 0.5, 1.5), WALL_GREY if kind % 2 else MASONRY, omit, shade(tint, 0.8))
    if kind == 2:
        block(m, rng, x, y, width * 0.62, depth * 0.62, z, 1, 0, tint)
        plain(m, (x, y, z + STOREY + 0.2), (width * 0.62 + 0.8, depth * 0.62 + 0.8, 0.4), WALL_GREY, omit, tint)
    else:
        plain(m, (x + width * 0.08, y, z + 2.5), (width * 0.5, depth * 0.5, 3.4), ROOF_GREY, omit, tint)
    with m.high():
        if kind == 0:
            for index in range(3):
                plain(m, (x + width * rng.uniform(-0.35, 0.35), y + depth * rng.uniform(-0.35, 0.35), z + 1.9), (1.8, 1.4, 1.6), STEEL, omit, shade(tint, 0.7))
        elif kind == 1:
            rod(m, (x, y, z + 3), (x, y, z + 12), 0.28)
            rod(m, (x + 1.1, y, z + 3), (x + 1.1, y, z + 8), 0.18)
            plain(m, (x, y, z + 12.2), (0.55, 0.55, 0.55), RED)
        elif kind == 3:
            plain(m, (x, y, z + 1.45), (width + 0.56, depth + 0.56, 0.28), AMBER, omit, (0.55, 0.55, 0.55))


def crane(m, x, y, height, yaw, jib=30.0):
    """Tower crane: lattice mast, jib, counterweight, cab and warning lights. Low keeps the main members."""
    with m.at((x, y, 0), yaw):
        half = 0.9
        def lattice():
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                rod(m, (a * half, b * half, 0), (a * half, b * half, height), 0.24)
            for step in range(int(height / 3.2)):
                z, flip = step * 3.2, 1 if step % 2 else -1
                rod(m, (-half * flip, -half, z), (half * flip, -half, z + 3.2), 0.14)
                rod(m, (-half, -half * flip, z), (-half, half * flip, z + 3.2), 0.14)
            for step in range(int(jib / 2.6)):
                a = 1.5 + step * 2.6
                rod(m, (a, 0, height + 2.6), (a + 1.3, 0, height + 1.0), 0.12)
                rod(m, (a + 1.3, 0, height + 1.0), (a + 2.6, 0, height + 2.6), 0.12)
        m.lod(lattice, lambda: rod(m, (0, 0, 0), (0, 0, height), 0.9))
        rod(m, (-9, 0, height + 1.0), (jib, 0, height + 1.0), 0.28)
        rod(m, (0, 0, height), (0, 0, height + 7.5), 0.5)
        rod(m, (0, 0, height + 2.6), (jib - 1, 0, height + 2.6), 0.2)
        with m.high():
            rod(m, (0, 0, height + 7.4), (jib * 0.62, 0, height + 2.7), 0.1)
            rod(m, (0, 0, height + 7.4), (-8.4, 0, height + 1.2), 0.1)
            rod(m, (jib * 0.55, 0, height + 1.0), (jib * 0.55, 0, height - 9), 0.08)
        plain(m, (-8.2, 0, height + 0.4), (2.4, 1.6, 2.2), WALL_GREY)
        plain(m, (1.2, -0.9, height + 0.2), (1.6, 1.4, 1.9), COOL, tint=(0.35,) * 3)
        for spot in ((0, 0, height + 7.8), (jib, 0, height + 1.4)):
            plain(m, spot, (0.6, 0.6, 0.6), RED)


# The afterglow sits left of the Institute (game direction -0.55, -1). Keep the city low there.
GLOW = math.atan2(1, -0.55)


CRANES = ((34, 78, 30, 2.5, 30.0), (-84, 22, 27, -0.7, 26.0))


def skyline(m):
    """City blocks on a street grid, so real avenues open between them and rows overlap in depth."""
    rng = random.Random(2033)
    pitch = 18.5
    for column in range(-6, 7):
        for row in range(-6, 7):
            x, y = column * pitch + rng.uniform(-1.6, 1.6), row * pitch + rng.uniform(-1.6, 1.6)
            away, near = math.hypot(x, y), max(abs(x), abs(y))
            if near < 55 or away > 114 or any(math.hypot(x - c[0], y - c[1]) < 12 for c in CRANES):
                continue
            gap = abs((math.atan2(y, x) - GLOW + math.pi) % math.tau - math.pi)
            open_sky = min(1.0, 0.28 + max(0.0, gap - 0.20) * 1.35)
            # The tall towers stand far back, beyond the Company tower and the Contact pavilion, and the near rows stay low.
            cluster = max(math.exp(-((x - 84) ** 2 + (y - 50) ** 2) / 900), 0.85 * math.exp(-((x + 46) ** 2 + (y + 88) ** 2) / 900))
            storeys = 2.2 + max(0, away - 58) * 0.10 + rng.random() ** 1.6 * 6 + cluster * 15
            storeys = max(2, min(26, round(storeys * open_sky)))
            if rng.random() < 0.10 and storeys < 8:
                continue
            tower(m, rng, x, y, storeys, away)
    for x, y, height, yaw, jib in CRANES:
        crane(m, x, y, height, yaw, jib)
    street_lights(m)
    hills(m, rng)


def tower(m, rng, x, y, storeys, away):
    style, kind = rng.choices(range(4), (3, 3, 2, 3))[0], rng.randrange(5)
    if style == 0 and max(abs(x), abs(y)) < 64:
        style = 3  # A flat glass wall has nothing to show up close.
    width, depth = (rng.choice((9, 12, 12, 15, 15)) + rng.uniform(-0.6, 0.6) for _ in range(2))
    level = rng.uniform(0.62, 1.0)
    tint = tuple(level * c for c in rng.choice(((1, 1, 1), (1, 0.92, 0.84), (0.86, 0.94, 1.0), (1, 0.86, 0.76))))
    if storeys > 9 and rng.random() < 0.65:
        # Podium, shaft and a set-back top.
        low, cut = rng.randint(2, 4), rng.randint(2, max(3, storeys // 3))
        z = block(m, rng, x, y, width + 2.6, depth + 2.6, 0, low, 2 if style != 2 else 3, tint, away < 80 or max(abs(x), abs(y)) < 64)
        z = block(m, rng, x, y, width, depth, z, storeys - low - cut, style, tint)
        side = rng.choice((-1, 0, 1)) * width * 0.12
        crown_width, crown_depth = width * 0.74, depth * 0.78
        with m.high():
            plain(m, (x, y, z + 0.4), (width + 0.4, depth + 0.4, 1.0), WALL_GREY, hidden_sides(x, y) + " bottom", tint)
        z = block(m, rng, x + side, y, crown_width, crown_depth, z, cut, style, tint)
        crown(m, rng, x + side, y, crown_width, crown_depth, z, kind, tint)
        return
    z = block(m, rng, x, y, width, depth, 0, storeys, style, tint, away < 80 or max(abs(x), abs(y)) < 64)
    crown(m, rng, x, y, width, depth, z, kind, tint)


def street_lights(m):
    for side in range(4):
        with m.at(yaw=side * math.pi / 2):
            for index in range(8):
                x = -42 + index * 12.0
                rod(m, (x, 45.6, 0), (x, 45.6, 6.6), 0.13)
                rod(m, (x, 45.6, 6.55), (x, 44.2, 6.75), 0.09)
                plain(m, (x, 44.0, 6.72), (0.32, 0.8, 0.09), AMBER, "top")


def hills(m, rng):
    """Two overlapping ridges just inside the sky dome; the fog does the rest."""
    for radius, low, rise, tone in ((123.0, 5.0, 11.0, 0.8), (118.0, 1.5, 6.5, 0.6)):
        waves = [(n, rng.uniform(0, math.tau), 1 / n ** 0.7) for n in (2, 3, 5, 8, 13, 21)]
        total = sum(weight for _, _, weight in waves)
        points, normals, tints = [], [], []
        count = 96
        for step in range(count + 1):
            angle = math.tau * step / count
            height = low + rise * (0.5 + 0.5 * sum(math.sin(n * angle + p) * w for n, p, w in waves) / total * 1.7)
            for z in (-1.0, height):
                points.append((math.cos(angle) * radius, math.sin(angle) * radius, z))
                normals.append((-math.cos(angle), -math.sin(angle), 0.4))
                tints.append((tone,) * 3)
        faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(count)]
        m.add(CITY, points, faces, normals, [swatch(HILL)] * len(points), tint=tints)
