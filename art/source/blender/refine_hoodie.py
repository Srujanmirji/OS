"""Refine the approved hoodie GLB in bind space, preserving skin and clip data.

Export the baseline with git show ccab061:art/exports/studio/avatar.glb
and pass its path and a separate output path to this script.
"""
import argparse
import json
import math
from pathlib import Path
import struct


def smooth_taper(y, start, end, base, amount):
    t = min(1, max(0, (y - start) / (end - start)))
    return base + amount * t * t * (3 - 2 * t), amount * 6 * t * (1 - t) / (end - start)


def refine(source, output):
    data = source.read_bytes()
    magic, version, length, json_size, chunk_type = struct.unpack_from("<4sIIII", data)
    assert (magic, version, length, chunk_type) == (b"glTF", 2, len(data), 0x4E4F534A)
    model = json.loads(data[20:20 + json_size])
    binary_header = 20 + json_size
    binary = bytearray(data[binary_header + 8:])
    mesh, = model["meshes"]
    skin, = model["skins"]
    joints = [model["nodes"][index]["name"] for index in skin["joints"]]

    def accessor(index, component):
        entry = model["accessors"][index]
        view = model["bufferViews"][entry["bufferView"]]
        assert entry["componentType"] == component and "byteStride" not in view
        return entry, view.get("byteOffset", 0) + entry.get("byteOffset", 0)

    for primitive in mesh["primitives"]:
        material = model["materials"][primitive["material"]]
        name = material["name"]
        if name == "Avatar black hoodie":
            material["pbrMetallicRoughness"]["baseColorFactor"] = [0.041, 0.037, 0.035, 1]
        if name not in {"Avatar black hoodie", "Avatar hoodie rib", "Avatar orange accent", "Avatar dark gear",
                        "Avatar warm clay"}:
            continue
        attributes = primitive["attributes"]
        positions, p_start = accessor(attributes["POSITION"], 5126)
        _, n_start = accessor(attributes["NORMAL"], 5126)
        joint_data = model["accessors"][attributes["JOINTS_0"]]
        joint_format = {5121: "4B", 5123: "<4H"}[joint_data["componentType"]]
        _, j_start = accessor(attributes["JOINTS_0"], joint_data["componentType"])
        for i in range(positions["count"]):
            bone_index, *_ = struct.unpack_from(joint_format, binary, j_start + struct.calcsize(joint_format) * i)
            bone = joints[bone_index]
            x, y, z = struct.unpack_from("<3f", binary, p_start + 12 * i)
            if bone.startswith("Arm.") and y > 1.105 and name != "Avatar warm clay":
                width, width_slope = smooth_taper(y, 1.13, 1.39, 1, -.21)
                depth, depth_slope = smooth_taper(y, 1.13, 1.39, 1, -.13)
            elif bone.startswith("Forearm.") and y >= .970 and name in {"Avatar black hoodie", "Avatar hoodie rib"}:
                width, width_slope = smooth_taper(y, .975, 1.135, .81, .15)
                depth, depth_slope = smooth_taper(y, .975, 1.135, .85, .12)
            elif bone.startswith("Forearm.") and y >= .95 and name == "Avatar warm clay":
                # Keep the covered wrist inside the tapered ribbing during flexion.
                width, width_slope = smooth_taper(y, .95, .975, 1, -.16)
                depth, depth_slope = smooth_taper(y, .95, .975, 1, -.13)
            else:
                continue
            dx = x - math.copysign(.255, x)
            # Sink the sleeve patch backing into the curved surface.
            patch_offset = math.copysign(.012, x) if bone.startswith("Arm.") and name in {
                "Avatar orange accent", "Avatar dark gear",
            } else 0
            struct.pack_into("<3f", binary, p_start + 12 * i,
                             x + dx * (width - 1) - patch_offset, y, z * depth)
            # Transform the normal by the inverse transpose of the local deformation.
            nx, ny, nz = struct.unpack_from("<3f", binary, n_start + 12 * i)
            nx, nz = nx / width, nz / depth
            ny -= nx * width_slope * dx + nz * depth_slope * z
            magnitude = math.hypot(nx, ny, nz)
            struct.pack_into("<3f", binary, n_start + 12 * i, nx / magnitude, ny / magnitude, nz / magnitude)
        points = list(struct.iter_unpack("<3f", binary[p_start:p_start + 12 * positions["count"]]))
        positions["min"] = [min(axis) for axis in zip(*points)]
        positions["max"] = [max(axis) for axis in zip(*points)]

    metadata = json.dumps(model, separators=(",", ":")).encode()
    metadata += b" " * (-len(metadata) % 4)
    output.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(metadata) + len(binary),
                                   len(metadata), 0x4E4F534A)
                       + metadata + data[binary_header:binary_header + 8] + binary)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    options = parser.parse_args()
    if options.source.resolve() == options.output.resolve():
        parser.error("Use a separate output path.")
    refine(options.source, options.output)
