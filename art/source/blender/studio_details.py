"""Original, non-interactive set dressing within the existing studio footprint."""
from math import cos, pi, sin

import bpy

from after_hours import join_parts, turned
from geometry import material, world_box, world_point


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
    detail("Monitor light bar", (0, 1.337, -1.53), (.466, .021, .039), metal, .008)
    detail("Light bar diffuser", (0, 1.33, -1.509), (.435, .005, .006), paper)
    detail("Cable tray", (0, .63, -1.872), (1.28, .085, .164), metal, .012)
    for side in (-1, 1):
        x = side * .418
        detail("Speaker", (x, .854, -1.593), (.082, .188, .126), metal, .01)
        detail("Speaker baffle", (x, .854, -1.526), (.078, .176, .012), wood, .005)
        for height, radius in ((.823, .035), (.903, .019)):
            parts.append(turned("Driver surround", (x, height, -1.52), (x, height, -1.513),
                                (radius, radius * .94), cloth, target))
            parts.append(turned("Driver", (x, height, -1.513), (x, height, -1.506),
                                (radius * .81, radius * .34), metal, target))
            parts.append(turned("Dust cap", (x, height, -1.506), (x, height, -1.503),
                                (radius * .34, radius * .28), paper, target))
    join_parts(parts, "Desk accessories")


def chair_details(target, metal, cloth):
    parts = []
    for i in range(5):
        angle = i * 2 * pi / 5
        x, z = .202 * cos(angle), -.66 + .202 * sin(angle)
        parts.append(turned("Spoke", (0, .116, -.66), (x, .072, z), (.024, .015), metal, target))
        parts.append(turned("Wheel", (x - .019, .034, z), (x + .019, .034, z), (.034, .034), metal, target))
        parts.append(world_box("Fork", (x, .062, z), (.018, .036, .023), metal, target, .005))
    for sign in (-1, 1):
        parts.append(turned("Lumbar frame", (0, .422, -.394), (sign * .16, .745, -.384),
                            (.019, .013), metal, target))
    parts.append(world_box("Lumbar pad", (0, .674, -.378), (.362, .086, .033), cloth, target, .014))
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
    parts.append(world_box("Valance", (0, 2.785, -2.406), (3.32, .088, .175), graphite, target, .009))
    parts.append(world_box("Cove", (0, 2.737, -2.363), (3.21, .012, .044), amber, target))
    for side in (-1, 1):
        parts.append(world_box("Panel return", (side * 1.635, 1.735, -2.45),
                               (.034, 2.04, .071), wood, target, .004))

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
