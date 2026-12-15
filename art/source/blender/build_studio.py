"""Rebuild the editable studio scene and independent runtime GLBs."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector


source = Path(__file__).resolve().parent
project = source.parents[2]
sys.path.insert(0, str(source))
sys.dont_write_bytecode = True

from avatar import build_avatar
from room import build_room


def export_selected(objects, path, animate=False):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_cameras=False,
        export_texcoords=False,
        export_lights=False,
        export_animations=animate,
        export_animation_mode="NLA_TRACKS",
        export_yup=True,
    )


def review_setup(scene):
    review = bpy.data.collections.new("REVIEW_LIGHTS_AND_CAMERA")
    scene.collection.children.link(review)
    focus = Vector((0, 0.6, 1.1))
    view = bpy.data.cameras.new("Studio review lens")
    camera = bpy.data.objects.new("Studio Review", view)
    camera.location = (2.15, -3.9, 2.45)
    camera.rotation_euler = (focus - camera.location).to_track_quat("-Z", "Y").to_euler()
    view.lens = 31
    review.objects.link(camera)
    scene.camera = camera
    for name, location, power, color, size in (
        ("Warm key", (-2.2, -1.2, 2.8), 420, (1.0, 0.78, 0.57), 3.0),
        ("Cool studio fill", (1.8, 0.8, 2.7), 180, (0.63, 0.78, 1.0), 2.0),
    ):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.energy = power
        lamp.color = color
        lamp.shape = "DISK"
        lamp.size = size
        light = bpy.data.objects.new(name, lamp)
        review.objects.link(light)
        light.location = location
        light.rotation_euler = (focus - light.location).to_track_quat("-Z", "Y").to_euler()


def main():
    arguments = sys.argv[sys.argv.index("--") + 1:]
    if len(arguments) != 1:
        raise RuntimeError("Expected the generated world-layout JSON path.")
    layout = json.loads(Path(arguments[0]).read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    scene.render.fps = 30
    scene.frame_end = 90
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 800

    exports = project / "art/exports/studio"
    exports.mkdir(parents=True, exist_ok=True)
    room = build_room(project, layout["anchors"], layout["blocks"])
    export_selected(room, exports / "room.glb")
    rig, mesh = build_avatar()
    # A GLB skinned mesh is a scene root. Its armature modifier still links the skin.
    mesh.parent = None
    export_selected([rig, mesh], exports / "avatar.glb", animate=True)
    mesh.parent = rig

    bpy.ops.object.select_all(action="DESELECT")
    # Keep the character visible near the spawn point in the editable scene.
    rig.location.y = -2
    review_setup(scene)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(source / "studio.blend"))


main()
