"""Architectural parts built on mesh.Geometry.

Every method works in the current elevation frame (see Geometry.face): x runs right
as seen from outside, z up, y = 0 is the wall plane, negative y projects out and
positive y goes into the building. An opening is (centre x, bottom z, width, height).
"""
from contextlib import nullcontext
import math
import random

from mathutils import Vector

from mesh import Geometry

# rooms.webp: 4 x 2 cells of 512 px. Rectangles are left, top, width, height in pixels.
ROOM_PARTS = {"back": (0, 0, 512, 336), "side": (0, 336, 160, 176), "ceiling": (160, 336, 128, 176),
              "floor": (288, 336, 128, 176), "blind": (416, 336, 96, 176)}
ROOM_KINDS = ("office", "library", "classroom", "meeting", "lobby", "workshop", "lounge", "late shift")
ROOM_ASPECT = 4.6 / 3.0
DARK_ROOM = (0.045, 0.055, 0.085)

# Extrusion profiles as (out, up) in metres, bottom to top.
CORNICE = ((0, 0), (0.05, 0), (0.05, 0.05), (0.10, 0.07), (0.15, 0.12), (0.17, 0.19), (0.30, 0.19), (0.30, 0.31),
           (0.34, 0.33), (0.38, 0.39), (0.38, 0.43), (0, 0.46))
STRING_COURSE = ((0, 0), (0.035, 0.02), (0.07, 0.07), (0.07, 0.15), (0, 0.18))
PLINTH = ((0.09, 0), (0.09, 0.44), (0.06, 0.48), (0, 0.50))
COPING = ((-0.03, -0.02), (0.05, -0.02), (0.05, 0.05), (-0.17, 0.09), (-0.36, 0.05), (-0.36, -0.02))
GUTTER = ((0.02, 0), (0.07, 0.01), (0.12, 0.05), (0.135, 0.10), (0.15, 0.10), (0.15, 0.115), (0.12, 0.115), (0.105, 0.06), (0.06, 0.03), (0.02, 0.025))


