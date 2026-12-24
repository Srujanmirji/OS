import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { AnimationMixer, Box3, Triangle, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressSurfaces } from '../src/world/studioMaterials.ts';
import { anchors, blocks, colliders, MONITOR_SIZE, ROOM_MIDDLE } from '../src/world/room.ts';
import { checkWalks } from './check-studio-walks.mjs';
import { avatarSeatOffset } from '../src/world/avatar-fit.ts';

const { assets } = JSON.parse(await readFile(new URL('../art/studio-manifest.json', import.meta.url), 'utf8'));
const roomSpec = assets.find(({ id }) => id === 'studio-room');
const computerSpec = assets.find(({ id }) => id === 'studio-computer');
const avatarSpec = assets.find(({ id }) => id === 'studio-avatar');

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function readModel(path, spec) {
  const file = await readFile(new URL(`../${path}`, import.meta.url));
  const model = await loader.parseAsync(Uint8Array.from(file).buffer, '');
  let triangles = 0;
  let meshes = 0;
  model.scene.traverse((node) => {
    if (!node.isMesh) return;
    meshes += 1;
    triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
  });
  console.log(`${path}: ${file.length} bytes, ${triangles} triangles, ${meshes} meshes`);
  assert.equal(file.length, spec.bytes, path + ' byte count');
  assert.equal(triangles, spec.triangles, path + ' triangle count');
  assert.equal(meshes, spec.meshDraws, path + ' mesh count');
  return model;
}

function checkFinish(root, name) {
  const target = root.getObjectsByProperty('isMesh', true).find((part) => part.material.name === name);
  assert.ok(target, 'Missing finish ' + name);
  const { geometry, material } = target;
  const restore = dressSurfaces(root);
  assert.notEqual(target.geometry, geometry);
  assert.notEqual(target.material, material);
  assert.equal(target.geometry.attributes.uv.count, geometry.attributes.position.count);
  assert.ok(target.geometry.attributes.uv.array.every(Number.isFinite));
  const textures = [target.material.map, target.material.roughnessMap, target.material.bumpMap];
  assert.equal(new Set(textures).size, 3);
  for (const texture of textures) assert.ok(texture.isDataTexture && texture.image.width <= 512);
  assert.ok(target.material.bumpScale > 0 && target.material.bumpScale < 0.001);
  const disposed = new Set();
  for (const resource of [...textures, target.geometry, target.material]) {
    resource.addEventListener('dispose', () => disposed.add(resource));
  }
  restore();
  assert.equal(disposed.size, 5);
  assert.equal(target.geometry, geometry);
  assert.equal(target.material, material);
}

const middle = new Vector3(0, 0, ROOM_MIDDLE);
const box = (from, to) => new Box3(new Vector3(...from), new Vector3(...to));

/** Names the finish of the first triangle that reaches into `space`, in room.ts coordinates. */
function intruder(scene, space, ignore = []) {
  const triangle = new Triangle();
  const bounds = new Box3();
  for (const mesh of scene.getObjectsByProperty('isMesh', true)) {
    if (ignore.includes(mesh.userData.finish) || !bounds.setFromObject(mesh).translate(middle).intersectsBox(space)) continue;
    const { index, attributes: { position } } = mesh.geometry;
    const corner = (out, i) => out.fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.matrixWorld).add(middle);
    for (let i = 0; i < index.count; i += 3) {
      corner(triangle.a, i);
      corner(triangle.b, i + 1);
      corner(triangle.c, i + 2);
      if (space.intersectsTriangle(triangle)) return mesh.userData.finish;
    }
  }
  return null;
}

