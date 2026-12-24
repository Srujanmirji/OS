// Movement and gait maths. No imports and no Three.js, so Node can run it directly.

/** Playback length and ground covered by one full left/right cycle. */
export type ClipMotion = {
  duration: number;
  metresPerCycle: number;
  /** Turn clips only: how far the body turns while the clip plays once. */
  degreesPerCycle?: number;
};
export type MotionTable = Record<string, ClipMotion>;

const TAU = Math.PI * 2;
export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
export const damp = (from: number, to: number, rate: number, dt: number) => mix(to, from, Math.exp(-rate * dt));
export const wrapAngle = (angle: number) => angle - TAU * Math.floor((angle + Math.PI) / TAU);
export function smoothstep(value: number, low: number, high: number) {
  const t = clamp((value - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Critically damped follow. Unlike `damp` it also eases in, so nothing starts with a jolt. */
export type Spring = { value: number; speed: number };
export function stepSpring({ value, speed }: Spring, goal: number, settle: number, dt: number): Spring {
  const omega = 2 / settle;
  const decay = Math.exp(-omega * dt);
  const offset = value - goal;
  const push = (speed + omega * offset) * dt;
  return { value: goal + (offset + push) * decay, speed: (speed - omega * push) * decay };
}

/** `respond` and `coast` are 1/s. `grip` caps acceleration in m/s², so a reversal has to brake first. */
export type Weight = { respond: number; coast: number; grip: number };
export const INDOOR_WEIGHT: Weight = { respond: 13, coast: 9, grip: 24 };
export const PLAZA_WEIGHT: Weight = { respond: 7, coast: 6.5, grip: 11 };

export function stepVelocity(
  vx: number, vz: number, goalX: number, goalZ: number, { respond, coast, grip }: Weight, dt: number,
): [number, number] {
  const braking = Math.hypot(goalX, goalZ) < 0.01;
  const share = 1 - Math.exp(-(braking ? coast : respond) * dt);
  let dx = (goalX - vx) * share;
  let dz = (goalZ - vz) * share;
  const limit = grip * dt / Math.max(1e-9, Math.hypot(dx, dz));
  if (limit < 1) { dx *= limit; dz *= limit; }
  return [vx + dx, vz + dz];
}

/** Top speeds in m/s. Each sits near the pace its clip was captured at, or the legs scurry or float. */
export const WALK_SPEED = 1.7;
export const RUN_SPEED = 3.1;
/** Walking to the chair, across the plaza and around the rooms. */
export const STROLL_SPEED = 1.5;
export const PLAZA_SPEED = 3.2;
/** Shift held in the plaza. */
export const SPRINT_SPEED = 4.7;

const WALK_FIRST = 0.9;
const RUN_BY = 1.9;
/** Seconds of steady walking so far. Letting go loses it quickly, but not between two quick key presses. */
export const stepStriding = (seconds: number, pushing: boolean, dt: number) =>
  clamp(seconds + (pushing ? dt : -4 * dt), 0, RUN_BY);
/** The plaza sets off at a walk and breaks into a run once the player keeps going. */
export const runShare = (seconds: number) => smoothstep(seconds, WALK_FIRST, RUN_BY);

/** Seconds to work up to a sprint and to ease out of one. */
const SPRINT_UP = 0.8;
const SPRINT_DOWN = 0.55;
export type Pace = { striding: number; sprint: number };
/** How hard the visitor is pushing on through the plaza. A wall takes the sprint out of him. */
export function stepPace({ striding, sprint }: Pace, pushing: boolean, sprinting: boolean, dt: number): Pace {
  const isSprinting = pushing && sprinting;
  return {
    // A sprint skips the opening stroll, and drops back to a run.
    striding: stepStriding(striding, pushing, isSprinting ? dt * 4 : dt),
    sprint: clamp(sprint + (isSprinting ? dt / SPRINT_UP : -dt / SPRINT_DOWN), 0, 1),
  };
}
export const plazaPace = ({ striding, sprint }: Pace) =>
  mix(mix(STROLL_SPEED, PLAZA_SPEED, runShare(striding)), SPRINT_SPEED, smoothstep(sprint, 0, 1));

export type Facing = { yaw: number; rate: number };
/** Turns with a speed limit that tightens as the body moves faster, and eases in and out. */
export function stepFacing({ yaw, rate }: Facing, goal: number, speed: number, dt: number): Facing {
  const limit = mix(9, 5.5, clamp(speed / 3.2, 0, 1.45));
  const error = wrapAngle(goal - yaw);
  const next = damp(rate, clamp(error * 12, -limit, limit), 28, dt);
  const step = next * dt;
  // Never swing past the goal on a long frame.
  if (Math.abs(step) >= Math.abs(error) && step * error >= 0) return { yaw: goal, rate: 0 };
  return { yaw: yaw + step, rate: next };
}

export const headingOf = (x: number, z: number) => Math.atan2(-x, -z);

/**
 * Where the body should turn. It follows the input, except when asked to double back
 * at speed: then it keeps facing its travel until the feet have braked.
 */
export function facingGoal(yaw: number, vx: number, vz: number, inputX: number, inputZ: number) {
  if (Math.hypot(inputX, inputZ) < 0.05) return yaw;
  const wanted = headingOf(inputX, inputZ);
  const doublingBack = Math.hypot(vx, vz) > 1.1 && Math.abs(wrapAngle(wanted - headingOf(vx, vz))) > 1.9;
  return doublingBack ? headingOf(vx, vz) : wanted;
}

/** Slows the feet until the body has turned to face the way it is going. */
export function turnThrottle(yaw: number, inputX: number, inputZ: number, floor: number) {
  if (Math.hypot(inputX, inputZ) < 0.05) return 1;
  return mix(floor, 1, Math.max(0, Math.cos(wrapAngle(headingOf(inputX, inputZ) - yaw))));
}

export type GaitWeights = Record<string, number>;
const cruise = (motion?: ClipMotion) => (motion ? motion.metresPerCycle / motion.duration : 0);

/** Clip weights, always summing to 1, for a velocity measured in the body's own frame. */
export function gaitWeights(forward: number, right: number, motions: MotionTable): GaitWeights {
  const speed = Math.hypot(forward, right);
  const walk = cruise(motions.Walk) || 1.5;
  // Short steps rather than slow full ones: step length grows a little faster than cadence.
  const moving = speed < 0.04 ? 0 : clamp(speed / walk, 0, 1) ** 0.6;
  const weights: GaitWeights = { Idle: 1 - moving };
  const add = (name: string, amount: number) => { if (amount > 0) weights[name] = (weights[name] ?? 0) + amount; };
  if (!moving) return weights;

  const sideways = (right / speed) ** 2;
  const strafe = right > 0 ? 'StrafeRight' : 'StrafeLeft';
  const lateral = motions[strafe] ? sideways : 0;
  add(strafe, moving * lateral);
  const along = moving * (1 - lateral);
  if (forward < 0 && motions.WalkBack) {
    add('WalkBack', along);
    return weights;
  }
  const run = cruise(motions.Run);
  const toRun = run ? smoothstep(speed, walk * 1.12, Math.max(walk * 1.12 + 0.3, run * 0.92)) : 0;
  const sprint = cruise(motions.Sprint);
  const toSprint = sprint ? smoothstep(speed, run * 1.1, Math.max(run * 1.1 + 0.3, sprint * 0.94)) : 0;
  add('Walk', along * (1 - toRun));
  add('Run', along * toRun * (1 - toSprint));
  add('Sprint', along * toRun * toSprint);
  return weights;
}

/** Metres per cycle of the blended steps. Standing weight shortens them because those feet stay put. */
export function blendedStride(weights: GaitWeights, motions: MotionTable) {
  let stride = 0;
  for (const [name, weight] of Object.entries(weights)) {
    const motion = motions[name];
    if (motion) stride += weight * motion.metresPerCycle;
  }
  return stride;
}

/** One phase for every gait clip, moved only by ground actually covered. */
export function advanceGait(phase: number, metres: number, stride: number) {
  return stride < 0.03 ? phase : (phase + metres / stride + 1) % 1;
}

/** Balance lean in radians: roll into a turn, pitch into a push. */
export function balanceLean(speed: number, turnRate: number, acceleration: number) {
  return {
    roll: clamp(Math.atan(speed * turnRate / 9.81) * 0.55, -0.13, 0.13),
    pitch: clamp(Math.atan(acceleration / 9.81) * 0.22, -0.07, 0.1),
  };
}

/** Head yaw and pitch toward a target, within a comfortable neck. It gives up on things behind. */
export function headAim(yaw: number, pitch: number) {
  const interest = 1 - smoothstep(Math.abs(wrapAngle(yaw)), 1.75, 2.4);
  return { yaw: clamp(wrapAngle(yaw), -1.05, 1.05) * interest, pitch: clamp(pitch, -0.4, 0.4) * interest };
}

/** True when movement starts or changes direction sharply. Rolling a thumb around the pad does not count. */
export function isNewCommand(last: { x: number; z: number }, next: { x: number; z: number }) {
  const lengths = Math.hypot(last.x, last.z) * Math.hypot(next.x, next.z);
  if (Math.hypot(next.x, next.z) < 0.05) return false;
  return lengths < 0.0025 || (last.x * next.x + last.z * next.z) / lengths < Math.cos(0.7);
}
