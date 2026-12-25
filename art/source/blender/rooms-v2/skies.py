"""Mark the sky in the views outside the rooms' windows, so the game can give them the hour's own sky.

    python3 skies.py      (system Python with numpy and Pillow)

The mark is the picture's alpha: 255 for the city, 1 for open sky. The views are drawn opaque, so nothing else sees it.
Run it after painting a view again. A view that already has a mark is left alone, because each save costs a little detail.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOMS = Path(__file__).resolve().parents[4] / "art/exports/rooms"
# How much darker than the sky above it a roof is, how many pixels the sky's own colour takes to change, and the picture's quality.
VIEWS = {
    "studio/nightcity-d": (.14, 8, 82), "institute/institute-outlook-d": (.16, 6, 64),
    "company/company-city-d": (.07, 8, 80), "textures/outlook-d": (.13, 6, 80),
}


def skyline(picture, darker, reach):
    """For each column, the row where the sky ends: the first few pixels darker than the sky so far, or a lit window."""
    light = np.asarray(picture.filter(ImageFilter.GaussianBlur(1)), dtype=np.float32) @ np.array([.35, .45, .2], np.float32)
    usual = np.median(light[:3])
    ends = np.zeros(light.shape[1])
    for x, column in enumerate(light.T):
        if column[0] < usual * (1 - darker):
            continue
        sky, run = column[0], 0
        for y, value in enumerate(column):
            if value < sky * (1 - darker) - 1 or value > sky * 1.5 + 14:
                run += 1
                if run == 3:
                    break
            else:
                run = 0
                sky += (value - sky) / reach
        ends[x] = y - 2
    # A hazy spire can be missed. Its neighbours know better.
    beside = np.pad(ends, 5, "edge")
    return np.median(np.stack([beside[i:i + len(ends)] for i in range(11)]), axis=0)


for name, (darker, reach, quality) in VIEWS.items():
    path = ROOMS / f"{name}.webp"
    source = Image.open(path)
    if source.mode == "RGBA":
        print(f"[skies] {path.stem} is marked already")
        continue
    picture = source.convert("RGB")
    rows = np.arange(picture.height)[:, None]
    city = np.clip((rows - skyline(picture, darker, reach)[None] + 1) / 2, 0, 1)
    before = path.stat().st_size
    picture.putalpha(Image.fromarray((1 + city * 254).astype(np.uint8)))
    picture.save(path, quality=quality, alpha_quality=100, method=6, exact=True)
    print(f"[skies] {path.stem}: {before // 1024} KB, now {path.stat().st_size // 1024} KB")
