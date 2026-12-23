"""Numpy painters for the skin, shirt, trousers and gear textures. Row 0 is the bottom; positions are rest-pose metres."""
import math

import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

import hair
from atlas import add_normals, blur, hexa, linear, load, srgb, to_normal
from bake import dilate
from meshkit import smoothstep


def value_noise(p, scale, seed=0):
    """Hashed trilinear value noise in 0..1 for (n, 3) positions."""
    q = p * scale + seed * 17.13 + 1000
    cell = np.floor(q).astype(np.int64)
    f = (q - cell).astype(np.float32)
    f = f * f * (3 - 2 * f)
    total = np.zeros(len(p), np.float32)
    for corner in range(8):
        bit = np.array([corner & 1, corner >> 1 & 1, corner >> 2 & 1])
        c = cell + bit
        h = (c[:, 0] * 374761393 + c[:, 1] * 668265263 + c[:, 2] * 2147483647 + seed * 1274126177) & 0xffffffff
        h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
        value = ((h ^ (h >> 16)) & 0xffff) / 65535
        total += (value * np.prod(np.where(bit, f, 1 - f), axis=1)).astype(np.float32)
    return total


def field(position, mask, scale, seed=0):
    out = np.full(mask.shape, .5, np.float32)
    out[mask] = value_noise(position[mask], scale, seed)
    return out


def orm(ao, rough, metal=0):
    return np.dstack([ao, rough, np.broadcast_to(np.asarray(metal, np.float32), ao.shape)])


class Strokes:
    """Paint hairs given in 3D onto the atlas through the nearest texel."""

    def __init__(self, position, mask, region):
        chosen = mask & region
        self.pixels = np.argwhere(chosen)
        points = position[chosen]
        self.tree = KDTree(len(points))
        for i, p in enumerate(points):
            self.tree.insert(p, i)
        self.tree.balance()
        self.ink = np.zeros(mask.shape, np.float32)

    def line(self, start, end, weight):
        for t in np.linspace(0, 1, 16):
            p = start + (end - start) * t
            _, index, distance = self.tree.find(p)
            if distance < .004:
                y, x = self.pixels[index]
                level = weight * math.sin(math.pi * (.12 + .83 * t)) ** .5
                self.ink[y, x] = max(self.ink[y, x], level)


def facial_strokes(position, mask, face, tree, rng):
    """Moustache, brows, chin and jaw stubble as short hairs. Returns ink 0..1."""
    region = (position[..., 1] < -.07) & (position[..., 2] > face['chin'] - .02) & (position[..., 2] < face['eye'][2] + .05)
    pen = Strokes(position, mask, region)

    def skin(x, z):
        hit = tree.ray_cast(Vector((x, -.5, z)), Vector((0, 1, 0)))[0]
        return None if hit is None else np.array(hit)

    def hair_at(x, z, dx, dz, length, weight):
        norm = math.hypot(dx, dz)
        a, b = skin(x, z), skin(x + dx / norm * length, z + dz / norm * length)
        if a is not None and b is not None and np.linalg.norm(a - b) < length * 2.2:
            pen.line(a, b, weight)
    mouth, nose = face['mouth'], face['nose']
    half, lip = .0248, face['lip']
    for _ in range(760):
        # A thin moustache on the upper lip: clear philtrum, fading past the corners of the mouth.
        a = rng.uniform(0, 1)
        side = rng.choice((-1, 1))
        if rng.random() > smoothstep(.02, .20, a) * .85 + .15:
            continue
        low = lip + .0003 - (lip - mouth - .0006) * .72 * a ** 2.2
        top = low + .0054 - .0026 * a
        z = low + max(top - low, .0012) * rng.beta(1.2, 1.5)
        hair_at(side * a * half, z, side * (.45 + .8 * a), -1, rng.uniform(.0022, .0042), rng.uniform(.25, .7) * (1 - .6 * a ** 4))
    brow = face['eye'][2]
    for side in (-1, 1):
        for _ in range(240):
            s = rng.uniform(0, 1)
            x = side * (.0110 + .0420 * s)
            z = brow + .0155 + .0048 * math.sin(math.pi * min(1, s * .78 + .05)) - .0045 * s ** 3
            z += rng.normal(0, .0016) * (1.1 - .6 * s)
            hair_at(x, z, side, .75 - 1.1 * s, rng.uniform(.004, .008), rng.uniform(.5, 1) * (1 - .4 * s ** 3))
    return pen.ink


