"""A room under construction: finishes, lights, colliders, reading spots and boards.

    def build(room):
        width, height, depth = room.size
        with room.wall("back"):
            bookcase(room, x=-2.4, width=1.6)
        room.lamp((0, 0, 2.6), 60, radius=0.12)

Everything a room needs to tell the game goes through these methods, so the drawn furniture and its
colliders cannot drift apart. Positions are metres in Blender axes; the export converts them.
"""
from contextlib import contextmanager
import json
import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from mesh import Geometry, linear

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
EXPORTS = ROOT / "art/exports/rooms"
# Linear light colours. A tungsten bulb is far more orange than a camera set for a warm room shows it.
WARM, SOFT, NEUTRAL, DUSK = (1, .62, .31), (1, .74, .48), (1, .88, .74), (.36, .52, 1)


def to_gltf(point):
    return [round(point[0], 4), round(point[2], 4), round(-point[1], 4)]


def load_finishes(extra=None):
    table = json.loads((HERE / "finishes.json").read_text())
    clash = set(table) & set(extra or {})
    if clash:
        raise ValueError(f"A room may not redefine shared finishes: {', '.join(sorted(clash))}")
    return {**table, **(extra or {})}


class Room(Geometry):
    def __init__(self, identity, size, finishes, high):
        super().__init__(finishes, high)
        self.identity, self.size = identity, tuple(size)
        self.lights, self.solids, self.spots, self.prints, self.anchors = [], [], {}, {}, {}

    def tile(self, finish):
        return super().tile(finish.partition("#")[0])

    # ---- frames ----

    @contextmanager
    def wall(self, side):
        """Face a wall from inside: x runs right, z up, y = 0 is the wall and -y comes towards you.

        back is opposite the door, front holds the door; left and right are as seen on arrival.
        """
        width, _, depth = self.size
        position, yaw = {"back": ((0, depth / 2, 0), 0), "front": ((0, -depth / 2, 0), math.pi),
                         "left": ((-width / 2, 0, 0), math.pi / 2), "right": ((width / 2, 0, 0), -math.pi / 2)}[side]
        with self.at(position, yaw):
            yield self

    def world(self, point):
        return self.frame @ Vector(point)

    def heading(self):
        forward = self.frame.to_3x3() @ Vector((1, 0, 0))
        return math.atan2(forward.y, forward.x)

    # ---- what the game needs ----

    def solid(self, at, size):
        """A collider: centre and full size in the current frame. Keep it as tight as the furniture."""
        self.solids.append({"half": [round(size[0] / 2, 4), round(size[2] / 2, 4), round(size[1] / 2, 4)],
                            "position": to_gltf(self.world(at)), "turn": round(self.heading(), 5)})

    def spot(self, name, at, radius=1.3):
        """Where a visitor stands to read `name`, facing +Y of this frame. check-rooms.mjs tests that the camera has room there."""
        self.spots[name] = {"position": to_gltf(self.world((*at[:2], 0))), "radius": radius, "yaw": round(self.heading(), 5)}

    def anchor(self, name, at):
        """A named place for something the game draws or moves itself."""
        self.anchors[name] = {"position": to_gltf(self.world(at)), "yaw": round(self.heading(), 5)}

    def print(self, name, finish, x, z, width, height, y=0.0, tint=(1, 1, 1), lightmap=2.0):
        """A flat board whose picture the game paints. It keeps its own mesh and is lit by the bake.

        `tint` should match the average colour of what will be painted, so the bounce light is right.
        """
        if name in self.prints:
            raise ValueError(f"Two boards are called {name}")
        with self.lightmap(lightmap):
            self.picture(f"{finish}#{name}", x, z, width, height, y, tint=tint)
        self.prints[name] = {"position": to_gltf(self.world((x, y, z + height / 2))), "yaw": round(self.heading(), 5),
                             "width": width, "height": height}

    # ---- lights ----

    def lamp(self, at, power, color=WARM, radius=0.05, avatar=False):
        """A bulb. Watts as in Blender: 40 to 80 for a pendant, 10 to 20 for a desk lamp.

        avatar=True also lights the visitor in the game. Use at most four, the nearest to where people walk.
        """
        self._light("POINT", at, None, power, color, radius, avatar=avatar)

    def spotlight(self, at, target, power, angle=70, blend=0.6, color=WARM, radius=0.04, avatar=False, key=False):
        """key=True makes it the one light that gives the visitor a real-time shadow. Hang it high and near the middle."""
        self._light("SPOT", at, target, power, color, radius, angle=angle, blend=blend, avatar=avatar or key, key=key)

    def area(self, at, target, size, power, color=NEUTRAL, avatar=False):
        """A soft rectangle: strip lights, windows, light boxes."""
        self._light("AREA", at, target, power, color, size, avatar=avatar)

    def _light(self, kind, at, target, power, color, radius, angle=None, blend=0.0, avatar=False, key=False):
        self.lights.append({"kind": kind, "at": self.world(at), "target": self.world(target) if target else None, "power": power,
                            "color": tuple(color), "radius": radius, "angle": angle, "blend": blend, "avatar": avatar, "key": key})

    def game_lights(self):
        """The lights that also fall on the visitor, in three.js units."""
        found = []
        for light in (item for item in self.lights if item["avatar"]):
            # Blender spreads a lamp's watts over the whole sphere, spots included; an area light faces one way.
            candela = light["power"] / math.pi if light["kind"] == "AREA" else light["power"] / (4 * math.pi)
            entry = {"kind": "point" if light["kind"] == "POINT" else "spot", "position": to_gltf(light["at"]),
                     "color": [round(v, 4) for v in light["color"]], "candela": round(candela, 3)}
            if light["target"]:
                entry |= {"target": to_gltf(light["target"]), "angle": round(math.radians(light["angle"] or 150) / 2, 4),
                          "penumbra": light["blend"] if light["angle"] else 1, "key": light["key"]}
            found.append(entry)
        if len(found) > 4:
            raise ValueError("At most four lights may fall on the visitor.")
        return found


