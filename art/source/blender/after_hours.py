"""Original studio details. Positions use gameplay metres, with Y up."""
from math import cos, exp, sin
from random import Random

import bpy
from mathutils import Vector

from geometry import ellipsoid, finish, material, world_box, world_point


def join_parts(parts, name):
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = name


def turned(name, base, top, radii, surface, target):
    start, end = Vector(world_point(base)), Vector(world_point(top))
    axis = end - start
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=radii[0], radius2=radii[1],
                                    depth=axis.length, location=(start + end) / 2)
    obj = bpy.context.object
    obj.rotation_euler = axis.to_track_quat("Z", "Y").to_euler()
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return finish(obj, name, surface, target)


def task_lamp(target, metal):
    brass = material("Satin brass", (0.56, 0.30, 0.11), 0.32, 0.72)
    ceramic = material("Enamel shade", (0.095, 0.115, 0.12), 0.31, 0.3)
    diffuser = material("Opal diffuser", (1, 0.60, 0.22), emission=3)
    base = (-0.68, 0.76, -1.71)
    elbow = (-0.78, 1.19, -1.71)
    cap = (-0.53, 1.48, -1.64)
    join_parts([
        turned("Foot", base, (-0.68, 0.79, -1.71), (0.105, 0.097), metal, target),
        turned("Post", (-0.68, 0.78, -1.71), elbow, (0.014, 0.014), metal, target),
        turned("Arm", elbow, cap, (0.012, 0.012), metal, target),
        turned("Pivot", (-0.78, 1.19, -1.74), (-0.78, 1.19, -1.68), (0.028, 0.028), brass, target),
        turned("Socket", (-0.53, 1.43, -1.64), cap, (0.033, 0.029), brass, target),
        turned("Shade", (-0.53, 1.32, -1.64), (-0.53, 1.44, -1.64), (0.134, 0.06), ceramic, target),
        turned("Lens", (-0.53, 1.30, -1.64), (-0.53, 1.322, -1.64), (0.126, 0.133), diffuser, target),
    ], "Task lamp")


def foliage(target, paper):
    leaf = material("Rubber plant", (0.045, 0.175, 0.093), 0.46)
    parts = [turned("Stoneware", (-2.22, 1.06, -1.35), (-2.22, 1.29, -1.35),
                    (0.107, 0.15), paper, target)]
    for i in range(13):
        angle = i * 2.4
        rise = 0.12 + i * 0.029
        reach = 0.22 - i * 0.012
        tip = (-2.22 + reach * cos(angle), 1.27 + rise, -1.35 + reach * sin(angle))
        root = (-2.22, 1.26, -1.35)
        parts.append(turned("Stem", root, tip, (0.006, 0.004), leaf, target))
        blade = ellipsoid("Leaf", world_point(tip), (0.104, 0.023, 0.245), leaf, target)
        blade.rotation_euler = Vector((cos(angle), -sin(angle), rise)).to_track_quat("Z", "Y").to_euler()
        parts.append(blade)
    join_parts(parts, "Credenza plant")


def parquet(target):
    # Bake furniture contact and edge shading into vertex colours, including on low quality.
    rng = Random(9)
    vertices, faces, colors = [], [], []
    contacts = [(0, -0.66, 0.35, 0.32), (0, -1.6, 1.02, 0.57),
                (-2.2, -1.35, 0.59, 0.46), (2.17, -1.45, 0.48, 0.42)]
    for row in range(36):
        z = -2.5 + row * 0.2
        left = -3
        right = -3 + 0.5 + (row * 0.55) % 1.65
        while left < 3:
            end = min(3, right)
            tone = rng.uniform(0.72, 1)
            count = max(2, round((end - left) * 8))
            for i in range(count + 1):
                x = left + (end - left) * i / count
                for offset, edge in [(0, 0.65), (0.006, 1), (0.194, 1), (0.2, 0.65)]:
                    depth = z + offset
                    shade = tone * edge * min(1, 0.45 + 1.5 * min(3 - abs(x), depth + 2.5))
                    for cx, cz, sx, sz in contacts:
                        shade *= 1 - 0.9 * exp(-((x - cx) / sx)**2 - ((depth - cz) / sz)**2)
                    vertices.append(world_point((x, 0, depth)))
                    colors.append((0.155 * shade, 0.086 * shade, 0.049 * shade, 1))
                if i:
                    for j in range(len(vertices) - 4, len(vertices) - 1):
                        faces.append((j - 4, j - 3, j + 1, j))
            left, right = end, right + 1.85

    mesh = bpy.data.meshes.new("Staggered walnut")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    attribute = mesh.color_attributes.new(name="Walnut", type="BYTE_COLOR", domain="POINT")
    for point, color in zip(attribute.data, colors):
        point.color = color
    floor = material("Oiled walnut", (1, 1, 1), 0.62)
    nodes = floor.node_tree.nodes
    pigment = nodes.new("ShaderNodeVertexColor")
    pigment.layer_name = attribute.name
    floor.node_tree.links.new(pigment.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    obj = bpy.data.objects.new("Floor", mesh)
    target.objects.link(obj)
    mesh.materials.append(floor)


def window_recess(target, frame):
    """Inset a blue-hour skyline into the right wall without changing the collision plane."""
    sky = material("Blue hour", (1, 1, 1), 1)
    sky.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (.008, .018, .052, 1)
    sky.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 1
    glass = material("Office light", (0.86, 0.55, 0.27), emission=1.1)
    tower = material("Distant facades", (0.024, 0.055, 0.105), emission=0.45)
    # Separate vertex-painted horizon so window trim keeps its own materials.
    panel = world_box("Dusk", (2.993, 1.69, .32), (.01, 1.64, 2.58), sky, target)
    gradient = panel.data.color_attributes.new(name="Sky", type="BYTE_COLOR", domain="POINT")
    for point, vertex in zip(gradient.data, panel.data.vertices):
        point.color = (.64, .34, .29, 1) if vertex.co.z < 0 else (.018, .043, .14, 1)
    pigment = sky.node_tree.nodes.new("ShaderNodeVertexColor")
    pigment.layer_name = gradient.name
    sky.node_tree.links.new(pigment.outputs["Color"], sky.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    parts = []
    rng = Random(27)
    for i in range(10):
        z = -0.85 + i * 0.26
        levels = rng.randrange(2, 11)
        parts.append(world_box("Tower", (2.979, 0.87 + levels * 0.055, z),
                               (0.012, levels * 0.11, 0.25), tower, target))
        for level in range(levels):
            for column in range(3):
                if rng.random() > .34:
                    continue
                parts.append(world_box("Window", (2.968, 0.92 + level * 0.11, z + (column - 1) * .069),
                                       (0.005, 0.032, 0.034), glass, target))
    for i in range(5):
        parts.append(world_box("Mullion", (2.942, 1.69, -0.98 + i * 0.65),
                               (0.042, 1.66, 0.042), frame, target))
    for y in (0.87, 2.51):
        parts.append(world_box("Sill", (2.942, y, 0.32), (0.11, 0.055, 2.65), frame, target))
    for i in range(6):
        parts.append(world_box("Blind", (2.91, 2.48 - i * 0.053, 0.32),
                               (0.04, 0.032, 2.64), frame, target))
    join_parts(parts, "Blue hour window")