def paint_skin(baker, sources, face, scalp, tree, hand):
    """Reference tone over the pack's photographic skin, with pores, lips, stubble and an under-hair scalp."""
    rng = np.random.default_rng(3)
    position, mask = baker.position()
    photo, even = baker.texture(sources['photo']), baker.texture(sources['even'])
    relief = baker.normal(sources['relief'], .8)
    ao = blur(baker.occlusion(32, .12), 1.5)
    eyes = baker.attribute('part') > .5
    eye_colour = baker.texture(sources['eye'])
    x, y, z = np.moveaxis(position, 2, 0)
    ex, ey, ez = face['eye']
    head = z > 1.36
    front = head & (y < -.06)

    direction = position[mask] - hair.CENTRE
    inside = np.full(mask.shape, -90., np.float32)
    inside[mask] = scalp.inside(direction)
    inside[~head] = -90

    cheek = mask & front & (np.abs(np.abs(x) - .042) < .010) & (np.abs(z - (ez - .034)) < .008)
    luminance = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
    ref_photo, ref_even = photo[cheek].mean(0), even[cheek].mean(0)
    tone = linear(hexa('#a3745a'))
    grey = lambda c, ref: (luminance(c) / luminance(ref))[..., None]
    photographic = np.clip(.6 * photo / ref_photo + .4 * grey(photo, ref_photo), .02, 3) ** .72
    plain = np.clip(.15 * even / ref_even + .85 * grey(even, ref_even), .02, 3) ** 1.05
    # The photo skin has painted cropped hair and chest hair: use it on the face and hands only.
    usable = smoothstep(-2, -9, inside) * smoothstep(-.045, -.075, y) * smoothstep(face['chin'] - .035, face['chin'] - .008, z)
    usable = np.where(head, usable, 1)
    usable = blur(usable.astype(np.float32), 6)[..., None]
    colour = tone * (photographic * usable + plain * (1 - usable))
    # Keep the photographic lows from going muddy.
    level = luminance(colour) / luminance(tone)
    colour *= (np.clip(level, .34, 1.45) / np.maximum(level, 1e-3))[..., None]

    def spot(cx, cz, rx, rz, both=True):
        dx = (np.abs(x) - cx) / rx if both else (x - cx) / rx
        return np.exp(-(dx ** 2 + ((z - cz) / rz) ** 2)) * front

    def tint(weight, factor):
        nonlocal colour
        colour = colour * (1 + weight[..., None] * (np.asarray(factor) - 1))
    tint(spot(0, face['nose'] + .010, .013, .012, False), (1.10, .93, .90))
    tint(spot(.043, ez - .030, .018, .016), (1.07, .96, .94))
    tint(spot(ex, ez - .0165, .017, .006), (.80, .76, .80))
    tint(blur(baker.attribute('ears').astype(np.float32), 5), (1.05, .95, .94))
    lips = blur(smoothstep(.25, .75, baker.attribute('lips')).astype(np.float32), 1.6) * front
    lip_tone = linear(hexa('#8b5b4b'))
    colour = colour * (1 - .42 * lips[..., None]) + lip_tone * (.42 * lips)[..., None]
    seam = np.exp(-((z - face['mouth']) / .0011) ** 2) * (np.abs(x) < .025) * front
    tint(seam, (.42, .36, .36))
    blotch = field(position, mask, 55, 1) * .6 + field(position, mask, 140, 2) * .4
    colour *= (1 + .13 * (blotch - .5))[..., None]
    colour *= np.dstack([1 + .05 * (field(position, mask, 38, 7) - .5), np.ones_like(x), np.ones_like(x)])

    # Pores and fine relief.
    pore = np.clip((field(position, mask, 1150, 3) - .62) * 3.2, 0, 1)
    grain = field(position, mask, 2100, 4)
    creases = field(position * [1, 1, 2.2], mask, 480, 5)
    height = -.55 * pore + .30 * grain + .35 * creases
    pores = to_normal(blur(height, .5), .6)
    colour *= (1 - .10 * pore)[..., None]

    # Stubble: dark points in the beard area plus drawn hairs.
    jaw = smoothstep(face['nose'] + .004, face['mouth'] + .004, z + .28 * np.clip(np.abs(x) - .030, 0, 1))
    beard = smoothstep(-.058, -.072, y) * smoothstep(face['chin'] - .038, face['chin'] - .010, z) * jaw * (1 - lips)
    chin = np.exp(-(x / .022) ** 2 - ((z - face['chin'] - .010) / .013) ** 2)
    dots = smoothstep(.66, .80, field(position, mask, 1500, 6))
    amount = beard * (.35 + .65 * chin)
    colour = colour * (1 - (amount * (.15 + .42 * dots))[..., None] * np.array([.88, .92, .85]))
    ink = blur(facial_strokes(position, mask, face, tree, rng), .5) * 1.45
    shadow = blur(ink, 4) * .45
    ink = np.clip(ink + shadow, 0, .93)[..., None]
    black = linear(hexa('#17110e'))
    colour = colour * (1 - ink) + black * ink

    # Scalp under the cards, breaking up at the hairline.
    edge = inside + 3 * (field(position, mask, 300, 8) - .5) + 5 * (field(position, mask, 1700, 9) - .5)
    under = blur(smoothstep(-.5, 6.0, edge).astype(np.float32), 1.0) * .96
    colour = colour * (1 - under[..., None]) + linear(hexa('#120e0c')) * under[..., None]

    # Hands: warmer knuckles, paler nails.
    nails = smoothstep(.5, .9, baker.attribute('nail'))
    colour = colour * (1 - .55 * nails[..., None]) + linear(hexa('#c79a80')) * (.55 * nails)[..., None]

    rough = .56 + .10 * (blotch - .5) + .10 * pore - .06 * spot(0, ez + .035, .05, .03, False) - .10 * lips
    rough -= .08 * spot(0, face['nose'] + .012, .012, .02, False)
    rough = np.where(under > .5, .72, rough) + .06 * beard - .14 * nails
    rough = rough + (.80 - rough) * np.clip(ink[..., 0], 0, 1)
    inner = np.clip(baker.attribute('inner') * 1.3, 0, 1)  # mouth slit: dark and matt
    colour = colour * (1 - inner[..., None]) + linear(hexa('#1d0f0c')) * inner[..., None]
    rough = rough * (1 - inner) + inner
    base = srgb(np.clip(colour * (.80 + .20 * ao)[..., None], 0, 1))
    normal = add_normals(relief, pores)
    base = np.where(eyes[..., None], srgb(eye_colour), base)
    rough = np.where(eyes, .18, rough)
    normal = np.where(eyes[..., None], [.5, .5, 1], normal)
    return dilate(base, mask), dilate(normal, mask), dilate(orm(ao, rough), mask)


