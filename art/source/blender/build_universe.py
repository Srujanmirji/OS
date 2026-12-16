"""Build the original After Hours campus from the runtime building footprints."""
from collections import defaultdict
import json
import math
from pathlib import Path
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "art/source/blender"
EXPORT = ROOT / "art/exports/universe"
FINISHES = {
    "Asphalt": ("242937", 0.97, 0.0, 0.0),
    "Basalt": ("383943", 0.85, 0.0, 0.0),
    "Paving": ("59565b", 0.82, 0.0, 0.0),
    "Light paving": ("666168", 0.81, 0.0, 0.0),
    "Limestone": ("9a8b79", 0.76, 0.0, 0.0),
    "Brick": ("67463e", 0.87, 0.0, 0.0),
    "Graphite": ("3d4656", 0.58, 0.16, 0.0),
    "Blackened steel": ("303239", 0.44, 0.26, 0.0),
    "Bronze": ("a57143", 0.43, 0.38, 0.0),
    "Blue glass": ("496678", 0.32, 0.18, 0.08),
    "Warm glass": ("db9d60", 0.38, 0.08, 0.38),
    "Amber light": ("ff9c42", 0.48, 0.0, 1.6),
    "Frosted light": ("dbd8ca", 0.42, 0.0, 0.65),
    "Foliage": ("3c5652", 0.94, 0.0, 0.0),
    "Leaves": ("49665b", 0.94, 0.0, 0.0),
    "Planting soil": ("2b373d", 0.99, 0.0, 0.0),
    "Distant facade": ("33384c", 0.9, 0.0, 0.12),
}


def srgb(hex_color):
    channels = (int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels) + (1,)


def materials():
    result = {}
    for name, (hex_color, roughness, metalness, emission) in FINISHES.items():
        material = bpy.data.materials.new(name)
        color = srgb(hex_color)
        material.diffuse_color = color
        material.use_nodes = True
        shader = material.node_tree.nodes.get("Principled BSDF")
        shader.inputs["Base Color"].default_value = color
        shader.inputs["Roughness"].default_value = roughness
        shader.inputs["Metallic"].default_value = metalness
        shader.inputs["Emission Color"].default_value = color
        shader.inputs["Emission Strength"].default_value = emission
        result[name] = material
    return result


def collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group


class Batch:
    """One mesh per finish within a named source collection."""

    def __init__(self, name, origin=(0, 0, 0), yaw=0):
        self.collection = collection(name)
        self.origin = Vector(origin)
        self.rotation = Matrix.Rotation(yaw, 3, "Z")
        self.vertices = defaultdict(list)
        self.faces = defaultdict(list)

    def point(self, coordinate):
        return self.rotation @ Vector(coordinate) + self.origin

    def anchor(self, name, coordinate, yaw=0):
        empty = bpy.data.objects.new(name, None)
        empty.location = self.point(coordinate)
        empty.rotation_euler.z = yaw
        self.collection.objects.link(empty)

    def add(self, finish, mesh, position, scale=(1, 1, 1), yaw=0):
        mesh.verts.index_update()
        rotation = Matrix.Rotation(yaw, 3, "Z")
        points, faces = self.vertices[finish], self.faces[finish]
        start = len(points)
        for vert in mesh.verts:
            local = rotation @ Vector(tuple(v * s for v, s in zip(vert.co, scale)))
            points.append(tuple(self.point(local + Vector(position))))
        faces.extend(tuple(start + vert.index for vert in face.verts) for face in mesh.faces)
        mesh.free()

    def box(self, finish, position, size, bevel=0, yaw=0):
        mesh = bmesh.new()
        bmesh.ops.create_cube(mesh, size=1)
        for vert in mesh.verts:
            vert.co = Vector(tuple(v * s for v, s in zip(vert.co, size)))
        if bevel:
            bmesh.ops.bevel(mesh, geom=list(mesh.edges), offset=bevel, segments=1, affect="EDGES")
        self.add(finish, mesh, position, yaw=yaw)

    def drum(self, finish, position, radius, depth, segments=32, top_radius=None):
        mesh = bmesh.new()
        bmesh.ops.create_cone(mesh, cap_ends=True, cap_tris=False, segments=segments,
                             radius1=radius, radius2=radius if top_radius is None else top_radius, depth=depth)
        self.add(finish, mesh, position)

    def crown(self, finish, position, size):
        mesh = bmesh.new()
        bmesh.ops.create_icosphere(mesh, subdivisions=2, radius=1)
        self.add(finish, mesh, position, size)

    def write(self, finishes):
        for finish, points in self.vertices.items():
            name = f"{self.collection.name} - {finish}"
            mesh = bpy.data.meshes.new(name)
            mesh.from_pydata(points, [], self.faces[finish])
            if mesh.validate():
                raise RuntimeError(f"Invalid generated geometry in {name}")
            mesh.update()
            obj = bpy.data.objects.new(name, mesh)
            self.collection.objects.link(obj)
            mesh.materials.append(finishes[finish])


