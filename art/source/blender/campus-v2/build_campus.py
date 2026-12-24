"""Build the whole campus: every module placed from buildings.ts, merged by finish, packed and ready to ship.

    bash scripts/export-blender-universe.sh

Writes art/exports/universe/campus-v2.glb and campus-colliders.json. campus.py holds the merging and
the GLB writer, because it also previews and exports single modules. Textures come from textures.py,
ground_textures.py and rooms.py; the GLB only names its finishes.
"""
import json
from pathlib import Path
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

from campus import BUILDINGS, LANDSCAPE, RAW, collect, write_glb  # noqa: E402
from grounds import colliders  # noqa: E402
from kit import ROOT, Kit  # noqa: E402

ANCHORS = {"Spawn_Plaza", "Plaza_Signpost"}


def main():
    kit = Kit()
    merged, leaves, anchors, lights = collect(kit, (*BUILDINGS, *LANDSCAPE))
    expected = ANCHORS | {f"{item['title']}_{part}" for item in kit.buildings.values() for part in ("Door", "Sign")}
    if set(anchors) != expected:
        raise SystemExit(f"Anchors differ from the game's: {sorted(set(anchors) ^ expected)}")
    write_glb(RAW, merged, leaves, anchors, lights)
    boxes = ",\n  ".join(json.dumps(box) for box in colliders(kit))
    (ROOT / "art/exports/universe/campus-colliders.json").write_text(f"[\n  {boxes}\n]\n")
    subprocess.run(["node", "scripts/pack-campus.mjs"], cwd=ROOT, check=True)


main()
