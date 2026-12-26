// Check the chaha stall, the auto and the tea seller the way the game will load them.
// node scripts/check-street.mjs [FOLDER]      without a folder: art/exports/universe/street
import assert from 'node:assert/strict';
import console from 'node:console';
import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { moveSeller, SELLER_BONES } from '../src/universe/sellerMotion.ts';
import { AUTO, BENCH_BOX, STALL } from '../src/universe/street.ts';
import { openGlb } from './glb.mjs';

const folder = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL('../art/exports/universe/street/', import.meta.url));
const source = new URL('../src/universe/', import.meta.url);

const THINGS = { auto: AUTO, stall: STALL };
const PICTURES = { d: 2048, arm: 1024, n: 1024, low: 1024 };
/** The seller's skin and cloth need finer relief. */
const SELLER_PICTURES = { ...PICTURES, n: 2048 };
const SELLER_SHAPES = ['seller', 'seller_far', 'seller_glass', 'seller_phone'];
/**
 * Totals for the whole street, a little above what it was on 26 December 2026. With a trial build of the seller: 108,600 near, 24,660 middle
 * and 3,209 far triangles, 2.40 MB on High and 1.28 MB on Low. `far` is what a phone draws on arrival. It may draw 105,200 in all and drew
 * 104,116 with 2,819 of them here, so 1,084 are left for the seller and the bench.
 */
const LIMITS = { near: 115_000, mid: 27_000, far: 2_819 + 1_084, highBytes: 2_600_000, lowBytes: 1_400_000 };
/** Metres the outside of a thinner shape may move. It is 0.040 at most now. */
const DRIFT = 0.06;
/** Metres one height may differ, looking a step up and down too, because a slope moves far sideways for a small change in height. The far auto drops its mirrors, 0.094. */
const DRIFT_AT_HEIGHT = 0.12;
const SLICE = 0.05;
const FLOOR = 0.02;
/** Metres between what is drawn and its box in street.ts. */
const FIT = 0.08;
/** Metres before the stall's middle where its bench begins. */
const BENCH_BACK = 1.2;

function webpSize(bytes) {
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  const kind = bytes.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  if (kind === 'VP8L') return [1 + (bytes.readUInt32LE(21) & 0x3fff), 1 + ((bytes.readUInt32LE(21) >> 14) & 0x3fff)];
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

/** The corners a mesh really draws. All shapes in a file share one list of points, so its declared bounds hide a missing roof. */
function corners(mesh) {
  const { index, attributes } = mesh.geometry;
  assert.ok(index?.count > 0 && index.count % 3 === 0, `${mesh.name} draws nothing.`);
  for (const { array } of Object.values(attributes)) assert.ok(array.every(Number.isFinite), `${mesh.name} has an invalid vertex.`);
  const at = Array.from({ length: attributes.position.count }, (_, i) => mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld));
  return Array.from(index.array, (i) => at[i]);
}

/** The outline at one height. */
function slice(points, height) {
  const box = new Box3();
  for (let i = 0; i < points.length; i += 3) {
    for (let k = 0; k < 3; k += 1) {
      const [a, b] = [points[i + k], points[i + (k + 1) % 3]];
      if ((a.y < height) !== (b.y < height)) box.expandByPoint(a.clone().lerp(b, (height - a.y) / (b.y - a.y)));
    }
  }
  return box;
}

/** Compares one box with the best of a few others, side by side. */
function assertSame(near, others, axes, limit, what) {
  const found = others.filter((box) => !box.isEmpty());
  assert.ok(found.length, `${what} is missing.`);
  for (const axis of axes) {
    for (const end of ['min', 'max']) {
      const gap = Math.min(...found.map((box) => Math.abs(near[end][axis] - box[end][axis])));
      assert.ok(gap <= limit, `${what} is ${gap.toFixed(2)} m off the near shape at its ${end} ${axis}.`);
    }
  }
}

/** A thinner shape has to fill the same space as the near one, or the thing changes size as the visitor walks up. */
function checkOutline(name, near, points) {
  // Nothing below the ground is seen, so it may go.
  const above = (list) => { const box = new Box3().setFromPoints(list); box.min.y = Math.max(0, box.min.y); return box; };
  const [whole, box] = [above(near), above(points)];
  assertSame(whole, [box], ['y', 'x', 'z'], DRIFT, name);
  for (let height = SLICE; height < whole.max.y - DRIFT; height += SLICE) {
    const wanted = slice(near, height);
    const around = [height - SLICE, height, height + SLICE].map((at) => slice(points, at));
    if (!wanted.isEmpty()) assertSame(wanted, around, ['x', 'z'], DRIFT_AT_HEIGHT, `${name} at ${height.toFixed(2)} m`);
  }
}

function checkSize(name, box, { half, position }) {
  const sides = { 'min x': box.min.x + half[0], 'max x': box.max.x - half[0], 'min z': box.min.z + half[2], 'max z': box.max.z - half[2], top: box.max.y - position[1] - half[1] };
  for (const [side, gap] of Object.entries(sides)) assert.ok(Math.abs(gap) <= FIT, `${name} is ${gap.toFixed(2)} m off its box in street.ts at its ${side}.`);
}

