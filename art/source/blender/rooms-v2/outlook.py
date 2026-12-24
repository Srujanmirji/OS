"""Render the view behind the windows: this project's own plaza at dusk, a little out of focus.

    PYTHONDONTWRITEBYTECODE=1 Blender -b --factory-startup --python-exit-code 1 --python outlook.py -- CAMPUS_KIT_FOLDER SKY_HDR OUT.png [x,y,z tx,ty,tz]
    python3 textures.py --outlook OUT.png

CAMPUS_KIT_FOLDER is art/source/blender/campus-v2. Nothing in it is changed.
The PNG holds linear light with an sRGB curve and no film look, because the game grades it again.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

folder, sky, out, *view = sys.argv[sys.argv.index("--") + 1:]
sys.dont_write_bytecode = True
sys.path.insert(0, folder)
from campus import BUILDINGS, LANDSCAPE, build  # noqa: E402
from kit import Kit  # noqa: E402

place, target = ([tuple(float(v) for v in item.split(",")) for item in view] or [(0, -30, 4), (0, 0, 5)])
sys.argv.append("--fast")
kit = Kit(Path(sky))
for name in (*BUILDINGS, *LANDSCAPE):
    before = set(bpy.data.objects)
    build(kit, name)
    item = kit.buildings.get(BUILDINGS.get(name))
    if item:
        holder = bpy.data.objects.new(f"Place {name}", None)
        bpy.context.scene.collection.objects.link(holder)
        # campus.py keeps building positions in Blender axes already.
        holder.location, holder.rotation_euler.z = item["position"], item["facing"]
        for made in set(bpy.data.objects) - before - {holder}:
            if made.parent is None:
                made.parent = holder
kit._show_tier("High")
kit._light(next(iter(kit.modules.values())), 0)
scene = bpy.context.scene
kit._render_settings(scene, (1536, 492))
scene.view_settings.view_transform = "Standard"
scene.view_settings.exposure = 0
data = bpy.data.cameras.new("Window")
data.angle, data.clip_end = math.radians(84), 600
camera = bpy.data.objects.new("Window", data)
camera.location = place
camera.rotation_euler = (Vector(target) - Vector(place)).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(camera)
scene.camera = camera
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
