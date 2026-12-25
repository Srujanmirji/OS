import { AnimationMixer, Matrix4, Quaternion, Vector3 } from 'three';
import type { AnimationAction, AnimationClip, Object3D } from 'three';
import { findBones } from './bones.ts';
import {
  advanceGait, balanceLean, blendedStride, clamp, damp, gaitWeights, headAim, mix, smoothstep, wrapAngle,
} from './locomotion.ts';
import type { GaitWeights, MotionTable } from './locomotion.ts';

const FADE = 0.2;
/** Clips the blend tree owns, with the way each one travels in body space. */
const travel: Record<string, readonly [right: number, back: number]> = {
  Walk: [0, -1], Run: [0, -1], Sprint: [0, -1], WalkBack: [0, 1], StrafeLeft: [-1, 0], StrafeRight: [1, 0],
};
/** A jump longer than this in one frame is a teleport, not a step. */
const TELEPORT = 1.5;
const TURN_RADIUS = 0.22;
const FIDGET_EVERY = 9;
const SETTLE_TIME = 0.3;
/** Metres per second at which a step sounds its loudest. */
const HARDEST_STEP = 6;
/** Seconds between two steps. When he stops, both feet settle at once and make one sound. */
const QUICKEST_STEP = 0.2;
/** How far a planted foot may trail its clip before it lets go. */
const LOCK_REACH = 0.2;
/** Lowest path of a travelling foot, for steps too short to lift it by themselves. */
const CLEARANCE = 0.032;
/** Most the hips give to keep a planted foot in reach. */
const HIP_SINK = 0.1;
/** Share of the leg's length a planted foot may use. A straighter knee snaps when it folds again. */
const FULL_REACH = 0.985;
/** A trailing leg gets shorter than that by rolling up on its ball, as far as this many radians. */
const TRAIL_REACH = 0.955;
const HEEL_OFF = 0.85;
/** A foot in the air slows down between these shares of the leg instead of stopping dead at full stretch. */
const SWING_EASE = 0.84;
const SWING_REACH = 0.965;
/** Seconds a foot takes to leave its lock and rejoin the clip. */
const RELEASE_TIME = 0.13;
/** Radians a planted shoe holds before it pivots on its ball. */
const LOCK_TWIST = 0.75;
/** The back edge of the sole behind the ankle, and its tip ahead of the toe joint. */
const HEEL_BEHIND = 0.066;
const TIP_AHEAD = 0.056;
/** The heel bears the foot while the ball is this much higher. Lower than the second figure, the ball takes over. */
const ON_HEEL = 0.008;
const ON_BALL = 0.004;

export type AvatarPose = {
  /** Playback state. `clip` null means the velocity blend tree. */
  clip: string | null;
  /** 0 to 1 through `clip`. */
  progress: number;
  /** 1 or -1 while turning on the spot. */
  turn: number;
  /** World point worth a glance. */
  look: { x: number; y: number; z: number } | null;
  reduced: boolean;
  /** Something a hand holds, such as a door handle that stands upright. `amount` runs from 0, hanging, to 1, holding. */
  grip?: { hand: 'L' | 'R'; x: number; y: number; z: number; amount: number } | null;
  /** Height of the ground at a world point, for a floor that is not level under both feet. */
  groundAt?: ((x: number, z: number) => number) | null;
};

type Foot = {
  thigh: Object3D; shin: Object3D; foot: Object3D; toe: Object3D;
  lead: number;
  /** The toe joint and the back edge of the sole, in the foot bone's space. */
  ball: Vector3; heel: Vector3;
  /** Front edge of the sole, in the toe bone's space. */
  tip: Vector3;
  /** Height of the toe joint over a flat sole. */
  ballHeight: number;
  /** The heel, not the ball, is bearing the foot. */
  onHeel: boolean;
  planted: boolean; locked: boolean;
  lock: Vector3; lockYaw: number;
  slip: Vector3; twist: number;
  /** Where the slip and twist started from when the foot let go, and the time since. */
  let: Vector3; letTwist: number; free: number;
  heelOff: number;
  /** How much of the swing's softer reach applies: 1 in the air, easing to 0 on the ground. */
  loose: number;
  settle: number;
  /** Eased height of the ground under this foot above the root. */
  rise: number;
  raise: number; at: Vector3;
  ankle: Vector3; turnTo: Quaternion; toeTo: Quaternion;
};

