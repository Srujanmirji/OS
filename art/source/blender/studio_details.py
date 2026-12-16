"""Original, non-interactive set dressing within the existing studio footprint."""
from math import cos, pi, sin

import bpy

from after_hours import join_parts, turned
from geometry import lettering, material, world_box, world_point


def workstation(target, metal, wood, cloth, paper, amber):
    parts = []

    def detail(name, position, size, surface, bevel=0):
        parts.append(world_box(name, position, size, surface, target, bevel))

    # The desk pad sits flush under the separate Sculta keyboard and mouse.
    detail("Cork edge", (-.02, .76, -1.373), (.84, .002, .231), wood, .001)
    detail("Wool pad", (-.02, .7615, -1.373), (.835, .001, .227), cloth, .0008)
    detail("Leather tab", (.36, .763, -1.268), (.04, .002, .014), amber)
    detail("Notebook", (-.579, .774, -1.398), (.178, .028, .231), cloth, .008)
    detail("Page edges", (-.58, .775, -1.394), (.174, .016, .232), paper, .003)
    detail("Elastic", (-.531, .789, -1.398), (.012, .003, .23), metal)
    detail("Pen", (-.612, .794, -1.401), (.011, .011, .15), metal, .005)
    detail("Pen clip", (-.612, .8, -1.451), (.004, .002, .038), paper)
    detail("Monitor light bar", (0, 1.314, -1.53), (.466, .021, .039), metal, .008)
    detail("Light bar diffuser", (0, 1.307, -1.509), (.435, .005, .006), paper)
    detail("Cable tray", (0, .63, -1.872), (1.28, .085, .164), metal, .012)
    for side in (-1, 1):
        x = side * .418
        detail("Speaker", (x, .854, -1.713), (.082, .188, .126), metal, .01)
        detail("Speaker baffle", (x, .854, -1.646), (.078, .176, .012), wood, .005)
        for height, radius in ((.823, .035), (.903, .019)):
            parts.append(turned("Driver surround", (x, height, -1.64), (x, height, -1.633),
                                (radius, radius * .94), cloth, target))
            parts.append(turned("Driver", (x, height, -1.633), (x, height, -1.626),
                                (radius * .81, radius * .34), metal, target))
            parts.append(turned("Dust cap", (x, height, -1.626), (x, height, -1.623),
                                (radius * .34, radius * .28), paper, target))
    join_parts(parts, "Desk accessories")


# Right half of the racing-seat silhouette as (x, y), from bottom centre to top centre.
# The top stays under 1.2 m so the monitor handoff camera passes above the headrest.
SEAT_SHELL = [(0, .49), (.18, .49), (.225, .54), (.243, .69), (.25, .83), (.232, .93),
              (.17, .985), (.15, 1.035), (.156, 1.12), (.132, 1.175), (0, 1.19)]


def silhouette(name, half, z, depth, surface, target, bevel=0.0, grow=0.0):
    """Extrude a mirrored outline along world Z. `grow` pushes the edge outward for a trim line."""
    low, high = half[0][1], half[-1][1]
    middle = (low + high) / 2
    half = [(x + (grow if x else 0), y + grow * (y - middle) / (high - middle)) for x, y in half]
    outline = half + [(-x, y) for x, y in reversed(half) if x]
    count = len(outline)
    vertices = [world_point((x, y, z + side * depth / 2)) for side in (-1, 1) for x, y in outline]
    faces = [tuple(range(count)), tuple(range(2 * count - 1, count - 1, -1))]
    faces += [(i, i + count, (i + 1) % count + count, (i + 1) % count) for i in range(count)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(surface)
    obj = bpy.data.objects.new(name, mesh)
    target.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    if bevel:
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        edge = obj.modifiers.new("Padded edge", "BEVEL")
        edge.width = bevel
        edge.segments = 3
        bpy.ops.object.modifier_apply(modifier=edge.name)
        shade = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=shade.name)
    return obj


