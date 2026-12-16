"""Batch rigid clothing details into a single skinned GLB mesh."""
import bpy


def batch_details(rig, body):
    parts = [obj for obj in rig.children if obj != body and obj.parent_type == "BONE"]
    depgraph = bpy.context.evaluated_depsgraph_get()
    inverse = rig.matrix_world.inverted()
    copies = []
    for part in parts:
        evaluated = part.evaluated_get(depgraph)
        mesh = bpy.data.meshes.new_from_object(evaluated, depsgraph=depgraph)
        mesh.transform(inverse @ evaluated.matrix_world)
        obj = bpy.data.objects.new(part.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        group = obj.vertex_groups.new(name=part.parent_bone)
        group.add(list(range(len(mesh.vertices))), 1.0, "REPLACE")
        copies.append(obj)
    if not copies:
        raise RuntimeError("Expected rigged wardrobe and face details.")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in copies:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    bpy.ops.object.join()
    details = bpy.context.object
    details.name = "SRUJAN | batched wardrobe and face details"
    details.parent = rig
    deform = details.modifiers.new("Wardrobe skin", "ARMATURE")
    deform.object = rig

    # Keep each material as a single primitive in the merged geometry.
    # Blender object joins share slots when they're the same material datablock.
    for part in parts:
        bpy.data.objects.remove(part, do_unlink=True)
