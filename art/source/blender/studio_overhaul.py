"""Architectural lighting, desk infrastructure, and shelf detail for After Hours."""
from math import exp
from random import Random

import bpy

from after_hours import join_parts
from geometry import material, world_box, world_point


def ribbed_walnut(target):
    """Chamfered slats with a softly baked cove wash on both quality tiers."""
    timber = material("Walnut veneer", (1, 1, 1), .55)
    pigment = timber.node_tree.nodes.new("ShaderNodeVertexColor")
    pigment.layer_name = "Warm cove and walnut grain"
    timber.node_tree.links.new(pigment.outputs["Color"],
                               timber.node_tree.nodes["Principled BSDF"].inputs["Base Color"])

    profile = [(-.034,-.025), (-.034,.017), (-.028,.025), (.028,.025),
               (.034,.017), (.034,-.025)]
    heights = [.645, .700, .830, 1.05, 1.34, 1.63, 1.94, 2.25, 2.49, 2.63, 2.725]
    facets = [.42, .55, .79, .96, .73, .42]
    vertices, colors, faces = [], [], []
    variation = Random(71)
    for column in range(28):
        x = (column-13.5)*.114
        value = variation.uniform(.79, 1.10)
        base = len(vertices)
        for row, height in enumerate(heights):
            overhead = exp(-(2.725-height)/.33)
            reflected = exp(-(height-.645)/.22)
            spread = .80 + .20*exp(-(x/1.18)**2)
            for facet, (offset, depth) in enumerate(profile):
                vertices.append(world_point((x+offset, height, -2.452+depth)))
                shade = value*facets[facet]
                colors.append((
                    shade*(.118+.105*overhead*spread+.028*reflected),
                    shade*(.052+.049*overhead*spread+.010*reflected),
                    shade*(.023+.013*overhead*spread+.004*reflected),
                    1,
                ))
                if row:
                    start = base + (row-1)*len(profile)
                    following = (facet+1) % len(profile)
                    faces.append((start+facet, start+following,
                                  start+following+len(profile), start+facet+len(profile)))
        n = len(profile)
        faces.append(tuple(reversed(range(base, base+n))))
        faces.append(tuple(range(len(vertices)-n, len(vertices))))
    mesh = bpy.data.meshes.new("Bevelled walnut with baked cove wash")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    shade = mesh.color_attributes.new(name=pigment.layer_name, type="BYTE_COLOR", domain="POINT")
    for point, color in zip(shade.data, colors):
        point.color = color
    obj = bpy.data.objects.new("Walnut acoustic slats", mesh)
    target.objects.link(obj)
    mesh.materials.append(timber)


def recessed_workstation(target, graphite, backing):
    # All casing hides behind the existing desk and outside the chair path.
    cladding = material("Smoked walnut returns", (.088,.037,.015), .60)
    diffuser = material("Warm opal diffuser", (.60,.30,.097), .62, emission=1.15)
    parts = []
    for label, center, size, finish, bevel in (
        ("Acoustic backing", (0,1.686,-2.494), (3.33,2.17,.009), backing, 0),
        ("Upper light housing", (0,2.781,-2.414), (3.32,.086,.159), graphite, .009),
        ("Recessed upper diffuser", (0,2.733,-2.440), (3.18,.008,.038), diffuser, .002),
        ("Lower plinth", (0,.610,-2.446), (3.32,.081,.104), cladding, .005),
        ("Lower diffuser", (0,.652,-2.448), (3.16,.008,.023), diffuser, .002),
    ):
        parts.append(world_box(label, center, size, finish, target, bevel))
    for side in (-1, 1):
        parts.append(world_box("Recessed panel jamb", (side*1.638,1.689,-2.443),
                               (.091,2.18,.104), cladding, target, .009))
        parts.append(world_box("Alcove reveal", (side*1.696,1.689,-2.485),
                               (.018,2.18,.013), graphite, target, .003))
    join_parts(parts, "Workstation alcove")
    ribbed_walnut(target)


