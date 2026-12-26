import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, readdir } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { Box3, Raycaster, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildings, doorstep, lamps } from '../src/universe/buildings.ts';
import { AUTO, BENCH_BOX, STALL } from '../src/universe/street.ts';
import { doors, handleAt } from '../src/universe/entrance.ts';
import { makeHeightAt } from '../src/universe/ground.ts';

const root = new URL('../', import.meta.url);
const text = async (path) => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const manifest = await text('art/universe-manifest.json');
const { materials } = await text(manifest.materialsPath);
const obstacles = await text(manifest.collidersPath);
const TIERS = { high: ['Core', 'HighOnly'], low: ['Core', 'LowOnly'] };
const LIMITS = { high: 180_000, low: 60_000, draws: 60, glb: 3_500_000, download: 7_000_000 };

const bytes = await readFile(new URL(manifest.glbPath, root));
const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
assert.equal(gltf.images?.length ?? 0, 0, 'The site blocks blob: images, so textures must stay outside the GLB.');
assert.ok(bytes.length <= LIMITS.glb, 'The campus GLB exceeds its transfer budget.');

const { scene, animations } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
assert.deepEqual(animations.map(({ name }) => name), manifest.clips);
scene.updateMatrixWorld(true);

const used = new Set();
const spot = new Vector3();
const inTier = (tier, visit) => TIERS[tier].forEach((name) => scene.getObjectByName(name)?.traverse((node) => { if (node.isMesh) visit(node); }));
scene.traverse((node) => {
  if (!node.isMesh) return;
  const { position, normal, uv, color } = node.geometry.attributes;
  for (const attribute of [normal, uv, color]) assert.equal(attribute.count, position.count, `${node.name} has an incomplete vertex stream.`);
  for (const attribute of [position, normal, uv]) assert.ok(attribute.array.every(Number.isFinite), `${node.name} has an invalid vertex.`);
  assert.ok(materials[node.material.name], `Unknown finish ${node.material.name}.`);
  let tier = node.parent;
  while (tier && !Object.values(TIERS).flat().includes(tier.name)) tier = tier.parent;
  assert.ok(tier, `${node.name} belongs to no quality tier.`);
  used.add(node.material.name);
  // Bounds declared in the file drive culling. Wrong ones make whole finishes vanish at close range.
  const drawn = new Box3().setFromBufferAttribute(position);
  assert.ok(drawn.min.distanceTo(node.geometry.boundingBox.min) + drawn.max.distanceTo(node.geometry.boundingBox.max) < 0.001,
    `${node.name} declares bounds that do not match its vertices.`);
});
assert.deepEqual([...used].sort(), Object.keys(materials).sort(), 'Every finish in the table must be used.');

const tiers = {};
for (const tier of Object.keys(TIERS)) {
  let triangles = 0;
  let draws = 0;
  inTier(tier, ({ geometry }) => {
    triangles += geometry.index.count / 3;
    draws += 1;
  });
  tiers[tier] = { triangles, draws };
  assert.ok(triangles <= LIMITS[tier] && draws <= LIMITS.draws, `${tier} exceeds its budget: ${triangles} triangles in ${draws} draws.`);
}

// Low loads its own file, which must hold the same parts. If this fails, run scripts/split-campus.mjs.
const lowBytes = await readFile(new URL('art/exports/universe/campus-v2-low.glb', root));
const { scene: lowScene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(lowBytes).buffer, '');
lowScene.updateMatrixWorld(true);
const outline = (mesh) => {
  const { attributes, index } = mesh.geometry;
  const streams = [...Object.keys(attributes).sort().map((name) => attributes[name].array), index.array];
  return [mesh.name, mesh.material.name, mesh.matrixWorld.elements.join(), ...streams.map((array) => Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString('base64'))].join('|');
};
const whole = [];
const split = [];
inTier('low', (node) => whole.push(outline(node)));
lowScene.traverse((node) => { if (node.isMesh) split.push(outline(node)); });
assert.ok(split.length && split.length === whole.length && whole.every((mesh, index) => mesh === split[index]), 'campus-v2-low.glb is not the Low part of the campus.');

