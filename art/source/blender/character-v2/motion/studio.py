"""Studio measurements and the way the site moves the avatar root during seated clips.

Rig axes: Z up, facing -Y, left = +X, origin at Seat_Root on the floor. The site is Y up and the
avatar faces -Z there, so rig = (-x, z + 0.66, y). Sources: src/world/room.ts, avatar-fit.ts,
StudioCanvas.tsx and art/asset-manifest.json.
"""
from math import cos, pi, sin

SEAT_HEIGHT = .46
STUDIO_CLIPS = ("SitDown", "SitDownLeft", "SeatedIdle", "PowerOn", "StandUp", "StandUpLeft", "Typing", "Mouse")


def rig_point(x, y, z):
    return (-x, z + .66, y)


BUTTON = rig_point(.68, .95, -1.25)
KEYS = {"l": rig_point(-.195, .787, -1.372), "r": rig_point(-.065, .787, -1.372)}  # middle fingers, home row
MOUSE_BUTTON = rig_point(.245, .800, -1.385)  # index finger on the left click
PARKED = rig_point(.64, 0, -.66)  # Seat_Exit, on the avatar's right; the *Left clips use the mirrored spot


def _box(centre, size):
    return rig_point(*centre), (size[0], size[2], size[1])


PROPS = {
    "Desk": _box((0, .7275, -1.6), (1.6, .065, .75)),
    "Keyboard": _box((-.13, .7715, -1.37), (.36, .023, .12)),
    "Mouse": _box((.26, .779, -1.36), (.064, .038, .113)),
    "PC": _box((.61, .99, -1.48), (.29, .46, .46)),
    "Button": _box((.68, .95, -1.245), (.042, .018, .01)),
    "Monitor": _box((0, 1.11, -1.56), (.9, .39, .05)),
    "Seat": _box((0, .423, -.66), (.44, .074, .46)),
    "Back": _box((0, .80, -.405), (.46, .7, .078)),
    "Lift": _box((0, .23, -.65), (.063, .3, .063)),
}


def seat_offset(p):
    """avatarSeatOffset in avatar-fit.ts: how far the site lowers the root."""
    if p <= 0:
        return 0
    clearance = -.95 + .43 * cos(1.49 * p) + .43 * cos(.71 * p) + .09
    return max(p * (SEAT_HEIGHT - .95), clearance + .015 * sin(pi * p))


def root_offset(clip, progress):
    """Rig-space root position the site applies at this clip progress."""
    side = -1 if clip.endswith("Left") else 1
    seating = {"SitDown": progress, "StandUp": 1 - progress}.get(clip.removesuffix("Left"), 1)
    reach = sin(pi * progress) if clip == "PowerOn" else 0
    return (side * PARKED[0] * (1 - seating) - .12 * reach, -.13 * reach, seat_offset(seating))
