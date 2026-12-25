import console from 'node:console';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AnimationMixer, Box3, DoubleSide, LoadingManager, Texture, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { avatarSeatOffset, RUN_STRIDE, STRIDE_LENGTH, TURN_ANGLE } from '../src/world/avatar-fit.ts';
import { anchors } from '../src/world/room.ts';
import { dressSurfaces } from '../src/world/studioMaterials.ts';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('art/studio-manifest.json', root), 'utf8')).activeAvatar;
const url = process.argv[2] ?? new URL(manifest.glbPath, root);
const bytes = await readFile(url);
// The game loads the packed copy, so it must come from this very export.
if (!process.argv[2]) {
  const folder = await mkdtemp(join(tmpdir(), 'avatar-'));
  const fresh = join(folder, 'fresh.glb');
  execFileSync(process.execPath, [fileURLToPath(new URL('scripts/pack-avatar.mjs', root)), fileURLToPath(url), fresh]);
  const isSame = (await readFile(fresh)).equals(await readFile(new URL(manifest.packedGlbPath, root)));
  await rm(folder, { recursive: true });
  assert.ok(isSame, 'The packed avatar is out of date. Run scripts/pack-avatar.mjs.');
}
const mapFolder = new URL(manifest.texturePath, root);
const maps = new Map(await Promise.all((await readdir(mapFolder)).map(async (name) => [name, await readFile(new URL(name, mapFolder))])));
const motion = JSON.parse(await readFile(new URL(manifest.motionPath, root), 'utf8'));

/** Pixel size from a WebP header: extended, lossy or lossless. */
function webpSize(data) {
  assert.equal(data.toString('latin1', 0, 4) + data.toString('latin1', 8, 12), 'RIFFWEBP');
  const kind = data.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [data.readUIntLE(24, 3) + 1, data.readUIntLE(27, 3) + 1];
  if (kind === 'VP8 ') return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
  const bits = data.readUInt32LE(21);
  return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
}

// The site's CSP blocks blob: and data: images, so every map must be a file of its own next to the GLB.
const document = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
for (const { uri } of document.images) assert.match(uri ?? 'embedded', /^avatar-v2\/[a-z-]+\.webp$/, 'A map is embedded in the GLB.');
assert.deepEqual(document.images.map(({ uri }) => uri.split('/').pop()).sort(), [...maps.keys()].sort(), 'Maps and GLB disagree.');
assert.ok(!(document.extensionsRequired ?? []).some((name) => /draco|basisu/i.test(name)), 'The CSP blocks this decoder.');

globalThis.self = globalThis; // GLTFLoader looks for the browser's global even when no image is embedded
const files = new LoadingManager();
files.addHandler(/\.webp$/, { load(path, done) {
  const [width, height] = webpSize(maps.get(path.split('/').pop()));
  done(new Texture({ width, height }));
} });
const { scene, animations } = await new GLTFLoader(files).setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
assert.deepEqual(animations.map((clip) => clip.name).sort(), Object.keys(motion).sort());
for (const name of ['Idle', 'Mouse', 'PowerOn', 'Run', 'SeatedIdle', 'SitDown', 'SitDownLeft', 'StandUp', 'StandUpLeft', 'TurnLeft', 'TurnRight', 'Typing', 'Walk']) {
  assert.ok(motion[name], 'Missing clip ' + name);
}
for (const { name, duration } of animations) assert.ok(Math.abs(duration - motion[name].duration) < 0.001, name + ' duration differs from avatar-motion.json.');
assert.ok(Math.abs(motion.Walk.metresPerCycle - STRIDE_LENGTH) < 0.0001 && Math.abs(motion.Run.metresPerCycle - RUN_STRIDE) < 0.0001, 'Update the strides in avatar-fit.ts.');
assert.ok(Math.abs(motion.TurnLeft.degreesPerCycle * Math.PI / 180 - TURN_ANGLE) < 0.0001, 'Update TURN_ANGLE in avatar-fit.ts.');

let triangles = 0;
const parts = {};
scene.traverse((mesh) => {
  if (!mesh.isMesh) return;
  assert.ok(mesh.isSkinnedMesh, mesh.name + ' is not skinned.');
  parts[mesh.material.name] = mesh;
  triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  const weights = mesh.geometry.attributes.skinWeight;
  for (let vertex = 0; vertex < weights.count; vertex++) {
    let sum = 0;
    for (let slot = 0; slot < weights.itemSize; slot++) sum += weights.getComponent(vertex, slot);
    assert.ok(Math.abs(sum - 1) < 1e-5, 'Skin weights are not normalized.');
  }
});
const draws = scene.getObjectsByProperty('isMesh', true).length;
assert.deepEqual(Object.keys(parts).sort(), ['Gear', 'Hair', 'Shirt', 'Skin', 'Trousers']);

