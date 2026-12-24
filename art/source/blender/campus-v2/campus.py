"""Preview one campus module, or merge them all into the campus GLB.

    Blender -b --factory-startup --python campus.py -- preview <module> [options]
        --out DIR      where the PNG files go
        --sky FILE     evening HDR (kloppenheim_07_puresky_1k.hdr)
        --views a,b    eye, three-quarter, close
        --low          draw the Low tier
        --fast         skip baked occlusion
        --size WxH     default 1280x720
    Blender -b --factory-startup --python campus.py -- export [--out FILE] [module ...]
        Writes an unpacked GLB; scripts/pack-campus.mjs then compresses it.
"""
import argparse
import importlib
import json
import math
from pathlib import Path
import struct
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from kit import ROOT, Kit  # noqa: E402

# Module file -> building id. Landscape modules are built in campus coordinates.
BUILDINGS = {"institute": "institute", "company": "company", "workshop": "workshop", "contact": "contact"}
LANDSCAPE = ("grounds",)
TIERS = ("Core", "HighOnly", "LowOnly")
RAW = ROOT / "art/exports/universe/campus-raw.glb"
# A finish with this few shared triangles is stored once per quality instead, which saves that quality a draw.
FOLD_BELOW = 750
BUDGET = {"institute": 25000, "company": 25000, "workshop": 25000, "contact": 25000, "grounds": 110000}


def build(kit, name):
    """Run a module and refuse parts the export would silently drop."""
    group = importlib.import_module(name).build(kit)
    stray = [item.name for item in group.all_objects if item.type == "MESH" and "tier" not in item]
    if stray:
        raise SystemExit(f"{name}: build parts through kit.module(); the export ignores {', '.join(stray)}")


def preview(options):
    kit = Kit(options.sky)
    module = importlib.import_module(options.module)
    build(kit, options.module)
    built = next(iter(kit.modules.values()))
    identity = BUILDINGS.get(options.module)
    if identity:
        item = kit.buildings[identity]
        width, height, depth = item["size"]
        points = [p for group in built.groups.values() for p in group.points]
        bounds = (width, max(height, max(p.z for p in points)), depth)
        label, facing = (item["title"], item["label"]), item["facing"]
    else:
        bounds = tuple(getattr(module, name, 12) for name in ("WIDTH", "HEIGHT", "DEPTH"))
        label, facing = (("Institute", "School and college") if options.module == "sample_bay" else None), 0
    size = tuple(int(v) for v in options.size.split("x"))
    if max(size) > 1280:
        raise SystemExit("Keep previews at 1280 px or less; other jobs share this machine.")
    views = [getattr(module, "VIEWS", {}).get(name, name) for name in options.views.split(",")]
    kit.preview(built, options.out, bounds, views, "Low" if options.low else "High", facing, size,
                ground=options.module not in LANDSCAPE, label=label)


def place(module, item):
    """Building-local Blender coordinates to glTF campus coordinates (Y up)."""
    x, y, z = item["position"] if item else (0, 0, 0)
    turn = item["facing"] if item else 0.0
    c, s = math.cos(turn), math.sin(turn)
    rotate = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    to_gltf = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]])
    return to_gltf @ rotate, np.array([x, y, z])


