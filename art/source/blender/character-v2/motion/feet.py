"""Foot planting. A planted foot is fixed in the world and only rolls: over the heel, flat, then over the ball."""
from dataclasses import dataclass, field

import numpy as np
from rigmath import apply, pchip, rotate, smoothstep

TOE_BEND = 58  # degrees the toes stay flat for while the heel lifts
CLEARANCE = .014


@dataclass
class Plant:
    on: float
    off: float
    x: float
    y: float
    yaw: float = 0


@dataclass
class Roll:
    """Foot pitch in degrees, toe up positive, over the stance and the following swing (each 0 to 1)."""
    stance: list = field(default_factory=lambda: [(0, 0), (.8, 0), (1, -22)])
    swing: list = field(default_factory=lambda: [(.35, -26), (.8, 2), (1, 0)])
    lift: float = .06
    lift_peak: float = .5
    peel: tuple = ()  # (time, pitch): lift the heel this long before a foot leaves, instead of the stance end key
    arrival: tuple = (0, 0, 0)  # velocity left at landing (z is the drop), metres per unit of time
    push: tuple = (0, 0, 0)  # velocity the foot leaves with


class Track:
    def __init__(self, rig, side, plants, roll):
        self.rig, self.side, self.plants, self.roll = rig, side, plants, roll
        ankle = rig.head[f"foot_{side}"]
        self.height = ankle[2]
        self.ball = rig.head[f"ball_{side}"] - ankle
        self.heel = rig.heel[side] - ankle
        keys = {}
        for i, plant in enumerate(plants):
            for s, pitch in roll.stance:
                keys[plant.on + s * (plant.off - plant.on)] = pitch
            if roll.peel and i + 1 < len(plants):
                keys[plant.off - roll.peel[0]] = 0
                keys[plant.off] = roll.peel[1]
            if i + 1 < len(plants):
                for s, pitch in roll.swing[:-1]:
                    keys[plant.off + s * (plants[i + 1].on - plant.off)] = pitch
        self.key_times = sorted(keys)
        self.key_pitch = [keys[t] for t in self.key_times]

    def pitch(self, t):
        return pchip(self.key_times, self.key_pitch, t)

    def _planted(self, plant, t):
        """Ankle and ball position while the foot rolls on a fixed plant."""
        pitch = self.pitch(t)
        turn = rotate("z", np.full(len(t), float(plant.yaw)))
        tilt = turn @ rotate("x", -pitch)
        flat = np.array([plant.x, plant.y, self.height])
        pivot = np.where(pitch[:, None] > 0, self.heel, self.ball)
        ankle = flat + apply(turn, pivot) - apply(tilt, pivot)
        return ankle, ankle + apply(tilt, self.ball), tilt, turn

    def _swing(self, a, b, s):
        """Ball path plus foot and toe rotations between two plants, for swing progress s."""
        eps, span, peak = 1e-4, b.on - a.off, self.roll.lift_peak
        start = self._planted(a, np.array([a.off]))[1][0]
        end, after = (self._planted(b, np.array([b.on + e]))[1][0] for e in (0, eps))
        # Swing speeds up quickly after toe-off and still carries a little speed into the landing.
        arrive = ((after - end) / eps + np.array(self.roll.arrival)) * span
        path = start + (end - start) * smoothstep(s**.92)[:, None] \
            + (s**3 - s**2)[:, None] * arrive + (s**3 - 2 * s**2 + s)[:, None] * np.array(self.roll.push) * span
        path[:, 2] += self.roll.lift * smoothstep(np.where(s < peak, s / peak, (1 - s) / (1 - peak)))
        pitch = self.pitch(a.off + s * span)
        turn = rotate("z", a.yaw + (b.yaw - a.yaw) * smoothstep(s))
        released = min(0, self.pitch(np.array([a.off]))[0] + TOE_BEND)
        loose = smoothstep(s, .04, .55)
        toe = released * (1 - loose) + pitch * loose
        settle = smoothstep(s, .6, .97)  # toes flatten before a ball-first landing
        toe = toe * (1 - settle) + np.maximum(toe, 0) * settle
        return path, turn @ rotate("x", -pitch), turn @ rotate("x", -toe)

    def _clearance(self, a, b, s):
        """Smooth extra lift that keeps heel and toe tip off the floor through the swing."""
        grid = np.linspace(0, 1, 101)
        path, foot, toe = self._swing(a, b, grid)
        tip = self.rig.toe[self.side] - self.rig.head[f"ball_{self.side}"]
        low = np.minimum(apply(foot, self.heel - self.ball)[:, 2], apply(toe, tip)[:, 2]) + path[:, 2] - self.rig.floor
        want = CLEARANCE * np.minimum(1, np.minimum(grid / .09, (1 - grid) / .12))
        short = np.maximum(0, want - low)
        wide = np.array([short[max(0, i - 6):i + 7].max() for i in range(101)])
        bell = np.exp(-(np.arange(-12, 13) / 4.5)**2)
        extra = np.convolve(np.pad(wide, 12), bell / bell.sum(), "valid") * np.minimum(1, np.minimum(grid / .05, (1 - grid) / .06))
        return np.interp(s, grid, extra)

    def __call__(self, times):
        """Ankle positions plus world rotation deltas of the foot and toe bones."""
        times = np.asarray(times, float)
        ankle, foot, toe = np.zeros((len(times), 3)), np.zeros((len(times), 3, 3)), np.zeros((len(times), 3, 3))
        planted = np.zeros(len(times), bool)
        for plant in self.plants:
            m = (times >= plant.on - 1e-9) & (times <= plant.off + 1e-9)
            if m.any():
                ankle[m], _, foot[m], turn = self._planted(plant, times[m])
                pitch = self.pitch(times[m])
                toe[m] = turn @ rotate("x", -np.where(pitch > 0, pitch, np.minimum(0, pitch + TOE_BEND)))
                planted |= m
        for a, b in zip(self.plants, self.plants[1:]):
            m = (times > a.off + 1e-9) & (times < b.on - 1e-9)
            if not m.any():
                continue
            s = (times[m] - a.off) / (b.on - a.off)
            path, foot[m], toe[m] = self._swing(a, b, s)
            path[:, 2] += self._clearance(a, b, s)
            ankle[m] = path - apply(foot[m], self.ball)
            planted |= m
        if not planted.all():
            raise ValueError(f"No foot plant covers t={times[~planted]}")
        return ankle, foot, toe


def to_root(track, times, shift, yaw):
    """Express world foot goals in the frame of a root that moves by shift and turns by yaw degrees."""
    ankle, foot, toe = track(times)
    back = rotate("z", -np.asarray(yaw, float))
    return apply(back, ankle - shift), back @ foot, back @ toe
