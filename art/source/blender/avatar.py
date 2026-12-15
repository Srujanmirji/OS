"""Original stylized studio avatar, authored without likeness references."""
import math

import bpy
from mathutils import Quaternion, Vector

from geometry import box, collection, ellipsoid, material, move_to


def build_avatar():
    target = collection("AVATAR")
    coat = material("Avatar teal flight jacket", (0.045, 0.155, 0.162), 0.82)
    seams = material("Avatar jacket ribbing", (0.022, 0.07, 0.075), 0.88)
    shirt = material("Avatar natural cotton", (0.49, 0.445, 0.365), 0.91)
    trousers = material("Avatar graphite denim", (0.037, 0.050, 0.071), 0.9)
    skin = material("Avatar warm clay", (0.46, 0.255, 0.155), 0.78)
    hair = material("Avatar dark brown hair", (0.041, 0.024, 0.020), 0.86)
    eyes = material("Avatar eye detail", (0.021, 0.016, 0.014), 0.78)
    sole = material("Avatar cream rubber soles", (0.61, 0.55, 0.44), 0.81)
    thread = material("Avatar amber jacket tab", (0.61, 0.21, 0.054), 0.73)

    rig_data = bpy.data.armatures.new("Studio avatar skeleton")
    rig = bpy.data.objects.new("StudioAvatar", rig_data)
    target.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    edit = rig_data.edit_bones

    def bone(name, head, tail, parent=None):
        result = edit.new(name)
        result.head = head
        result.tail = tail
        if parent:
            result.parent = edit[parent]

    bone("Hips", (0, 0, 0.95), (0, 0, 1.05))
    bone("Spine", (0, 0, 1.05), (0, 0, 1.43), "Hips")
    bone("Head", (0, 0, 1.47), (0, 0, 1.68), "Spine")
    for side, sign in (("L", -1), ("R", 1)):
        bone("Thigh." + side, (0.11 * sign, 0, 0.95), (0.11 * sign, 0, 0.52), "Hips")
        bone("Shin." + side, (0.11 * sign, 0, 0.52), (0.11 * sign, 0, 0.09), "Thigh." + side)
        bone("Foot." + side, (0.11 * sign, 0, 0.09), (0.11 * sign, 0.13, 0.055), "Shin." + side)
        bone("Arm." + side, (0.255 * sign, 0, 1.42), (0.255 * sign, 0, 1.14), "Spine")
        bone("Forearm." + side, (0.255 * sign, 0, 1.14), (0.255 * sign, 0, 0.91), "Arm." + side)
        bone("Hand." + side, (0.255 * sign, 0, 0.91), (0.255 * sign, 0, 0.84), "Forearm." + side)
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.select_set(False)

    parts = []

    def bind(obj, joint):
        group = obj.vertex_groups.new(name=joint)
        group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        parts.append(obj)

    def soft(name, joint, at, size, surface):
        bind(ellipsoid(name, at, size, surface, target), joint)

    def block(name, joint, at, size, surface, bevel=0.02):
        bind(box(name, at, size, surface, target, bevel), joint)

    block("Jacket", "Spine", (0, 0, 1.25), (0.42, 0.246, 0.424), coat, 0.062)
    block("Denim hips", "Hips", (0, 0, 0.959), (0.341, 0.204, 0.147), trousers, 0.045)
    block("Ribbed lower hem", "Spine", (0, 0, 1.06), (0.38, 0.224, 0.055), seams, 0.02)
    block("Cotton placket", "Spine", (0, 0.122, 1.283), (0.079, 0.012, 0.33), shirt, 0.005)
    block("Zipper edge", "Spine", (0.04, 0.13, 1.262), (0.011, 0.009, 0.343), seams, 0.003)
    block("Jacket pull tab", "Spine", (0.045, 0.137, 1.372), (0.016, 0.012, 0.032), thread, 0.004)
    soft("Collar", "Spine", (0, 0.004, 1.45), (0.226, 0.178, 0.080), seams)
    soft("Neck", "Head", (0, 0.012, 1.475), (0.111, 0.103, 0.15), skin)
    soft("Sculpted head", "Head", (0, 0.008, 1.609), (0.267, 0.242, 0.267), skin)
    soft("Hair crown", "Head", (0, -0.031, 1.68), (0.278, 0.234, 0.145), hair)
    soft("Hair nape", "Head", (0, -0.061, 1.593), (0.261, 0.149, 0.155), hair)
    soft("Side swept fringe", "Head", (0.054, 0.078, 1.701), (0.176, 0.104, 0.053), hair)
    soft("Nose", "Head", (0, 0.131, 1.598), (0.034, 0.045, 0.049), skin)
    soft("Mouth line", "Head", (0, 0.12, 1.556), (0.041, 0.007, 0.012), hair)
    for side, sign in (("L", -1), ("R", 1)):
        soft("Ear " + side, "Head", (0.135 * sign, 0.008, 1.605), (0.038, 0.048, 0.069), skin)
        soft("Eye " + side, "Head", (0.050 * sign, 0.119, 1.628), (0.022, 0.015, 0.021), eyes)
        soft("Brow " + side, "Head", (0.051 * sign, 0.108, 1.65), (0.040, 0.013, 0.011), hair)
        soft("Jacket shoulder " + side, "Arm." + side, (0.25 * sign, 0, 1.375), (0.157, 0.166, 0.184), coat)
        block("Upper sleeve " + side, "Arm." + side, (0.255 * sign, 0, 1.283), (0.132, 0.139, 0.278), coat, 0.04)
        block("Lower sleeve " + side, "Forearm." + side, (0.255 * sign, 0, 1.032), (0.117, 0.118, 0.256), coat, 0.032)
        block("Cuff " + side, "Forearm." + side, (0.255 * sign, 0, 0.929), (0.104, 0.106, 0.063), seams, 0.021)
        soft("Hand " + side, "Hand." + side, (0.255 * sign, 0, 0.881), (0.081, 0.091, 0.117), skin)
        block("Upper denim " + side, "Thigh." + side, (0.11 * sign, 0, 0.739), (0.169, 0.176, 0.453), trousers, 0.045)
        block("Lower denim " + side, "Shin." + side, (0.11 * sign, 0, 0.31), (0.145, 0.154, 0.451), trousers, 0.04)
        block("Sneaker " + side, "Foot." + side, (0.11 * sign, 0.046, 0.069), (0.144, 0.239, 0.1), shirt, 0.035)
        block("Sole " + side, "Foot." + side, (0.11 * sign, 0.046, 0.02), (0.155, 0.249, 0.036), sole, 0.014)

    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    mesh = bpy.context.object
    mesh.name = "Avatar_Mesh"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mesh.parent = rig
    deform = mesh.modifiers.new("Avatar skin", "ARMATURE")
    deform.object = rig

    animate(rig)
    return rig, mesh


