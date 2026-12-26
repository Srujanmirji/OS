import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';

/** How long one round takes: pour, right the kettle, put the glass down, look up at the customer, take the glass back. */
export const SELLER_LOOP = 8;
export const SELLER_BONES = [
  'pelvis', 'spine_01', 'spine_03', 'neck_01', 'head', 'eye_l', 'eye_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r',
  'kettle', 'glass', 'stream', 'tea',
] as const;
export type SellerBone = (typeof SELLER_BONES)[number];
export type SellerBones = Record<SellerBone, Object3D>;

/**
 * Places in the seller's own metres: his feet at the middle, +z towards the plaza, +x to his left.
 * The model was made in this pose, so every bone turned by nothing gives it. `build.mjs` and `check.mjs` read these too.
 */
export const HELD = { glass: [-0.255, 1.035, 0.375], spout: [-0.268, 1.372, 0.375], grip: [-0.308, 1.569, 0.375] } as const;
/** Where he puts the glass down: the middle of its foot. */
export const SPOT = [0.08, 0.98, 0.6] as const;
/** Height of the stream as modelled, and how far it is thrown sideways on the way down. */
export const STREAM = { height: 0.27, throw: 0.013 } as const;
/** Tea in the glass above its foot when full. The `tea` bone's y scale is the share of it. */
export const TEA = { foot: 0.007, full: 0.066 } as const;
/** When tea leaves the spout, and when the last of it does. */
export const POUR = { from: 0.35, to: 3.75 } as const;
/** The moment people see who asked for less motion. */
const STILL = 2;

const UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, 1);
const glassHeld = new Vector3(...HELD.glass), spoutHeld = new Vector3(...HELD.spout), gripHeld = new Vector3(...HELD.grip), spot = new Vector3(...SPOT);
const chest = new Quaternion(), upperTurn = new Quaternion(), lowerTurn = new Quaternion(), handTurn = new Quaternion(), kettleTurn = new Quaternion(), spare = new Quaternion();
const chestAt = new Vector3(), shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3(), way = new Vector3(), pole = new Vector3(), side = new Vector3(), restWrist = new Vector3(), glass = new Vector3(), grip = new Vector3(), spout = new Vector3();
const limbA = new Vector3(), limbB = new Vector3(), hingeA = new Vector3(), hingeB = new Vector3(), from = new Matrix4(), to = new Matrix4();

/** 0 before `a`, 1 after `b`, and an easy start and stop between them. */
const ease = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (t * 6 - 15) + 10); };
/** Up during a..b, down during c..d. */
const during = (a: number, b: number, c: number, d: number, x: number) => ease(a, b, x) * (1 - ease(c, d, x));

/** The turn that takes one limb, with the way its joint bends, onto another. */
function align(result: Quaternion, limb: Vector3, hinge: Vector3, newLimb: Vector3, newHinge: Vector3) {
  way.copy(limb).normalize(); from.makeBasis(way, hinge, side.crossVectors(way, hinge));
  way.copy(newLimb).normalize(); to.makeBasis(way, newHinge, side.crossVectors(way, newHinge));
  return result.setFromRotationMatrix(to.multiply(from.transpose()));
}

/** Bends an arm so its hand is at `wrist` with the turn `handTurn`. The elbow stays on the side it was modelled on, or swings `out` to his left. */
function reach(upper: Object3D, lower: Object3D, hand: Object3D, out: number) {
  shoulder.copy(upper.position).applyQuaternion(chest).add(chestAt);
  const a = lower.position, b = hand.position, l1 = a.length(), l2 = b.length();
  limbA.subVectors(wrist, shoulder);
  const l = Math.min(limbA.length(), (l1 + l2) * 0.999);
  limbA.normalize();
  pole.copy(a).applyQuaternion(chest); pole.x += out; pole.addScaledVector(limbA, -pole.dot(limbA)).normalize();
  const along = (l1 * l1 - l2 * l2 + l * l) / (2 * l);
  elbow.copy(shoulder).addScaledVector(limbA, along).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
  hingeA.crossVectors(a, b).normalize();
  limbA.subVectors(elbow, shoulder); limbB.subVectors(wrist, elbow);
  hingeB.crossVectors(limbA, limbB).normalize();
  align(upperTurn, a, hingeA, limbA, hingeB); align(lowerTurn, b, hingeA, limbB, hingeB);
  upper.quaternion.copy(spare.copy(chest).invert()).multiply(upperTurn);
  lower.quaternion.copy(spare.copy(upperTurn).invert()).multiply(lowerTurn);
  hand.quaternion.copy(spare.copy(lowerTurn).invert()).multiply(handTurn);
}
/** Where the hand sits when nothing is turned. */
const resting = (bones: SellerBones, upper: Object3D, lower: Object3D, hand: Object3D) => restWrist.copy(bones.pelvis.position).add(bones.spine_01.position).add(bones.spine_03.position).add(upper.position).add(lower.position).add(hand.position);

