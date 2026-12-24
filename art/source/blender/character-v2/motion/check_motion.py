"""Measure baked clips from the posed armature, independently of the solver that made them.

blender -b --factory-startup -P check_motion.py -- BAKED.blend avatar-motion.json

Sole points are carried by the posed foot and toe bones. A point within 3 mm of the floor in two consecutive
samples (four per frame) is in contact; slide is how far it drifts from where that contact began.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from retarget import LOOPS, open_target  # noqa: E402
from rig import FPS, Rig  # noqa: E402
from rigmath import log_rotation, rotate, transpose, unit  # noqa: E402
from studio import BUTTON, KEYS, MOUSE_BUTTON, STUDIO_CLIPS, root_offset  # noqa: E402

CONTACT = .003
SUBSTEPS = 4
HEADING = {"Walk": (0, -1), "Run": (0, -1), "Sprint": (0, -1), "WalkBack": (0, 1), "StrafeLeft": (1, 0), "StrafeRight": (-1, 0)}
LIMITS = {"loop_mm": 1, "slide_mm": 12, "floor_mm": -6, "contact_mm": 6, "join_mm": 1, "elbow_degrees": 145}
# Chair and desk clips hand over with a cut, so these poses must coincide.
JOINS = [("Idle", 0, "SitDown", 0), ("Idle", 0, "SitDownLeft", 0), ("SitDown", 1, "PowerOn", 0), ("SitDownLeft", 1, "PowerOn", 0),
         ("PowerOn", 1, "Typing", 0), ("Typing", 1, "Mouse", 0), ("Mouse", 1, "SeatedIdle", 0), ("SeatedIdle", 0, "StandUp", 0),
         ("SeatedIdle", 0, "StandUpLeft", 0), ("StandUp", 1, "Idle", 0), ("StandUpLeft", 1, "Idle", 0),
         ("Idle", 0, "IdleB", 0), ("IdleB", 1, "Idle", 0)]


def sample(rig, action, meshes):
    """Joint matrices in metres at every substep, and the lowest skinned vertex at every frame."""
    scene, obj = bpy.context.scene, rig.obj
    obj.animation_data_create().action = action
    obj.animation_data.action_slot = action.slots[0]
    first, last = (int(f) for f in action.frame_range)
    count = (last - first) * SUBSTEPS + 1
    bones = [b for b in rig.order if "leaf" not in b]
    turn, head = np.zeros((len(bones), count, 3, 3)), np.zeros((len(bones), count, 3))
    lowest = []
    for i in range(count):
        scene.frame_set(first + i // SUBSTEPS, subframe=(i % SUBSTEPS) / SUBSTEPS)
        for j, bone in enumerate(bones):
            m = np.array(obj.pose.bones[bone].matrix)
            turn[j, i], head[j, i] = m[:3, :3], m[:3, 3] * rig.scale
        if i % SUBSTEPS == 0 and meshes:
            graph = bpy.context.evaluated_depsgraph_get()
            low = np.inf
            for mesh in meshes:
                data = mesh.evaluated_get(graph).data
                co = np.empty(len(data.vertices) * 3)
                data.vertices.foreach_get("co", co)
                m = np.array(mesh.matrix_world)
                low = min(low, (co.reshape(-1, 3) @ m[2, :3] + m[2, 3]).min())
            lowest.append(low)
    delta = {b: turn[j] @ rig.rest[b].T for j, b in enumerate(bones)}
    return delta, dict(zip(bones, head)), np.array(lowest)


def ground_motion(name, progress, stats):
    """Where the site puts the root at each progress value: (shift, yaw)."""
    shift, yaw = np.zeros((len(progress), 3)), 0 * progress
    if name in HEADING:
        shift[:, :2] = np.outer(progress * stats["metresPerCycle"], HEADING[name])
    elif name in ("TurnLeft", "TurnRight"):
        yaw = progress * (90 if name == "TurnLeft" else -90)
    elif name in STUDIO_CLIPS:
        shift = np.array([root_offset(name, p) for p in progress])
    return shift, rotate("z", yaw)


def foot_report(rig, delta, head, shift, yaw):
    slides, clearance = [], []
    for s in "lr":
        points = []
        for bone, rest in ((f"foot_{s}", rig.heel[s]), (f"ball_{s}", rig.head[f"ball_{s}"] * [1, 1, 0] + [0, 0, rig.floor]), (f"ball_{s}", rig.toe[s])):
            local = head[bone] + np.einsum("tij,j->ti", delta[bone], rest - rig.head[bone])
            points.append(np.einsum("tij,tj->ti", yaw, local) + shift)
        points = np.stack(points, 1)
        points[..., 2] -= rig.floor
        clearance.append(points[..., 2].min())
        height = np.maximum(points[1:, :, 2], points[:-1, :, 2])
        lowest = np.argmin(height, 1)
        touching = height.min(1) < CONTACT
        start = None
        for i, (point, down) in enumerate(zip(lowest, touching)):
            if not down:
                start = None
                continue
            if start is None or start[0] != point:  # a new contact point: heel, then ball, then toe
                start = (point, points[i, point, :2])
            drift = np.linalg.norm(points[i + 1, point, :2] - start[1])
            slides.append((drift * 1000, f"{s}{'hbt'[point]}@{i / len(lowest):.2f}"))
    return *max(slides), min(clearance) * 1000


def bend(head, a, b, c):
    u, v = unit(head[b] - head[a]), unit(head[c] - head[b])
    return np.degrees(np.arccos(np.clip(np.sum(u * v, 1), -1, 1))), u, v


def main():
    path, stats_path = (Path(p) for p in sys.argv[sys.argv.index("--") + 1:][:2])
    rig = Rig(open_target(path))
    stats = json.loads(stats_path.read_text())
    meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.find_armature() == rig.obj]
    for mesh in meshes:  # subdivision does not change the lowest point enough to pay for it
        for modifier in mesh.modifiers:
            modifier.show_viewport = modifier.type == "ARMATURE"
    failures, ends = [], {}

    def need(ok, message):
        if not ok:
            failures.append(message)

    print(f"{'clip':13}{'loop mm':>9}{'vel mm/f':>9}{'slide mm':>9}{'sole mm':>9}{'mesh mm':>9}{'max deg/s':>10} {'fastest':12}{'knee':>9}{'elbow':>9}")
    for name, info in stats.items():
        delta, head, lowest = sample(rig, bpy.data.actions[name], meshes)
        count = len(head["pelvis"])
        progress = np.linspace(0, 1, count)
        shift, yaw = ground_motion(name, progress, info)
        slide, where, sole = foot_report(rig, delta, head, shift, yaw)
        world = {b: p + shift for b, p in head.items()}
        ends[name] = tuple({b: p[i] for b, p in world.items()} for i in (0, -1))
        loop = velocity = None
        if name in LOOPS:
            loop = max(np.linalg.norm(p[0] - p[-1]) for p in head.values()) * 1000
            # Phase 0 is a foot landing, so the legs change speed there as they do at every landing.
            body = [p for b, p in head.items() if not b.startswith(("calf", "foot", "ball"))]
            velocity = max(np.linalg.norm((p[SUBSTEPS] - p[0]) - (p[-1] - p[-1 - SUBSTEPS])) for p in body) * 1000
            typical = max(np.linalg.norm(np.diff(p[::SUBSTEPS], 2, axis=0), axis=1).max() for p in body) * 1000
            need(loop < LIMITS["loop_mm"], f"{name}: first and last pose differ by {loop:.2f} mm")
            need(velocity < typical * 1.6 + .5, f"{name}: seam changes velocity by {velocity:.1f} mm/frame, {typical:.1f} elsewhere")
        speeds = {}
        for bone, d in delta.items():
            parent = rig.parent[bone]
            local = transpose(delta[parent]) @ d if parent in delta else d
            step = log_rotation(transpose(local[:-SUBSTEPS]) @ local[SUBSTEPS:])
            speeds[bone] = np.degrees(np.linalg.norm(step, axis=1).max()) * FPS
        fastest = max(speeds, key=speeds.get)
        angles = {"knee": [], "elbow": []}
        for s in "lr":
            knee, u, v = bend(head, f"thigh_{s}", f"calf_{s}", f"foot_{s}")
            side = np.einsum("ti,ti->t", np.cross(u, v), delta["pelvis"][:, :, 0])
            need((side > -.02).all(), f"{name}: knee {s} bends backwards")
            elbow, _, _ = bend(head, f"upperarm_{s}", f"lowerarm_{s}", f"hand_{s}")
            angles["knee"].append(knee)
            angles["elbow"].append(elbow)
            need(elbow.max() < LIMITS["elbow_degrees"], f"{name}: elbow {s} folds to {elbow.max():.0f} degrees")
            for joint, values in (("knee", knee), ("elbow", elbow)):
                jerk = np.abs(np.diff(values[::SUBSTEPS], 2)).max()
                need(jerk < 30, f"{name}: {joint} {s} pops ({jerk:.0f} degrees change of step between frames)")
        low = ((lowest + shift[::SUBSTEPS, 2]).min() - rig.floor) * 1000 if len(lowest) else sole
        need(slide < LIMITS["slide_mm"], f"{name}: planted foot slides {slide:.1f} mm ({where})")
        need(sole > LIMITS["floor_mm"], f"{name}: sole goes {-sole:.1f} mm under the floor")
        need(low > LIMITS["floor_mm"], f"{name}: mesh goes {-low:.1f} mm under the floor (if the sole does not, check the shoe's skin weights)")
        def span(key):
            return f"{np.min(angles[key]):.0f}-{np.max(angles[key]):.0f}"
        dash = "-"
        print(f"{name:13}{dash if loop is None else format(loop, '.2f'):>9}{dash if velocity is None else format(velocity, '.1f'):>9}"
              f"{slide:9.1f}{sole:9.1f}{low:9.1f}{speeds[fastest]:10.0f} {fastest:12}{span('knee'):>9}{span('elbow'):>9}")
        targets = {"PowerOn": [("index", "r", BUTTON, .5)], "Typing": [("middle", s, KEYS[s], 1) for s in "lr"],
                   "SeatedIdle": [("index", "r", MOUSE_BUTTON, .5), ("middle", "l", KEYS["l"], .5)]}
        for finger, s, target, at in targets.get(name, []):
            i = round(at * (count - 1))
            tip = rig.fingertip({b: d[i:i + 1] for b, d in delta.items()}, {b: p[i:i + 1] for b, p in world.items()}, finger, s)[0]
            miss = np.linalg.norm(tip - target) * 1000
            print(f"{'':13}{finger} fingertip {s} is {miss:.1f} mm from its target at {at:.0%}")
            need(miss < LIMITS["contact_mm"], f"{name}: {finger} {s} misses by {miss:.1f} mm")
    for a, i, b, j in JOINS:
        if a in ends and b in ends:
            left, right = ends[a][i], ends[b][j]
            if (a in STUDIO_CLIPS) != (b in STUDIO_CLIPS):  # Idle is measured at the origin, the seat clips in the studio
                offset = right["pelvis"] - left["pelvis"]
                left = {k: v + offset * [1, 1, 0] for k, v in left.items()}
            gap = max(np.linalg.norm(left[k] - right[k]) for k in left) * 1000
            need(gap < LIMITS["join_mm"], f"{a}({i}) and {b}({j}) differ by {gap:.1f} mm")
    print("FAILED\n  " + "\n  ".join(failures) if failures else "All motion checks passed.")
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
