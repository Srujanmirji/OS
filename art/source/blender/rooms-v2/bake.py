"""Cycles: the lightmap bake and previews that look like the game.

The lightmap stores B = E / pi, the light a white matte surface would send back (Cycles' diffuse pass
without colour). encode() squeezes it into 8 bits as t = sqrt(B / (B + 1)), which spends its steps evenly
from deep shade to a lamp's hot spot. The shader undoes it with B = t2 / (1 - t2); three.js then wants
irradiance, so it adds pi * B. See STYLE.md for the test that proves this.
"""
import math
from pathlib import Path
import tempfile
import time

import bpy
import numpy as np

from grade import EXPOSURE, develop, follow_camera
from kit import finished, is_lit, matte, place_lights
from unwrap import unwrap


def encode(light):
    return np.sqrt(np.maximum(light, 0) / (np.maximum(light, 0) + 1))


def use_gpu(scene):
    settings = bpy.context.preferences.addons["cycles"].preferences
    settings.compute_device_type = "METAL"
    settings.refresh_devices()
    for device in settings.devices:
        device.use = device.type == "METAL"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU" if any(device.use for device in settings.devices) else "CPU"
    print(f"[rooms] Cycles on {scene.cycles.device}")


class Stage:
    """One tier of a room as Blender objects: a single lit mesh, plus one per glowing or clear finish."""

    def __init__(self, room, lightmap_px):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.room, self.px = room, lightmap_px
        scene = self.scene = bpy.context.scene
        use_gpu(scene)
        scene.world = bpy.data.worlds.new("Dark")
        scene.world.use_nodes = True
        scene.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0, 0, 0, 1)
        scene.cycles.max_bounces = 10
        scene.cycles.diffuse_bounces = 8
        scene.cycles.sample_clamp_indirect = 6
        scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
        entry = lambda name: room.finishes[name.partition("#")[0]]
        self.lit = [name for name in sorted(room.groups) if is_lit(entry(name))]
        self.clear = [name for name in sorted(room.groups) if not is_lit(entry(name))]
        self._chart()
        self.mesh = self._object("Lit", self.lit, self.uv1)
        for name in self.clear:
            item = self._object(name, [name])
            # Lamps in the kit do the lighting. Their glowing parts are only looked at.
            item.visible_diffuse = item.visible_shadow = item.visible_transmission = False
        self.bakes = [matte(name, entry(name)) for name in self.lit]
        self.views = [finished(name, entry(name)) for name in self.lit]
        for name in self.clear:
            bpy.data.objects[name].data.materials[0] = finished(name, entry(name))
        place_lights(room)

    def _gather(self, names):
        points, normals, uvs, tints, faces, slots, parts, density = [], [], [], [], [], [], [], []
        for slot, name in enumerate(names):
            group, start = self.room.groups[name], len(points)
            points += group.points
            normals += group.normals
            uvs += group.uvs
            tints += group.tints
            parts += group.parts
            density += group.density
            faces += [tuple(start + i for i in face) for face in group.faces]
            slots += [slot] * len(group.faces)
        return points, normals, uvs, tints, faces, slots, np.array(parts, dtype=np.int64), np.array(density)

    def _chart(self):
        points, _, _, _, faces, _, parts, density = self._gather(self.lit)
        started = time.time()
        self.uv1, self.texels, count = unwrap(np.array([tuple(p) for p in points]), faces, parts, density, self.px)
        print(f"[rooms] {count} charts at {self.texels:.0f} texels per metre in {time.time() - started:.1f} s")

    def _object(self, title, names, uv1=None):
        points, normals, uvs, tints, faces, slots, _, _ = self._gather(names)
        mesh = bpy.data.meshes.new(title)
        mesh.from_pydata(points, [], faces)
        corners = [i for face in faces for i in face]
        layer = mesh.uv_layers.new(name="UVMap")
        layer.data.foreach_set("uv", [value for i in corners for value in uvs[i]])
        color = mesh.color_attributes.new("Tint", "FLOAT_COLOR", "POINT")
        color.data.foreach_set("color", [value for tint in tints for value in (*tint, 1.0)])
        for _ in names:
            mesh.materials.append(None)
        mesh.polygons.foreach_set("material_index", slots)
        mesh.normals_split_custom_set_from_vertices(normals)
        if uv1 is not None:
            second = mesh.uv_layers.new(name="Lightmap")
            second.data.foreach_set("uv", uv1.ravel())
            mesh.uv_layers["UVMap"].active_render = True
        item = bpy.data.objects.new(title, mesh)
        self.scene.collection.objects.link(item)
        return item

    def dress(self, materials):
        # Never materials.clear(): it also resets every face to the first material.
        slots = self.mesh.data.materials
        for index, material in enumerate(materials):
            if index < len(slots):
                slots[index] = material
            else:
                slots.append(material)

    # ---- lightmap ----

    def lightmap(self, samples):
        """Denoised B as float rows, bottom row first."""
        started, px = time.time(), self.px
        self.dress(self.bakes)
        target = bpy.data.images.new("Lightmap", px, px, float_buffer=True, is_data=True)
        target.pixels.foreach_set(np.full(px * px * 4, -1, np.float32))
        for material in self.bakes:
            node = material.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = target
            material.node_tree.nodes.active = node
            node.select = True
        self.mesh.data.uv_layers.active = self.mesh.data.uv_layers["Lightmap"]
        for item in bpy.context.selected_objects:
            item.select_set(False)
        self.mesh.select_set(True)
        bpy.context.view_layer.objects.active = self.mesh
        self.scene.cycles.samples = samples
        self.scene.cycles.use_adaptive_sampling = False
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=0, use_clear=False)
        pixels = np.zeros(px * px * 4, np.float32)
        target.pixels.foreach_get(pixels)
        light = pixels.reshape(px, px, 4)[..., :3]
        # Texels sealed inside furniture bake to black. Treat them as empty, or they leak out along its foot.
        covered = light.max(-1) > 1e-5
        print(f"[rooms] baked {px} px at {samples} samples in {time.time() - started:.0f} s, {covered.mean():.0%} used, "
              f"median {np.median(light[covered]):.3f}, brightest {np.percentile(light[covered], 99.9):.1f}")
        return fill(denoise(self.scene, fill(light, covered)), covered)

    # ---- previews ----

    def render(self, out, name, place, target, fov, size=(1280, 720), samples=160):
        """Save the frame as linear .npy and as a PNG through the game's film."""
        scene = self.scene
        self.dress(self.views)
        data = bpy.data.cameras.new(name)
        data.sensor_fit, data.angle, data.clip_start = "VERTICAL", math.radians(fov), 0.05
        camera = bpy.data.objects.new(name, data)
        camera.location = place
        from mathutils import Vector
        camera.rotation_euler = (Vector(target) - Vector(place)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(camera)
        scene.camera = camera
        scene.render.resolution_x, scene.render.resolution_y = size
        scene.cycles.samples, scene.cycles.use_denoising = samples, True
        scene.cycles.use_adaptive_sampling = True
        out = Path(out)
        out.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory() as folder:
            frame = still(scene, Path(folder) / "frame.exr")
        np.save(out / f"{name}.npy", frame[::-1])
        save_png(develop(frame, EXPOSURE.get(self.room.identity, 1.3)), out / f"{name}.png")
        print(f"[rooms] wrote {out / name}.png")

    def views_from(self, out, plan, aspect=16 / 9, **options):
        """plan: "door", a spot's name, or a custom (name, place, target, fov)."""
        for view in plan:
            if isinstance(view, tuple):
                self.render(out, *view, **options)
                continue
            _, _, depth = self.room.size
            x, y, heading = 0, -depth / 2 + 3.4, 0
            if view != "door":
                spot = self.room.spots[view]
                x, y, heading = spot["position"][0], -spot["position"][2], spot["yaw"]
            self.render(out, view.replace(" ", "-"), *follow_camera(x, y, heading, self.room.size, aspect), **options)


def still(scene, path):
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    width, height = image.size
    pixels = np.zeros(width * height * image.channels, np.float32)
    image.pixels.foreach_get(pixels)
    result = pixels.reshape(height, width, image.channels)[..., :3].copy()
    bpy.data.images.remove(image)
    return result


def save_png(rows, path):
    """sRGB rows, bottom first."""
    height, width = rows.shape[:2]
    image = bpy.data.images.new("png", width, height, is_data=True)
    image.pixels.foreach_set(np.concatenate((rows, np.ones((height, width, 1))), 2).astype(np.float32).ravel())
    image.filepath_raw, image.file_format = str(path), "PNG"
    image.save()
    bpy.data.images.remove(image)


def grow(light, covered):
    """Give every empty texel beside a chart the mean of its lit neighbours."""
    color, count = np.zeros_like(light), np.zeros(covered.shape, np.float32)
    for shift in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        near = np.roll(covered, shift, (0, 1))
        color += np.where(near[..., None], np.roll(light, shift, (0, 1)), 0)
        count += near
    rim = ~covered & (count > 0)
    return np.where(rim[..., None], color / np.maximum(count, 1)[..., None], light), covered | rim


def fill(light, covered):
    """Grow charts into the empty texels, so filtering and WebP never pull in black.

    First two texels outwards, each chart from its own edge: the coarse steps below average whole blocks, neighbours
    included, and left on their own they drew dotted lines along window bars, folds and mouldings.
    """
    for _ in range(2):
        light, covered = grow(light, covered)
    levels = [(np.where(covered[..., None], light, 0), covered.astype(np.float32))]
    while levels[-1][1].shape[0] > 1:
        color, weight = levels[-1]
        half = lambda grid: grid.reshape(grid.shape[0] // 2, 2, grid.shape[1] // 2, 2, *grid.shape[2:]).sum((1, 3))
        total = half(weight)
        summed = half(color * weight[..., None])
        levels.append((summed / np.maximum(total, 1e-6)[..., None], np.minimum(total, 1)))
    color = levels[-1][0]
    for fine, weight in reversed(levels[:-1]):
        color = color.repeat(2, 0).repeat(2, 1)
        color = np.where(weight[..., None] > 0, fine, color)
    return color.astype(np.float32)


def denoise(scene, light):
    """Intel Open Image Denoise through the compositor, on the lightmap itself."""
    px = light.shape[0]
    source = bpy.data.images.new("Noisy", px, px, float_buffer=True, is_data=True)
    source.pixels.foreach_set(np.concatenate((light, np.ones((px, px, 1), np.float32)), 2).ravel())
    tree = bpy.data.node_groups.new("Denoise", "CompositorNodeTree")
    tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    picture, clean = tree.nodes.new("CompositorNodeImage"), tree.nodes.new("CompositorNodeDenoise")
    output = tree.nodes.new("NodeGroupOutput")
    picture.image = source
    clean.inputs["HDR"].default_value = True
    tree.links.new(picture.outputs["Image"], clean.inputs["Image"])
    tree.links.new(clean.outputs["Image"], output.inputs[0])
    scene.compositing_node_group = tree
    camera = bpy.data.objects.new("Unused", bpy.data.cameras.new("Unused"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.resolution_x = scene.render.resolution_y = px
    samples, scene.cycles.samples = scene.cycles.samples, 1
    with tempfile.TemporaryDirectory() as folder:
        result = still(scene, Path(folder) / "clean.exr")
    scene.compositing_node_group = None
    scene.cycles.samples = samples
    bpy.data.objects.remove(camera)
    bpy.data.node_groups.remove(tree)
    bpy.data.images.remove(source)
    return np.maximum(result, 0)
