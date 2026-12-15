"""Author the studio shell and furniture around the existing gameplay measurements."""
import json

import bpy

from after_hours import foliage, join_parts, parquet, task_lamp, window_recess
from studio_details import architecture, camera_wall, chair_details, workstation
from geometry import collection, material, move_to, world_box, world_point


def build_room(project, anchors, blocks):
    environment = collection("ENV")
    furniture = collection("FURNITURE")
    electronics = collection("ELECTRONICS")
    markers = collection("ANCHORS")
    collision = collection("COLLISION_REFERENCE")

    charcoal = material("Soft charcoal", (0.046, 0.052, 0.056))
    graphite = material("Powder-coated graphite", (0.022, 0.028, 0.033), 0.55, 0.16)
    window_recess(environment, graphite)
    parquet(environment)
    task_lamp(furniture, graphite)
    foliage(furniture, paper=material("Ivory stoneware", (0.67, 0.55, 0.42)))
    wood = material("Walnut veneer", (0.145, 0.068, 0.032), 0.53)
    cloth = material("Slate upholstery", (0.055, 0.071, 0.077), 0.93)
    paper = material("Warm paper", (0.52, 0.43, 0.30))
    moss = material("Moss book cloth", (0.077, 0.128, 0.107))
    amber = material("Frosted amber", (0.62, 0.25, 0.07), emission=0.5)

    for item in blocks:
        if not item.get("collision"):
            continue
        name, position, size = item["name"], item["position"], item["size"]
        proxy = world_box("Proxy " + name, position, size, graphite, collision)
        proxy.display_type = "WIRE"
        proxy.hide_render = True
        proxy.hide_set(True)
        if item.get("material") == "wall":
            # Continue the set behind the open camera boundary, outside the walkable floor.
            if name in {"Left wall", "Right wall"}:
                position = (position[0], position[1], 1.1)
                size = (size[0], size[1], 7.2)
            world_box(name, position, size, charcoal, environment)
    world_box("Ceiling", (0, 3.05, 1.1), (6, 0.1, 7.2), charcoal, environment)
    world_box("Rear skirting", (0, 0.046, -2.49), (6, 0.09, 0.024), graphite, environment)

    # Individual slats are joined into a single visible mesh to keep the render cost low.
    slats = [world_box(f"Slat {i:02}", (-1.54 + i * 0.123, 1.74, -2.461),
                       (0.061, 2.05, 0.055), wood, environment, 0.003) for i in range(26)]
    join_parts(slats, "Walnut acoustic slats")

    camera_wall(environment)
    architecture(environment, graphite, wood, amber, paper)
    workstation(furniture, graphite, wood, cloth, paper, amber)
    chair_details(furniture, graphite, cloth)

    world_box("Chair cushion", (0, 0.423, -0.66), (0.48, 0.074, 0.46), cloth, furniture, 0.029)
    world_box("Chair backrest", (0, 0.692, -0.43), (0.46, 0.399, 0.086), cloth, furniture, 0.034)
    world_box("Chair support", (0, 0.23, -0.65), (0.063, 0.3, 0.063), graphite, furniture, 0.01)
    world_box("Chair rear link", (0, 0.47, -0.445), (0.08, 0.26, 0.052), graphite, furniture, 0.008)
    world_box("Low walnut credenza", (-2.2, 0.53, -1.35), (0.84, 1.06, 0.58), wood, furniture, 0.022)
    for height in (0.36, 0.69):
        join_parts([
            world_box("Handle", (-2.2, height, -1.052), (.22, .028, .023), graphite, furniture, .006),
            world_box("Reveal", (-2.2, height + .054, -1.059), (.8, .008, .004), graphite, furniture),
        ], f"Credenza drawer {height}")

    for side in (-1, 1):
        world_box(f"Bookcase side {side}", (2.17 + side * 0.291, 0.89, -1.45),
                  (0.058, 1.78, 0.48), wood, furniture, 0.009)
    world_box("Bookcase back", (2.17, 0.89, -1.665), (0.58, 1.76, 0.04), graphite, furniture, 0.006)
    for level, height in enumerate((0.05, 0.62, 1.19, 1.75)):
        world_box(f"Bookcase shelf {level}", (2.17, height, -1.45), (0.58, 0.052, 0.46), wood, furniture, 0.006)
        if level == 3:
            continue
        for index, (size, surface) in enumerate(((0.23, moss), (0.29, paper), (0.195, cloth))):
            world_box(f"Book {level}-{index}", (1.98 + index * 0.071, height + 0.026 + size / 2, -1.37),
                      (0.055, size, 0.20), surface, furniture, 0.002)

    join_parts([obj for obj in furniture.objects if obj.name.startswith("Book ")], "Books")
    join_parts([obj for obj in furniture.objects if obj.name.startswith("Bookcase ")], "Bookcase frame")

    for name, position in anchors.items():
        obj = bpy.data.objects.new(name, None)
        obj.location = world_point(position)
        obj.empty_display_size = 0.08
        markers.objects.link(obj)

    # Save the approved prop transforms in the Blender source. Props stay separate in the web build.
    manifest = json.loads((project / "art/asset-manifest.json").read_text())
    for asset in manifest["assets"]:
        previous = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(project / asset["glbPath"]))
        imported = set(bpy.data.objects) - previous
        root = bpy.data.objects.new("Prop " + asset["id"], None)
        root.location = world_point(asset["placement"])
        electronics.objects.link(root)
        for obj in imported:
            move_to(obj, electronics)
            if obj.parent is None:
                obj.parent = root
                obj.name = f"Prop_{asset['id']}_{obj.name}"
            elif obj.name in anchors:
                obj.name = "Prop_" + obj.name

    return [*environment.objects, *furniture.objects, *markers.objects]
