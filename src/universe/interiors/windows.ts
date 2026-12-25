import type { Point } from '../../world/room';

/** A window: two opposite corners of its glass in the room, the way in, and how much of the opening is open to the sky. */
export type Pane = { from: Point; to: Point; inward: Point; open: number };
const pane = (from: Point, to: Point, inward: Point, open = 1): Pane => ({ from, to, inward, open });

/** Measured from each room's Glass. Panes in a row count as one. scripts/check-rooms.mjs compares them with the models. */
export const WINDOWS: Record<string, readonly Pane[]> = {
  studio: [pane([3.23, 0.4, -2.45], [3.23, 2.68, 0.15], [-1, 0, 0]), pane([3.23, 0.4, 1.7], [3.23, 2.68, 3], [-1, 0, 0])],
  institute: [pane([-5.03, 0.74, 0.6], [-5.03, 3.34, 2.1], [1, 0, 0]), pane([-5.03, 0.74, -3.1], [-5.03, 3.34, -1.6], [1, 0, 0])],
  company: [
    pane([-6.5, 0.09, -5.88], [-1.4, 3.04, -5.88], [0, 0, 1]), pane([1.4, 0.09, -5.88], [6.5, 3.04, -5.88], [0, 0, 1]),
    pane([-6.58, 0.09, -5.8], [-6.58, 3.04, -1.75], [1, 0, 0]),
  ],
  workshop: [
    pane([-6.21, 2.36, -7.53], [-6.21, 3.96, -2.58], [1, 0, 0], 0.85), pane([6.21, 2.36, -7.53], [6.21, 3.96, -2.58], [-1, 0, 0], 0.85),
    pane([-2.7, 5.55, -8.5], [5.88, 5.55, 8.5], [0, -1, 0], 0.2), pane([2.35, 0.98, 8.71], [5.35, 3.28, 8.71], [0, 0, -1]),
  ],
  contact: [pane([-4.73, 0.95, -3.42], [-4.73, 2.55, -1.67], [1, 0, 0])],
};
