"""The campus kit: named finishes, module contract and evening previews.

A module is a file next to this one that exposes build(kit) and returns a collection:

    from architecture import CORNICE

    def build(kit):
        width, height, depth = kit.size("institute")
        m = kit.module("Institute")
        with m.face("front", width, depth):
            m.wall("Limestone", -width / 2, width / 2, 0, height, [(0, 0, 2.2, 3.05)])
            m.door()
        m.sign_and_door("Institute", depth)
        return kit.finish(m)

Building-local axes: origin at the footprint centre on the ground, X right as seen
from the plaza, Z up, and the door faces -Y in Blender, which exports as +Z in glTF.
Preview and export through campus.py. Art direction and budgets are in STYLE.md.
"""
import json
import math
from pathlib import Path
import subprocess
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from architecture import Module  # noqa: E402

ROOT = HERE.parents[3]
TEXTURES = ROOT / "art/exports/universe/textures"
# Nothing darkens these with baked occlusion: they are light sources, glass or lit pictures.
UNSHADED = ("Rooms", "Clear glass", "Warm glass", "Blue glass", "Amber light", "Light wash", "Distant facade")
# Light the preview like src/universe/Dusk.tsx, so what passes here passes in the game.
SUN_FROM, SUN_COLOR, SUN_POWER = Vector((-24, 20, 11)), "ff9a5c", 2.9
FILL_FROM, FILL_COLOR, FILL_POWER = Vector((14, -22, 12)), "8fa6ff", 1.2
SKY_LEVEL = 0.17


def linear(hex_color):
    hex_color = hex_color.lstrip("#")
    channels = (int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels)


