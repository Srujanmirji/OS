// Runs the avatar's real GLB through a scripted walk in Node and measures how far
// planted soles drift over the ground and how fast the knees fold. Usage: node scripts/check-locomotion.mjs [glb] [motion.json]
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { AnimationMixer, Group, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAnimator } from '../src/character/animator.ts';
import { findBones } from '../src/character/bones.ts';
import { boomLift, stepBoom, stepRecentre, swingAside } from '../src/character/followCamera.ts';
import {
  advanceGait, facingGoal, gaitWeights, headAim, blendedStride, INDOOR_WEIGHT, PLAZA_SPEED, PLAZA_WEIGHT, RUN_SPEED, runShare, SPRINT_SPEED, STROLL_SPEED, WALK_SPEED,
  stepFacing, stepSpring, stepVelocity, turnThrottle, isNewCommand,
} from '../src/character/locomotion.ts';

const DT = 1 / 60;
const root = new URL('../', import.meta.url);
const bytes = await readFile(process.argv[2] ?? new URL('art/exports/studio/avatar-v2-packed.glb', root));
const motions = JSON.parse(await readFile(process.argv[3] ?? new URL('art/exports/studio/avatar-motion.json', root), 'utf8'));
// GLTFLoader looks for a browser global as soon as a GLB carries textures. They still fail to load, harmlessly.
globalThis.self ??= globalThis;
const load = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');

// Seconds, input x, input z, top speed.
const courses = {
  studio: { weight: INDOOR_WEIGHT, floor: 0.8, legs: [[0.6, 0, 0, WALK_SPEED], [2.2, 0, -1, WALK_SPEED], [1.6, 1, 0, WALK_SPEED], [1.6, -1, 0, WALK_SPEED], [1, 0, 0, WALK_SPEED]] },
  plaza: { weight: PLAZA_WEIGHT, floor: 0.4, legs: [[0.6, 0, 0, PLAZA_SPEED], [2.2, 0, -1, PLAZA_SPEED], [1.6, 1, 0, PLAZA_SPEED], [1.6, -1, 0, PLAZA_SPEED], [1, 0, 0, PLAZA_SPEED]] },
  onTheSpot: { weight: INDOOR_WEIGHT, floor: 1, legs: [[0.6, 0, 0, WALK_SPEED], [2.4, 0, 0, WALK_SPEED, 1], [2.4, 0, 0, WALK_SPEED, -1], [1, 0, 0, WALK_SPEED]] },
  steady: { weight: PLAZA_WEIGHT, floor: 1, legs: [[2, 0, -1, STROLL_SPEED], [2, 0, -1, WALK_SPEED], [2, 0, -1, RUN_SPEED]] },
  sprint: { weight: PLAZA_WEIGHT, floor: 0.4, legs: [[0.6, 0, 0, PLAZA_SPEED], [1.2, 0, -1, STROLL_SPEED], [1.2, 0, -1, PLAZA_SPEED], [2.4, 0, -1, SPRINT_SPEED], [1.4, 1, 0, SPRINT_SPEED], [1.4, -1, 0, SPRINT_SPEED], [1.2, -1, 0, PLAZA_SPEED], [1.2, -1, 0, STROLL_SPEED], [1, 0, 0, PLAZA_SPEED]] },
  steadySprint: { weight: PLAZA_WEIGHT, floor: 1, legs: [[4, 0, -1, SPRINT_SPEED]] },
};

const DEGREES = 180 / Math.PI;

