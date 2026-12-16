"""In-place sprint, pivot and workstation motion coordinates."""
import math

from mathutils import Quaternion, Vector

EXTRA_CLIPS = ("Run", "TurnLeft", "TurnRight", "Typing", "Mouse")
RUN_STRIDE = 1.52
RUN_SUPPORT = .42
TURN_ANGLE = math.pi / 4


def running(t):
    """Return local forward distance, height and pitch for one foot in a cycle."""
    half_step = RUN_STRIDE * RUN_SUPPORT / 2
    if t < RUN_SUPPORT:
        return half_step - RUN_STRIDE*t, 0, 0
    swing = (t-RUN_SUPPORT)/(1-RUN_SUPPORT)
    return (-half_step*math.cos(math.pi*swing),
            .142*math.sin(math.pi*swing)**2,
            .24*math.sin(math.tau*swing)*math.sin(math.pi*swing))


def pivot(name, phase, side, rest_position):
    direction = 1 if name == "TurnLeft" else -1
    first = "L" if direction > 0 else "R"
    if side == first:
        swing = min(1, phase*2)
        progress = .5 * (swing*swing*(3-2*swing))
        if phase > .5:
            progress = .5
    else:
        swing = max(0, phase*2-1)
        progress = swing*swing*(3-2*swing)
    # One shoe stays fixed in world-space as the body turns above it.
    # The other advances, raising just enough to clear the floor.
    if side == first:
        progress *= 2
    angle = direction * TURN_ANGLE * (progress-phase)
    rotation = Quaternion((0, 0, 1), angle)
    plant = rotation @ rest_position
    plant.z += .044 * math.sin(math.pi*swing)**2
    return plant, rotation


def workstation(name, phase, side):
    envelope = math.sin(math.pi*phase)**2
    if name == "Typing":
        tap = math.sin(math.tau*phase*3 + (math.pi if side == "R" else 0))
        target = Vector((.195 if side == "L" else .057, -.625, 1.295 + .011*tap))
    elif side == "R":
        target = Vector((-.260+.014*math.sin(math.tau*phase), -.629, 1.303))
    else:
        target = Vector((.194, -.617, 1.295))
    return target, envelope
