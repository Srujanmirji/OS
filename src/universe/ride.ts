import { damp, mix, smoothstep, wrapAngle } from '../character/locomotion.ts';
import type { Point } from '../world/room.ts';
import { AUTO } from './street.ts';

/**
 * Driving the auto round the plaza, for one visitor. No Three.js and no React, so Node can check all of the road.
 *
 * The road is fixed: a short way out from the stand, then a circle round the middle that never ends. The driver only
 * says go or stop. Places inside the auto are in its own metres: its nose is along +Z, and +X is its left side.
 */

export type Place = { x: number; z: number; yaw: number };

/** The road goes round here. The auto's front wheel is modelled turned to its left, as this circle wants it. */
export const RADIUS = 11;
/** The bends out of the stand. An auto turns in about this. */
const BEND = 3;
/** Radians it turns left out of the stand and then right, which takes it round the inside of the post by the path. */
const [SWING_OUT, SWING_BACK] = [0.42, 1.74];
/** The wheels, ahead of and behind the auto's middle. Both stay on the road, so it swings into a bend as a real one does. */
const [NOSE, TAIL] = [1.12, 0.88];

/** A bend goes left where `turn`, in radians for each metre, is above 0. */
type Bend = { from: Place; length: number; turn: number };
function along({ x, z, yaw }: Place, metres: number, turn: number): Place {
  if (!turn) return { x: x + Math.sin(yaw) * metres, z: z + Math.cos(yaw) * metres, yaw };
  const end = yaw + turn * metres;
  return { x: x + (Math.cos(yaw) - Math.cos(end)) / turn, z: z + (Math.sin(end) - Math.sin(yaw)) / turn, yaw: end };
}

const STAND: Place = { x: AUTO.position[0], z: AUTO.position[2], yaw: AUTO.yaw };
const way = (() => {
  const out: Bend = { from: STAND, length: SWING_OUT * BEND, turn: 1 / BEND };
  const back: Bend = { from: along(STAND, out.length, out.turn), length: SWING_BACK * BEND, turn: -1 / BEND };
  // The last bend starts inside the circle, and is as wide as it takes to touch it.
  const from = along(back.from, back.length, back.turn);
  const [leftX, leftZ] = [Math.cos(from.yaw), -Math.sin(from.yaw)];
  const width = (RADIUS ** 2 - from.x ** 2 - from.z ** 2) / (2 * (from.x * leftX + from.z * leftZ + RADIUS));
  const touches = Math.atan2(from.x + leftX * width, from.z + leftZ * width) + Math.PI / 2;
  const merge: Bend = { from, length: ((touches - from.yaw) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) * width, turn: 1 / width };
  const circle: Bend = { from: along(from, merge.length, merge.turn), length: Infinity, turn: 1 / RADIUS };
  return [out, back, merge, circle];
})();
/** Metres from the stand to the circle, and once round it. */
export const JOIN = way.reduce((sum, { length }) => (Number.isFinite(length) ? sum + length : sum), 0);
export const LAP = 2 * Math.PI * RADIUS;

function road(at: number) {
  if (at < 0) return along(STAND, at, 0);
  let left = at;
  for (const { from, length, turn } of way) {
    if (left < length) return along(from, left, turn);
    left -= length;
  }
  throw new Error('The road has no end.');
}

/** Where the auto is, `at` metres from its stand. */
export function autoAt(at: number): Place {
  const [nose, tail] = [road(at + NOSE), road(at - TAIL)];
  const share = TAIL / (NOSE + TAIL);
  // Parked, its nose stands beside the first bend instead of on it, so it comes onto the road as it leaves.
  const ahead = along(STAND, at, 0);
  const on = smoothstep(at, 0, 3);
  return {
    x: mix(ahead.x, mix(tail.x, nose.x, share), on), z: mix(ahead.z, mix(tail.z, nose.z, share), on),
    yaw: STAND.yaw + wrapAngle(Math.atan2(nose.x - tail.x, nose.z - tail.z) - STAND.yaw) * on,
  };
}

/** A point of the auto, in the world. */
export function inAuto({ x, z, yaw }: Place, [side, y, ahead]: Point) {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return { x: x + side * cos + ahead * sin, y, z: z - side * sin + ahead * cos };
}

/** Shared by the canvas, which drives it, and the street, which draws it. `isShown` is false until there is an auto to drive. */
export type Auto = { at: number; speed: number; isGoing: boolean; isDriven: boolean; isShown: boolean };
export const parked = (): Auto => ({ at: 0, speed: 0, isGoing: false, isDriven: false, isShown: false });

const TOP_SPEED = 3;
const LONGEST_STEP = 1 / 60;
/** One frame of driving. Slow frames are cut up, so the road is the same on every computer. */
export function drive(auto: Auto, seconds: number) {
  for (let left = seconds; left > 0; left -= LONGEST_STEP) {
    const step = Math.min(left, LONGEST_STEP);
    auto.speed = auto.isGoing ? damp(auto.speed, TOP_SPEED, 0.8, step) : Math.max(0, damp(auto.speed, 0, 2, step) - 0.3 * step);
    auto.at += auto.speed * step;
  }
}

/** His place in the driver's seat. He faces the nose, so his own yaw is half a turn from the auto's. */
export const DRIVER: Point = [0, 0, 0.135];
/** How far the seat brings him down, against the pose of the seated clip on a floor. */
export const DRIVER_DROP = -0.244;
/** The wrists on the grips of the turned handlebar, and the ankles on the floor: left, then right. */
export const WRISTS: readonly Point[] = [[0.265, 1.006, 0.542], [-0.29, 1.006, 0.672]];
export const ANKLES: readonly Point[] = [[0.15, 0.385, 0.45], [-0.15, 0.385, 0.45]];

/** Beside the driver's door, on the side given: 1 for the auto's left. */
export const besideAuto = (side: 1 | -1) => inAuto(autoAt(0), [side * 1.1, 0, DRIVER[2]]);

const OFFER = 1.3;
/** The offer holds on a little further out, so that the button does not flicker at the edge. */
const KEEP_OFFER = 1.5;
/** The side he gets in from, or null away from both doors. */
export function offerAuto(x: number, z: number, wasOffered = false): 1 | -1 | null {
  const side = (x - STAND.x) * Math.cos(STAND.yaw) - (z - STAND.z) * Math.sin(STAND.yaw) > 0 ? 1 : -1;
  const door = besideAuto(side);
  return Math.hypot(x - door.x, z - door.z) < (wasOffered ? KEEP_OFFER : OFFER) ? side : null;
}
