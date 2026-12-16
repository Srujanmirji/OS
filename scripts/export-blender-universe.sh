#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
blender="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
test -x "$blender"
layout="$(mktemp)"
trap 'unlink "$layout"' EXIT
cd "$root"
node --disable-warning=ExperimentalWarning --input-type=module -e '
  import { buildings, planting } from "./src/universe/buildings.ts";
  console.log(JSON.stringify({ buildings, planting }));
' > "$layout"
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$root/art/source/blender/build_universe.py" -- "$layout"
