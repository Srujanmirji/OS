"""Lay a Cycles preview above a game screenshot of the same view and print how far apart they are.

    python3 compare.py PREVIEW.png SCREENSHOT.png OUT.png

The table holds 16 x 9 patches in sRGB steps, game minus Cycles. Ignore the visitor, the interface and painted
boards. Everything else should stay within about 8. A whole table off by the same sign means that exposure or
the lightmap encoding has changed.
"""
import sys

import numpy as np
from PIL import Image

preview, shot = (Image.open(path).convert("RGB") for path in sys.argv[1:3])
shot = shot.resize(preview.size)
sheet = Image.new("RGB", (preview.width, preview.height * 2))
sheet.paste(preview, (0, 0))
sheet.paste(shot, (0, preview.height))
sheet.save(sys.argv[3])
patches = [np.asarray(image.resize((16, 9), Image.BOX), float) for image in (preview, shot)]
print((patches[1] - patches[0]).mean(-1).round().astype(int))
