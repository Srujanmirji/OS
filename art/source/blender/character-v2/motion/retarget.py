"""Bake the character's clips onto a UE-named armature.

blender -b --factory-startup -P retarget.py -- TARGET(.blend/.glb) SOURCE_CLIPS_DIR OUT.blend [--json avatar-motion.json]

Everything is worked out as world-space rotations relative to a canonical T-pose, so the target's own
rest pose, bone axes and proportions only enter in rig.py. Clips are in place: the site moves the root.
From another Blender script use bake_all(armature_object, clips_dir).
"""
import argparse
import functools
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import gaits  # noqa: E402
import seated  # noqa: E402
from capture import Capture  # noqa: E402
from rig import FPS, Rig  # noqa: E402

LOOPS = {"Idle", "Walk", "WalkBack", "StrafeLeft", "StrafeRight", "Run", "Sprint", "TurnLeft", "TurnRight", "SeatedIdle"}


def clips(rig, folder):
    cap = functools.lru_cache(None)(lambda name: Capture(folder, name))
    yield "Idle", gaits.idle(rig, cap)
    yield "IdleB", gaits.idle_b(rig, cap)
    yield "Walk", gaits.walk(rig, cap)
    yield "WalkBack", gaits.walk_back(rig, cap)
    yield "StrafeLeft", gaits.strafe(rig, cap, 1)
    yield "StrafeRight", gaits.strafe(rig, cap, -1)
    yield "Run", gaits.run(rig, cap)
    yield "Sprint", gaits.sprint(rig, cap)
    yield "TurnLeft", gaits.turn(rig, cap, 1)
    yield "TurnRight", gaits.turn(rig, cap, -1)
    yield from seated.clips(rig, cap)


def bake_all(obj, folder, only=None):
    rig = Rig(obj)
    report = {}
    for name, pose in clips(rig, folder):
        if only and name not in only:
            continue
        deltas, pelvis = rig.solve(pose)
        if name in LOOPS:
            seam = max(np.abs(d[-1] - d[0]).max() for d in deltas.values())
            if seam > 1e-3:
                raise ValueError(f"{name} does not close: {seam}")
            for d in deltas.values():
                d[-1] = d[0]
            pelvis[-1] = pelvis[0]
        rig.bake(name, deltas, pelvis)
        report[name] = {"duration": round((len(pelvis) - 1) / FPS, 4),
                        "metresPerCycle": round(float(gaits.STRIDE.get(name, 0) * rig.leg / .84), 4)}
        if name.startswith("Turn"):
            report[name]["degreesPerCycle"] = 90
    obj.animation_data_create().action = bpy.data.actions[next(iter(report))]
    return report


def open_target(path):
    if path.suffix == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(path))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(path))
        bpy.context.view_layer.update()
    rigs = [o for o in bpy.data.objects if o.type == "ARMATURE" and "pelvis" in o.data.bones]
    if len(rigs) != 1:
        raise SystemExit(f"Expected one armature with a pelvis bone, found {len(rigs)}")
    return rigs[0]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("target", type=Path)
    parser.add_argument("sources", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--json", type=Path)
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    obj = open_target(args.target)
    report = bake_all(obj, args.sources, args.only)
    bpy.context.scene.render.fps = FPS
    bpy.ops.wm.save_as_mainfile(filepath=str(args.out))
    if args.json:
        args.json.write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report))


if __name__ == "__main__":
    main()
