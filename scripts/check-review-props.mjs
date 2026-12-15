import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import console from 'node:console';
import { anchors } from '../src/world/room.ts';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const root = new URL('../', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('art/asset-manifest.json', root), 'utf8'));
const loader = new GLTFLoader();

assert.equal(manifest.units, 'm');
assert.equal(manifest.upAxis, 'Y');
for (const asset of manifest.assets) {
  const bin = await readFile(new URL(asset.glbPath, root));
  const { scene, animations } = await loader.parseAsync(Uint8Array.from(bin).buffer, '');
  const bounds = new Box3().setFromObject(scene);
  const dimensions = bounds.getSize(new Vector3()).toArray();
  assert.ok(Math.abs(bounds.min.y) < 1e-5, `${asset.id}: base must be y=0`);
  assert.equal(bin.length, asset.bytes, `${asset.id}: file size`);
  dimensions.forEach((value, axis) => {
    assert.ok(Math.abs(value - asset.dimensions[axis]) < 1e-5, `${asset.id}: axis ${axis}`);
  });
  for (const name of asset.anchors) {
    const mesh = scene.getObjectByName(name);
    assert.ok(mesh?.isMesh && anchors[name], `${asset.id}: missing separate ${name} mesh or world anchor`);
    const center = new Box3().setFromObject(mesh).getCenter(new Vector3()).add(new Vector3(...asset.placement));
    assert.ok(center.distanceTo(new Vector3(...anchors[name])) < 0.01, `${asset.id}: ${name} must align within 1 cm`);
  }
  assert.deepEqual(animations.map(({ name }) => name), asset.clips, `${asset.id}: clips`);

  let triangles = 0;
  let draws = 0;
  scene.traverse((node) => {
    if (!node.isMesh) return;
    const repetitions = node.isInstancedMesh ? node.count : 1;
    triangles += repetitions * (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3;
    draws += 1;
  });
  assert.equal(triangles, asset.triangles, `${asset.id}: triangles`);
  assert.equal(draws, asset.meshDraws, `${asset.id}: draws`);
  console.log(`${asset.id}: ${bin.length} bytes, ${triangles} triangles, ${draws} meshes`);
}
