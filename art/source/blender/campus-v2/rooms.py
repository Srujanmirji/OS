"""Bake the lit interiors seen through campus windows into one atlas.

    Blender -b --factory-startup --python rooms.py [-- room-index]

Eight furnished rooms, each 4.6 m wide, 3 m high and 3 m deep, are lit and rendered
straight on. A 512 px cell holds the back wall, one side wall, the ceiling, the
floor and a blind. kit.room() maps the pieces onto a real box behind the glass,
so the interiors shift correctly as the visitor walks past.
"""
from pathlib import Path
import math
import random
import sys

import bpy
import numpy as np
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[4]
OUT = ROOT / "art/exports/universe/textures/rooms.webp"
WIDTH, DEPTH, HEIGHT = 4.6, 3.0, 3.0
CELL = 512
# Pixel rectangles inside a cell: left, top, width, height. kit.ROOM_PARTS mirrors this.
PARTS = {"back": (0, 0, 512, 336), "side": (0, 336, 160, 176), "ceiling": (160, 336, 128, 176),
         "floor": (288, 336, 128, 176), "blind": (416, 336, 96, 176)}
rng = random.Random(41)


def linear(hex_color):
    channels = (int(hex_color[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels)


def finish(color, emission=0, roughness=0.7):
    key = f"{color}-{emission}-{roughness}"
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    material = bpy.data.materials.new(key)
    material.use_nodes = True
    shader = material.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*linear(color), 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Emission Color"].default_value = (*linear(color), 1)
    shader.inputs["Emission Strength"].default_value = emission
    return material


def box(color, at, size, emission=0, yaw=0):
    """x runs right, y runs away from the window, z up. `at` is the bottom centre."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(at[0], at[1], at[2] + size[2] / 2), rotation=(0, 0, yaw))
    item = bpy.context.object
    item.scale = size
    item.data.materials.append(finish(color, emission))
    return item


def drum(color, at, radius, height, emission=0, top=None):
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=radius, radius2=radius if top is None else top,
                                    depth=height, location=(at[0], at[1], at[2] + height / 2))
    bpy.context.object.data.materials.append(finish(color, emission))


def lamp(at, power, color="ffc489", size=0.12):
    data = bpy.data.lights.new("lamp", "POINT")
    data.energy, data.shadow_soft_size, data.color = power, size, linear(color)
    item = bpy.data.objects.new("lamp", data)
    item.location = at
    bpy.context.collection.objects.link(item)


def panel(at, size, power, color="ffd2a0"):
    data = bpy.data.lights.new("panel", "AREA")
    data.shape, data.size, data.size_y = "RECTANGLE", size[0], size[1]
    data.energy, data.color = power, linear(color)
    item = bpy.data.objects.new("panel", data)
    item.location = at
    bpy.context.collection.objects.link(item)


def plant(x, y, scale=1.0):
    drum("3a3836", (x, y, 0), 0.17 * scale, 0.34 * scale, top=0.21 * scale)
    for _ in range(26):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=1, location=(
            x + rng.uniform(-0.24, 0.24) * scale, y + rng.uniform(-0.15, 0.15) * scale, (0.55 + rng.random() * 0.75) * scale))
        item = bpy.context.object
        item.scale = (0.045 * scale, 0.02 * scale, 0.19 * scale)
        item.rotation_euler = Euler((rng.uniform(-0.7, 0.7), rng.uniform(-0.8, 0.8), rng.uniform(0, 3)))
        item.data.materials.append(finish(rng.choice(["3f6136", "527445", "2f4c2c"])))


def shelves(x, width, levels, z=0.1, pitch=0.36, frame="4a3222", books=True):
    y = DEPTH - 0.17
    for side in (-1, 1):
        box(frame, (x + side * width / 2, y, z), (0.035, 0.30, levels * pitch + 0.03))
    for level in range(levels + 1):
        box(frame, (x, y, z + level * pitch), (width, 0.30, 0.03))
    for level in range(levels):
        cursor = x - width / 2 + 0.05
        while cursor < x + width / 2 - 0.09:
            if rng.random() < 0.12:
                cursor += rng.uniform(0.1, 0.3)
                continue
            thick, tall = (rng.uniform(0.025, 0.055), rng.uniform(0.2, 0.3)) if books else (rng.uniform(0.16, 0.3), rng.uniform(0.13, 0.26))
            shade = rng.choice(["8a3b2c", "c9a56a", "2f4a5c", "d8cdb8", "5b2f28", "46563f", "a7793f", "1f2730", "b5553a"] if books
                               else ["8b6a47", "3b4a57", "b0552c", "5b5d5f", "a98a5e"])
            box(shade, (cursor + thick / 2, y - 0.03, z + level * pitch + 0.03), (thick * 0.94, 0.2, tall))
            cursor += thick


def chair(x, y, color="24262b"):
    box(color, (x, y, 0.44), (0.46, 0.44, 0.07))
    box(color, (x, y - 0.21, 0.55), (0.44, 0.05, 0.46))
    drum("55585c", (x, y, 0), 0.03, 0.44)


def desk(x, y, width=1.5, top="6b4529", screens=1, glow="a9c9ee"):
    box(top, (x, y, 0.72), (width, 0.68, 0.04))
    for side in (-1, 1):
        box("222429", (x + side * (width / 2 - 0.05), y, 0), (0.04, 0.6, 0.72))
    for index in range(screens):
        px = x + (index - (screens - 1) / 2) * 0.62
        box("14161a", (px, y + 0.13, 0.88), (0.58, 0.03, 0.35))
        box(glow, (px, y + 0.112, 0.90), (0.54, 0.008, 0.31), emission=2.2)
        box("14161a", (px, y + 0.15, 0.76), (0.05, 0.05, 0.14))


def frame(x, z, width, height, art="b8a07a"):
    box("1b1a1a", (x, DEPTH - 0.02, z), (width, 0.03, height))
    box("ddd5c4", (x, DEPTH - 0.037, z + 0.03), (width - 0.06, 0.01, height - 0.06))
    box(art, (x, DEPTH - 0.045, z + height * 0.2), (width * 0.62, 0.01, height * 0.6))


def pendants(xs, y, z, color="ffcf94", power=22):
    for x in xs:
        drum("1d1d20", (x, y, z), 0.17, 0.15, top=0.05)
        drum(color, (x, y, z - 0.012), 0.14, 0.012, emission=16)
        box("1d1d20", (x, y, z + 0.15), (0.012, 0.012, HEIGHT - z - 0.15))
        lamp((x, y, z - 0.07), power)


def troffers(power, color="ffdcb0"):
    for x in (-1.15, 1.15):
        box(color, (x, DEPTH * 0.5, HEIGHT - 0.015), (1.2, 0.32, 0.01), emission=9)
        panel((x, DEPTH * 0.5, HEIGHT - 0.03), (1.2, 0.32), power, color)


def office():
    troffers(55)
    shelves(-1.45, 1.5, 6)
    desk(0.75, 1.9, 1.9, screens=2)
    chair(0.7, 1.35)
    frame(0.75, 1.55, 0.8, 0.6, "35556a")
    plant(2.0, 2.45)


def library():
    for x in (-1.5, 0, 1.5):
        shelves(x, 1.46, 7, z=0.08, pitch=0.375)
    box("5a3b25", (0.4, 1.3, 0.72), (2.2, 0.8, 0.05))
    for x in (-0.55, 1.35):
        box("5a3b25", (x, 1.3, 0), (0.06, 0.7, 0.72))
    for x in (-0.2, 1.0):
        drum("2f5a40", (x, 1.3, 1.05), 0.17, 0.11, top=0.08)
        drum("a5803c", (x, 1.3, 0.77), 0.015, 0.3)
        lamp((x, 1.3, 1.0), 9)
    pendants((-1.3, 1.3), 1.6, 2.35, power=34)


def classroom():
    troffers(60, "ffe2bd")
    box("5b4028", (0, DEPTH - 0.03, 0.88), (3.5, 0.04, 1.35))
    box("23372f", (0, DEPTH - 0.055, 0.93), (3.38, 0.02, 1.25))
    for _ in range(26):
        x, z = rng.uniform(-1.55, 1.2), rng.uniform(1.05, 2.05)
        box("cfd6cc", (x, DEPTH - 0.07, z), (rng.uniform(0.08, 0.42), 0.006, 0.014), yaw=0)
    for x in (-1.55, 0, 1.55):
        box("9a7148", (x, 1.35, 0.70), (1.15, 0.5, 0.035))
        for side in (-1, 1):
            box("33363b", (x + side * 0.52, 1.35, 0), (0.035, 0.4, 0.7))
        chair(x, 0.9, "7a5230")


def meeting():
    box("6f4a2d", (0, DEPTH - 0.02, 0), (WIDTH, 0.03, HEIGHT))
    for index in range(30):
        box("4c301d", (-2.25 + index * 0.155, DEPTH - 0.05, 0), (0.05, 0.04, HEIGHT))
    box("0f1216", (0, DEPTH - 0.09, 1.15), (1.9, 0.05, 1.08))
    box("7fb0e6", (0, DEPTH - 0.12, 1.18), (1.84, 0.01, 1.02), emission=1.5)
    for index, tall in enumerate((0.25, 0.42, 0.33, 0.6, 0.72)):
        box("ffb066", (-0.6 + index * 0.27, DEPTH - 0.13, 1.28), (0.15, 0.01, tall), emission=2)
    box("3a2a20", (0, 1.4, 0.71), (3.2, 0.95, 0.05))
    box("202226", (0, 1.4, 0), (1.6, 0.3, 0.71))
    for x in (-1.2, -0.4, 0.4, 1.2):
        chair(x, 0.75)
    pendants((-1, 0, 1), 1.4, 2.05, power=30)


def lobby():
    for index in range(42):
        box("80532f" if index % 3 else "6a4326", (-2.25 + index * 0.11, DEPTH - 0.04, 0), (0.07, 0.07, HEIGHT))
    box("b9ab95", (0.2, 2.0, 0), (2.5, 0.6, 1.02))
    box("2a2522", (0.2, 1.98, 1.02), (2.62, 0.68, 0.05))
    box("ffb566", (0.2, 1.68, 0.05), (2.4, 0.01, 0.025), emission=14)
    box("14161a", (0.7, 2.0, 1.07), (0.5, 0.04, 0.32))
    drum("2b2f3a", (0.1, 2.35, 1.0), 0.17, 0.42, top=0.13)
    drum("9c6b4c", (0.1, 2.35, 1.46), 0.095, 0.22, top=0.07)
    plant(-1.75, 2.2, 1.25)
    pendants((-0.7, 0.2, 1.1), 1.9, 2.2, power=36)
    panel((0, 2.55, HEIGHT - 0.05), (4, 0.15), 60, "ffbe7a")


def workshop():
    troffers(52, "ffe9cf")
    box("a97b4b", (-0.5, DEPTH - 0.03, 1.12), (2.8, 0.04, 1.4))
    for _ in range(30):
        x, z = rng.uniform(-1.8, 0.75), rng.uniform(1.25, 2.25)
        box(rng.choice(["b33a22", "2a2d31", "c9cbcc", "d08a2a", "365a78"]), (x, DEPTH - 0.08, z),
            (rng.choice([0.04, 0.05, 0.16]), 0.03, rng.uniform(0.1, 0.32)))
    shelves(1.68, 1.1, 5, pitch=0.46, frame="3a3d42", books=False)
    box("8a5f38", (-0.5, 2.35, 0.86), (3.0, 0.75, 0.08))
    for x in (-1.85, 0.85):
        box("2c2f33", (x, 2.35, 0), (0.09, 0.65, 0.86))
    box("2e3338", (-1.3, 2.3, 0.94), (0.42, 0.4, 0.46))
    box("d5762b", (-1.3, 2.09, 1.02), (0.3, 0.01, 0.24), emission=1.6)
    box("b43f24", (0.3, 2.3, 0.94), (0.36, 0.26, 0.26))
    drum("6a4a30", (-0.4, 1.7, 0.6), 0.17, 0.05)
    drum("33363a", (-0.4, 1.7, 0), 0.025, 0.6)
    pendants((-1.2, 0.2), 2.1, 2.25, power=26)


def lounge():
    box("7a4f31", (0.2, 2.2, 0.22), (2.2, 0.8, 0.22))
    box("7a4f31", (0.2, 2.55, 0.42), (2.2, 0.16, 0.42))
    for x in (-0.82, 1.22):
        box("7a4f31", (x, 2.2, 0.22), (0.18, 0.8, 0.4))
    box("c98443", (-0.4, 2.35, 0.46), (0.4, 0.14, 0.34), yaw=0.15)
    drum("26282c", (-1.6, 2.4, 0), 0.02, 1.5)
    drum("ffd6a0", (-1.6, 2.4, 1.45), 0.24, 0.32, emission=5, top=0.17)
    lamp((-1.6, 2.2, 1.45), 60)
    frame(-0.25, 1.35, 0.7, 0.95, "a5532f")
    frame(0.75, 1.35, 0.7, 0.95, "2f5366")
    drum("3a2b20", (0.2, 1.3, 0.36), 0.42, 0.04)
    drum("3a2b20", (0.2, 1.3, 0), 0.05, 0.36)
    plant(1.85, 2.4, 1.2)
    panel((0, 1.5, HEIGHT - 0.03), (3, 1), 38, "ffca92")


def late_shift():
    for x in (-1.2, 1.1):
        desk(x, 1.9, 1.7, screens=2, glow="8fbcf0")
        chair(x, 1.3)
    shelves(0, 0.9, 5, frame="33302e")
    lamp((-0.55, 1.7, 1.15), 16, "ffb878")
    drum("d99a4a", (-0.55, 1.75, 1.16), 0.10, 0.12, emission=3, top=0.05)
    panel((1.4, 1.5, HEIGHT - 0.03), (1.2, 0.3), 14)


ROOMS = (  # builder, wall, floor, ceiling, blind
    (office, "b9aa95", "6a5a4a", "d8d2c6", "slats"),
    (library, "8a7158", "4b3220", "cfc4b2", "roller"),
    (classroom, "c5b79f", "7a6048", "d9d3c8", "slats"),
    (meeting, "7a5a40", "3c3d42", "c9c2b6", "roller"),
    (lobby, "8b6a4a", "8d8375", "d6c9b5", "sheer"),
    (workshop, "9a8f82", "6d6a66", "5a5856", "slats"),
    (lounge, "a48a70", "5b3f2a", "d5c8b4", "sheer"),
    (late_shift, "77736e", "3f4046", "7d7a76", "slats"),
)


def camera(at, look, width, height, near, far):
    data = bpy.data.cameras.new("camera")
    data.type, data.ortho_scale = "ORTHO", max(width, height)
    data.clip_start, data.clip_end = near, far
    item = bpy.data.objects.new("camera", data)
    item.location = at
    item.rotation_euler = look
    bpy.context.collection.objects.link(item)
    return item


def shoot(view, width, height, pixels):
    """Render a wall of the given size in metres to an exact pixel rectangle."""
    scene = bpy.context.scene
    long_side = 512 if pixels[0] == 512 else 256
    scale = long_side / max(width, height)
    scene.render.resolution_x, scene.render.resolution_y = round(width * scale), round(height * scale)
    scene.camera = view
    path = Path(bpy.app.tempdir) / "part.exr"
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(str(path), check_existing=False)
    shape = (scene.render.resolution_y, scene.render.resolution_x)
    data = np.array(image.pixels[:], dtype=np.float32).reshape(*shape, 4)[::-1, :, :3]
    bpy.data.images.remove(image)
    rows = np.clip(((np.arange(pixels[1]) + 0.5) * shape[0] / pixels[1]).astype(int), 0, shape[0] - 1)
    columns = np.clip(((np.arange(pixels[0]) + 0.5) * shape[1] / pixels[0]).astype(int), 0, shape[1] - 1)
    return data[rows][:, columns]


def blind(kind, light):
    """A lit blind seen from outside: slats, a plain roller or a pleated sheer."""
    _, _, width, height = PARTS["blind"]
    v, u = np.mgrid[0:height, 0:width]
    if kind == "slats":
        shade = 0.42 + 0.58 * np.abs(np.sin(v * math.pi / 8)) ** 0.7
        shade = np.where(np.abs(u - 20) < 1, 0.3, np.where(np.abs(u - 76) < 1, 0.3, shade))
    elif kind == "roller":
        shade = np.where(v > height - 6, 0.35, 0.66 + 0.10 * (v / height))
    else:
        shade = 0.72 + 0.22 * np.sin(u * 2 * math.pi / 12) * np.sin(u * 0.13 + 1)
    return shade[..., None] * light


def bake(index):
    builder, wall, floor, ceiling, kind = ROOMS[index]
    rng.seed(100 + index)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 96, True
    scene.cycles.max_bounces = 6
    scene.world = bpy.data.worlds.new("dusk")
    scene.world.color = (0.01, 0.012, 0.02)
    half = WIDTH / 2
    box(wall, (0, DEPTH + 0.05, 0), (WIDTH + 0.2, 0.1, HEIGHT))
    for side in (-1, 1):
        box(wall, (side * (half + 0.05), DEPTH / 2, 0), (0.1, DEPTH, HEIGHT))
    box(floor, (0, DEPTH / 2, -0.1), (WIDTH, DEPTH, 0.1))
    box(ceiling, (0, DEPTH / 2, HEIGHT), (WIDTH, DEPTH, 0.1))
    box("2a2522", (0, DEPTH - 0.015, 0), (WIDTH, 0.03, 0.1))
    builder()
    quarter = math.pi / 2
    views = {
        "back": (camera((0, 0.02, HEIGHT / 2), (quarter, 0, 0), WIDTH, HEIGHT, 0.01, 4), WIDTH, HEIGHT),
        "side": (camera((-half + 0.35, DEPTH / 2, HEIGHT / 2), (quarter, 0, quarter), DEPTH, HEIGHT, 0.01, 4), DEPTH, HEIGHT),
        "ceiling": (camera((0, DEPTH / 2, HEIGHT - 0.3), (math.pi, 0, 0), WIDTH, DEPTH, 0.01, 4), WIDTH, DEPTH),
        "floor": (camera((0, DEPTH / 2, 0.4), (0, 0, 0), WIDTH, DEPTH, 0.01, 4), WIDTH, DEPTH),
    }
    cell = np.zeros((CELL, CELL, 3), dtype=np.float32)
    for name, (view, width, height) in views.items():
        x, y, w, h = PARTS[name]
        cell[y:y + h, x:x + w] = shoot(view, width, height, (w, h))
    back = cell[:336]
    # One exposure per room keeps its lamps, walls and floor in proportion.
    dim = 0.30 if builder is late_shift else 0.62
    gain = dim / max(float(np.percentile(back.max(-1), 88)), 1e-4)
    cell = cell * gain
    x, y, w, h = PARTS["blind"]
    cell[y:y + h, x:x + w] = blind(kind, np.clip(back.reshape(-1, 3).mean(0) * gain * 1.5, 0, 0.8))
    # Soft shoulder, so lamps bloom to white without clipping the walls.
    return np.where(cell > 0.6, 0.6 + 0.4 * (1 - np.exp(-(cell - 0.6) / 0.4)), cell)


def encode(image):
    return np.where(image <= 0.0031308, image * 12.92, 1.055 * np.maximum(image, 0.0031308) ** (1 / 2.4) - 0.055)


def main():
    extra = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    chosen = [int(value) for value in extra] or range(len(ROOMS))
    atlas = np.zeros((CELL * 2, CELL * 4, 3), dtype=np.float32)
    for index in chosen:
        column, row = index % 4, index // 4
        atlas[row * CELL:(row + 1) * CELL, column * CELL:(column + 1) * CELL] = bake(index)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    height, width, _ = atlas.shape
    image = bpy.data.images.new("rooms", width, height)
    # Pixels are written as encoded values, so skip Blender's colour management.
    image.colorspace_settings.name = "Non-Color"
    data = np.ones((height, width, 4), dtype=np.float32)
    data[..., :3] = encode(atlas)[::-1]
    image.pixels.foreach_set(data.ravel())
    image.file_format = "WEBP"
    image.save(filepath=str(OUT), quality=82)
    print(f"rooms.webp {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
