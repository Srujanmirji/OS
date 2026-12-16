"""Build an editable room scene and GLB to a staging directory."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

source = Path(__file__).resolve().parent
project = source.parents[2]
sys.path.insert(0, str(source))
sys.dont_write_bytecode = True

from geometry import collection, world_point
from room import build_room


def review_scene(scene):
    lights = collection("REVIEW_CAMERA_AND_LIGHTS")
    lens = bpy.data.cameras.new("Studio review camera")
    camera = bpy.data.objects.new("Studio review camera", lens)
    camera.location = world_point((1.4, 2.12, 4.4))
    camera.rotation_euler = (Vector(world_point((0,1.12,-.65)))-camera.location).to_track_quat("-Z","Y").to_euler()
    lens.lens = 29
    lights.objects.link(camera)
    scene.camera = camera

    for name, position, target, color, power, size in (
        ("Cove wall wash", (0,2.63,-2.17), (0,1.5,-2.4), (1,.63,.32), 180, 2.5),
        ("Window fill", (2.7,2.25,.18), (0,1.15,-.75), (.61,.77,1), 210, 1.8),
        ("Desk practical", (-.53,1.23,-1.65), (-.30,.76,-1.56), (1,.68,.37), 26, .3),
    ):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy, lamp.color, lamp.size = power, color, size
        obj = bpy.data.objects.new(name, lamp)
        lights.objects.link(obj)
        obj.location = world_point(position)
        obj.rotation_euler = (Vector(world_point(target))-obj.location).to_track_quat("-Z","Y").to_euler()


def main():
    layout_path, output_path = map(Path, sys.argv[sys.argv.index("--") + 1:])
    output = output_path.resolve()
    if output == project / "art/exports/studio" or output == source:
        raise RuntimeError("Export the room into a staging directory first.")
    output.mkdir(parents=True, exist_ok=True)
    layout = json.loads(layout_path.read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.resolution_x, scene.render.resolution_y = 1280, 820
    room = build_room(project, layout["anchors"], layout["blocks"])

    bpy.ops.object.select_all(action="DESELECT")
    for obj in room:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = room[0]
    bpy.ops.export_scene.gltf(
        filepath=str(output / "room.glb"),
        export_format="GLB",
        use_selection=True,
        export_cameras=False,
        export_lights=False,
        export_texcoords=False,
        export_animations=False,
    )
    review_scene(scene)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "studio-room.blend"), compress=True)


if __name__ == "__main__":
    main()
