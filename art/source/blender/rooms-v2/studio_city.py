"""Render the night city outside the studio's windows: the Company's city, seen from a flat on a lower floor.

    PYTHONDONTWRITEBYTECODE=1 Blender -b --factory-startup --python-exit-code 1 --python studio_city.py -- SKY_HDR OUT.exr [WIDTH] [SAMPLES]
    python3 studio_textures.py --city OUT.exr.npy

The model, the haze and the lights live in company_city.py. Only the place and the direction change here.
SPAN is what the picture covers: degrees left, right, down and up. studio_parts.city() hangs it up again.
"""
from pathlib import Path
import re

SPAN = (80, -80, -42, 24)
FLOOR = 74

if __name__ == "__main__":
    source = (Path(__file__).parent / "company_city.py").read_text()
    for line, value in ((r"LEFT, RIGHT, LOW, HIGH = .*", f"LEFT, RIGHT, LOW, HIGH = {SPAN}"), (r"EYE = .*", f"EYE = {FLOOR}"),
                        (r"GLOW = math\.radians\(.*?\)", "GLOW = math.radians(34)")):
        source, found = re.subn(line, value, source, count=1)
        if not found:
            raise SystemExit(f"company_city.py no longer has the line {line}.")
    exec(compile(source, "company_city.py", "exec"))