def window(batch, x, y, front, width, height, glass):
    batch.box("Blackened steel", (x, front + 0.05, y), (width + 0.14, 0.16, height + 0.14))
    batch.box(glass, (x, front + 0.14, y), (width, 0.045, height))
    batch.box("Graphite", (x, front + 0.17, y), (0.045, 0.035, height))
    batch.box("Bronze", (x, front + 0.15, y - height / 2 - 0.08), (width + 0.24, 0.24, 0.065))


def entrance(batch, front):
    batch.box("Blackened steel", (0, front + 0.11, 1.49), (2.42, 0.3, 2.98), bevel=0.035)
    for side in (-1, 1):
        batch.box("Blue glass", (side * 0.51, front + 0.27, 1.32), (0.97, 0.055, 2.5))
        batch.box("Bronze", (side * 0.16, front + 0.34, 1.28), (0.065, 0.1, 0.32))
        batch.box("Amber light", (side * 1.18, front + 0.29, 1.41), (0.055, 0.03, 2.6))
    batch.box("Bronze", (0, front + 0.26, 2.88), (2.5, 0.18, 0.088))
    batch.box("Blackened steel", (0, front + 0.16, 3.39), (3.35, 0.32, 1.1), bevel=0.012)
    batch.anchor(f"{batch.collection.name}_Door", (0, front, 0))
    batch.anchor(f"{batch.collection.name}_Sign", (0, front + 0.324, 3.39))


def institute(batch, width, height, depth):
    front = depth / 2
    batch.box("Limestone", (0, 0, height / 2), (width, depth, height), bevel=0.08)
    batch.box("Basalt", (0, 0, 0.2), (width, depth, 0.4))
    for level in (0.45, 4.96, 5.13, height):
        batch.box("Paving", (0, 0, level), (width + 0.18, depth + 0.17, 0.12))
    batch.box("Graphite", (0, 0, height + 0.18), (width + 0.45, depth + 0.45, 0.33), bevel=0.055)
    batch.box("Blackened steel", (0, 0, height + 0.41), (width - 1.4, depth - 1.2, 0.32))
    for x in (-5.55, -3.2, 3.2, 5.55):
        batch.box("Limestone", (x, front + 0.15, 2.75), (0.38, 0.42, 4.9), bevel=0.045)
        for z in (0.35, 5.1):
            batch.box("Paving", (x, front + 0.16, z), (0.56, 0.48, 0.16))
    for x in (-4.35, -2.2, 2.2, 4.35):
        window(batch, x, 2.69, front, 1.12, 2.61, "Warm glass")
    for x in range(-5, 6):
        batch.box("Brick", (x, front + 0.03, 5.73), (0.64, 0.065, 0.5), bevel=0.02)


