#!/usr/bin/env bash
set -u
printf 'Read-only preflight; no installations.\n'
for cmd in node npm git python3 codex uv blender; do
  if command -v "$cmd" >/dev/null 2>&1; then
    printf '\n%s: %s\n' "$cmd" "$(command -v "$cmd")"
    "$cmd" --version 2>&1 | head -n 2
  else printf '\n%s: not found on PATH\n' "$cmd"; fi
done
if [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
  /Applications/Blender.app/Contents/MacOS/Blender --version | head -n 2
fi
printf '\nReview missing tools and peer ranges before any installation.\n'
