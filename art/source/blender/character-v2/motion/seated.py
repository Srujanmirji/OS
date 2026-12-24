"""Chair and desk clips, choreographed in studio coordinates and baked in the frame the site moves.

Chain: Idle(0) > SitDown > PowerOn > Typing > Mouse > SeatedIdle > StandUp > Idle(0). Every join is the same
pose, because the site cuts between these clips. SeatedIdle therefore keeps the hands on keyboard and mouse.
"""
import numpy as np
from feet import Plant, Roll, Track, to_root
from gaits import STANCE, highest_hip, idle, neutral
from rigmath import SIDES, exp_rotation, log_rotation, pchip, rotate, smoothstep
from studio import BUTTON, KEYS, MOUSE_BUTTON, PARKED, SEAT_HEIGHT, root_offset

HIP_FORWARD = -.035
SEATED_FEET = {"l": (.155, -.42, 9), "r": (-.155, -.40, -10)}
TYPING_HAND = (30, 32, 16, 32, 34, 18, 34, 34, 18, 34, 34, 18, 4)
POINTING = (4, 8, 4, 55, 75, 45, 62, 80, 50, 66, 82, 50, 25)
MOUSE_HAND = (12, 22, 12, 14, 24, 14, 20, 28, 16, 26, 30, 18, 2)
FLAT_HAND = (10, 14, 8, 12, 16, 8, 14, 18, 10, 16, 20, 12, 4)
CLEAR_THIGH = 14  # degrees the arms open while the thighs rise and turn beside them
BEHIND_DESK = 24  # degrees the arms draw back so the hands stay clear of the desk edge
WORK_STRETCH, PRESS_STRETCH = .90, .955  # how straight the arms may get at the desk and at the button


def palm(s, inward=0, droop=0, roll=0):
    """Absolute hand rotation: fingers forward, palm down; droop lowers the fingertips, roll lifts the thumb side."""
    sign = SIDES[s]
    turn = rotate("z", -sign * (90. + inward)) @ rotate("y", sign * float(droop)) @ rotate("x", float(roll))
    return np.degrees(log_rotation(turn))


def blend(a, b, w):
    """Mix two pose dictionaries frame by frame."""
    out = {}
    for key in a:
        weight = np.reshape(w, (-1,) + (1,) * (a[key].ndim - 1))
        if a[key].ndim == 3:
            out[key] = a[key] @ exp_rotation(log_rotation(np.swapaxes(a[key], 1, 2) @ b[key]) * weight[..., 0])
        else:
            out[key] = a[key] * (1 - weight) + b[key] * weight
    return out


