#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
blender="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
test -x "$blender"
layout="$(mktemp)"
trap 'unlink "$layout"' EXIT
cd "$root"
node --input-type=module -e 'import { anchors, blocks } from "./src/world/room.ts"; console.log(JSON.stringify({ anchors, blocks }));' > "$layout"
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$root/art/source/blender/build_studio.py" -- "$layout"
