"""Fail if any cloth edge longer than 2 mm stretches more than 2.5 times in a seated, walking or reaching pose.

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


def main():
    rig, worst = bpy.data.objects['Rig'], 0
    for name in ('stride', 'sit', 'reach'):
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
    assert worst <= LIMIT, f'cloth tears: an edge stretches {worst:.1f}x'


main()
