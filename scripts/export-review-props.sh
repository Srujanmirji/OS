#!/usr/bin/env bash
set -euo pipefail
: "${SCULTA_CLI:?Set SCULTA_CLI to the reviewed Sculta Node CLI entry file}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$root/art/exports/review" "$root/art/previews/review"
work="$(mktemp -d)"
trap 'for temporary_asset in keyboard pc; do
  if [[ -f "$work/$temporary_asset.glb" ]]; then unlink "$work/$temporary_asset.glb"; fi
done; rmdir "$work"' EXIT
for asset in desk monitor pc keyboard mouse; do
  output="$root/art/exports/review/$asset.glb"
  if [[ "$asset" == keyboard || "$asset" == pc ]]; then output="$work/$asset.glb"; fi
  node "$SCULTA_CLI" eval --strict --scene --size 720 --view quad \
    --out "$output" \
    --render "$root/art/previews/review/$asset.png" \
    "$root/art/source/sculta/$asset.sculta"
  if [[ "$asset" == keyboard ]]; then
    node "$root/scripts/batch-review-keycaps.mjs" "$output" "$root/art/exports/review/keyboard.glb"
  elif [[ "$asset" == pc ]]; then
    blender="${BLENDER_BIN:-/Applications/Blender.app/Contents/MacOS/Blender}"
    "$blender" --background --factory-startup --disable-autoexec --python-exit-code 1 \
      --python "$root/art/source/blender/finish_pc.py" -- "$output" "$root/art/exports/review/pc.glb"
  fi
done