function checkRoom(scene, tier) {
  scene.updateMatrixWorld(true);
  const clear = (space, message) => assert.equal(intruder(scene, space), null, `${tier}: ${message}`);
  const floor = new Box3().setFromObject(scene.getObjectsByProperty('isMesh', true).find(({ userData }) => userData.finish === 'Oak boards')).translate(middle);
  assert.ok(Math.abs(floor.max.y) < 1e-3, 'Floor must be at Y=0');
  assert.ok(floor.min.x < -3 && floor.max.x > 3 && floor.min.z < -2.5 && floor.max.z > 5.5, 'The floor must reach under every step');

  const { width, height } = MONITOR_SIZE;
  const [x, y, z] = anchors.Monitor_Surface;
  clear(box([x - width / 2, y - height / 2, z - 0.003], [x + width / 2, y + height / 2, z + 0.6]), 'something hides the screen');
  const [bx, by, bz] = anchors.Power_Button;
  clear(box([bx - 0.04, by - 0.04, bz + 0.012], [bx + 0.04, by + 0.04, bz + 0.2]), 'something stands before the power button');

  // The visitor walks up beside the chair, then slides into it from the side. So it has no arms.
  const [ax, , az] = anchors.Seat_Approach;
  const [ex, , ez] = anchors.Seat_Exit;
  const [sx, sy, sz] = anchors.Seat_Root;
  clear(box([ax - 0.25, 0.02, ez - 0.25], [ex + 0.25, 1.8, az + 0.25]), 'the approach to the chair is blocked');
  clear(box([sx - 0.6, sy + 0.05, sz - 0.2], [sx + 0.6, 1.8, sz + 0.12]), 'the way into the seat is blocked');
  assert.ok(intruder(scene, box([sx - 0.15, sy - 0.05, sz - 0.1], [sx + 0.15, sy + 0.02, sz + 0.1])), `${tier}: there is no seat under the sitter`);
  assert.ok(intruder(scene, box([sx - 0.35, -0.005, sz - 0.35], [sx + 0.35, 0.004, sz + 0.35]), ['Oak boards', 'Loom rug', 'Carpet']), `${tier}: the chair's wheels must touch the floor`);
}

const roomManifest = JSON.parse(await readFile(new URL('../art/exports/rooms/studio/manifest.json', import.meta.url), 'utf8'));
const toWorld = ([x, y, z]) => new Vector3(x, y, z).add(middle);
for (const [name, position] of Object.entries(anchors)) {
  const placed = roomManifest.anchors[name];
  assert.ok(placed, `Missing room anchor: ${name}`);
  assert.ok(toWorld(placed.position).distanceTo(new Vector3(...position)) < 1e-3, `Drifted room anchor: ${name}`);
}

// Rapier reads room.ts and Blender drew the furniture. Whatever a walking visitor can touch must be in both, at the same place.
const shell = new Set(['Floor', 'Rear wall', 'Left wall', 'Right wall', 'Front wall']);
const corners = (centre, [x, y, z], turn = 0) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) =>
  new Vector3(a * x / 2, y / 2, b * z / 2).applyAxisAngle(new Vector3(0, 1, 0), turn).add(centre));
const furniture = colliders.filter(({ name }) => !shell.has(name))
  .map(({ name, position, size, turn }) => ({ name, spots: corners(new Vector3(...position), size, turn) }));
const drawn = roomManifest.solids.map(({ half, position, turn }) => corners(toWorld(position), half.map((value) => value * 2), turn));
// A box turned by a quarter names its corners in another order, so each corner looks for its nearest.
const apart = (a, b) => Math.max(...a.map((spot) => Math.min(...b.map((other) => spot.distanceTo(other)))));
for (const { name, spots } of furniture) {
  assert.ok(drawn.some((other) => apart(spots, other) < 0.02), `Nothing is drawn where room.ts has "${name}"`);
}
for (const spots of drawn) {
  assert.ok(furniture.some(({ spots: other }) => apart(spots, other) < 0.02), `room.ts lacks the furniture with a corner at ${spots[0].toArray()}`);
}
await checkWalks();

const room = await readModel(roomSpec.glbPath, roomSpec);
checkRoom(room.scene, 'High');
checkRoom((await readModel(roomSpec.low.glbPath, roomSpec.low)).scene, 'Low');
assert.ok(new Vector3(...roomManifest.size).distanceTo(new Vector3(...roomSpec.dimensions)) < 1e-4);

