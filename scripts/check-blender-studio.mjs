import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { AnimationMixer, Box3, FrontSide, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressSurfaces } from '../src/world/studioMaterials.ts';
import { anchors, MONITOR_SIZE } from '../src/world/room.ts';
import { avatarSeatOffset } from '../src/world/avatar-fit.ts';

const { assets } = JSON.parse(await readFile(new URL('../art/studio-manifest.json', import.meta.url), 'utf8'));
const roomSpec = assets.find(({ id }) => id === 'studio-room');
const avatarSpec = assets.find(({ id }) => id === 'studio-avatar');

const loader = new GLTFLoader();

async function readModel(id, spec) {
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
  assert.equal(file.length, spec.bytes, id + ' byte count');
  assert.equal(triangles, spec.triangles, id + ' triangle count');
  assert.equal(meshes, spec.meshDraws, id + ' mesh count');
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

const room = await readModel('room', roomSpec);
checkFinish(room.scene, 'Oiled walnut');
const extent = new Box3().setFromObject(room.scene);
assert.ok(extent.getSize(new Vector3()).distanceTo(new Vector3(...roomSpec.dimensions)) < 1e-4);
assert.ok(Math.abs(extent.min.y) < 1e-4, 'Floor must be at Y=0');
assert.ok(room.scene.getObjectByName('Floor')?.geometry.hasAttribute('color'), 'Missing baked floor shading');
const cameraWall = room.scene.getObjectByName('Camera_wall');
assert.ok(cameraWall?.isMesh, 'Missing inward-facing camera wall');
assert.equal(cameraWall.material.side, FrontSide, 'The wall must not block the camera from outside');
const normals = cameraWall.geometry.getAttribute('normal');
for (let i = 0; i < normals.count; i++) {
  assert.ok(normals.getZ(i) < 0, 'Camera wall normals must face the desk');
}
const chair = room.scene.getObjectByName('Chair_details');
assert.ok(chair, 'Missing chair wheels and support');
const chairBounds = new Box3().setFromObject(chair, true);
assert.ok(Math.abs(chairBounds.min.y) < 1e-4, 'Wheels must touch the floor');
const accessories = room.scene.getObjectByName('Desk_accessories');
assert.ok(accessories, 'Missing desk equipment');
const powerButton = new Vector3(...anchors.Power_Button);
const screen = new Box3().setFromCenterAndSize(new Vector3(...anchors.Monitor_Surface), new Vector3(MONITOR_SIZE.width, MONITOR_SIZE.height, 0.006));
room.scene.updateMatrixWorld(true);
const harness = room.scene.getObjectByName('Workstation_cable_harness');
assert.ok(harness, 'Missing workstation cable routing');
assert.ok(new Box3().setFromObject(harness).max.z < -1.4, 'Desk routing crosses the accessible aisle');
const alcove = room.scene.getObjectByName('Workstation_alcove');
assert.ok(alcove, 'Missing workstation alcove');
assert.ok(new Box3().setFromObject(alcove).max.z < -2.30, 'Wall fittings intrude into the workstation');
const slats = room.scene.getObjectByName('Walnut_acoustic_slats');
assert.ok(slats?.isMesh && slats.geometry.hasAttribute('color'), 'Missing baked cove wash');
const shelf = room.scene.getObjectByName('Recessed_shelf_lights');
assert.ok(shelf, 'Missing recessed shelf lighting');
const shelfBounds = new Box3().setFromObject(shelf);
assert.ok(shelfBounds.min.x > 1.86 && shelfBounds.max.x < 2.48 && shelfBounds.max.z < -1.22,
  'Shelf lighting exceeds its cabinet footprint');
const studies = room.scene.getObjectByName('Cabinet_material_studies');
assert.ok(studies, 'Missing cabinet material studies');
const studyBounds = new Box3().setFromObject(studies);
assert.ok(studyBounds.min.x > 1.90 && studyBounds.max.x < 2.44 &&
  studyBounds.min.y > 0.07 && studyBounds.max.y < 1.72 &&
  studyBounds.min.z > -1.65 && studyBounds.max.z < -1.22, 'Display objects leave the cabinet interior');
const nearTowers = room.scene.getObjectByName('Near_towers');
const distantTowers = room.scene.getObjectByName('Distant_blue-hour_roofs');
assert.ok(nearTowers && distantTowers, 'Missing city depth layers');
assert.ok(new Box3().setFromObject(nearTowers).max.x < new Box3().setFromObject(distantTowers).min.x,
  'City layers are not separated in depth');
for (const dressing of [accessories, harness]) {
  dressing.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const { index, attributes: { position } } = mesh.geometry;
    const triangle = new Triangle();
    const nearest = new Vector3();
    const vertex = (out, i) => out.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      vertex(triangle.a, i);
      vertex(triangle.b, i + 1);
      vertex(triangle.c, i + 2);
      assert.ok(!screen.intersectsTriangle(triangle), 'Desk accessory intrudes into the monitor surface');
      triangle.closestPointToPoint(powerButton, nearest);
      assert.ok(nearest.distanceToSquared(powerButton) > 0.04 ** 2, 'Power button clearance');
    }
  });
}
const lamp = room.scene.getObjectByName('Task_lamp');
assert.ok(lamp, 'Missing task lamp');
const lampBounds = new Box3().setFromObject(lamp);
assert.ok(Math.abs(lampBounds.min.y - 0.76) < 1e-4, 'Task lamp must rest on the desk');
assert.ok(lampBounds.max.x < -0.37, 'Lamp overlaps monitor');
for (const [name, position] of Object.entries(anchors)) {
  const node = room.scene.getObjectByName(name);
  assert.ok(node, `Missing room anchor: ${name}`);
  assert.ok(node.getWorldPosition(new Vector3()).distanceTo(new Vector3(...position)) < 1e-4, `Drifted room anchor: ${name}`);
}

const avatar = await readModel('avatar', avatarSpec);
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