class Desk:
    """Still poses every seated clip shares."""

    def __init__(self, rig, cap):
        self.rig, self.cap, self.k = rig, cap, rig.leg / .84
        self.hip = np.array([0, HIP_FORWARD, SEAT_HEIGHT + .097 * self.k])
        self.lap = self._lap()
        self.keys = self._keys()
        self.mouse = self._mouse()

    def _seat(self, pose):
        n = len(pose["hip"])
        pose["hip"][:] = self.hip
        self.plant(pose, np.zeros(n), {s: [Plant(-1, 2, *p)] for s, p in SEATED_FEET.items()})
        return pose

    def plant(self, pose, t, plants, roll=None):
        """Feet in studio coordinates; bake() moves everything into the site's root frame."""
        roll = roll or Roll(stance=[(0, 0), (1, 0)])
        for s in SIDES:
            track = Track(self.rig, s, plants[s], roll)
            pose[f"ankle_{s}"], pose[f"foot_{s}"], pose[f"ball_{s}"] = to_root(track, t, np.zeros((len(t), 3)), 0 * t)

    def hand(self, pose, s, wrist, turn, curls, elbow=(.62, .7, -.55)):
        pose[f"reach_{s}"][:] = 1
        pose[f"wrist_{s}"][:], pose[f"palm_{s}"][:], pose[f"curl_{s}"][:] = wrist, turn, curls
        pose[f"elbow_{s}"][:] = np.array(elbow) * [SIDES[s], 1, 1]

    def _lap(self):
        pose = self._seat(neutral(1))
        pose["pelvis"][:], pose["chest"][:], pose["head"][:] = (-7, 0, 0), (5, 0, 0), (3, 0, 0)
        for s, sign in SIDES.items():
            self.hand(pose, s, self.hip + [sign * .145, -.20 * self.k, .130 * self.k], palm(s, 8, 7), FLAT_HAND)
        return pose

    def lean(self, pose, amount, joints, limit):
        """Smallest lean along amount (chest pitch, roll, yaw) that brings the given hands within reach."""
        base = {k: pose[k].copy() for k in ("pelvis", "chest", "head")}
        for f in np.arange(0, 3.01, .05):
            pose["pelvis"] = base["pelvis"] + np.multiply(amount, (.55, .25, .15)) * f
            pose["chest"] = base["chest"] + np.array(amount) * f
            self.rig.solve(pose)
            if max(pose[f"stretch_{s}"].max() for s in joints) <= limit:
                return pose
        raise ValueError(f"The desk is out of reach even at chest lean {pose['chest'][0]}")

    def _keys(self):
        pose = {k: v.copy() for k, v in self.lap.items()}
        for s in SIDES:
            turn = palm(s, 6, 6, 0)
            self.hand(pose, s, self.rig.wrist_for(s, turn, TYPING_HAND, "middle", KEYS[s]), turn, TYPING_HAND)
        pose["head"][:] = (9, 0, 0)
        pose["clavicle_l"][:], pose["clavicle_r"][:] = (0, 0, -4), (0, 0, 9)
        # The keyboard sits left of the chair, so the right shoulder comes round to it.
        return self.lean(pose, (8, 0, 6), "lr", WORK_STRETCH)

    def _mouse(self):
        pose = {k: v.copy() for k, v in self.keys.items()}
        turn = palm("r", 2, 4, 0)
        self.hand(pose, "r", self.rig.wrist_for("r", turn, MOUSE_HAND, "index", MOUSE_BUTTON), turn, MOUSE_HAND)
        pose["head"][:] = (5, 0, -2)
        pose["chest"] += (0, -1.5, 2)
        return pose

    def press(self):
        """Right index finger on the power button, torso turned and leaning towards it."""
        pose = {k: v.copy() for k, v in self.lap.items()}
        turn = palm("r", -36, -4, 25)  # point along the reach, the button is well to the side
        self.hand(pose, "r", self.rig.wrist_for("r", turn, POINTING, "index", BUTTON), turn, POINTING, (.55, .5, -.65))
        pose["clavicle_r"][:] = (0, 3, 9)
        pose["head"][:] = (6, -4, -27)
        return self.lean(pose, (11, -8, 9), "r", PRESS_STRETCH)

    def repeat(self, pose, n):
        return {k: np.repeat(v, n, 0) for k, v in pose.items()}


def in_site_frame(name, pose, progress):
    """Subtract the root motion the site adds, so the result lands on the studio measurements."""
    root = np.array([root_offset(name, p) for p in progress])
    return {k: v - root if k in ("hip", "ankle_l", "ankle_r", "wrist_l", "wrist_r") else v for k, v in pose.items()}


def ease_to_reach(rig, pose):
    """Lower the hips smoothly wherever a leg would otherwise overstretch."""
    short = np.maximum(0, pose["hip"][:, 2] - highest_hip(rig, pose) + .001)
    n = len(short)
    wide = np.array([short[max(0, i - 2):i + 3].max() for i in range(n)])
    bell = np.exp(-(np.arange(-3, 4) / 1.7)**2)
    wide = np.convolve(np.pad(wide, 3, "edge"), bell / bell.sum(), "valid")
    wide *= smoothstep(np.arange(n), 0, 3) * smoothstep(np.arange(n)[::-1], 0, 3)
    pose["hip"][:, 2] -= np.maximum(wide, short)


