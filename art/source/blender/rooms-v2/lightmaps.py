"""Encoded .npy lightmaps to WebP, and a check that the picture still holds the light it was given.

    python3 lightmaps.py RAW_DIR OUT_DIR      (system Python with numpy and Pillow)
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image

# The encoder sometimes blurs a whole picture, chart edges included, and the error jumps from 9% to 30% of the light.
# Which quality sets that off differs from bake to bake, so take the first one that stays clean.
QUALITIES, CLEAN = (95, 94, 96, 93), .15
raw, out = Path(sys.argv[1]), Path(sys.argv[2])
decode = lambda t: t * t / np.maximum(1 - t * t, .02)

for tier in ("high", "low"):
    source = raw / f"{tier}.npy"
    if not source.exists():
        continue
    code, path = np.load(source).clip(0, 1), out / f"light-{tier}.webp"
    # Half a step of noise keeps a long soft gradient from turning into bands.
    noise = np.random.default_rng(1).uniform(-.5, .5, code.shape[:2])[..., None]
    picture, light = Image.fromarray((code * 255 + .5 + noise).clip(0, 255).astype(np.uint8)), decode(code)
    for quality in QUALITIES:
        picture.save(path, quality=quality, method=6)
        back = decode(np.asarray(Image.open(path).convert("RGB"), dtype=np.float32) / 255)
        error = np.percentile(np.abs(back - light) / (light + .02), 95)
        if error < CLEAN:
            break
    drift = back.mean() / light.mean() - 1
    print(f"[rooms] {path.name}: {path.stat().st_size / 1024:.0f} KB at quality {quality}, average light {drift:+.1%}, 95% of texels within {error:.0%}")
    if abs(drift) > .02:
        sys.exit("The WebP changed the room's light.")
