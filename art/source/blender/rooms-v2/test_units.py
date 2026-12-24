"""Checks kit.game_lights against Cycles: a lamp 2 m above a white floor, direct light only.

    Blender -b --factory-startup --python-exit-code 1 --python test_units.py
"""
import math
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bake import Stage  # noqa: E402
from kit import Room, load_finishes  # noqa: E402

for kind in ("lamp", "spotlight", "area"):
    room = Room("units", (4, 4, 4), load_finishes(), True)
    room.slab("Test grey", [(-2, -2), (2, -2), (2, 2), (-2, 2)], 0)
    white = (1, 1, 1)
    if kind == "lamp":
        room.lamp((0, 0, 2), 100, white, 0.02, avatar=True)
    elif kind == "spotlight":
        room.spotlight((0, 0, 2), (0, 0, 0), 100, 80, 0.1, white, 0.02, avatar=True)
    else:
        room.area((0, 0, 2), (0, 0, 0), (0.1, 0.1), 100, white, avatar=True)
    light = Stage(room, 64).lightmap(256)
    found, expected = float(light[31:33, 31:33].mean()), room.game_lights()[0]["candela"] / 2 ** 2 / math.pi
    print(f"[units] {kind}: baked {found:.4f}, three.js {expected:.4f}, ratio {found / expected:.3f}")
    if abs(found / expected - 1) > 0.05:
        raise SystemExit("kit.game_lights no longer matches Cycles.")