def chair_details(target, metal, paper):
    """Gaming chair on the existing seat anchor. No armrests: the avatar enters from the side."""
    leather = material("Chair black leather", (.020, .019, .020), .55)
    trim = material("Chair orange trim", (.80, .27, .035), .6)
    parts = []

    def detail(name, position, size, surface, bevel=0):
        parts.append(world_box(name, position, size, surface, target, bevel))

    for i in range(5):
        angle = i * 2 * pi / 5
        x, z = .202 * cos(angle), -.66 + .202 * sin(angle)
        parts.append(turned("Spoke", (0, .116, -.66), (x, .072, z), (.024, .015), metal, target))
        parts.append(turned("Wheel", (x - .019, .034, z), (x + .019, .034, z), (.034, .034), metal, target))
        detail("Fork", (x, .062, z), (.018, .036, .023), trim, .005)
    detail("Gas lift", (0, .23, -.65), (.063, .3, .063), metal, .01)
    detail("Recline bracket", (0, .45, -.41), (.16, .24, .04), metal, .008)

    # Seat: the cushion keeps its 0.46 m top, with low bolsters outside the thighs.
    detail("Seat cushion", (0, .423, -.66), (.44, .074, .46), leather, .029)
    detail("Seat trim", (0, .396, -.66), (.5, .012, .472), trim, .005)
    for side in (-1, 1):
        detail("Seat bolster", (side * .238, .44, -.66), (.05, .085, .43), leather, .022)

    # Back: padded shell with an orange seam line, shoulder slots and a marked headrest.
    parts.append(silhouette("Back shell", SEAT_SHELL, -.405, .078, leather, target, .022))
    parts.append(silhouette("Back seam", SEAT_SHELL, -.405, .012, trim, target, grow=.006))
    for side in (-1, 1):
        detail("Back bolster", (side * .205, .71, -.452), (.055, .34, .04), leather, .018)
        detail("Shoulder slot", (side * .105, .945, -.405), (.07, .016, .084), trim, .004)
        detail("Back flash", (side * .172, .7, -.364), (.012, .3, .006), trim, .002)
    detail("Back panel", (0, .7, -.364), (.26, .3, .008), metal, .003)
    for facing, turn, z in ((1, 0, -.3645), (-1, pi, -.4455)):
        for text, x, surface in (("S/", -.036, paper), ("OS", .042, trim)):
            mark = lettering("Headrest " + text, text, .085, .003, surface, target)
            mark.rotation_euler = (pi / 2, 0, turn)
            mark.location = world_point((facing * x, 1.085, z))
            parts.append(mark)
    join_parts(parts, "Chair details")
    # Align the joined bounds to the floor rather than the first angled spoke.
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)


def architecture(target, graphite, wood, amber, paper):
    parts = []
    for sign in (-1, 1):
        for height in (.061, 2.925):
            parts.append(world_box("Wall trim", (sign * 2.986, height, 1.10),
                                   (.027, .119, 7.19), graphite, target))
        for i in range(10):
            z = -2.44 + i * .71
            if sign > 0 and -1.1 < z < 1.72:
                continue
            parts.append(world_box("Panel reveal", (sign * 2.993, 1.51, z),
                                   (.012, 2.79, .013), graphite, target))
    # A framed sunset relief on the left wall, built from a disc and layered ridges.
    x, y, z = -2.921, 1.72, -.28
    parts.append(world_box("Frame", (x - .036, y, z), (.066, 1.356, 1.046), graphite, target, .009))
    parts.append(world_box("Mat", (x, y, z), (.009, 1.284, .974), paper, target))
    parts.append(world_box("Print", (x + .006, y, z), (.005, 1.104, .802), wood, target))
    parts.append(turned("Setting sun", (x + .01, y + .173, z), (x + .012, y + .173, z),
                        (.226, .226), amber, target))
    ink = material("Ink blue", (.041, .093, .124), .88)
    for level, (surface, heights) in enumerate([
        (paper, [-.06, .033, -.038, .108, -.004, .041, -.017]),
        (ink, [-.12, -.083, -.14, -.02, .025, -.12, -.053]),
        (graphite, [-.15, -.222, -.26, -.206, -.162, -.193, -.119]),
    ]):
        vertices, faces = [], []
        for i, height in enumerate(heights):
            for v in (-.552, height):
                vertices.append(world_point((x + .014 + level * .003, y + v, z + (i - 3) * .1335)))
            if i:
                faces.append((2*i-2, 2*i-1, 2*i+1, 2*i))
        mesh = bpy.data.meshes.new("Ridge")
        mesh.from_pydata(vertices, [], faces)
        mesh.materials.append(surface)
        obj = bpy.data.objects.new("Ridge", mesh)
        target.objects.link(obj)
        parts.append(obj)
    join_parts(parts, "Wall finishes")


def camera_wall(target):
    """Close the visual set at the end of the camera apron, facing inward only."""
    paint = material("Camera wall charcoal", (.046, .052, .056))
    paint.use_backface_culling = True
    mesh = bpy.data.meshes.new("Camera wall panels")
    vertices, faces = [], []
    for i in range(8):
        start = -3 + i * .75
        # Recess the vertical joints. No outward-facing polygons can block the follow camera.
        for x, depth in ((start, 4.7), (start + .009, 4.68),
                         (start + .741, 4.68), (start + .75, 4.7)):
            vertices.extend([world_point((x, 0, depth)), world_point((x, 3, depth))])
        for j in range(len(vertices) - 8, len(vertices) - 2, 2):
            faces.append((j, j + 1, j + 3, j + 2))
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(paint)
    wall = bpy.data.objects.new("Camera wall", mesh)
    target.objects.link(wall)