/** Points on the real shoe soles: heel and ball ride the foot bone, the tip rides the toe bone. */
function findSoles(scene) {
  const shoes = scene.getObjectsByProperty('isSkinnedMesh', true).find(({ material }) => material.name === 'Gear');
  assert.ok(shoes, 'The shoes are part of the Gear mesh.');
  const { position, skinIndex, skinWeight } = shoes.geometry.attributes;
  const under = { foot_l: [], ball_l: [], foot_r: [], ball_r: [] };
  for (let i = 0; i < position.count; i += 1) {
    const at = shoes.getVertexPosition(i, new Vector3()).applyMatrix4(shoes.matrixWorld);
    const slot = [0, 1, 2, 3].reduce((best, next) => (skinWeight.getComponent(i, next) > skinWeight.getComponent(i, best) ? next : best));
    const { name } = shoes.skeleton.bones[skinIndex.getComponent(i, slot)];
    if (at.y < 0.004 && under[name]) under[name].push(at);
  }
  const point = (name, better) => {
    const bone = scene.getObjectByName(name);
    assert.ok(under[name].length, `No sole under ${name}`);
    const at = bone.worldToLocal(under[name].reduce((best, next) => (better(next, best) ? next : best)).clone());
    return { bone, at, last: null, drift: null, plants: [] };
  };
  return ['l', 'r'].flatMap((side) => [
    point(`foot_${side}`, (next, best) => next.z > best.z),
    point(`ball_${side}`, (next, best) => next.z > best.z),
    point(`ball_${side}`, (next, best) => next.z < best.z),
  ]);
}