// Finish: each part keeps its own painted colour, relief and occlusion/roughness/metal maps.
const largest = Math.max(...[...maps.values()].flatMap(webpSize));
for (const [name, mesh] of Object.entries(parts)) {
  const { map, normalMap, aoMap, roughnessMap, metalnessMap } = mesh.material;
  for (const [suffix, texture] of [['base', map], ['normal', normalMap], ['orm', roughnessMap]]) {
    assert.equal(texture?.name, `${name.toLowerCase()}-${suffix}`, `${name} lost its ${suffix} map.`);
  }
  assert.ok(aoMap && metalnessMap);
  const uv = mesh.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) > -0.001 && uv.getX(i) < 1.001 && uv.getY(i) > -0.001 && uv.getY(i) < 1.001, name + ' UVs leave the atlas.');
}
const hair = parts.Hair.material;
assert.ok(hair.alphaTest > 0.3 && !hair.transparent && hair.side === DoubleSide, 'Hair cards need a cutout seen from both sides.');
// The procedural finishes of the older room and avatar must leave the painted avatar alone.
const authored = Object.values(parts).map(({ material, geometry }) => [material, geometry]);
const restoreFinish = dressSurfaces(scene);
assert.deepEqual(Object.values(parts).map(({ material, geometry }) => [material.uuid, geometry.uuid]), authored.map(([m, g]) => [m.uuid, g.uuid]));
restoreFinish();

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
const vertex = (mesh, index) => mesh.getVertexPosition(index, new Vector3()).applyMatrix4(mesh.matrixWorld);

scene.updateMatrixWorld(true);
const height = bounds().max.y; // in the bind pose; Idle stands with softly bent knees
sample('Idle', 0);
const rest = bounds();
assert.ok(position('ball_l').z < position('foot_l').z - 0.05 && position('hand_l').x < position('hand_r').x, 'The avatar must face -Z.');
// Always clothed: only the head, open collar and hands have skin. Nothing follows a leg, hip, belly or upper-arm bone.
const { skinIndex, skinWeight } = parts.Skin.geometry.attributes;
const bare = new Set();
for (let i = 0; i < skinIndex.count; i++) {
  const slot = [0, 1, 2, 3].reduce((best, next) => (skinWeight.getComponent(i, next) > skinWeight.getComponent(i, best) ? next : best));
  bare.add(parts.Skin.skeleton.bones[skinIndex.getComponent(i, slot)].name);
}
for (const bone of bare) {
  assert.match(bone, /^(head|neck_01|spine_03|clavicle_[lr]|lowerarm_[lr]|hand_[lr]|(thumb|index|middle|ring|pinky)_0[1-4](_leaf)?_[lr])$/, 'Skin under the clothes.');
}

// Each cuff must close round its wrist: at least a ring of shirt vertices beside the hand bone.
const sleeveEnds = ['l', 'r'].map((side) => {
  const wrist = position('hand_' + side);
  let near = 0;
  for (let i = 0; i < parts.Shirt.geometry.attributes.position.count; i++) if (vertex(parts.Shirt, i).distanceTo(wrist) < 0.05) near++;
  return near;
});
assert.ok(Math.min(...sleeveEnds) > 30, `A sleeve ends before the wrist (${sleeveEnds}).`);