def company(batch, width, height, depth):
    front = depth / 2
    batch.box("Graphite", (0, 0, height / 2), (width, depth, height), bevel=0.12)
    batch.box("Blackened steel", (0, 0, height + 0.08), (width + 0.2, depth + 0.2, 0.22), bevel=0.055)
    batch.box("Graphite", (0, -0.5, height + 0.47), (width - 2, depth - 2, 0.67))
    for level in (4.32, 6.03, 7.74, 9.45, 11.16, 12.87):
        batch.box("Blackened steel", (0, 0, level - 0.3), (width + 0.12, depth + 0.12, 0.088))
        for col, x in enumerate((-2.91, -1.75, -0.58, 0.58, 1.75, 2.91)):
            window(batch, x, level + 0.45, front, 0.93, 1.3,
                   "Warm glass" if (col + round(level * 2)) % 5 == 0 else "Blue glass")
        for side in (-1, 1):
            batch.box("Blue glass", (side * (width / 2 + 0.025), -0.25, level + 0.45), (0.052, depth - 0.9, 1.18))
    for x in (-3.69, -2.34, -1.16, 0, 1.16, 2.34, 3.69):
        batch.box("Graphite", (x, front + 0.16, 8.75), (0.11, 0.22, 10.1))
    for x in (-3.48, 3.48):
        batch.box("Bronze", (x, front + 0.14, 7.0), (0.10, 0.22, 13.65))


def workshop(batch, width, height, depth):
    front = depth / 2
    batch.box("Brick", (0, 0, height / 2), (width, depth, height), bevel=0.07)
    batch.box("Basalt", (0, 0, 0.18), (width, depth, 0.36))
    for x in (-4, 0, 4):
        batch.box("Graphite", (x - 0.97, 0, height + 0.59), (2.19, depth + 0.3, 0.16), yaw=0)
        batch.box("Blackened steel", (x, 0, height + 0.84), (3.86, depth + 0.32, 0.48), bevel=0.075)
        batch.box("Blue glass", (x + 0.7, front + 0.17, height + 0.84), (1.88, 0.062, 0.28))
    for x in (-3.88, 3.88):
        window(batch, x, 2.16, front, 3.12, 2.52, "Warm glass")
        for z in (1.47, 2.86):
            batch.box("Graphite", (x, front + 0.17, z), (3.13, 0.055, 0.055))
    for row in range(4):
        for column in range(16):
            x = (column - 7.5) * 0.7 + (0.16 if row % 2 else -0.16)
            batch.box("Bronze" if (column + row) % 7 == 0 else "Paving",
                      (x, front + 0.022, 4.16 + row * 0.265), (0.63, 0.055, 0.045))


def contact(batch, width, height, depth):
    front = depth / 2
    batch.box("Graphite", (0, 0, height / 2), (width, depth, height), bevel=0.10)
    batch.box("Limestone", (0, 0, height - 0.13), (width + 0.25, depth + 0.25, 0.26), bevel=0.035)
    for x in (-2.65, 2.65):
        window(batch, x, 2.0, front, 1.18, 2.67, "Blue glass")
        batch.box("Bronze", (x, front + 0.16, 4.16), (0.68, 0.15, 0.1))
    for x in (-1.55, 1.55):
        batch.box("Limestone", (x, front + 0.14, 2.44), (0.32, 0.41, 4.66), bevel=0.04)
    batch.box("Blackened steel", (1.95, -0.84, height + 0.26), (1.1, 0.93, 0.5), bevel=0.07)
    batch.drum("Bronze", (1.95, -0.84, height + 1.4), 0.11, 2.4, 12, top_radius=0.06)
    batch.drum("Amber light", (1.95, -0.84, height + 2.6), 0.16, 0.26, 12)


