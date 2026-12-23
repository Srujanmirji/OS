// Runs the avatar's real GLB through a scripted walk in Node and measures how far
// planted soles drift over the ground and how fast the knees fold. Usage: node scripts/check-locomotion.mjs [glb] [motion.json]
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { AnimationMixer, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAnimator } from '../src/character/animator.ts';
import { findBones } from '../src/character/bones.ts';
import { boomLift, stepBoom, stepRecentre, swingAside } from '../src/character/followCamera.ts';
import {
  advanceGait, facingGoal, FALLBACK_MOTION, gaitWeights, headAim, INDOOR_WEIGHT, PLAZA_WEIGHT, runShare,
  stepFacing, stepSpring, stepVelocity, turnThrottle, wrapAngle, isNewCommand,
} from '../src/character/locomotion.ts';

const DT = 1 / 60;
const root = new URL('../', import.meta.url);
const bytes = await readFile(process.argv[2] ?? new URL('art/exports/studio/avatar-production.glb', root));
const motions = process.argv[3] ? JSON.parse(await readFile(process.argv[3], 'utf8')) : FALLBACK_MOTION;
// GLTFLoader looks for a browser global as soon as a GLB carries textures. They still fail to load, harmlessly.
globalThis.self ??= globalThis;
const load = () => new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');

// Seconds, input x, input z, top speed.
const WALK = 1.7;
const PLAZA = 3.2;
const courses = {
  studio: { weight: INDOOR_WEIGHT, floor: 0.8, legs: [[0.6, 0, 0, WALK], [2.2, 0, -1, WALK], [1.6, 1, 0, WALK], [1.6, -1, 0, WALK], [1, 0, 0, WALK]] },
  plaza: { weight: PLAZA_WEIGHT, floor: 0.4, legs: [[0.6, 0, 0, PLAZA], [2.2, 0, -1, PLAZA], [1.6, 1, 0, PLAZA], [1.6, -1, 0, PLAZA], [1, 0, 0, PLAZA]] },
  onTheSpot: { weight: INDOOR_WEIGHT, floor: 1, legs: [[0.6, 0, 0, WALK], [2.4, 0, 0, WALK, 1], [2.4, 0, 0, WALK, -1], [1, 0, 0, WALK]] },
  steady: { weight: PLAZA_WEIGHT, floor: 1, legs: [[2, 0, -1, WALK], [2, 0, -1, PLAZA]] },
};

/** The animation code this replaced: one clip at a time, facing chasing the velocity. */
function formerAnimator(avatar, animations, body, dt0) {
  const mixer = new AnimationMixer(avatar);
  const actions = Object.fromEntries(animations.map((clip) => [clip.name, mixer.clipAction(clip)]));
  let current = null;
  let previous = null;
  let fade = 1;
  let phase = 0;
  let clock = 0;
  return {
    update(_, dt) {
      clock += dt;
      const walking = body.moved > 0.15 * dt0;
      const running = body.top > WALK && body.top < 3;
      if (walking) phase = (phase + body.moved / (running ? 1.52 : 1.25)) % 1;
      const next = actions[walking ? (running ? 'Run' : 'Walk') : 'Idle'];
      if (next !== current) {
        previous?.stop();
        previous = current;
        fade = previous ? 0 : 1;
        current = next.reset().play();
        current.paused = true;
      }
      fade = Math.min(1, fade + dt / 0.18);
      current.time = (walking ? phase : (clock / 2) % 1) * current.getClip().duration;
      current.setEffectiveWeight(fade * fade * (3 - 2 * fade));
      previous?.setEffectiveWeight(1 - fade * fade * (3 - 2 * fade));
      if (fade >= 1) { previous?.stop(); previous = null; }
      mixer.update(0);
    },
  };
}

const DEGREES = 180 / Math.PI;

