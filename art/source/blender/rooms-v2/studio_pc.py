"""The parts of the studio's computer that move or light up: four fan rotors, their light rings and the power button.

The case around them is baked into the room by studio_desk.py, which takes FANS and BUTTON from here.

    blender -b --factory-startup --python-exit-code 1 --python art/source/blender/rooms-v2/studio_pc.py

Origin: the middle of the case's foot. src/world/StudioProps.tsx puts it on the desk and turns the rotors.
"""
import math
from pathlib import Path

RADIUS = .057
FANS = [(-.030, -.196, z) for z in (.096, .230, .364)] + [(-.010, .196, .345)]  # x, y (front is -y), height
BUTTON = (.070, -.2315, .19)
OUT = Path(__file__).resolve().parents[4] / "art/exports/studio/pc.glb"


def rotor():
    """Seven swept blades on a hub, turning round y."""
    points, faces = [], []
    for blade in range(7):
        start = len(points)
        for i in range(5):
            r = .017 + (RADIUS - .006 - .017) * i / 4
            turn, wide = math.tau * blade / 7 + (i / 4) ** 1.4 * .55, .30 + .20 * i / 4
            for side in (-1, 1):
                a = turn + side * wide
                points.append((math.cos(a) * r, side * (.009 - .004 * i / 4), math.sin(a) * r))
        faces += [(start + i * 2, start + i * 2 + 1, start + i * 2 + 3, start + i * 2 + 2) for i in range(4)]
    steps, hub = 20, len(points)
    points += [(math.cos(math.tau * i / steps) * r, y, math.sin(math.tau * i / steps) * r)
               for r, y in ((.019, .010), (.019, -.009), (.016, -.012)) for i in range(steps)]
    for ring in (0, 1):
        for i in range(steps):
            a, b = hub + ring * steps + i, hub + ring * steps + (i + 1) % steps
            faces.append((a, b, b + steps, a + steps))
    faces.append(tuple(hub + 2 * steps + i for i in range(steps)))
    return points, faces


def rings(around=48, tube=8, thick=.0030):
    points, faces = [], []
    for x, y, z in FANS:
        start = len(points)
        for i in range(around):
            a = math.tau * i / around
            for j in range(tube):
                b = math.tau * j / tube
                r = RADIUS + .002 + math.cos(b) * thick
                points.append((x + math.cos(a) * r, y - math.copysign(.012, -y) + math.sin(b) * thick * 1.3, z + math.sin(a) * r))
        faces += [(start + i * tube + j, start + (i + 1) % around * tube + j, start + (i + 1) % around * tube + (j + 1) % tube, start + i * tube + (j + 1) % tube)
                  for i in range(around) for j in range(tube)]
    return points, faces


def button(steps=28):
    x, y, z = BUTTON
    points = [(x + math.cos(math.tau * i / steps) * r, y - deep, z + math.sin(math.tau * i / steps) * r)
              for r, deep in ((.0085, 0), (.0085, .0025), (.0070, .0035)) for i in range(steps)]
    faces = [(ring * steps + i, ring * steps + (i + 1) % steps, (ring + 1) * steps + (i + 1) % steps, (ring + 1) * steps + i)
             for ring in (0, 1) for i in range(steps)]
    return points, [*faces, tuple(2 * steps + i for i in range(steps))]


def main():
    import bmesh
    import bpy

    bpy.ops.wm.read_factory_settings(use_empty=True)

    def add(name, shape, finish, color, roughness, at=(0, 0, 0), both=False):
        material = bpy.data.materials.get(finish) or bpy.data.materials.new(finish)
        material.use_nodes, material.use_backface_culling = True, not both
        skin = material.node_tree.nodes["Principled BSDF"]
        skin.inputs["Base Color"].default_value, skin.inputs["Roughness"].default_value = (*color, 1), roughness
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(shape[0], [], shape[1])
        work = bmesh.new()
        work.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(work, faces=work.faces)
        work.to_mesh(mesh)
        work.free()
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=math.radians(35))
        mesh.materials.append(material)
        made = bpy.data.objects.new(name, mesh)
        made.location = at
        bpy.context.collection.objects.link(made)

    for index, at in enumerate(FANS):
        add(f"PC_Fan_{index + 1}", rotor(), "Fan blade", (.055, .052, .05), .45, at, both=True)
    add("PC_Fan_Rings", rings(), "Fan ring", (.30, .27, .24), .35)
    add("Power_Button", button(), "Power button", (.42, .40, .38), .4)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_texcoords=False)
    print(f"[studio] pc.glb: {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
