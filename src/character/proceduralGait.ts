import { mix } from './locomotion.ts';

// Hip sway, heel strike and toe-off for the 2026 studio clips, whose feet stay flat and
// whose hips never move sideways. Motion-captured clips carry all of this already, so
// this layer switches off when avatar-motion.json exists and can be deleted with those clips.

type Keys = readonly (readonly [phase: number, value: number])[];
const RADIANS = Math.PI / 180;

/** Foot pitch in degrees over one cycle from that foot's contact. Positive raises the heel. */
const walkPitch: Keys = [[0, -17], [0.09, 0], [0.3, 0], [0.5, 34], [0.58, 50], [0.76, 12], [0.9, -14], [1, -17]];
const runPitch: Keys = [[0, -6], [0.05, 0], [0.2, 0], [0.42, 38], [0.58, 70], [0.8, 22], [0.92, -4], [1, -6]];
/** Extra ankle height in metres. A run folds the trailing heel up behind the knee. */
const walkLift: Keys = [[0, 0], [0.5, 0], [0.72, -0.03], [0.95, 0], [1, 0]];
const runLift: Keys = [[0, 0], [0.42, 0], [0.65, 0.1], [0.86, 0.04], [0.98, 0], [1, 0]];

function curve(keys: Keys, phase: number) {
  const next = keys.findIndex(([at]) => at >= phase);
  const [toAt, to] = keys[Math.max(1, next)] ?? [1, 0];
  const [fromAt, from] = keys[Math.max(1, next) - 1] ?? [0, 0];
  const t = (phase - fromAt) / (toAt - fromAt);
  return mix(from, to, t * t * (3 - 2 * t));
}

export function footPolish(phase: number, run: number) {
  return {
    pitch: mix(curve(walkPitch, phase), curve(runPitch, phase), run) * RADIANS,
    lift: mix(curve(walkLift, phase), curve(runLift, phase), run),
    /** Share of the authored ankle spacing to keep: people walk on a narrower line. */
    width: mix(0.52, 0.36, run),
  };
}

/** Forward tilt of a running torso, shared between the hips and the chest. */
export const RUN_LEAN = 7.5 * RADIANS;

/** A running arm over one cycle, from its furthest forward. Radians, positive toward the front. */
export function armPolish(phase: number) {
  const swing = Math.cos(phase * Math.PI * 2);
  return {
    /** From straight down. The elbow drives well behind the ribs. */
    shoulder: (-27 + 40 * swing) * RADIANS,
    /** Opens a little on the way back. */
    elbow: (90 + 15 * swing) * RADIANS,
  };
}

export function hipPolish(phase: number, run: number) {
  const turn = phase * Math.PI * 2;
  return {
    /** Toward the standing leg, left first. */
    sway: -Math.sin(turn) * mix(0.028, 0.012, run),
    /** The hip over the swinging leg drops. */
    roll: -Math.sin(turn) * mix(4, 3, run) * RADIANS,
    /** The leading leg carries its hip forward. */
    yaw: -Math.cos(turn) * mix(6, 9, run) * RADIANS,
    /** The walk clip travels with its knees bent, and the run clip rises over the
     *  standing leg, where a runner sinks before floating between steps. */
    lift: (1 - run) * 0.022 + run * (0.024 * Math.cos(2 * turn) + 0.03 * Math.cos(2 * turn - Math.PI * 1.84) - 0.02),
  };
}
