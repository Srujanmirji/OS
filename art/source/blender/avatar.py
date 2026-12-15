"""Original stylized studio avatar, authored without likeness references."""
import math

import bpy
from mathutils import Quaternion, Vector

from geometry import box, collection, ellipsoid, garment, material, move_to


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

    def tailor(name, joint, x, rings, surface):
        bind(garment(name, x, rings, surface, target), joint)

    tailor("Flight jacket", "Spine", 0, [
        (1.043, .155, .103, 0), (1.078, .174, .119, 0), (1.091, .185, .123, 0),
        (1.114, .177, .117, 0), (1.15, .177, .121, 0), (1.28, .207, .133, 0),
        (1.36, .221, .135, 0), (1.413, .236, .115, 0), (1.443, .194, .093, 0),
        (1.469, .096, .075, 0),
    ], coat)
    tailor("Denim hips", "Hips", 0, [
        (.891, .148, .078, 0), (.929, .196, .108, -.004),
        (.964, .194, .113, -.005), (1.019, .163, .101, 0),
    ], trousers)
    tailor("Ribbed waist", "Spine", 0, [(1.014, .158, .105, 0), (1.026, .169, .113, 0),
                                      (1.071, .172, .118, 0)], seams)
    tailor("Shoulder yoke", "Spine", 0, [(1.355, .222, .138, 0), (1.409, .239, .12, 0),
                                       (1.446, .199, .097, 0), (1.47, .097, .078, 0)], seams)
    tailor("Stand collar", "Spine", 0, [(1.443, .105, .087, 0), (1.478, .102, .088, 0),
                                      (1.496, .095, .082, 0)], coat)
    block("Locker loop", "Spine", (0, -.122, 1.393), (.021, .025, .052), thread, .004)
    block("Zipper", "Spine", (0, .123, 1.238), (.016, .027, .322), seams, .005)
    block("Zip pull", "Spine", (0, .143, 1.364), (.014, .008, .045), thread, .003)
    block("Chest label", "Spine", (-.096, .119, 1.329), (.061, .008, .021), shirt, .003)
    soft("Neck", "Head", (0, 0.012, 1.475), (0.111, 0.103, 0.15), skin)
    soft("Sculpted head", "Head", (0, 0.008, 1.609), (0.267, 0.242, 0.267), skin)
    soft("Hair crown", "Head", (0, -.018, 1.664), (.277, .254, .177), hair)
    tailor("Hair nape", "Head", 0, [
        (1.523, .076, .033, -.079), (1.55, .104, .053, -.074),
        (1.607, .129, .076, -.063), (1.66, .136, .089, -.051),
        (1.695, .113, .081, -.042),
    ], hair)
    for i in range(5):
        x = (i - 2) * .043
        lock = ellipsoid("Swept lock", (x, .073, 1.709 - .01 * abs(i - 2)),
                         (.092, .133, .076), hair, target)
        lock.rotation_euler = (.26, -.35, -.52)
        bind(lock, "Head")
    soft("Nose", "Head", (0, 0.131, 1.598), (0.034, 0.045, 0.049), skin)
    soft("Mouth line", "Head", (0, 0.12, 1.556), (0.041, 0.007, 0.012), hair)
    for side, sign in (("L", -1), ("R", 1)):
        soft("Ear " + side, "Head", (0.135 * sign, 0.008, 1.605), (0.038, 0.048, 0.069), skin)
        soft("Eye " + side, "Head", (0.050 * sign, 0.119, 1.628), (0.022, 0.015, 0.021), eyes)
        soft("Brow " + side, "Head", (0.051 * sign, 0.108, 1.65), (0.040, 0.013, 0.011), hair)
        arm, elbow = "Arm." + side, "Forearm." + side
        x = .255 * sign
        tailor("Jacket sleeve", arm, x, [
            (1.105, .05, .06, 0), (1.148, .069, .074, 0), (1.186, .074, .08, -.005),
            (1.21, .068, .075, 0), (1.316, .077, .087, 0), (1.374, .083, .092, 0),
            (1.418, .065, .071, 0), (1.437, .032, .042, 0),
        ], coat)
        tailor("Lower sleeve", elbow, x, [
            (.935, .048, .051, 0), (.968, .062, .067, 0), (1.003, .055, .061, .003),
            (1.087, .068, .073, 0), (1.137, .07, .073, 0), (1.166, .054, .056, 0),
        ], coat)
        tailor("Cuff", elbow, x, [(.901, .045, .049, 0), (.956, .054, .056, 0)], seams)
        soft("Hand " + side, "Hand." + side, (x, 0, .867), (.067, .089, .139), skin)
        soft("Thumb " + side, "Hand." + side, (x - sign * .022, .039, .876), (.032, .044, .065), skin)
        if side == "L":
            block("Utility pocket", arm, (-.325, 0, 1.293), (.025, .105, .122), seams, .012)
            block("Pocket tape", arm, (-.339, -.023, 1.295), (.005, .014, .086), thread, .002)
        leg = .11 * sign
        tailor("Jeans", "Thigh." + side, leg, [
            (.485, .061, .064, 0), (.526, .075, .087, .008), (.586, .074, .08, 0),
            (.78, .094, .099, 0), (.922, .099, .104, 0), (.975, .074, .081, 0),
        ], trousers)
        tailor("Tapered denim", "Shin." + side, leg, [
            (.084, .058, .059, 0), (.133, .061, .063, 0), (.146, .07, .067, 0),
            (.164, .06, .063, 0), (.36, .077, .085, -.01), (.49, .072, .074, 0),
            (.539, .07, .079, .005),
        ], trousers)
        block("Heel counter", "Foot." + side, (leg, -.067, .076), (.11, .021, .059), seams, .01)
        for row in range(3):
            block("Lace", "Foot." + side, (leg, .041 + row * .023, .119),
                  (.086, .008, .006), sole, .002)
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
