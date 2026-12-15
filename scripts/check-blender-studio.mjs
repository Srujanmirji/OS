import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { AnimationMixer, Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { anchors } from '../src/world/room.ts';
import { avatarSeatOffset } from '../src/world/avatar-fit.ts';

const loader = new GLTFLoader();

async function readModel(id) {
  const file = await readFile(new URL(`../art/exports/studio/${id}.glb`, import.meta.url));
  const model = await loader.parseAsync(Uint8Array.from(file).buffer, '');
  let triangles = 0;
  let meshes = 0;
  model.scene.traverse((node) => {
    if (!node.isMesh) return;
    meshes += 1;
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
  });
  console.log(`${id}: ${file.length} bytes, ${triangles} triangles, ${meshes} meshes`);
  return model;
}

const room = await readModel('room');
for (const [name, position] of Object.entries(anchors)) {
  const node = room.scene.getObjectByName(name);
  assert.ok(node, `Missing room anchor: ${name}`);
  assert.ok(node.getWorldPosition(new Vector3()).distanceTo(new Vector3(...position)) < 1e-4, `Drifted room anchor: ${name}`);
}

const avatar = await readModel('avatar');
const { scene, animations } = avatar;
const expected = ['Idle', 'Walk', 'SitDown', 'SeatedIdle', 'PowerOn', 'StandUp'];
assert.deepEqual(animations.map(({ name }) => name).sort(), expected.sort());
assert.ok(animations.every(({ duration, tracks }) => duration > 0.5 && tracks.length >= 15));
let skinned = 0;
scene.traverse((mesh) => {
  if (!mesh.isSkinnedMesh) return;
  skinned++;
  assert.ok(mesh.skeleton.bones.length >= 15 && mesh.geometry.getAttribute('skinWeight')?.count > 0);
});
assert.ok(skinned > 0, 'Missing skinned avatar mesh.');

const mixer = new AnimationMixer(scene);
function sample(name, progress) {
  mixer.stopAllAction();
  const action = mixer.clipAction(animations.find((clip) => clip.name === name)).reset().play();
  action.paused = true;
  action.time = progress * action.getClip().duration;
  mixer.update(0);
  scene.updateMatrixWorld(true);
}

sample('Idle', 0);
const rest = new Box3().setFromObject(scene, true);
assert.ok(rest.min.y >= -0.005);
assert.ok(Math.abs(rest.max.y - 1.75) < 0.02);
for (const phase of ['SitDown', 'StandUp']) {
  for (let index = 0; index <= 12; index += 1) {
    const progress = index / 12;
    const seating = phase === 'SitDown' ? progress : 1 - progress;
    sample(phase, progress);
    const soleY = new Box3().setFromObject(scene, true).min.y + avatarSeatOffset(seating, anchors.Seat_Root[1]);
    assert.ok(soleY >= -0.005, `${phase}: floor overlap at ${progress}`);
  }
}

sample('PowerOn', 0.48);
const hand = scene.getObjectByName('HandR').getWorldPosition(new Vector3());
hand.add(new Vector3(0.12, avatarSeatOffset(1, anchors.Seat_Root[1]), -0.13));
hand.add(new Vector3(...anchors.Seat_Root).setY(0));
assert.ok(hand.distanceTo(new Vector3(...anchors.Power_Button)) < 0.045, 'Power-on wrist misses the button.');
console.log('All eight room anchors, six clips, seat arc clearance and power reach passed.');
