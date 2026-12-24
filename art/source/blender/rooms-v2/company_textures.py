"""The Company's own textures, written beside its GLB. System Python with numpy and Pillow.

    python3 company_textures.py POLY_HAVEN_FOLDER          floor, paint, books, screens, sketches and a reduced kit map
    python3 company_textures.py --city OUT.exr.npy         the panorama from company_city.py

The floor starts from Poly Haven's CC0 brushed_concrete. Everything else is drawn here. Screens and sketches
hold neutral working words only: no names, no figures that could be read as a claim.
"""
from pathlib import Path
import random
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import company_view as view

OUT = Path(__file__).resolve().parents[4] / "art/exports/rooms/company"
CITY_GLOW = 1.25  # Brightest light the picture holds, times white. The finish "City" shines a little less.
CITY_PX = 3584


def save(name, picture, quality):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    picture.save(path, quality=quality, method=6)
    print(f"{path.name}: {picture.size[0]} x {picture.size[1]}, {path.stat().st_size / 1024:.0f} KB")


def to_picture(values):
    return Image.fromarray((np.clip(values, 0, 1) * 255 + .5).astype(np.uint8))


def lay_out(light, bands, axis, size):
    """Resample one axis of the even render as company_view.py spaces it. Rows and columns run in the order of `bands`."""
    first, last = bands[0][0], bands[-1][1]
    angles = np.linspace(first, last, 4000)
    places = np.array([view.share(bands, angle) for angle in angles])
    at = np.interp((np.arange(size * 4) + .5) / (size * 4), places, (angles - first) / (last - first)) * light.shape[axis] - .5
    low = np.clip(np.floor(at).astype(int), 0, light.shape[axis] - 2)
    part = np.clip(at - low, 0, 1).reshape((-1, 1, 1) if axis == 0 else (1, -1, 1))
    fine = np.take(light, low, axis) * (1 - part) + np.take(light, low + 1, axis) * part
    shape = (size, 4, *fine.shape[1:]) if axis == 0 else (fine.shape[0], size, 4, 3)
    return fine.reshape(shape).mean(axis + 1)


def city(path):
    width, height = view.picture_size(CITY_PX)
    light = np.load(path)[::-1]
    light = lay_out(lay_out(light, view.UP, 0, height), view.ACROSS, 1, width)[::-1]
    light = np.clip(light / CITY_GLOW, 0, 1)
    coded = np.where(light <= .0031308, light * 12.92, 1.055 * np.maximum(light, 1e-9) ** (1 / 2.4) - .055)
    # A long evening gradient shows bands without a little noise.
    coded += np.random.default_rng(1).uniform(-.5, .5, coded.shape[:2])[..., None] / 255
    save("company-city-d", to_picture(coded).filter(ImageFilter.UnsharpMask(.8, 45, 0)), 84)


# ---- floor -------------------------------------------------------------------

def noise(size, beta, low, high, seed):
    """Tileable noise, 0..1. Higher beta is smoother."""
    rng = np.random.default_rng(seed)
    fy, fx = np.fft.fftfreq(size)[:, None] * size, np.fft.fftfreq(size)[None] * size
    radius = np.hypot(fx, fy)
    share = np.where((radius >= low) & (radius <= high), np.maximum(radius, 1e-6) ** (-beta / 2), 0)
    field = np.fft.ifft2(np.fft.fft2(rng.standard_normal((size, size))) * share).real
    a, b = np.percentile(field, (.5, 99.5))
    return np.clip((field - a) / (b - a), 0, 1)


