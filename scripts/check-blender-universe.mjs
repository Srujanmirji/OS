import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildings, doorstep } from '../src/universe/buildings.ts';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('art/universe-manifest.json', root), 'utf8'));
const bytes = await readFile(new URL(manifest.glbPath, root));
const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
assert.equal(gltf.images?.length ?? 0, 0, 'Campus must use the authored material palette without image textures.');
assert.equal(bytes.length, manifest.bytes);
assert.ok(bytes.length <= 1_000_000, 'The campus GLB exceeds its incremental transfer budget.');

const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
assert.deepEqual(animations.map(({ name }) => name), manifest.clips);
let triangles = 0;
let draws = 0;
scene.traverse((node) => {
  if (!node.isMesh) return;
  const { geometry } = node;
  assert.equal(geometry.attributes.position.count, geometry.attributes.normal.count);
  assert.ok(geometry.attributes.position.array.every(Number.isFinite));
  assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
  triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  draws += 1;
});
assert.equal(triangles, manifest.triangles);
assert.equal(draws, manifest.meshDraws);
const dimensions = new Box3().setFromObject(scene, true).getSize(new Vector3());
assert.ok(dimensions.distanceTo(new Vector3(...manifest.dimensions)) < 0.001);

const anchors = [];
function checkAnchor(name, expected) {
  const node = scene.getObjectByName(name);
  assert.ok(node && !node.isMesh, `Missing or invalid ${name}`);
  assert.ok(node.getWorldPosition(new Vector3()).distanceTo(new Vector3(...expected)) < 0.001,
    `${name} must match the runtime location to 1 mm.`);
  anchors.push(name);
}

checkAnchor('Spawn_Plaza', [0, 0, 4]);
checkAnchor('Plaza_Signpost', [-2.6, 0, 0]);
for (const building of buildings) {
  const door = doorstep(building, 0);
  const [x, , z] = doorstep(building, 0.324);
  checkAnchor(`${building.title}_Door`, door);
  checkAnchor(`${building.title}_Sign`, [x, 3.39, z]);
}
assert.deepEqual(anchors, manifest.anchors);
console.log(JSON.stringify({ bytes: bytes.length, triangles, draws, dimensions: dimensions.toArray(), anchors }, null, 2));
