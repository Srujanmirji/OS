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
    # Two tapered halves that follow the bow of the lip and fall just past the corners.
    half = face['corner'] + .0030
    for _ in range(760):
        a, side = rng.uniform(0, 1), rng.choice((-1, 1))
        if rng.random() > .62 + .38 * smoothstep(.02, .16, a) - .45 * smoothstep(.80, 1, a):
            continue
        x = a * half
        lip = float(np.interp(min(x, face['corner'] - .002), *face['top'].T))
        low = lip + .0012 - .0022 * float(smoothstep(.86, 1, a))
        thick = .0040 - .0022 * a ** 2
        z = low + thick * rng.beta(1.3, 1.6)
        hair_at(side * x, z, side * (.45 + 1.5 * a), -1, rng.uniform(.0028, .0052), rng.uniform(.18, .55) * (1 - .55 * a ** 4))
    brow = face['eye'][2]
    for side in (-1, 1):
        for _ in range(240):
            s = rng.uniform(0, 1)
            x = side * (.0110 + .0420 * s)
            z = brow + .0127 + .0042 * math.sin(math.pi * min(1, s * .78 + .05)) - .0045 * s ** 3
            z += rng.normal(0, .0016) * (1.1 - .6 * s)
            hair_at(x, z, side, .75 - 1.1 * s, rng.uniform(.004, .008), rng.uniform(.5, 1) * (1 - .4 * s ** 3))
    return pen.ink


