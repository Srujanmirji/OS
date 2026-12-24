"""Encoded .npy lightmaps to WebP, and a check that the picture still holds the light it was given.

    python3 lightmaps.py RAW_DIR OUT_DIR      (system Python with numpy and Pillow)
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

QUALITY = 95
# WebP's slower methods may turn their deblocking filter up to its maximum, at any quality, which smears light across chart
# edges: the error jumps from 7% to 30%. Pillow cannot set the filter, but method 2 keeps it near zero for 14% more bytes.
METHOD = 2
raw, out = Path(sys.argv[1]), Path(sys.argv[2])
decode = lambda t: t * t / np.maximum(1 - t * t, .02)

for tier in ("high", "low"):
    source = raw / f"{tier}.npy"
    if not source.exists():
        continue
    code, path = np.load(source).clip(0, 1), out / f"light-{tier}.webp"
    # Half a step of noise keeps a long soft gradient from turning into bands.
    noise = np.random.default_rng(1).uniform(-.5, .5, code.shape[:2])[..., None]
    Image.fromarray((code * 255 + .5 + noise).clip(0, 255).astype(np.uint8)).save(path, quality=QUALITY, method=METHOD)
    light, back = decode(code), decode(np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255)
    drift = back.mean() / light.mean() - 1
    error = np.percentile(np.abs(back - light) / (light + .02), 95)
    print(f"[rooms] {path.name}: {path.stat().st_size / 1024:.0f} KB, average light {drift:+.1%}, 95% of texels within {error:.0%}")
    if abs(drift) > .02:
        sys.exit("The WebP changed the room's light.")
