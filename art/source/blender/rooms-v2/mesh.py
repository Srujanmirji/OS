"""Geometry core for the room kit: parts with metre-scaled UVs, bevels and lightmap density.

Axes: X right, Z up. Every frame is seen from its front: -Y points at the viewer and +Y
goes into the wall. Blender's -Y exports as glTF +Z, the wall with the door.

A room is built once per tier. `self.high` tells a part how much detail it may spend, so
Low has its own simpler mesh and its own lightmap instead of a hidden copy of High's.
"""
from collections import defaultdict
from contextlib import contextmanager
import math
import random

from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

UP = Vector((0, 0, 1))
SIDES = {"left": (0, -1), "right": (0, 1), "front": (1, -1), "back": (1, 1), "bottom": (2, -1), "top": (2, 1)}
SMOOTH_ANGLE = math.radians(42)


def linear(hex_color):
    hex_color = hex_color.lstrip("#")
    channels = (int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels)


def newell(points):
    normal = Vector((0, 0, 0))
    for a, b in zip(points, points[1:] + points[:1]):
        normal += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    return normal.normalized() if normal.length > 1e-12 else UP.copy()


def smooth_path(controls, steps):
    """Catmull-Rom through every control point."""
    padded = [controls[0] * 2 - controls[1], *controls, controls[-1] * 2 - controls[-2]]
    path = []
    for a, b, c, d in zip(padded, padded[1:], padded[2:], padded[3:]):
        for i in range(steps):
            t = i / steps
            path.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    return [*path, controls[-1]]


class Group:
    """One finish: everything that becomes a single draw."""

    def __init__(self):
        self.points, self.normals, self.uvs, self.tints, self.density, self.parts, self.faces = [], [], [], [], [], [], []

    def triangles(self):
        return sum(len(face) - 2 for face in self.faces)


