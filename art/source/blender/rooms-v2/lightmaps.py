"""Encoded .npy lightmaps to WebP, and a check that the picture still holds the light it was given.

    python3 lightmaps.py RAW_DIR OUT_DIR      (system Python with numpy and Pillow)
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

QUALITIES = (88, 92, 95, 97, 98, 99, 100)
# Typical error, in 8-bit steps, that a bare wall can hide. WebP blocks show above it.
STEPS = .5
raw, out = Path(sys.argv[1]), Path(sys.argv[2])
decode = lambda t: t * t / np.maximum(1 - t * t, .02)



def save(code, path):
    """Smallest file whose typical error stays under STEPS."""
    # Half a step of noise keeps a long soft gradient from turning into bands.
    noise = np.random.default_rng(1).uniform(-.5, .5, code.shape[:2])[..., None]
    picture = Image.fromarray((code * 255 + .5 + noise).clip(0, 255).astype(np.uint8))
    for quality in QUALITIES:
        picture.save(path, quality=quality, method=6)
        stored = np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255
        if np.sqrt(np.mean((smooth(stored) - smooth(code)) ** 2)) * 255 < STEPS:
            break
    return stored, quality


def smooth(code):
    """Average of 4 x 4 texels: noise disappears, blocks stay."""
    size = code.shape[0] // 4
    return code.reshape(size, 4, size, 4, 3).mean((1, 3))


for tier in ("high", "low"):
    source = raw / f"{tier}.npy"
    if not source.exists():
        continue
    code, path = np.load(source).clip(0, 1), out / f"light-{tier}.webp"
    stored, quality = save(code, path)
    light, back = decode(code), decode(stored)
    drift = back.mean() / light.mean() - 1
    error = np.percentile(np.abs(back - light) / (light + .02), 95)
    print(f"[rooms] {path.name}: {path.stat().st_size / 1024:.0f} KB at quality {quality}, average light {drift:+.1%}, 95% of texels within {error:.0%}")
    if abs(drift) > .02:
        sys.exit("The WebP changed the room's light.")