def cable_run(target, graphite):
    harness = []
    for label, path, thickness in (
        ("Display lead", [(0,.84,-1.64),(.01,.773,-1.72),(.03,.721,-1.84),(.14,.622,-1.85)], .0045),
        ("Keyboard lead", [(-.12,.784,-1.43),(-.11,.767,-1.49),(-.17,.765,-1.67),
                           (-.19,.758,-1.91),(-.15,.626,-1.88)], .003),
        ("Tower lead", [(.62,.902,-1.725),(.59,.825,-1.83),(.50,.744,-1.92),(.44,.623,-1.89)], .0065),
        ("Sleeved supply", [(.53,.625,-1.875),(.631,.557,-1.91),(.64,.288,-1.908),(.641,.13,-1.907)], .008),
    ):
        curve = bpy.data.curves.new(label, "CURVE")
        curve.dimensions = "3D"
        curve.resolution_u = 8
        curve.bevel_depth = thickness
        curve.bevel_resolution = 2
        curve.use_fill_caps = True
        spline = curve.splines.new("BEZIER")
        spline.bezier_points.add(len(path)-1)
        for point, position in zip(spline.bezier_points, path):
            point.co = world_point(position)
            point.handle_left_type = point.handle_right_type = "AUTO"
        curve.materials.append(graphite)
        wire = bpy.data.objects.new(label, curve)
        target.objects.link(wire)
        bpy.ops.object.select_all(action="DESELECT")
        wire.select_set(True)
        bpy.context.view_layer.objects.active = wire
        bpy.ops.object.convert(target="MESH")
        harness.append(bpy.context.object)
    for y in (.19,.38,.56):
        harness.append(world_box("Cable saddle", (.639,y,-1.908), (.033,.022,.03),
                                 graphite, target, .004))
    join_parts(harness, "Workstation cable harness")


def shelf_lighting(target, backing):
    warm = material("Shelf light opal", (.53,.30,.114), .8, emission=1.2)
    inset = material("Bronzed shelf insert", (1, 1, 1), .82)
    pigment = inset.node_tree.nodes.new("ShaderNodeVertexColor")
    pigment.layer_name = "Shelf light wash"
    shader = inset.node_tree.nodes["Principled BSDF"]
    inset.node_tree.links.new(pigment.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Emission Color"].default_value = (.044,.022,.011,1)
    shader.inputs["Emission Strength"].default_value = .38
    strips = []
    panels, faces, colors = [], [], []
    for lower, upper in ((.08,.594),(.65,1.164),(1.22,1.724)):
        strips.append(world_box("Recessed shelf channel", (2.17,upper-.019,-1.56),
                               (.50,.029,.059), backing, target, .004))
        strips.append(world_box("Shelf lamp diffuser", (2.17,upper-.037,-1.56),
                               (.49,.007,.028), warm, target, .001))
        start = len(panels)
        for row, t in enumerate((0,.28,.54,.72,.86,1)):
            for x in (1.914, 2.035, 2.305, 2.426):
                panels.append(world_point((x,lower+(upper-lower)*t,-1.642)))
                beam = .65 + .35*exp(-((x-2.17)/.16)**2)
                energy = (.018+.095*t**3)*beam
                colors.append((energy, energy*.62, energy*.35, 1))
            if row:
                for col in range(3):
                    k = start+4*(row-1)+col
                    faces.append((k,k+1,k+5,k+4))
    mesh = bpy.data.meshes.new("Vertex-painted shelf back panels")
    mesh.from_pydata(panels, [], faces)
    mesh.update()
    paint = mesh.color_attributes.new(name=pigment.layer_name,type="BYTE_COLOR",domain="POINT")
    for point, color in zip(paint.data,colors):
        point.color = color
    mesh.materials.append(inset)
    obj = bpy.data.objects.new("Recessed shelf back panels", mesh)
    target.objects.link(obj)
    join_parts(strips, "Recessed shelf lights")