def cloth_weave(position, mask, path, metres, size, texel):
    """Tile a Poly Haven fabric normal in atlas space at real scale."""
    tile = load(path)[..., :3]
    rows, columns = tile.shape[:2]
    grid = (np.arange(size) * texel / metres * columns).astype(int)
    return tile[np.ix_(grid % rows, grid % columns)]


def paint_shirt(baker, sources, texel, pitch=.0205):
    """Navy cloth with white pinstripes that follow the grain of each tailored panel."""
    position, mask = baker.position()
    pack = baker.texture(sources['shirt'])
    relief = baker.normal(sources['shirt_normal'], .9)
    ao = baker.occlusion(32, .10)
    part = np.round(baker.attribute('part'))
    phase = baker.attribute('stripe')
    size = mask.shape[0]
    luminance = pack.mean(2)
    detail = luminance / np.maximum(blur(luminance, 28), 1e-3)
    detail = np.clip(detail, .55, 1.35)
    u = np.arange(size)[None] * texel + phase
    distance = np.abs((u / pitch + .5) % 1 - .5) * pitch
    line = np.clip((.00078 - distance) / texel + .5, 0, 1)
    thread = field(position, mask, 900, 2)
    line *= .62 + .38 * thread
    navy, white = linear(hexa('#181c35')), linear(hexa('#aeb6cc'))
    mottling = .86 + .28 * field(position, mask, 26, 1)
    colour = navy * (mottling * detail ** 1.1)[..., None]
    colour = colour * (1 - (line * .68)[..., None]) + white * (detail * line * .68)[..., None]
    weave = cloth_weave(position, mask, sources['poplin_normal'], .16, size, texel)
    normal = add_normals(relief, weave * .55 + np.array([.5, .5, 1]) * .45)
    rough = .80 + .08 * (thread - .5)
    x, y, z = np.moveaxis(position, 2, 0)
    cuff = baker.attribute('cuff')

    def stitch(distance, width=.0012):
        return np.exp(-(distance / width) ** 2)
    chest = y < -.03
    middle = sources['placket']
    placket = (stitch(np.abs(x - middle) - .0165) + .6 * stitch(np.abs(x - middle) - .0135, .0007)) * chest * (z < sources['notch'])
    px, top, low = np.abs(x - (middle + .083)), sources['pocket'], sources['pocket'] - .118
    foot = low - .012 * (1 - np.clip(px / .050, 0, 1))
    pocket = (stitch(px - .050) * (z < top) * (z > foot) + (stitch(z - top) + stitch(z - top + .022, .0007) + stitch(z - foot)) * (px < .050)) * chest
    band = stitch(cuff - .058, .0016) + .6 * stitch(cuff - .005, .0008) + .6 * stitch(cuff - .053, .0008)
    lines = np.clip(placket + pocket + band, 0, 1) * (part == 0)
    colour *= (1 - .50 * lines)[..., None]
    normal = add_normals(normal, to_normal(-blur(lines, .7), 1.6))
    button = part == 1
    colour = np.where(button[..., None], linear(hexa('#2c3452')), colour)
    rough = np.where(button, .34, rough)
    normal = np.where(button[..., None], [.5, .5, 1], normal)
    shade = np.clip(ao, 0, 1) ** .8
    base = srgb(np.clip(colour * (.72 + .28 * shade)[..., None], 0, 1))
    return dilate(base, mask), dilate(normal, mask), dilate(orm(shade, rough), mask)


