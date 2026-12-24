"""The game's camera and film, so a Cycles render can be laid beside a screenshot.

`develop` repeats src/world/grade.ts (CustomToneMapping) and the lens shading of src/world/Effects.tsx.
Occlusion and bloom are left out. Change this file whenever those two change.
"""
import math

import numpy as np

EXPOSURE = {"studio": 1.45}  # StudioCanvas.tsx; UniverseCanvas.tsx uses 1.3 for every other room.
FOV = 52
SHOULDER, BACK, RISE, AIM_DROP = 0.62, 3.4, 0.8, 0.42  # UniverseCanvas.tsx, indoors.
EYE = 0.85 + 0.02 + 0.55  # Middle of the capsule, its skin, and the camera target above it.

ACES_IN = np.array([[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]])
ACES_OUT = np.array([[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]])


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def develop(linear, exposure=1.3, lens=True):
    """Linear scene colour (rows bottom to top or top to bottom) to sRGB 0..1."""
    height, width = linear.shape[:2]
    color = linear[..., :3].astype(np.float64)
    if lens:
        v, u = np.mgrid[0:height, 0:width]
        off = ((u + .5) / width - .5) ** 2 + ((v + .5) / height - .5) ** 2
        color = color * (1 - .42 * smooth(.18, .62, off * 1.35))[..., None]
    y = color * exposure / .6 @ ACES_IN.T
    y = (y * (y + .0245786) - .000090537) / (y * (.983729 * y + .4329510) + .238081)
    film = np.clip(y @ ACES_OUT.T, 0, 1)
    weights = np.array([.2126, .7152, .0722])
    luma = (film @ weights)[..., None]
    film = (luma + (film - luma) * 1.08) * (.86 + .16 * smooth(0, .16, luma))
    shade, light = 1 - smooth(0, .22, luma), smooth(.18, .9, luma)
    film = film * (1 + (np.array([.93, .99, 1.12]) - 1) * shade) * (1 + (np.array([1.035, 1, .945]) - 1) * light)
    film = np.clip(film + np.array([.0004, .0007, .0016]) * shade * smooth(0, .002, luma), 0, 1)
    return np.where(film <= .0031308, film * 12.92, 1.055 * np.maximum(film, 1e-9) ** (1 / 2.4) - .055)


def follow_camera(x, y, heading, size, aspect=16 / 9):
    """Where the game's camera sits (Blender axes) for a visitor at (x, y) who looks along `heading`.

    heading 0 looks at the wall opposite the door; positive turns left, as in the game.
    Returns (place, target, vertical field of view). Furniture is not tested here; check-rooms.mjs does that.
    """
    portrait = aspect < .8
    shoulder = SHOULDER * min(1, aspect)
    yaw = heading
    ahead = np.array([-math.sin(yaw), math.cos(yaw)])
    right = np.array([math.cos(yaw), math.sin(yaw)])
    toward = np.array([*(-ahead * BACK + right * shoulder), RISE])
    reach = float(np.linalg.norm(toward))
    toward /= reach
    boom = reach
    for axis, half in ((0, size[0] / 2), (1, size[2] / 2)):
        if abs(toward[axis]) > 1e-6:
            wall = math.copysign(half - .2, toward[axis])
            boom = min(boom, max(.1, (wall - (x, y)[axis]) / toward[axis] - .04))
    boom = min(boom, (size[1] - .2 - EYE) / toward[2] - .04)
    place = np.array([x, y, EYE]) + toward * boom
    aside = shoulder * boom / reach
    target = np.array([x + right[0] * aside, y + right[1] * aside, EYE + .5 - (.6 if portrait else AIM_DROP)])
    return place, target, 70 if portrait else FOV
