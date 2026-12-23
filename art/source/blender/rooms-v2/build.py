"""Build one room. Normally run through scripts/export-rooms.sh, which also compresses and checks the result.

    Blender -b --factory-startup --python-exit-code 1 --python build.py -- ROOM --raw DIR
        --tier high|low     only one tier
        --samples N         bake samples, default 384
        --preview DIR       also render --views with Cycles, through the game's camera and film
        --views a,b         door (default), or the names of reading spots
        --no-bake           previews only
"""
import argparse
import importlib
import json
from pathlib import Path
import struct
import sys
import time

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))

from bake import Stage, encode  # noqa: E402
from kit import HERE, Room, load_finishes  # noqa: E402

LIGHTMAP_PX = {"high": 2048, "low": 1024}


def corners_of(stage, name):
    """Position, normal, uv, tint and lightmap uv for every corner of one finish, with its triangles."""
    group = stage.room.groups[name]
    order = [i for face in group.faces for i in face]
    rows = [np.array([to_gltf_exact(p) for p in group.points]), np.array([to_gltf_exact(n) for n in group.normals]),
            np.array(group.uvs), np.array(group.tints)]
    rows = np.concatenate(rows, 1)[order]
    if name in stage.lit:
        before = sum(len(face) for other in stage.lit[:stage.lit.index(name)] for face in stage.room.groups[other].faces)
        second = stage.uv1[before:before + len(order)]
    else:
        second = np.zeros((len(order), 2))
    triangles, start = [], 0
    for face in group.faces:
        triangles += [(start, start + i, start + i + 1) for i in range(1, len(face) - 1)]
        start += len(face)
    return np.concatenate((rows, second), 1), np.array(triangles)


def to_gltf_exact(v):
    return (v[0], v[2], -v[1])