def paint_trousers(baker, sources, texel, sculpt, rig):
    from garments import authored, leg_frame
    position, mask = baker.position()
    folds = baker.normal(high=sculpt, reach=.012)
    sculpt.hide_render = True
    ao = baker.occlusion(32, .12)
    size = mask.shape[0]
    weave = cloth_weave(position, mask, sources['suiting_normal'], .14, size, texel)
    loops = baker.attribute('part') > .5
    folds = np.where(loops[..., None], [.5, .5, 1], folds)
    normal = add_normals(folds, weave * .5 + np.array([.5, .5, 1]) * .5)
    thread = field(position, mask, 1100, 3)
    melange = field(position * [1, 1, .15], mask, 700, 4)
    charcoal = linear(hexa('#2e3034'))
    colour = charcoal * (.86 + .16 * thread + .14 * melange + .10 * (field(position, mask, 20, 5) - .5))[..., None]
    lateral = np.zeros(mask.shape, np.float32)
    lateral[mask] = leg_frame(position[mask], rig)[:, 0]
    x, y, z = np.moveaxis(position, 2, 0)
    z = authored(z)
    # Pressed edge catches light; fly, side seam and slant pocket read as fine dark lines.
    crease = np.exp(-(lateral / .0016) ** 2) * smoothstep(.93, .82, z)
    colour *= (1 + .28 * crease)[..., None]

    def seam(distance, width=.0011):
        return np.exp(-(distance / width) ** 2)
    front = y < -.02
    fly = seam(x - .020 + .9 * np.clip(.875 - z, 0, 1)) * front * smoothstep(.850, .862, z) * (z < .985)
    pocket = seam((np.abs(x) - .118) + .30 * (z - .93)) * front * smoothstep(.845, .855, z) * (z < .978)
    welt = seam(z - .905) * (y > .02) * smoothstep(.030, .034, np.abs(x)) * smoothstep(.115, .111, np.abs(x))
    middle = seam(x) * (z > .80)
    lines = np.clip(fly + pocket + welt + .7 * middle, 0, 1) * ~loops
    colour *= (1 - .55 * lines)[..., None]
    normal = add_normals(normal, to_normal(-blur(lines, .7), 1.4))
    shade = np.clip(ao, 0, 1)
    base = srgb(np.clip(colour * (.66 + .34 * shade)[..., None], 0, 1))
    return dilate(base, mask), dilate(normal, mask), dilate(orm(shade, .86 + .06 * (thread - .5)), mask)