def floor(poly):
    """Ground and sealed concrete, 3 m of it, with a saw cut round the edge of the tile."""
    size = 1024
    scan = np.asarray(Image.open(poly / "brushed_concrete_diff_1k.jpg").convert("RGB"), float) / 255
    detail = scan / scan.mean((0, 1)) - 1
    cloud, fine, speck = noise(size, 2.6, 1, 14, 3), noise(size, 1.2, 12, 200, 4), noise(size, .1, 160, 512, 5)
    shade = 1 + (cloud - .5) * .15 + (fine - .5) * .12 - np.where(speck > .93, .16, 0) + np.where(speck < .05, .10, 0)
    color = np.array([.425, .413, .396]) * (1 + detail * .42) * shade[..., None]
    edge = np.minimum(np.arange(size), size - 1 - np.arange(size))
    cut = np.minimum(edge[:, None], edge[None])
    color *= np.where(cut < 1, .34, np.where(cut < 3, .86, 1))[..., None]
    save("company-floor-d", to_picture(color), 80)
    small = 512
    # Sealed and polished: walked paths are duller, and the trowel left cloudy patches.
    worn = .52 + (noise(small, 2.4, 1, 12, 6) - .5) * .62 + (noise(small, 1, 20, 200, 7) - .5) * .20
    save("company-floor-arm", to_picture(np.stack((np.ones_like(worn), worn, np.zeros_like(worn)), -1)), 78)


def paint():
    """Roller stipple of wall paint, as a normal map. Tile 0.5 m. There is no colour map: painted board has one colour."""
    size = 256
    height = noise(size, 1.0, 14, 70, 21) + noise(size, 1.8, 3, 14, 22) * .5
    dx, dy = (np.roll(height, -1, axis) - np.roll(height, 1, axis) for axis in (1, 0))
    normal = np.stack((-dx * 1.1, dy * 1.1, np.ones_like(dx)), -1)
    save("company-paint-n", to_picture(normal / np.linalg.norm(normal, axis=-1, keepdims=True) * .5 + .5), 72)


SPINES = ("e7e2d6", "d9d4c7", "f0ede5", "2b2f36", "35424d", "8a9aa0", "b9553a", "b89468", "5d6b5c", "20262b", "a8a398", "d8c9a8", "6f3b33", "46606b", "ddd8cc")


