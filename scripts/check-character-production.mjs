import console from 'node:console';
import process from 'node:process';
import { URL } from 'node:url';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AnimationMixer, Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { avatarSeatOffset, RUN_STRIDE, STRIDE_LENGTH, TURN_ANGLE } from '../src/world/avatar-fit.ts';
import { anchors } from '../src/world/room.ts';
import { dressSurfaces } from '../src/world/studioMaterials.ts';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('art/studio-manifest.json', root), 'utf8')).activeAvatar;
const url = process.argv[2] ?? new URL(manifest.glbPath, root);
const bytes = await readFile(url);
const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
assert.deepEqual(animations.map((clip) => clip.name).sort(),
  ['Idle', 'Mouse', 'PowerOn', 'Run', 'SeatedIdle', 'SitDown', 'StandUp', 'TurnLeft', 'TurnRight', 'Typing', 'Walk']);
let triangles = 0;
let draws = 0;
let skinned = 0;
scene.traverse((mesh) => {
  if (!mesh.isMesh) return;
  draws++;
  triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  if (!mesh.isSkinnedMesh) return;
  skinned++;
  const weights = mesh.geometry.attributes.skinWeight;
  for (let vertex = 0; vertex < weights.count; vertex++) {
    let sum = 0;
    for (let slot = 0; slot < weights.itemSize; slot++) sum += weights.getComponent(vertex, slot);
    assert.ok(Math.abs(sum - 1) < 1e-5, 'Skin weights are not normalized.');
  }
});
assert.ok(skinned);
const hoodie = scene.getObjectsByProperty('isSkinnedMesh', true).find(
  ({ material }) => material.name === 'Hoodie | brushed charcoal cotton.001',
);
assert.ok(hoodie, 'Missing production hoodie finish.');
const originalGeometry = hoodie.geometry;
const originalMaterial = hoodie.material;
const skin = scene.getObjectsByProperty('isSkinnedMesh', true).find(
  ({ material }) => material.name === 'Warm skin | neutral study.001',
);
assert.ok(skin, 'Missing production skin finish.');
const skinGeometry = skin.geometry;
const skinMaterial = skin.material;
const skinDisposals = new Set();
const restoreFinish = dressSurfaces(scene);
try {
  assert.ok(hoodie.material.map && hoodie.material.roughnessMap && hoodie.material.bumpMap);
  assert.equal(hoodie.material.vertexColors, true, 'Keep the authored skin and garment colors.');
  assert.equal(hoodie.geometry.attributes.skinWeight.count, originalGeometry.attributes.skinWeight.count);
  assert.ok(hoodie.geometry.attributes.uv.array.every(Number.isFinite));
  assert.equal(skin.geometry, skinGeometry, 'Skin must retain its original UV atlas and weights.');
  assert.equal(skin.material.vertexColors, skinMaterial.vertexColors);
  assert.equal(skin.material.map, skinMaterial.map, 'Skin pigment must remain unchanged.');
  assert.ok(skin.material.bumpScale > 0 && skin.material.bumpScale < 0.001);
  assert.equal(new Set([skin.material.bumpMap, skin.material.roughnessMap]).size, 2);
  for (const texture of [skin.material.bumpMap, skin.material.roughnessMap]) {
    assert.ok(texture.isDataTexture && texture.image.width === 128);
    texture.addEventListener('dispose', () => skinDisposals.add(texture));
  }
} finally {
  restoreFinish();
}
assert.equal(hoodie.geometry, originalGeometry);
assert.equal(hoodie.material, originalMaterial);
assert.equal(skin.material, skinMaterial);
assert.equal(skinDisposals.size, 2);

const mixer = new AnimationMixer(scene);
function sample(name, progress) {
  mixer.stopAllAction();
  const action = mixer.clipAction(animations.find((clip) => clip.name === name)).reset().play();
  action.paused = true;
  action.time = action.getClip().duration * progress;
  mixer.update(0);
  scene.updateMatrixWorld(true);
}
const bounds = () => new Box3().setFromObject(scene, true);
const position = (name) => {
  const joint = scene.getObjectByName(name);
  assert.ok(joint, 'Missing joint ' + name);
  return joint.getWorldPosition(new Vector3());
};
sample('Idle', 0);
const rest = bounds();
const ankleRest = position('FootL');
let drift = 0;
let walkMin = Infinity;
let walkMax = -Infinity;
let seatMin = Infinity;
for (let i = 0; i <= 64; i++) {
  sample('Walk', i / 64);
  const ankle = position(i < 32 ? 'FootL' : 'FootR');
  const expectedZ = ((i < 32 ? i : i - 32) / 64 - 0.25) * STRIDE_LENGTH + ankleRest.z;
  drift = Math.max(drift, Math.hypot(ankle.z - expectedZ, ankle.y - ankleRest.y));
  const sole = bounds().min.y;
  walkMin = Math.min(walkMin, sole);
  walkMax = Math.max(walkMax, sole);
  for (const name of ['SitDown', 'StandUp']) {
    sample(name, i / 64);
    const seating = name === 'SitDown' ? i / 64 : 1 - i / 64;
    seatMin = Math.min(seatMin, bounds().min.y + avatarSeatOffset(seating, anchors.Seat_Root[1]));
  }
}
sample('PowerOn', 0.48);
const hand = position('HandR').add(new Vector3(...anchors.Seat_Root).setY(0))
  .add(new Vector3(0.12, avatarSeatOffset(1, anchors.Seat_Root[1]), -0.13));
