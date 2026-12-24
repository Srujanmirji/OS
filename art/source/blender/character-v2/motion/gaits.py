"""Standing and travelling clips. Upper bodies come from Mesh2Motion captures, feet from fixed plants.

Phase 0 is always left-foot contact, so Walk and Run can crossfade on a shared phase.
"""
import numpy as np
from feet import Plant, Roll, Track, to_root
from rig import FPS, MAX_EXTENSION
from rigmath import SIDES, apply, exp_rotation, pchip, smoothstep

# Degrees at each joint, index to little finger, then the thumb. A hanging hand closes halfway, nearly as one: uneven fingers read as a claw.
RELAXED_HAND = (30, 41, 18, 31, 42, 18, 32, 43, 19, 33, 45, 20, 13)
HAND_EASE = {"l": 1, "r": .92}  # his two hands never hang quite alike

PALM_IN = 3  # degrees of wrist roll that leave the thumb pointing ahead and the palm a little to the rear

# Metres per cycle for a leg .84 m long.
STRIDE = {"Walk": 1.395, "WalkBack": 1.0667, "StrafeLeft": .587, "StrafeRight": .587, "Run": 2.347, "Sprint": 3.293}


def neutral(n):
    """A relaxed upright stance; every clip starts from this."""
    def fill(*v):
        return np.tile(np.array(v, float), (n, 1))
    pose = {"pelvis": fill(1, 0, 0), "chest": fill(1.5, 0, 0), "head": fill(-1, 0, 0), "hip": fill(0, 0, 0)}
    for s in SIDES:
        pose |= {f"clavicle_{s}": fill(0, 0, 0), f"arm_{s}": fill(0, 7, 13, 24), f"hand_{s}": fill(PALM_IN, 0, 0),
                 f"curl_{s}": fill(*RELAXED_HAND) * HAND_EASE[s], f"reach_{s}": np.zeros(n), f"wrist_{s}": fill(0, 0, 0),
                 f"palm_{s}": fill(0, 0, 0), f"elbow_{s}": fill(0, 1, 0)}
    return pose


def highest_hip(rig, pose, extension=MAX_EXTENSION):
    """Hip height at which the straighter leg reaches its longest comfortable length."""
    turn, limits = exp_rotation(np.radians(pose["pelvis"])), []
    for s in SIDES:
        joint = pose["hip"] + apply(turn, rig.head[f"thigh_{s}"] - rig.hip)
        gap = joint[:, :2] - pose[f"ankle_{s}"][:, :2]
        rise = np.sqrt(np.maximum((extension * rig.leg)**2 - np.sum(gap**2, 1), 0))
        limits.append(pose[f"ankle_{s}"][:, 2] + rise - (joint[:, 2] - pose["hip"][:, 2]))
    return np.minimum(*limits)


def set_feet(pose, tracks, times, shift, yaw):
    for s in SIDES:
        pose[f"ankle_{s}"], pose[f"foot_{s}"], pose[f"ball_{s}"] = to_root(tracks[s], times, shift, yaw)


def swing_arms(pose, capture, phase, flex, abduct, elbow, medial=None):
    """Transfer arm swing as joint angles: (mean, gain) for each, sharing the capture's timing.

    medial is (swung back, swung forward): how far the forearm folds in front of the body."""
    for s in SIDES:
        angles = capture.arm(s, phase)
        middle = np.mean([capture.arm(x, np.arange(64) / 64).mean(0) for x in SIDES], 0)
        for i, (mean, gain) in enumerate((flex, abduct, elbow)):
            pose[f"arm_{s}"][:, i] = mean + gain * (angles[:, i] - middle[i])
        ahead = angles[:, 0] - middle[0]
        ahead = ahead / np.abs(ahead).max()
        pose[f"curl_{s}"] = pose[f"curl_{s}"] * (1 - .10 * ahead)[:, None]  # eases open as it swings forward
        if medial:
            pose[f"arm_{s}"][:, 3] = medial[0] + (medial[1] - medial[0]) * (.5 + .5 * ahead)


