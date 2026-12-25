#!/usr/bin/env bash
# Rebuild art/exports/universe/campus-v2.glb and its colliders from art/source/blender/campus-v2.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
blender="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
test -x "$blender"
cd "$root"
"$blender" --background --factory-startup --python-exit-code 1 --python art/source/blender/campus-v2/build_campus.py
node scripts/split-campus.mjs