def animate(rig):
    pose = rig.pose.bones
    for joint in pose:
        joint.rotation_mode = "QUATERNION"

    def rotation(joint, axis, angle):
        rest = joint.bone.matrix_local.to_quaternion()
        return rest.inverted() @ Quaternion(axis, angle) @ rest

    def pose_frame(frame, angles, reach=0.0):
        for joint in pose:
            joint.rotation_quaternion = rotation(joint, (1, 0, 0), angles.get(joint.name, 0.0))
        if reach:
            shoulder = pose["Arm.R"]
            aim = Vector((0.30, 0.43, 0.095)).normalized()
            base = Vector((0, 0, -1))
            model_rotation = base.rotation_difference(base.lerp(aim, reach).normalized())
            rest = shoulder.bone.matrix_local.to_quaternion()
            shoulder.rotation_quaternion = rest.inverted() @ model_rotation @ rest
        for joint in pose:
            joint.keyframe_insert("rotation_quaternion", frame=frame, group=joint.name)

    def gait(value):
        return {
            "Thigh.L": value, "Thigh.R": -value,
            "Shin.L": -max(0.0, -value) * 0.84, "Shin.R": -max(0.0, value) * 0.84,
            "Arm.L": -value * 0.65, "Arm.R": value * 0.65, "Spine": -0.045,
        }

    def seated(amount):
        return {
            "Thigh.L": 1.49 * amount, "Thigh.R": 1.49 * amount,
            "Shin.L": -0.78 * amount, "Shin.R": -0.78 * amount,
            "Foot.L": -0.71 * amount, "Foot.R": -0.71 * amount,
            "Spine": -0.09 * amount, "Arm.L": -0.15 * amount, "Arm.R": -0.15 * amount,
        }

    clips = {
        "Idle": [(1, {}, 0), (31, {"Spine": -0.018, "Head": 0.022}, 0), (61, {}, 0)],
        "Walk": [(1 + i * 4, gait(math.sin(i * math.pi / 4) * 0.59), 0) for i in range(9)],
        "SitDown": [(1, {}, 0), (28, seated(1), 0)],
        "SeatedIdle": [(1, seated(1), 0), (31, {**seated(1), "Head": -0.028}, 0), (61, seated(1), 0)],
        "PowerOn": [(1, seated(1), 0), (12, seated(1), 1), (24, seated(1), 0)],
        "StandUp": [(1, seated(1), 0), (24, {}, 0)],
    }
    data = rig.animation_data_create()
    for name, keys in clips.items():
        action = bpy.data.actions.new(name)
        data.action = action
        for frame, angles, reach in keys:
            pose_frame(frame, angles, reach)
        slot = data.action_slot
        if name in {"SitDown", "StandUp"}:
            channels = action.layers[0].strips[0].channelbag(slot)
            for curve in channels.fcurves:
                for key in curve.keyframe_points:
                    key.interpolation = "LINEAR"
        data.action = None
        track = data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 1, action)
        strip.action_slot = slot
        track.mute = False

    bpy.context.scene.frame_set(1)
