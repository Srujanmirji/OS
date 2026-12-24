"""Render what stands outside the Institute's left windows, from this project's own campus model.

    PYTHONDONTWRITEBYTECODE=1 Blender -b --factory-startup --python-exit-code 1 --python institute_outlook.py -- CAMPUS_KIT_FOLDER SKY_HDR OUT_FOLDER
    python3 institute_textures.py POLY_HAVEN_FOLDER outlook OUT_FOLDER

Three upright pictures meet at 120 degrees, and a fourth shows the ground between them and the wall. institute.py hangs
them as a half hexagon round the wall's middle, so a visitor sees the same street from any corner of the room.
CAMPUS_KIT_FOLDER is art/source/blender/campus-v2. Nothing in it is changed.
"""
import math
from pathlib import Path
import sys

import bpy

folder, sky, out = sys.argv[sys.argv.index("--") + 1:]
sys.dont_write_bytecode = True
sys.path.insert(0, folder)
from campus import BUILDINGS, LANDSCAPE, build  # noqa: E402
from kit import Kit  # noqa: E402

REACH, EYE, TOP = 7.0, 2.0, 7.0  # Metres from the wall to each picture, and heights above the plaza. institute.py uses the same.
WALL, MIDDLE = -6.6, 22.0  # The Institute's left wall in the campus model.
WIDE = 2 * REACH * math.tan(math.radians(30))


def campus():
    sys.argv.append("--fast")
    kit = Kit(Path(sky))
    for name in (*BUILDINGS, *LANDSCAPE):
        before = set(bpy.data.objects)
        build(kit, name)
        item = kit.buildings.get(BUILDINGS.get(name))
        if not item:
            continue
        holder = bpy.data.objects.new(f"Place {name}", None)
        bpy.context.scene.collection.objects.link(holder)
        holder.location, holder.rotation_euler.z = item["position"], item["facing"]
        for made in set(bpy.data.objects) - before - {holder}:
            if made.parent is None:
                made.parent = holder
    kit._show_tier("High")
    kit._light(next(iter(kit.modules.values())), 0)
    return kit


def shoot(kit, name, size, turn, **lens):
    scene = bpy.context.scene
    kit._render_settings(scene, size)
    scene.view_settings.view_transform = "Standard"  # The game grades the picture again.
    scene.view_settings.exposure = 0
    data = bpy.data.cameras.new(name)
    data.clip_start, data.clip_end, data.sensor_fit = .02, 600, "HORIZONTAL"
    for key, value in lens.items():
        setattr(data, key, value)
    camera = bpy.data.objects.new(name, data)
    camera.location = (WALL, MIDDLE, EYE) if name != "ground" else (WALL - REACH / 2, MIDDLE, EYE)
    camera.rotation_euler = turn
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.filepath = str(Path(out) / f"{name}.png")
    bpy.ops.render.render(write_still=True)


kit = campus()
for index, name in enumerate(("left", "middle", "right")):
    # A camera without a turn looks down; upright and turned a quarter it looks west.
    shoot(kit, name, (1024, round(1024 * TOP / WIDE)), (math.pi / 2, 0, math.pi / 2 + math.radians(60) * (1 - index)),
          angle=math.radians(60), shift_y=(TOP / 2 - EYE) / WIDE)
shoot(kit, "ground", (1024, round(1024 * REACH / (WIDE * 2))), (0, 0, math.pi / 2), type="ORTHO", ortho_scale=WIDE * 2)