async function measure({ weight, floor, legs }, dt) {
  const { scene, animations } = await load();
  const mover = new Group().add(scene);
  const bones = findBones(scene);
  const body = { vx: 0, vz: 0, facing: { yaw: 0, rate: 0 }, };
  scene.updateWorldMatrix(true, true);
  assert.ok(bones.thighL.getWorldPosition(new Vector3()).x < bones.thighR.getWorldPosition(new Vector3()).x, 'The avatar must face -Z, like the studio one.');
  const soles = findSoles(scene);
  const animator = createAnimator(scene, animations, motions);
  const pose = { clip: null, progress: 0, turn: 0, look: null, reduced: false };
  let lowest = Infinity;
  let ticks = 0;
  let floating = 0;
  let travelled = 0;
  let kneeRate = 0;
  const footfalls = [];
  let elapsed = 0;
  const knees = [];
  for (const [seconds, x, z, top, turn = 0] of legs) {
    pose.turn = turn;
    for (let tick = 0; tick < seconds / dt; tick += 1) {
      const slow = turnThrottle(body.facing.yaw, x, z, floor);
      [body.vx, body.vz] = stepVelocity(body.vx, body.vz, x * top * slow, z * top * slow, weight, dt);
      const speed = Math.hypot(body.vx, body.vz);
      if (turn) body.facing = { yaw: body.facing.yaw + turn * 1.45 * dt, rate: turn * 1.45 };
      else body.facing = stepFacing(body.facing, facingGoal(body.facing.yaw, body.vx, body.vz, x, z), speed, dt);
      travelled += speed * dt;
      mover.position.x += body.vx * dt;
      mover.position.z += body.vz * dt;
      mover.rotation.y = body.facing.yaw;
      mover.updateMatrixWorld(true);
      animator.update(pose, dt);
      elapsed += dt;
      if (animator.footfall() !== null) footfalls.push(elapsed);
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
    footfalls: footfalls.length,
    quickestStep: +Math.min(...footfalls.slice(1).map((at, index) => at - footfalls[index])).toFixed(3),
    travelled: +travelled.toFixed(2),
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
  const sum = Object.values(gaitWeights(forward, right, motions)).reduce((total, weight) => total + weight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `Weights sum to ${sum} at ${forward}, ${right}`);
}
// Steps a minute, against what the blended clips were captured at.
for (const speed of [STROLL_SPEED, WALK_SPEED, RUN_SPEED, PLAZA_SPEED, SPRINT_SPEED]) {
  const weights = gaitWeights(speed, 0, motions);
  const perMinute = 120 * speed / blendedStride(weights, motions);
  const authored = Object.entries(weights).reduce((sum, [name, weight]) => sum + weight * 120 / motions[name].duration, 0);
  console.log(`${speed} m/s: ${Math.round(perMinute)} steps a minute, ${(perMinute / authored).toFixed(2)} of the captured pace`);
  assert.ok(perMinute / authored > 0.85 && perMinute / authored < 1.25, `The legs do not suit ${speed} m/s.`);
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
assert.ok(cover(WALK_SPEED, 23) > 0.51 && cover(RUN_SPEED, 18) - cover(WALK_SPEED, 18) > 0.16, 'The first steps have become too slow.');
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
let boom = 5;
for (let tick = 0; tick < 24; tick += 1) boom = stepBoom(boom, 5, 5, DT, 2.6);
assert.ok(boom - stepBoom(boom, 2.6, 2.6, DT) < 0.1, 'A wall he walks behind must not snap the camera in.');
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

// The arms: a door handle, a glass, and the clip he sits down with.
async function stand(turn = 0) {
  const { scene, animations } = await load();
  const mover = new Group().add(scene);
  mover.rotation.y = turn;
  mover.updateMatrixWorld(true);
  const animator = createAnimator(scene, animations, motions);
  const joints = [];
  scene.traverse((node) => { if (node.isBone) joints.push(node); });
  return {
    scene, animations, joints,
    play(pose, frames = 1) {
      for (let frame = 0; frame < frames; frame += 1) animator.update({ clip: null, progress: 0, turn: 0, look: null, reduced: false, ...pose }, DT);
      mover.updateMatrixWorld(true);
    },
    at: (name) => scene.getObjectByName(name).getWorldPosition(new Vector3()),
  };
}
/** The largest difference between any joint of two bodies, in turn or in place. A quaternion and its negative are the same turn. */
const apart = (one, two) => Math.max(...one.joints.map(({ quaternion, position }, index) => {
  const { quaternion: other, position: place } = two.joints[index];
  const sign = Math.sign(quaternion.dot(other));
  return Math.max(position.distanceTo(place), ...['x', 'y', 'z', 'w'].map((part) => Math.abs(quaternion[part] - sign * other[part])));
}));

const handle = await stand(0.4);
// Recorded before the glass was added. The door must feel the same.
for (const [hand, x, y, z, wrist, fingertip] of [
  ['R', 0.1, 1.05, -0.62, [0.13681, 1.04999, -0.53698], [0.07362, 0.99803, -0.58594]],
  ['L', -0.45, 1.02, -0.5, [-0.39588, 1.06658, -0.34947], [-0.37297, 1.03006, -0.42918]],
]) {
  for (let frame = 0; frame <= 40; frame += 1) handle.play({ grip: { hand, x, y, z, amount: Math.min(1, frame / 30) } });
  const side = hand.toLowerCase();
  assert.ok(handle.at(`hand_${side}`).distanceTo(new Vector3(...wrist)) < 1e-4, 'The hand no longer meets a door handle as it did.');
  assert.ok(handle.at(`index_04_leaf_${side}`).distanceTo(new Vector3(...fingertip)) < 1e-4, 'The fingers no longer close on a door handle as they did.');
}

for (const clip of ['SitDown', 'SitDownLeft']) {
  // Held on one frame, forwards, backwards and out of order, against the clip played by itself.
  const [sitter, plain] = [await stand(), await stand()];
  const mixer = new AnimationMixer(plain.scene);
  const action = mixer.clipAction(plain.animations.find(({ name }) => name === clip)).play();
  sitter.play({ clip }, 20);
  for (const progress of [0, 0.25, 0.5, 0.75, 1, 1, 0.75, 0.5, 0.25, 0, 1, 0.3]) {
    sitter.play({ clip, progress }, 3);
    action.paused = true;
    action.time = progress * action.getClip().duration;
    mixer.update(0);
    assert.ok(apart(sitter, plain) < 1e-4, `${clip} does not hold at ${progress}.`);
  }
}

for (const [hand, mirror, reduced] of [['R', 1, false], ['L', -1, false], ['R', 1, true]]) {
  const [drinker, plain] = [await stand(0.4), await stand(0.4)];
  const pose = { clip: 'SitDownLeft', progress: 1, reduced };
  const side = hand.toLowerCase();
  // On the table, over the lap and at the mouth, in his own space. The clip sits him 0.49 m over the floor.
  for (const [right, up, back, tilt] of [[0.4, 1.19, -0.26, 0], [0.1, 1.25, -0.36, 0], [0, 1.6, -0.27, 0.6]]) {
    const turned = (x, y, z) => new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), 0.4);
    const glass = turned(right * mirror, up, back);
    const axis = turned(0, Math.cos(tilt), Math.sin(tilt));
    const { x, y, z } = glass;
    drinker.play({ ...pose, glass: { hand, x, y, z, tilt, amount: 1 } }, 200);
    const ahead = drinker.at(`middle_01_${side}`).sub(drinker.at(`hand_${side}`)).normalize();
    assert.ok(Math.abs(ahead.dot(axis)) < 1e-3, `The ${hand} hand does not turn with the glass.`);
    for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      const from = drinker.at(`${digit}_03_${side}`).sub(glass);
      const beside = from.addScaledVector(axis, -from.dot(axis)).length();
      assert.ok(beside > 0.027 && beside < 0.05, `The ${hand} ${digit} is ${Math.round(beside * 1000)} mm from the middle of the glass.`);
    }
    const bend = DEGREES * ahead.angleTo(drinker.at(`hand_${side}`).sub(drinker.at(`lowerarm_${side}`)));
    assert.ok(bend < 60, `The ${hand} wrist bends ${Math.round(bend)} degrees.`);
  }
  drinker.play({ ...pose, glass: { hand, x: 0, y: 1.2, z: -0.4, tilt: 0, amount: 0.5 } }, 200);
  assert.ok(apart(drinker, plain) > 0.01);
  // A glass at rest on `amount` 0, or none at all, leaves nothing behind.
  for (const glass of [{ hand, x: 0, y: 1.2, z: -0.4, tilt: 0, amount: 0 }, null]) {
    drinker.play({ ...pose, glass });
    plain.play(pose, 30);
    assert.ok(apart(drinker, plain) < 1e-6, 'An arm keeps some of its bend after letting go of the glass.');
  }
}
console.log('Door grip, glass and sitting clips hold.');

