#!/usr/bin/env bash
# Build, bake, compress and check one room.
#   scripts/export-rooms.sh ROOM [build.py options, such as --samples 64 --preview DIR --views "door,Panel 1"]
# ROOM is a file in art/source/blender/rooms-v2, without .py. ROOMS_OUT overrides art/exports/rooms.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
blender="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
test -x "$blender"
room="${1:?Which room? For example: scripts/export-rooms.sh institute}"
shift
test -f "$root/art/source/blender/rooms-v2/$room.py" || { echo "There is no art/source/blender/rooms-v2/$room.py" >&2; exit 1; }
out="${ROOMS_OUT:-$root/art/exports/rooms}/$room"
raw="$(mktemp -d)"
trap 'rm -r "$raw"' EXIT
mkdir -p "$out"
"$blender" --background --factory-startup --python-exit-code 1 \
  --python "$root/art/source/blender/rooms-v2/build.py" -- "$room" --raw "$raw" "$@" | grep --line-buffered -E '^\[rooms\]|Error|error|File "|^    '
python3 "$root/art/source/blender/rooms-v2/lightmaps.py" "$raw" "$out"
cd "$root"
node scripts/pack-room.mjs "$raw" "$out"
node scripts/check-rooms.mjs "$out"