def plaza(layout):
    batch = Batch("Plaza")
    batch.box("Asphalt", (0, 0, -0.16), (170, 170, 0.24))
    batch.drum("Basalt", (0, 0, -0.025), 7.22, 0.075, 64)
    batch.drum("Paving", (0, 0, -0.008), 6.95, 0.054, 64)
    batch.drum("Light paving", (0, 0, 0.0), 6.72, 0.046, 64)
    batch.drum("Paving", (0, 0, 0.01), 6.57, 0.035, 64)
    batch.drum("Basalt", (0, 0, 0.016), 1.38, 0.031, 48)
    batch.drum("Bronze", (0, 0, 0.023), 1.26, 0.025, 48)
    batch.drum("Graphite", (0, 0, 0.029), 1.16, 0.021, 48)
    batch.box("Bronze", (0, 0, 0.043), (0.19, 1.72, 0.015), yaw=-0.5)
    batch.box("Bronze", (0, 0, 0.046), (0.19, 1.72, 0.015), yaw=0.5)
    for i in range(48):
        angle = math.tau * i / 48
        x, y = math.cos(angle), math.sin(angle)
        batch.box("Bronze", (x * 6.32, y * 6.32, 0.025), (0.14, 0.47, 0.013), yaw=angle)
    for building in layout:
        x, _, z = building["position"]
        distance = math.hypot(x, z) - building["size"][2] / 2 + 0.04
        nx, ny = x / math.hypot(x, z), -z / math.hypot(x, z)
        yaw = math.atan2(-nx, ny)
        start = 6.64
        midpoint = (distance + start) / 2
        for width, elevation, finish in ((3.9, -0.023, "Basalt"), (3.43, -0.012, "Paving")):
            batch.box(finish, (nx * midpoint, ny * midpoint, elevation), (width, distance - start, 0.049), yaw=yaw)
        for sample in range(8, math.ceil(distance - 0.8)):
            batch.box("Basalt", (nx * sample, ny * sample, 0.015), (3.36, 0.023, 0.012), yaw=yaw)
            if sample % 3 == 0:
                for side in (-1, 1):
                    batch.box("Amber light", (nx * sample - ny * 1.78 * side, ny * sample + nx * 1.78 * side, 0.022),
                              (0.1, 0.48, 0.023), yaw=yaw)
    batch.anchor("Spawn_Plaza", (0, -4, 0))
    batch.anchor("Plaza_Signpost", (-2.6, 0, 0))
    return batch


def landscape(planting):
    batch = Batch("Landscape")
    rng = random.Random(624)
    for x in (-13.5, 13.5):
        for y in (-13.5, 13.5):
            batch.box("Basalt", (x, y, -0.023), (6, 6, 0.056), bevel=0.022)
            batch.box("Planting soil", (x, y, 0.009), (5.64, 5.64, 0.024), bevel=0.01)
    for x, z in planting:
        y = -z
        height = rng.uniform(2.8, 4.25)
        batch.drum("Brick", (x, y, 0.8), 0.15, 1.6, 8, top_radius=0.09)
        batch.crown("Foliage", (x, y, height * 0.67), (0.96, 0.95, height * 0.47))
        batch.crown("Leaves", (x + 0.4, y + 0.11, height * 0.72), (0.67, 0.71, height * 0.31))
    for i in range(52):
        angle = i * math.tau / 52
        radius = rng.uniform(43, 66)
        x, y = math.cos(angle) * radius, math.sin(angle) * radius
        height, width, depth = rng.uniform(3.5, 17), rng.uniform(1.8, 5.4), rng.uniform(2.4, 5.3)
        batch.box("Distant facade", (x, y, height / 2), (width, depth, height))
        for z in range(2, int(height) - 1, 2):
            if rng.random() > 0.38:
                batch.box("Blue glass", (x, y - depth / 2 - 0.04, z), (width * 0.65, 0.06, 0.14))
    return batch


def main():
    layout = json.loads(Path(sys.argv[sys.argv.index("--") + 1]).read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                view = area.spaces.active
                view.clip_end = 350
                view.shading.color_type = "MATERIAL"
                view.region_3d.view_distance = 50
                view.region_3d.view_rotation = Vector((0.36, -0.76, 0.58)).to_track_quat("Z", "Y")
    finishes = materials()
    builders = {"institute": institute, "company": company, "workshop": workshop, "contact": contact}
    for item in layout["buildings"]:
        x, y, z = item["position"]
        batch = Batch(item["title"], (x, -z, y), item["facing"])
        # The local front points toward Blender -Y, corresponding to glTF +Z.
        front_rotation = Matrix.Rotation(math.pi, 3, "Z")
        batch.rotation = batch.rotation @ front_rotation
        builders[item["id"]](batch, *item["size"])
        entrance(batch, item["size"][2] / 2)
        batch.write(finishes)
    plaza(layout["buildings"]).write(finishes)
    landscape(layout["planting"]).write(finishes)
    EXPORT.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "universe.blend"))
    bpy.ops.export_scene.gltf(filepath=str(EXPORT / "campus.glb"), export_format="GLB",
                              export_yup=True, export_animations=False)


if __name__ == "__main__":
    main()
