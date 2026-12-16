"""Batch the Sculta PC case by finish while retaining the button and glass."""
from collections import defaultdict
from pathlib import Path
import sys

import bpy

source, destination = map(Path, sys.argv[sys.argv.index("--") + 1:])
if source.resolve() == destination.resolve():
    raise ValueError("Export to a different path.")
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
groups = defaultdict(list)
for obj in bpy.context.scene.objects:
    if obj.type == "MESH" and obj.name not in {"Power_Button"}:
        groups[obj.data.materials[0].name].append(obj)

for finish, name in (
    ("Graphite aluminum", "PC_Enclosure"),
    ("Black heatsink", "PC_Cooling"),
    ("Graphite circuit board", "PC_Mainboard"),
    ("Fan ring", "PC_Fan_Rings"),
    ("Smoked side glass", "Side_Glass"),
):
    parts = groups[finish]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    active = bpy.data.objects.get(name) or parts[0]
    bpy.context.view_layer.objects.active = active
    if len(parts) > 1:
        bpy.ops.object.join()
    active.name = name

bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB",
                          export_animations=False, export_cameras=False, export_lights=False)