def travel(rig, *, stride, seconds, stance, roll, width, bob, heading=(0, -1), toe_out=5, stagger=0., arrival=.25, drop=.1, push=.35, extension=MAX_EXTENSION):
    """Feet and hips for a constant-speed loop. bob is (half height, phase of the highest point); arrival is the
    share of ground speed a foot still has when it lands,
    drop the share it falls with, so it steps down instead of skimming,
    push the share it leaves with."""
    n = round(seconds * FPS) + 1
    t = np.linspace(0, 1, n)
    heading = np.array(heading, float)
    roll.push = (*heading * stride * push, stride * push * .43)
    roll.arrival = (*heading * stride * arrival, -stride * drop)
    pose = neutral(n)

    def feet(centre):
        tracks = {}
        for s, sign in SIDES.items():
            plants = []
            for k in range(-2, 3):
                on = k + (0 if s == "l" else .5)
                x, y = heading * (stride * (on + stance / 2) + centre) + np.array([sign * width / 2, -sign * stagger])
                plants.append(Plant(on, on + stance, x, y, sign * toe_out))
            tracks[s] = Track(rig, s, plants, roll)
        set_feet(pose, tracks, t, np.append(heading * stride, 0) * t[:, None], 0 * t)

    def finish():
        """Place the feet so both ends of the step need equal leg length, then raise the hips to suit."""
        shape = bob[0] * np.cos(4 * np.pi * (t - bob[1]))
        best = (-np.inf, 0)
        for centre in np.linspace(-.16, .16, 33) * rig.leg:
            feet(centre)
            best = max(best, (np.min(highest_hip(rig, pose, extension) - shape - pose["hip"][:, 2]), centre))
        feet(best[1])
        pose["hip"][:, 2] = best[0] + shape
        return pose
    return pose, t, finish


def add_torso(pose, capture, t, *, pelvis=(0, 0, 0), chest=(0, 0, 0), head=.3, sway=0., chest_from=None):
    """Add captured pelvis and chest movement around the pose's own posture, scaled per axis (pitch, roll, yaw)."""
    pose["pelvis"] += np.degrees(capture.rotation("pelvis", t)[1]) * pelvis
    motion = np.degrees((chest_from or capture).rotation("spine_03", t)[1]) * chest
    pose["chest"] += motion
    pose["head"] += motion * head
    pose["hip"][:, 0] += capture.pelvis_shift(t)[:, 0] * sway


def walk(rig, cap):
    k = rig.leg / .84
    roll = Roll(stance=[(0, 19), (.07, 11), (.16, 0), (.50, 0), (.70, -10), (.86, -36), (1, -61)],
                swing=[(.09, -67), (.32, -39), (.55, -9), (.78, 13), (.92, 20), (1, 19)], lift=.008 * k, lift_peak=.35)
    pose, t, finish = travel(rig, stride=STRIDE["Walk"] * k, seconds=31 / 30, stance=.60, roll=roll, width=.105 * k,
                             bob=(.009 * k, .32))
    # Pelvis and gait timing follow walk-relaxed; the chest and arm swing follow walk.
    relaxed, plain = cap("walk-relaxed"), cap("walk")
    add_torso(pose, relaxed, t + .03, pelvis=(.5, .8, .75), chest=(.5, .4, .85), head=.2, sway=.55 * rig.leg, chest_from=plain)
    pose["chest"][:, 0] += 1.5
    swing_arms(pose, plain, t, flex=(-2, 1.15), abduct=(8.5, .25), elbow=(21, 2.1))
    return finish()


def walk_back(rig, cap):
    k = rig.leg / .84
    roll = Roll(stance=[(0, -19), (.18, -4), (.3, 0), (.75, 0), (1, 10)],
                swing=[(.2, 6), (.5, -12), (.85, -23), (1, -19)], lift=.055 * k, lift_peak=.45)
    pose, t, finish = travel(rig, stride=STRIDE["WalkBack"] * k, seconds=32 / 30, stance=.64, roll=roll, width=.13 * k,
                             bob=(.009 * k, .33), heading=(0, 1), extension=.992)
    back = cap("walk-backwards")
    add_torso(pose, back, t + .48, pelvis=(0, 1, .35), chest=(0, 1, .35), head=.1)
    pose["hip"][:, 0] += .016 * k * np.sin(2 * np.pi * (t - .07))
    pose["pelvis"][:, 1] -= 2.2 * np.sin(2 * np.pi * (t - .05))
    pose["chest"][:, 0] += 2
    swing_arms(pose, back, t + .48, flex=(-3, .6), abduct=(13, .3), elbow=(22, 1.5))
    return finish()


def strafe(rig, cap, sign):
    """Quick side-steps that never cross the legs. sign +1 travels to the character's left."""
    k = rig.leg / .84
    roll = Roll(stance=[(0, -6), (.14, 0), (.66, 0), (1, -28)], swing=[(.3, -26), (.8, -8), (1, -6)],
                lift=.045 * k, lift_peak=.45)
    pose, t, finish = travel(rig, stride=STRIDE["StrafeLeft"] * k, seconds=16 / 30, stance=.5, roll=roll, width=.44 * k,
                             bob=(.008 * k, .3), arrival=.12, drop=.2, heading=(sign, 0), toe_out=7, stagger=sign * .03 * k)
    side = cap("strafe-left" if sign > 0 else "strafe-right")
    add_torso(pose, side, t, pelvis=(.5, 1, .5), chest=(.5, .5, .35), head=.1)
    pose["pelvis"][:, 2] += 16 * sign
    pose["chest"][:, 2] += 5 * sign
    pose["chest"][:, 1] += 2 * sign
    pose["chest"][:, 0] += 2
    swing_arms(pose, side, t, flex=(-1, .8), abduct=(13, .5), elbow=(26, .7))
    return finish()


