import { AnimationMixer, Matrix4, Quaternion, Vector3 } from 'three';
import type { AnimationAction, AnimationClip, Object3D } from 'three';
import { findBones } from './bones.ts';
import {
  advanceGait, balanceLean, blendedStride, clamp, damp, gaitWeights, headAim, mix, smoothstep, wrapAngle,
} from './locomotion.ts';
import type { GaitWeights, MotionTable } from './locomotion.ts';
import { armPolish, footPolish, hipPolish, RUN_LEAN } from './proceduralGait.ts';

const FADE = 0.2;
/** Clips the blend tree owns, with the way each one travels in body space. */
const travel: Record<string, readonly [right: number, back: number]> = {
  Walk: [0, -1], Run: [0, -1], Sprint: [0, -1], WalkBack: [0, 1], StrafeLeft: [-1, 0], StrafeRight: [1, 0],
};
/** A jump longer than this in one frame is a teleport, not a step. */
const TELEPORT = 1.5;
/** The 2026 turn clips step through 45 degrees. */
const TURN_CLIP_DEGREES = 45;
const TURN_RADIUS = 0.22;
const FIDGET_EVERY = 9;
const SETTLE_TIME = 0.3;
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
const BALL_AHEAD = 0.13;
const HEEL_BEHIND = 0.06;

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
};

type Foot = {
  thigh: Object3D; shin: Object3D; foot: Object3D;
  lead: number;
  restHeight: number;
  /** Sole points in the foot bone's space. */
  ball: Vector3; heel: Vector3;
  planted: boolean; locked: boolean;
  lock: Vector3; lockYaw: number;
  slip: Vector3; twist: number;
  /** Where the slip and twist started from when the foot let go, and the time since. */
  let: Vector3; letTwist: number; free: number;
  heelOff: number;
  /** How much of the swing's softer reach applies: 1 in the air, easing to 0 on the ground. */
  loose: number;
  settle: number;
  raise: number; at: Vector3;
  ankle: Vector3; turnTo: Quaternion;
};

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const turnClipFor = (turn: number) => (turn > 0 ? 'TurnLeft' : 'TurnRight');

export type Animator = ReturnType<typeof createAnimator>;

/**
 * Plays an avatar from how its root actually moves through the world. `procedural`
 * adds hip and foot detail for clips that lack it.
 */