/**
 * Sets every bone for a time in seconds. The kettle and the glass follow paths and the arms reach for them, so his grip never slips.
 * With `still` he holds one natural moment of the pour.
 */
export function moveSeller(bones: SellerBones, seconds: number, still = false) {
  const t = still ? STILL : ((seconds % SELLER_LOOP) + SELLER_LOOP) % SELLER_LOOP;
  const breath = still ? 0 : Math.sin(t * Math.PI / 2);
  const righted = during(3.65, 4.6, 6.75, 7.85, t), down = during(4.0, 5.25, 6.2, 7.35, t), lift = during(0.7, 1.8, 2.5, 3.6, t), look = during(4.7, 5.4, 6.1, 6.8, t);
  const nod = during(5.4, 5.65, 5.65, 5.95, t);

  // ---- body ----
  bones.spine_01.rotation.set(0.005 * breath + 0.17 * down, 0, -0.03 * down);
  bones.spine_03.rotation.set(-0.007 * breath + 0.07 * down, -0.16 * down, 0.012 * lift);
  bones.neck_01.rotation.set(-0.12 * down - 0.14 * look, 0.1 * down + 0.16 * look, 0);
  bones.head.rotation.set(-0.1 * down - 0.24 * look + 0.1 * nod - 0.02 * lift, 0.08 * down + 0.24 * look, 0.02 * lift);
  bones.eye_l.rotation.set(-0.34 * look, 0.2 * look, 0); bones.eye_r.rotation.set(-0.34 * look, 0.2 * look, 0);
  chest.multiplyQuaternions(bones.spine_01.quaternion, bones.spine_03.quaternion);
  chestAt.copy(bones.spine_03.position).applyQuaternion(bones.spine_01.quaternion).add(bones.spine_01.position).add(bones.pelvis.position);

  // ---- kettle, and the arm that holds it ----
  kettleTurn.setFromAxisAngle(AHEAD, 0.92 * righted);
  grip.copy(gripHeld);
  grip.x += -0.05 * righted; grip.y += 0.07 * lift - 0.1 * righted; grip.z += 0.02 * righted;
  bones.kettle.position.copy(grip); bones.kettle.quaternion.copy(kettleTurn);
  handTurn.copy(kettleTurn);
  resting(bones, bones.upperarm_r, bones.lowerarm_r, bones.hand_r);
  wrist.subVectors(restWrist, gripHeld).applyQuaternion(kettleTurn).add(grip);
  reach(bones.upperarm_r, bones.lowerarm_r, bones.hand_r, 0);

  // ---- glass, and the arm that holds it ----
  glass.lerpVectors(glassHeld, spot, down);
  glass.y += 0.03 * Math.sin(Math.PI * down) - 0.015 * lift;
  bones.glass.position.copy(glass);
  handTurn.setFromAxisAngle(UP, 0.75 * down); bones.glass.quaternion.copy(handTurn);
  resting(bones, bones.upperarm_l, bones.lowerarm_l, bones.hand_l);
  wrist.subVectors(restWrist, glassHeld).applyQuaternion(handTurn).add(glass);
  reach(bones.upperarm_l, bones.lowerarm_l, bones.hand_l, 0.35 * down);

  // ---- tea ----
  // He tops up a glass that is never quite empty: it sinks again behind his fingers on the way back.
  const level = 0.42 + 0.5 * Math.min(1, Math.max(0, (t - POUR.from) / (POUR.to - POUR.from))) * (1 - ease(6.3, 7.4, t));
  bones.tea.scale.set(1, level, 1);
  spout.subVectors(spoutHeld, gripHeld).applyQuaternion(kettleTurn).add(grip);
  const surface = glass.y + TEA.foot + TEA.full * level, fall = spout.y - surface;
  // It falls out of the spout in a tenth of a second or two, and at the end the last of it drops into the glass.
  const first = Math.min(1, Math.max(0, (t - POUR.from) / 0.16)), last = Math.min(1, Math.max(0, (t - POUR.to) / 0.16));
  const begun = first * first, gone = last * last, pouring = t >= POUR.from && last < 1;
  bones.stream.position.set(spout.x + STREAM.throw * gone, spout.y - fall * gone, spout.z);
  bones.stream.scale.set(1, pouring ? Math.max(1e-4, (begun - gone) * fall / STREAM.height) : 1e-4, 1);
  if (!pouring) bones.stream.scale.setScalar(1e-4);
}