def paint_skin(baker, sources, face, scalp, tree, joints):
    """Reference tone over the pack's photographic skin, with pores, lips, stubble, nails and an under-hair fade."""
    rng = np.random.default_rng(3)
    position, mask = baker.position()
    photo, even = baker.texture(sources['photo']), baker.texture(sources['even'])
    ao = blur(baker.occlusion(32, .12), 1.5)
    eyes = baker.attribute('part') > .5
    eye_colour = baker.texture(sources['eye'])
    x, y, z = np.moveaxis(position, 2, 0)
    ex, ey, ez = face['eye']
    head = z > 1.36
    front = head & (y < -.06)
    luminance = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)

    direction = position[mask] - hair.CENTRE
    inside = np.full(mask.shape, -90., np.float32)
    inside[mask] = scalp.inside(direction)
    inside[~head] = -90

    cheek = mask & front & (np.abs(np.abs(x) - .042) < .010) & (np.abs(z - (ez - .034)) < .008)
    ref_photo, ref_even = photo[cheek].mean(0), even[cheek].mean(0)
    tone = linear(hexa('#a4755a'))
    grey = lambda c, ref: (luminance(c) / luminance(ref))[..., None]
    photographic = np.clip(.6 * photo / ref_photo + .4 * grey(photo, ref_photo), .02, 3) ** .62
    plain = np.clip(.15 * even / ref_even + .85 * grey(even, ref_even), .02, 3) ** .8
    # The photo skin has painted cropped hair and chest hair: use it on the face and hands only, faded over 5 cm.
    usable = smoothstep(-6, -20, inside) * smoothstep(-.050, -.105, y) * smoothstep(face['chin'] - .030, face['chin'] + .012, z)
    usable = np.where(head, usable, np.abs(x) > .2).astype(np.float32)
    relief = baker.normal(sources['relief'], .8)
    relief = relief * usable[..., None] + np.array([.5, .5, 1]) * (1 - usable[..., None])
    usable = usable[..., None]
    colour = tone * (photographic * usable + plain * (1 - usable))
    level = luminance(colour) / luminance(tone)  # keep the photographic lows from going muddy
    colour *= (np.clip(level, .52, 1.35) / np.maximum(level, 1e-3))[..., None]

    def spot(cx, cz, rx, rz, both=True):
        dx = (np.abs(x) - cx) / rx if both else (x - cx) / rx
        return np.exp(-(dx ** 2 + ((z - cz) / rz) ** 2)) * front

    def tint(weight, factor):
        nonlocal colour
        colour = colour * (1 + weight[..., None] * (np.asarray(factor) - 1))
    nose = spot(0, face['nose'] + .010, .013, .013, False)
    cheeks = spot(.043, ez - .030, .020, .017)
    ears = blur(smoothstep(.2, .8, baker.attribute('ears')).astype(np.float32), 4)
    brow = spot(0, ez + .045, .060, .026, False)
    tint(nose, (1.15, .88, .82))
    tint(cheeks, (1.10, .93, .89))
    tint(ears, (1.10, .90, .85))
    tint(brow, (.96, .98, .92))
    tint(spot(ex, ez - .0165, .017, .006), (.80, .76, .80))
    tint(smoothstep(1.50, 1.44, z) * head, (.97, .95, .92))

    # Lips follow the mesh: the painted parting is traced from the geometry, not from a level line.
    parting = np.polyval(face['line'], x ** 2)
    across = np.clip(np.abs(x) / face['corner'], 0, 1.3)
    lips = blur(smoothstep(.25, .75, baker.attribute('lips')).astype(np.float32), 2.6) * front
    lower = smoothstep(0, -.003, z - parting)
    lip_tone = linear(hexa('#8a5644')) * (1 - lower[..., None]) + linear(hexa('#a9675c')) * lower[..., None]
    texture = np.clip(level, .8, 1.2)[..., None]
    colour = colour * (1 - .78 * lips[..., None]) + lip_tone * texture * (.78 * lips)[..., None]
    near_line = np.exp(-((z - parting) / .0014) ** 2) * smoothstep(1.04, .55, across) * front
    tint(near_line, (.64, .51, .50))
    tint(np.exp(-((np.abs(x) - face['corner']) / .0030) ** 2 - ((z - parting) / .0028) ** 2) * front, (.84, .79, .78))
    # Soft smile folds from the wings of the nose to just outside the corners.
    t = np.clip((face['nose'] + .006 - z) / (face['nose'] + .006 - face['mouth'] + .004), 0, 1)
    fold = np.abs(x) - (.0190 + (face['corner'] + .0085 - .0190) * t ** .8)
    tint(np.exp(-(fold / .0032) ** 2) * front * smoothstep(0, .12, t) * smoothstep(1, .75, t), (.88, .84, .83))

    blotch = field(position, mask, 55, 1) * .6 + field(position, mask, 140, 2) * .4
    colour *= (1 + .10 * (blotch - .5))[..., None]
    red = field(position, mask, 90, 7) - .5
    colour *= np.dstack([1 + .07 * red, 1 - .03 * red, 1 - .05 * red])

    # Pores and fine relief, coarser on the nose and cheeks.
    pore = np.clip((field(position, mask, 1700, 3) - .60) * 3.0, 0, 1)
    grain = field(position, mask, 2100, 4)
    creases = field(position * [1, 1, 2.2], mask, 480, 5)
    coarse = .75 + .6 * nose + .4 * cheeks
    height = (-.75 * pore * coarse + .30 * grain + .40 * creases) * (1 - .7 * lips)
    height += lips * (field(position * [1, 1, .22], mask, 1100, 12) - .5) * .9  # lip creases
    pores = to_normal(blur(height, .5), .50)
    colour *= (1 - .12 * pore * (1 - lips))[..., None]

    # Stubble: separate follicle dots, densest on the chin and jaw, thinning over the cheek.
    jaw = smoothstep(face['nose'] + .006, face['mouth'] + .002, z + .34 * np.clip(np.abs(x) - .030, 0, 1))
    beard = smoothstep(-.050, -.078, y) * smoothstep(face['chin'] - .030, face['chin'] - .004, z) * jaw * (1 - lips)
    chin = np.exp(-(x / .024) ** 2 - ((z - face['chin'] - .012) / .015) ** 2)
    amount = beard * (.38 + .62 * chin)
    dots = np.zeros(mask.shape, np.float32)
    rows, columns = np.nonzero(mask & (beard > .05))
    keep = rng.random(len(rows)) < .075 * amount[rows, columns]
    dots[rows[keep], columns[keep]] = rng.uniform(.45, 1, keep.sum())
    dots = np.maximum(dots, .45 * np.roll(dots, 1, 0))
    colour = colour * (1 - (.24 * amount + .52 * dots)[..., None] * np.array([1.0, .93, .84]))
    ink = blur(facial_strokes(position, mask, face, tree, rng), .5) * 1.55
    shadow = blur(ink, 5) * .30
    ink = np.clip(ink + shadow, 0, .84)[..., None]
    black = linear(hexa('#15110f'))
    colour = colour * (1 - ink) + black * ink

    # Clipped fade under every hair border: single hairs thin out over about 15 mm of bare skin.
    forehead = (np.abs(x) < .055) & (y < 0)
    reach = np.where(forehead, -3.5, -11.)
    fade = np.clip((inside + 1.3 * (field(position, mask, 330, 8) - .5) - reach) / (2.0 - reach), 0, 1) ** 1.6
    solid = smoothstep(.0, 4.5, inside + 1.2 * (field(position, mask, 300, 11) - .5))
    chance = .5 * smoothstep(.25, .75, field(position * [1, 1, .5], mask, 1300, 9)) + .5 * rng.random(mask.shape)
    stipple = blur((chance < .75 * fade).astype(np.float32), .55)
    under = np.clip(np.maximum(.72 * stipple + .22 * fade, solid * .97), 0, .97)
    colour = colour * (1 - under[..., None]) + linear(hexa('#121011')) * under[..., None]

    # Hands: nails with a clear edge, redder tips and knuckles, creases over every joint.
    nails = smoothstep(.45, .75, baker.attribute('nail'))
    rim = np.clip(blur(nails.astype(np.float32), 2.2) * (1 - nails) * 3, 0, 1)
    knuckle, crease, tip = hand_marks(position, mask, joints)
    tint(knuckle, (1.06, .87, .82))
    tint(tip, (1.10, .88, .84))
    tint(np.clip(crease, 0, 1), (.74, .66, .64))
    tint(rim, (.70, .62, .60))
    colour = colour * (1 - .62 * nails[..., None]) + linear(hexa('#d0a08c')) * (.62 * nails)[..., None]
    pores = add_normals(pores, to_normal(-blur(crease + .8 * rim, .8), 1.6))

    rough = np.full(mask.shape, .53, np.float32)
    rough += -.13 * nose - .11 * spot(0, ez + .038, .040, .024, False) + .07 * smoothstep(1.50, 1.45, z) * head
    rough += .08 * (blotch - .5) + .12 * pore - .05 * lips * lower
    rough = np.where(under > .5, .72, rough) + .06 * beard - .20 * nails
    rough = rough + (.80 - rough) * np.clip(ink[..., 0], 0, 1)
    inner = np.clip(baker.attribute('inner') * 1.3, 0, 1)  # mouth slit: dark and matt
    colour = colour * (1 - inner[..., None]) + linear(hexa('#46251f')) * inner[..., None]
    rough = np.clip(rough * (1 - inner) + inner, .3, 1)
    base = srgb(np.clip(colour * (.80 + .20 * ao)[..., None], 0, 1))
    normal = add_normals(relief, pores)
    base = np.where(eyes[..., None], srgb(eye_colour), base)
    rough = np.where(eyes, .18, rough)
    normal = np.where(eyes[..., None], [.5, .5, 1], normal)
    return dilate(base, mask), dilate(normal, mask), dilate(orm(ao, rough), mask)


