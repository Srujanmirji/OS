"""Fail if cloth tears in a seated, walking or reaching pose: an edge longer than 2 mm stretching more than 2.5 times,
the belt or shirt hem moving more than 3 mm from the waistband, or a sole sinking more than 2 mm into the floor.

  blender -b character-v2.blend --python-exit-code 1 -P body/check_deform.py
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import render  # noqa: E402

LIMIT = 2.5


def positions(mesh):
    out = np.empty(len(mesh.vertices) * 3)
    mesh.vertices.foreach_get('co', out)
    return out.reshape(-1, 3)


def waist_gap(graph):
    """How far belt and shirt hem drift from the waistband cloth they rest on."""
    from mathutils.kdtree import KDTree
    cloth = bpy.data.objects['Trousers']
    rest, bent = positions(cloth.data), positions(cloth.evaluated_get(graph).data)
    belt = rest[:, 2].max() - .012
    tree = KDTree(len(rest))
    for i, p in enumerate(rest):
        tree.insert(p, i)
    tree.balance()
    worst = 0
    for role in ('Gear', 'Shirt'):
        obj = bpy.data.objects[role]
        a, b = positions(obj.data), positions(obj.evaluated_get(graph).data)
        for i in np.nonzero((np.abs(a[:, 2] - belt) < .015) & (np.abs(a[:, 0]) < .19))[0]:
            _, j, distance = tree.find(a[i])
            worst = max(worst, abs(np.linalg.norm(b[i] - bent[j]) - distance))
    return worst


def main():
    rig, worst = bpy.data.objects['Rig'], 0
    for name in ('stride', 'sit', 'reach', 'turn'):
        render.pose(rig, name)
        graph = bpy.context.evaluated_depsgraph_get()
        for role in ('Trousers', 'Shirt'):
            obj = bpy.data.objects[role]
            edges = np.array([e.vertices[:] for e in obj.data.edges])
            rest, bent = positions(obj.data), positions(obj.evaluated_get(graph).data)
            length = lambda co: np.linalg.norm(co[edges[:, 0]] - co[edges[:, 1]], axis=1)
            long = length(rest) > .002
            ratio = length(bent)[long] / length(rest)[long]
            at = rest[edges[long][ratio.argmax()]].mean(0).round(3)
            print(f'{name:7}{role:9} worst {ratio.max():5.2f}x at {at}  over 2x: {(ratio > 2).sum()} of {long.sum()}')
            worst = max(worst, ratio.max())
        gap = waist_gap(graph)
        gear = positions(bpy.data.objects['Gear'].evaluated_get(graph).data)
        print(f'{name:7}waistband gap {gap * 1000:.1f} mm, lowest sole point {gear[:, 2].min() * 1000:.1f} mm')
        assert gap < .003 and gear[:, 2].min() > -.002, 'the waist opens or a shoe sinks'
    assert worst <= LIMIT, f'cloth tears: an edge stretches {worst:.1f}x'


main()