# ---- Blender scene ----

def image(tree, name, color):
    """A shared texture, or one that a room keeps beside its own GLB. Their names must differ between rooms."""
    path = next(EXPORTS.glob(f"*/{name}.webp"))
    node = tree.nodes.new("ShaderNodeTexImage")
    node.image = bpy.data.images.load(str(path), check_existing=True)
    node.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
    return node


def multiply(tree, a, b):
    node = tree.nodes.new("ShaderNodeMix")
    node.data_type, node.blend_type = "RGBA", "MULTIPLY"
    node.inputs[0].default_value = 1
    for socket, value in ((node.inputs[6], a), (node.inputs[7], b)):
        if isinstance(value, tuple):
            socket.default_value = value
        else:
            tree.links.new(value, socket)
    return node.outputs[2]


def albedo(tree, entry):
    tint = tree.nodes.new("ShaderNodeVertexColor")
    tint.layer_name = "Tint"
    color = multiply(tree, tint.outputs["Color"], (*linear(entry["color"]), 1))
    if "map" in entry:
        color = multiply(tree, image(tree, entry["map"], True).outputs["Color"], color)
    return color


def matte(name, entry):
    """For the bake: plain Lambert, because the lightmap stores light before any surface colour or gloss."""
    material = bpy.data.materials.new(f"bake {name}")
    material.use_nodes = True
    tree = material.node_tree
    diffuse = tree.nodes.new("ShaderNodeBsdfDiffuse")
    tree.links.new(albedo(tree, entry), diffuse.inputs["Color"])
    tree.links.new(diffuse.outputs[0], tree.nodes["Material Output"].inputs["Surface"])
    return material


def finished(name, entry):
    """For previews: the same finish the game assigns."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    tree = material.node_tree
    nodes, link = tree.nodes, tree.links.new
    shader, output = nodes["Principled BSDF"], nodes["Material Output"]
    color = albedo(tree, entry)
    if "glow" in entry:
        glow = nodes.new("ShaderNodeEmission")
        link(color, glow.inputs["Color"])
        glow.inputs["Strength"].default_value = entry["glow"]
        link(glow.outputs[0], output.inputs["Surface"])
        return material
    link(color, shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = entry["roughness"]
    shader.inputs["Metallic"].default_value = entry.get("metalness", 0)
    if "normalMap" in entry:
        bump = nodes.new("ShaderNodeNormalMap")
        bump.uv_map = "UVMap"
        bump.inputs["Strength"].default_value = entry.get("normalScale", 1)
        link(image(tree, entry["normalMap"], False).outputs["Color"], bump.inputs["Color"])
        link(bump.outputs["Normal"], shader.inputs["Normal"])
    if "armMap" in entry:
        split, scale = nodes.new("ShaderNodeSeparateColor"), nodes.new("ShaderNodeMath")
        link(image(tree, entry["armMap"], False).outputs["Color"], split.inputs["Color"])
        scale.operation = "MULTIPLY"
        scale.inputs[1].default_value = entry["roughness"]
        link(split.outputs["Green"], scale.inputs[0])
        link(scale.outputs["Value"], shader.inputs["Roughness"])
    if "opacity" in entry:
        clear, mix, facing = nodes.new("ShaderNodeBsdfTransparent"), nodes.new("ShaderNodeMixShader"), nodes.new("ShaderNodeFresnel")
        link(facing.outputs["Fac"], mix.inputs[0])
        link(clear.outputs[0], mix.inputs[1])
        link(shader.outputs[0], mix.inputs[2])
        link(mix.outputs[0], output.inputs["Surface"])
    return material


def is_lit(entry):
    """Glowing and see-through finishes take no lightmap."""
    return "glow" not in entry and "opacity" not in entry


def place_lights(room):
    for index, light in enumerate(room.lights):
        data = bpy.data.lights.new(f"Light {index}", light["kind"])
        data.energy, data.color = light["power"], light["color"]
        if light["kind"] == "AREA":
            data.shape, (data.size, data.size_y) = "RECTANGLE", light["radius"]
        else:
            data.shadow_soft_size = light["radius"]
        if light["kind"] == "SPOT":
            data.spot_size, data.spot_blend = math.radians(light["angle"]), light["blend"]
        item = bpy.data.objects.new(data.name, data)
        item.location = light["at"]
        if light["target"]:
            item.rotation_euler = (light["target"] - light["at"]).to_track_quat("-Z", "Y").to_euler()
        item.visible_camera = item.visible_glossy = False
        bpy.context.scene.collection.objects.link(item)
