"""Encoded .npy lightmaps to WebP, and a check that the picture still holds the light it was given.

    python3 lightmaps.py RAW_DIR OUT_DIR      (system Python with numpy and Pillow)
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

# 95 is no closer to the bake once a finish is on top, and takes half as much again.
QUALITY = 88
# WebP's slower methods may turn their deblocking filter up to its maximum, at any quality, which smears light across chart
# edges: the error jumps from 7% to 30%. Pillow cannot set the filter, but method 2 keeps it near zero for 14% more bytes.
METHOD = 2
raw, out = Path(sys.argv[1]), Path(sys.argv[2])
decode = lambda t: t * t / np.maximum(1 - t * t, .02)


def blur(grid, reach):
    size = reach * 2 + 1
    total = np.pad(grid, ((reach + 1, reach), (reach + 1, reach), (0, 0)), "edge").cumsum(0, dtype=np.float64).cumsum(1)
    return (total[size:, size:] - total[:-size, size:] - total[size:, :-size] + total[:-size, :-size]) / size ** 2


def calm(code, reach=4, step=.015):
    """Even out differences below `step`, and leave edges alone (a guided filter). The denoiser keeps the bake's grain
    in a plain wall whose chart lies next to busy ones, and on the wall that grain looks like a compression fault."""
    mean = blur(code, reach)
    spread = np.maximum(blur(code.astype(np.float64) ** 2, reach) - mean ** 2, 0).max(-1, keepdims=True)
    keep = spread / (spread + step ** 2)
    return (blur(keep, reach) * code + blur(mean * (1 - keep), reach)).astype(np.float32)


for tier in ("high", "low"):
    source = raw / f"{tier}.npy"
    if not source.exists():
        continue
    code, path = calm(np.load(source).clip(0, 1)), out / f"light-{tier}.webp"
    # Half a step of noise keeps a long soft gradient from turning into bands.
    noise = np.random.default_rng(1).uniform(-.5, .5, code.shape[:2])[..., None]
    Image.fromarray((code * 255 + .5 + noise).clip(0, 255).astype(np.uint8)).save(path, quality=QUALITY, method=METHOD)
    light, back = decode(code), decode(np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255)
    drift = back.mean() / light.mean() - 1
    error = np.percentile(np.abs(back - light) / (light + .02), 95)
    print(f"[rooms] {path.name}: {path.stat().st_size / 1024:.0f} KB, average light {drift:+.1%}, 95% of texels within {error:.0%}")
    if abs(drift) > .02:
        sys.exit("The WebP changed the room's light.")
