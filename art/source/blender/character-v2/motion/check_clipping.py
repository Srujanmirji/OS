"""Does the baked character pass through itself or the furniture? Exits 1 when it does.

  blender -b --factory-startup -P check_clipping.py -- BAKED.blend [--hands Skin] [--legs Trousers]
"""
import argparse
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from studio import PROPS, STUDIO_CLIPS, root_offset  # noqa: E402

LIMITS = {"hand in thigh": 20, "leg in leg": 15, "sleeve in torso": 12, "prop": 10}  # millimetres
SEAT_SINK = 45  # the cushion gives
AROUND = [Vector((math.cos(a), math.sin(a), 0)) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)]


def weighted(obj, side, prefixes):
    """Vertices mostly skinned to the given bones of one side."""
    groups = {g.index for g in obj.vertex_groups if g.name.endswith(f"_{side}") and g.name.split("_")[0] in prefixes}
    return {v.index for v in obj.data.vertices if sum(g.weight for g in v.groups if g.group in groups) > .6}


def inside(point, tree):
    """The trouser legs and the shirt body are open tubes, so ask whether nearly every sideways ray leaves through a back face."""
    hits = 0
    for direction in AROUND:
        where, normal, _, _ = tree.ray_cast(point, direction, .3)
        hits += where is not None and normal.dot(direction) > 0
    return hits >= 7


def depth(points, tree):
    near = ((p, tree.find_nearest(p, .06)) for p in points)
    return max((hit[3] * 1000 for p, hit in near if hit[0] is not None and inside(p, tree)), default=0)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("blend")
    parser.add_argument("--hands", default="Skin")
    parser.add_argument("--legs", default="Trousers")
    parser.add_argument("--shirt", default="Shirt")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    bpy.ops.wm.open_mainfile(filepath=args.blend)
    scene, objects = bpy.context.scene, bpy.data.objects
    armature = next(o for o in objects if o.type == "ARMATURE")
    skinned = [o for o in objects if o.type == "MESH" and o.find_armature() == armature]
    trousers, skin = objects[args.legs], objects[args.hands]
    hand = {s: weighted(skin, s, ("hand", "index", "middle", "ring", "pinky", "thumb")) for s in "lr"}
    leg = {s: weighted(trousers, s, ("thigh", "calf")) for s in "lr"}
    shin = {s: weighted(trousers, s, ("calf",)) for s in "lr"}
    faces = {s: [tuple(p.vertices) for p in trousers.data.polygons if set(p.vertices) <= leg[s]] for s in "lr"}
    shirt = objects[args.shirt]
    centre = {g.index for g in shirt.vertex_groups if g.name.split("_")[0] in ("pelvis", "spine")}
    torso = {v.index for v in shirt.data.vertices if sum(g.weight for g in v.groups if g.group in centre) > .6}
    torso = [tuple(p.vertices) for p in shirt.data.polygons if set(p.vertices) <= torso]
    # The armpit is meant to touch, so only the sleeve from the middle of the upper arm down counts.
    sleeve = []
    for s in "lr":
        middle = (armature.data.bones[f"upperarm_{s}"].head_local.z + armature.data.bones[f"lowerarm_{s}"].head_local.z) / 2
        sleeve += [i for i in weighted(shirt, s, ("upperarm", "lowerarm")) if shirt.data.vertices[i].co.z < middle]
    armature.animation_data_create()
    failed = False
    for action in sorted(bpy.data.actions, key=lambda a: a.name):
        armature.animation_data.action = action
        armature.animation_data.action_slot = action.slots[0]
        end, worst = int(action.frame_range[1]), {}

        def note(kind, mm, frame):
            if mm > worst.get(kind, (0, 0))[0]:
                worst[kind] = (round(mm), frame)

        for frame in range(0, end + 1, 2 if end < 100 else 10):
            scene.frame_set(frame)
            graph = bpy.context.evaluated_depsgraph_get()
            cloth, flesh = trousers.evaluated_get(graph).data.vertices, skin.evaluated_get(graph).data.vertices
            where = [v.co.copy() for v in cloth]
            tree = {s: BVHTree.FromPolygons(where, faces[s]) for s in "lr"}
            fabric = [v.co.copy() for v in shirt.evaluated_get(graph).data.vertices]
            note("sleeve in torso", depth((fabric[i] for i in sleeve), BVHTree.FromPolygons(fabric, torso)), frame)
            for s, other in ("lr", "rl"):
                for thigh in "lr":
                    note("hand in thigh", depth((flesh[i].co for i in hand[s]), tree[thigh]), frame)
                note("leg in leg", depth((where[i] for i in shin[s]), tree[other]), frame)
            if action.name in STUDIO_CLIPS:
                offset = np.array(root_offset(action.name, frame / end))
                for obj in skinned:
                    mesh = obj.evaluated_get(graph).data
                    co = np.empty(len(mesh.vertices) * 3)
                    mesh.vertices.foreach_get("co", co)
                    co = co.reshape(-1, 3) + offset
                    for prop, (centre, size) in PROPS.items():
                        note(f"{obj.name} in {prop}", (np.array(size) / 2 - np.abs(co - centre)).min(1).max() * 1000, frame)
        bad = [k for k, (mm, _) in worst.items() if mm > (SEAT_SINK if k.endswith("Seat") else LIMITS.get(k, LIMITS["prop"]))]
        failed |= bool(bad)
        print(f"{action.name:12}", "FAIL" if bad else "ok  ", ", ".join(f"{k} {mm} mm @{f}" for k, (mm, f) in worst.items()))
    sys.exit(failed)


main()