def between_seat_and_floor(desk, v, side):
    """Body and hips for the walk round the chair corner: v = 0 beside the chair, 1 seated."""
    rig = desk.rig
    n = len(v)
    standing = desk.repeat({key: value[:1] for key, value in idle(rig, desk.cap).items()}, n)
    top = standing["hip"][0].copy()
    pose = {key: value.copy() for key, value in standing.items()}
    x = pchip((0, .12, .24, .37, .5, .64, .8, 1), side * np.array((PARKED[0], -.585, -.40, -.215, -.085, -.015, 0, 0)), v)
    y = pchip((0, .12, .24, .37, .5, .62, .72, .82, .92, 1), (0, -.10, -.245, -.315, -.325, -.308, -.265, -.19, -.095, HIP_FORWARD), v)
    z = pchip((0, .5, .62, .72, .82, .92, 1), (0, -.012, -.05, -.15, -.30, -.94 * (top[2] - desk.hip[2]), desk.hip[2] - top[2]), v)
    pose["hip"] = np.stack([x + top[0] * (1 - smoothstep(v, 0, .5)), y + top[1], top[2] + z], 1)
    for key in ("pelvis", "chest", "head"):
        settle = smoothstep(v, .55, 1)[:, None]
        pose[key] = standing[key] * (1 - settle) + desk.lap[key] * settle
    # Turn into the step round the chair, then square up to the desk.
    face = pchip((0, .16, .34, .54, 1), (0, 1, .7, 0, 0), v) * side
    pose["pelvis"][:, 2] += 20 * face
    pose["chest"][:, 2] += 14 * face
    pose["head"][:, 2] += 6 * face
    pose["head"][:, 0] += 12 * pchip((0, .15, .5, .75, 1), (0, 1, 1, .4, 0), v)
    return pose


def lean_from(desk, pose, source, phase, gain):
    """Forward lean of the captured sit or stand, faded so both ends keep the shared poses."""
    curve = np.degrees(desk.cap(source).rotation("spine_03", phase, loop=False)[1][:, 0])
    base = curve[0] + (curve[-1] - curve[0]) * phase
    extra = np.maximum(curve - base, 0) * gain
    pose["chest"][:, 0] += extra
    pose["pelvis"][:, 0] += extra * .55
    pose["head"][:, 0] += extra * .35


def sit_down(desk, side):
    n = 52
    v = np.linspace(0, 1, n)
    pose = between_seat_and_floor(desk, v, side)
    lean_from(desk, pose, "sitting-enter", np.clip((v - .5) / .5, 0, 1), .75)
    lead, trail = ("l", "r") if side > 0 else ("r", "l")
    plants = {}
    for s in SIDES:
        x, y, a = STANCE[s]
        start = (x * desk.k + side * PARKED[0], y * desk.k, a)
        if s == lead:
            plants[s] = [Plant(-1, .05, *start), Plant(.25, .60, -side * .03, -.385, SIDES[s] * 9), Plant(.80, 2, *SEATED_FEET[s])]
        else:
            plants[s] = [Plant(-1, .27, *start), Plant(.51, 2, *SEATED_FEET[s])]
    steps(desk, pose, v, plants, lead, side)
    for s in SIDES:
        weight = smoothstep(v, .60, .93)
        pose[f"arm_{s}"][:, 0] += 9 * np.sin(np.pi * np.clip(v / .5, 0, 1) * 2) * (1 if s == trail else -1)
        pose[f"arm_{s}"][:, 2] += 14 * np.sin(np.pi * np.clip(v / .8, 0, 1))**2
        pose[f"arm_{s}"][:, 1] += CLEAR_THIGH * smoothstep(v, 0, .13) * (1 - smoothstep(v, .8, 1))
        pose[f"arm_{s}"][:, 0] -= BEHIND_DESK * smoothstep(v, .14, .32) * (1 - smoothstep(v, .8, 1))
        for key in ("wrist", "palm", "elbow"):
            pose[f"{key}_{s}"] = np.repeat(desk.lap[f"{key}_{s}"], n, 0)
        # The palms meet the thighs while the hips are still settling.
        pose[f"wrist_{s}"] += (pose["hip"] - desk.hip) * [1, .8, .8]
        pose[f"wrist_{s}"][:, 2] += .09 * (1 - smoothstep(v, .76, .98))
        pose[f"reach_{s}"] = weight
        pose[f"curl_{s}"] = pose[f"curl_{s}"] * (1 - weight[:, None]) + desk.lap[f"curl_{s}"] * weight[:, None]
    ease_to_reach(desk.rig, pose)
    return v, pose


