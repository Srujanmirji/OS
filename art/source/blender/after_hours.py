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
    """Layer an original evening skyline behind the existing window trim."""
    sky = material("Blue hour", (1, 1, 1), 1)
    sky.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (.012, .019, .049, 1)
    sky.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 1
    panel = world_box("Dusk", (2.993, 1.69, .32), (.01, 1.64, 2.58), sky, target)
    gradient = panel.data.color_attributes.new(name="Sky", type="BYTE_COLOR", domain="POINT")
    for point, vertex in zip(gradient.data, panel.data.vertices):
        point.color = (.47, .233, .172, 1) if vertex.co.z < 0 else (.018, .036, .086, 1)
    pigment = sky.node_tree.nodes.new("ShaderNodeVertexColor")
    pigment.layer_name = gradient.name
    sky.node_tree.links.new(pigment.outputs["Color"], sky.node_tree.nodes["Principled BSDF"].inputs["Base Color"])

    # Each city layer is batched into one mesh. Its walls use vertex colours
    # while panes have separate amber and cool emissive materials.
    lit_amber = material("Amber city windows", (1,.62,.28), .9, emission=.62)
    lit_cool = material("Cool city windows", (.43,.62,.81), .9, emission=.48)
    def skyline(layer, x, plan, palette, minimum_window):
        vertices, faces, colors, surfaces = [], [], [], []

        def rectangle(depth, y, z, height, width, color):
            index = len(vertices)
            for dy, dz in ((0,0),(0,width),(height,width),(height,0)):
                vertices.append(world_point((depth,y+dy,z+dz)))
            faces.append((index,index+1,index+2,index+3))
            colors.extend([(*color,1)]*4)
            surfaces.append(0 if depth >= x-.001 else 1 if color[0] > color[2] else 2)

        for center, width, height, seed in plan:
            rng = Random(seed)
            base = .868
            shade = rng.uniform(.70,1.18)
            facade = tuple(channel*shade for channel in palette)
            rectangle(x,base,center-width/2,height,width,facade)
            if width > .095 and rng.random() < .57:
                roof = .022+rng.random()*.031
                rectangle(x-.0004,base+height,center-width*.23,roof,width*.46,facade)
            if height < minimum_window:
                continue
            pitch = .046 + rng.random()*.035
            columns = max(1, round(width/.047))
            rows = int((height-.025)/pitch)
            for row in range(rows):
                y = base + .026 + row*pitch
                for col in range(columns):
                    if rng.random() > .34:
                        continue
                    step = width/columns
                    z = center-width/2+step*(col+.21)
                    color = rng.choice(((.63,.37,.15),(.34,.43,.52),(.36,.23,.12),(.54,.46,.33)))
                    rectangle(x-.002,y,z,.009+rng.random()*.010,step*.48,
                              tuple(value*rng.uniform(.49,.80) for value in color))

        city = material(layer, (1,1,1), .94)
        tint = city.node_tree.nodes.new("ShaderNodeVertexColor")
        tint.layer_name = "City facade and office lights"
        shader = city.node_tree.nodes["Principled BSDF"]
        city.node_tree.links.new(tint.outputs["Color"], shader.inputs["Base Color"])
        # glTF does not multiply emissiveFactor by vertex colours.
        shader.inputs["Emission Color"].default_value = (*palette, 1)
        shader.inputs["Emission Strength"].default_value = .12
        mesh = bpy.data.meshes.new(layer)
        mesh.from_pydata(vertices, [], faces)
        mesh.update()
        tints = mesh.color_attributes.new(name=tint.layer_name, type="BYTE_COLOR", domain="POINT")
        for point, color in zip(tints.data, colors):
            point.color = color
        for surface in (city, lit_amber, lit_cool):
            mesh.materials.append(surface)
        for face, material_index in zip(mesh.polygons, surfaces):
            face.material_index = material_index
        obj = bpy.data.objects.new(layer, mesh)
        target.objects.link(obj)

    distant = Random(27)
    skyline("Distant blue-hour roofs", 2.985,
            [(-.918+i*.084,.060+distant.random()*.054,.27+distant.random()*.51,200+i) for i in range(30)],
            (.127,.159,.224), .37)
    towers = [
        (-.88,.168,.81,12), (-.66,.218,1.25,92), (-.45,.137,.83,87), (-.28,.17,.64,58),
        (-.10,.13,.98,10), (.14,.199,1.04,36), (.37,.22,.61,99), (.56,.143,.85,61),
        (.73,.16,1.28,81), (.92,.136,.74,15), (1.11,.20,.54,30), (1.34,.176,.73,19),
        (1.55,.145,1.13,27),
    ]
    skyline("Near towers", 2.956, towers, (.044,.069,.104), .38)
    graphite = material("Anodized window reveal", (.034,.043,.051), .48, .35)
    parts = []
    for i in range(5):
        parts.append(world_box("Mullion", (2.896, 1.69, -0.98 + i * 0.65),
                               (.076, 1.66, .044), frame, target, .003))
        parts.append(world_box("Chamfered mullion edge", (2.852,1.69,-.98+i*.65),
                               (.013,1.63,.013), graphite, target, .003))
    for y in (.87, 2.51):
        parts.append(world_box("Deep window reveal", (2.895,y,.32),
                               (.189,.055,2.65), frame, target,.004))
    for i in range(5):
        parts.append(world_box("Aluminium blind", (2.846,2.47-i*.049,.32),
                               (.043,.021,2.64), graphite, target,.001))
    join_parts(parts, "Blue hour window")