def paint_gear(baker, sources, texel):
    """Belt, buckle, sneakers, frame and lens in one atlas, told apart by the baked part number."""
    position, mask = baker.position()
    part = np.round(baker.attribute('part'))
    shoe = baker.texture(sources['shoe'])
    height = baker.attribute('sole')
    ao = baker.occlusion(32, .08)
    x, y, z = np.moveaxis(position, 2, 0)
    size = mask.shape[0]
    grain = field(position, mask, 900, 1)
    fine = field(position, mask, 2200, 2)
    flat = np.array([.5, .5, 1])

    def paint(colour):
        return np.broadcast_to(linear(hexa(colour)), (*mask.shape, 3)).astype(np.float32)
    belt, buckle, shoes, frame, lens = (part == i for i in range(5))
    colour, rough, metal = paint('#101011'), np.full(mask.shape, .5, np.float32), np.zeros(mask.shape, np.float32)
    leather = np.tile(load(sources['leather_normal'], size // 4)[..., :3], (4, 4, 1)) * .6 + flat * .4
    normal = np.where(belt[..., None], leather, flat)
    colour = np.where(belt[..., None], paint('#151313') * (.8 + .5 * grain)[..., None], colour)
    rough = np.where(belt, .46 + .12 * fine, rough)
    colour = np.where(buckle[..., None], paint('#96989c'), colour)
    rough = np.where(buckle, .26 + .10 * fine, rough)
    metal = np.where(buckle, 1, metal)
    # Sneakers: the pack photo keeps its panels and laces, desaturated so no brand colours survive.
    grey = shoe @ np.array([.35, .40, .25], np.float32)
    local = np.clip(grey / np.maximum(blur(grey, 40), 1e-3), .30, 2.4)
    local = 1 + (local - 1) * (1 - .7 * smoothstep(-.05, -.01, y))  # calm the busy heel panels
    upper = paint('#25262a') * (local * (.85 + .3 * fine))[..., None]
    sole = smoothstep(.0345, .0330, height)
    tread = smoothstep(.0045, .0035, height)
    stitch = np.exp(-((height - .0295) / .0007) ** 2) * .35
    rubber = paint('#c9c5bb') * (.88 + .16 * grain - .18 * smoothstep(.016, .002, height) - stitch)[..., None]
    shoe_colour = upper * (1 - sole[..., None]) + rubber * sole[..., None]
    shoe_colour = shoe_colour * (1 - .75 * tread[..., None])
    colour = np.where(shoes[..., None], shoe_colour, colour)
    rough = np.where(shoes, .66 + .10 * fine, rough)
    bump = to_normal(blur(local * (1 - sole) + .3 * fine - .8 * np.exp(-((height - .0340) / .0012) ** 2), .8), 1.6)
    normal = np.where(shoes[..., None], bump, normal)
    colour = np.where(frame[..., None], paint('#0b0b0c'), colour)
    rough = np.where(frame, .30, rough)
    fade = smoothstep(-.02, .02, z - sources['lens_z'])
    colour = np.where(lens[..., None], paint('#07080a') * (1.5 - .7 * fade)[..., None], colour)
    rough = np.where(lens, .05, rough)
    ao = np.where(lens | frame | buckle, np.maximum(ao, .8), ao)
    base = srgb(np.clip(colour * (.7 + .3 * ao)[..., None], 0, 1))
    return dilate(base, mask), dilate(normal, mask), dilate(orm(ao, rough, metal), mask)
