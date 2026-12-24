"""Painted image helpers: strand atlas, image IO, height to normal. Arrays are (h, w, c), row 0 at the bottom."""
import bpy
import numpy as np

STRIPS = 8


def srgb(c):
    c = np.asarray(c, float)
    return np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def hexa(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def blur(a, sigma):
    """Separable gaussian on the first two axes."""
    if sigma <= 0:
        return a
    r = int(3 * sigma + 1)
    k = np.exp(-.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    f = np.fft.rfft
    out = np.asarray(a, np.float32)
    for axis in (0, 1):
        n = out.shape[axis] + 2 * r
        pad = [(r, r) if i == axis else (0, 0) for i in range(out.ndim)]
        p = np.pad(out, pad, mode='edge')
        kernel = np.zeros(n)
        kernel[:2 * r + 1] = k
        shape = [1] * out.ndim
        shape[axis] = -1
        spec = f(p, axis=axis) * f(np.roll(kernel, -r)).reshape(shape)
        q = np.fft.irfft(spec, n, axis=axis)
        out = np.take(q, range(r, n - r), axis=axis).astype(np.float32)
    return out


def to_normal(height, strength):
    """Tangent-space normal map (OpenGL, 0..1) from a height image."""
    dy, dx = np.gradient(np.asarray(height, float))
    n = np.dstack([-dx * strength, -dy * strength, np.ones_like(dx)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def add_normals(base, detail):
    """Combine two 0..1 tangent normal maps."""
    a, b = base * 2 - 1, detail * 2 - 1
    n = np.dstack([a[..., 0] + b[..., 0], a[..., 1] + b[..., 1], a[..., 2] * np.maximum(b[..., 2], .1)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def load(path, size=None):
    image = bpy.data.images.load(str(path))
    if size:
        image.scale(size, size)
    w, h = image.size
    out = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(out)
    bpy.data.images.remove(image)
    return out.reshape(h, w, 4)


def save(array, path, data=False):
    """Write a high-quality WebP master and return the loaded image datablock."""
    h, w = array.shape[:2]
    channels = array.shape[2]
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :channels] = np.clip(array, 0, 1)
    image = bpy.data.images.new(path.stem, w, h, alpha=channels == 4)
    image.alpha_mode = 'CHANNEL_PACKED'
    image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(path)
    image.file_format = 'WEBP'
    image.save(quality=84 if path.stem.endswith('base') else 78 if path.stem.endswith('normal') else 66)
    bpy.data.images.remove(image)
    out = bpy.data.images.load(str(path))
    out.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    out.alpha_mode = 'CHANNEL_PACKED'
    return out


def strand_atlas(size=1024):
    """Eight strand strips: root at the bottom, tip at the top. Returns base (rgba), normal, orm.

    Every strand leans a little towards its root or tip in the normal map and has its own roughness, so a highlight
    breaks into strands instead of lying over the hair as one pale patch.
    """
    rng = np.random.default_rng(9)
    ss = 2
    H, W = size, size * ss
    strip_w = W // STRIPS
    cover = np.zeros((H, W), np.float32)
    tone = np.zeros((H, W), np.float32)
    depth = np.full((H, W), -1, np.float32)
    strand = np.full((H, W), .5, np.float32)  # one random number per strand
    v = (np.arange(H) + .5) / H
    # strands, locks, root gap, tip fall-off start, wobble
    recipe = [(150, 7, .5), (150, 6, .5), (140, 8, .55), (150, 5, .5), (74, 5, .35), (64, 4, .35), (20, 5, .2)]
    for strip, (count, locks, full) in enumerate(recipe):
        x0 = strip * strip_w
        lock_x = np.sort(rng.uniform(.14, .86, locks))
        lock_end = rng.uniform(.80, 1.0, locks)
        lock_bend = rng.normal(0, .035, (locks, 2))
        for _ in range(count):
            x = rng.uniform(.05, .95)
            k = int(np.argmin(np.abs(lock_x - x) + rng.normal(0, .05, locks)))
            end = lock_end[k] * rng.uniform(full, 1) ** .8  # ragged ends: strands that stop together make a blade
            pull = np.clip(v / end, 0, 1) ** 1.5 * rng.uniform(.30, .92)
            bend = lock_bend[k, 0] * np.sin(v * 3.1) + lock_bend[k, 1] * np.sin(v * 6.3 + 1)
            cx = x + (lock_x[k] - x) * pull + bend + rng.normal(0, .004) * np.sin(v * rng.uniform(6, 14) + rng.uniform(0, 6))
            half = rng.uniform(1.2, 2.5) * ss * .62 * np.clip((end - v) / .24, 0, 1) ** .7 * (.85 + .15 * np.clip(v / .05, 0, 1))
            begin = rng.uniform(0, .30 if strip > 4 else .16) ** 1.3
            level = rng.uniform(0, 1)
            shade = rng.uniform(.35, 1) ** 1.3
            draw(cover, tone, depth, strand, x0 + np.clip(cx, .02, .98) * strip_w, half, level, shade, (v < end) & (v > begin), rng.random())
    under = cover[:, :strip_w] < .9  # strip 0 is solid: dark hair shows between its strands
    tone[:, :strip_w][under], depth[:, :strip_w][under], cover[:, :strip_w] = .22, .1, 1
    # Strip 7: short facial hairs, many separate strokes.
    x0 = 7 * strip_w
    for _ in range(46):
        start, span = rng.uniform(-.05, .55), rng.uniform(.30, .55)
        x = rng.uniform(.08, .92)
        cx = x + rng.normal(0, .10) * np.clip((v - start) / span, 0, 1) ** 1.5
        inside = (v > start) & (v < start + span)
        half = 2.1 * ss * np.sin(np.clip((v - start) / span, 0, 1) * np.pi) ** .55
        draw(cover, tone, depth, strand, x0 + np.clip(cx, .03, .97) * strip_w, half, rng.uniform(), rng.uniform(.4, .9), inside, rng.random())
    cover = cover.reshape(H, size, ss).mean(2)
    tone = tone.reshape(H, size, ss).mean(2) / np.maximum(cover, 1e-3)
    height = np.maximum(depth, 0).reshape(H, size, ss).mean(2)
    strand = strand.reshape(H, size, ss).mean(2)
    shell = np.arange(size) < size // STRIPS  # strip 0 only shows between the locks, so it stays in shade
    solid = cover > .05
    tone = np.where(solid, tone, .45)
    dark, light = linear(hexa('#030304')), linear(hexa('#1a191c'))
    root = (.55 + .45 * np.clip(v / .25, 0, 1))[:, None]
    tone = tone * np.where(shell, .45, 1)
    base = srgb(dark + (light - dark) * (np.clip(tone, 0, 1) * root)[..., None] ** 1.5)
    rgba = np.dstack([base, np.clip(cover * 1.25, 0, 1)])
    assert rgba[:, :size // STRIPS - 1, 3].min() > .9, 'the under-shell strip must stay opaque'
    lean = (blur(strand, .5) - .5) * np.where(shell, 0, .62)
    normal = add_normals(to_normal(blur(height * cover, .6), 1.9), np.dstack([.5 + 0 * lean, .5 + lean / 2, 1 + 0 * lean]))
    ao = (.62 + .38 * np.clip(v / .35, 0, 1))[:, None] * (.72 + .28 * height)
    # Strips differ in sheen as well, so neighbouring locks never light up together as one patch.
    sheen = np.array([0, .10, -.04, .04, .12, 0, .05, .10])[np.arange(size) * STRIPS // size]
    rough = np.where(shell, .95, .50 + sheen + .20 * (strand * 7.3 % 1))
    orm = np.dstack([ao, rough, np.zeros_like(ao)])
    return rgba, normal, orm


def draw(cover, tone, depth, strand, cx, half, level, shade, inside, tag):
    """Splat one strand: cx and half are per-row pixel centre and half width."""
    H, W = cover.shape
    reach = int(np.ceil(half.max())) + 1
    rows = np.nonzero(inside & (half > .15))[0]
    base = np.floor(cx[rows]).astype(int)
    for off in range(-reach, reach + 1):
        col = base + off
        ok = (col >= 0) & (col < W)
        r, c = rows[ok], col[ok]
        dist = np.abs(c + .5 - cx[r])
        a = np.clip(half[r] - dist + .5, 0, 1)
        round_ = np.sqrt(np.clip(1 - (dist / np.maximum(half[r], .5)) ** 2, 0, 1))
        z = level * .6 + .4 * round_
        front = z > depth[r, c]
        cover_new = np.maximum(cover[r, c], a)
        write = front & (a > .3)
        tone[r[write], c[write]] = (shade * (.55 + .45 * round_))[write]
        depth[r[write], c[write]] = z[write]
        strand[r[write], c[write]] = tag
        cover[r, c] = cover_new