const computer = await readModel(computerSpec.glbPath, computerSpec);
const pcCase = blocks.find(({ name }) => name === 'PC case');
const foot = new Vector3(pcCase.position[0], pcCase.position[1] - pcCase.size[1] / 2, pcCase.position[2]);
const partBox = (name) => {
  const part = computer.scene.getObjectByName(name);
  assert.ok(part, `The computer has no ${name}`);
  return new Box3().setFromObject(part, true).translate(foot);
};
assert.ok(partBox('Power_Button').getCenter(new Vector3()).distanceTo(new Vector3(...anchors.Power_Button)) < 0.01, 'The power button left its anchor');
const shellBox = new Box3().setFromCenterAndSize(new Vector3(...pcCase.position), new Vector3(...pcCase.size)).expandByScalar(0.005);
for (const name of ['PC_Fan_1', 'PC_Fan_2', 'PC_Fan_3', 'PC_Fan_4', 'PC_Fan_Rings', 'Power_Button']) {
  assert.ok(shellBox.containsBox(partBox(name)), `${name} leaves the computer's case`);
}

const avatar = await readModel(avatarSpec.glbPath, avatarSpec);
const { scene, animations } = avatar;
checkFinish(scene, 'Avatar black hoodie');
const expected = ['Idle', 'Walk', 'SitDown', 'SeatedIdle', 'PowerOn', 'StandUp'];
assert.deepEqual(animations.map(({ name }) => name).sort(), expected.sort());
assert.ok(animations.every(({ duration, tracks }) => duration > 0.5 && tracks.length >= 15));
let skinned = 0;
scene.traverse((mesh) => {
  if (!mesh.isSkinnedMesh) return;
  skinned++;
  const { skinWeight, skinIndex, position } = mesh.geometry.attributes;
  assert.ok(mesh.skeleton.bones.length >= 15 && position.count > 0);
  assert.equal(skinWeight.count, position.count);
  assert.equal(skinIndex.count, position.count);
  for (let vertex = 0; vertex < position.count; vertex++) {
    let total = 0;
    for (let slot = 0; slot < skinWeight.itemSize; slot++) {
      const weight = skinWeight.getComponent(vertex, slot);
      assert.ok(weight >= 0 && weight <= 1, 'Invalid avatar skin weight');
      if (weight > 0) assert.ok(skinIndex.getComponent(vertex, slot) < mesh.skeleton.bones.length);
      total += weight;
    }
    assert.ok(Math.abs(total - 1) < 1e-5, 'Avatar skin weights must sum to one');
  }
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

// Include interpolated poses halfway between baked keys and both contacts.
let maxDrift = 0;
for (let i = 0; i <= 64; i++) {
  sample('Walk', i / 64);
  const ankle = scene.getObjectByName(i < 32 ? 'FootL' : 'FootR').getWorldPosition(new Vector3());
  const expectedZ = ((i < 32 ? i : i - 32) / 64 - 0.25) * 1.25; // this older avatar's own stride
  maxDrift = Math.max(maxDrift, Math.hypot(ankle.z - expectedZ, ankle.y - 0.09));
  const sole = new Box3().setFromObject(scene, true).min.y;
  assert.ok(sole >= 0 && sole < 0.005, `Walk sole clearance at sample ${i}: ${sole}`);
}
console.log('Max support ankle drift (mm)', (maxDrift * 1000).toFixed(2));
assert.ok(maxDrift < 0.003, 'Walk contact drift exceeds 3 mm');
sample('Idle', 0);
const rest = new Box3().setFromObject(scene, true);
assert.ok(rest.min.y >= -0.005);
assert.ok(Math.abs(rest.max.y - 1.75) < 0.02);
assert.ok(Math.abs(rest.max.y - avatarSpec.standingHeight) < 1e-4);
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