const dimensions = new Box3();
inTier('high', (node) => dimensions.expandByObject(node, true));
const size = dimensions.getSize(new Vector3());

// The picker and colliders use the heights in buildings.ts, so they must follow the art to within a metre.
for (const building of buildings) {
  const [width, height, depth] = building.size;
  const turned = Math.abs(Math.sin(building.facing)) > 0.5;
  const [halfX, halfZ] = (turned ? [depth, width] : [width, depth]).map((length) => length / 2);
  let top = 0;
  inTier('high', (node) => {
    // Masts, flues and aerials may rise higher, so only walls, glass and roofs count.
    if (!/Limestone|Brick|Corten|glass|concrete|^Roof/i.test(node.material.name)) return;
    const { position } = node.geometry.attributes;
    for (let index = 0; index < position.count; index += 1) {
      spot.fromBufferAttribute(position, index).applyMatrix4(node.matrixWorld);
      if (Math.abs(spot.x - building.position[0]) < halfX && Math.abs(spot.z - building.position[2]) < halfZ) top = Math.max(top, spot.y);
    }
  });
  assert.ok(Math.abs(top - height) < 1, `${building.title} is ${top.toFixed(2)} m tall but buildings.ts says ${height} m.`);
}

const anchors = [];
function checkAnchor(name, expected) {
  const node = scene.getObjectByName(name);
  assert.ok(node && !node.isMesh, `Missing or invalid ${name}`);
  assert.ok(node.getWorldPosition(new Vector3()).distanceTo(new Vector3(...expected)) < 0.001,
    `${name} must match the runtime location to 1 mm.`);
  anchors.push(name);
}

checkAnchor('Spawn_Plaza', [0, 0, 4]);
const SIGNPOST = [-6.9, 0, -3.6];
checkAnchor('Plaza_Signpost', SIGNPOST);
for (const building of buildings) {
  const door = doorstep(building, 0);
  const [x, , z] = doorstep(building, 0.324);
  checkAnchor(`${building.title}_Door`, door);
  checkAnchor(`${building.title}_Sign`, [x, 3.39, z]);
}

// The doors open about the hinges in entrance.ts, and his hand goes to the handles there. Both must be on the art.
const pull = new Vector3();
for (const { id, position: [x, , z], facing } of buildings) {
  const door = doors[id];
  const toWorld = (localX, y, localZ) => new Vector3(localX, y, localZ).applyAxisAngle(new Vector3(0, 1, 0), facing).add(new Vector3(x, 0, z));
  for (const { name, hinge } of door.leaves) {
    for (const quality of ['High', 'Low']) {
      const leaf = scene.getObjectByName(`${name}_${quality}`);
      assert.equal(leaf?.parent.name, `${quality}Only`, `${name} is missing from ${quality}.`);
      const at = leaf.getWorldPosition(new Vector3());
      assert.ok(at.setY(0).distanceTo(toWorld(hinge[0], 0, hinge[1])) < 0.002, `${name}_${quality} does not hang on its hinge.`);
      if (door.kind !== 'swing') continue;
      const handle = handleAt(door, 0);
      const grip = toWorld(handle.x, handle.y, handle.z);
      let nearest = Infinity;
      leaf.traverse((node) => {
        if (!node.isMesh) return;
        const { position } = node.geometry.attributes;
        const { index } = node.geometry;
        const corner = (order) => new Vector3().fromBufferAttribute(position, index.getX(order)).applyMatrix4(node.matrixWorld);
        for (let order = 0; order < index.count; order += 3) {
          const face = new Triangle(corner(order), corner(order + 1), corner(order + 2));
          nearest = Math.min(nearest, face.closestPointToPoint(grip, pull).distanceTo(grip));
        }
      });
      assert.ok(nearest < 0.035, `The hand would hold the air ${(nearest * 1000).toFixed(0)} mm from the handle of ${name}_${quality}.`);
    }
  }
}