const bytes = Object.fromEntries(await Promise.all((await readdir(folder)).map(async (file) => [file, await readFile(join(folder, file))])));
const shapes = {};
for (const file of Object.keys(bytes).filter((name) => name.endsWith('.glb'))) {
  const { gltf } = openGlb(bytes[file]);
  assert.equal((gltf.images?.length ?? 0) + (gltf.textures?.length ?? 0), 0, `${file} holds images. They become blob: URLs, which the site blocks.`);
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes[file]).buffer, '');
  // His far shape is frozen as he stands for people who asked for less motion, so his others are compared in that pose.
  if (file === 'seller.glb') moveSeller(Object.fromEntries(SELLER_BONES.map((name) => [name, scene.getObjectByName(name)])), 0, true);
  scene.updateMatrixWorld(true);
  const names = [];
  scene.traverse((node) => {
    if (!node.isMesh) return;
    assert.ok(!shapes[node.name], `Two shapes are called ${node.name}.`);
    const { normal, uv } = node.geometry.attributes;
    assert.ok(normal && (uv || node.name.endsWith('_glass')), `${node.name} lacks an attribute.`);
    shapes[node.name] = corners(node);
    names.push(node.name);
  });
  const thing = file.replace(/(-glass)?\.glb$/, '');
  if (thing === 'seller') assert.deepEqual(names.sort(), SELLER_SHAPES, `${file} holds the wrong shapes.`);
  else assert.deepEqual(names.sort(), file.endsWith('-glass.glb') ? [`${thing}_glass`] : [thing, `${thing}_far`, `${thing}_mid`], `${file} holds the wrong shapes.`);
}

const warnings = [];
const pictures = (name) => Object.keys(PICTURES).map((kind) => `${name}-${kind}.webp`);
const expected = Object.keys(THINGS).flatMap((name) => [`${name}.glb`, `${name}-glass.glb`, ...pictures(name)]);
if (bytes['seller.glb']) expected.push('seller.glb', ...pictures('seller'));
for (const file of expected) assert.ok(bytes[file], `There is no ${file}.`);
for (const [name, solid] of Object.entries(THINGS)) {
  const box = new Box3().setFromPoints(shapes[name]);
  if (name === 'stall') {
    // The bench belongs to the stall's shape but has a box of its own.
    const bench = shapes[name].filter(({ z }) => z >= BENCH_BACK);
    checkSize(name, new Box3().setFromPoints(shapes[name].filter(({ z }) => z < BENCH_BACK)), solid);
    checkSize('bench', new Box3().setFromPoints(bench).translate(new Vector3(STALL.position[0] - BENCH_BOX.position[0], 0, STALL.position[2] - BENCH_BOX.position[2])), BENCH_BOX);
  } else checkSize(name, box, solid);
  for (const label of [name, `${name}_mid`, `${name}_far`]) assert.ok(shapes[label].some(({ y }) => Math.abs(y) <= FLOOR), `${label} does not stand on the floor.`);
  if (box.min.y < -FLOOR) warnings.push(`${name} has parts ${(-box.min.y).toFixed(2)} m under the ground.`);
  assert.ok(box.expandByScalar(DRIFT).containsBox(new Box3().setFromPoints(shapes[`${name}_glass`])), `${name}_glass sticks out of the ${name}.`);
}
for (const name of Object.keys(THINGS)) for (const level of ['mid', 'far']) checkOutline(`${name}_${level}`, shapes[name], shapes[`${name}_${level}`]);
if (shapes.seller) {
  checkOutline('seller_phone', shapes.seller, shapes.seller_phone);
  const [near, far] = [shapes.seller, shapes.seller_far].map((points) => new Box3().setFromPoints(points));
  assertSame(near, [far], ['y', 'x', 'z'], DRIFT, 'seller_far');
  // He has no legs, because the counter in front of him is 0.9 m high.
  assert.ok(near.max.y > 1.4 && near.max.y < 1.9 && near.min.y >= -FLOOR && near.min.y < 0.8, `The seller reaches from ${near.min.y.toFixed(2)} to ${near.max.y.toFixed(2)} m.`);
}

// StreetLife builds names from the thing and the kind of picture, so both words must be in the code that opens this folder.
const sources = await Promise.all((await readdir(source)).filter((file) => /\.tsx?$/.test(file)).map((file) => readFile(new URL(file, source), 'utf8')));
const code = sources.filter((text) => text.includes('exports/universe/street')).join('\n');
for (const file of Object.keys(bytes)) {
  const [, thing, kind] = /^(\w+?)(?:-(\w+))?\.(?:glb|webp)$/.exec(file) ?? [];
  assert.ok(expected.includes(file), `Nothing uses ${file}.`);
  const isUsed = code.includes(file) || (code.includes(`'${thing}'`) && (!kind || kind === 'glass' || code.includes(`'${kind}'`)));
  assert.ok(isUsed, `No code in src/universe uses ${file}.`);
  if (!file.endsWith('.webp')) continue;
  const side = (thing === 'seller' ? SELLER_PICTURES : PICTURES)[kind];
  assert.deepEqual(webpSize(bytes[file]), [side, side], `${file} has the wrong size.`);
}

const triangles = (wanted) => Object.entries(shapes).reduce((sum, [name, points]) => sum + (wanted(name) ? points.length / 3 : 0), 0);
const size = (wanted) => Object.entries(bytes).reduce((sum, [file, { length }]) => sum + (file.endsWith('.glb') || wanted(file) ? length : 0), 0);
const report = {
  near: triangles((name) => !/_(mid|phone|far)$/.test(name)),
  // What a phone draws from close by, with the clear parts.
  mid: triangles((name) => /_(mid|phone|glass)$/.test(name)),
  far: triangles((name) => name.endsWith('_far')),
  highBytes: size((file) => !file.endsWith('-low.webp')),
  lowBytes: size((file) => file.endsWith('-low.webp')),
};
for (const [what, limit] of Object.entries(LIMITS)) assert.ok(report[what] <= limit, `The street's ${what} is ${report[what]}; the limit is ${limit}.`);
console.log('street', JSON.stringify({ ...report, seller: shapes.seller ? 'checked' : 'not exported yet' }), warnings.map((text) => `\nWARNING ${text}`).join(''));
