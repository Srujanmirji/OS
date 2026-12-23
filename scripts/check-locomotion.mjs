// Runs the avatar's real GLB through a scripted walk in Node and measures how far
// planted soles drift over the ground. Usage: node scripts/check-locomotion.mjs [glb] [motion.json]
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { AnimationMixer, Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAnimator } from '../src/character/animator.ts';
import { findBones } from '../src/character/bones.ts';
import { boomLift, stepBoom, stepRecentre } from '../src/character/followCamera.ts';
import {
  advanceGait, facingGoal, FALLBACK_MOTION, gaitWeights, headAim, INDOOR_WEIGHT, PLAZA_WEIGHT,
  stepFacing, stepSpring, stepVelocity, turnThrottle, wrapAngle,
} from '../src/character/locomotion.ts';

const DT = 1 / 60;
const root = new URL('../', import.meta.url);
const bytes = await readFile(process.argv[2] ?? new URL('art/exports/studio/avatar-production.glb', root));
const motions = process.argv[3] ? JSON.parse(await readFile(process.argv[3], 'utf8')) : FALLBACK_MOTION;
const load = () => new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');

// Seconds, input x, input z, top speed.
const WALK = 1.7;
const PLAZA = 3.2;
const courses = {
  studio: { weight: INDOOR_WEIGHT, floor: 0.8, legs: [[0.6, 0, 0, WALK], [2.2, 0, -1, WALK], [1.6, 1, 0, WALK], [1.6, -1, 0, WALK], [1, 0, 0, WALK]] },
  plaza: { weight: PLAZA_WEIGHT, floor: 0.4, legs: [[0.6, 0, 0, PLAZA], [2.2, 0, -1, PLAZA], [1.6, 1, 0, PLAZA], [1.6, -1, 0, PLAZA], [1, 0, 0, PLAZA]] },
  steady: { weight: PLAZA_WEIGHT, floor: 1, legs: [[2, 0, -1, WALK], [2, 0, -1, PLAZA]] },
};

/** The animation code this replaced: one clip at a time, facing chasing the velocity. */
function formerAnimator(avatar, animations, body) {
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
      const walking = body.moved > 0.15 * DT;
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

async function measure({ weight, floor, legs }, former) {
  const { scene, animations } = await load();
  const mover = new Group().add(scene);
  const bones = findBones(scene);
  const body = { vx: 0, vz: 0, facing: { yaw: 0, rate: 0 }, moved: 0, top: 0 };
  scene.updateWorldMatrix(true, true);
  const soles = ['L', 'R'].flatMap((side) => [0.13, -0.05].map((ahead) => {
    const bone = bones[`foot${side}`];
    assert.ok(bone, `Missing foot ${side}`);
    const { x, z } = bone.getWorldPosition(new Vector3());
    return { bone, at: bone.worldToLocal(new Vector3(x, 0, z - ahead)), last: null, drift: null, plants: [] };
  }));
  const animator = former ? formerAnimator(scene, animations, body) : createAnimator(scene, animations, motions, !process.argv[3]);
  const pose = { clip: null, progress: 0, turn: 0, look: null, reduced: false };
  let lowest = Infinity;
  let ticks = 0;
  let floating = 0;
  let travelled = 0;
  for (const [seconds, x, z, top] of legs) {
    for (let tick = 0; tick < seconds / DT; tick += 1) {
      const slow = former ? 1 : turnThrottle(body.facing.yaw, x, z, floor);
      if (former) {
        const share = 1 - Math.exp(-14 * DT);
        body.vx += (x * top - body.vx) * share;
        body.vz += (z * top - body.vz) * share;
      } else [body.vx, body.vz] = stepVelocity(body.vx, body.vz, x * top * slow, z * top * slow, weight, DT);
      const speed = Math.hypot(body.vx, body.vz);
      if (former) {
        if (speed > 0.08) body.goal = Math.atan2(-body.vx, -body.vz);
        body.facing.yaw += wrapAngle((body.goal ?? 0) - body.facing.yaw) * (1 - Math.exp(-14 * DT));
      } else body.facing = stepFacing(body.facing, facingGoal(body.facing.yaw, body.vx, body.vz, x, z), speed, DT);
      body.moved = speed * DT;
      body.top = top;
      travelled += body.moved;
      mover.position.x += body.vx * DT;
      mover.position.z += body.vz * DT;
      mover.rotation.y = body.facing.yaw;
      mover.updateMatrixWorld(true);
      animator.update(pose, DT);
      mover.updateMatrixWorld(true);
      let height = Infinity;
      for (const sole of soles) {
        const point = sole.bone.localToWorld(sole.at.clone());
        lowest = Math.min(lowest, point.y);
        height = Math.min(height, point.y);
        const { last } = sole;
        sole.last = point;
        // Planted: within a centimetre of the ground and neither lifting off nor landing.
        if (last && point.y < 0.01 && Math.abs(point.y - last.y) < 0.001) {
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
    mmPerMetre: +(1000 * total / travelled).toFixed(1),
    lowestMm: +(1000 * lowest).toFixed(1),
    floatingShare: +(floating / ticks).toFixed(3),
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
let recentre = { yaw: 0, wait: 0 };
for (let tick = 0; tick < 90; tick += 1) recentre = stepRecentre(recentre, recentre.yaw, 3, 0, DT, true);
assert.ok(Math.abs(recentre.yaw) < 1e-9, 'A sidestep must not swing the view.');
for (let tick = 0; tick < 90; tick += 1) recentre = stepRecentre(recentre, recentre.yaw, 2, -2, DT, true);
assert.ok(recentre.yaw < -0.2, 'Diagonal travel should bring the view round behind.');

for (const [name, course] of Object.entries(courses)) {
  const after = await measure(course, false);
  console.log(name, JSON.stringify({ before: process.argv[2] ? undefined : await measure(course, true), after }));
  // Clips without the procedural heel lift may pivot on the ball, which swings the heel.
  const [mean, worst, share] = process.argv[2] ? [6, 150, 20] : [2, 40, 5];
  assert.ok(after.meanMm < mean && after.worstMm < worst && after.mmPerMetre < share, `Planted feet slide on the ${name} course.`);
  assert.ok(after.lowestMm > -5, `Feet sink into the floor on the ${name} course.`);
}
