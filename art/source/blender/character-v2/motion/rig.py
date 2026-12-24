"""Target armature: rest measurements, whole-body solve and baking. Works on any UE-named rig facing -Y."""
import bpy
import numpy as np
from bpy_extras.anim_utils import action_ensure_channelbag_for_slot

from rigmath import SIDES, apply, exp_rotation, frame, matrix_quat, rotate, transpose, unit

FINGERS = ("index", "middle", "ring", "pinky")
# Degrees each finger leans towards its neighbours: gathered, so they touch, when the hand hangs, spread when it works.
SPLAY = {"index": (8, -2), "middle": (2.5, 0), "ring": (-2.5, 1.5), "pinky": (-17, 3.5)}
FPS = 30
# The thumb at rest in a hanging and in a working hand: degrees turned towards the index finger at each joint, and tipped below the palm (negative is above).
THUMB_TUCK = np.array([[40, 16], [53, 32], [63, 48]])
THUMB_BEND = np.array([[.75, .5], [1, 1], [1.25, 1.5]])
THUMB_DROP = (-8, 28)
HAND_ROOM = .070  # wrist centre to thigh
MAX_EXTENSION = .9965  # leaves about ten degrees at the straightest knee
REQUIRED = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [
    f"{b}_{s}" for s in SIDES for b in ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot", "ball")]


class Rig:
    def __init__(self, obj):
        self.obj = obj
        bones = obj.data.bones
        missing = [b for b in REQUIRED if b not in bones]
        if missing:
            raise ValueError(f"Target rig lacks {missing}")
        scale = np.array(obj.matrix_world.to_scale())
        turn = np.array(obj.matrix_world.to_3x3()) / scale
        if np.ptp(scale) > 1e-4 or not np.allclose(turn, np.eye(3), atol=1e-4):
            raise ValueError("Apply the armature's rotation and use a uniform scale before baking.")
        self.scale = scale[0]
        self.order = [b.name for b in bones]  # Blender lists parents before children
        self.parent = {b.name: b.parent.name if b.parent else None for b in bones}
        self.rest = {b.name: np.array(b.matrix_local.to_3x3()) for b in bones}
        self.head = {b.name: np.array(b.head_local) * self.scale for b in bones}
        self.tail = {b.name: np.array(b.tail_local) * self.scale for b in bones}
        h = self.head
        self.hip = (h["thigh_l"] + h["thigh_r"]) / 2
        self.leg = np.linalg.norm(h["thigh_l"] - h["calf_l"]) + np.linalg.norm(h["calf_l"] - h["foot_l"])
        self.arm = np.linalg.norm(h["upperarm_l"] - h["lowerarm_l"]) + np.linalg.norm(h["lowerarm_l"] - h["hand_l"])
        self._soles()
        self._limb_frames()
        self.open_arms = self._arm_clearance()

    def _arm_clearance(self):
        """Extra degrees of shoulder abduction that hang a relaxed hand just outside the clothed thigh."""
        widest = 0.
        for obj in bpy.data.objects:
            if obj.type != "MESH" or obj.find_armature() != self.obj or "thigh_l" not in obj.vertex_groups:
                continue
            group = obj.vertex_groups["thigh_l"].index
            to_rig = self.obj.matrix_world.inverted() @ obj.matrix_world
            side = [(to_rig @ v.co).x * self.scale for v in obj.data.vertices
                    if any(g.group == group and g.weight > .6 for g in v.groups)]
            widest = max(widest, *side, 0.)
        # Shoulders ride about a centimetre in when they hang; 9.5 degrees is the clips' usual abduction.
        wrist = self.head["upperarm_l"][0] - .01 + self.arm * np.sin(np.radians(9.5)) * .8
        return float(np.degrees(np.clip((widest + HAND_ROOM - wrist) / self.arm, 0, .16)))

    def _soles(self):
        """Heel and toe points at rest, measured from skinned meshes when there are any."""
        self.heel, self.toe = {}, {}
        points = []
        for obj in bpy.data.objects:
            if obj.type == "MESH" and obj.find_armature() == self.obj:
                to_rig = np.array(self.obj.matrix_world.inverted() @ obj.matrix_world)
                co = np.empty(len(obj.data.vertices) * 3)
                obj.data.vertices.foreach_get("co", co)
                points.append((co.reshape(-1, 3) @ to_rig[:3, :3].T + to_rig[:3, 3]) * self.scale)
        cloud = np.concatenate(points) if points else np.empty((0, 3))
        self.floor = cloud[:, 2].min() if len(cloud) else 0.
        for s, sign in SIDES.items():
            ankle, ball = self.head[f"foot_{s}"], self.head[f"ball_{s}"]
            near = cloud[(np.abs(cloud[:, 0] - ankle[0]) < .09) & (cloud[:, 2] < self.floor + .012)] if len(cloud) else cloud
            back, front = (near[:, 1].max(), near[:, 1].min()) if len(near) else (ankle[1] + .045, ball[1] - .08)
            self.heel[s] = np.array([ankle[0], back - .006, self.floor])
            self.toe[s] = np.array([ball[0], front + .012, self.floor])

    def _limb_frames(self):
        """Rotation taking each target rest bone into a canonical T-pose, palms down."""
        h, self.align = self.head, {}
        for s, sign in SIDES.items():
            out, forward = np.array([sign, 0, 0.]), np.array([0, -1, 0.])
            upper = unit(h[f"lowerarm_{s}"] - h[f"upperarm_{s}"])
            fore = unit(h[f"hand_{s}"] - h[f"lowerarm_{s}"])
            bent = np.dot(upper, fore) < np.cos(np.radians(8))
            hinge = np.cross(upper, fore if bent else forward)
            canonical = frame(out, np.cross(out, forward))
            self.align[f"upperarm_{s}"] = canonical @ frame(upper, hinge).T
            self.align[f"lowerarm_{s}"] = canonical @ frame(fore, hinge).T
            across = h[f"index_01_{s}"] - h[f"pinky_01_{s}"]
            palm = frame(out, forward)
            self.align[f"hand_{s}"] = palm @ frame(h[f"middle_01_{s}"] - h[f"hand_{s}"], across).T
            for finger in FINGERS:
                for joint in range(1, 4):
                    name = f"{finger}_{joint:02}_{s}"
                    nxt = f"{finger}_{joint + 1:02}_{s}" if joint < 3 else f"{finger}_04_leaf_{s}"
                    end = h[nxt] if nxt in h else self.tail[name]
                    self.align[name] = palm @ frame(end - h[name], across).T
            lateral = np.array([1., 0, 0])
            for bone, child in ((f"thigh_{s}", f"calf_{s}"), (f"calf_{s}", f"foot_{s}")):
                self.align[bone] = frame((0, 0, -1), lateral) @ frame(h[child] - h[bone], lateral).T

    # -- whole-body solve ------------------------------------------------------------------------
    def solve(self, pose):
        """World rotation deltas per bone and the pelvis position, for arrays of n frames."""
        d = {"pelvis": exp_rotation(np.radians(pose["pelvis"]))}
        for bone, weight in (("spine_01", .35), ("spine_02", .7), ("spine_03", 1)):
            d[bone] = exp_rotation(np.radians(pose["pelvis"] * (1 - weight) + pose["chest"] * weight))
        d["neck_01"] = exp_rotation(np.radians(pose["chest"] * .5 + pose["head"] * .5))
        d["head"] = exp_rotation(np.radians(pose["head"]))
        pelvis = pose["hip"] - apply(d["pelvis"], self.hip - self.head["pelvis"])
        for s in SIDES:
            d[f"clavicle_{s}"] = d["spine_03"] @ exp_rotation(np.radians(pose[f"clavicle_{s}"]))
        joints = self.positions(d, pelvis)
        for s, sign in SIDES.items():
            self._leg(d, joints, pose, s)
            self._arm(d, joints, pose, s, sign)
        return d, pelvis

    def positions(self, d, pelvis):
        """Joint positions; bones without a delta follow their parent."""
        joints, turn = {}, {}
        n = len(pelvis)
        for bone in self.order:
            parent = self.parent[bone]
            turn[bone] = d.get(bone, turn[parent] if parent else np.tile(np.eye(3), (n, 1, 1)))
            if bone == "pelvis":
                joints[bone] = pelvis
            elif parent:
                joints[bone] = joints[parent] + apply(turn[parent], self.head[bone] - self.head[parent])
            else:
                joints[bone] = np.tile(self.head[bone], (n, 1))
        return joints

    def _leg(self, d, joints, pose, s):
        hip, ankle = joints[f"thigh_{s}"], pose[f"ankle_{s}"]
        a = np.linalg.norm(self.head[f"calf_{s}"] - self.head[f"thigh_{s}"])
        b = np.linalg.norm(self.head[f"foot_{s}"] - self.head[f"calf_{s}"])
        # The knee points between the way the pelvis faces and the way the foot points.
        forward = unit(d["pelvis"][:, :, 1] * -.5 + pose[f"foot_{s}"][:, :, 1] * -.5 * [1, 1, 0])
        upper, lower, hinge = two_bone(hip, ankle, a, b, forward, .9995, .998)
        d[f"thigh_{s}"] = frame(upper, hinge) @ frame((0, 0, -1), (1., 0, 0)).T @ self.align[f"thigh_{s}"]
        d[f"calf_{s}"] = frame(lower, hinge) @ frame((0, 0, -1), (1., 0, 0)).T @ self.align[f"calf_{s}"]
        d[f"foot_{s}"], d[f"ball_{s}"] = pose[f"foot_{s}"], pose[f"ball_{s}"]

    def _arm(self, d, joints, pose, s, sign):
        flex, abduct, elbow, medial = np.moveaxis(np.radians(pose[f"arm_{s}"] + [0, self.open_arms, 0, 0]), -1, 0)
        shoulder = joints[f"upperarm_{s}"]
        a = np.linalg.norm(self.head[f"lowerarm_{s}"] - self.head[f"upperarm_{s}"])
        b = np.linalg.norm(self.head[f"hand_{s}"] - self.head[f"lowerarm_{s}"])
        upper = np.stack([sign * np.sin(abduct), -np.sin(flex) * np.cos(abduct), -np.cos(flex) * np.cos(abduct)], -1)
        # Direction the forearm folds towards: forward and slightly across the body.
        fold = np.stack([-sign * np.sin(medial), -np.cos(medial), 0 * medial], -1)
        fold = unit(fold - upper * np.sum(fold * upper, -1, keepdims=True))
        fore = upper * np.cos(elbow)[:, None] + fold * np.sin(elbow)[:, None]
        wrist = shoulder + upper * a + fore * b
        weight = pose[f"reach_{s}"][:, None]
        goal = wrist * (1 - weight) + pose[f"wrist_{s}"] * weight
        pole = unit(-fold * (1 - weight) + unit(pose[f"elbow_{s}"]) * weight)
        pose[f"stretch_{s}"] = np.linalg.norm(goal - shoulder, axis=-1) / (a + b)
        upper, fore, hinge = two_bone(shoulder, goal, a, b, pole, .99, .96)
        out, down = np.array([sign, 0, 0.]), np.array([0, 0, -sign * 1.])
        canonical = frame(out, down).T
        d_upper, d_fore = frame(upper, hinge) @ canonical, frame(fore, hinge) @ canonical
        # Hanging hands follow the forearm; working hands blend to an absolute orientation.
        hand = d_fore @ exp_rotation(np.radians(pose[f"hand_{s}"]))
        turn = matrix_quat(transpose(hand) @ exp_rotation(np.radians(pose[f"palm_{s}"])))
        turn = turn * np.where(turn[..., 3:] < 0, -1, 1)
        angle = 2 * np.arccos(np.clip(turn[..., 3:], -1, 1))
        axis = turn[..., :3] / np.maximum(np.sin(angle / 2), 1e-9)
        hand = hand @ exp_rotation(axis * angle * weight)
        # Share the wrist's roll with the forearm so the sleeve does not wring at the wrist.
        roll = matrix_quat(transpose(d_fore) @ hand)
        roll = 2 * np.arctan2(roll[..., 0], roll[..., 3])
        roll = (roll + np.pi) % (2 * np.pi) - np.pi
        d_fore = d_fore @ exp_rotation(np.stack([roll * .55, 0 * roll, 0 * roll], -1))
        d[f"upperarm_{s}"] = d_upper @ self.align[f"upperarm_{s}"]
        d[f"lowerarm_{s}"] = d_fore @ self.align[f"lowerarm_{s}"]
        d[f"hand_{s}"] = hand @ self.align[f"hand_{s}"]
        self._fingers(d, hand, pose[f"curl_{s}"], s, pose[f"reach_{s}"])

    def _fingers(self, d, hand, curls, s, work):
        """work is 0 for a hanging hand and 1 for one that reaches for something."""
        sign = SIDES[s]
        mix = lambda pair: pair[0] + (pair[1] - pair[0]) * work
        for i, finger in enumerate(FINGERS):
            bend = 0
            for joint in range(3):
                bend = bend + curls[:, i * 3 + joint]
                name = f"{finger}_{joint + 1:02}_{s}"
                d[name] = hand @ rotate("z", sign * mix(SPLAY[finger])) @ rotate("y", sign * bend) @ self.align[name]
        for joint in range(3):
            name = f"thumb_{joint + 1:02}_{s}"
            turn = mix(THUMB_TUCK[joint]) + curls[:, 12] * mix(THUMB_BEND[joint])
            d[name] = hand @ rotate("x", -mix(THUMB_DROP)) @ rotate("z", sign * turn) @ self.align[f"hand_{s}"]

    def wrist_for(self, s, palm, curls, finger, target):
        """Wrist position that puts a fingertip on target with this hand orientation and curl."""
        pose = {"palm": np.array(palm, float)[None], "curl": np.array(curls, float)[None]}
        hand = exp_rotation(np.radians(pose["palm"]))
        d = {f"hand_{s}": hand @ self.align[f"hand_{s}"]}
        self._fingers(d, hand, pose["curl"], s, np.ones(1))
        chain = [f"hand_{s}"] + [f"{finger}_{j:02}_{s}" for j in (1, 2, 3)]
        reach = np.zeros(3)
        for bone, nxt in zip(chain, chain[1:]):
            reach = reach + (d[bone][0] @ (self.head[nxt] - self.head[bone]))
        end = self.fingertip(d, {chain[-1]: reach[None]}, finger, s)[0]
        return np.array(target) - end

    def fingertip(self, d, joints, finger, s):
        name = f"{finger}_03_{s}"
        leaf = f"{finger}_04_leaf_{s}"
        end = self.head[leaf] if leaf in self.head else self.tail[name]
        return joints[name] + apply(d[name], end - self.head[name])

    # -- baking ----------------------------------------------------------------------------------
    def bake(self, name, d, pelvis):
        """Write one 30 fps action of local bone rotations plus pelvis translation."""
        if name in bpy.data.actions:
            bpy.data.actions.remove(bpy.data.actions[name])
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        slot = action.slots.new("OBJECT", self.obj.name)
        bag = action_ensure_channelbag_for_slot(action, slot)
        frames = np.arange(len(pelvis), dtype=float)

        def curves(bone, prop, values):
            group = bag.groups.get(bone) or bag.groups.new(bone)
            for index, column in enumerate(values.T):
                curve = bag.fcurves.new(f'pose.bones["{bone}"].{prop}', index=index)
                curve.group = group
                curve.keyframe_points.add(len(frames))
                curve.keyframe_points.foreach_set("co", np.stack([frames, column], 1).ravel())
                curve.keyframe_points.foreach_set("interpolation", np.full(len(frames), 1, "i4"))  # linear
                curve.update()

        for bone in self.order:
            if bone not in d:
                continue
            self.obj.pose.bones[bone].rotation_mode = "QUATERNION"
            parent = self.parent[bone]
            while parent and parent not in d:
                parent = self.parent[parent]
            above = d.get(parent)
            local = d[bone] if above is None else transpose(above) @ d[bone]
            q = matrix_quat(self.rest[bone].T @ local @ self.rest[bone])
            signs = np.cumprod(np.concatenate([[np.sign(q[0, 3]) or 1], np.where(np.sum(q[1:] * q[:-1], 1) < 0, -1, 1)]))
            q = q * signs[:, None]
            curves(bone, "rotation_quaternion", q[:, [3, 0, 1, 2]])
            if bone == "pelvis":
                curves(bone, "location", (pelvis - self.head[bone]) @ self.rest[bone] / self.scale)
        return action


def two_bone(root, goal, a, b, pole, limit, ease):
    """Directions of both bones and the hinge axis; the middle joint bends towards pole.

    Past the ease fraction of full length the reach approaches limit instead of snapping straight.
    """
    span = goal - root
    distance = np.linalg.norm(span, axis=-1, keepdims=True)
    axis = span / distance
    longest = (a + b) * limit
    soft = (a + b) * ease
    over = np.maximum(0, distance - soft)
    reach = np.where(distance > soft, soft + (longest - soft) * (1 - np.exp(-over / (longest - soft))), distance)
    side = unit(pole - axis * np.sum(pole * axis, -1, keepdims=True))
    along = (a * a - b * b + reach * reach) / (2 * reach)
    out = np.sqrt(np.maximum(a * a - along * along, 0))
    upper = (axis * along + side * out) / a
    lower = (axis * reach - upper * a) / b
    return upper, lower, unit(np.cross(axis, side)) * -1
