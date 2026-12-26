import type { Point } from '../world/room';

/** A solid box: its centre, half its size, and its turn about Y. It stops the visitor, the camera and taps on what is behind it. */
type Solid = { position: Point; half: Point; yaw: number };

/** The chaha stall left of the Institute path. Its counter faces the plaza, and the box covers its whole awning. */
export const STALL: Solid = { position: [-5.5, 1.25, -14], half: [1.2, 1.25, 0.95], yaw: 0 };
/** The auto parked right of the path. Its nose points along its own +Z, towards the plaza. */
export const AUTO: Solid = { position: [4.8, 0.86, -14], half: [0.7, 0.86, 1.36], yaw: -0.61 };
/** Round the stall's bench and its small table, which are part of its mesh. `chaha.ts` says where on it people sit. */
export const BENCH_BOX: Solid = { position: [-5.53, 0.33, -12.385], half: [0.77, 0.33, 0.275], yaw: 0 };
export const street = [STALL, AUTO, BENCH_BOX];

/** Where the stall's bulb hangs and its pan of chaha steams, in the world. `art/source/street/stall.mjs` holds the same places. */
export const BULB: Point = [STALL.position[0] + 0.62, 1.8, STALL.position[2] + 0.3];
export const KETTLE: Point = [STALL.position[0] - 0.62, 1.32, STALL.position[2] + 0.42];