/** Extra curl of each finger joint round a handle, in radians, from the knuckle out. */
const FINGER_CURL = [0.62, 0.72, 0.45];
/** The middle of the palm ahead of the wrist, and beside it, towards the thumb's side of the arm. */
const PALM_AHEAD = 0.085;
const PALM_ASIDE = 0.032;

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const turnClipFor = (turn: number) => (turn > 0 ? 'TurnLeft' : 'TurnRight');

export type Animator = ReturnType<typeof createAnimator>;

/** Plays an avatar from how its root actually moves through the world. */
export function createAnimator(avatar: Object3D, animations: AnimationClip[], table: MotionTable) {
  const mixer = new AnimationMixer(avatar);
  const actions = new Map<string, AnimationAction>();
  for (const clip of animations) {
    const action = mixer.clipAction(clip).play();
    action.paused = true;
    action.setEffectiveWeight(clip.name === 'Idle' ? 1 : 0);
    actions.set(clip.name, action);
  }
  const motions: MotionTable = Object.fromEntries(Object.entries(table).filter(([name, { duration, metresPerCycle }]) =>
    actions.has(name) && duration > 0 && (name in travel ? metresPerCycle > 0 : name === 'Idle' || name === 'IdleB')));
  if (!actions.has('Idle') || !motions.Walk) throw new Error('The avatar needs Idle and Walk clips, with a walking stride.');
  mixer.update(0);
  avatar.updateWorldMatrix(true, true);

  const bones = findBones(avatar);
  const toLocal = new Matrix4().copy(avatar.matrixWorld).invert();
  const feet = (['L', 'R'] as const).flatMap((side): Foot[] => {
    const [thigh, shin, foot, toe] = [bones[`thigh${side}`], bones[`shin${side}`], bones[`foot${side}`], bones[`toe${side}`]];
    if (!thigh || !shin || !foot || !toe || !bones.pelvis) return [];
    // Idle stands flat, so the floor is directly under the ankle and the toe joint.
    const ankle = foot.getWorldPosition(new Vector3()).applyMatrix4(toLocal);
    const joint = toe.getWorldPosition(new Vector3()).applyMatrix4(toLocal);
    const ahead = joint.clone().sub(ankle).setY(0).normalize();
    const floor = (from: Vector3, distance: number) => from.clone().setY(0).addScaledVector(ahead, distance).applyMatrix4(avatar.matrixWorld);
    return [{
      thigh, shin, foot, toe, lead: side === 'L' ? 0 : 0.5,
      ball: foot.worldToLocal(toe.getWorldPosition(new Vector3())), heel: foot.worldToLocal(floor(ankle, -HEEL_BEHIND)),
      tip: toe.worldToLocal(floor(joint, TIP_AHEAD)), ballHeight: joint.y, onHeel: false,
      planted: false, locked: false, lock: new Vector3(), lockYaw: 0,
      slip: new Vector3(), twist: 0, let: new Vector3(), letTwist: 0, free: RELEASE_TIME, heelOff: 0, loose: 0, settle: 1, rise: 0, raise: 0,
      at: new Vector3(), ankle: new Vector3(), turnTo: new Quaternion(), toeTo: new Quaternion(),
    }];
  });

  // Clips can start on any part of the step. Shift each so phase 0 is the left foot furthest ahead.
  const upright = new Quaternion().setFromRotationMatrix(toLocal);
  const offsets = new Map<string, number>();
  for (const [name, [right, back]] of Object.entries(travel)) {
    const action = actions.get(name);
    const [left, other] = feet;
    if (!action || !motions[name] || !left || !other) continue;
    actions.get('Idle')?.setEffectiveWeight(0);
    action.setEffectiveWeight(1);
    let cosine = 0;
    let sine = 0;
    for (let step = 0; step < 24; step += 1) {
      const turn = step / 24 * Math.PI * 2;
      action.time = step / 24 * action.getClip().duration;
      mixer.update(0);
      const gap = left.foot.getWorldPosition(new Vector3()).sub(other.foot.getWorldPosition(new Vector3())).applyQuaternion(upright);
      cosine += (gap.x * right + gap.z * back) * Math.cos(turn);
      sine += (gap.x * right + gap.z * back) * Math.sin(turn);
    }
    offsets.set(name, (Math.atan2(sine, cosine) / (Math.PI * 2) + 1) % 1);
    action.setEffectiveWeight(0);
  }

  const fingersOf = (side: 'l' | 'r') => ['index', 'middle', 'ring', 'pinky'].map((finger) =>
    [1, 2, 3].flatMap((joint) => avatar.getObjectByName(`${finger}_0${joint}_${side}`) ?? []));
  const fingersOn = { L: fingersOf('l'), R: fingersOf('r') };

  // The mixer skips joints whose sampled value did not change, so layered joints go back to
  // their sampled pose before every update. Otherwise the layers would pile up.
  const layered = [...Object.values(bones), ...fingersOn.L.flat(), ...fingersOn.R.flat()].map((bone) => ({
    bone, position: bone.position.clone(), quaternion: bone.quaternion.clone(),
  }));

  const root = new Vector3();
  const lastRoot = new Vector3();
  const [a, b, c, d, e, f] = Array.from({ length: 6 }, () => new Vector3()) as [Vector3, Vector3, Vector3, Vector3, Vector3, Vector3];
  const [q, r, s] = Array.from({ length: 3 }, () => new Quaternion()) as [Quaternion, Quaternion, Quaternion];
  const heading = new Quaternion();
  let started = false;
  let yaw = 0;
  let forward = 0;
  let right = 0;
  let turnRate = 0;
  let push = 0;
  let phase = 0.2;
  let landed = false;
  let sinceStep = Infinity;
  let turned = 0;
  let sunk = 0;
  let clock = 0;
  let stillFor = 0;
  let fidget = -1;
  let gait: GaitWeights = { Idle: 1 };
  let shown: GaitWeights = { Idle: 1 };
  let from: GaitWeights = shown;
  let state = 'gait';
  let fade = 1;
  const lean = { roll: 0, pitch: 0 };
  const gaze = { yaw: 0, pitch: 0 };
  const progress = new Map<string, number>();

  /** Rotates a joint by a rotation given in world space. */
  function rotate(bone: Object3D, turn: Quaternion) {
    if (!bone.parent) return;
    bone.parent.getWorldQuaternion(r);
    s.copy(r).invert().multiply(turn).multiply(r);
    bone.quaternion.premultiply(s);
  }
  /** World rotation about one of the body's own axes. */
  const about = (axis: Vector3, angle: number) => q.setFromAxisAngle(d.copy(axis).applyQuaternion(heading), angle);
  function shift(bone: Object3D, x: number, y: number, z: number) {
    if (!bone.parent) return;
    bone.getWorldPosition(f).add(d.set(x, y, z).applyQuaternion(heading));
    bone.position.copy(bone.parent.worldToLocal(f));
  }

  function measure(pose: AvatarPose, dt: number) {
    avatar.updateWorldMatrix(true, false);
    root.setFromMatrixPosition(avatar.matrixWorld);
    const { elements } = avatar.matrixWorld;
    const nextYaw = Math.atan2(elements[8] ?? 0, elements[10] ?? 1);
    const dx = root.x - lastRoot.x;
    const dz = root.z - lastRoot.z;
    const swing = wrapAngle(nextYaw - yaw);
    const jumped = !started || Math.hypot(dx, dz) > TELEPORT;
    started = true;
    yaw = nextYaw;
    lastRoot.copy(root);
    heading.setFromAxisAngle(Y, yaw);
    if (jumped) {
      forward = right = turnRate = push = 0;
      for (const foot of feet) {
        foot.locked = foot.planted = false;
        foot.slip.set(0, 0, 0);
        foot.twist = foot.heelOff = 0;
        foot.free = RELEASE_TIME;
      }
      return 0;
    }
    if (dt <= 0) return 0;
    const moving = pose.clip ? 0 : 1;
    const priorForward = forward;
    forward = damp(forward, moving * (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / dt, 22, dt);
    right = damp(right, moving * (Math.cos(yaw) * dx - Math.sin(yaw) * dz) / dt, 22, dt);
    turnRate = damp(turnRate, swing / dt, 12, dt);
    push = damp(push, (forward - priorForward) / dt, 10, dt);
    if (pose.turn) {
      const degrees = table[turnClipFor(pose.turn)]?.degreesPerCycle ?? 90;
      turned = (turned + Math.abs(swing) * 180 / Math.PI / degrees) % 1;
    }
    // Turning sweeps the feet through an arc, so it needs steps of its own.
    return moving * (Math.hypot(dx, dz) + (pose.turn ? 0 : Math.abs(swing) * TURN_RADIUS));
  }

  function weigh(pose: AvatarPose, metres: number, dt: number) {
    const target = gaitWeights(forward, right, motions);
    const settle = pose.reduced ? 1 : 1 - Math.exp(-20 * dt);
    gait = Object.fromEntries([...new Set([...Object.keys(gait), ...Object.keys(target)])]
      .map((name) => [name, mix(gait[name] ?? 0, target[name] ?? 0, settle)]));
    const standing = (gait.Idle ?? 0) > 0.985;
    // Step off from mid-stance, where one foot is already passing the other.
    if (standing) phase = phase < 0.45 || phase > 0.95 ? 0.2 : 0.7;
    else {
      const backwards = forward < 0 && !motions.WalkBack && Math.abs(forward) > Math.abs(right);
      // The weights trail the speed a little. Without the target the first step would rush.
      const stride = Math.max(blendedStride(gait, motions), blendedStride(target, motions));
      phase = advanceGait(phase, backwards ? -metres : metres, stride);
    }

    stillFor = standing && !pose.clip && !pose.turn && !pose.reduced ? stillFor + dt : 0;
    if (!stillFor) fidget = -1;
    const fidgetTime = motions.IdleB?.duration ?? 0;
    if (fidgetTime && stillFor > FIDGET_EVERY) {
      if (fidget < 0) fidget = 0;
      fidget += dt;
      if (fidget >= fidgetTime - FADE) { stillFor = 0.001; fidget = -1; }
    }

    const turnClip = turnClipFor(pose.turn);
    const next = pose.clip ?? (pose.turn && actions.has(turnClip) ? turnClip : fidget >= 0 ? 'IdleB' : 'gait');
    if (next !== state) {
      if (pose.turn) turned = 0;
      // The chair clips share the pose where they join, and the canvas moves the root with them, so they cut.
      fade = pose.clip && progress.has(state) ? 1 : 0;
      state = next;
      from = shown;
    }
    if (pose.clip) progress.set(pose.clip, clamp(pose.progress, 0, 1));
    fade = pose.reduced ? 1 : Math.min(1, fade + dt / FADE);
    const goal = state === 'gait' ? gait : { [actions.has(state) ? state : 'Idle']: 1 };
    const share = smoothstep(fade, 0, 1);
    shown = Object.fromEntries([...new Set([...Object.keys(from), ...Object.keys(goal)])]
      .map((name) => [name, mix(from[name] ?? 0, goal[name] ?? 0, share)] as const)
      .filter(([, weight]) => weight > 1e-4));

    clock = pose.reduced ? 0 : clock + dt;
    for (const [name, action] of actions) {
      const weight = shown[name] ?? 0;
      action.setEffectiveWeight(weight);
      if (!weight) continue;
      const at = name === 'Idle' ? clock / (motions.Idle?.duration ?? action.getClip().duration)
        : name === 'IdleB' ? Math.max(0, fidget) / (fidgetTime || 1)
          : name.startsWith('Turn') ? turned
            : motions[name] ? phase + (offsets.get(name) ?? 0) : progress.get(name) ?? 0;
      action.time = (at > 1 ? at % 1 : at) * action.getClip().duration;
    }
  }

  function solveLeg({ thigh, shin, foot, toe, ankle, turnTo, toeTo, loose }: Foot) {
    thigh.getWorldPosition(a);
    shin.getWorldPosition(b);
    foot.getWorldPosition(c);
    const upper = a.distanceTo(b);
    const lower = b.distanceTo(c);
    const wanted = a.distanceTo(ankle) / (upper + lower);
    const give = SWING_REACH - SWING_EASE;
    const eased = wanted < SWING_EASE ? wanted : SWING_REACH - give * Math.exp((SWING_EASE - wanted) / give);
    const reach = clamp(mix(wanted, eased, loose) * (upper + lower), Math.abs(upper - lower) + 0.01, (upper + lower) * 0.996);
    const bend = (length: number) => Math.acos(clamp((upper * upper + lower * lower - length * length) / (2 * upper * lower), -1, 1));
    // Knees only fold one way: about the body's left-right axis, taken from the pose when it is clear.
    e.copy(X).applyQuaternion(heading);
    d.subVectors(a, b).cross(f.subVectors(c, b));
    if (d.lengthSq() > 1e-5) e.copy(d.normalize());
    rotate(shin, q.setFromAxisAngle(e, bend(reach) - bend(a.distanceTo(c))));
    shin.updateWorldMatrix(false, true);
    foot.getWorldPosition(c);
    rotate(thigh, q.setFromUnitVectors(c.sub(a).normalize(), d.subVectors(ankle, a).normalize()));
    thigh.updateWorldMatrix(false, true);
    if (foot.parent) foot.quaternion.copy(foot.parent.getWorldQuaternion(r).invert().multiply(turnTo));
    // The toes keep the angle the clip gave them, so they stay flat while the heel lifts.
    toe.quaternion.copy(r.copy(turnTo).invert().multiply(toeTo));
  }

  /** Bends an arm so that the palm closes on the handle. */
  function holdHandle({ hand: side, x, y, z, amount }: NonNullable<AvatarPose['grip']>) {
    const { chest, [`arm${side}` as const]: arm, [`forearm${side}` as const]: forearm, [`hand${side}` as const]: hand } = bones;
    if (!arm || !forearm || !hand) return;
    /** The left arm mirrors the right one. */
    const mirror = side === 'R' ? 1 : -1;
    if (chest) {
      rotate(chest, about(Y, amount * mirror * 0.16));
      rotate(chest, about(X, amount * -0.06));
      chest.updateWorldMatrix(false, true);
    }
    arm.getWorldPosition(a);
    forearm.getWorldPosition(b);
    hand.getWorldPosition(c);
    const upper = a.distanceTo(b);
    const lower = b.distanceTo(c);
    // The palm meets the handle, so the wrist stops short of it on the line of the arm.
    e.set(x - a.x, 0, z - a.z).normalize();
    f.set(x, y, z).addScaledVector(e, -PALM_AHEAD).add(d.set(-e.z, 0, e.x).multiplyScalar(mirror * PALM_ASIDE));
    const wrist = f.lerp(c, 1 - amount);
    e.subVectors(wrist, a);
    const reach = Math.min(e.length(), (upper + lower) * 0.985);
    e.normalize();
    // The elbow hangs down and a little out from the body.
    const elbow = d.set(0.45 * mirror, -1, 0.25).applyQuaternion(heading).lerp(b.sub(a), 1 - amount);
    elbow.addScaledVector(e, -elbow.dot(e)).normalize();
    const along = clamp((upper * upper + reach * reach - lower * lower) / (2 * reach), -upper, upper);
    const goal = b.copy(a).addScaledVector(e, along).addScaledVector(elbow, Math.sqrt(upper * upper - along * along));
    const end = c.copy(a).addScaledVector(e, reach);
    rotate(arm, q.setFromUnitVectors(forearm.getWorldPosition(f).sub(a).normalize(), d.subVectors(goal, a).normalize()));
    arm.updateWorldMatrix(false, true);
    rotate(forearm, q.setFromUnitVectors(hand.getWorldPosition(f).sub(goal).normalize(), d.subVectors(end, goal).normalize()));
    forearm.updateWorldMatrix(false, true);
    // Fingers close towards the palm, about the line from the little finger's knuckle to the first finger's.
    const fingers = fingersOn[side];
    const [first, , , last] = fingers;
    if (!first?.[0] || !last?.[0]) return;
    for (const finger of fingers) finger.forEach((joint, index) => {
      e.subVectors(first[0]!.getWorldPosition(a), last[0]!.getWorldPosition(b)).normalize();
      rotate(joint, q.setFromAxisAngle(e, FINGER_CURL[index]! * mirror * amount));
      joint.updateWorldMatrix(false, true);
    });
  }

  const runningShare = () => clamp((shown.Run ?? 0) + (shown.Sprint ?? 0), 0, 1);

  /**
   * Holds a planted foot where it landed, and lets it step back under the hips when standing.
   * `bearing` is the part of the sole on the ground, and `points` the way the clip turns the shoe.
   */
  function plant(foot: Foot, other: Foot | undefined, bearing: Vector3, points: number, height: number, active: boolean, dt: number) {
    const standing = state === 'gait' && (gait.Idle ?? 0) > 0.95;
    // Short first and last steps barely clear the ground, so the phase says which foot is travelling.
    // A run leaves the ground sooner than a walk.
    const step = (phase + foot.lead) % 1;
    const swinging = state === 'gait' && !standing && step > mix(0.6, 0.42, runningShare()) && step < 0.98;
    const near = !swinging && height < (foot.planted ? 0.02 : 0.012);
    if (near && active && !foot.planted && !standing && sinceStep > QUICKEST_STEP) {
      landed = true;
      sinceStep = 0;
    }
    if (!active || !near) foot.locked = false;
    else if (!foot.planted || (!foot.locked && foot.settle >= 1 && foot.slip.lengthSq() < 1e-4)) {
      foot.locked = true;
      foot.lock.copy(bearing).add(foot.slip);
      foot.lockYaw = points + foot.twist;
    }
    foot.planted = near && active;
    if (foot.locked) {
      foot.slip.subVectors(foot.lock, bearing).setY(0);
      // Past a comfortable twist the shoe pivots on its ball.
      foot.twist = clamp(wrapAngle(foot.lockYaw - points), -LOCK_TWIST, LOCK_TWIST);
      foot.lockYaw = points + foot.twist;
      const strained = foot.slip.length() > LOCK_REACH;
      const restless = standing && other?.settle === 1 && (foot.slip.length() > 0.035 || Math.abs(foot.twist) > 0.2);
      if (strained || restless) {
        foot.locked = false;
        foot.settle = 0;
      }
    }
    const hurry = standing ? 1 : 1.7;
    if (foot.settle < 1) foot.settle = Math.min(1, foot.settle + dt * hurry / SETTLE_TIME);
    if (foot.locked) {
      foot.let.copy(foot.slip);
      foot.letTwist = foot.twist;
      foot.free = 0;
    } else {
      foot.free = Math.min(RELEASE_TIME, foot.free + dt * hurry / 1.7);
      const keep = 1 - smoothstep(foot.free, 0, RELEASE_TIME);
      foot.slip.copy(foot.let).multiplyScalar(keep);
      foot.twist = foot.letTwist * keep;
    }
    // Any foot that is travelling has to clear the ground.
    c.copy(foot.ankle).add(foot.slip).setY(0);
    const pace = dt > 0 ? c.distanceTo(foot.at) / dt : 0;
    foot.at.copy(c);
    foot.raise = damp(foot.raise, foot.locked ? 0 : CLEARANCE * smoothstep(pace, 0.1, 0.8), 25, dt);
  }

  /** Raises the heel of a trailing foot about its ball, so the leg never has to lock straight. */
  function rollUp(foot: Foot, dt: number) {
    foot.thigh.getWorldPosition(a);
    const leg = a.distanceTo(foot.shin.getWorldPosition(b)) + b.distanceTo(foot.foot.getWorldPosition(c));
    const trailing = -c.subVectors(a, foot.ankle).applyQuaternion(r.copy(heading).invert()).z;
    const limit = leg * mix(FULL_REACH, TRAIL_REACH, smoothstep(trailing, 0, 0.35));
    const pivot = b.copy(foot.ball).applyQuaternion(foot.turnTo);
    const raised = (angle: number) => c.copy(pivot).negate().applyQuaternion(about(X, -angle)).add(pivot).add(foot.ankle);
    let need = 0;
    if (foot.locked && trailing > 0 && raised(0).distanceTo(a) > limit) {
      let high = HEEL_OFF;
      for (let step = 0; step < 7; step += 1) {
        const middle = (need + high) / 2;
        if (raised(middle).distanceTo(a) > limit) need = middle; else high = middle;
      }
      // Out of heel to give: time to lift the foot.
      if (need > HEEL_OFF * 0.9) foot.locked = false;
    }
    foot.heelOff = foot.locked ? Math.max(need, damp(foot.heelOff, need, 12, dt)) : damp(foot.heelOff, 0, 12, dt);
    if (foot.heelOff < 1e-3) return;
    foot.ankle.copy(raised(foot.heelOff));
    foot.turnTo.premultiply(about(X, -foot.heelOff));
  }

  function layer(pose: AvatarPose, dt: number) {
    const still = pose.reduced ? 0 : 1;
    let grounded = 0;
    for (const [name, weight] of Object.entries(shown)) if (motions[name] || /^(Idle|Turn)/.test(name)) grounded += weight;
    grounded = clamp(grounded, 0, 1);

    // Read the feet before the hips move, so every hip layer leaves them where the clip put them.
    for (const foot of feet) {
      foot.foot.getWorldPosition(foot.ankle);
      foot.foot.getWorldQuaternion(foot.turnTo);
      foot.toe.getWorldQuaternion(foot.toeTo);
    }

    const goal = balanceLean(Math.hypot(forward, right), turnRate, push);
    lean.roll = damp(lean.roll, goal.roll * still * grounded, 7, dt);
    lean.pitch = damp(lean.pitch, goal.pitch * still * grounded, 7, dt);
    const { pelvis, chest, neck, head } = bones;
    if (pelvis && grounded > 0) {
      const hip = pelvis.getWorldPosition(a).y - root.y;
      shift(pelvis, -Math.sin(lean.roll) * hip * 0.8, 0, -Math.sin(lean.pitch) * hip * 0.5);
      rotate(pelvis, about(Z, lean.roll));
      rotate(pelvis, about(X, -lean.pitch));
      pelvis.updateWorldMatrix(false, true);
    }

    // A glance: the head leads, the neck and chest help.
    let aim = { yaw: 0, pitch: 0 };
    if (pose.look && head && still) {
      head.getWorldPosition(a);
      d.set(pose.look.x - a.x, pose.look.y - a.y, pose.look.z - a.z);
      aim = headAim(Math.atan2(-d.x, -d.z) - yaw, Math.atan2(d.y, Math.hypot(d.x, d.z)));
    }
    gaze.yaw = pose.reduced ? 0 : damp(gaze.yaw, aim.yaw * grounded, 5, dt);
    gaze.pitch = pose.reduced ? 0 : damp(gaze.pitch, aim.pitch * grounded, 5, dt);
    for (const [bone, part] of [[chest, 0.2], [neck, neck ? 0.3 : 0], [head, neck ? 0.5 : 0.8]] as const) {
      if (!bone || !part || (Math.abs(gaze.yaw) < 1e-4 && Math.abs(gaze.pitch) < 1e-4)) continue;
      rotate(bone, about(X, gaze.pitch * part));
      rotate(bone, about(Y, gaze.yaw * part));
      bone.updateWorldMatrix(false, true);
    }

    if (!pelvis || !grounded) {
      // Nothing is held during a scripted clip, so nothing may linger when walking resumes.
      for (const foot of feet) {
        foot.locked = foot.planted = false;
        foot.slip.set(0, 0, 0);
        foot.let.set(0, 0, 0);
        foot.at.copy(foot.ankle).setY(0);
        foot.twist = foot.letTwist = foot.heelOff = foot.raise = foot.loose = 0;
        foot.settle = 1;
      }
      sunk = 0;
      return;
    }
    let drop = 0;
    feet.forEach((foot, index) => {
      const ball = a.copy(foot.ball).applyQuaternion(foot.turnTo).add(foot.ankle);
      const heel = b.copy(foot.heel).applyQuaternion(foot.turnTo).add(foot.ankle);
      const higher = ball.y - foot.ballHeight - heel.y;
      const onHeel = higher > (foot.onHeel ? ON_BALL : ON_HEEL);
      if (onHeel !== foot.onHeel) {
        // The sole rolls from one part to the other without moving, however far it has slipped and twisted.
        foot.onHeel = onHeel;
        const [before, after] = onHeel ? [ball, heel] : [heel, ball];
        c.subVectors(before, after).setY(0);
        c.sub(e.copy(c).applyQuaternion(about(Y, foot.twist)));
        // The lock was set against the body as it stood last frame, so bring it along by the same step.
        if (foot.locked) foot.slip.subVectors(foot.lock, before).setY(0);
        foot.slip.add(c);
        foot.let.add(c);
        foot.lock.copy(after).add(foot.slip);
      }
      const bearing = onHeel ? heel : ball;
      plant(foot, feet[1 - index], bearing, Math.atan2(heel.x - ball.x, heel.z - ball.z), Math.min(ball.y - foot.ballHeight, heel.y) - root.y, grounded > 0.6, dt);
      const twist = about(Y, foot.twist * grounded);
      foot.ankle.sub(bearing).applyQuaternion(twist).add(bearing).addScaledVector(foot.slip, grounded);
      foot.ankle.y += foot.settle < 1 ? Math.sin(foot.settle * Math.PI) * 0.035 * grounded : 0;
      foot.turnTo.premultiply(twist);
      foot.toeTo.premultiply(twist);
      rollUp(foot, dt);
      // Blends and heel rolls may dip under the ground by a few millimetres.
      const ballUp = c.copy(foot.ball).applyQuaternion(foot.turnTo).y;
      const [jointX, jointZ] = [c.x + foot.ankle.x, c.z + foot.ankle.z];
      const under = Math.min(
        ballUp - foot.ballHeight, ballUp + c.copy(foot.tip).applyQuaternion(foot.toeTo).y, c.copy(foot.heel).applyQuaternion(foot.turnTo).y,
      );
      foot.rise = pose.groundAt ? damp(foot.rise, pose.groundAt(jointX, jointZ) - root.y, 22, dt) : 0;
      foot.ankle.y = Math.max(foot.ankle.y, root.y - under + foot.raise * grounded) + foot.rise;
      // Sink the hips just enough for the longer steps and leans.
      foot.thigh.getWorldPosition(b);
      const length = (b.distanceTo(foot.shin.getWorldPosition(c)) + c.distanceTo(foot.foot.getWorldPosition(d))) * FULL_REACH;
      const across = Math.hypot(b.x - foot.ankle.x, b.z - foot.ankle.z);
      const sink = b.y - foot.ankle.y - Math.sqrt(Math.max(0, length * length - across * across));
      if (foot.planted) drop = Math.max(drop, sink);
      // Too far to hold without squatting, so take a quick step instead.
      if (foot.locked && sink > HIP_SINK) {
        foot.locked = false;
        foot.settle = 0;
      }
    });
    // Eased, or the hips would bounce each time a stretched foot lets go.
    sunk = damp(sunk, Math.min(drop, HIP_SINK), 40, dt);
    if (sunk > 1e-4) shift(pelvis, 0, -sunk * grounded, 0);
    pelvis.updateWorldMatrix(false, true);
    for (const foot of feet) {
      const held = foot.planted || grounded <= 0.6;
      foot.loose = damp(foot.loose, held ? 0 : 1, held ? 30 : 16, dt);
      solveLeg(foot);
    }
  }

  return {
    update(pose: AvatarPose, dt: number) {
      landed = false;
      sinceStep += dt;
      for (const { bone, position, quaternion } of layered) {
        bone.position.copy(position);
        bone.quaternion.copy(quaternion);
      }
      weigh(pose, measure(pose, dt), dt);
      mixer.update(0);
      for (const saved of layered) {
        saved.position.copy(saved.bone.position);
        saved.quaternion.copy(saved.bone.quaternion);
      }
      avatar.updateWorldMatrix(false, true);
      layer(pose, dt);
      if (pose.grip && pose.grip.amount > 0 && !pose.reduced) holdHandle(pose.grip);
    },
    /** How hard a foot came down in the last update, from 0 to 1, or null if none did. */
    footfall: () => landed ? clamp(Math.hypot(forward, right) / HARDEST_STEP, 0, 1) : null,
    /** Read by the numeric check. */
    probe: () => ({ phase, weights: shown, forward, right, feet: feet.map(({ planted, locked, slip, settle }) => ({ planted, locked, slip: slip.length(), settle })) }),
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(avatar);
    },
  };
}
