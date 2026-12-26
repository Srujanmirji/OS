/* global URL, process, console */
/** Steps through the seller's round and tests the exported file itself: node art/source/street/seller/check.mjs [folder] */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Box3, Line3, Vector3 } from 'three';
import { HELD, POUR, SELLER_BONES, SELLER_LOOP, SPOT, TEA, moveSeller } from '../../../../src/universe/sellerMotion.ts';

globalThis.self ??= globalThis;
const folder = process.argv[2] ?? new URL('../../../exports/universe/street/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), bytes = readFileSync(`${folder}/seller.glb`);
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
const get = (name) => { const node = scene.getObjectByName(name); assert.ok(node, `${name} is missing`); return node; };
const bones = Object.fromEntries(SELLER_BONES.map((name) => [name, get(name)])), count = (mesh) => mesh.geometry.index.count / 3;
const [near, phone, far, tumbler] = ['seller', 'seller_phone', 'seller_far', 'seller_glass'].map(get);
assert.ok(near.isSkinnedMesh && phone.isSkinnedMesh && !far.isSkinnedMesh && near.skeleton.bones.length === SELLER_BONES.length);
assert.ok(count(near) <= 11800 && count(phone) <= 3700 && count(far) <= 450, 'too many triangles');

// Each moving point, with the bone that has most of it. The seller stands at stall (0.12, 0, -0.08); these are his own metres.
for (const mesh of [near, phone]) {
const { skinIndex, skinWeight } = mesh.geometry.attributes, used = [...new Set(mesh.geometry.index.array)];
const chief = (i) => { let k = 0; for (let j = 1; j < 4; j += 1) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; return mesh.skeleton.bones[skinIndex.getComponent(i, k)].name; };
const points = used.map((i) => ({ i, bone: chief(i) })), at = new Vector3(), where = (name) => bones[name].getWorldPosition(new Vector3());
const COUNTER = new Box3(new Vector3(-9, 0, 0.315), new Vector3(9, 0.98, 0.95)), BULB = new Vector3(0.5, 1.8, 0.38), PAN = new Vector3(-0.74, 1.316, 0.5);
// The ladle stands out of the pan and the pan's handle points back and left.
const STICKS = [new Line3(PAN, new Vector3(-0.625, 1.5, 0.325)), new Line3(new Vector3(-0.83, 1.31, 0.38), new Vector3(-0.95, 1.33, 0.22))], nearest = new Vector3();
const lip = new Vector3(...HELD.spout).sub(new Vector3(...HELD.grip)), seen = { stream: 9, drift: 0, counter: 9, bulb: 9, pan: 9, ladle: 9, face: 9, arm: 9, tail: 0, grip: 0, step: 0 };
let last = null; const STEP = 1 / 30;
for (let t = 0; t <= SELLER_LOOP + 1e-6; t += STEP) {
  moveSeller(bones, t); scene.updateMatrixWorld(true); mesh.skeleton.update();
  const spout = lip.clone().applyMatrix4(bones.kettle.matrixWorld), glass = where('glass'), face = where('head').add(new Vector3(0, 0.05, 0.03)), level = glass.y + TEA.foot + TEA.full * bones.tea.scale.y;
  let [top, foot] = [null, null];
  for (const { i, bone } of points) {
    mesh.getVertexPosition(i, at); mesh.localToWorld(at);
    if (bone === 'stream') { if (!top || at.y > top.y) top = at.clone(); if (!foot || at.y < foot.y) foot = at.clone(); continue; }
    // Below the top he must stay behind the counter; over it he must stay above the top.
    if (at.y < COUNTER.max.y && COUNTER.min.z - at.z < seen.counter) { seen.counter = COUNTER.min.z - at.z; if (seen.counter < 0) seen.counter = Math.max(seen.counter, at.y - COUNTER.max.y); seen.who = `${bone} at ${t.toFixed(2)} s`; }
    if (/_r$|kettle|_l$|glass|tea|head/.test(bone)) seen.bulb = Math.min(seen.bulb, at.distanceTo(BULB) - 0.031);
    if (/kettle|arm_r|hand_r/.test(bone)) { const out = Math.hypot(at.x - PAN.x, at.z - PAN.z) - 0.138; if (at.y < PAN.y + 0.02) seen.pan = Math.min(seen.pan, out); }
    if (/kettle|arm_r|hand_r/.test(bone)) for (const stick of STICKS) seen.ladle = Math.min(seen.ladle, stick.closestPointToPoint(at, true, nearest).distanceTo(at) - 0.012);
    if (/kettle|hand|lowerarm|glass/.test(bone)) seen.face = Math.min(seen.face, at.distanceTo(face) - 0.095);
  }
  if (bones.stream.scale.x > 0.01) { // first drops and last drops too: what falls is under the spout and lands in the glass
    const out = Math.hypot(foot.x - glass.x, foot.z - glass.z); assert.ok(out < 0.03 && foot.y > glass.y && top.y < spout.y + 0.008, `tea is spilt at ${t.toFixed(2)} s: ${out}`); seen.tail = Math.max(seen.tail, out);
  }
  if (Math.round(t / STEP) % 6 === 0) { // the kettle stays out of the arm that holds it
    // How far each point is from the middle line of the arm, against how thick the arm or its sleeve is just there.
    const [shoulder, elbow, wrist] = ['upperarm_r', 'lowerarm_r', 'hand_r'].map(where), limbs = [new Line3(shoulder, elbow), new Line3(elbow, wrist)], out = (p) => Math.min(...limbs.map((limb) => limb.closestPointToPoint(p, true, nearest).distanceTo(p)));
    const arm = points.filter(({ bone }) => /arm_r/.test(bone)).map(({ i }) => mesh.localToWorld(mesh.getVertexPosition(i, new Vector3())));
    for (const { i, bone } of points) if (bone === 'kettle') { mesh.localToWorld(mesh.getVertexPosition(i, at)); const skin = arm.reduce((best, q) => (q.distanceToSquared(at) < best.distanceToSquared(at) ? q : best)), gap = out(at) - out(skin); if (gap < seen.arm) { seen.arm = gap; seen.armAt = `${t.toFixed(2)} s ${at.toArray().map((x) => x.toFixed(3))}`; } }
  }
  if (t > POUR.from + 0.17 && t < POUR.to - STEP) { // the stream really runs from the lip into the glass
    assert.ok(top && top.distanceTo(spout) < 0.008, `the stream leaves the spout at ${t.toFixed(2)} s`);
    const out = Math.hypot(foot.x - glass.x, foot.z - glass.z); seen.drift = Math.max(seen.drift, out); assert.ok(out < 0.02 && Math.abs(foot.y - level) < 0.006, `the stream misses the glass at ${t.toFixed(2)} s: ${out}, ${foot.y - level}`);
    seen.stream = Math.min(seen.stream, spout.y - level);
  }
  for (const [hand, thing] of [['hand_l', 'glass'], ['hand_r', 'kettle']]) { // his grip does not slip
    const now = where(hand).applyMatrix4(bones[thing].matrixWorld.clone().invert()); seen.rest ??= {}; seen.rest[hand] ??= now.clone(); seen.grip = Math.max(seen.grip, now.distanceTo(seen.rest[hand]));
  }
  const now = SELLER_BONES.flatMap((name) => (name === 'stream' ? [] : where(name).toArray())); if (last) seen.step = Math.max(seen.step, ...now.map((x, k) => Math.abs(x - last[k]))); last = now;
}
console.log(mesh.name);
moveSeller(bones, 5.7); scene.updateMatrixWorld(true); const put = where('glass'), miss = put.distanceTo(new Vector3(...SPOT));
const { who, armAt } = seen; delete seen.armAt; delete seen.rest; delete seen.who; console.log(Object.fromEntries(Object.entries(seen).map(([name, metres]) => [`${name}_mm`, Number((metres * 1000).toFixed(1))])), `put down ${miss} m off, nearest the counter: ${who}, the arm: ${armAt}`);
assert.ok(miss < 1e-4, 'the glass is not put down in its place'); assert.ok(tumbler.parent === bones.glass);
assert.ok(seen.counter > 0, 'something is inside the counter'); assert.ok(seen.bulb > 0.05, 'something touches the bulb'); assert.ok(seen.pan > 0.02, 'the kettle or arm touches the pan'); assert.ok(seen.arm > 0, 'the kettle cuts his arm'); assert.ok(seen.ladle > 0.02, 'the kettle or arm touches the ladle or the pan handle'); assert.ok(seen.face > 0.01, 'something touches his face');
assert.ok(seen.grip < 0.002, 'his grip slips'); assert.ok(seen.step < 0.03, 'something jumps');
}
// Asking for less motion gives one unmoving pose, and the round ends where it began.
const pose = () => SELLER_BONES.filter((name) => name !== 'stream').map((name) => [...bones[name].position.toArray(), ...bones[name].quaternion.toArray(), ...bones[name].scale.toArray()]).flat();
moveSeller(bones, 1, true); const first = pose(); moveSeller(bones, 6, true); assert.deepEqual(pose(), first);
moveSeller(bones, 0); assert.ok(bones.stream.scale.x < 0.001, 'tea falls before he pours'); const start = pose(); moveSeller(bones, SELLER_LOOP - 1e-6); pose().forEach((x, i) => assert.ok(Math.abs(Math.abs(x) - Math.abs(start[i])) < 0.001, 'the round does not close'));
console.log('The seller passes.');