class Geometry:
    """Collects parts by finish in room coordinates."""

    def __init__(self, finishes, high=True):
        self.finishes, self.high = finishes, high
        self.groups = defaultdict(Group)
        self.frame = Matrix.Identity(4)
        self.detail = 1.0
        self.part = 0

    # ---- placement ----

    @contextmanager
    def at(self, position=(0, 0, 0), yaw=0.0, tilt=0.0, roll=0.0):
        """Shift and turn (radians) everything inside: yaw about Z, tilt about X, roll about Y."""
        before = self.frame
        self.frame = (before @ Matrix.Translation(position) @ Matrix.Rotation(yaw, 4, "Z")
                      @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Rotation(roll, 4, "Y"))
        try:
            yield self
        finally:
            self.frame = before

    @contextmanager
    def lightmap(self, density):
        """Texels per metre inside, relative to the walls. 0.4 suits clutter, 2 a hero surface."""
        before = self.detail
        self.detail = before * density
        try:
            yield self
        finally:
            self.detail = before

    # ---- raw parts ----

    def tile(self, finish):
        if finish not in self.finishes:
            raise KeyError(f"Unknown finish {finish!r}. Use one of: {', '.join(self.finishes)}")
        return self.finishes[finish].get("tile") or 1

    def project(self, finish, point, normal, grain, shift):
        """Planar UV in metres in the part's own frame. Timber runs along U, which follows `grain` (0, 1 or 2)."""
        axis = max(range(3), key=lambda i: abs(normal[i]))
        across = [i for i in range(3) if i != axis]
        if grain in across:
            across.sort(key=lambda i: i != grain)
        elif grain is not None:
            across.reverse()
        tile = self.tile(finish)
        u, v = (point[i] for i in across)
        # Keep V up and U to the right as seen from outside, so relief is lit the right way round.
        first, second = Vector((0, 0, 0)), Vector((0, 0, 0))
        first[across[0]], second[across[1]] = 1, 1
        if first.cross(second).dot(normal) < 0:
            u = -u
        return u / tile + shift[0], v / tile + shift[1]

    def add(self, finish, points, faces, normals=None, uvs=None, tint=(1, 1, 1), grain=None, shift=None):
        """Add one part. Winding is corrected from the normals; without normals each face is flat."""
        points = [Vector(p) for p in points]
        self.part += 1
        if shift is None:
            # Boards cut from one spot of the veneer would all look alike.
            rng = random.Random(self.part * 7919)
            shift = (rng.random(), rng.random()) if self.finishes.get(finish, {}).get("grain") else (0, 0)
        if normals is None:
            flat, flat_uvs, flat_faces, flat_normals = [], [], [], []
            for face in faces:
                corners = [points[i] for i in face]
                normal = newell(corners)
                flat_faces.append(tuple(range(len(flat), len(flat) + len(face))))
                flat += corners
                flat_normals += [normal] * len(face)
                flat_uvs += [uvs[i] for i in face] if uvs else []
            points, faces, normals, uvs = flat, flat_faces, flat_normals, flat_uvs or None
        normals = [Vector(n).normalized() for n in normals]
        uvs = uvs or [self.project(finish, p, n, grain, shift) for p, n in zip(points, normals)]
        turned = self.frame.to_3x3()
        self.tile(finish)
        group = self.groups[finish]
        start = len(group.points)
        placed = [self.frame @ p for p in points]
        aimed = [(turned @ n).normalized() for n in normals]
        group.points += placed
        group.normals += aimed
        group.uvs += uvs
        tint = linear(tint) if isinstance(tint, str) else tint
        group.tints += [tint] * len(placed)
        group.density += [self.detail] * len(placed)
        group.parts += [self.part] * len(placed)
        for face in [piece for face in faces for piece in self._split(placed, face)]:
            if newell([placed[i] for i in face]).dot(sum((aimed[i] for i in face), Vector((0, 0, 0)))) < 0:
                face = tuple(reversed(face))
            group.faces.append(tuple(start + i for i in face))

    @staticmethod
    def _split(points, face):
        if len(face) <= 4:
            return [face]
        return [tuple(face[i] for i in triangle) for triangle in tessellate_polygon([[points[i] for i in face]])]

    def quad(self, finish, a, b, c, d, **options):
        """Flat polygon, counter-clockwise when seen from its visible side."""
        self.add(finish, [a, b, c, d], [(0, 1, 2, 3)], **options)

    def panel(self, finish, x, z, width, height, y=0.0, **options):
        """Upright rectangle facing the viewer. x is its centre and z its bottom."""
        l, r, t = x - width / 2, x + width / 2, z + height
        self.quad(finish, (l, y, z), (r, y, z), (r, y, t), (l, y, t), **options)

    def picture(self, finish, x, z, width, height, y=0.0, cell=(0, 0, 1, 1), **options):
        """A panel whose UVs run 0 to 1 across it, or across one (u0, v0, u1, v1) cell of an atlas."""
        u0, v0, u1, v1 = cell
        self.panel(finish, x, z, width, height, y, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)], **options)

    def slab(self, finish, points, z, down=False, **options):
        """Horizontal polygon with one side: up for floors, down for ceilings."""
        points = [(p[0], p[1], z) for p in points]
        if (newell([Vector(p) for p in points]).z < 0) != down:
            points.reverse()
        self.add(finish, points, [tuple(range(len(points)))], **options)

    def box(self, finish, at, size, bevel=0.0, omit="", grain="auto", **options):
        """Box from its centre. `omit` lists hidden faces, such as "back bottom". Timber runs along its longest side.

        A bevel costs High 44 triangles. The flat faces keep their own normals, so only the edge catches light.
        """
        hidden = {SIDES[name] for name in omit.split()}
        shown = [side for side in SIDES.values() if side not in hidden]
        half = [value / 2 for value in size]
        if grain == "auto":
            grain = max(range(3), key=lambda i: size[i]) if self.finishes.get(finish, {}).get("grain") else None
        bevel = min(bevel, *(value * 0.9 for value in half)) if self.high else 0
        points, normals, faces, lookup = [], [], [], {}
        for axis, sign in shown:
            first, second = (axis + 1) % 3, (axis + 2) % 3
            ring = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                point = [0, 0, 0]
                point[axis] = sign * half[axis]
                point[first] = a * (half[first] - (bevel if (first, a) in shown else 0))
                point[second] = b * (half[second] - (bevel if (second, b) in shown else 0))
                signs = [0, 0, 0]
                signs[axis], signs[first], signs[second] = sign, a, b
                lookup[axis, tuple(signs)] = len(points)
                ring.append(len(points))
                points.append(Vector(point) + Vector(at))
                normal = [0, 0, 0]
                normal[axis] = sign
                normals.append(normal)
            faces.append(tuple(ring))
        if bevel:
            self._chamfer(shown, lookup, faces)
        self.add(finish, points, faces, normals, grain=grain, **options)

    @staticmethod
    def _chamfer(shown, lookup, faces):
        for free in range(3):
            a, b = (free + 1) % 3, (free + 2) % 3
            for sa in (-1, 1):
                for sb in (-1, 1):
                    if (a, sa) not in shown or (b, sb) not in shown:
                        continue
                    low, top = [0, 0, 0], [0, 0, 0]
                    low[a] = top[a] = sa
                    low[b] = top[b] = sb
                    low[free], top[free] = -1, 1
                    faces.append((lookup[a, tuple(low)], lookup[a, tuple(top)], lookup[b, tuple(top)], lookup[b, tuple(low)]))
        for corner in ((x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)):
            if all((axis, corner[axis]) in shown for axis in range(3)):
                faces.append(tuple(lookup[axis, corner] for axis in range(3)))

    def bar(self, finish, start, end, width, depth, bevel=0.0, **options):
        """Straight rectangular member between two points: legs, braces, rails."""
        start, end = Vector(start), Vector(end)
        along = end - start
        turn = along.to_track_quat("Z", "Y").to_matrix().to_4x4()
        before = self.frame
        self.frame = before @ Matrix.Translation((start + end) / 2) @ turn
        self.box(finish, (0, 0, 0), (width, depth, along.length), bevel, grain=2, **options)
        self.frame = before

    # ---- soft, swept and turned parts ----

    def cushion(self, finish, at, size, radius=0.05, puff=0.0, steps=4, omit="", **options):
        """Rounded box, for upholstery. `puff` swells the middle of each face by that many metres."""
        steps = steps if self.high else 2
        half = Vector(size) / 2
        radius = min(radius, *half)
        core = half - Vector((radius,) * 3)
        hidden = {SIDES[name] for name in omit.split()}
        for axis, sign in SIDES.values():
            if (axis, sign) in hidden:
                continue
            a, b = (axis + 1) % 3, (axis + 2) % 3
            count = steps * 2
            points, normals, faces = [], [], []
            for i in range(count + 1):
                for j in range(count + 1):
                    p = [0.0, 0.0, 0.0]
                    # Half the rows follow the rounded edge and half span the flat, where the swelling shows.
                    p[axis] = sign * half[axis]
                    for free, k in ((a, i), (b, j)):
                        s = k / count * 2 - 1
                        edge = math.tan(min(1, max(0, abs(s) - 0.5) * 2) * math.pi / 4)
                        p[free] = math.copysign(min(abs(s) * 2, 1) * core[free] + edge * radius, s)
                    p = Vector(p)
                    inner = Vector(max(-c, min(c, v)) for v, c in zip(p, core))
                    normal = (p - inner).normalized()
                    swell = puff * math.prod(max(0, 1 - (p[f] / half[f]) ** 2) for f in (a, b))
                    face = Vector((0, 0, 0))
                    face[axis] = sign
                    slope = Vector((0, 0, 0))
                    for f, g in ((a, b), (b, a)):
                        slope[f] = 2 * puff * p[f] / half[f] ** 2 * max(0, 1 - (p[g] / half[g]) ** 2)
                    points.append(inner + normal * radius + face * swell + Vector(at))
                    normals.append((normal + slope).normalized())
            for i in range(count):
                for j in range(count):
                    k = i * (count + 1) + j
                    faces.append((k, k + 1, k + count + 2, k + count + 1))
            self.add(finish, points, faces, normals, **options)

    def extrude(self, finish, profile, path, closed=False, caps=True, tint=(1, 1, 1)):
        """Sweep an (out, up) profile along a plan path with mitred corners: skirtings, cornices, casings.

        Walk the path with the outside on your right; the profile runs bottom to top.
        A clockwise path, seen from above, therefore wraps the inside of a room.
        """
        path = [Vector((p[0], p[1], p[2] if len(p) > 2 else 0)) for p in path]
        count = len(path)
        rings, run = [], [0.0]
        for i, point in enumerate(path):
            before = (point - path[i - 1]).normalized() if closed or i else None
            after = (path[(i + 1) % count] - point).normalized() if closed or i < count - 1 else None
            left, right = before or after, after or before
            out_a, out_b = Vector((left.y, -left.x, 0)), Vector((right.y, -right.x, 0))
            miter = (out_a + out_b).normalized()
            miter /= max(0.25, miter.dot(out_a))
            rings.append([point + miter * out + UP * up for out, up in profile])
            if i:
                run.append(run[-1] + (point - path[i - 1]).length)
        if closed:
            rings.append(rings[0])
            run.append(run[-1] + (path[0] - path[-1]).length)
        tile = self.tile(finish)
        reach = [0.0]
        for a, b in zip(profile, profile[1:]):
            reach.append(reach[-1] + math.dist(a, b))
        slopes = [Vector((b[1] - a[1], a[0] - b[0])).normalized() for a, b in zip(profile, profile[1:])]
        for leg in range(len(rings) - 1):
            direction = (rings[leg + 1][0] - rings[leg][0]).normalized()
            out = Vector((direction.y, -direction.x, 0)).normalized()
            points, normals, uvs, faces = [], [], [], []
            for step in range(len(profile) - 1):
                aim = []
                for corner in (step, step + 1):
                    near = slopes[max(0, step - 1)] if corner == step else slopes[min(len(slopes) - 1, step + 1)]
                    blend = (slopes[step] + near).normalized() if slopes[step].angle(near) < SMOOTH_ANGLE else slopes[step]
                    aim.append(out * blend.x + UP * blend.y)
                start = len(points)
                points += [rings[leg][step], rings[leg + 1][step], rings[leg + 1][step + 1], rings[leg][step + 1]]
                normals += [aim[0], aim[0], aim[1], aim[1]]
                uvs += [(run[leg] / tile, reach[step] / tile), (run[leg + 1] / tile, reach[step] / tile),
                        (run[leg + 1] / tile, reach[step + 1] / tile), (run[leg] / tile, reach[step + 1] / tile)]
                faces.append((start, start + 1, start + 2, start + 3))
            self.add(finish, points, faces, normals, uvs, tint=tint)
        if caps and not closed:
            for ring, away in ((rings[0], path[0] - path[1]), (rings[-1], path[-1] - path[-2])):
                self.add(finish, ring, [tuple(range(len(ring)))], [away.normalized()] * len(ring), tint=tint)

    def tube(self, finish, path, radius, segments=10, caps=True, **options):
        """Round bar along a 3D path: legs, lamp arms, cables. `radius` may be one number or one per point."""
        segments = segments if self.high else max(4, segments // 2)
        path = [Vector(p) for p in path]
        radii = radius if isinstance(radius, (list, tuple)) else [radius] * len(path)
        tile = self.tile(finish)
        points, normals, uvs, faces = [], [], [], []
        first = (path[1] - path[0]).normalized()
        side = first.orthogonal().normalized()
        run = 0.0
        for i, point in enumerate(path):
            before = (point - path[i - 1]).normalized() if i else first
            after = (path[i + 1] - point).normalized() if i < len(path) - 1 else before
            tangent = (before + after).normalized()
            side = (side - tangent * side.dot(tangent)).normalized()
            other = tangent.cross(side)
            stretch = 1 / max(0.4, tangent.dot(before))
            run += (point - path[i - 1]).length if i else 0
            for j in range(segments + 1):
                turn = math.tau * j / segments
                normal = side * math.cos(turn) + other * math.sin(turn)
                points.append(point + normal * radii[i] * stretch)
                normals.append(normal)
                uvs.append((run / tile, j / segments * math.tau * radii[i] / tile))
        width = segments + 1
        for i in range(len(path) - 1):
            faces += [(i * width + j, i * width + j + 1, (i + 1) * width + j + 1, (i + 1) * width + j) for j in range(segments)]
        self.add(finish, points, faces, normals, uvs, **options)
        if caps:
            for start, away in ((0, -first), ((len(path) - 1) * width, path[-1] - path[-2])):
                self.add(finish, points[start:start + segments], [tuple(range(segments))], [away.normalized()] * segments, **options)

    def curve(self, finish, controls, radius, steps=8, **options):
        """Tube through control points, smoothed. For cables, gooseneck lamps and pipe bends."""
        steps = steps if self.high else max(2, steps // 2)
        self.tube(finish, smooth_path([Vector(p) for p in controls], steps), radius, **options)

    def lathe(self, finish, profile, at=(0, 0, 0), segments=28, soft=False, **options):
        """Turn an (r, z) profile, bottom to top, around a vertical axis: lamps, mugs, pots, turned legs.

        List the outside first, bottom to top, then the inside top to bottom, for an open vessel.
        soft=True rounds the profile between its points: vases, lamp bases, domes.
        """
        if soft and self.high:
            profile = [(max(0, p.x), p.y) for p in smooth_path([Vector((*p, 0)) for p in profile], 3)]
        segments = segments if self.high else max(8, segments * 2 // 5)
        tile = self.tile(finish)
        slopes = [Vector((b[1] - a[1], a[0] - b[0])).normalized() for a, b in zip(profile, profile[1:])]
        girth = max(1, round(math.tau * max(r for r, _ in profile) / tile))
        run, points, normals, uvs, faces = 0.0, [], [], [], []
        for step, (a, b) in enumerate(zip(profile, profile[1:])):
            length, start = math.dist(a, b), len(points)
            ends = []
            for near in (slopes[max(0, step - 1)], slopes[min(len(slopes) - 1, step + 1)]):
                ends.append((slopes[step] + near).normalized() if slopes[step].angle(near) < SMOOTH_ANGLE else slopes[step])
            for (radius, z), slope, v in ((a, ends[0], run), (b, ends[1], run + length)):
                for j in range(segments + 1):
                    c, s = math.cos(math.tau * j / segments), math.sin(math.tau * j / segments)
                    points.append((at[0] + c * radius, at[1] + s * radius, at[2] + z))
                    normals.append((c * slope.x, s * slope.x, slope.y))
                    uvs.append((j / segments * girth, v / tile))
            width = segments + 1
            for j in range(segments):
                corners = (j, j + 1, width + j + 1, width + j)
                if a[0] < 1e-6:
                    corners = (j, width + j + 1, width + j)
                elif b[0] < 1e-6:
                    corners = (j, j + 1, width + j)
                faces.append(tuple(start + i for i in corners))
            run += length
        self.add(finish, points, faces, normals, uvs, **options)

    def disc(self, finish, at, radius, segments=32, down=False, **options):
        segments = segments if self.high else 16
        self.slab(finish, [(at[0] + math.cos(math.tau * i / segments) * radius, at[1] + math.sin(math.tau * i / segments) * radius)
                           for i in range(segments)], at[2], down, **options)

    def triangles(self):
        return sum(group.triangles() for group in self.groups.values())
