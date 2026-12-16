"""Small helpers for original low-poly studio geometry."""
import bpy


def collection(name):
    result = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(result)
    return result


def move_to(obj, target):
    for owner in list(obj.users_collection):
        owner.objects.unlink(obj)
    target.objects.link(obj)


def material(name, color, roughness=0.65, metallic=0.0, emission=0.0):
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1.0)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1.0)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Emission Color"].default_value = (*color, 1.0)
    shader.inputs["Emission Strength"].default_value = emission
    return result


def finish(obj, name, surface, target):
    obj.name = name
    obj.data.materials.append(surface)
    move_to(obj, target)
    return obj


def box(name, location, size, surface, target, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        mod = obj.modifiers.new("Rounded edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(obj, name, surface, target)


def ellipsoid(name, location, size, surface, target, smooth=True, detail=(16, 10)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=detail[0], ring_count=detail[1], radius=1.0, location=location)
    obj = bpy.context.object
    obj.scale = tuple(axis / 2 for axis in size)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if smooth:
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    return finish(obj, name, surface, target)


def world_point(value):
    x, y, z = value
    return (x, -z, y)


def world_box(name, position, size, surface, target, bevel=0.0):
    width, height, depth = size
    return box(name, world_point(position), (width, depth, height), surface, target, bevel)


def garment(name, center_x, rings, surface, target):
    """Loft fabric cross-sections specified as (height, half width, half depth, depth offset)."""
    from math import cos, sin, tau

    sides = 20
    vertices = []
    faces = []
    for level, (height, width, depth, offset) in enumerate(rings):
        for i in range(sides):
            angle = tau * i / sides
            vertices.append((center_x + width * cos(angle), offset + depth * sin(angle), height))
            if level:
                a = (level - 1) * sides + i
                b = (level - 1) * sides + (i + 1) % sides
                faces.append((a, b, b + sides, a + sides))
    faces.extend([tuple(reversed(range(sides))), tuple(range(len(vertices) - sides, len(vertices)))])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    obj = bpy.data.objects.new(name, mesh)
    target.objects.link(obj)
    mesh.materials.append(surface)
    return obj


def torus(name, location, major, minor, surface, target, rotation=(0, 0, 0), scale=(1, 1, 1), cut=None):
    """Low-poly ring. `cut` drops every vertex in front of that local Y, leaving an open arc."""
    import bmesh

    bpy.ops.mesh.primitive_torus_add(
        major_radius=major, minor_radius=minor, major_segments=20, minor_segments=6,
        location=location, rotation=rotation,
    )
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if cut is not None:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y > cut], context="VERTS")
        bm.to_mesh(obj.data)
        bm.free()
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return finish(obj, name, surface, target)


def lettering(name, text, size, thickness, surface, target):
    """Glyph mesh centred on the origin, facing +Z with the text running along +X."""
    bpy.ops.object.text_add(location=(0, 0, 0))
    obj = bpy.context.object
    curve = obj.data
    curve.body = text
    curve.size = size
    curve.extrude = thickness / 2
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.resolution_u = 2
    bpy.ops.object.convert(target="MESH")
    return finish(bpy.context.object, name, surface, target)
