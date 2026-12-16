"""Retarget the active studio's six sampled clips to the anatomical rig."""
import json
import math

import bpy
from mathutils import Quaternion, Vector

from extra_motion import EXTRA_CLIPS, pivot, running, workstation

CLIPS = ("Idle", "Walk", "SitDown", "SeatedIdle", "PowerOn", "StandUp")
MAPPING = {"Pelvis": "Hips", "Chest": "Spine", "Head": "Head", **{
    part + "." + side: part + side
    for part in ("Arm", "Forearm", "Hand", "Thigh", "Shin", "Foot")
    for side in ("L", "R")
}}


def retarget(rig, motion, scene):
    clips = json.loads(motion.read_text())
    if set(clips) != set(CLIPS):
        raise ValueError("Expected all six studio clips.")
    bones = rig.pose.bones
    neutral = clips["Idle"]["poses"][0]
    rest = {b.name: b.bone.matrix_local.to_quaternion() for b in bones}
    animation = rig.animation_data_create()

    def update():
        bpy.context.view_layer.update()

    def orient(bone, model_rotation):
        parent = bone.parent
        basis = (parent.matrix.to_quaternion() @ rest[parent.name].inverted()) if parent else Quaternion()
        bone.rotation_quaternion = rest[bone.name].inverted() @ basis.inverted() @ model_rotation
        update()

    def aim(bone, direction):
        current = bone.matrix.to_quaternion()
        axis = current @ Vector((0, 1, 0))
        orient(bone, axis.rotation_difference(direction.normalized()) @ current)

    def solve(upper, lower, goal, pole):
        root = upper.head.copy()
        delta = goal - root
        axis = delta.normalized()
        a, b = upper.length, lower.length
        reach = min(a+b-.001, max(abs(a-b)+.001, delta.length))
        along = (a*a - b*b + reach*reach) / (2*reach)
        perpendicular = (pole - axis * axis.dot(pole)).normalized()
        bend = math.sqrt(max(0, a*a - along*along))
        knee = root + axis * along + perpendicular * bend
        aim(upper, knee-root)
        aim(lower, root + axis*reach - lower.head)

    for name in (*CLIPS, *EXTRA_CLIPS):
        source_name = {"Run": "Walk", "TurnLeft": "Idle", "TurnRight": "Idle",
                       "Typing": "SeatedIdle", "Mouse": "SeatedIdle"}.get(name, name)
        clip = clips[source_name]
        action = bpy.data.actions.new(name)
        animation.action = action
        for index, source in enumerate(clip["poses"]):
            progress = index / (len(clip["poses"]) - 1)
            frame = index
            for bone in bones:
                bone.rotation_mode = "QUATERNION"
                bone.rotation_quaternion = Quaternion()
                bone.location = (0, 0, 0)
            pelvis = bones["Pelvis"]
            movement = Vector(source["Hips"]["p"]) - Vector(neutral["Hips"]["p"])
            # Use the authored vertical motion, scaled for the shorter legs.
            # A small crouch at extended contacts leaves clearance in the IK solve.
            if name == "Walk":
                movement.z = .82 * movement.z - .008
            if name == "Run":
                movement.z = -.074 + .048 * math.sin(math.tau * progress)**2
            if name.startswith("Turn"):
                movement.z = -.018 * math.sin(math.pi * progress)**2
            pelvis.location = rest["Pelvis"].inverted() @ movement
            update()
            reach = math.sin(math.pi * progress) ** 2 if name == "PowerOn" else 0
            work = workstation(name, progress, "R")[1] if name in {"Typing", "Mouse"} else 0
            if work:
                chest = bones["Chest"]
                chest.location = rest["Chest"].inverted() @ Vector((.04*work, -.092*work, -.012*work))
                update()
            for target, original in MAPPING.items():
                rotation = Quaternion(source[original]["q"]) @ Quaternion(neutral[original]["q"]).inverted()
                if target == "Chest" and reach:
                    rotation = (Quaternion((0, 1, 0), -.32*reach)
                                @ Quaternion((1, 0, 0), .31*reach) @ rotation)
                if target == "Chest" and work:
                    rotation = Quaternion((1, 0, 0), .55*work) @ rotation
                if name == "Run":
                    phase = progress if target.endswith(".L") else (progress + .5) % 1
                    if target.startswith("Arm."):
                        rotation = Quaternion((1, 0, 0), .41*math.cos(math.tau*phase))
                    elif target.startswith("Forearm."):
                        rotation = Quaternion((1, 0, 0), -1.04+.20*math.cos(math.tau*phase))
                    elif target == "Chest":
                        rotation = Quaternion((1, 0, 0), .16) @ rotation
                orient(bones[target], rotation @ rest[target])
            if name != "Idle":
                seating = (progress if name == "SitDown" else 1-progress if name == "StandUp"
                           else 0 if name in {"Walk", "Run", "TurnLeft", "TurnRight"} else 1)
                for side in ("L", "R"):
                    ankle = bones["Foot."+side]
                    # Keep the approved stance width. Preserve authored sagittal
                    # travel and floor clearance from the source projection.
                    delta = Vector(source["Foot"+side]["p"]) - Vector(neutral["Foot"+side]["p"])
                    delta.x = 0
                    if seating:
                        # Match the studio's external seat translation. Keep the
                        # sole level across the legacy transition arc.
                        offset = max(-.49*seating, -.86 + .43*math.cos(1.49*seating)
                                     + .43*math.cos(.71*seating) + .015*math.sin(math.pi*seating))
                        delta.z = max(delta.z - .030 * seating, -offset + .002)
                    goal = ankle.bone.head_local + delta
                    rotation = Quaternion(source["Foot"+side]["q"]) @ Quaternion(neutral["Foot"+side]["q"]).inverted()
                    if name == "Run":
                        t = (progress + (.5 if side == "R" else 0)) % 1
                        forward, lift, pitch = running(t)
                        goal = ankle.bone.head_local + Vector((0, -forward, lift))
                        rotation = Quaternion((1, 0, 0), pitch)
                    elif name.startswith("Turn"):
                        goal, rotation = pivot(name, progress, side, ankle.bone.head_local)
                    solve(bones["Thigh."+side], bones["Shin."+side], goal, Vector((0, -1, 0)))
                    orient(ankle, rotation @ rest[ankle.name])
                if seating:
                    for side, sign in (("L", 1), ("R", -1)):
                        wrist = bones["Hand."+side]
                        arm, forearm = bones["Arm."+side], bones["Forearm."+side]
                        lap = Vector((sign*.174, -.292, 1.004))
                        target = wrist.head.lerp(lap, seating)
                        if side == "R" and reach:
                            target = target.lerp(Vector(source["HandR"]["p"]), reach)
                        if work:
                            goal, _ = workstation(name, progress, side)
                            target = target.lerp(goal, work)
                        solve(arm, forearm, target, Vector((sign*.5, .18, -1)))
                        direction = Vector((0, -1, -.34))
                        if side == "R" and reach:
                            direction = direction.lerp(Vector((-.34, -.8, -.49)), reach)
                        aim(wrist, (wrist.tail-wrist.head).normalized().lerp(direction, seating))
            for bone in bones:
                bone.keyframe_insert("rotation_quaternion", frame=frame, group=bone.name)
            pelvis.keyframe_insert("location", frame=frame, group=pelvis.name)
            if name in {"Typing", "Mouse"}:
                bones["Chest"].keyframe_insert("location", frame=frame, group="Chest")
        slot = animation.action_slot
        for curve in action.layers[0].strips[0].channelbag(slot).fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "LINEAR"
        animation.action = None
        track = animation.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, action)
        strip.action_slot = slot
        track.mute = True
