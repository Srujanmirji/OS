"""UV1: one lightmap chart layout for a whole room.

Parts are welded inside themselves so a bevel shares its face's chart, projected with Blender's
Smart UV, scaled by each part's lightmap density and packed with a gap that survives lossy WebP.
"""
import math

import bpy
import numpy as np

GAP_PX = 3  # Between charts: one for the bilinear tap, two for WebP's half-size colour planes.
MANY_CHARTS = 4000  # Beyond this the convex packer takes minutes. Boxes take a tenth of a second and pack as tightly.
SLIM_PX = 2.2  # A chart thinner than this could fall between texel centres and never be baked.


def weld(points, parts):
    """Index of the first vertex of the same part at the same place."""
    keys = np.concatenate((np.round(points * 1e5).astype(np.int64), parts[:, None]), 1)
    _, first, inverse = np.unique(keys, axis=0, return_index=True, return_inverse=True)
    return first, inverse.reshape(-1)


def islands(corners, uv, starts, totals):
    """Chart number of every face: faces belong together when they share a welded vertex at one UV."""
    keys = np.concatenate((corners[:, None], np.round(uv * 1e6).astype(np.int64)), 1)
    _, node = np.unique(keys, axis=0, return_inverse=True)
    node = node.reshape(-1).tolist()
    parent = list(range(max(node) + 1))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for start, total in zip(starts.tolist(), totals.tolist()):
        root = find(node[start])
        for i in range(start + 1, start + total):
            parent[find(node[i])] = root
    roots = np.array([find(node[start]) for start in starts.tolist()])
    return np.unique(roots, return_inverse=True)[1].reshape(-1)


def pack(size, charts):
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="AXIS_ALIGNED", scale=True, margin_method="FRACTION",
                            margin=GAP_PX / size / 2, shape_method="AABB" if charts > MANY_CHARTS else "CONVEX")
    bpy.ops.object.mode_set(mode="OBJECT")


def unwrap(points, faces, parts, density, size):
    """One (u, v) per face corner, and the lightmap's texels per metre at density 1."""
    first, welded = weld(points, parts)
    mesh = bpy.data.meshes.new("unwrap")
    mesh.from_pydata(points[first].tolist(), [], [tuple(int(welded[i]) for i in face) for face in faces])
    if len(mesh.polygons) != len(faces):
        raise ValueError("The unwrap dropped a face. Look for a part with zero size.")
    item = bpy.data.objects.new("unwrap", mesh)
    bpy.context.scene.collection.objects.link(item)
    bpy.context.view_layer.objects.active = item
    item.select_set(True)
    layer = mesh.uv_layers.new(name="Lightmap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")

    count = len(mesh.loops)
    starts, totals = np.zeros(len(faces), int), np.zeros(len(faces), int)
    mesh.polygons.foreach_get("loop_start", starts)
    mesh.polygons.foreach_get("loop_total", totals)
    corners = np.zeros(count, int)
    mesh.loops.foreach_get("vertex_index", corners)
    uv = np.zeros(count * 2)
    layer = mesh.uv_layers["Lightmap"]
    layer.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    owner = np.repeat(islands(corners, uv, starts, totals), totals)
    order = np.array([i for face in faces for i in face])
    uv = uv * density[order][:, None]
    layer.data.foreach_set("uv", uv.ravel())
    for _ in range(2):  # The packer sets the scale, so slim charts can only be widened after a first pass.
        pack(size, owner.max() + 1)
        flat = np.zeros(count * 2)
        mesh.uv_layers["Lightmap"].data.foreach_get("uv", flat)
        uv = flat.reshape(-1, 2)
        total = owner.max() + 1
        low, high = np.full((total, 2), np.inf), np.full((total, 2), -np.inf)
        np.minimum.at(low, owner, uv)
        np.maximum.at(high, owner, uv)
        span = np.maximum(high - low, 1e-9)
        grow = np.maximum(1, SLIM_PX / size / span)
        middle = (low + high) / 2
        uv = middle[owner] + (uv - middle[owner]) * grow[owner]
        mesh.uv_layers["Lightmap"].data.foreach_set("uv", uv.ravel())
    pack(size, total)
    flat = np.zeros(count * 2)
    mesh.uv_layers["Lightmap"].data.foreach_get("uv", flat)
    uv = flat.reshape(-1, 2)
    scale = texels_per_metre(points, faces, uv, starts, density, size)
    bpy.data.objects.remove(item)
    bpy.data.meshes.remove(mesh)
    return np.clip(uv, 0, 1), scale, int(total)


def texels_per_metre(points, faces, uv, starts, density, size):
    """Median over the larger faces."""
    found = []
    for face, start in zip(faces, starts):
        a, b, c = (points[i] for i in face[:3])
        area = np.linalg.norm(np.cross(b - a, c - a))
        if area > 0.05:
            p, q, r = uv[start:start + 3]
            flat = abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))
            found.append(math.sqrt(flat / area) * size / density[face[0]])
    return float(np.median(found)) if found else 0.0