def hand_marks(position, mask, joints):
    """Redness over the knuckles, crease lines across the finger joints and redness at the tips."""
    knuckle, crease, tip = (np.zeros(mask.shape, np.float32) for _ in range(3))
    hands = mask & (np.abs(position[..., 0]) > .2)
    p = position[hands]
    out = np.zeros((3, len(p)), np.float32)
    for at, along, up, reach, last in joints:
        rel = p - at
        t, high = rel @ along, rel @ up
        near = np.exp(-(np.linalg.norm(rel, axis=1) / reach) ** 4)
        top = smoothstep(-.001, .004, high)
        if last:
            out[2] = np.maximum(out[2], near)
            continue
        out[0] = np.maximum(out[0], near * top)
        lines = sum(np.exp(-((t - s) / .00045) ** 2) for s in (-.0022, 0, .0021))
        out[1] = np.maximum(out[1], .55 * lines * near * np.where(high > 0, top, 1))
    knuckle[hands], crease[hands], tip[hands] = out
    return knuckle, crease, tip


def cloth_weave(position, mask, path, metres, size, texel):
    """Tile a Poly Haven fabric normal in atlas space at real scale."""
    tile = load(path)[..., :3]
    rows, columns = tile.shape[:2]
    grid = (np.arange(size) * texel / metres * columns).astype(int)
    return tile[np.ix_(grid % rows, grid % columns)]