def run(rig, cap):
    k = rig.leg / .84
    roll = Roll(stance=[(0, 9), (.12, 0), (.42, 0), (.7, -20), (1, -58)],
                swing=[(.1, -77), (.25, -92), (.45, -74), (.65, -34), (.83, 2), (.94, 11), (1, 9)],
                lift=.08 * k, lift_peak=.25)
    pose, t, finish = travel(rig, stride=STRIDE["Run"] * k, seconds=22 / 30, stance=.33, roll=roll, width=.06 * k,
                             bob=(.023 * k, .435), toe_out=4, arrival=.15, drop=.2, extension=.988)
    jog = cap("jog")
    add_torso(pose, jog, t + .05, pelvis=(0, .7, 1), chest=(.25, .5, .26), head=.12)
    pose["pelvis"] += [7, 0, 0]
    pose["pelvis"][:, 2] -= 6 * np.cos(2 * np.pi * (t + .02))
    pose["chest"][:, 0] += 8
    pose["head"][:, 0] += 3
    swing_arms(pose, jog, t + .05, flex=(-25, .75), abduct=(18, .2), elbow=(88, 2.2), medial=(6, 26))
    tighten(pose, 2.1)
    return finish()


def sprint(rig, cap):
    k = rig.leg / .84
    roll = Roll(stance=[(0, 0), (.4, -3), (.7, -20), (1, -46)],
                swing=[(.1, -84), (.27, -110), (.46, -98), (.68, -48), (.87, -8), (.95, 0), (1, 0)],
                lift=.21 * k, lift_peak=.30)
    pose, t, finish = travel(rig, stride=STRIDE["Sprint"] * k, seconds=20 / 30, stance=.23, roll=roll, width=.05 * k,
                             bob=(.010 * k, .37), toe_out=3, arrival=.08, drop=.2, push=0, extension=.975)
    fast = cap("sprint")
    add_torso(pose, fast, t, pelvis=(0, .7, 1), chest=(.3, .4, .4), head=.1)
    pose["pelvis"] += [11, 0, 0]
    pose["pelvis"][:, 2] -= 8 * np.cos(2 * np.pi * (t + .02))
    pose["chest"][:, 0] += 15
    pose["head"][:, 0] += 6
    swing_arms(pose, fast, t, flex=(-26, 1), abduct=(18, .3), elbow=(90, 2.2), medial=(6, 26))
    tighten(pose, 2.05)
    return finish()


def tighten(pose, gain):
    """Loose running fists, palms facing each other."""
    for s in SIDES:
        pose[f"hand_{s}"][:, 0] -= 28
        pose[f"curl_{s}"] = pose[f"curl_{s}"] * gain


# -- standing ------------------------------------------------------------------------------------
STANCE = {"l": (.105, -.02, 7), "r": (-.115, .035, -13)}  # x, y, toe-out: one foot slightly back


def stand(rig, pose, t, tracks=None, shift=None, yaw=None):
    k = rig.leg / .84
    if tracks is None:
        tracks = {s: Track(rig, s, [Plant(-1, 2, x * k, y * k, a)], Roll(stance=[(0, 0), (1, 0)]))
                  for s, (x, y, a) in STANCE.items()}
    set_feet(pose, tracks, t, np.zeros((len(t), 3)) if shift is None else shift, 0 * t if yaw is None else yaw)
    return pose


def breathe(rig, pose, capture, phase):
    """Captured breathing: chest, shoulders and arms around the neutral stance."""
    pose["chest"] += np.degrees(capture.rotation("spine_03", phase)[1]) * 1.1
    pose["head"] += np.degrees(capture.rotation("head", phase)[1]) * .3
    for s in SIDES:
        angles = capture.arm(s, phase)
        pose[f"arm_{s}"][:, :3] += (angles - capture.arm(s, np.arange(32) / 32).mean(0)) * (.5, .35, .7)
        pose[f"clavicle_{s}"][:, 1] -= SIDES[s] * .9 * np.sin(2 * np.pi * phase)


def contrapposto(rig, pose, amount):
    """Shift weight onto the right leg by amount (0 to 1): hips slide over, the free side drops."""
    k = rig.leg / .84
    pose["hip"][:, 0] -= .030 * k * amount
    pose["pelvis"] += np.outer(amount, (0, 2.4, -2.5))
    pose["chest"] += np.outer(amount, (0, -1.8, 1))


def level_hips(rig, pose):
    pose["hip"][:, 2] = np.min(highest_hip(rig, pose))