class Module(Geometry):
    """One building or landscape piece. Get it from kit.module(name)."""

    def __init__(self, name, tiles):
        super().__init__(name, tiles)
        self.rng = random.Random(name)
        self.rooms = []

    # ---- walls and openings ----

    def wall(self, finish, x0, x1, z0, z1, openings=(), reveal=0.25, reveal_finish=None, y=0.0, turn=False):
        """Elevation with real holes and reveals. A grid keeps it watertight and gives occlusion somewhere to land."""
        reveal_finish = reveal_finish or finish
        holes = [(x - w / 2, x + w / 2, z, z + h) for x, z, w, h in openings]
        for a, b, c, d in holes:
            if a < x0 - 1e-6 or b > x1 + 1e-6 or c < z0 - 1e-6 or d > z1 + 1e-6:
                raise ValueError(f"{self.name}: opening {(a, b, c, d)} leaves the wall {(x0, x1, z0, z1)}")
        across = self._cuts([x0, x1] + [v for hole in holes for v in hole[:2]])
        upward = self._cuts([z0, z1] + [v for hole in holes for v in hole[2:]])
        for a, b in zip(across, across[1:]):
            for c, d in zip(upward, upward[1:]):
                x, z = (a + b) / 2, (c + d) / 2
                if not any(h[0] < x < h[1] and h[2] < z < h[3] for h in holes):
                    self.quad(finish, (a, y, c), (b, y, c), (b, y, d), (a, y, d), turn=turn)
        for a, b, c, d in holes:
            back = y + reveal
            self.quad(reveal_finish, (a, y, c), (a, back, c), (a, back, d), (a, y, d))
            self.quad(reveal_finish, (b, back, c), (b, y, c), (b, y, d), (b, back, d))
            self.quad(reveal_finish, (a, y, d), (a, back, d), (b, back, d), (b, y, d))
            self.quad(reveal_finish, (a, back, c), (a, y, c), (b, y, c), (b, back, c))

    @staticmethod
    def _cuts(values, longest=3.2):
        cuts = sorted({round(v, 5) for v in values})
        result = [cuts[0]]
        for value in cuts[1:]:
            pieces = math.ceil((value - result[-1]) / longest)
            start = result[-1]
            result += [start + (value - start) * i / pieces for i in range(1, pieces + 1)]
        return result

    def window(self, opening, reveal=0.25, columns=2, transoms=(), finish="Blackened steel", frame=0.055,
               mullion=0.04, sill="Limestone trim", glass="Clear glass", interior=True, **room):
        """Recessed window: frame, glazing bars, glass, sill and a furnished room behind.

        `transoms` are fractions of the height. Extra options go to room(). Pass
        interior=False when a room built from the adjoining facade already fills the view.
        """
        x, z, width, height = opening
        y = reveal - 0.05
        self.frame_bars(finish, opening, y, frame, frame + 0.02, columns, transoms, mullion)
        self.panel(glass, x, z + frame, width - frame * 2, height - frame * 2, y + 0.03)
        if sill:
            self.box(sill, (x, reveal / 2 - 0.045, z - 0.035), (width + 0.16, reveal + 0.09, 0.09), 0.012, "back")
        if interior:
            self.room(opening, y + 0.09, **room)

    def frame_bars(self, finish, opening, y, frame, depth, columns=1, transoms=(), mullion=0.04):
        """Outer frame plus glazing bars. Only the faces a visitor can see are built."""
        x, z, width, height = opening
        left, right, middle, y = x - width / 2, x + width / 2, z + height / 2, y + depth / 2 - 0.02
        self.box(finish, (left + frame / 2, y, middle), (frame, depth, height), omit="left back top bottom")
        self.box(finish, (right - frame / 2, y, middle), (frame, depth, height), omit="right back top bottom")
        self.box(finish, (x, y, z + frame / 2), (width, depth, frame), omit="left right back bottom")
        self.box(finish, (x, y, z + height - frame / 2), (width, depth, frame), omit="left right back top")
        for column in range(1, columns):
            self.box(finish, (left + width * column / columns, y, middle), (mullion, depth * 0.9, height - frame * 2), omit="back top bottom")
        for fraction in transoms:
            self.box(finish, (x, y, z + height * fraction), (width - frame * 2, depth * 0.8, mullion), omit="back left right")

    # ---- interiors ----

    @staticmethod
    def _room_uv(kind, part, u, v):
        """Atlas position for u, v in 0..1 with v pointing up."""
        left, top, width, height = ROOM_PARTS[part]
        inset = 1.5
        px = kind % 4 * 512 + left + inset + u * (width - inset * 2)
        py = kind // 4 * 512 + top + inset + (1 - v) * (height - inset * 2)
        return px / 2048, 1 - py / 1024

    def room(self, opening, y, depth=3.0, kind=None, lit=None, blind=None, drop=None, margin=0.12, rise=0.15, props=True):
        """Interior box behind an opening. `kind` is a ROOM_KINDS name or index.

        lit: True, False or None for a natural mix. blind: 0..1 share of the glass covered,
        or None for a natural mix. drop: how far the floor sits below the opening.
        """
        x, z, width, height = opening
        rng = self.rng
        kind = rng.randrange(8) if kind is None else ROOM_KINDS.index(kind) if isinstance(kind, str) else kind
        lit = rng.random() < 0.74 if lit is None else lit
        drop = (0.55 if z > 0.6 else 0.0) if drop is None else drop
        level = rng.uniform(0.68, 1.0)
        warm = rng.uniform(0.94, 1.0)
        tint = (level, level * warm, level * warm * rng.uniform(0.9, 1.0)) if lit else DARK_ROOM
        left, right = x - width / 2 - margin, x + width / 2 + margin
        floor, top, back = z - drop, z + height + rise, y + depth
        ends = [self.frame @ Vector(corner) for corner in ((left, y, floor), (right, back, top))]
        self.rooms.append(tuple(tuple(sorted((a, b))) for a, b in zip(*ends)))
        aspect = (right - left) / (top - floor)
        # Crop the picture rather than stretch it, so shelves and desks keep their proportions.
        share = min(1.0, aspect / ROOM_ASPECT)
        tall = min(1.0, ROOM_ASPECT / aspect)
        start = rng.uniform(0, 1 - share)
        u0, u1 = (start, start + share) if rng.random() < 0.5 else (start + share, start)
        uv = lambda part, *corners: [self._room_uv(kind, part, u, v) for u, v in corners]
        self.quad("Rooms", (left, back, floor), (right, back, floor), (right, back, top), (left, back, top),
                  uvs=uv("back", (u0, 0), (u1, 0), (u1, tall), (u0, tall)), tint=tint)
        side = uv("side", (0, 0), (1, 0), (1, 1), (0, 1))
        self.quad("Rooms", (left, y, floor), (left, back, floor), (left, back, top), (left, y, top), uvs=side, tint=tint)
        self.add("Rooms", [(right, y, floor), (right, back, floor), (right, back, top), (right, y, top)], [(3, 2, 1, 0)], uvs=side, tint=tint)
        self.quad("Rooms", (left, y, floor), (right, y, floor), (right, back, floor), (left, back, floor),
                  uvs=uv("floor", (0, 0), (1, 0), (1, 1), (0, 1)), tint=tint)
        self.quad("Rooms", (left, back, top), (right, back, top), (right, y, top), (left, y, top),
                  uvs=uv("ceiling", (0, 0), (1, 0), (1, 1), (0, 1)), tint=tint)
        if blind is None:
            blind = rng.choice((0, 0, 0, 0.18, 0.3, 0.45)) if lit else rng.choice((0, 0, 0.5, 1))
        if blind:
            length = height * blind
            self.quad("Rooms", (x - width / 2, y - 0.02, z + height - length), (x + width / 2, y - 0.02, z + height - length),
                      (x + width / 2, y - 0.02, z + height), (x - width / 2, y - 0.02, z + height),
                      uvs=uv("blind", (0, 1 - blind), (1, 1 - blind), (1, 1), (0, 1)), tint=tint if lit else (0.13, 0.14, 0.17))
        if props and lit:
            with self.high():
                self._room_props(kind, (left, right), (floor, top), (y, back), tint)

    def _room_props(self, kind, across, upward, inward, tint):
        """A table near the glass and pendant lamps mid-room, so the parallax is obvious."""
        rng = self.rng
        left, right = across
        floor, top = upward
        near, back = inward
        swatch = self._room_uv(1, "blind", 0.5, 0.5)
        def block(at, size, shade):
            faces = {"front": 0.55, "top": 1.0, "left": 0.4, "right": 0.4}
            for name, light in faces.items():
                omit = " ".join(side for side in ("left", "right", "front", "back", "top", "bottom") if side != name)
                self.box("Rooms", at, size, omit=omit, uvs=[swatch] * 4, tint=tuple(t * light * s for t, s in zip(tint, shade)))
        if right - left > 1.5 and ROOM_KINDS[kind] not in ("lobby", "lounge"):
            x, width = rng.uniform(left + 0.7, right - 0.7), min(1.3, right - left - 0.4)
            x = min(max(x, left + width / 2 + 0.1), right - width / 2 - 0.1)
            y = near + 0.85
            block((x, y, floor + 0.73), (width, 0.6, 0.05), (0.62, 0.5, 0.42))
            for side in (-1, 1):
                block((x + side * (width / 2 - 0.06), y, floor + 0.36), (0.05, 0.5, 0.70), (0.16, 0.16, 0.18))
            if ROOM_KINDS[kind] in ("office", "meeting", "late shift"):
                block((x + rng.uniform(-0.3, 0.3), y, floor + 0.95), (0.42, 0.04, 0.28), (0.10, 0.11, 0.13))
        if ROOM_KINDS[kind] in ("library", "meeting", "lobby", "lounge"):
            y, z = near + (back - near) * 0.42, top - 0.75
            count = max(1, round((right - left) / 1.5))
            for index in range(count):
                x = left + (right - left) * (index + 0.5) / count
                block((x, y, (z + top) / 2 + 0.07), (0.014, 0.014, top - z - 0.14), (0.1, 0.1, 0.1))
                block((x, y, z + 0.07), (0.22, 0.22, 0.12), (0.14, 0.13, 0.12))
                self.quad("Amber light", (x - 0.09, y + 0.09, z), (x + 0.09, y + 0.09, z), (x + 0.09, y - 0.09, z), (x - 0.09, y - 0.09, z))

    def check_rooms(self, footprint):
        """Rooms must stay inside the building, and two rooms must never share space: their walls are one-sided."""
        problems = []
        if footprint:
            for box in self.rooms:
                for (low, high), limit in zip(box, footprint):
                    if low < -limit / 2 - 0.02 or high > limit / 2 + 0.02:
                        problems.append(f"a room reaches {max(-low, high):.2f} m from the centre; the footprint ends at {limit / 2:.2f} m")
        for index, one in enumerate(self.rooms):
            for other in self.rooms[index + 1:]:
                if all(min(a[1], b[1]) - max(a[0], b[0]) > 0.05 for a, b in zip(one, other)):
                    spot = ", ".join(f"{(max(a[0], b[0]) + min(a[1], b[1])) / 2:.1f}" for a, b in zip(one, other))
                    problems.append(f"two rooms overlap near ({spot})")
        return problems

    # ---- curtain walls, doors ----

    def curtain_wall(self, x0, x1, z0, floors, bays, spandrel=0.55, fin=0.16, finish="Blackened steel",
                     panel="Blue glass", rooms_per_floor=2, kinds=(0, 3, 6, 7, 0), lit=None, depth=3.2, transom=None):
        """Glazed grid: `floors` lists storey heights. Glass sits 60 mm behind the wall plane; fins project by `fin`.

        `transom` adds a glazing bar at that fraction of each storey. rooms_per_floor=0 builds
        glass only, for a side that looks into rooms owned by the adjoining facade.
        """
        width = x1 - x0
        z = z0
        for storey in floors:
            if spandrel:
                self.panel(panel, (x0 + x1) / 2, z, width, spandrel, 0.05)
                self.box(finish, ((x0 + x1) / 2, 0.03, z + spandrel), (width, 0.10, 0.06), omit="back left right")
            clear = storey - spandrel
            self.panel("Clear glass", (x0 + x1) / 2, z + spandrel, width, clear, 0.06)
            if transom:
                self.box(finish, ((x0 + x1) / 2, 0.035, z + spandrel + clear * transom), (width, 0.07, 0.045), omit="back left right")
            self.box(finish, ((x0 + x1) / 2, 0.02, z + storey - 0.03), (width, 0.12, 0.07), omit="back left right")
            # Partitions land on mullions, never in the middle of a pane.
            edges = [x0 + width * round(bays * i / rooms_per_floor) / bays for i in range(rooms_per_floor + 1)] if rooms_per_floor else []
            for a, b in zip(edges, edges[1:]):
                self.room(((a + b) / 2, z + spandrel, b - a, clear), 0.10, depth, self.rng.choice(kinds), lit,
                          drop=min(spandrel, 0.35), margin=0, rise=0)
            z += storey
        height = z - z0
        for column in range(bays + 1):
            x = x0 + width * column / bays
            self.box(finish, (x, 0.05 - (fin + 0.05) / 2, z0 + height / 2), (0.055, fin + 0.05, height), 0.008, "back")

    def door(self, x=0.0, z=0.0, width=2.2, height=2.6, y=0.25, leaves=2, transom=0.45, finish="Blackened steel",
             handle="Bronze", solid=False, room="lobby", room_width=None, depth=3.4, opens=None):
        """Glazed or solid door set: frame, leaves, pull bars, kick plates, closers, hinges and a threshold.

        The set fills an opening of width x (height + transom). Cut that opening in the wall first.
        `opens` names the leaves the game may move, by index from the left. The rest stay part of the wall.
        """
        total, edge = height + transom, 0.07
        self.frame_bars(finish, (x, z, width, total), y, edge, 0.12)
        if transom:
            self.box(finish, (x, y + 0.03, z + height), (width - edge * 2, 0.12, 0.07), omit="back left right")
            self.panel("Clear glass", x, z + height + 0.03, width - edge * 2, transom - edge - 0.03, y + 0.05)
        self.box("Brushed steel", (x, y - 0.02, z + 0.012), (width, 0.22, 0.024), omit="bottom back left right")
        leaf = (width - edge * 2) / leaves
        for index in range(leaves):
            centre = x - width / 2 + edge + leaf * (index + 0.5)
            inner = 1 if index < leaves / 2 else -1
            if leaves == 1:
                inner = 1
            hinge = centre - inner * (leaf - 0.012) / 2
            with self.leaf(opens[index], (hinge, y + 0.03, z)) if opens and index in opens else nullcontext():
                self._leaf(centre, z + 0.03, leaf - 0.012, height - 0.07, y + 0.03, inner, finish, handle, solid)
        if room is not None:
            self.room((x, z, width, total), y + 0.14, depth, room, True, 0, margin=((room_width or width) - width) / 2, rise=0.1, props=False)

    def _leaf(self, x, z, width, height, y, inner, finish, handle, solid):
        stile, bottom, thick = 0.085, 0.24, 0.05
        if solid:
            self.box(finish, (x, y, z + height / 2), (width, thick, height), 0.006, "back")
            for low, tall in ((0.12, 0.38), (0.55, 0.60)):
                self.box(finish, (x, y - thick / 2, z + height * (low + tall / 2 - 0.02)), (width - 0.24, 0.03, height * (tall - 0.08)), 0.012, "back")
        else:
            for side in (-1, 1):
                self.box(finish, (x + side * (width - stile) / 2, y, z + height / 2), (stile, thick, height), omit="back top bottom")
            self.box(finish, (x, y, z + bottom / 2), (width - stile * 2, thick, bottom), omit="back left right bottom")
            self.box(finish, (x, y, z + height - stile / 2), (width - stile * 2, thick, stile), omit="back left right top")
            self.panel("Clear glass", x, z + bottom, width - stile * 2, height - bottom - stile, y + 0.005)
        pull = x + inner * (width / 2 - stile / 2)
        front = y - thick / 2
        length = min(1.1, height * 0.42)
        self.tube(handle, [(pull, front - 0.075, z + 0.72), (pull, front - 0.075, z + 0.72 + length)], 0.017, 10)
        with self.high():
            for up in (0.14, length - 0.14):
                self.tube(handle, [(pull, front, z + 0.72 + up), (pull, front - 0.075, z + 0.72 + up)], 0.009, 6)
            self.box("Brushed steel", (x, front - 0.003, z + 0.13), (width - 0.05, 0.006, 0.19), omit="back")
            hinge = x - inner * (width / 2 - 0.004)
            for share in (0.1, 0.5, 0.9):
                self.tube("Brushed steel", [(hinge, front - 0.008, z + height * share - 0.055), (hinge, front - 0.008, z + height * share + 0.055)], 0.011, 6)
            closer = x - inner * width * 0.22
            self.box("Brushed steel", (closer, front - 0.028, z + height - 0.05), (0.24, 0.055, 0.06), 0.006, "back")
            self.bar("Brushed steel", (closer, front - 0.05, z + height - 0.01), (closer + inner * 0.27, front - 0.02, z + height + 0.012), 0.02, 0.008)

    # ---- stone, stairs, metalwork ----

    def column(self, x, y, z, height, radius=0.32, finish="Limestone trim", segments=28):
        """Classical column: square plinth, turned base, tapered shaft, turned capital and square abacus."""
        r, top = radius, radius * 0.86
        self.box(finish, (x, y, z + r * 0.18), (r * 2.8, r * 2.8, r * 0.36), 0.012, "bottom")
        self.box(finish, (x, y, z + height - r * 0.17), (r * 2.6, r * 2.6, r * 0.34), 0.012, "top")
        base, cap = r * 0.36, height - r * 0.34
        self.lathe(finish, ((r * 1.30, base), (r * 1.36, base + r * 0.10), (r * 1.30, base + r * 0.20), (r * 1.10, base + r * 0.24),
                            (r * 1.08, base + r * 0.32), (r * 1.17, base + r * 0.38), (r * 1.15, base + r * 0.47), (r, base + r * 0.52),
                            (r, height * 0.36), (r * 0.955, height * 0.62), (top, cap - r * 0.62), (top * 1.09, cap - r * 0.60),
                            (top * 1.09, cap - r * 0.52), (top, cap - r * 0.50), (top, cap - r * 0.34), (top * 1.22, cap - r * 0.12),
                            (top * 1.32, cap)), (x, y, z), segments)

    def steps(self, x, y, z, width, count, rise=0.15, run=0.34, finish="Granite", strip="Bronze"):
        """Flight climbing into the building from its front edge at y. Each tread has a 20 mm nosing and a metal strip."""
        for index in range(count):
            front = y + index * run
            deep = run + 0.03 if index < count - 1 else run
            top = z + (index + 1) * rise
            self.box(finish, (x, front + deep / 2, top - 0.025), (width, deep + 0.02, 0.05), 0.008, "back")
            self.box(finish, (x, front + deep / 2 + 0.01, z + (index + 0.5) * rise * 1.0 - 0.025), (width - 0.03, deep, (index + 1) * rise - 0.05), omit="back bottom top")
            if strip:
                with self.high():
                    self.box(strip, (x, front + 0.045, top + 0.002), (width - 0.12, 0.028, 0.012), omit="bottom")

    def railing(self, path, height=1.05, infill="bars", finish="Blackened steel", rail="Blackened steel", spacing=1.4):
        """Guard rail along a path. infill: "bars", "glass" or None."""
        for start, end in zip(path, path[1:]):
            start, end = Vector(start), Vector(end)
            up = Vector((0, 0, height))
            length = (end - start).length
            count = max(1, math.ceil(length / spacing))
            self.bar(rail, start + up, end + up, 0.055, 0.03)
            for index in range(count + 1):
                foot = start.lerp(end, index / count)
                self.bar(finish, foot, foot + up, 0.04, 0.04)
            if infill == "glass":
                a, b = start.lerp(end, 0.02), end.lerp(start, 0.02)
                low, high = Vector((0, 0, 0.08)), Vector((0, 0, height - 0.06))
                self.quad("Clear glass", a + low, b + low, b + high, a + high)
            elif infill == "bars":
                low = Vector((0, 0, 0.09))
                self.bar(finish, start + low, end + low, 0.03, 0.03)
                with self.high():
                    bars = round(length / 0.115)
                    for index in range(1, bars):
                        foot = start.lerp(end, index / bars) + low
                        self.tube(finish, [foot, foot + Vector((0, 0, height - 0.09))], 0.007, 4, caps=False)

    def downpipe(self, x, z0, z1, y=-0.10, radius=0.045, finish="Blackened steel"):
        """Rainwater pipe with a hopper head, wall brackets and a shoe."""
        self.tube(finish, [(x, y - 0.07, z0 + 0.10), (x, y, z0 + 0.24), (x, y, z1 - 0.2)], radius, 10)
        self.box(finish, (x, y, z1 - 0.1), (0.24, 0.18, 0.22), 0.012)
        with self.high():
            for index in range(max(2, round((z1 - z0) / 1.8))):
                z = z0 + 0.5 + index * 1.8
                if z < z1 - 0.4:
                    self.box(finish, (x, y / 2 - 0.01, z), (radius * 2 + 0.05, abs(y) + 0.09, 0.035), 0.004, "back")

    def vent(self, x, z, width, height, finish="Blackened steel"):
        """Louvred grille. Low keeps the frame and a plain panel."""
        self.box(finish, (x, -0.02, z + height / 2), (width, 0.04, height), omit="back")
        with self.high():
            self.box(finish, (x, -0.045, z + 0.02), (width, 0.05, 0.04), 0.004, "back")
            self.box(finish, (x, -0.045, z + height - 0.02), (width, 0.05, 0.04), 0.004, "back")
            for side in (-1, 1):
                self.box(finish, (x + side * (width / 2 - 0.02), -0.045, z + height / 2), (0.04, 0.05, height), 0.004, "back")
            blades = max(2, round((height - 0.08) / 0.07))
            for index in range(blades):
                low = z + 0.05 + (height - 0.1) * index / blades
                a, b = x - width / 2 + 0.04, x + width / 2 - 0.04
                self.quad(finish, (a, -0.068, low), (b, -0.068, low), (b, -0.044, low + 0.055), (a, -0.044, low + 0.055))

    def gutter(self, path, closed=False, finish="Blackened steel"):
        """Half-round gutter along the eaves; see Geometry.extrude for the path direction."""
        self.extrude(finish, GUTTER, path, closed)

    # ---- light ----

    def wash(self, x, z, width, height, up=True, strength=1.0, y=-0.014):
        """Lamplight painted on a wall. `z` is the lamp end; the scallop spreads up or down from it."""
        low, high = (z, z + height) if up else (z - height, z)
        v0, v1 = (0.01, 0.99) if up else (0.99, 0.01)
        self.panel("Light wash", x, low, width, high - low, y, uvs=[(0.005, v0), (0.495, v0), (0.495, v1), (0.005, v1)], tint=(strength,) * 3)

    def pool(self, x, y, radius, z=0.02, strength=1.0):
        """Lamplight on the ground."""
        self.quad("Light wash", (x - radius, y - radius, z), (x + radius, y - radius, z), (x + radius, y + radius, z), (x - radius, y + radius, z),
                  uvs=[(0.505, 0.01), (0.995, 0.01), (0.995, 0.99), (0.505, 0.99)], tint=(strength,) * 3)

    def wall_light(self, x, z, finish="Bronze", up=True, down=True, reach=1.7):
        """Up-and-down cylinder light with its glow on the wall. 0.15 m deep, so mount it at 2.1 m or higher."""
        self.tube(finish, [(x, -0.09, z - 0.14), (x, -0.09, z + 0.14)], 0.055, 14, caps=False)
        self.box(finish, (x, -0.02, z), (0.07, 0.04, 0.12), omit="back")
        for wanted, end, sign in ((up, z + 0.13, 1), (down, z - 0.13, -1)):
            ring = [(x + math.cos(t * math.tau / 10) * 0.045, -0.09 + math.sin(t * math.tau / 10) * 0.045, end) for t in range(10)]
            self.add("Amber light" if wanted else finish, ring, [tuple(range(10))], [(0, 0, sign)] * 10)
            if wanted:
                self.wash(x, z + sign * 0.10, reach * 0.9, reach, up=sign > 0)

    def strip(self, start, end, size=0.03):
        """Thin linear light, for coves, stair edges and shadow gaps. The puddle mirror skips it, because it would break into speckle."""
        self.bar("Strip light", start, end, size, size)

    def downlight(self, x, y, z, radius=0.055, finish="Blackened steel"):
        """Recessed soffit light, seen from below."""
        ring = [(x + math.cos(t * math.tau / 12) * radius, y + math.sin(t * math.tau / 12) * radius, z - 0.006) for t in range(12)]
        self.add("Amber light", ring, [tuple(range(12))], [(0, 0, -1)] * 12)
        with self.high():
            rim = [(px + (px - x) * 0.35, py + (py - y) * 0.35, z - 0.004) for px, py, _ in ring]
            self.add(finish, ring + rim, [(i, (i + 1) % 12, 12 + (i + 1) % 12, 12 + i) for i in range(12)], [(0, 0, -1)] * 24)

    def lamp(self, position, power=300, color="ffb070", radius=0.15):
        """Suggest a real point light. Previews render it; the export lists it for the runtime, which can afford few."""
        self.lights.append((self.frame @ Vector(position), power, color, radius))

    # ---- fixed gameplay parts ----

    def anchor(self, name, position):
        """Named empty the game looks up. The names in art/universe-manifest.json are fixed."""
        self.anchors.append((name, self.frame @ Vector(position)))

    def sign_and_door(self, title, depth, brackets=None):
        """Door and sign anchors plus the night-plate backing at the exact place the game draws its sign.

        Call this in the building's root frame. The plate is 3.36 x 1.12 m, centred 3.39 m up,
        with its face 0.32 m outside the footprint. `brackets` ties it back to a wall at that y.
        """
        front = -depth / 2
        self.anchor(f"{title}_Door", (0, front, 0))
        self.anchor(f"{title}_Sign", (0, front - 0.324, 3.39))
        self.box("Blackened steel", (0, front - 0.26, 3.39), (3.36, 0.12, 1.12), 0.012)
        wall = front if brackets is None else brackets
        for side in (-1, 1):
            self.box("Blackened steel", (side * 1.35, (wall + front - 0.20) / 2, 3.39), (0.06, wall - front + 0.20, 0.5), omit="front back")
        with self.high():
            for x in (-1.0, 0, 1.0):
                self.box("Blackened steel", (x, front - 0.38, 4.08), (0.05, 0.36, 0.02))
                self.box("Blackened steel", (x, front - 0.55, 4.05), (0.22, 0.06, 0.05), 0.008)
                self.box("Amber light", (x, front - 0.55, 4.02), (0.18, 0.035, 0.008), omit="top")