async function measure({ weight, floor, legs }, former, dt) {
  const { scene, animations } = await load();
  const mover = new Group().add(scene);
  const bones = findBones(scene);
  const body = { vx: 0, vz: 0, facing: { yaw: 0, rate: 0 }, moved: 0, top: 0 };
  scene.updateWorldMatrix(true, true);
  assert.ok(bones.thighL.getWorldPosition(new Vector3()).x < bones.thighR.getWorldPosition(new Vector3()).x, 'The avatar must face -Z, like the studio one.');
  const soles = ['L', 'R'].flatMap((side) => [0.13, -0.05].map((ahead) => {
    const bone = bones[`foot${side}`];
    assert.ok(bone, `Missing foot ${side}`);
    const { x, z } = bone.getWorldPosition(new Vector3());
    return { bone, at: bone.worldToLocal(new Vector3(x, 0, z - ahead)), last: null, drift: null, plants: [] };
  }));
  const animator = former ? formerAnimator(scene, animations, body, dt) : createAnimator(scene, animations, motions, !process.argv[3]);
  const pose = { clip: null, progress: 0, turn: 0, look: null, reduced: false };
  let lowest = Infinity;
  let ticks = 0;
  let floating = 0;
  let travelled = 0;
  let kneeRate = 0;
  const knees = [];
  for (const [seconds, x, z, top, turn = 0] of legs) {
    pose.turn = turn;
    for (let tick = 0; tick < seconds / dt; tick += 1) {
      const slow = former ? 1 : turnThrottle(body.facing.yaw, x, z, floor);
      if (former) {
        const share = 1 - Math.exp(-14 * dt);
        body.vx += (x * top - body.vx) * share;
        body.vz += (z * top - body.vz) * share;
      } else [body.vx, body.vz] = stepVelocity(body.vx, body.vz, x * top * slow, z * top * slow, weight, dt);
      const speed = Math.hypot(body.vx, body.vz);
      if (former) {
        if (speed > 0.08) body.goal = Math.atan2(-body.vx, -body.vz);
        body.facing.yaw += wrapAngle((body.goal ?? 0) - body.facing.yaw) * (1 - Math.exp(-14 * dt));
      } else if (turn) body.facing = { yaw: body.facing.yaw + turn * 1.45 * dt, rate: turn * 1.45 };
      else body.facing = stepFacing(body.facing, facingGoal(body.facing.yaw, body.vx, body.vz, x, z), speed, dt);
      body.moved = speed * dt;
      body.top = top;
      travelled += body.moved;
      mover.position.x += body.vx * dt;
      mover.position.z += body.vz * dt;
      mover.rotation.y = body.facing.yaw;
      mover.updateMatrixWorld(true);
      animator.update(pose, dt);
      mover.updateMatrixWorld(true);
      for (const [index, side] of ['L', 'R'].entries()) {
        const [hip, knee, ankle] = ['thigh', 'shin', 'foot'].map((name) => bones[name + side].getWorldPosition(new Vector3()));
        const bend = DEGREES * (Math.PI - hip.sub(knee).angleTo(ankle.sub(knee)));
        kneeRate = Math.max(kneeRate, Math.abs(bend - (knees[index] ?? bend)) / dt);
        knees[index] = bend;
      }
      let height = Infinity;
      for (const sole of soles) {
        const point = sole.bone.localToWorld(sole.at.clone());
        lowest = Math.min(lowest, point.y);
        height = Math.min(height, point.y);
        const { last } = sole;
        sole.last = point;
        // Planted: within a centimetre of the ground and neither lifting off nor landing.
        if (last && point.y < 0.01 && Math.abs(point.y - last.y) < 0.06 * dt) {
          sole.drift = (sole.drift ?? 0) + Math.hypot(point.x - last.x, point.z - last.z);
        } else if (sole.drift !== null) {
          sole.plants.push(sole.drift);
          sole.drift = null;
        }
      }
      ticks += 1;
      if (height > 0.012) floating += 1;
    }
  }
  const plants = soles.flatMap(({ plants: done, drift }) => drift === null ? done : [...done, drift]);
  const total = plants.reduce((sum, drift) => sum + drift, 0);
  return {
    plants: plants.length,
    meanMm: +(1000 * total / plants.length).toFixed(1),
    worstMm: +(1000 * Math.max(...plants)).toFixed(1),
    mmPerMetre: travelled > 0.1 ? +(1000 * total / travelled).toFixed(1) : null,
    lowestMm: +(1000 * lowest).toFixed(1),
    floatingShare: +(floating / ticks).toFixed(3),
    kneeDegPerSecond: Math.round(kneeRate),
  };
}