export function createAnimator(avatar: Object3D, animations: AnimationClip[], table: MotionTable, procedural: boolean) {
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
    const [thigh, shin, foot] = [bones[`thigh${side}`], bones[`shin${side}`], bones[`foot${side}`]];
    if (!thigh || !shin || !foot || !bones.pelvis) return [];
    const ankle = foot.getWorldPosition(new Vector3()).applyMatrix4(toLocal);
    const sole = (ahead: number) => foot.worldToLocal(new Vector3(ankle.x, 0, ankle.z - ahead).applyMatrix4(avatar.matrixWorld));
    return [{
      thigh, shin, foot, lead: side === 'L' ? 0 : 0.5, restHeight: ankle.y,
      ball: sole(BALL_AHEAD), heel: sole(-HEEL_BEHIND),
      planted: false, locked: false, lock: new Vector3(), lockYaw: 0,
      slip: new Vector3(), twist: 0, let: new Vector3(), letTwist: 0, free: RELEASE_TIME, heelOff: 0, loose: 0, settle: 1, raise: 0, at: new Vector3(), ankle: new Vector3(), turnTo: new Quaternion(),
    }];
  });
  const arms = (['L', 'R'] as const).flatMap((side) => {
    const [upper, fore, hand] = [bones[`arm${side}`], bones[`forearm${side}`], bones[`hand${side}`]];
    // Each arm swings with the opposite leg. The standing wrist is the relaxed one.
    return upper && fore && hand
      ? [{ upper, fore, hand, wrist: hand.quaternion.clone(), side: side === 'L' ? -1 : 1, lead: side === 'L' ? 0.5 : 0 }] : [];
  });
  const rest = feet.map(({ foot }) => foot.getWorldPosition(new Vector3()).applyMatrix4(toLocal));

  // Clips can start on any part of the step. Shift each so phase 0 is the left foot furthest ahead.
  const upright = new Quaternion().setFromRotationMatrix(toLocal);
  const offsets = new Map<string, number>();
  for (const [name, [right, back]] of Object.entries(travel)) {
    const action = actions.get(name);
    const [left, other] = feet;
    if (procedural || !action || !motions[name] || !left || !other) continue;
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

  // The mixer skips joints whose sampled value did not change, so layered joints go back to
  // their sampled pose before every update. Otherwise the layers would pile up.
  const layered = [...Object.values(bones)].map((bone) => ({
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
      const degrees = table[turnClipFor(pose.turn)]?.degreesPerCycle || TURN_CLIP_DEGREES;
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
      state = next;
      from = shown;
      fade = 0;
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

  function solveLeg({ thigh, shin, foot, ankle, turnTo, loose }: Foot) {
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
  }

  const runningShare = () => clamp((shown.Run ?? 0) + (shown.Sprint ?? 0), 0, 1);

  /** Holds a planted foot where it landed, and lets it step back under the hips when standing. */
  function plant(foot: Foot, other: Foot | undefined, ball: Vector3, height: number, active: boolean, dt: number) {
    const standing = state === 'gait' && (gait.Idle ?? 0) > 0.95;
    // Short first and last steps barely clear the ground, so the phase says which foot is travelling.
    // A run leaves the ground sooner than a walk.
    const step = (phase + foot.lead) % 1;
    const swinging = state === 'gait' && !standing && step > mix(0.6, 0.42, runningShare()) && step < 0.98;
    const near = !swinging && height < (foot.planted ? 0.02 : 0.012);
    if (!active || !near) foot.locked = false;
    else if (!foot.planted || (!foot.locked && foot.settle >= 1 && foot.slip.lengthSq() < 1e-4)) {
      foot.locked = true;
      foot.lock.copy(ball).add(foot.slip);
      foot.lockYaw = yaw + foot.twist;
    }
    foot.planted = near && active;
    if (foot.locked) {
      foot.slip.subVectors(foot.lock, ball).setY(0);
      // Past a comfortable twist the shoe pivots on its ball.
      foot.twist = clamp(wrapAngle(foot.lockYaw - yaw), -LOCK_TWIST, LOCK_TWIST);
      foot.lockYaw = yaw + foot.twist;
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
    c.copy(ball).add(foot.slip).setY(0);
    const pace = dt > 0 ? c.distanceTo(foot.at) / dt : 0;
    foot.at.copy(c);
    foot.raise = damp(foot.raise, foot.locked ? 0 : CLEARANCE * smoothstep(pace, 0.1, 0.8), 25, dt);
  }

  /** Turns a bone so that `tip` lies along a direction given in the body's own frame. */
  function point(bone: Object3D, tip: Object3D, x: number, y: number, z: number, weight: number) {
    bone.getWorldPosition(a);
    tip.getWorldPosition(b).sub(a).normalize();
    c.set(x, y, z).normalize().applyQuaternion(heading);
    rotate(bone, q.identity().slerp(s.setFromUnitVectors(b, c), weight));
    bone.updateWorldMatrix(false, true);
  }

  /** The run clip holds both hands out in front, so runners get a proper arm drive on top. */
  function swingArms(weight: number) {
    if (weight < 1e-3) return;
    for (const { upper, fore, hand, wrist, side, lead } of arms) {
      const { shoulder, elbow } = armPolish((phase + lead) % 1);
      point(upper, fore, side * 0.22, -Math.cos(shoulder), -Math.sin(shoulder), weight);
      point(fore, hand, -side * 0.2, -Math.cos(shoulder + elbow), -Math.sin(shoulder + elbow), weight);
      hand.quaternion.slerp(wrist, weight);
    }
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
    const run = runningShare();
    let grounded = 0;
    for (const [name, weight] of Object.entries(shown)) if (motions[name] || /^(Idle|Turn)/.test(name)) grounded += weight;
    grounded = clamp(grounded, 0, 1);
    const stepping = clamp(blendedStride(shown, motions) > 0 ? grounded - (shown.Idle ?? 0) - (shown.IdleB ?? 0) - (shown.TurnLeft ?? 0) - (shown.TurnRight ?? 0) : 0, 0, 1);
    const polish = procedural ? stepping : 0;
    const authored = blendedStride(shown, motions, true);
    const stretch = authored > 0.01 ? blendedStride(shown, motions) / authored : 1;
    const running = stepping > 0.01 ? clamp(run / stepping, 0, 1) : 0;

    // Read the feet before the hips move, so every hip layer leaves them where the clip put them.
    feet.forEach((foot, index) => {
      const home = rest[index] ?? root;
      foot.foot.getWorldPosition(foot.ankle);
      foot.foot.getWorldQuaternion(foot.turnTo);
      if (!polish) return;
      const { pitch, lift, width } = footPolish((phase + foot.lead) % 1, running);
      // Work around the body: x across, z along.
      const local = c.copy(foot.ankle).sub(root).applyQuaternion(r.copy(heading).invert());
      local.set(local.x * mix(1, width, polish), local.y + lift * polish, home.z + (local.z - home.z) * mix(1, stretch, polish));
      foot.ankle.copy(local).applyQuaternion(heading).add(root);
      const pivot = a.copy(pitch > 0 ? foot.ball : foot.heel).applyQuaternion(foot.turnTo);
      const rolled = about(X, -pitch * polish);
      foot.ankle.add(pivot).sub(b.copy(pivot).applyQuaternion(rolled));
      foot.turnTo.premultiply(rolled);
    });

    const goal = balanceLean(Math.hypot(forward, right), turnRate, push);
    lean.roll = damp(lean.roll, goal.roll * still * grounded, 7, dt);
    lean.pitch = damp(lean.pitch, goal.pitch * still * grounded, 7, dt);
    const { pelvis, chest, neck, head } = bones;
    if (pelvis && grounded > 0) {
      const hips = hipPolish(phase, running);
      const amount = polish * still;
      const breath = Math.sin(clock * 0.9) * 0.012 * (procedural ? still * (shown.Idle ?? 0) : 0);
      const hip = pelvis.getWorldPosition(a).y - root.y;
      shift(pelvis, hips.sway * amount + breath - Math.sin(lean.roll) * hip * 0.8, hips.lift * amount, -Math.sin(lean.pitch) * hip * 0.5);
      rotate(pelvis, about(Z, hips.roll * amount + lean.roll));
      rotate(pelvis, about(X, -lean.pitch - RUN_LEAN * 0.4 * amount * running));
      rotate(pelvis, about(Y, hips.yaw * amount));
      pelvis.updateWorldMatrix(false, true);
      if (chest) {
        rotate(chest, about(Z, -hips.roll * amount * 0.8 - breath * 1.5));
        rotate(chest, about(Y, -hips.yaw * amount * 1.7));
        rotate(chest, about(X, -RUN_LEAN * 0.6 * amount * running));
        chest.updateWorldMatrix(false, true);
      }
    }

    swingArms(polish * running);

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
      for (const foot of feet) foot.locked = foot.planted = false;
      return;
    }
    let drop = 0;
    feet.forEach((foot, index) => {
      const ball = a.copy(foot.ball).applyQuaternion(foot.turnTo).add(foot.ankle);
      ball.y -= root.y;
      const heel = c.copy(foot.heel).applyQuaternion(foot.turnTo).y + foot.ankle.y - root.y;
      plant(foot, feet[1 - index], ball, Math.min(ball.y, heel), grounded > 0.6, dt);
      const twist = about(Y, foot.twist * grounded);
      ball.y += root.y;
      foot.ankle.sub(ball).applyQuaternion(twist).add(ball).addScaledVector(foot.slip, grounded);
      foot.ankle.y += foot.settle < 1 ? Math.sin(foot.settle * Math.PI) * 0.035 : 0;
      foot.turnTo.premultiply(twist);
      rollUp(foot, dt);
      // Blends and heel rolls may dip under the ground by a few millimetres.
      const under = Math.min(c.copy(foot.ball).applyQuaternion(foot.turnTo).y, c.copy(foot.heel).applyQuaternion(foot.turnTo).y);
      foot.ankle.y = Math.max(foot.ankle.y, root.y - under + foot.raise);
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
      foot.loose = damp(foot.loose, foot.planted ? 0 : 1, foot.planted ? 30 : 16, dt);
      solveLeg(foot);
    }
  }

  return {
    update(pose: AvatarPose, dt: number) {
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
    },
    /** Read by the numeric check. */
    probe: () => ({ phase, weights: shown, forward, right, feet: feet.map(({ planted, locked, slip, settle }) => ({ planted, locked, slip: slip.length(), settle })) }),
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(avatar);
    },
  };
}