def paint_shirt(baker, sources, texel, pitch=.0215):
    """Navy cloth with fine pinstripes laid along the grain of each tailored panel."""
    from collar import PANELS
    position, mask = baker.position()
    made = baker.attribute('made') > .5
    x, y, z = np.moveaxis(position, 2, 0)
    middle = sources['placket']
    # The pack relief supplies the folds; its own buttons, placket and collar are painted out.
    keep = np.where(made, 0, 1 - smoothstep(.030, .022, np.abs(x - middle)) * (y < -.03)).astype(np.float32)
    pack = baker.texture(sources['shirt'])
    flat = np.array([.5, .5, 1])
    relief = baker.normal(sources['shirt_normal'], .9)
    relief = relief * keep[..., None] + flat * (1 - keep[..., None])
    ao = baker.occlusion(32, .10)
    part = np.round(baker.attribute('part'))
    panel = np.round(baker.attribute('panel'))
    along = baker.attribute('along')
    size = mask.shape[0]
    luminance = pack.mean(2)
    detail = np.clip(luminance / np.maximum(blur(luminance, 28), 1e-3), .70, 1.25)
    detail = 1 + (detail - 1) * keep
    grain = sources['grain']
    thread, seam = np.zeros(mask.shape, np.float32), np.full(mask.shape, 9., np.float32)
    for name, number in PANELS.items():
        here = mask & (panel == number)
        if not here.any():
            continue
        if name in ('body', 'placket'):
            thread[here], seam[here] = grain.torso(position[here])
        elif name == 'collar':
            thread[here] = along[here]
        else:
            thread[here] = grain.sleeve(position[here], name[-1]) + (.007 if name.startswith('cuff') else 0)
    distance = np.abs((thread / pitch) % 1 - .5) * pitch  # the button line falls between two stripes
    line = np.clip((.00055 - distance) / texel + .5, 0, 1)
    fibre = field(position, mask, 900, 2)
    line *= (.66 + .34 * fibre) * (.80 + .20 * field(position, mask, 60, 9))
    navy, white = linear(hexa('#22304c')), linear(hexa('#b9bfd0'))
    mottling = .88 + .24 * field(position, mask, 26, 1)
    colour = navy * (mottling * detail)[..., None]
    colour = colour * (1 - (line * .50)[..., None]) + white * (detail * line * .50)[..., None]
    weave = cloth_weave(position, mask, sources['poplin_normal'], .16, size, texel)
    normal = add_normals(relief, weave * .5 + flat * .5)
    rough = .70 + .08 * (fibre - .5)
    cuff = baker.attribute('cuff')

    def stitch(distance, width=.0010):
        return np.exp(-(distance / width) ** 2)
    chest = y < -.03
    px, top, low = np.abs(x - (middle + .083)), sources['pocket'], sources['pocket'] - .118
    foot = low - .012 * (1 - np.clip(px / .050, 0, 1))
    pocket = (stitch(px - .050) * (z < top) * (z > foot) + (stitch(z - top) + stitch(z - top + .022, .0007) + stitch(z - foot)) * (px < .050)) * chest
    band = stitch(cuff - .058, .0014) + .6 * stitch(cuff - .005, .0008) + .6 * stitch(cuff - .053, .0008)
    lines = np.clip(pocket + band, 0, 1) * (panel != PANELS['collar']) * (panel != PANELS['placket']) + stitch(seam, .0011) + .8 * (stitch(baker.attribute('armhole'), .0014) + .5 * stitch(baker.attribute('armhole') - .006, .0007))
    # Top stitching: 5 mm in from the collar edge and either side of the placket.
    leaf = baker.attribute('leaf')
    lines += .7 * stitch((leaf - .90) * .05, .0008) * (panel == PANELS['collar'])
    lines += .7 * stitch(np.abs(x - middle) - .0120, .0007) * (panel == PANELS['placket'])
    lines = np.clip(lines, 0, 1) * (part == 0)
    colour *= (1 - .42 * lines)[..., None]
    normal = add_normals(normal, to_normal(-blur(lines, .7), 1.4))
    button = part == 1
    colour = np.where(button[..., None], linear(hexa('#39415f')), colour)
    rough = np.where(button, .34, rough)
    normal = np.where(button[..., None], flat, normal)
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
    normal = add_normals(folds, weave * .2 + np.array([.5, .5, 1]) * .8)
    thread = field(position, mask, 1100, 3)
    melange = field(position * [1, 1, .15], mask, 700, 4)
    charcoal = linear(hexa('#34373d'))
    colour = charcoal * (.86 + .16 * thread + .14 * melange + .10 * (field(position, mask, 20, 5) - .5))[..., None]
    lateral = np.zeros(mask.shape, np.float32)
    lateral[mask] = leg_frame(position[mask], rig)[:, 0]
    x, y, z = np.moveaxis(position, 2, 0)
    z = authored(z)
    # Fly, side seam, welt and slant pocket are narrow grooves, only a little darker than the cloth.

    def seam(distance, width=.0011):
        return np.exp(-(distance / width) ** 2)
    front = y < -.02
    fly = seam(x - .020 + .9 * np.clip(.875 - z, 0, 1)) * front * smoothstep(.850, .862, z) * (z < .985)
    pocket = seam((np.abs(x) - .118) + .30 * (z - .93)) * front * smoothstep(.845, .855, z) * (z < .978)
    welt = seam(z - .905) * (y > .02) * smoothstep(.030, .034, np.abs(x)) * smoothstep(.115, .111, np.abs(x))
    middle = seam(x) * (z > .80)
    lines = np.clip(fly + pocket + welt + .7 * middle, 0, 1) * ~loops
    colour *= (1 - .20 * lines)[..., None]
    normal = add_normals(normal, to_normal(-blur(lines, .7), 1.5))
    shade = np.clip(ao, 0, 1)
    base = srgb(np.clip(colour * (.66 + .34 * shade)[..., None], 0, 1))
    return dilate(base, mask), dilate(normal, mask), dilate(orm(shade, .76 + .06 * (thread - .5)), mask)