def idle(rig, cap):
    n = 181
    t = np.linspace(0, 1, n)
    pose = stand(rig, neutral(n), t)
    contrapposto(rig, pose, .55 - .45 * np.cos(2 * np.pi * (t - .02)))
    breathe(rig, pose, cap("idle-a"), 2 * t)
    pose["head"][:, 2] += 2.2 * np.sin(2 * np.pi * t) + 1.1 * np.sin(4 * np.pi * t + 1) - 1.1 * np.sin(1)
    level_hips(rig, pose)
    return pose


def idle_b(rig, cap):
    """Look over one shoulder, roll the neck and shoulders loose, settle. Starts and ends on Idle's first pose."""
    n = 151
    t = np.linspace(0, 1, n)
    start = idle(rig, cap)
    pose = {key: np.repeat(value[:1], n, 0) for key, value in start.items()}
    envelope = smoothstep(t, 0, .12) * (1 - smoothstep(t, .88, 1))
    loose = cap("idle-shakeoff")
    roll = np.clip((t - .42) / .5, 0, 1)
    for bone, gain in (("chest", .5), ("head", .55)):
        source = "spine_03" if bone == "chest" else "head"
        curve = np.degrees(loose.rotation(source, roll)[1] - loose.rotation(source, np.zeros(1))[1])
        pose[bone] += curve * gain * envelope[:, None]
    look = pchip((0, .06, .2, .34, .46, .6, 1), (0, 0, 1, 1, 0, 0, 0), t)
    pose["head"] += np.outer(look, (2, 3, 38))
    pose["chest"] += np.outer(look, (0, 0, 13))
    pose["pelvis"] += np.outer(look, (0, 0, 4))
    shrug = np.exp(-((t - .62) / .07)**2) * envelope
    for s, sign in SIDES.items():
        pose[f"clavicle_{s}"] += np.outer(shrug, (0, -sign * 9, sign * 4))
        pose[f"arm_{s}"] += np.outer(shrug, (-7, 2, 9, 0)) + np.outer(look, (-4 * sign, 0, 3, 0))
    contrapposto(rig, pose, .45 * smoothstep(t, .3, .55) * (1 - smoothstep(t, .75, .97)))
    level_hips(rig, pose)
    pose["hip"][:, 2] = start["hip"][0, 2] + (np.minimum(pose["hip"][:, 2], start["hip"][0, 2]) - start["hip"][0, 2]) * envelope
    return pose


TURN_SECONDS = 33 / 30


def turn(rig, cap, sign):
    """One looping quarter turn. The site yaws the root evenly, so planted feet counter-rotate here."""
    k = rig.leg / .84
    n = round(TURN_SECONDS * FPS) + 1
    t = np.linspace(0, 1, n)
    pose = neutral(n)
    # The foot on the inside of the turn opens first; each foot steps once per quarter turn.
    tracks = {}
    for s, side in SIDES.items():
        start = .10 if side == sign else .56
        air = .32
        plants = []
        for c in range(-2, 3):
            on, off = c + start + air - 1, c + start
            yaw = 90 * sign * (on + off) / 2
            local = rotate_flat((side * .105 * k, side * .012 * k), yaw)
            plants.append(Plant(on, off, *local, yaw + side * 8))
        roll = Roll(stance=[(0, 4), (.12, 0), (.72, 0), (1, -24)], swing=[(.3, -22), (.8, 5), (1, 4)], lift=.035 * k)
        tracks[s] = Track(rig, s, plants, roll)
    set_feet(pose, tracks, t, np.zeros((n, 3)), 90 * sign * t)
    wave = 2 * np.pi * (t - .10)
    pose["hip"][:, 0] = -.022 * k * np.sin(wave + .1) * sign
    pose["pelvis"] += np.outer(np.sin(wave - .4), (0, 1.5 * sign, 5 * sign))
    # The captured turns look into the turn before the shoulders and hips follow.
    source = cap("turn-left-90" if sign > 0 else "turn-right-90")
    lead = np.degrees(np.mean(source.delta["head"][8:32], 0) @ np.mean(source.delta["pelvis"][8:32], 0).T)
    lead = np.clip(abs(np.degrees(np.arctan2(lead[1, 0], lead[0, 0]))), 10, 20)
    pose["head"] += [0, 0, sign * lead]
    pose["chest"] += [0, 0, sign * lead * .35]
    for s, side in SIDES.items():
        pose[f"arm_{s}"][:, 0] += 5 * side * sign * np.sin(wave - .6) - 3 * side * sign
        pose[f"arm_{s}"][:, 1] += 3
    pose["hip"][:, 2] = np.min(highest_hip(rig, pose) - .006 * k * np.cos(2 * wave)) + .006 * k * np.cos(2 * wave)
    return pose


def rotate_flat(point, degrees):
    a = np.radians(degrees)
    x, y = point
    return x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a)