// A player capsule must fit at the spawn, on every doorstep and all along each path.
const REACH = 0.35;
const stops = [[0, 4], ...buildings.flatMap((building) => {
  const [x, , z] = doorstep(building);
  return Array.from({ length: 40 }, (_, step) => [x * step / 39, z * step / 39]);
})];
for (const { name, position, half, yaw } of [...obstacles, { name: 'stall', ...STALL }, { name: 'auto', ...AUTO }, { name: 'bench', ...BENCH_BOX }, ...lamps.map(([x, z]) => ({ name: 'lamp', position: [x, 0, z], half: [0.09, 1.7, 0.09], yaw: 0 }))]) {
  for (const [x, z] of stops) {
    const [dx, dz] = [x - position[0], z - position[2]];
    const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
    const along = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
    assert.ok(across > half[0] + REACH || along > half[2] + REACH, `The ${name} at ${position} blocks ${x.toFixed(1)}, ${z.toFixed(1)}.`);
  }
}

// The game looks the ground's height up instead of casting a ray, so both must agree wherever a foot can land.
for (const tier of Object.keys(TIERS)) {
  const ground = [];
  inTier(tier, (node) => { if (materials[node.material.name].ground) ground.push(node); });
  const heightAt = makeHeightAt(ground);
  const plumb = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1);
  for (let x = -39.63; x < 40; x += 1.37) {
    for (let z = -39.71; z < 40; z += 1.31) {
      plumb.ray.origin.set(x, 0.5, z);
      const height = plumb.intersectObjects(ground, false)[0]?.point.y ?? 0;
      assert.ok(Math.abs(heightAt(x, z) - height) < 1e-6, `The ground is ${height} m at ${x.toFixed(2)}, ${z.toFixed(2)}, not ${heightAt(x, z)} (${tier}).`);
    }
  }
}

// The follow camera rides about 2.2 m up and floats over the planters, so leaves must hang clear of it.
for (const tier of Object.keys(TIERS)) {
  inTier(tier, (node) => {
    if (node.material.name !== 'Foliage') return;
    const { position } = node.geometry.attributes;
    for (let index = 0; index < position.count; index += 1) {
      spot.fromBufferAttribute(position, index).applyMatrix4(node.matrixWorld);
      const isBeyondWall = Math.max(Math.abs(spot.x), Math.abs(spot.z)) > 39.7;
      assert.ok(isBeyondWall || spot.y < 1.5 || spot.y > 2.95,
        `Leaves hang at ${spot.toArray().map((value) => value.toFixed(2))}, in the way of the follow camera (${tier}).`);
    }
  });
}

/** Share of a door sign that the signpost hides from an eye point. Plates and lettering match Signpost in the game. */
const PLATE_HEIGHTS = [3.93, 3.52, 3.11, 2.7];
function hiddenShare(building, [eyeX, eyeY, eyeZ]) {
  const [signX, , signZ] = doorstep(building, 0.328);
  const [alongX, alongZ] = [Math.cos(building.facing), -Math.sin(building.facing)];
  let hidden = 0;
  for (let column = 0; column < 17; column += 1) {
    for (let row = 0; row < 5; row += 1) {
      const offset = -1.6 + column * 0.2;
      const [x, y, z] = [signX + alongX * offset - eyeX, 2.89 + row * 0.25 - eyeY, signZ + alongZ * offset - eyeZ];
      hidden += buildings.some(({ position }, index) => {
        const length = Math.hypot(position[0], position[2]);
        const [plateX, plateZ] = [position[0] / length, position[2] / length];
        const [gapX, gapZ] = [SIGNPOST[0] - eyeX, SIGNPOST[2] - eyeZ];
        const cross = x * plateZ - z * plateX;
        const reach = (gapX * plateZ - gapZ * plateX) / cross;
        const along = (reach * x - gapX) * plateX + (reach * z - gapZ) * plateZ;
        return reach > 0 && reach < 1 && along > -0.1 && along < 1.36 && Math.abs(eyeY + reach * y - PLATE_HEIGHTS[index]) < 0.22;
      });
    }
  }
  return hidden / 85;
}

