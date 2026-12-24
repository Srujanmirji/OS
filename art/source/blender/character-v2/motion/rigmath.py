"""GLB animation reader and rotation helpers. Run inside Blender (its glTF reader decodes meshopt)."""
import numpy as np
from io_scene_gltf2.io.imp.gltf2_io_binary import BinaryData
from io_scene_gltf2.io.imp.gltf2_io_gltf import glTFImporter

SIDES = {"l": 1, "r": -1}  # left is +X; the character faces -Y


def quat_matrix(q):
    """Rotation matrices from xyzw quaternions, shape (..., 4) to (..., 3, 3)."""
    q = np.asarray(q, float)
    x, y, z, w = np.moveaxis(q / np.linalg.norm(q, axis=-1, keepdims=True), -1, 0)
    return np.stack([
        1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
        2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
        2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
    ], -1).reshape(*q.shape[:-1], 3, 3)


def log_rotation(m):
    """Rotation vectors of matrices, shape (..., 3, 3) to (..., 3)."""
    q = matrix_quat(m)
    q = q * np.where(q[..., 3:] < 0, -1, 1)
    size = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    return q[..., :3] * np.where(size < 1e-9, 2, 2 * np.arctan2(size, q[..., 3:]) / np.maximum(size, 1e-9))


def exp_rotation(v):
    """Rotation matrices of rotation vectors, shape (..., 3) to (..., 3, 3)."""
    v = np.asarray(v, float)
    angle = np.linalg.norm(v, axis=-1, keepdims=True)
    half = np.where(angle < 1e-9, .5, np.sin(angle / 2) / np.maximum(angle, 1e-9))
    return quat_matrix(np.concatenate([v * half, np.cos(angle / 2)], -1))


def rotate(axis, degrees):
    v = np.zeros(np.shape(degrees) + (3,))
    v[..., "xyz".index(axis)] = np.radians(degrees)
    return exp_rotation(v)


def pchip(x, y, at):
    """Monotone cubic through keys: smooth, and never overshoots a held value."""
    x, y, at = np.asarray(x, float), np.asarray(y, float), np.asarray(at, float)
    if y.ndim > 1:
        return np.stack([pchip(x, column, at) for column in y.T], -1)
    h, slope = np.diff(x), np.diff(y) / np.diff(x)
    m = np.zeros(len(x))
    same = slope[1:] * slope[:-1] > 0
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        m[1:-1] = np.where(same, (w1 + w2) / (w1 / slope[:-1] + w2 / slope[1:]), 0)
    i = np.clip(np.searchsorted(x, at, "right") - 1, 0, len(h) - 1)
    t = np.clip((at - x[i]) / h[i], 0, 1)
    return hermite(t, y[i], y[i + 1], m[i] * h[i], m[i + 1] * h[i])


def hermite(t, a, b, da, db):
    return (a * (2 * t**3 - 3 * t**2 + 1) + da * (t**3 - 2 * t**2 + t)
            + b * (3 * t**2 - 2 * t**3) + db * (t**3 - t**2))


def smoothstep(x, a=0., b=1.):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def matrix_quat(m):
    """xyzw quaternions of rotation matrices, shape (..., 3, 3) to (..., 4)."""
    d = np.diagonal(m, axis1=-2, axis2=-1)
    trace = d.sum(-1)
    candidates = np.stack([
        np.stack([1 + 2 * d[..., 0] - trace, m[..., 1, 0] + m[..., 0, 1], m[..., 2, 0] + m[..., 0, 2], m[..., 2, 1] - m[..., 1, 2]], -1),
        np.stack([m[..., 1, 0] + m[..., 0, 1], 1 + 2 * d[..., 1] - trace, m[..., 2, 1] + m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0]], -1),
        np.stack([m[..., 2, 0] + m[..., 0, 2], m[..., 2, 1] + m[..., 1, 2], 1 + 2 * d[..., 2] - trace, m[..., 1, 0] - m[..., 0, 1]], -1),
        np.stack([m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1], 1 + trace], -1),
    ], -2)
    best = np.argmax(np.concatenate([d, trace[..., None]], -1), -1)
    q = np.take_along_axis(candidates, best[..., None, None], -2)[..., 0, :]
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def frame(u, h):
    """Orthonormal basis (columns) with first axis u and second axis h made perpendicular to it."""
    u, h = np.broadcast_arrays(unit(u), np.asarray(h, float))
    h = unit(h - u * np.sum(u * h, -1, keepdims=True))
    return np.stack([u, h, np.cross(u, h)], -1)


def transpose(m):
    return np.swapaxes(m, -1, -2)


def apply(m, v):
    return np.einsum("...ij,...j->...i", m, v)


class Glb:
    """Joint hierarchy plus sampled world transforms, in Blender's Z-up axes."""

    def __init__(self, path):
        self.gltf = glTFImporter(str(path), {"import_user_extensions": []})
        self.gltf.read()
        self.nodes = self.gltf.data.nodes
        self.names = [n.name or str(i) for i, n in enumerate(self.nodes)]
        self.parent = {c: i for i, n in enumerate(self.nodes) for c in n.children or []}
        self.order = []
        stack = list(reversed(self.gltf.data.scenes[0].nodes))
        while stack:
            node = stack.pop()
            self.order.append(node)
            stack.extend(self.nodes[node].children or [])

    def accessor(self, index):
        return BinaryData.decode_accessor(self.gltf, index).astype(float)

    @property
    def animation(self):
        return self.gltf.data.animations[0]

    def world(self, times=None):
        """World (rotations, positions) per joint name at the given times."""
        animated = times is not None
        times = np.asarray(times if animated else (0.,), float)
        local = {i: {"translation": np.tile(n.translation or (0, 0, 0), (len(times), 1)).astype(float),
                     "rotation": np.tile(n.rotation or (0, 0, 0, 1), (len(times), 1)).astype(float)}
                 for i, n in enumerate(self.nodes)}
        if animated:
            for channel in self.animation.channels:
                kind = channel.target.path
                if kind == "scale":
                    continue
                sampler = self.animation.samplers[channel.sampler]
                keys, values = self.accessor(sampler.input)[:, 0], self.accessor(sampler.output)
                if kind == "rotation":  # keep neighbours in one hemisphere, then nlerp
                    flips = np.cumprod(np.where(np.sum(values[1:] * values[:-1], 1) < 0, -1, 1))
                    values = np.concatenate([values[:1], values[1:] * flips[:, None]])
                local[channel.target.node][kind] = np.stack(
                    [np.interp(times, keys, column) for column in values.T], 1)
        zup = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]])
        rotations, positions = {}, {}
        for i in self.order:
            r, p = quat_matrix(local[i]["rotation"]), local[i]["translation"]
            if i in self.parent:
                pr, pp = rotations[self.parent[i]], positions[self.parent[i]]
                rotations[i], positions[i] = pr @ r, pp + np.einsum("tij,tj->ti", pr, p)
            else:
                rotations[i], positions[i] = zup @ r, p @ zup.T
        return ({self.names[i]: rotations[i] for i in self.order},
                {self.names[i]: positions[i] for i in self.order})

    @property
    def duration(self):
        return max(self.accessor(sampler.input)[-1, 0] for sampler in self.animation.samplers)
