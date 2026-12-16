"""Original material studies for the studio cabinet."""
from math import cos, sin, tau

import bpy

from after_hours import join_parts
from geometry import material, world_box, world_point


def ring_mesh(name, center, profile, surface, collection, flutes=0):
    """Revolve a closed profile with optional shallow fluting."""
    sides = 32
    x, y, z = center
    vertices, faces = [], []
    for row, (height, radius) in enumerate(profile):
        for side in range(sides):
            angle = tau * side / sides
            rim = radius * (1 + .075*cos(flutes*angle)) if flutes else radius
            vertices.append(world_point((x+rim*cos(angle), y+height, z+rim*sin(angle))))
            if row:
                a = (row-1)*sides+side
                b = (row-1)*sides+(side+1)%sides
                faces.append((a,a+sides,b+sides,b))
    faces += [tuple(range(sides)), tuple(reversed(range(len(vertices)-sides,len(vertices))))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    mesh.materials.append(surface)
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def display_collection(target, graphite, bronze, cream):
    glaze = material("Mineral green glaze", (.061,.178,.142), .30, .13)
    parts = []
    # Bases and mounts share the cabinet's graphite hardware.
    parts.append(world_box("Ceramic sample plinth", (2.15,1.238,-1.412), (.35,.038,.267), graphite,target,.008))
    parts.append(ring_mesh("Fluted ceramic vessel", (2.15,1.257,-1.418),
                           [(0,.065),(.016,.080),(.052,.103),(.123,.112),(.204,.089),
                            (.252,.052),(.281,.051),(.283,.039),(.254,.038),(.224,.043),
                            (.175,.062),(.095,.073),(.027,.065)],
                           glaze,target,flutes=12))
    parts.append(world_box("Metal study plinth", (2.17,.665,-1.417), (.33,.037,.252), graphite,target,.006))

    # Three angled elliptical bands create an open metal sculpture with a
    # readable silhouette from the entry and from beside the desk.
    for index, angle in enumerate((-.57,.12,.72)):
        vertices, faces = [], []
        for step in range(32):
            t = tau*step/32
            width = .099-index*.010
            for side in range(6):
                a = tau*side/6
                u = (width+.008*cos(a))*cos(t)
                v = (.168+.008*cos(a))*sin(t)
                d = .008*sin(a)
                vertices.append(world_point((2.17+u*cos(angle)-d*sin(angle),.876+v,
                                             -1.420+u*sin(angle)+d*cos(angle))))
                next_step = (step+1)%32
                next_side = (side+1)%6
                faces.append((6*step+side,6*step+next_side,6*next_step+next_side,6*next_step+side))
        mesh = bpy.data.meshes.new("Bronze contour")
        mesh.from_pydata(vertices,[],faces)
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.materials.append(bronze)
        obj = bpy.data.objects.new("Bronze contour",mesh)
        target.objects.link(obj)
        parts.append(obj)
    parts.append(world_box("Metal study foot", (2.17,.697,-1.42), (.15,.042,.074), graphite,target,.004))

    # Low paper samples replace the repeated vertical books.
    for row, (width, depth) in enumerate(((.35,.235),(.29,.217),(.25,.191))):
        y = .094+row*.037
        x = 2.15+row*.010
        parts.append(world_box("Archive cover",(x,y,-1.395),(width,.034,depth),graphite,target,.004))
        parts.append(world_box("Archive paper edge",(x,y,-1.392),(width-.01,.021,depth-.003),cream,target,.002))
    join_parts(parts,"Cabinet material studies")