const reach = hand.distanceTo(new Vector3(...anchors.Power_Button));
const up = new Vector3(0, 1, 0);
sample('Idle', 0);
const ankles = { L: position('FootL'), R: position('FootR') };
let runDrift = 0;
let runFloor = Infinity;
let turnDrift = 0;
let turnFloor = Infinity;
const runSupport = 0.42;
for (let i = 0; i <= 128; i++) {
  const progress = i / 128;
  sample('Run', progress);
  runFloor = Math.min(runFloor, bounds().min.y);
  for (const side of ['L', 'R']) {
    const phase = (progress + (side === 'R' ? 0.5 : 0)) % 1;
    if (phase >= runSupport - 0.015) continue;
    const expected = ankles[side].clone();
    expected.z += RUN_STRIDE * (phase - runSupport / 2);
    runDrift = Math.max(runDrift, position('Foot' + side).distanceTo(expected));
  }
  for (const [clip, sign] of [['TurnLeft', 1], ['TurnRight', -1]]) {
    sample(clip, progress);
    const movingFirst = sign > 0 ? 'L' : 'R';
    const support = progress < 0.5 ? (movingFirst === 'L' ? 'R' : 'L') : movingFirst;
    const actual = position('Foot' + support).applyAxisAngle(up, sign * TURN_ANGLE * progress);
    const expected = ankles[support].clone().applyAxisAngle(up, progress < 0.5 ? 0 : sign * TURN_ANGLE);
    turnDrift = Math.max(turnDrift, actual.distanceTo(expected));
    turnFloor = Math.min(turnFloor, bounds().min.y);
  }
}
const parkedOffset = new Vector3(anchors.Seat_Root[0], avatarSeatOffset(1, anchors.Seat_Root[1]), anchors.Seat_Root[2]);
sample('Typing', 0.5);
const keyboardWrist = position('HandL').add(parkedOffset);
sample('Mouse', 0.5);
const mouseWrist = position('HandR').add(parkedOffset);
console.log(JSON.stringify({
  bytes: bytes.length, triangles, draws, height: rest.max.y, restFloor: rest.min.y,
  supportDriftMm: drift * 1000, walkFloorMm: [walkMin, walkMax].map((y) => y * 1000),
  seatMinMm: seatMin * 1000, buttonErrorMm: reach * 1000, hand: hand.toArray(),
  runSupportDriftMm: runDrift * 1000, runFloorMm: runFloor * 1000,
  turnSupportDriftMm: turnDrift * 1000, turnFloorMm: turnFloor * 1000,
  keyboardWrist: keyboardWrist.toArray(), mouseWrist: mouseWrist.toArray(),
}, null, 2));

assert.ok(bytes.length < 4_000_000 && draws <= 20 && triangles <= 65_000);
assert.ok(rest.min.y >= -0.005 && Math.abs(rest.max.y - 1.725) < 0.003);
assert.ok(drift < 0.003, 'Walking support foot drifts more than 3 mm.');
assert.ok(walkMin >= -0.005 && walkMax <= 0.005, 'Walk sole is out of floor tolerance.');
assert.ok(seatMin >= -0.005, 'A seated transition penetrates the floor.');
assert.ok(reach < 0.045, 'The power-on reach misses the button.');
assert.ok(runDrift < 0.003 && runFloor >= -0.005, 'Running support foot slips or clips through the floor.');
assert.ok(turnDrift < 0.003 && turnFloor >= -0.005, 'The pivot foot slips or clips through the floor.');
assert.ok(keyboardWrist.distanceTo(new Vector3(-0.195, 0.805, -1.285)) < 0.02);
assert.ok(mouseWrist.distanceTo(new Vector3(0.26, 0.813, -1.289)) < 0.02);

if (!process.argv[2]) {
  assert.equal(bytes.length, manifest.bytes);
  assert.equal(triangles, manifest.triangles);
  assert.equal(draws, manifest.meshDraws);
  assert.ok(Math.abs(rest.max.y - manifest.standingHeight) < 0.0001);
}