def stand_up(desk, side):
    n = 46
    p = np.linspace(0, 1, n)
    v = 1 - p
    pose = between_seat_and_floor(desk, v, side)
    work = smoothstep(p, 0, .34)[:, None]
    for key in ("pelvis", "chest", "head", "clavicle_l", "clavicle_r"):
        pose[key] = pose[key] + (desk.mouse[key] - desk.lap[key]) * (1 - work)
    lean_from(desk, pose, "sitting-exit", np.clip(p / .5, 0, 1), .14)
    lead, trail = ("l", "r") if side > 0 else ("r", "l")
    plants = {}
    for s in SIDES:
        x, y, a = STANCE[s]
        end = (x * desk.k + side * PARKED[0], y * desk.k, a)
        if s == lead:
            plants[s] = [Plant(-1, .30, *SEATED_FEET[s]), Plant(.44, .765, -side * .03, -.385, SIDES[s] * 9), Plant(.98, 2, *end)]
        else:
            plants[s] = [Plant(-1, .50, *SEATED_FEET[s]), Plant(.75, 2, *end)]
    steps(desk, pose, p, plants, lead, side)
    to_lap = smoothstep(p, .02, .30)[:, None]
    for s in SIDES:
        for key in ("wrist", "palm", "elbow", "curl"):
            pose[f"{key}_{s}"] = desk.mouse[f"{key}_{s}"] * (1 - to_lap) + desk.lap[f"{key}_{s}"] * to_lap
        descend = smoothstep(p, .14, .34)  # back over the desk edge first, then down
        pose[f"wrist_{s}"][:, 2] = desk.mouse[f"wrist_{s}"][0, 2] * (1 - descend) + desk.lap[f"wrist_{s}"][0, 2] * descend
        # Lift off the desk before travelling back over its edge, then push up from the thighs.
        pose[f"wrist_{s}"] += ((pose["hip"] - desk.hip) * [1, .8, .8] + [0, -.065, .01]) * to_lap
        pose[f"wrist_{s}"][:, 2] += .085 * smoothstep(1 - np.abs(np.clip(p / .2, 0, 1) * 2 - 1))
        weight = 1 - smoothstep(p, .26, .52)
        pose[f"reach_{s}"] = weight
        relaxed = neutral(1)[f"curl_{s}"]
        pose[f"curl_{s}"] = pose[f"curl_{s}"] * weight[:, None] + relaxed * (1 - weight[:, None])
        pose[f"arm_{s}"][:, 1] += CLEAR_THIGH * smoothstep(p, .2, .4) * (1 - smoothstep(p, .8, .98))
        pose[f"arm_{s}"][:, 0] -= BEHIND_DESK * smoothstep(p, .2, .4) * (1 - smoothstep(p, .5, .75))
        pose[f"arm_{s}"][:, 0] += 8 * np.sin(np.pi * np.clip((p - .5) / .5, 0, 1) * 2) * (1 if s == lead else -1)
    ease_to_reach(desk.rig, pose)
    return p, pose


def steps(desk, pose, t, plants, lead, side):
    """The leading foot bows forward round the chair corner; small shuffles stay low."""
    walk = Roll(stance=[(0, 0)], swing=[(.2, -24), (.75, 5), (1, 0)], lift=.05 * desk.k, peel=(.045, -20))
    for s in SIDES:
        track = Track(desk.rig, s, plants[s], walk)
        pose[f"ankle_{s}"], pose[f"foot_{s}"], pose[f"ball_{s}"] = to_root(track, t, np.zeros((len(t), 3)), 0 * t)
        bow = np.zeros((len(t), 2))
        for a, b in zip(plants[s], plants[s][1:]):
            size = np.hypot(b.x - a.x, b.y - a.y)
            hump = smoothstep(1 - np.abs(np.clip((t - a.off) / (b.on - a.off), 0, 1) * 2 - 1))
            bow += hump[:, None] * np.array([-side * .10, -.09]) * smoothstep(size, .3, .6)
        pose[f"ankle_{s}"][:, :2] += bow