// Pure maths first.
for (const [forward, right] of [[0, 0], [0.4, 0], [1.7, 0.6], [2.4, 0], [3.2, 0], [-1, 0], [0, 1.5]]) {
  for (const table of [FALLBACK_MOTION, { ...FALLBACK_MOTION, WalkBack: FALLBACK_MOTION.Walk, StrafeLeft: FALLBACK_MOTION.Walk, StrafeRight: FALLBACK_MOTION.Walk, Sprint: { duration: 0.6, metresPerCycle: 3 } }]) {
    const sum = Object.values(gaitWeights(forward, right, table)).reduce((total, weight) => total + weight, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `Weights sum to ${sum} at ${forward}, ${right}`);
  }
}
assert.ok(Math.abs(advanceGait(0.9, 0.3, 1.5) - 0.1) < 1e-9);
const cover = (speed, ticks) => {
  let metres = 0;
  let velocity = [0, 0];
  for (let tick = 0; tick < ticks; tick += 1) {
    velocity = stepVelocity(...velocity, speed, 0, INDOOR_WEIGHT, DT);
    metres += velocity[0] * DT;
  }
  return metres;
};
// The studio tests rely on both of these.
assert.ok(cover(1.7, 23) > 0.51 && cover(2.65, 18) - cover(1.7, 18) > 0.16, 'The first steps have become too slow.');
let facing = { yaw: 0, rate: 0 };
for (let tick = 0; tick < 60; tick += 1) {
  const next = stepFacing(facing, 3, 1.7, DT);
  assert.ok(Math.abs(next.yaw - facing.yaw) <= 9 * DT + 1e-9 && next.yaw <= 3 + 1e-9, 'Turning is too fast or overshoots.');
  facing = next;
}
assert.ok(Math.abs(facing.yaw - 3) < 0.02);
let spring = { value: 0, speed: 0 };
for (let tick = 0; tick < 120; tick += 1) spring = stepSpring(spring, 1, 0.2, DT);
assert.ok(Math.abs(spring.value - 1) < 1e-3);
assert.equal(stepBoom(4, 1.2, 4, DT), 1.2, 'The camera may never pass a wall.');
assert.ok(stepBoom(1, 5, 5, DT) < 1.3, 'The camera must ease back out.');
assert.ok(boomLift(0.2) === 1 && boomLift(3) === 0);
assert.ok(Math.abs(headAim(3.1, 0).yaw) < 1e-6 && headAim(1.5, 2).yaw < 1.06);
// A player backed against a long wall, 0.3 m behind: the view slides along it until there is room.
const wall = (turn) => Math.min(4, 0.3 / Math.max(1e-6, Math.cos(turn)));
const aside = swingAside(wall, 0);
assert.ok(Math.abs(aside) < 1.9 && wall(aside) > 1.7, 'A blocked camera must find a clear side.');
assert.equal(Math.sign(swingAside(wall, -0.5)), -1, 'It must stay on the side it chose.');
assert.equal(swingAside(() => 4, 0.5), 0);
const clearOf = (edge) => (turn) => (Math.abs(turn) < edge ? 0.3 : 3);
assert.ok(swingAside(clearOf(0.02), 0) > 0.2, 'It must keep a margin from the wall it has just cleared.');
assert.ok(isNewCommand({ x: 0, z: 0 }, { x: 0, z: -1 }) && isNewCommand({ x: 0, z: -1 }, { x: 1, z: 0 }));
assert.ok(!isNewCommand({ x: 0, z: -1 }, { x: 0.3, z: -0.95 }), 'A thumb rolling round the pad must not turn the controls.');
let recentre = { yaw: 0, wait: 0 };
for (let tick = 0; tick < 90; tick += 1) recentre = stepRecentre(recentre, recentre.yaw, 3, 0, DT, true);
assert.ok(Math.abs(recentre.yaw) < 1e-9, 'A sidestep must not swing the view.');
for (let tick = 0; tick < 90; tick += 1) recentre = stepRecentre(recentre, recentre.yaw, 2, -2, DT, true);
assert.ok(recentre.yaw < -0.2, 'Diagonal travel should bring the view round behind.');

// A new avatar's clips may pivot on the ball, which swings the heel. The former code never turned on the spot.
const real = Boolean(process.argv[2]);
const [worst, share] = real ? [150, 20] : [40, 5];
for (const fps of [30, 60, 120]) {
  for (const [name, course] of Object.entries(courses)) {
    const label = `${name} at ${fps} fps`;
    const after = await measure(course, false, 1 / fps);
    const before = real || name === 'onTheSpot' ? undefined : await measure(course, true, 1 / fps);
    console.log(label, JSON.stringify({ before, after }));
    assert.ok(after.worstMm < worst && (after.mmPerMetre ?? 0) < share, `Planted feet slide: ${label}.`);
    assert.ok(after.lowestMm > -5, `Feet sink into the floor: ${label}.`);
    // About 18 degrees a frame at 60 fps. The clips alone reach 1000 to 2000 degrees a second.
    assert.ok(after.kneeDegPerSecond < (fps > 60 ? 1900 : 1200), `A knee snaps: ${label}.`);
  }
}
assert.ok(runShare(0.8) === 0 && runShare(1.9) === 1, 'The plaza must open with a walk.');