def collect(kit, names):
    """Merge every module by tier and finish: one mesh per finish across the whole campus."""
    merged, leaves, anchors, lights = {}, {}, {}, []
    for name in names:
        before = set(kit.modules)
        build(kit, name)
        item = kit.buildings[BUILDINGS[name]] if name in BUILDINGS else None
        for title in [title for title in kit.modules if title not in before]:
            module = kit.modules[title]
            rotate, shift = place(module, item)
            c, s = (math.cos(item["facing"]), math.sin(item["facing"])) if item else (1, 0)
            turn = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
            for key, group in module.groups.items():
                rows = np.concatenate((np.array(group.points) @ rotate.T + shift, np.array(group.normals) @ rotate.T,
                                       np.array(group.uvs), np.array(group.tints)), 1)
                triangles = np.array([(face[0], face[i], face[i + 1]) for face in group.faces for i in range(1, len(face) - 1)])
                movers = np.array(group.movers, dtype=object)[triangles[:, 0]]
                for mover in sorted(set(movers), key=str):
                    used, lookup = np.unique(triangles[movers == mover], return_inverse=True)
                    part = rows[used]
                    if mover is None:
                        merged.setdefault(key, []).append((part, lookup.reshape(-1, 3)))
                        continue
                    # Leaves keep the door's own axes, with their origin on the hinge.
                    hinge = rotate @ np.array(module.leaves[mover]) + shift
                    part[:, :3] = (part[:, :3] - hinge) @ turn
                    part[:, 3:6] = part[:, 3:6] @ turn
                    leaf = leaves.setdefault(mover, {"hinge": hinge.round(5).tolist(), "facing": item["facing"], "parts": {}})
                    for tier in {"Core": ("High", "Low"), "HighOnly": ("High",), "LowOnly": ("Low",)}[key[0]]:
                        leaf["parts"].setdefault((tier, key[1]), []).append((part, lookup.reshape(-1, 3)))
            for anchor, position in module.anchors:
                if anchor in anchors:
                    raise ValueError(f"Two modules define the anchor {anchor}")
                anchors[anchor] = (rotate @ np.array(position) + shift).round(5).tolist()
            for position, power, color, _ in module.lights:
                lights.append({"position": (rotate @ np.array(position) + shift).round(3).tolist(), "color": "#" + color,
                               "candela": round(power / (4 * math.pi ** 2), 2)})
            high, budget = module.triangles("High"), BUDGET.get(name)
            if budget and high > budget:
                print(f"[campus] WARNING {title} draws {high} triangles; its budget is {budget}")
    return fold(merged), leaves, anchors, lights


def fold(merged):
    """Give each quality its own copy of small shared finishes that it draws more of anyway."""
    merged = dict(merged)
    for finish in {finish for _, finish in merged}:
        shared = merged.get(("Core", finish), [])
        if shared and sum(len(faces) for _, faces in shared) < FOLD_BELOW and any((tier, finish) in merged for tier in TIERS[1:]):
            del merged["Core", finish]
            for tier in TIERS[1:]:
                merged[tier, finish] = shared + merged.get((tier, finish), [])
    return merged