def write_glb(path, stage):
    """Quantised GLB with one mesh per finish and no images. pack-room.mjs compresses it."""
    blob, views, accessors, meshes, nodes, finishes = bytearray(), [], [], [], [], []

    def accessor(array, component, kind, target=34962, stride=None, **extra):
        blob.extend(b"\0" * (-len(blob) % 4))
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes, "target": target, **({"byteStride": stride} if stride else {})})
        blob.extend(array.tobytes())
        count = array.size if kind == "SCALAR" else len(array)
        accessors.append({"bufferView": len(views) - 1, "componentType": component, "count": count, "type": kind, **extra})
        return len(accessors) - 1

    pad = lambda values, kind: np.pad(values, ((0, 0), (0, 1))).astype(kind)
    for name in stage.lit + stage.clear:
        finish, _, board = name.partition("#")
        rows, triangles = corners_of(stage, name)
        low, high = rows[:, :3].min(0), rows[:, :3].max(0)
        centre, scale = (low + high) / 2, float(max((high - low).max() / 2, 1e-3))
        whole = np.concatenate((np.round((rows[:, :3] - centre) / scale * 32767), np.round(rows[:, 3:6] * 127), np.round(rows[:, 6:8] * 2048),
                                np.round(np.clip(rows[:, 8:11], 0, 1) * 255), np.round(rows[:, 11:13] * 65535)), 1).astype(np.int64)
        unique, lookup = np.unique(whole, axis=0, return_inverse=True)
        triangles = lookup.reshape(-1)[triangles]
        a, b, c = triangles.T
        triangles = triangles[(a != b) & (b != c) & (a != c)]
        spot = unique[:, :3]
        attributes = {
            "POSITION": accessor(pad(spot, np.int16), 5122, "VEC3", stride=8, normalized=True, min=spot.min(0).tolist(), max=spot.max(0).tolist()),
            "NORMAL": accessor(pad(unique[:, 3:6], np.int8), 5120, "VEC3", stride=4, normalized=True),
            "TEXCOORD_0": accessor((unique[:, 6:8] / 2048).astype(np.float32), 5126, "VEC2"),
            "COLOR_0": accessor(np.concatenate((unique[:, 8:11], np.full((len(unique), 1), 255)), 1).astype(np.uint8), 5121, "VEC4", normalized=True),
        }
        if name in stage.lit:
            attributes["TEXCOORD_1"] = accessor(unique[:, 11:13].astype(np.uint16), 5123, "VEC2", stride=4, normalized=True)
        indices = accessor(triangles.astype(np.uint32), 5125, "SCALAR", 34963)
        if finish not in finishes:
            finishes.append(finish)
        meshes.append({"name": name, "primitives": [{"attributes": attributes, "indices": indices, "material": finishes.index(finish)}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1, "translation": centre.tolist(), "scale": [scale] * 3,
                      "extras": {"finish": finish, **({"print": board} if board else {})}})
    document = {
        "asset": {"version": "2.0", "generator": "SRUJAN OS room kit"}, "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"], "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes, "meshes": meshes, "accessors": accessors, "bufferViews": views,
        "materials": [{"name": name} for name in finishes], "buffers": [{"byteLength": len(blob)}],
    }
    text = json.dumps(document, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob += b"\0" * (-len(blob) % 4)
    path.write_bytes(struct.pack("<4sIIII", b"glTF", 2, 28 + len(text) + len(blob), len(text), 0x4E4F534A) + text
                     + struct.pack("<II", len(blob), 0x004E4942) + blob)


def describe(room, module, tiers):
    """What the game reads: see src/universe/interiors/shellFiles.ts."""
    used = {name.partition("#")[0] for name in room.groups}
    keep = lambda entry: {key: value for key, value in entry.items() if key not in ("tile", "use", "grain")}
    maps = sorted({entry[key] for name, entry in room.finishes.items() if name in used for key in ("map", "normalMap", "armMap") if key in entry})
    licences = {**json.loads((HERE / "licences.json").read_text()), **getattr(module, "LICENCES", {})}
    if set(maps) - set(licences):
        raise SystemExit(f"[rooms] Error: no licence recorded for {', '.join(set(maps) - set(licences))}")
    return {
        "id": room.identity, "size": list(room.size), "solids": room.solids, "spots": room.spots, "prints": room.prints,
        "anchors": room.anchors, "lights": room.game_lights(),
        "finishes": {name: keep(entry) for name, entry in room.finishes.items() if name in used}, "tiers": tiers,
        "licences": {name: licences[name] for name in maps},
    }


def main():
    parser = argparse.ArgumentParser(prog="build.py")
    parser.add_argument("room")
    parser.add_argument("--raw", type=Path)
    parser.add_argument("--tier", choices=("high", "low"))
    parser.add_argument("--samples", type=int, default=384)
    parser.add_argument("--preview", type=Path)
    parser.add_argument("--views", default="door")
    parser.add_argument("--no-bake", action="store_true")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    module = importlib.import_module(options.room)
    finishes = load_finishes(getattr(module, "FINISHES", None))
    identity, tiers = getattr(module, "ID", options.room), {}
    for tier in (options.tier,) if options.tier else ("high", "low"):
        started = time.time()
        room = Room(identity, module.SIZE, finishes, tier == "high")
        module.build(room)
        px = getattr(module, "LIGHTMAP_PX", LIGHTMAP_PX)[tier]
        stage = Stage(room, px)
        print(f"[rooms] {identity} {tier}: {room.triangles()} triangles in {len(room.groups)} draws")
        if options.raw and not options.no_bake:
            options.raw.mkdir(parents=True, exist_ok=True)
            light = stage.lightmap(options.samples)
            np.save(options.raw / f"{tier}.npy", encode(light)[::-1].astype(np.float32))
            np.save(options.raw / f"{tier}-linear.npy", light[::-1].astype(np.float32))
            write_glb(options.raw / f"{tier}.glb", stage)
            tiers[tier] = {"lightmap": px, "texelsPerMetre": round(stage.texels, 1)}
        if options.preview and tier == "high":
            views = [getattr(module, "VIEWS", {}).get(name, name) for name in options.views.split(",")]
            stage.views_from(options.preview, views)
        print(f"[rooms] {tier} took {time.time() - started:.0f} s")
    if options.raw and not options.no_bake:
        (options.raw / "room.json").write_text(json.dumps(describe(room, module, tiers)))


main()
