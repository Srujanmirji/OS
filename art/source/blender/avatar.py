"""Studio avatar: black S/OS hoodie, cargo pants, orange accents. Follows the owner's approved
concept turnaround as a reference only; every mesh is authored here and no sneaker brand marks are used."""
import math

import bpy
from mathutils import Quaternion, Vector

from geometry import box, collection, ellipsoid, garment, lettering, material, torus

ORANGE = (0.80, 0.27, 0.035)
# (height, half width, half depth, depth offset) for the hoodie body; logos are projected onto it.
HOODIE = [
    (.935, .2, .12, 0), (.98, .203, .122, 0), (1.05, .19, .12, .004),
    (1.15, .185, .118, .004), (1.26, .195, .124, 0), (1.35, .21, .128, 0),
    (1.405, .22, .115, 0), (1.44, .17, .095, 0), (1.468, .11, .08, 0),
]
HEAD_Z = 1.595
# Hair cap: centre and half extents. Strands are laid along its surface.
CAP = (Vector((0, -.022, 1.625)), (.1025, .118, .1))
FINE = (32, 20)
SMOOTH = (20, 12)
SMALL = (12, 8)


def ring_at(rings, z):
    """Half width and depth of the loft at height z."""
    z = min(max(z, rings[0][0]), rings[-1][0])
    for (z0, w0, d0, _), (z1, w1, d1, _) in zip(rings, rings[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return w0 + (w1 - w0) * t, d0 + (d1 - d0) * t
    return rings[-1][1], rings[-1][2]


def emboss(obj, rotation, center, front, shear=0.0):
    """Place flat lettering and drape it over the hoodie surface."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.rotation_euler = rotation
    obj.location = center
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    vertices = obj.data.vertices
    low = min(v.co.y for v in vertices)
    high = max(v.co.y for v in vertices)
    for v in vertices:
        v.co.x += (v.co.z - center[2]) * shear
        width, depth = ring_at(HOODIE, v.co.z)
        skin = depth * math.sqrt(max(0.0, 1 - (v.co.x / width) ** 2)) + 0.0015
        v.co.y = skin + (v.co.y - low) if front else -(skin + (high - v.co.y))


def cap_point(x, alpha, lift=0.0):
    """Point and back-sweeping tangent on the hair cap's sagittal arc at lateral offset x."""
    center, (a, b, c) = CAP
    k = math.sqrt(max(0.05, 1 - (x / a) ** 2))
    point = center + Vector((x, b * k * math.cos(alpha), c * k * math.sin(alpha)))
    tangent = Vector((-.25 * x / a, -b * math.sin(alpha), c * math.cos(alpha) + lift)).normalized()
    normal = Vector((x / a ** 2, (point.y - center.y) / b ** 2, (point.z - center.z) / c ** 2)).normalized()
    return point, tangent, normal


def build_avatar():
    target = collection("AVATAR")
    hoodie = material("Avatar black hoodie", (0.030, 0.027, 0.026), 0.88)
    rib = material("Avatar hoodie rib", (0.048, 0.043, 0.040), 0.9)
    cargo = material("Avatar black cargo", (0.040, 0.039, 0.040), 0.9)
    accent = material("Avatar orange accent", ORANGE, 0.6)
    glow = material("Avatar headphone glow", (0.9, 0.2, 0.02), 0.4, emission=1.4)
    gear = material("Avatar dark gear", (0.012, 0.011, 0.012), 0.5, 0.2)
    white = material("Avatar white", (0.74, 0.72, 0.68), 0.72)
    grey = material("Avatar sneaker grey", (0.34, 0.33, 0.33), 0.8)
    skin = material("Avatar warm clay", (0.47, 0.27, 0.165), 0.62)
    lip = material("Avatar lip", (0.36, 0.165, 0.12), 0.55)
    stubble = material("Avatar stubble", (0.24, 0.135, 0.095), 0.9)
    hair = material("Avatar black hair", (0.018, 0.012, 0.011), 0.62)
    iris = material("Avatar iris", (0.10, 0.052, 0.025), 0.25)
    eyes = material("Avatar eye detail", (0.012, 0.009, 0.008), 0.3)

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

    def soft(name, joint, at, size, surface, detail=(16, 10), rotation=None):
        obj = ellipsoid(name, at, size, surface, target, detail=detail)
        if rotation:
            obj.rotation_euler = rotation
        bind(obj, joint)

    def block(name, joint, at, size, surface, bevel=0.02):
        bind(box(name, at, size, surface, target, bevel), joint)

    def tailor(name, joint, x, rings, surface):
        bind(garment(name, x, rings, surface, target), joint)

    # --- Torso: hoodie, ribbed hem, kangaroo pocket, draped hood, drawstrings, fabric folds.
    # parts[0] must keep an identity transform.
    tailor("Hoodie", "Spine", 0, HOODIE, hoodie)
    tailor("Cargo hips", "Hips", 0, [
        (.891, .148, .078, 0), (.929, .194, .108, -.004),
        (.964, .192, .113, -.005), (1.019, .163, .101, 0),
    ], cargo)
    tailor("Hem rib", "Spine", 0, [(.925, .205, .124, .002), (.94, .209, .126, .002), (.985, .207, .125, .002)], rib)
    tailor("Hood collar", "Spine", 0, [
        (1.43, .13, .1, -.006), (1.47, .115, .094, -.012),
        (1.5, .07, .062, -.012), (1.51, .062, .056, -.012),
    ], hoodie)
    tailor("Hood", "Spine", 0, [
        (1.30, .13, .025, -.142), (1.36, .165, .042, -.13), (1.43, .17, .062, -.105),
        (1.49, .13, .068, -.08), (1.53, .07, .048, -.062),
    ], hoodie)
    block("Kangaroo pocket", "Spine", (0, .133, 1.08), (.2, .026, .1), hoodie, .012)
    for sign in (-1, 1):
        block("Drawstring", "Spine", (.038 * sign, .132, 1.345), (.009, .011, .16), accent, .004)
        block("Drawstring tip", "Spine", (.038 * sign, .134, 1.262), (.013, .015, .024), gear, .004)
        # Soft folds where the hoodie gathers above the hem and under the arms.
        soft("Waist fold", "Spine", (.1 * sign, .1, 1.02), (.12, .02, .022), hoodie, SMALL, (0, 0, .5 * sign))
        soft("Side fold", "Spine", (.175 * sign, .04, 1.22), (.02, .09, .018), hoodie, SMALL, (.3, 0, 0))

    # --- Logos: white "S/" and orange "OS" over the left chest, italic "/S" between the shoulder blades.
    chest = (math.pi / 2, 0, math.pi)  # faces +Y, reads left to right from the front
    for text, x, surface in (("S/", -.074, white), ("OS", -.11, accent)):
        glyphs = lettering("Chest " + text, text, .034, .004, surface, target)
        emboss(glyphs, chest, (x, 0, 1.30), True)
        bind(glyphs, "Spine")
    slash = lettering("Back logo", "/S", .11, .004, accent, target)
    emboss(slash, (math.pi / 2, 0, 0), (0, 0, 1.2), False, shear=.28)
    bind(slash, "Spine")

    # --- Head: adult proportions, jaw, cheekbones and a short stubble shell.
    soft("Neck", "Head", (0, 0.01, 1.462), (0.094, 0.098, 0.14), skin, SMOOTH)
    soft("Sculpted head", "Head", (0, 0.008, HEAD_Z), (0.19, 0.215, 0.25), skin, FINE)
    soft("Jaw", "Head", (0, .022, 1.522), (.158, .15, .1), skin, SMOOTH)
    soft("Chin", "Head", (0, .078, 1.49), (.072, .062, .056), skin, SMOOTH)
    soft("Stubble", "Head", (0, .024, 1.519), (.166, .157, .096), stubble, SMOOTH)
    soft("Chin stubble", "Head", (0, .08, 1.488), (.076, .066, .056), stubble, SMOOTH)
    soft("Moustache", "Head", (0, .106, 1.548), (.05, .014, .011), stubble, SMALL)
    for sign in (-1, 1):
        soft("Cheekbone", "Head", (.05 * sign, .078, 1.578), (.05, .04, .038), skin, SMALL)
        soft("Brow ridge", "Head", (.035 * sign, .098, 1.625), (.05, .022, .02), skin, SMALL)

    # Nose: bridge, rounded tip and nostril wings.
    soft("Nose bridge", "Head", (0, .106, 1.592), (.02, .03, .05), skin, SMALL)
    soft("Nose tip", "Head", (0, .119, 1.566), (.028, .028, .026), skin, SMALL)
    for sign in (-1, 1):
        soft("Nostril wing", "Head", (.014 * sign, .108, 1.559), (.016, .02, .018), skin, SMALL)

    # Mouth: closed, slight smile.
    soft("Upper lip", "Head", (0, .105, 1.536), (.042, .014, .009), lip, SMALL)
    soft("Lower lip", "Head", (0, .101, 1.526), (.036, .014, .01), lip, SMALL)
    soft("Lip line", "Head", (0, .1085, 1.5315), (.04, .004, .003), eyes, SMALL)
    for sign in (-1, 1):
        soft("Smile corner", "Head", (.021 * sign, .099, 1.534), (.008, .006, .005), eyes, SMALL)

    # Eyes: eyeball, iris, pupil, catch light, lids and brows.
    for side, sign in (("L", -1), ("R", 1)):
        x = .034 * sign
        soft("Eye white " + side, "Head", (x, .094, 1.607), (.028, .028, .026), white, SMOOTH)
        soft("Iris " + side, "Head", (x, .107, 1.607), (.015, .004, .015), iris, SMALL)
        soft("Pupil " + side, "Head", (x, .1085, 1.607), (.007, .003, .007), eyes, SMALL)
        soft("Catch light " + side, "Head", (x + .003, .1095, 1.61), (.003, .002, .003), white, SMALL)
        soft("Upper lid " + side, "Head", (x, .1, 1.6175), (.033, .018, .011), skin, SMALL)
        soft("Lower lid " + side, "Head", (x, .099, 1.597), (.03, .014, .007), skin, SMALL)
        soft("Brow " + side, "Head", (x + .004 * sign, .104, 1.632), (.038, .009, .007), hair, SMALL,
             (0, -.18 * sign, 0))
        soft("Ear " + side, "Head", (.097 * sign, 0, 1.596), (.014, .032, .056), skin, SMALL)
        soft("Ear rim " + side, "Head", (.103 * sign, -.004, 1.6), (.008, .028, .05), skin, SMALL)
        soft("Sideburn " + side, "Head", (.092 * sign, .03, 1.585), (.012, .022, .05), hair, SMALL)

    # --- Hair: cap plus layered strands that sweep up and back, with a lifted front.
    soft("Hair cap", "Head", tuple(CAP[0]), tuple(2 * v for v in CAP[1]), hair, FINE)
    for row, (alpha, length, lift) in enumerate(((.42, .13, .9), (.78, .13, .35), (1.15, .12, 0),
                                                  (1.55, .12, 0), (1.95, .11, -.2))):
        count = 7 if row < 3 else 6
        for i in range(count):
            x = (i - (count - 1) / 2) * .03 + (.008 if row % 2 else 0)
            point, tangent, normal = cap_point(x, alpha, lift)
            center = point + normal * .006 + tangent * length * .3
            strand = ellipsoid("Hair strand", tuple(center), (.036, length, .03), hair, target, detail=SMALL)
            strand.rotation_euler = tangent.to_track_quat("Y", "Z").to_euler()
            bind(strand, "Head")
    for sign in (-1, 1):
        for i in range(3):
            soft("Side strand", "Head", (.097 * sign, -.02 - i * .03, 1.64 - i * .004), (.016, .05, .04),
                 hair, SMALL, (.25, 0, 0))

    # --- Headphones resting on the collar: open band behind the neck, two cups with orange light rings.
    band = torus("Headband", (0, -.005, 1.455), .118, .011, gear, target, scale=(1, .9, 1), cut=.05)
    bind(band, "Spine")
    for sign in (-1, 1):
        soft("Ear cup", "Spine", (.092 * sign, .076, 1.43), (.068, .095, .078), gear, SMOOTH)
        soft("Ear cushion", "Spine", (.092 * sign, .052, 1.43), (.06, .03, .07), gear, SMALL)
        ring = torus("Light ring", (.092 * sign, .118, 1.43), .025, .005, glow,
                     target, rotation=(math.pi / 2, 0, 0))
        bind(ring, "Spine")

    # --- Arms: fitted sleeves bunched at the forearm, ribbed cuffs, hands with fingers.
    for side, sign in (("L", -1), ("R", 1)):
        arm, elbow, wrist = "Arm." + side, "Forearm." + side, "Hand." + side
        x = .255 * sign
        tailor("Hoodie sleeve", arm, x, [
            (1.105, .046, .054, 0), (1.148, .058, .064, 0), (1.186, .062, .068, -.004),
            (1.21, .058, .064, 0), (1.316, .064, .074, 0), (1.374, .07, .08, 0),
            (1.418, .058, .064, 0), (1.437, .032, .042, 0),
        ], hoodie)
        tailor("Lower sleeve", elbow, x, [
            (1.02, .062, .064, 0), (1.035, .07, .072, 0), (1.05, .062, .064, 0),
            (1.065, .071, .073, 0), (1.08, .063, .065, 0), (1.1, .07, .072, 0),
            (1.137, .066, .07, 0), (1.166, .054, .056, 0),
        ], hoodie)
        soft("Elbow crease", elbow, (x, .052, 1.13), (.05, .012, .014), hoodie, SMALL, (0, 0, .3 * sign))
        tailor("Cuff", elbow, x, [(.975, .047, .049, 0), (.995, .054, .056, 0), (1.03, .052, .054, 0)], rib)
        tailor("Forearm", elbow, x, [
            (.895, .032, .036, 0), (.93, .036, .04, 0), (.98, .04, .043, 0), (1.03, .044, .047, 0),
        ], skin)
        soft("Wrist", wrist, (x, .002, .902), (.05, .062, .03), skin, SMALL)
        soft("Palm " + side, wrist, (x, .004, .868), (.034, .088, .085), skin, SMOOTH)
        for offset, length in ((.026, .074), (.009, .084), (-.009, .079), (-.025, .064)):
            soft("Finger", wrist, (x, offset + .006, .826 - length / 2), (.019, .018, length), skin, SMALL,
                 (.2, 0, 0))
        soft("Thumb " + side, wrist, (x - sign * .01, .045, .852), (.022, .026, .062), skin, SMALL, (.35, 0, 0))
        if side == "L":
            tailor("Watch strap", elbow, x, [(.912, .04, .042, 0), (.946, .043, .045, 0)], gear)
            block("Watch face", elbow, (x - .04, 0, .93), (.014, .038, .038), gear, .005)
            block("Sleeve patch", arm, (-.326, 0, 1.3), (.012, .032, .048), gear, .004)
            block("Sleeve patch line", arm, (-.333, 0, 1.3), (.004, .006, .048), accent, .001)

        # --- Legs: cargo pants with thigh pockets and knee creases, high-top sneakers in original colours.
        leg = .11 * sign
        tailor("Cargo thigh", "Thigh." + side, leg, [
            (.485, .062, .066, 0), (.526, .074, .086, .008), (.586, .076, .081, 0),
            (.78, .094, .099, 0), (.922, .1, .104, 0), (.975, .076, .082, 0),
        ], cargo)
        block("Cargo pocket", "Thigh." + side, (leg + sign * .099, .01, .72), (.03, .11, .165), cargo, .012)
        block("Pocket flap", "Thigh." + side, (leg + sign * .101, .01, .8), (.032, .115, .038), cargo, .01)
        soft("Knee crease", "Thigh." + side, (leg, .072, .56), (.07, .014, .016), cargo, SMALL)
        tailor("Tapered cargo", "Shin." + side, leg, [
            (.15, .064, .066, 0), (.17, .068, .07, 0), (.2, .065, .067, 0), (.34, .074, .078, -.005),
            (.49, .07, .072, 0), (.539, .068, .077, .005),
        ], cargo)
        tailor("Sneaker collar", "Shin." + side, leg, [
            (.088, .052, .066, .012), (.12, .055, .068, .008), (.17, .056, .066, .004),
        ], white)
        block("Tongue", "Shin." + side, (leg, .072, .145), (.05, .016, .05), grey, .008)
        block("Heel tab", "Foot." + side, (leg, -.083, .095), (.1, .022, .07), accent, .01)
        for row in range(4):
            block("Lace", "Foot." + side, (leg, .03 + row * .022, .118 - row * .006), (.07, .008, .006), white, .002)
        block("Sneaker " + side, "Foot." + side, (leg, .046, .069), (.13, .24, .1), white, .035)
        soft("Toe cap " + side, "Foot." + side, (leg, .105, .077), (.125, .1, .075), grey, SMOOTH)
        for edge in (-1, 1):
            block("Shoe side panel", "Foot." + side, (leg + edge * .066, .02, .095), (.008, .11, .05), accent, .003)
        block("Midsole stripe", "Foot." + side, (leg, .046, .038), (.158, .254, .007), accent, .002)
        block("Sole " + side, "Foot." + side, (leg, .046, .02), (.155, .249, .036), white, .014)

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
        # Blender's local hip Y is vertical. Key every action to clear the walk offset.
        pose["Hips"].location = (0, -angles.get("drop", 0), 0)
        pose["Hips"].keyframe_insert("location", frame=frame, group="Hips")
        twist = angles.get("twist", 0)
        for name, factor in (("Spine", 1), ("Head", -.76)):
            joint = pose[name]
            joint.rotation_quaternion = rotation(joint, (0, 0, 1), twist * factor) @ joint.rotation_quaternion
        if reach:
            shoulder = pose["Arm.R"]
            aim = Vector((0.30, 0.43, 0.095)).normalized()
            base = Vector((0, 0, -1))
            model_rotation = base.rotation_difference(base.lerp(aim, reach).normalized())
            rest = shoulder.bone.matrix_local.to_quaternion()
            shoulder.rotation_quaternion = rest.inverted() @ model_rotation @ rest
        for joint in pose:
            joint.keyframe_insert("rotation_quaternion", frame=frame, group=joint.name)

    def gait(cycle):
        # Ankle targets are in metres relative to the moving hip. During
        # support the foot travels backward exactly one step in model space.
        phase = math.tau * cycle
        drop = .066 - .043 * math.sin(phase) ** 2
        swing = math.cos(phase)
        angles = {"drop": drop, "twist": .086 * swing, "Spine": -.061, "Head": .046}
        for side, offset in (("L", 0), ("R", .5)):
            t = (cycle + offset) % 1
            if t < .5:
                forward = .3125 - 1.25 * t
                lift = 0
                pitch = 0
            else:
                progress = (t - .5) * 2
                forward = -.3125 * math.cos(math.pi * progress)
                lift = .097 * math.sin(math.pi * progress) ** 2
                pitch = -.23 * math.sin(math.tau * progress) * math.sin(math.pi * progress)

            # Two equal 43 cm segments. Compensate ankle pitch for the knee bend.
            down = .86 - drop - lift
            bend = math.acos(min(1, math.hypot(forward, down) / .86))
            thigh = math.atan2(forward, down) + bend
            angles["Thigh." + side] = thigh
            angles["Shin." + side] = -2 * bend
            angles["Foot." + side] = pitch - thigh + 2 * bend
            arm = math.cos(math.tau * t)
            angles["Arm." + side] = -.25 * arm - .04
            angles["Forearm." + side] = .17 - .07 * arm
        return angles

    def seated(amount):
        return {
            "Thigh.L": 1.49 * amount, "Thigh.R": 1.49 * amount,
            "Shin.L": -0.78 * amount, "Shin.R": -0.78 * amount,
            "Foot.L": -0.71 * amount, "Foot.R": -0.71 * amount,
            "Spine": -0.09 * amount, "Arm.L": -0.15 * amount, "Arm.R": -0.15 * amount,
        }

    clips = {
        "Idle": [(1, {}, 0), (31, {"Spine": -0.018, "Head": 0.022}, 0), (61, {}, 0)],
        "Walk": [(1 + i, gait(i / 32), 0) for i in range(33)],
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
        strip = track.strips.new(name, 0 if name == "Walk" else 1, action)
        strip.action_slot = slot
        track.mute = False

    bpy.context.scene.frame_set(1)
