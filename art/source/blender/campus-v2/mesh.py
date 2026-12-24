"""Geometry core for the campus kit: parts, LOD tiers, metre-scaled UVs and baked occlusion.

Axes: X right, Z up, and -Y points OUT of a facade (glTF +Z). Units are metres.
"""
from collections import defaultdict
from contextlib import contextmanager
import math
import random

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon

CORE, HIGH, LOW = "Core", "HighOnly", "LowOnly"
UP = Vector((0, 0, 1))
SIDES = {"left": (0, -1), "right": (0, 1), "front": (1, -1), "back": (1, 1), "bottom": (2, -1), "top": (2, 1)}
OCCLUSION_RAYS = 20
OCCLUSION_REACH = 1.4
SMOOTH_ANGLE = math.radians(42)


def newell(points):
    normal = Vector((0, 0, 0))
    for a, b in zip(points, points[1:] + points[:1]):
        normal += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
    return normal.normalized() if normal.length > 1e-12 else UP.copy()


class Group:
    def __init__(self):
        self.points, self.normals, self.uvs, self.tints, self.hints, self.faces = [], [], [], [], [], []
        self.movers = []  # Per point: the door leaf it belongs to, or None.

    def triangles(self):
        return sum(len(face) - 2 for face in self.faces)


class Geometry:
    """Collects parts by LOD tier and finish, in building-local coordinates."""

    def __init__(self, name, tiles):
        self.name, self.tiles = name, tiles
        self.groups = defaultdict(Group)
        self.frame = Matrix.Identity(4)
        self.tier = CORE
        self.mover, self.leaves = None, {}
        self.anchors, self.lights = [], []

    # ---- placement and level of detail ----

    @contextmanager
    def at(self, position=(0, 0, 0), yaw=0.0):
        """Shift and turn (radians, counter-clockwise from above) everything added inside."""
        before = self.frame
        self.frame = before @ Matrix.Translation(position) @ Matrix.Rotation(yaw, 4, "Z")
        try:
            yield self
        finally:
            self.frame = before

    def face(self, side, width, depth):
        """Work on one elevation: x runs right as seen from outside, y = 0 is the wall, +y goes in."""
        yaw, x, y = {"front": (0, 0, -depth / 2), "right": (math.pi / 2, width / 2, 0),
                     "back": (math.pi, 0, depth / 2), "left": (-math.pi / 2, -width / 2, 0)}[side]
        return self.at((x, y, 0), yaw)

    @contextmanager
    def level(self, tier):
        before = self.tier
        self.tier = tier
        try:
            yield self
        finally:
            self.tier = before

    @contextmanager
    def leaf(self, name, hinge):
        """Parts of a door leaf that the game swings or slides. It is shaded in place, closed, and exported as its own node."""
        self.mover, self.leaves[name] = name, self.frame @ Vector(hinge)
        try:
            yield self
        finally:
            self.mover = None

    def high(self):
        """Parts that only the High tier draws."""
        return self.level(HIGH)

    def lod(self, detailed, simple):
        """Build a detailed version for High and a simple stand-in for Low."""
        if self.tier in (CORE, HIGH):
            with self.level(HIGH):
                detailed()
        if self.tier in (CORE, LOW):
            with self.level(LOW):
                simple()

    # ---- raw parts ----

    def project(self, finish, point, normal, turn):
        """Planar UV in metres along the surface, divided by the finish's tile size."""
        tile = self.tiles.get(finish) or 1
        if abs(normal.z) > 0.72:
            u, v = point.x, point.y
        else:
            across = Vector((-normal.y, normal.x, 0)).normalized()
            u, v = point.dot(across), point.dot(normal.cross(across))
        return (v / tile, u / tile) if turn else (u / tile, v / tile)

    def add(self, finish, points, faces, normals=None, uvs=None, tint=(1, 1, 1), turn=False):
        """Add one part. Winding is corrected from the normals; without normals each face is flat."""
        if finish not in self.tiles:
            raise KeyError(f"Unknown finish {finish!r}. Use one of: {', '.join(self.tiles)}")
        points = [Vector(p) for p in points]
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
        turned = self.frame.to_3x3()
        placed = [self.frame @ p for p in points]
        aimed = [(turned @ Vector(n)).normalized() for n in normals]
        group = self.groups[self.tier, finish]
        start = len(group.points)
        group.points += placed
        group.movers += [self.mover] * len(placed)
        group.normals += aimed
        group.uvs += uvs or [self.project(finish, p, n, turn) for p, n in zip(placed, aimed)]
        group.tints += list(tint) if isinstance(tint, list) else [tint] * len(placed)
        hints = [[Vector((0, 0, 0)), 0] for _ in placed]
        # Triangulate larger polygons here, so L-shaped slabs export exactly as they preview.
        for face in [piece for face in faces for piece in self._split(placed, face)]:
            corners = [placed[i] for i in face]
            if newell(corners).dot(sum((aimed[i] for i in face), Vector((0, 0, 0)))) < 0:
                face = tuple(reversed(face))
            centre = sum(corners, Vector((0, 0, 0))) / len(corners)
            for i in face:
                hints[i][0] += centre
                hints[i][1] += 1
            group.faces.append(tuple(start + i for i in face))
        group.hints += [total / count if count else point for (total, count), point in zip(hints, placed)]

    @staticmethod
    def _split(points, face):
        if len(face) <= 4:
            return [face]
        return [tuple(face[i] for i in triangle) for triangle in tessellate_polygon([[points[i] for i in face]])]

    def quad(self, finish, a, b, c, d, **options):
        """Flat polygon, counter-clockwise when seen from its visible side."""
        self.add(finish, [a, b, c, d], [(0, 1, 2, 3)], **options)

    def panel(self, finish, x, z, width, height, y=0.0, **options):
        """Upright rectangle facing out of the elevation. x is its centre and z its bottom."""
        l, r, t = x - width / 2, x + width / 2, z + height
        self.quad(finish, (l, y, z), (r, y, z), (r, y, t), (l, y, t), **options)

    def slab(self, finish, points, z, **options):
        """Upward-facing polygon with no underside, for ground and roof surfaces."""
        points = [(p[0], p[1], z) for p in points]
        if newell([Vector(p) for p in points]).z < 0:
            points.reverse()
        self.add(finish, points, [tuple(range(len(points)))], **options)

    def box(self, finish, at, size, bevel=0.0, omit="", **options):
        """Box from its centre. `omit` lists faces nobody can see, such as "back bottom".

        A bevel costs High 44 triangles and Low 12. Its corners keep the flat faces'
        normals, so edges catch light like real chamfers.
        """
        if bevel:
            self.lod(lambda: self._box(finish, at, size, bevel, omit, options),
                     lambda: self._box(finish, at, size, 0, omit, options))
        else:
            self._box(finish, at, size, 0, omit, options)

    def _box(self, finish, at, size, bevel, omit, options):
        hidden = {SIDES[name] for name in omit.split()}
        shown = [side for side in SIDES.values() if side not in hidden]
        half = [value / 2 for value in size]
        bevel = min(bevel, *(value * 0.98 for value in half)) if bevel else 0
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
        self.add(finish, points, faces, normals, **options)

    def bar(self, finish, start, end, width, depth, **options):
        """Straight rectangular member between two points, for braces and sloping rails."""
        start, end = Vector(start), Vector(end)
        along = (end - start).normalized()
        side = along.cross(UP).normalized() if abs(along.z) < 0.999 else Vector((1, 0, 0))
        up = side.cross(along)
        ring = [side * a * width / 2 + up * b * depth / 2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        points = [start + r for r in ring] + [end + r for r in ring]
        faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(3, 2, 1, 0), (4, 5, 6, 7)]
        self.add(finish, points, [tuple(reversed(f)) if self._inward(points, f, (start + end) / 2) else f for f in faces], **options)

    @staticmethod
    def _inward(points, face, centre):
        corners = [points[i] for i in face]
        return newell(corners).dot(sum(corners, Vector((0, 0, 0))) / len(corners) - centre) < 0

    # ---- swept and turned parts ----

    def extrude(self, finish, profile, path, closed=False, caps=True, **options):
        """Sweep an (out, up) profile along a plan path with mitred corners.

        Walk the path with the outside on your right; the profile must run bottom to top.
        A counter-clockwise path (seen from above) therefore wraps around a building.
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
        tile = self.tiles.get(finish) or 1
        reach = [0.0]
        for a, b in zip(profile, profile[1:]):
            reach.append(reach[-1] + math.dist(a, b))
        slopes = [Vector((b[1] - a[1], a[0] - b[0])).normalized() for a, b in zip(profile, profile[1:])]
        for leg in range(len(rings) - 1):
            direction = (rings[leg + 1][0] - rings[leg][0]).normalized()
            out = Vector((direction.y, -direction.x, 0)).normalized()
            for step in range(len(profile) - 1):
                normals = []
                for corner in (step, step + 1):
                    near = slopes[step - 1] if corner == step and step else slopes[step + 1] if corner > step and step + 1 < len(slopes) else slopes[step]
                    blend = (slopes[step] + near).normalized() if slopes[step].angle(near) < SMOOTH_ANGLE else slopes[step]
                    normals.append(out * blend.x + UP * blend.y)
                points = [rings[leg][step], rings[leg + 1][step], rings[leg + 1][step + 1], rings[leg][step + 1]]
                uvs = [(run[leg] / tile, reach[step] / tile), (run[leg + 1] / tile, reach[step] / tile),
                       (run[leg + 1] / tile, reach[step + 1] / tile), (run[leg] / tile, reach[step + 1] / tile)]
                self.add(finish, points, [(0, 1, 2, 3)], [normals[0], normals[0], normals[1], normals[1]], uvs, **options)
        if caps and not closed:
            for ring, away in ((rings[0], path[0] - path[1]), (rings[-1], path[-1] - path[-2])):
                self.add(finish, ring, [tuple(range(len(ring)))], [away.normalized()] * len(ring), **options)

    def tube(self, finish, path, radius, segments=8, caps=True, **options):
        """Round bar along a 3D path: handrails, downpipes, door pulls. Low gets half the sides."""
        self.lod(lambda: self._tube(finish, path, radius, segments, caps, options),
                 lambda: self._tube(finish, path, radius, max(3, segments // 2), False, options))

    def _tube(self, finish, path, radius, segments, caps, options):
        path = [Vector(p) for p in path]
        tile = self.tiles.get(finish) or 1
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
                points.append(point + normal * radius * stretch)
                normals.append(normal)
                uvs.append((j / segments * math.tau * radius / tile, run / tile))
        width = segments + 1
        for i in range(len(path) - 1):
            faces += [(i * width + j, i * width + j + 1, (i + 1) * width + j + 1, (i + 1) * width + j) for j in range(segments)]
        self.add(finish, points, faces, normals, uvs, **options)
        if caps:
            for start, away in ((0, -first), ((len(path) - 1) * width, path[-1] - path[-2])):
                self.add(finish, points[start:start + segments], [tuple(range(segments))], [away.normalized()] * segments, **options)

    def lathe(self, finish, profile, at=(0, 0, 0), segments=24, **options):
        """Turn an (r, z) profile, bottom to top, around a vertical axis. Low gets a third of the sides."""
        self.lod(lambda: self._lathe(finish, profile, at, segments, options),
                 lambda: self._lathe(finish, profile, at, max(6, segments // 3), options))

    def _lathe(self, finish, profile, at, segments, options):
        tile = self.tiles.get(finish) or 1
        slopes = [Vector((b[1] - a[1], a[0] - b[0])).normalized() for a, b in zip(profile, profile[1:])]
        girth = max(1, round(math.tau * max(r for r, _ in profile) / tile)) if self.tiles.get(finish) else 1
        run = 0.0
        for step, (a, b) in enumerate(zip(profile, profile[1:])):
            length = math.dist(a, b)
            ends = []
            for corner in (0, 1):
                near = slopes[max(0, step - 1)] if corner == 0 else slopes[min(len(slopes) - 1, step + 1)]
                ends.append((slopes[step] + near).normalized() if slopes[step].angle(near) < SMOOTH_ANGLE else slopes[step])
            points, normals, uvs = [], [], []
            for (radius, z), slope, v in ((a, ends[0], run), (b, ends[1], run + length)):
                for j in range(segments + 1):
                    turn = math.tau * j / segments
                    c, s = math.cos(turn), math.sin(turn)
                    points.append((at[0] + c * radius, at[1] + s * radius, at[2] + z))
                    normals.append((c * slope.x, s * slope.x, slope.y))
                    uvs.append((j / segments * girth, v / tile))
            width = segments + 1
            faces = []
            for j in range(segments):
                if a[0] < 1e-6:
                    faces.append((j, width + j + 1, width + j))
                elif b[0] < 1e-6:
                    faces.append((j, j + 1, width + j))
                else:
                    faces.append((j, j + 1, width + j + 1, width + j))
            self.add(finish, points, faces, normals, uvs, **options)
            run += length

    def leaf_cards(self, centre, radii, count, size, seed=0, shade=0.35):
        """Foliage: cut-out cards around an ellipsoid, normals pointing out so the crown lights as one volume."""
        rng = random.Random(seed)
        centre = Vector(centre)
        for index in range(count):
            z = 1 - 2 * (index + 0.5) / count
            turn = index * 2.399963 + rng.uniform(-0.3, 0.3)
            ring = math.sqrt(max(0, 1 - z * z))
            out = Vector((math.cos(turn) * ring, math.sin(turn) * ring, z))
            depth = rng.uniform(0.55, 1.0)
            spot = centre + Vector(o * r * depth for o, r in zip(out, radii))
            tilt = (out + Vector((rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), rng.uniform(-0.5, 0.9)))).normalized()
            side = tilt.orthogonal().normalized()
            side.rotate(Matrix.Rotation(rng.uniform(0, math.tau), 3, tilt))
            other = tilt.cross(side)
            half = size * rng.uniform(0.38, 0.62)
            cell = rng.randrange(4)
            u, v = cell % 2 / 2, cell // 2 / 2
            corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
            bright = (shade + (1 - shade) * depth ** 2) * (0.72 + 0.28 * (z + 1) / 2) * rng.uniform(0.85, 1.12)
            self.add("Leaves", [spot + side * a * half + other * b * half for a, b in corners], [(0, 1, 2, 3)],
                     [(out + side * a * 0.3 + other * b * 0.3).normalized() for a, b in corners],
                     [(u + (a + 1) / 4, v + (b + 1) / 4) for a, b in corners], tint=(bright, bright, bright))

    # ---- finishing ----

    def triangles(self, tier):
        """Triangles a quality tier draws: "High" or "Low"."""
        drawn = {"High": (CORE, HIGH), "Low": (CORE, LOW)}[tier]
        return sum(group.triangles() for (level, _), group in self.groups.items() if level in drawn)

    def bake_occlusion(self, skip, ground=True, strength=0.85, floor=0.30):
        """Darken each vertex by how much nearby geometry hides it from the sky."""
        points, faces = [], []
        for (tier, finish), group in self.groups.items():
            if tier == LOW or finish in skip:
                continue
            start = len(points)
            points += group.points
            faces += [tuple(start + i for i in face) for face in group.faces]
        if ground:
            start = len(points)
            points += [Vector((x, y, -0.004)) for x, y in ((-200, -200), (200, -200), (200, 200), (-200, 200))]
            faces.append(tuple(range(start, start + 4)))
        if not faces:
            return
        tree = BVHTree.FromPolygons(points, faces)
        rays = []
        for index in range(OCCLUSION_RAYS):
            lift = math.sqrt((index + 0.5) / OCCLUSION_RAYS)
            turn = index * 2.399963
            flat = math.sqrt(1 - lift * lift)
            rays.append((math.cos(turn) * flat, math.sin(turn) * flat, lift))
        cache = {}
        for (_, finish), group in self.groups.items():
            if finish in skip:
                continue
            for i, (point, normal, hint) in enumerate(zip(group.points, group.normals, group.hints)):
                inward = hint - point
                start = point + inward * min(0.5, 0.05 / max(inward.length, 1e-6)) + normal * 0.012
                key = tuple(round(v, 3) for v in (*start, *normal))
                if key not in cache:
                    side = normal.orthogonal().normalized()
                    other = normal.cross(side)
                    hidden = 0.0
                    for a, b, c in rays:
                        distance = tree.ray_cast(start, side * a + other * b + normal * c, OCCLUSION_REACH)[3]
                        if distance is not None:
                            hidden += 1 - distance / OCCLUSION_REACH
                    cache[key] = max(floor, 1 - strength * hidden / OCCLUSION_RAYS * 1.25)
                group.tints[i] = tuple(value * cache[key] for value in group.tints[i])

    def write(self, collection, materials):
        """Turn the collected parts into Blender meshes, one per tier and finish."""
        for (tier, finish), group in sorted(self.groups.items()):
            mesh = bpy.data.meshes.new(f"{self.name} - {finish} - {tier}")
            mesh.from_pydata(group.points, [], group.faces)
            mesh.materials.append(materials[finish])
            layer = mesh.uv_layers.new(name="UVMap")
            corners = [loop.vertex_index for loop in mesh.loops]
            layer.data.foreach_set("uv", [value for i in corners for value in group.uvs[i]])
            color = mesh.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
            color.data.foreach_set("color", [value for tint in group.tints for value in (*tint, 1.0)])
            mesh.normals_split_custom_set_from_vertices(group.normals)
            item = bpy.data.objects.new(mesh.name, mesh)
            item["tier"], item["finish"] = tier, finish
            collection.objects.link(item)
