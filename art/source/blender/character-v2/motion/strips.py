"""Render inspection strips: one row per view, evenly spaced frames, left limbs blue and right limbs orange.

blender -b --factory-startup -P strips.py -- TARGET OUT_DIR [--clips Walk Run] [--frames 8] [--raw a.glb b.glb] [--studio]
TARGET is the baked .blend/.glb. --raw plays Mesh2Motion clips directly on it (same skeleton only).
--studio draws the chair, desk, keyboard, mouse and button and moves the avatar as the site does.
"""
import argparse
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from studio import PROPS, STUDIO_CLIPS, root_offset  # noqa: E402

VIEWS = {"side": (1, 0, 0), "front": (0, -1, 0), "back": (0, 1, 0), "right": (-1, 0, 0), "threeq": (.75, -.75, .25), "over": (-.65, .7, .55), "top": (0, .02, 1)}


def load(path):
    if path.endswith(".blend"):
        bpy.ops.wm.open_mainfile(filepath=path)
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=path)
    rigs = [o for o in bpy.data.objects if o.type == "ARMATURE" and "pelvis" in o.data.bones]
    if len(rigs) != 1:
        raise SystemExit(f"Expected one armature with a pelvis bone, found {len(rigs)}")
    return rigs[0]


def tint(rig):
    """Colour vertices by side so crossing limbs stay readable."""
    for obj in bpy.data.objects:
        if obj.type != "MESH" or obj.find_armature() != rig:
            continue
        side = {g.index: g.name[-2:] for g in obj.vertex_groups}
        layer = obj.data.color_attributes.new("side", "FLOAT_COLOR", "POINT")
        for v in obj.data.vertices:
            left = sum(g.weight for g in v.groups if side[g.group] == "_l")
            right = sum(g.weight for g in v.groups if side[g.group] == "_r")
            base = np.array((.62, .6, .57))
            layer.data[v.index].color = (*(base + left * (np.array((.12, .3, .62)) - base)
                                           + right * (np.array((.8, .36, .08)) - base)), 1)
        obj.data.color_attributes.active_color = layer


def stage(studio):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "VERTEX"
    scene.display.shading.show_cavity = True
    scene.display.render_aa = "8"
    scene.display.shading.background_type = "VIEWPORT"
    scene.display.shading.background_color = (.93, .93, .92)
    scene.render.image_settings.file_format = "PNG"
    bpy.ops.mesh.primitive_plane_add(size=6 if studio else 3)
    bpy.context.object.location.z = -.0005
    for name, (centre, size) in PROPS.items() if studio else ():
        bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
        bpy.context.object.scale = size
        bpy.context.object.name = name
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    camera.data.type = "ORTHO"
    scene.collection.objects.link(camera)
    scene.camera = camera
    return scene


def pixels(path):
    image = bpy.data.images.load(str(path))
    data = np.empty(image.size[0] * image.size[1] * 4, "f4")
    image.pixels.foreach_get(data)
    data = data.reshape(image.size[1], image.size[0], 4)
    bpy.data.images.remove(image)
    return data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("target")
    parser.add_argument("out", type=Path)
    parser.add_argument("--clips", nargs="*")
    parser.add_argument("--raw", nargs="*", default=[])
    parser.add_argument("--frames", type=int, default=8)
    parser.add_argument("--views", nargs="*", default=["side", "front"])
    parser.add_argument("--studio", action="store_true")
    parser.add_argument("--range", nargs=2, type=float, default=(0, 1))
    parser.add_argument("--material", action="store_true", help="show the painted textures")
    parser.add_argument("--zoom", type=float, help="width of the view in metres")
    parser.add_argument("--aim", nargs=3, type=float, help="point to look at")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    args.out.mkdir(parents=True, exist_ok=True)
    rig = load(args.target)
    for path in args.raw:
        before = set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=path)
        (set(bpy.data.actions) - before).pop().name = Path(path).stem
    for obj in list(bpy.data.objects):
        if obj != rig and not (obj.type == "MESH" and obj.find_armature() == rig):
            bpy.data.objects.remove(obj)
    if not args.material:
        tint(rig)
    scene = stage(args.studio)
    if args.material:
        scene.display.shading.color_type = "TEXTURE"
    home = rig.location.copy()
    width, height = (300, 330) if args.studio else (170, 330)
    for clip in [Path(p).stem for p in args.raw] or args.clips or [a.name for a in bpy.data.actions]:
        action = bpy.data.actions[clip]
        rig.animation_data_create().action = action
        rig.animation_data.action_slot = action.slots[0]
        for track in rig.animation_data.nla_tracks:
            track.mute = True
        first, last = action.frame_range
        rows = []
        for view in args.views:
            cells = []
            for i in range(args.frames):
                p = args.range[0] + (args.range[1] - args.range[0]) * i / max(1, args.frames - 1)
                frame = first + (last - first) * p
                scene.frame_set(int(frame), subframe=frame % 1)
                rig.location = home + (Vector(root_offset(clip, p)) if args.studio and clip in STUDIO_CLIPS else Vector())
                focus = Vector((-.15, -.45, .86)) if args.studio else Vector((0, 0, .93))
                focus = Vector(args.aim) if args.aim else focus
                direction = Vector(VIEWS[view]).normalized()
                scene.camera.location = focus + direction * 6
                scene.camera.rotation_euler = direction.to_track_quat("Z", "Y").to_euler()
                scene.camera.data.ortho_scale = args.zoom or (2.05 if args.studio else 1.95)
                scene.render.resolution_x, scene.render.resolution_y = width, height
                scene.render.filepath = str(args.out / "_cell.png")
                bpy.ops.render.render(write_still=True)
                cells.append(pixels(args.out / "_cell.png"))
            rows.insert(0, np.concatenate(cells, 1))
        sheet = np.concatenate(rows, 0)
        image = bpy.data.images.new("strip", sheet.shape[1], sheet.shape[0])
        image.pixels.foreach_set(sheet.ravel())
        image.filepath_raw, image.file_format = str(args.out / f"{clip}.png"), "PNG"
        image.save()
        print("strip", args.out / f"{clip}.png")
    (args.out / "_cell.png").unlink(missing_ok=True)


if __name__ == "__main__":
    main()
