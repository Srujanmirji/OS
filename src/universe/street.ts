import type { Point } from '../world/room';

/** A solid box: its centre, half its size, and its turn about Y. It stops the visitor, the camera and taps on what is behind it. */
type Solid = { position: Point; half: Point; yaw: number };

/** The chaha stall left of the Institute path. Its counter faces the plaza, and the box covers its whole awning. */
export const STALL: Solid = { position: [-5.5, 1.25, -14], half: [1.2, 1.25, 0.95], yaw: 0 };
/** The auto parked right of the path. Its nose points along its own +Z, towards the plaza. */
export const AUTO: Solid = { position: [4.8, 0.89, -14], half: [0.68, 0.89, 1.32], yaw: -0.61 };
export const street = [STALL, AUTO];

/** Where the stall's bulb hangs and its kettle steams, in the world. */
export const BULB: Point = [STALL.position[0] + 0.1, 1.74, STALL.position[2] + 0.2];
export const KETTLE: Point = [STALL.position[0] - 0.62, 1.42, STALL.position[2] + 0.42];
