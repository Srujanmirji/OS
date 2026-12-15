#!/usr/bin/env bash
set -euo pipefail
: "${SCULTA_CLI:?Set SCULTA_CLI to the reviewed Sculta Node CLI entry file}"
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$root/art/exports/review" "$root/art/previews/review"
work="$(mktemp -d)"
trap 'if [[ -f "$work/keyboard.glb" ]]; then unlink "$work/keyboard.glb"; fi; rmdir "$work"' EXIT
for asset in desk monitor pc keyboard mouse; do
  output="$root/art/exports/review/$asset.glb"
  if [[ "$asset" == keyboard ]]; then output="$work/keyboard.glb"; fi
  node "$SCULTA_CLI" eval --strict --scene --size 720 --view quad \
    --out "$output" \
    --render "$root/art/previews/review/$asset.png" \
    "$root/art/source/sculta/$asset.sculta"
  if [[ "$asset" == keyboard ]]; then
    node "$root/scripts/batch-review-keycaps.mjs" "$output" "$root/art/exports/review/keyboard.glb"
  fi
done