// Heel, ball and toe of each sole. The gait rolls over them, so each is only expected to hold still while it bears.
const soles = {};
for (const side of ['l', 'r']) {
  const under = [];
  for (let i = 0; i < parts.Gear.geometry.attributes.position.count; i++) {
    const at = vertex(parts.Gear, i);
    if (at.y < 0.004 && Math.sign(at.x) === Math.sign(position('foot_' + side).x)) under.push([i, at]);
  }
  assert.ok(under.length > 10, 'No sole under foot ' + side);
  const ball = position('ball_' + side).z;
  const nearest = (score) => under.reduce((best, item) => (score(item[1]) < score(best[1]) ? item : best))[0];
  soles[side] = [nearest((at) => -at.z), nearest((at) => Math.abs(at.z - ball)), nearest((at) => at.z)];
}
const up = new Vector3(0, 1, 0);
const contact = 0.003;
const steps = 160;
/** Metres a bearing sole slides, metres a flat foot creeps, the lowest and highest standing height, share of time planted. */
function gait(name, ground) {
  const track = { l: [], r: [] };
  let low = Infinity, high = -Infinity;
  for (let i = 0; i <= steps; i++) {
    sample(name, i / steps);
    for (const side of ['l', 'r']) track[side].push(soles[side].map((index) => ground(vertex(parts.Gear, index), i / steps)));
    if (i % 4) continue;
    const { y } = bounds().min;
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  let slide = 0, creep = 0, planted = 0;
  for (const path of Object.values(track)) {
    let start = null, flat = null;
    for (let i = 1; i <= steps; i++) {
      const height = [0, 1, 2].map((point) => Math.max(path[i][point].y, path[i - 1][point].y));
      const bearing = height.indexOf(Math.min(...height));
      if (height[bearing] < contact) {
        planted++;
        if (start?.point !== bearing) start = { point: bearing, at: path[i - 1][bearing] };
        slide = Math.max(slide, Math.hypot(path[i][bearing].x - start.at.x, path[i][bearing].z - start.at.z));
      } else start = null;
      if (height.every((y) => y < contact)) {
        flat ??= path[i - 1][1];
        creep = Math.max(creep, Math.hypot(path[i][1].x - flat.x, path[i][1].z - flat.z));
      } else flat = null;
    }
  }
  return { slide, creep, low, high, planted: planted / (2 * steps) };
}
const walk = gait('Walk', (at, p) => at.setZ(at.z - p * STRIDE_LENGTH));
const run = gait('Run', (at, p) => at.setZ(at.z - p * RUN_STRIDE));
const turns = [['TurnLeft', 1], ['TurnRight', -1]].map(([name, sign]) => gait(name, (at, p) => at.applyAxisAngle(up, sign * TURN_ANGLE * p)));

let seatMin = Infinity;
for (let i = 0; i <= 32; i++) {
  for (const name of ['SitDown', 'SitDownLeft', 'StandUp', 'StandUpLeft']) {
    sample(name, i / 32);
    const seating = name.startsWith('Sit') ? i / 32 : 1 - i / 32;
    seatMin = Math.min(seatMin, bounds().min.y + avatarSeatOffset(seating, anchors.Seat_Root[1]));
  }
}
// Fingertips in the studio. StudioCanvas leans the root towards the button by the same 0.12 and -0.13 m.
const parked = new Vector3(anchors.Seat_Root[0], avatarSeatOffset(1, anchors.Seat_Root[1]), anchors.Seat_Root[2]);
sample('PowerOn', 0.5);
const reach = position('index_04_leaf_r').add(parked).add(new Vector3(0.12, 0, -0.13)).distanceTo(new Vector3(...anchors.Power_Button));
sample('Typing', 1);
const keys = ['l', 'r'].map((side) => position('middle_04_leaf_' + side).add(parked));
sample('SeatedIdle', 0.5);
const click = position('index_04_leaf_r').add(parked);

const mm = (value) => Math.round(value * 1e4) / 10;
const textureBytes = [...maps.values()].reduce((sum, data) => sum + data.length, 0);
console.log(JSON.stringify({
  bytes: bytes.length, textureBytes, textureMaxPx: largest, triangles, draws, height, idleHeight: rest.max.y, restFloorMm: mm(rest.min.y),
  gaitMm: Object.fromEntries(Object.entries({ walk, run, turnLeft: turns[0], turnRight: turns[1] }).map(([name, { planted, ...rest_ }]) =>
    [name, { ...Object.fromEntries(Object.entries(rest_).map(([key, value]) => [key, mm(value)])), planted: Math.round(planted * 100) / 100 }])),
  seatMinMm: mm(seatMin), buttonErrorMm: mm(reach), keys: keys.map((at) => at.toArray().map(mm)), click: click.toArray().map(mm),
}, null, 2));

assert.ok(bytes.length + textureBytes <= 4_000_000 && draws <= 6 && triangles <= 45_000 && largest <= 2048);
assert.ok(rest.min.y >= -0.005 && Math.abs(height - 1.725) < 0.003 && height - rest.max.y < 0.015);
for (const [name, { creep, low, planted }] of Object.entries({ walk, run, turnLeft: turns[0], turnRight: turns[1] })) {
  assert.ok(planted > 0.2, name + ': the feet hardly touch the floor.');
  assert.ok(creep < 0.003, name + ': a flat foot creeps more than 3 mm.');
  assert.ok(low >= -0.005, name + ': a shoe clips through the floor.');
}
assert.ok(walk.slide < 0.003 && turns.every(({ slide }) => slide < 0.003), 'A bearing sole slides more than 3 mm.');
assert.ok(run.slide < 0.008, 'The running toe-off slides more than 8 mm.');
assert.ok(walk.high <= 0.005, 'He floats while walking.');
assert.ok(seatMin >= -0.005, 'A seated transition penetrates the floor.');
assert.ok(reach < 0.015, 'The fingertip misses the power button.');
assert.ok(keys[0].distanceTo(new Vector3(-0.195, 0.787, -1.372)) < 0.015 && keys[1].distanceTo(new Vector3(-0.065, 0.787, -1.372)) < 0.015, 'The hands miss the home row.');
assert.ok(click.distanceTo(new Vector3(0.245, 0.8, -1.385)) < 0.015, 'The finger misses the mouse button.');

if (!process.argv[2]) {
  assert.equal(bytes.length, manifest.bytes);
  assert.equal(textureBytes, manifest.textureBytes);
  assert.equal(largest, manifest.textureMaxPx);
  assert.equal(triangles, manifest.triangles);
  assert.equal(draws, manifest.meshDraws);
  assert.deepEqual([...manifest.clips].sort(), Object.keys(motion).sort());
  assert.ok(Math.abs(height - manifest.standingHeight) < 0.0001);
}