def power_on(desk):
    n = 40
    p = np.linspace(0, 1, n)
    press = desk.press()
    lap, keys = desk.lap, desk.keys
    pose = {}
    reach = pchip((0, .06, .42, .54, .92, 1), (0, 0, 1, 1, 0, 0), p)
    after = smoothstep(p, .56, .97)
    for key in lap:
        if lap[key].ndim == 3:
            pose[key] = np.repeat(lap[key], n, 0)
            continue
        base = lap[key] * (1 - np.reshape(after, (-1,) + (1,) * (lap[key].ndim - 1))) \
            + keys[key] * np.reshape(after, (-1,) + (1,) * (lap[key].ndim - 1))
        w = np.reshape(reach, (-1,) + (1,) * (lap[key].ndim - 1))
        pose[key] = base * (1 - w) + press[key] * w
    target = press["wrist_r"][0]
    start, end = lap["wrist_r"][0], keys["wrist_r"][0]
    pose["wrist_r"] = pchip((0, .16, .32, .43, .475, .53, .60, .78, 1), np.array([
        start, start + [-.09, -.02, .17], target + [.10, .15, .0], target + [.004, .022, 0], target, target,
        target + [.02, .05, .012], (target + end) / 2 + [0, .06, .07], end]), p)
    pose["wrist_l"] = pchip((0, .55, .78, 1), np.array([
        lap["wrist_l"][0], lap["wrist_l"][0], (lap["wrist_l"][0] + keys["wrist_l"][0]) / 2 + [0, .02, .12], keys["wrist_l"][0]]), p)
    # The eyes find the button first and return to the screen as it lights up.
    glance = pchip((0, .05, .26, .5, .72, 1), (0, 0, 1, 1, 0, 0), p)[:, None]
    calm = lap["head"] * (1 - after[:, None]) + keys["head"] * after[:, None]
    pose["head"] = calm * (1 - glance) + press["head"] * glance
    return p, pose


def typing(desk):
    n = 26
    p = np.linspace(0, 1, n)
    pose = desk.repeat(desk.keys, n)
    hits = {"l": ((1, .12), (0, .38), (2, .55), (1, .78)), "r": ((0, .22), (2, .32), (1, .48), (3, .66), (0, .88))}
    fade = smoothstep(p, 0, .08) * (1 - smoothstep(p, .92, 1))
    for s, sign in SIDES.items():
        for finger, when in hits[s]:
            tap = np.exp(-((p - when) / .035)**2) - .55 * np.exp(-((p - when + .07) / .035)**2)
            pose[f"curl_{s}"][:, finger * 3] += 9 * tap * fade
            pose[f"wrist_{s}"][:, 2] -= .0015 * tap * fade
        drift = np.sin(2 * np.pi * (p + (.1 if s == "l" else .35))) * fade
        pose[f"wrist_{s}"] += np.outer(drift, (.007, .004, .002))
    pose["head"] += np.outer(np.sin(np.pi * p)**2, (-2, 0, 1.5))
    return p, pose


def mouse(desk):
    n = 22
    p = np.linspace(0, 1, n)
    w = smoothstep(p, 0, .45)
    pose = blend(desk.repeat(desk.keys, n), desk.repeat(desk.mouse, n), w)
    pose["wrist_r"][:, 2] += .035 * smoothstep(1 - np.abs(np.clip(p / .45, 0, 1) * 2 - 1))
    pose["wrist_r"][:, :2] += np.outer(np.sin(np.pi * np.clip((p - .45) / .3, 0, 1))**2, (-.006, -.008))
    pose["curl_r"][:, 0] += 7 * np.exp(-((p - .84) / .045)**2)
    return p, pose


def seated_idle(desk):
    n = 121
    p = np.linspace(0, 1, n)
    pose = desk.repeat(desk.mouse, n)
    breath = np.degrees(desk.cap("sitting-idle").rotation("spine_03", p)[1])
    breath = breath - breath[0]
    pose["chest"] += breath * .5
    pose["head"] += breath * .1 + np.outer(np.sin(2 * np.pi * p), (.6, 0, 1.2))
    for s, sign in SIDES.items():
        pose[f"clavicle_{s}"][:, 1] -= sign * .5 * np.sin(2 * np.pi * p)
    return p, pose


def clips(rig, cap):
    desk = Desk(rig, cap)
    made = {"SitDown": sit_down(desk, 1), "SitDownLeft": sit_down(desk, -1), "PowerOn": power_on(desk), "Typing": typing(desk),
            "Mouse": mouse(desk), "SeatedIdle": seated_idle(desk), "StandUp": stand_up(desk, 1), "StandUpLeft": stand_up(desk, -1)}
    for name, (progress, pose) in made.items():
        yield name, in_site_frame(name, pose, progress)