def write_glb(path, merged, leaves, anchors, lights):
    """Quantised GLB: int16 positions, int8 normals, float UVs, uint8 colour. No images or textures."""
    blob, views, accessors, meshes, nodes, finishes = bytearray(), [], [], [], [], []
    children = {tier: [] for tier in TIERS}

    def store(array, target, stride=None):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes, "target": target})
        if stride:
            views[-1]["byteStride"] = stride
        blob.extend(array.tobytes())
        return len(views) - 1

    def accessor(array, component, kind, count, target=34962, stride=None, **extra):
        accessors.append({"bufferView": store(array, target, stride), "componentType": component, "count": count, "type": kind, **extra})
        return len(accessors) - 1

    def add_mesh(label, finish, parts):
        """Append one mesh with its node, and return the node's index."""
        offset, rows, triangles = 0, [], []
        for part, faces in parts:
            rows.append(part)
            triangles.append(faces + offset)
            offset += len(part)
        rows, triangles = np.concatenate(rows), np.concatenate(triangles)
        low, high = rows[:, :3].min(0), rows[:, :3].max(0)
        centre, scale = (low + high) / 2, float(max((high - low).max() / 2, 1e-3))
        position = np.round((rows[:, :3] - centre) / scale * 32767).astype(np.int64)
        normal = np.round(rows[:, 3:6] / np.linalg.norm(rows[:, 3:6], axis=1, keepdims=True) * 127).astype(np.int64)
        uv = np.round(rows[:, 6:8] * 2048).astype(np.int64)
        # 43 steps are invisible after interpolation and halve the colour stream.
        color = np.round(np.clip(rows[:, 8:11], 0, 1) * 42.5).astype(np.int64) * 6
        whole = np.concatenate((position, normal, uv, color), 1)
        unique, lookup = np.unique(whole, axis=0, return_inverse=True)
        triangles = lookup.reshape(-1)[triangles]
        keep = (triangles[:, 0] != triangles[:, 1]) & (triangles[:, 1] != triangles[:, 2]) & (triangles[:, 0] != triangles[:, 2])
        triangles = triangles[keep]
        count = len(unique)
        pad = lambda values, kind: np.pad(values, ((0, 0), (0, 1))).astype(kind)
        spot = unique[:, :3]
        attributes = {
            # glTF stores these bounds raw even for normalised data; loaders scale them.
            "POSITION": accessor(pad(spot, np.int16), 5122, "VEC3", count, stride=8, normalized=True,
                                 min=spot.min(0).tolist(), max=spot.max(0).tolist()),
            "NORMAL": accessor(pad(unique[:, 3:6], np.int8), 5120, "VEC3", count, stride=4, normalized=True),
            "TEXCOORD_0": accessor((unique[:, 6:8] / 2048).astype(np.float32), 5126, "VEC2", count),
            "COLOR_0": accessor(np.concatenate((unique[:, 8:11], np.full((count, 1), 255)), 1).astype(np.uint8), 5121, "VEC4", count, normalized=True),
        }
        indices = accessor(triangles.astype(np.uint32), 5125, "SCALAR", triangles.size, 34963)
        if finish not in finishes:
            finishes.append(finish)
        meshes.append({"name": f"{finish} - {label}", "primitives": [{"attributes": attributes, "indices": indices, "material": finishes.index(finish)}]})
        nodes.append({"name": f"{finish} - {label}", "mesh": len(meshes) - 1, "translation": centre.tolist(), "scale": [scale] * 3})
        return len(nodes) - 1

    for (tier, finish), parts in sorted(merged.items()):
        children[tier].append(add_mesh(tier, finish, parts))
    for name, leaf in sorted(leaves.items()):
        for tier in ("High", "Low"):
            label = f"{name}_{tier}"
            pieces = [add_mesh(label, finish, parts) for (level, finish), parts in sorted(leaf["parts"].items()) if level == tier]
            half = leaf["facing"] / 2
            nodes.append({"name": label, "translation": leaf["hinge"], "rotation": [0, math.sin(half), 0, math.cos(half)], "children": pieces})
            children[f"{tier}Only"].append(len(nodes) - 1)
    roots = []
    for tier in TIERS:
        if children[tier]:
            nodes.append({"name": tier, "children": children[tier]})
            roots.append(len(nodes) - 1)
    for name, position in anchors.items():
        nodes.append({"name": name, "translation": position})
        roots.append(len(nodes) - 1)
    document = {
        "asset": {"version": "2.0", "generator": "SRUJAN OS campus kit"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"name": "Campus", "nodes": roots, "extras": {"lights": lights}}],
        "nodes": nodes, "meshes": meshes, "accessors": accessors, "bufferViews": views,
        "materials": [{"name": name} for name in finishes], "buffers": [{"byteLength": len(blob)}],
    }
    text = json.dumps(document, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob += b"\0" * (-len(blob) % 4)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(text) + len(blob), len(text), 0x4E4F534A) + text
                     + struct.pack("<II", len(blob), 0x004E4942) + blob)


def export(options):
    names = options.modules or [name for name in (*BUILDINGS, *LANDSCAPE) if (Path(__file__).parent / f"{name}.py").exists()]
    if not names:
        raise SystemExit("No modules to export yet.")
    kit = Kit()
    merged, leaves, anchors, lights = collect(kit, names)
    write_glb(options.out, merged, leaves, anchors, lights)
    count = lambda *tiers: sum(len(t) for (tier, _), parts in merged.items() if tier in tiers for _, t in parts)
    draws = lambda *tiers: sum(1 for tier, _ in merged if tier in tiers)
    print(f"[campus] {options.out}: High {count('Core', 'HighOnly')} triangles in {draws('Core', 'HighOnly')} draws, "
          f"Low {count('Core', 'LowOnly')} in {draws('Core', 'LowOnly')}, {len(anchors)} anchors, {options.out.stat().st_size / 1e6:.2f} MB unpacked")


def main():
    parser = argparse.ArgumentParser(prog="campus.py")
    commands = parser.add_subparsers(dest="command", required=True)
    show = commands.add_parser("preview")
    show.add_argument("module")
    show.add_argument("--out", type=Path, required=True)
    show.add_argument("--sky", type=Path)
    show.add_argument("--views", default="eye,three-quarter")
    show.add_argument("--size", default="1280x720")
    show.add_argument("--low", action="store_true")
    show.add_argument("--fast", action="store_true")
    save = commands.add_parser("export")
    save.add_argument("modules", nargs="*")
    save.add_argument("--out", type=Path, default=RAW)
    save.add_argument("--fast", action="store_true")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    {"preview": preview, "export": export}[options.command](options)


if __name__ == "__main__":
    main()