for (const fps of [30, 60, 120]) {
  for (const [name, course] of Object.entries(courses)) {
    const label = `${name} at ${fps} fps`;
    const after = await measure(course, 1 / fps);
    console.log(label, JSON.stringify(after));
    assert.ok(after.worstMm < 35 && (after.mmPerMetre ?? 0) < 12, `Planted feet slide: ${label}.`);
    // Nothing starts or stops in these two, so the feet must hold still.
    if (name === 'steady' || name === 'onTheSpot') assert.ok(after.worstMm < 4, `Planted feet creep: ${label}.`);
    // A steady walk or run puts a foot down at the pace of the clip, whatever the frame rate.
    if (after.footfalls) assert.ok(after.quickestStep >= 0.2, `Footsteps stutter: ${label}.`);
    if (name === 'steady' || name === 'steadySprint') assert.ok(Math.abs(after.footfalls - (name === 'steady' ? 14 : 11)) <= 1, `Footsteps are missed: ${label}.`);
    assert.ok(after.lowestMm > -3, `Feet sink into the floor: ${label}.`);
    // About 18 degrees a frame at 60 fps. The clips alone reach 1000 to 2000 degrees a second.
    assert.ok(after.kneeDegPerSecond < (fps > 60 ? 1900 : 1200), `A knee snaps: ${label}.`);
  }
}
assert.ok(runShare(0.8) === 0 && runShare(1.9) === 1, 'The plaza must open with a walk.');