def read_layout():
    """Building sizes, positions and planting straight from src/universe/buildings.ts."""
    script = ('import { buildings, planting, lamps } from "./src/universe/buildings.ts";'
              "console.log(JSON.stringify({ buildings, planting, lamps }));")
    result = subprocess.run(["node", "--disable-warning=ExperimentalWarning", "--input-type=module", "-e", script],
                            cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


class Kit:
    def __init__(self, sky=None):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.unit_settings.system = "METRIC"
        self.table = json.loads((HERE / "materials.json").read_text())["materials"]
        self.tiles = {name: entry["tile"] for name, entry in self.table.items()}
        self.materials = {name: self._material(name, entry) for name, entry in self.table.items()}
        self.layout = read_layout()
        self.buildings = {item["id"]: item for item in self.layout["buildings"]}
        # Tree and lamp positions as Blender (x, y). The game's z axis is Blender's -y.
        self.planting = [(x, -z) for x, z in self.layout["planting"]]
        self.lamps = [(x, -z) for x, z in self.layout["lamps"]]
        self.modules = {}
        self.sky = sky

    def size(self, building):
        """(width, height, depth) of a footprint. Width and depth are fixed; height is only a guide."""
        return tuple(self.buildings[building]["size"])

    def module(self, name):
        self.modules[name] = Module(name, self.tiles)
        return self.modules[name]

    def finish(self, module, occlusion=True):
        """Check the rooms, bake occlusion, write the meshes and return the module's collection."""
        size = next((item["size"] for item in self.buildings.values() if item["title"] == module.name), None)
        problems = module.check_rooms((size[0], size[2]) if size else None)
        if problems:
            raise ValueError(f"{module.name}: " + "; ".join(dict.fromkeys(problems)))
        if occlusion and "--fast" not in sys.argv:
            module.bake_occlusion(UNSHADED)
        group = bpy.data.collections.new(module.name)
        bpy.context.scene.collection.children.link(group)
        module.write(group, self.materials)
        for name, position in module.anchors:
            empty = bpy.data.objects.new(name, None)
            empty.location = position
            group.objects.link(empty)
        high, low = module.triangles("High"), module.triangles("Low")
        group["triangles_high"], group["triangles_low"] = high, low
        finishes = {finish for _, finish in module.groups}
        print(f"[campus] {module.name}: High {high} triangles, Low {low}, {len(finishes)} finishes")
        return group

    # ---- preview materials ----

    def _image(self, tree, name, color):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(str(TEXTURES / f"{name}.webp"), check_existing=True)
        node.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
        return node

    def _material(self, name, entry):
        material = bpy.data.materials.new(name)
        material.diffuse_color = (*linear(entry["color"]), 1)
        material.use_nodes = True
        tree = material.node_tree
        nodes, link = tree.nodes, tree.links.new
        shader = nodes["Principled BSDF"]
        output = nodes["Material Output"]
        tint = nodes.new("ShaderNodeVertexColor")
        tint.layer_name = "Tint"

        def multiply(a, b):
            node = nodes.new("ShaderNodeMix")
            node.data_type, node.blend_type = "RGBA", "MULTIPLY"
            node.inputs[0].default_value = 1
            for socket, value in ((node.inputs[6], a), (node.inputs[7], b)):
                if isinstance(value, tuple):
                    socket.default_value = value
                else:
                    link(value, socket)
            return node.outputs[2]

        color = multiply(tint.outputs["Color"], (*linear(entry["color"]), 1))
        image = self._image(tree, entry["map"], True) if "map" in entry else None
        if image:
            color = multiply(image.outputs["Color"], color)
        if entry.get("unlit"):
            return self._unlit(material, entry, color, output)
        link(color, shader.inputs["Base Color"])
        shader.inputs["Roughness"].default_value = entry["roughness"]
        shader.inputs["Metallic"].default_value = entry["metalness"]
        if "normalMap" in entry:
            bump = nodes.new("ShaderNodeNormalMap")
            link(self._image(tree, entry["normalMap"], False).outputs["Color"], bump.inputs["Color"])
            link(bump.outputs["Normal"], shader.inputs["Normal"])
        if "armMap" in entry:
            split = nodes.new("ShaderNodeSeparateColor")
            link(self._image(tree, entry["armMap"], False).outputs["Color"], split.inputs["Color"])
            scale = nodes.new("ShaderNodeMath")
            scale.operation = "MULTIPLY"
            scale.inputs[1].default_value = entry["roughness"]
            link(split.outputs["Green"], scale.inputs[0])
            link(scale.outputs["Value"], shader.inputs["Roughness"])
        if "emissive" in entry:
            shader.inputs["Emission Color"].default_value = (*linear(entry["emissive"]), 1)
            shader.inputs["Emission Strength"].default_value = entry["emissiveIntensity"]
            if "emissiveMap" in entry:
                link(self._image(tree, entry["emissiveMap"], True).outputs["Color"], shader.inputs["Emission Color"])
        if "alphaTest" in entry:
            cut = nodes.new("ShaderNodeMath")
            cut.operation = "GREATER_THAN"
            cut.inputs[1].default_value = entry["alphaTest"]
            link(image.outputs["Alpha"], cut.inputs[0])
            link(cut.outputs["Value"], shader.inputs["Alpha"])
        if "opacity" in entry:
            facing = nodes.new("ShaderNodeFresnel")
            facing.inputs["IOR"].default_value = 1.5
            ramp = nodes.new("ShaderNodeMapRange")
            ramp.inputs["To Min"].default_value = entry["opacity"]
            ramp.inputs["To Max"].default_value = entry["fresnelOpacity"]
            link(facing.outputs["Fac"], ramp.inputs["Value"])
            clear, mix = nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeMixShader")
            link(ramp.outputs["Result"], mix.inputs[0])
            link(clear.outputs[0], mix.inputs[1])
            link(shader.outputs[0], mix.inputs[2])
            link(mix.outputs[0], output.inputs["Surface"])
            material.surface_render_method = "BLENDED"
        material.use_backface_culling = not entry.get("doubleSided", False)
        return material

    @staticmethod
    def _unlit(material, entry, color, output):
        nodes, link = material.node_tree.nodes, material.node_tree.links.new
        glow = nodes.new("ShaderNodeEmission")
        link(color, glow.inputs["Color"])
        glow.inputs["Strength"].default_value = entry["intensity"]
        result = glow.outputs[0]
        if entry.get("additive"):
            clear, both = nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeAddShader")
            link(glow.outputs[0], both.inputs[0])
            link(clear.outputs[0], both.inputs[1])
            result = both.outputs[0]
            material.surface_render_method = "BLENDED"
        link(result, output.inputs["Surface"])
        material.use_backface_culling = True
        return material

    # ---- preview scene ----

    def preview(self, module, out, bounds, views=("eye", "three-quarter"), tier="High", facing=0.0, resolution=(1280, 720), ground=True, label=None):
        """Render a finished module at dusk.

        bounds: (width, height, depth) to frame. facing: the building's yaw, so the sun falls as in the game.
        views: "eye" (1.65 m, 50 mm), "three-quarter", "close" (a visitor at the door) or
        a (name, camera, target, lens) tuple. Returns the image paths.
        """
        out = Path(out)
        out.mkdir(parents=True, exist_ok=True)
        scene = bpy.context.scene
        self._show_tier(tier)
        self._light(module, facing)
        if ground:
            self._ground()
        if label:
            self._sign(label, bounds)
        self._figure((bounds[0] * 0.30, -bounds[2] / 2 - 1.3, 0))
        self._render_settings(scene, resolution)
        paths = []
        for view in views:
            name, place, target, lens, shift = self._view(view, bounds, resolution)
            data = bpy.data.cameras.new(name)
            data.lens, data.shift_y, data.clip_end = lens, shift, 400
            camera = bpy.data.objects.new(name, data)
            camera.location = place
            camera.rotation_euler = (Vector(target) - Vector(place)).to_track_quat("-Z", "Y").to_euler()
            scene.collection.objects.link(camera)
            scene.camera = camera
            path = out / f"{module.name.lower()}-{name}{'' if tier == 'High' else '-low'}.png"
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            paths.append(path)
            print(f"[campus] wrote {path}")
        return paths

    @staticmethod
    def _view(view, bounds, resolution):
        width, height, depth = bounds
        front, half_width = -depth / 2, 36 / 2 / 50
        half_height = half_width * resolution[1] / resolution[0]
        if view == "eye":
            distance = max(width * 0.60 / half_width, height * 0.62 / half_height, 6)
            # A shift lens keeps verticals upright, as an architectural photographer would.
            shift = (height * 0.46 - 1.65) / (2 * half_width * distance)
            return "eye", (0, front - distance, 1.65), (0, 0, 1.65), 50, max(0, shift)
        if view == "three-quarter":
            distance = max(width, height * 1.5, depth) * 1.75
            place = (distance * 0.62, front - distance * 0.78, height * 0.55 + 2.2)
            return "three-quarter", place, (0, front * 0.35, height * 0.42), 40, 0
        if view == "close":
            return "close", (-1.6, front - 4.4, 1.65), (0.5, front, 2.1), 28, 0
        name, place, target, lens = view
        return name, place, target, lens, 0

    @staticmethod
    def _show_tier(tier):
        hidden = "LowOnly" if tier == "High" else "HighOnly"
        for item in bpy.data.objects:
            if "tier" in item:
                item.hide_render = item["tier"] == hidden

    def _light(self, module, facing):
        scene = bpy.context.scene
        world = bpy.data.worlds.new("Dusk")
        scene.world = world
        world.use_nodes = True
        nodes, link = world.node_tree.nodes, world.node_tree.links.new
        background = nodes["Background"]
        if self.sky:
            sky = nodes.new("ShaderNodeTexEnvironment")
            sky.image = bpy.data.images.load(str(self.sky))
            pixels = np.array(sky.image.pixels[:], dtype=np.float32).reshape(-1, 4)[:, :3]
            background.inputs["Strength"].default_value = SKY_LEVEL / float(np.median(pixels.mean(-1)))
            mapping, place, cool = nodes.new("ShaderNodeMapping"), nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeMix")
            mapping.inputs["Rotation"].default_value.z = 2.3 + facing
            cool.data_type, cool.blend_type = "RGBA", "MULTIPLY"
            cool.inputs[0].default_value = 1
            cool.inputs[7].default_value = (0.62, 0.78, 1.25, 1)
            link(place.outputs["Generated"], mapping.inputs["Vector"])
            link(mapping.outputs["Vector"], sky.inputs["Vector"])
            link(sky.outputs["Color"], cool.inputs[6])
            link(cool.outputs[2], background.inputs["Color"])
        else:
            background.inputs["Color"].default_value = (0.07, 0.085, 0.14, 1)
        for origin, color, power in ((SUN_FROM, SUN_COLOR, SUN_POWER), (FILL_FROM, FILL_COLOR, FILL_POWER)):
            data = bpy.data.lights.new("Sun", "SUN")
            data.energy, data.color, data.angle, data.specular_factor = power, linear(color), 0.03, 0.25
            item = bpy.data.objects.new("Sun", data)
            aim = Matrix.Rotation(-facing, 3, "Z") @ origin
            item.rotation_euler = aim.to_track_quat("Z", "Y").to_euler()
            scene.collection.objects.link(item)
        for position, power, color, radius in module.lights:
            data = bpy.data.lights.new("Lamp", "POINT")
            data.energy, data.color, data.shadow_soft_size, data.specular_factor = power, linear(color), radius, 0.2
            item = bpy.data.objects.new("Lamp", data)
            item.location = position
            scene.collection.objects.link(item)

    def _ground(self):
        """Wet paving, standing in for the runtime's puddle shader."""
        module = Module("Preview ground", self.tiles)
        module.slab("Paving", [(-60, -60), (60, -60), (60, 60), (-60, 60)], -0.005)
        group = bpy.data.collections.new("Preview ground")
        bpy.context.scene.collection.children.link(group)
        module.write(group, self.materials)
        material = self.materials["Paving"].copy()
        nodes, link = material.node_tree.nodes, material.node_tree.links.new
        shader = nodes["Principled BSDF"]
        puddles, place, ramp = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeMapRange")
        puddles.inputs["Scale"].default_value = 0.35
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.42, 0.60
        ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 0.42, 0.10
        link(place.outputs["Object"], puddles.inputs["Vector"])
        link(puddles.outputs["Fac"], ramp.inputs["Value"])
        link(ramp.outputs["Result"], shader.inputs["Roughness"])
        for item in group.objects:
            item.data.materials[0] = material

    def _figure(self, place):
        """A 1.75 m person, for scale."""
        module = Module("Preview figure", self.tiles)
        module.lathe("Blackened steel", ((0.12, 0), (0.14, 0.45), (0.17, 0.92), (0.16, 1.05), (0.20, 1.32), (0.19, 1.40), (0.13, 1.46), (0.055, 1.49), (0.055, 1.53),
                                          (0.085, 1.57), (0.098, 1.63), (0.085, 1.70), (0.05, 1.74), (0.0, 1.75)), place, 16)
        group = bpy.data.collections.new("Preview figure")
        bpy.context.scene.collection.children.link(group)
        module.write(group, self.materials)
        for item in group.objects:
            item.hide_render = item["tier"] == "LowOnly"

    def _sign(self, label, bounds):
        """Stand-in for the plate the game paints: same size, place and layout."""
        title, line = label
        front = -bounds[2] / 2 - 0.328
        cream, orange = bpy.data.materials.new("Sign cream"), bpy.data.materials.new("Sign orange")
        for material, color in ((cream, "f6e9d2"), (orange, "ff6a00")):
            material.use_nodes = True
            shader = material.node_tree.nodes["Principled BSDF"]
            shader.inputs["Base Color"].default_value = (0, 0, 0, 1)
            shader.inputs["Emission Color"].default_value = (*linear(color), 1)
            shader.inputs["Emission Strength"].default_value = 1
        for text, size, z in ((title, 0.46, 3.44), (line, 0.24, 3.13)):
            curve = bpy.data.curves.new(text, "FONT")
            curve.body, curve.size = text, size
            curve.materials.append(cream)
            item = bpy.data.objects.new(text, curve)
            item.location, item.rotation_euler = (-1.42, front, z), (math.pi / 2, 0, 0)
            bpy.context.scene.collection.objects.link(item)
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, front, 2.92), rotation=(math.pi / 2, 0, 0))
        bpy.context.object.scale = (3.2, 0.0625, 1)
        bpy.context.object.data.materials.append(orange)

    @staticmethod
    def _render_settings(scene, resolution):
        scene.render.engine = "BLENDER_EEVEE"
        scene.render.resolution_x, scene.render.resolution_y = resolution
        scene.render.image_settings.file_format = "PNG"
        scene.eevee.taa_render_samples = 48
        scene.eevee.use_raytracing = True
        scene.eevee.use_shadows = True
        scene.eevee.shadow_pool_size, scene.eevee.shadow_resolution_scale = "512", 0.5
        # The game tone-maps with ACES at 1.25 exposure.
        for transform in ("ACES 1.3", "ACES 2.0", "AgX"):
            try:
                scene.view_settings.view_transform = transform
                break
            except TypeError:
                continue
        print(f"[campus] view transform {scene.view_settings.view_transform}")
        scene.view_settings.exposure = math.log2(1.25)