// No plate may cover a door sign for a visitor who crosses the plaza to that door, in either screen shape.
for (const building of buildings) {
  const [x, , z] = building.position;
  const [aheadX, aheadZ] = [x / Math.hypot(x, z), z / Math.hypot(x, z)];
  for (const [back, shoulder] of [[4.9, 0.5], [7.1, 0]]) {
    for (let run = -15; run <= 13; run += 0.5) {
      for (const side of [-1.5, -0.75, 0, 0.75, 1.5]) {
        const [ahead, right] = [run - back, side + shoulder];
        const share = hiddenShare(building, [aheadX * ahead - aheadZ * right, 2.2, aheadZ * ahead + aheadX * right]);
        assert.ok(share === 0, `The signpost hides ${Math.round(share * 100)}% of the ${building.title} sign, ${run} m along its path.`);
      }
    }
  }
}

// An invisible corner stops the player short, so each planter box must stay inside the wall it stands for.
const walls = [];
inTier('high', (node) => {
  if (node.material.name !== 'Granite') return;
  const { position } = node.geometry.attributes;
  for (let index = 0; index < position.count; index += 1) {
    spot.fromBufferAttribute(position, index).applyMatrix4(node.matrixWorld);
    if (spot.y < 0.5) walls.push([spot.x, spot.z]);
  }
});
for (const { name, position: [x, , z], half: [halfX, , halfZ], yaw } of obstacles) {
  if (name !== 'planter') continue;
  const near = walls.filter(([a, b]) => Math.hypot(a - x, b - z) < 5);
  for (const [sideX, sideZ] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const [dx, dz] = [halfX * sideX, halfZ * sideZ];
    const [a, b] = [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), z - dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    assert.ok(near.some(([wallX, wallZ]) => Math.hypot(wallX - a, wallZ - b) < 0.35), `A planter collider juts out at ${a.toFixed(2)}, ${b.toFixed(2)}.`);
  }
}

const maps = new Set([...used].flatMap((name) => [materials[name], materials[name].low ?? {}]
  .flatMap(({ map, normalMap, armMap, emissiveMap }) => [map, normalMap, armMap, emissiveMap])).filter(Boolean));
const folder = new URL(manifest.texturesPath, root);
const files = (await readdir(folder)).filter((name) => name.endsWith('.webp'));
assert.deepEqual(files.sort(), [...maps].map((name) => `${name}.webp`).sort(), 'The texture folder must hold exactly the maps the campus uses.');
const images = await Promise.all(files.map((name) => readFile(new URL(name, folder))));
for (const [index, image] of images.entries()) assert.equal(image.toString('ascii', 8, 12), 'WEBP', `${files[index]} is not a WebP image.`);
const textureBytes = images.reduce((total, { length }) => total + length, 0);
assert.ok(bytes.length + textureBytes <= LIMITS.download, 'The campus exceeds its total download budget.');

const measured = {
  dimensions: size.toArray().map((value) => +value.toFixed(3)), anchors, bytes: bytes.length, tiers,
  textures: files.length, textureBytes, downloadBytes: bytes.length + textureBytes, colliders: obstacles.length,
};
console.log(JSON.stringify(measured, null, 2));
// `--print` shows the figures for a new export before they are copied into the manifest.
if (!process.argv.includes('--print')) {
  for (const [key, value] of Object.entries(measured)) assert.deepEqual(manifest[key], value, `Manifest ${key} is out of date.`);
}
