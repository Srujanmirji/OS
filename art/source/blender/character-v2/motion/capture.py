"""Read Mesh2Motion clips as human measurements: world rotation deltas and arm angles over one cycle."""
from pathlib import Path

import numpy as np
from rigmath import SIDES, Glb, exp_rotation, log_rotation, transpose, unit

HARMONICS = 6


def periodic(samples, phase):
    """Evaluate a smooth closed curve through evenly spaced samples of one cycle."""
    n = len(samples)
    spectrum = np.fft.rfft(samples, axis=0) / n
    k = np.arange(min(HARMONICS, (n - 1) // 2) + 1)
    waves = np.exp(2j * np.pi * np.outer(phase, k)) * np.where(k > 0, 2, 1)
    return np.real(waves @ spectrum[k])


class Capture:
    """One source clip. Rotations are world-space deltas from the T-pose, so bone axes do not matter."""

    def __init__(self, folder, name):
        glb = Glb(Path(folder) / f"{name}.glb")
        rest, self.rest_positions = glb.world()
        self.frames = round(glb.duration * 24)
        rotations, self.positions = glb.world(np.arange(self.frames + 1) / 24)
        self.delta = {b: rotations[b] @ transpose(rest[b]) for b in rotations}
        # Some loops repeat the first pose in the last key, others stop one key short of it.
        limbs = ["thigh_l", "calf_l", "upperarm_l", "lowerarm_l", "spine_03"]
        def turn(a, b):
            return max(np.linalg.norm(log_rotation(transpose(self.delta[x][a]) @ self.delta[x][b])) for x in limbs)
        self.period = self.frames if turn(-1, 0) < .2 * turn(0, 1) else self.frames + 1

    def _curve(self, samples, phase, loop):
        if loop:
            return periodic(samples[:self.period], phase)
        x = np.clip(phase, 0, 1) * self.frames
        return np.stack([np.interp(x, np.arange(self.frames + 1), c) for c in samples.reshape(self.frames + 1, -1).T], 1)

    def rotation(self, bone, phase, loop=True):
        """Mean rotation vector and per-sample deviation from it, both in world axes."""
        delta = self.delta[bone]
        used = delta[:self.period] if loop else delta
        mean = used[0]
        for _ in range(8):
            mean = exp_rotation(log_rotation(used @ mean.T).mean(0)) @ mean
        return log_rotation(mean), self._curve(log_rotation(delta @ mean.T), phase, loop)

    def pelvis_shift(self, phase, loop=True):
        """Hip travel around its mean as a fraction of leg length."""
        rest = self.rest_positions
        leg = sum(np.linalg.norm(rest[a][0] - rest[b][0]) for a, b in (("thigh_l", "calf_l"), ("calf_l", "foot_l")))
        path = self.positions["pelvis"] / leg
        return self._curve(path - path[:self.period].mean(0), phase, loop)

    def arm(self, side, phase, loop=True):
        """Shoulder flexion, abduction and elbow flexion in degrees."""
        p = self.positions
        upper = unit(p[f"lowerarm_{side}"] - p[f"upperarm_{side}"])
        fore = unit(p[f"hand_{side}"] - p[f"lowerarm_{side}"])
        angles = np.degrees(np.stack([
            np.unwrap(np.arctan2(-upper[:, 1], -upper[:, 2])),
            np.arcsin(SIDES[side] * upper[:, 0]),
            np.arccos(np.clip(np.sum(upper * fore, 1), -1, 1)),
        ], 1))
        return self._curve(angles, phase, loop)