def books():
    """Modern paperbacks and manuals in the cells of the kit's books-d: 20 spines by 3 rows, then page edges and covers.

    A spine carries a plain block of colour and bars where a title would be. No words.
    """
    size, tall = 1024, 288
    sheet = Image.new("RGB", (size, size), "#d9d2c2")
    draw, rng = ImageDraw.Draw(sheet), random.Random(17)
    for row in range(3):
        for column in range(20):
            left, right, top = round(column * size / 20), round((column + 1) * size / 20) - 1, row * tall
            ground = rng.choice(SPINES)
            pale = int(ground[:2], 16) > 120
            ink, second = ("#2a2d31", "#8d5a3c") if pale else ("#e9e4d8", "#c9a37a")
            draw.rectangle((left, top, right, top + tall - 1), f"#{ground}")
            if rng.random() < .4:
                draw.rectangle((left, top + tall - rng.randint(30, 96), right, top + tall - 1), f"#{rng.choice(SPINES)}")
            middle, wide = (left + right) // 2, rng.randint(7, 12)
            start = top + rng.randint(24, 60)
            for bar in range(rng.randint(1, 2)):
                x = middle - wide // 2 + (bar * (wide + 5) - 4 if bar or wide < 9 else 0)
                draw.rectangle((x, start, x + wide - (6 if bar else 2), start + rng.randint(70, 150) // (bar + 1)), second if bar else ink)
            draw.ellipse((middle - 5, top + tall - 26, middle + 5, top + tall - 16), ink)
            for edge, tone in ((left, 24), (right - 1, 40)):
                draw.rectangle((edge, top, edge + 1, top + tall - 1), tuple(max(0, v - tone) for v in bytes.fromhex(ground)))
    for x in range(size // 2):
        shade = rng.uniform(.80, 1)
        draw.line((x, tall * 3, x, size), tuple(int(v * shade) for v in (226, 219, 202)))
    for index in range(8):
        draw.rectangle((size // 2 + index * 64, tall * 3, size // 2 + index * 64 + 63, size), f"#{SPINES[(index * 4 + 3) % 15]}")
    save("company-books-d", sheet.resize((512, 512), Image.LANCZOS), 80)


# ---- screens -----------------------------------------------------------------

CELL = (512, 288)
SLOT = 64
MONO, SANS = "/System/Library/Fonts/Menlo.ttc", "/System/Library/Fonts/HelveticaNeue.ttc"
CODE = """export function plan(items, week) {
  const open = items.filter((item) => !item.done);
  const sorted = [...open].sort(byPriority);
  return sorted.slice(0, week.capacity);
}

function byPriority(a, b) {
  if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
  return b.value - a.value;
}

test('blocked work goes last', () => {
  const next = plan([blocked, ready], week);
  expect(next[0]).toBe(ready);
});

export const week = { capacity: 5 };""".splitlines()
WORDS = {"export": "#c792ea", "function": "#c792ea", "const": "#c792ea", "return": "#c792ea", "if": "#c792ea", "test": "#82aaff", "expect": "#82aaff"}


def font(size, path=SANS):
    return ImageFont.truetype(path, size)


def code_editor(draw):
    draw.rectangle((0, 0, 512, 288), "#12151c")
    draw.rectangle((0, 0, 104, 288), "#0d1016")
    draw.rectangle((104, 0, 512, 18), "#0d1016")
    draw.rectangle((104, 0, 186, 18), "#12151c")
    draw.text((114, 4), "plan.js", "#cfd6e4", font(9))
    for index, name in enumerate(("src", "  plan.js", "  week.js", "  board.js", "  list.js", "tests", "  plan.test.js", "styles", "readme")):
        draw.text((10, 12 + index * 15), name, "#dfe6f2" if index == 1 else "#7d879a", font(9))
    face = font(9, MONO)
    for row, line in enumerate(CODE):
        y = 26 + row * 15
        draw.text((112, y), f"{row + 1:2}", "#465066", face)
        x = 136
        for part in line.replace("(", " ( ").split(" "):
            word = part.strip()
            color = WORDS.get(word, "#c3e88d" if "'" in word else "#f78c6c" if word.strip(";,)").isdigit() else "#cdd5e3")
            draw.text((x, y), part, color, face)
            x += draw.textlength(part + ("" if part == "(" else " "), face) if part else draw.textlength(" ", face)


def task_board(draw):
    draw.rectangle((0, 0, 512, 288), "#eef0f3")
    draw.rectangle((0, 0, 512, 26), "#ffffff")
    draw.text((14, 7), "Board", "#20242c", font(12))
    rng = random.Random(8)
    for column, (title, count) in enumerate((("To do", 5), ("Doing", 3), ("Review", 2), ("Done", 4))):
        x = 12 + column * 124
        draw.rounded_rectangle((x, 36, x + 116, 280), 5, "#e2e5ea")
        draw.text((x + 8, 41), title, "#4a5160", font(10))
        y = 58
        for _ in range(count):
            tall = rng.choice((34, 42, 50))
            if y + tall > 276:
                break
            draw.rounded_rectangle((x + 6, y, x + 110, y + tall), 4, "#ffffff")
            draw.rectangle((x + 12, y + 7, x + 12 + rng.choice((20, 28)), y + 10), rng.choice(("#5b8def", "#e0a23c", "#5fa777", "#b0626a")))
            for line in range((tall - 16) // 9):
                draw.rectangle((x + 12, y + 16 + line * 9, x + 12 + rng.randint(48, 90), y + 19 + line * 9), "#b4bac5")
            y += tall + 6


def road_map(draw):
    draw.rectangle((0, 0, 512, 288), "#ffffff")
    draw.rectangle((0, 0, 512, 30), "#1f2937")
    draw.text((14, 8), "Roadmap", "#ffffff", font(13))
    for week in range(9):
        x = 118 + week * 44
        draw.line((x, 38, x, 280), "#e4e7ec")
        draw.text((x + 6, 36), f"W{week + 1}", "#8a93a3", font(9))
    draw.line((272, 38, 272, 280), "#d6542a", 2)
    rows = (("Research", 0, 3, "#7aa2e3"), ("Interviews", 1, 2, "#7aa2e3"), ("Prototype", 2, 4, "#e3b062"), ("Usability test", 4, 2, "#e3b062"),
            ("Build", 4, 4, "#6fae88"), ("Review", 6, 2, "#6fae88"), ("Release", 8, 1, "#c0727c"))
    for index, (title, start, long, color) in enumerate(rows):
        y = 56 + index * 32
        draw.text((14, y + 3), title, "#38404e", font(11))
        draw.rounded_rectangle((122 + start * 44, y, 114 + (start + long) * 44, y + 18), 5, color)


def design_canvas(draw):
    draw.rectangle((0, 0, 512, 288), "#2a2c31")
    draw.rectangle((0, 0, 84, 288), "#1f2125")
    draw.rectangle((420, 0, 512, 288), "#1f2125")
    for index in range(11):
        draw.rectangle((10 + (index % 3) * 6, 16 + index * 16, 60 + (index % 4) * 5, 20 + index * 16), "#5d626d")
        draw.rectangle((430, 16 + index * 22, 500, 28 + index * 22), "#2f3238")
    for x, dark in ((104, False), (212, False), (320, True)):
        page, ink, soft = ("#17191e", "#eef0f4", "#3a3e47") if dark else ("#fbfaf7", "#22252b", "#dcdad4")
        draw.rounded_rectangle((x, 34, x + 88, 236), 8, page)
        draw.rectangle((x + 8, 46, x + 40, 50), ink)
        draw.rounded_rectangle((x + 8, 58, x + 80, 112), 4, "#e08a4e" if x == 212 else soft)
        for line, wide in enumerate((66, 58, 70, 40)):
            draw.rectangle((x + 8, 122 + line * 9, x + 8 + wide, 125 + line * 9), ink if line == 0 else soft)
        draw.rounded_rectangle((x + 8, 166, x + 42, 206), 4, soft)
        draw.rounded_rectangle((x + 46, 166, x + 80, 206), 4, soft)
        draw.rounded_rectangle((x + 8, 214, x + 80, 228), 6, "#3f78d8")
    draw.rectangle((210, 32, 302, 238), outline="#4d9bff", width=2)


def lock_screen(draw):
    for y in range(288):
        t = y / 288
        draw.line((0, y, 512, y), tuple(int(a + (b - a) * t) for a, b in zip((24, 34, 58), (112, 74, 78))))
    rng = random.Random(4)
    for depth, tone in ((190, "#5a4256"), (215, "#3b2f45"), (244, "#201d30")):
        draw.polygon([(0, 288), *((x, depth + rng.randint(-16, 16)) for x in range(0, 540, 34)), (512, 288)], tone)
    draw.text((212, 80), "18:40", "#f3ece6", font(36))


def writing(draw):
    draw.rectangle((0, 0, 512, 288), "#d9dbde")
    draw.rectangle((0, 0, 512, 22), "#f5f6f7")
    draw.rectangle((106, 30, 406, 288), "#ffffff")
    draw.text((130, 48), "Meeting notes", "#23272e", font(17))
    face = font(10)
    lines = ("Decisions", "- Keep the first version small", "- Test the form with five people", "- Move search to the next cycle", "",
             "Next steps", "- Draft the onboarding copy", "- Fix the two open layout bugs", "- Share the prototype on Friday", "", "Questions", "- Who owns the release notes?")
    for index, line in enumerate(lines):
        draw.text((130, 78 + index * 16), line, "#23272e" if line and line[0] != "-" else "#555c68", face)


def corridor():
    """The landing behind the door, as a slot of glass 0.14 m wide shows it: a lit ceiling, a wall, a dark skirting, a floor."""
    width, height = SLOT, CELL[1] * 2
    v, u = np.mgrid[0:height, 0:width] / np.array([height, width])[:, None, None]
    wall = np.array([.60, .47, .34]) * (.34 + .66 * np.exp(-((v - .10) / .30) ** 2))[..., None]
    wall *= np.where(np.abs(u - .72) < .03, .45, 1)[..., None]
    ground = np.array([.30, .25, .21]) * (.45 + .55 * np.exp(-((v - .80) / .05) ** 2))[..., None]
    picture = np.where((v > .78)[..., None], ground, wall)
    picture = np.where(((v > .755) & (v <= .78))[..., None], .06, picture)
    picture = np.where(((v > .035) & (v < .055) & (u > .15) & (u < .85))[..., None], np.array([1, .92, .78]), picture)
    return to_picture(picture).filter(ImageFilter.GaussianBlur(1.2))


def screens():
    """Six screens, three across and two down, then the corridor. company_parts.py knows the screens as cells 0 to 5."""
    sheet = Image.new("RGB", (CELL[0] * 3 + SLOT, CELL[1] * 2))
    sheet.paste(corridor(), (CELL[0] * 3, 0))
    for index, paint in enumerate((code_editor, task_board, road_map, design_canvas, lock_screen, writing)):
        cell = Image.new("RGB", CELL)
        paint(ImageDraw.Draw(cell))
        sheet.paste(cell, (index % 3 * CELL[0], index // 3 * CELL[1]))
    save("company-screens-d", sheet, 84)


# ---- things drawn by hand -------------------------------------------------------

def marker(draw, points, color, width, rng, close=False):
    """A line with the wobble of a hand."""
    if close:
        points = [*points, points[0]]
    path = []
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        steps = max(2, int(np.hypot(bx - ax, by - ay) / 14))
        path += [(ax + (bx - ax) * i / steps + rng.uniform(-1.1, 1.1), ay + (by - ay) * i / steps + rng.uniform(-1.1, 1.1)) for i in range(steps)]
    draw.line([*path, points[-1]], color, width, joint="curve")


def whiteboard():
    """A user flow in marker, with the ghosts of what was wiped away. 1024 x 512."""
    rng = random.Random(12)
    board = Image.new("RGB", (1024, 512), "#eceeed")
    ghost = Image.new("RGB", board.size, "#eceeed")
    smear = ImageDraw.Draw(ghost)
    for _ in range(26):
        x, y = rng.randint(0, 900), rng.randint(30, 480)
        smear.line((x, y, x + rng.randint(60, 240), y + rng.randint(-14, 14)), rng.choice(("#d9dedf", "#dfd9d8", "#d8dcd6")), rng.randint(8, 26))
    board = Image.blend(board, ghost.filter(ImageFilter.GaussianBlur(7)), .8)
    draw = ImageDraw.Draw(board)
    ink, blue, red = "#23272d", "#2c5aa0", "#b4453a"
    boxes = [(60, 90, 220, 180), (320, 60, 500, 150), (320, 230, 500, 320), (610, 90, 790, 180), (610, 260, 790, 350), (850, 170, 975, 262)]
    for l, t, r, b in boxes:
        marker(draw, [(l, t), (r, t), (r, b), (l, b)], ink, 4, rng, True)
    for (ax, ay), (bx, by) in (((224, 122), (314, 104)), ((224, 150), (314, 268)), ((504, 104), (604, 130)), ((504, 276), (604, 302)), ((794, 136), (846, 196)), ((794, 304), (846, 240))):
        marker(draw, [(ax, ay), (bx, by)], blue, 4, rng)
        turn = np.arctan2(by - ay, bx - ax)
        for side in (2.6, -2.6):
            marker(draw, [(bx, by), (bx + np.cos(turn + side) * 17, by + np.sin(turn + side) * 17)], blue, 4, rng)
    hand = ImageFont.truetype("/System/Library/Fonts/Noteworthy.ttc", 30)
    for (l, t, r, b), word in zip(boxes, ("Visit", "Browse", "Search", "Compare", "Save", "Decide")):
        draw.text(((l + r) / 2, (t + b) / 2), word, ink, hand, anchor="mm")
    marker(draw, [(596, 72), (806, 66), (812, 196), (600, 200)], red, 5, rng, True)
    draw.text((706, 40), "start here?", red, hand, anchor="mm")
    for row, words in enumerate(("1  fewer steps", "2  test early", "3  ship small")):
        draw.text((70, 330 + row * 48), words, blue, hand)
    marker(draw, [(66, 474), (236, 470)], blue, 4, rng)
    for i, tall in enumerate((36, 58, 50, 84, 100)):
        marker(draw, [(600 + i * 44, 480), (600 + i * 44, 480 - tall), (628 + i * 44, 480 - tall), (628 + i * 44, 480)], ink, 4, rng)
    marker(draw, [(586, 370), (586, 484), (838, 484)], ink, 4, rng)
    return board


def wireframe(rng):
    """One printed page of a screen design. 170 x 240."""
    page = Image.new("RGB", (170, 240), "#f4f2ec")
    draw = ImageDraw.Draw(page)
    grey, dark = "#c4c2bb", "#5f6064"
    draw.rectangle((14, 14, 156, 226), outline=dark, width=2)
    draw.rectangle((22, 22, 60, 27), dark)
    y = 38
    while y < 206:
        kind = rng.randrange(3)
        if kind == 0:
            draw.rectangle((22, y, 148, y + 44), outline=grey, width=2)
            draw.line((22, y, 148, y + 44), grey)
            draw.line((148, y, 22, y + 44), grey)
            y += 54
        elif kind == 1:
            for i in range(4):
                draw.rectangle((22, y + i * 8, 22 + rng.randint(70, 126), y + i * 8 + 3), grey)
            y += 40
        else:
            for i in range(3):
                draw.rectangle((22 + i * 44, y, 60 + i * 44, y + 30), outline=grey, width=2)
            y += 40
    return page


def poster(style):
    """Quiet abstract prints for the walls. 340 x 512."""
    size = (340, 512)
    if style == 0:
        art = Image.new("RGB", size, "#d9d2c4")
        draw = ImageDraw.Draw(art)
        for i in range(17):
            draw.arc((40 - i * 7, 120 + i * 9, 300 + i * 7, 640 + i * 9), 180, 360, "#3a4550", 5)
        draw.ellipse((196, 66, 268, 138), "#b9573a")
        return art
    art = Image.new("RGB", size, "#2e3a40")
    draw = ImageDraw.Draw(art)
    for i, tone in enumerate(("#46555a", "#6d7a78", "#a39c8b", "#cdbfa3")):
        draw.polygon([(0, 180 + i * 80), (120, 130 + i * 92), (230, 200 + i * 74), (340, 140 + i * 90), (340, 512), (0, 512)], tone)
    return art


def sketches():
    """The board on the left; five printed pages and two prints on the right. company_parts.py holds the cells."""
    sheet = Image.new("RGB", (1024, 1024), "#eceeed")
    sheet.paste(whiteboard(), (0, 0))
    rng = random.Random(3)
    for index in range(4):
        sheet.paste(wireframe(rng), (index % 2 * 170, 512 + index // 2 * 256))
    for index in range(2):
        sheet.paste(poster(index), (344 + index * 340, 512))
    save("company-sketches-d", sheet, 82)


def smaller():
    """The kit's weave at the size this room needs: its cloth is never seen from close by."""
    shared = Image.open(OUT.parent / "textures/fabric-n.webp").convert("RGB")
    save("company-fabric-n", shared.resize((256, 256), Image.LANCZOS), 88)


if __name__ == "__main__":
    if sys.argv[1:2] == ["--city"]:
        city(sys.argv[2])
    elif len(sys.argv) > 1 and Path(sys.argv[1]).is_dir():
        floor(Path(sys.argv[1]))
        paint()
        books()
        screens()
        sketches()
        smaller()
    else:
        sys.exit(__doc__)