def paint_gear(baker, sources, texel):
    """Belt, buckle, sneakers, frame and lens in one atlas, told apart by the baked part number."""
    from garments import shoe_middle
    position, mask = baker.position()
    part = np.round(baker.attribute('part'))
    ao = baker.occlusion(32, .08)
    x, y, z = np.moveaxis(position, 2, 0)
    size = mask.shape[0]
    grain = field(position, mask, 900, 1)
    fine = field(position, mask, 2200, 2)
    flat = np.array([.5, .5, 1])

    def paint(colour):
        return np.broadcast_to(linear(hexa(colour)), (*mask.shape, 3)).astype(np.float32)
    belt, buckle, shoes, frame, lens, laces, soles = (part == i for i in range(7))
    colour, rough, metal = paint('#101011'), np.full(mask.shape, .5, np.float32), np.zeros(mask.shape, np.float32)
    leather = np.tile(load(sources['leather_normal'], size // 4)[..., :3], (4, 4, 1)) * .6 + flat * .4
    normal = np.where(belt[..., None], leather, flat)
    colour = np.where(belt[..., None], paint('#151313') * (.8 + .5 * grain)[..., None], colour)
    rough = np.where(belt, .46 + .12 * fine, rough)
    colour = np.where(buckle[..., None], paint('#96989c'), colour)
    rough = np.where(buckle, .26 + .10 * fine, rough)
    metal = np.where(buckle, 1, metal)

    # Sneaker upper laid out from its shape: toe cap, eyestay, tongue, heel counter, stitched edges, eyelets.
    across = np.abs(x) - shoe_middle(y)
    side = np.abs(across)
    line = lambda distance, width: np.exp(-(distance / width) ** 2)
    toe = -.132 + 9 * across ** 2 - y  # positive towards the toe
    stay = np.maximum(side - (.0290 + .10 * np.clip(y + .10, 0, 1)), np.maximum(-.128 - y, y + .030))  # negative inside the eyestay
    tongue = (side < .0135) & (y > -.122) & (y < .0)
    heel = y - (.052 - .45 * (z - .03))
    overlay = ((toe > 0) | (stay < 0) | (heel > 0)) & ~tongue
    knit = (np.sin(x * 2 * np.pi / .0022) * np.sin((y + z) * 2 * np.pi / .0022)) * .5 + .5
    upper = np.where(overlay[..., None], paint('#1e2025'), paint('#2a2d34') * (.82 + .30 * knit)[..., None])
    upper = np.where(tongue[..., None], paint('#2f3239') * (.85 + .25 * knit)[..., None], upper)
    border = np.where(tongue, 9, np.minimum(np.minimum(np.abs(toe), np.abs(stay)), np.abs(heel)))
    border = np.minimum(border, np.where((y > -.122) & (y < -.03), np.abs(side - .0135), 9))
    stitch = line(border - .0030, .0006) * (np.sin((x + y) * 2 * np.pi / .0030) > -.3) * overlay
    rows = np.abs((y + .118) / .0136 - np.round((y + .118) / .0136)) * .0136
    eyelet = np.hypot(rows, side - .0190) * np.where((y > -.123) & (y < -.045), 1, 9)
    upper = upper * (1 - .45 * line(border, .0010))[..., None] + paint('#6b7078') * (.45 * stitch)[..., None]
    upper = np.where((eyelet < .0024)[..., None], paint('#0c0c0d'), upper)
    lace_shadow = line(rows, .0045) * (side < .020) * (y > -.125) * (y < -.043)
    upper = upper * (1 - .5 * lace_shadow)[..., None]
    colour = np.where(shoes[..., None], upper * (.92 + .16 * fine)[..., None], colour)
    rough = np.where(shoes, np.where(overlay, .52, .82) + .08 * fine, rough)
    bump = blur((1.4 * overlay + .35 * knit * ~overlay - 1.6 * line(border, .0009) + .5 * stitch).astype(np.float32), .7)
    normal = np.where(shoes[..., None], to_normal(bump, 1.1), normal)
    cord = np.sin((x * 1.0 + y * 1.6) * 2 * np.pi / .0021) * .5 + .5
    colour = np.where(laces[..., None], paint('#4a4d55') * (.70 + .45 * cord)[..., None], colour)
    rough = np.where(laces, .85, rough)

    groove = line(z - .0225, .0008) + .6 * line(z - .0065, .0008)
    scuff = smoothstep(.55, .85, field(position * [1, 1, 3], mask, 130, 5)) * smoothstep(.016, .002, z)
    rubber = paint('#bdb9b0') * (.94 + .08 * grain - .22 * scuff - .30 * groove)[..., None]
    under = smoothstep(.0022, .0010, z)
    colour = np.where(soles[..., None], rubber * (1 - .70 * under)[..., None], colour)
    rough = np.where(soles, .62 + .10 * fine, rough)
    normal = np.where(soles[..., None], to_normal(blur(.15 * fine - groove, .7), 1.4), normal)

    colour = np.where(frame[..., None], paint('#0b0b0c'), colour)
    rough = np.where(frame, .50, rough)
    fade = smoothstep(-.02, .02, z - sources['lens_z'])
    colour = np.where(lens[..., None], paint('#0a0c0d') * (1.7 - .9 * fade)[..., None], colour)
    rough = np.where(lens, .07, rough)
    ao = np.where(lens | frame | buckle, np.maximum(ao, .8), ao)
    base = srgb(np.clip(colour * (.7 + .3 * ao)[..., None], 0, 1))
    return dilate(base, mask), dilate(normal, mask), dilate(orm(ao, rough, metal), mask)
