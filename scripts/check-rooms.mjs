// Check exported rooms the way the game will load them.
// node scripts/check-rooms.mjs [ROOM_DIR ...]      without arguments: every room in art/exports/rooms
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { Box3, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WINDOWS } from '../src/universe/interiors/windows.ts';

const exportsFolder = fileURLToPath(new URL('../art/exports/rooms/', import.meta.url));
const LIMITS = { high: { triangles: 90_000, draws: 40 }, low: { triangles: 35_000, draws: 40 } };
/** Everything one visitor fetches for one room: its GLB, its lightmap and every texture it uses, shared or not. */
const MAX_BYTES = { studio: 4_000_000, other: 2_500_000 };
const LICENCES = new Set(['CC0-1.0', 'project']);
/** Walls have thickness and windows have reveals. Views outside the glass may stand further off. */
const OUTSIDE = 0.8;
const VIEW_OUTSIDE = 30;

// The follow camera indoors, from src/universe/UniverseCanvas.tsx and followCamera.ts.
const CAMERA = { back: 3.4, shoulder: 0.62, rise: 0.8, eye: 1.42, ball: 0.24, slim: 0.2, roomy: 2.1 };
const BODY = 0.3;
const ARRIVAL_GAP = 3.4;

function webpSize(bytes) {
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  const kind = bytes.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3)];
  if (kind === 'VP8L') return [1 + (bytes.readUInt32LE(21) & 0x3fff), 1 + ((bytes.readUInt32LE(21) >> 14) & 0x3fff)];
  return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

/** Where a floor point sits in a solid's own frame. */
function within({ half, position, turn = 0 }, x, y, z, grow) {
  const [dx, dz] = [x - position[0], z - position[2]];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  return Math.abs(dx * c - dz * s) < half[0] + grow && Math.abs(dx * s + dz * c) < half[2] + grow && Math.abs(y - position[1]) < half[1] + grow;
}

/** Draws every triangle's texels, and reports how many of them two triangles share. */
function overlap(meshes, size) {
  const owner = new Int32Array(size * size);
  let id = 0;
  let covered = 0;
  let shared = 0;
  for (const { geometry } of meshes) {
    const uv = geometry.attributes.uv1;
    const { index } = geometry;
    for (let i = 0; i < index.count; i += 3) {
      id += 1;
      const p = [0, 1, 2].map((k) => [uv.getX(index.getX(i + k)) * size - 0.5, uv.getY(index.getX(i + k)) * size - 0.5]);
      const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0]);
      if (Math.abs(area) < 1e-3) continue;
      const [xs, ys] = [p.map(([x]) => x), p.map(([, y]) => y)];
      for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(size - 1, Math.max(...ys)); y += 1) {
        for (let x = Math.max(0, Math.ceil(Math.min(...xs))); x <= Math.min(size - 1, Math.max(...xs)); x += 1) {
          // Texels on a shared edge belong to both neighbours, which is fine.
          const inside = [0, 1, 2].every((k) => {
            const [a, b] = [p[k], p[(k + 1) % 3]];
            return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area > 0.02;
          });
          if (!inside) continue;
          covered += 1;
          if (owner[y * size + x]) shared += 1;
          owner[y * size + x] = id;
        }
      }
    }
  }
  return { covered: covered / size ** 2, shared: shared / Math.max(covered, 1) };
}

async function checkTier(folder, room, tier) {
  const bytes = await readFile(join(folder, `${tier}.glb`));
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  assert.equal((gltf.images?.length ?? 0) + (gltf.textures?.length ?? 0), 0, 'Embedded images become blob: URLs, which the site blocks.');
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((node) => { if (node.isMesh) meshes.push(node); });
  const triangles = meshes.reduce((sum, { geometry }) => sum + geometry.index.count / 3, 0);
  assert.ok(triangles <= LIMITS[tier].triangles, `${tier} has ${triangles} triangles; the limit is ${LIMITS[tier].triangles}.`);
  assert.ok(meshes.length <= LIMITS[tier].draws, `${tier} needs ${meshes.length} draws; the limit is ${LIMITS[tier].draws}.`);

  const [width, height, depth] = room.size;
  const points = [];
  const lit = [];
  for (const mesh of meshes) {
    const finish = room.finishes[mesh.material.name];
    assert.ok(finish, `${tier}: ${mesh.material.name} is not in the manifest.`);
    const takesLight = finish.glow === undefined && finish.opacity === undefined;
    const { position, normal, uv, uv1, color } = mesh.geometry.attributes;
    assert.ok(position && normal && uv && color, `${tier}: ${mesh.name} lacks an attribute.`);
    assert.equal(Boolean(uv1), takesLight, `${tier}: ${mesh.name} ${takesLight ? 'has no' : 'should have no'} lightmap UVs.`);
    if (takesLight) {
      lit.push(mesh);
      for (let i = 0; i < uv1.count; i += 1) {
        assert.ok(uv1.getX(i) >= 0 && uv1.getX(i) <= 1 && uv1.getY(i) >= 0 && uv1.getY(i) <= 1, `${tier}: ${mesh.name} leaves the lightmap.`);
      }
    }
    const reach = takesLight ? OUTSIDE : VIEW_OUTSIDE;
    for (let i = 0; i < position.count; i += 1) {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      assert.ok(Number.isFinite(p.x + p.y + p.z + uv.getX(i) + uv.getY(i)), `${tier}: ${mesh.name} has an invalid vertex.`);
      assert.ok(Math.abs(p.x) <= width / 2 + reach && Math.abs(p.z) <= depth / 2 + reach && p.y >= -reach && p.y <= height + reach,
        `${tier}: ${mesh.name} leaves the room at ${p.toArray().map((v) => v.toFixed(2))}.`);
      // Leaves may brush past a visitor.
      if (mesh.material.name !== 'Leaf') points.push(p);
    }
  }
  // Daylight comes in through the windows in windows.ts, so there must be glass where they are.
  const glass = new Box3();
  for (const mesh of meshes) if (/glass/i.test(mesh.material.name)) glass.expandByObject(mesh, true);
  assert.ok(WINDOWS[room.id]?.length, `${room.id} has no windows in windows.ts.`);
  for (const { from, to } of WINDOWS[room.id]) {
    for (const corner of [from, to]) {
      assert.ok(glass.distanceToPoint(new Vector3(...corner)) < 0.12, `${tier}: there is no glass at ${corner}, where windows.ts has a window.`);
    }
  }
  const light = await readFile(join(folder, `light-${tier}.webp`));
  const { lightmap } = room.tiers[tier];
  assert.deepEqual(webpSize(light), [lightmap, lightmap], `${tier}: the lightmap is not ${lightmap} px.`);
  const { covered, shared } = overlap(lit, lightmap);
  assert.ok(shared < 0.002, `${tier}: ${(shared * 100).toFixed(2)}% of the lightmap's texels belong to two faces.`);

  const maps = new Set(Object.values(room.finishes).flatMap(({ map, normalMap, armMap }) => (tier === 'high' ? [map, normalMap, armMap] : [map])).filter(Boolean));
  let textureBytes = 0;
  for (const map of maps) {
    const own = join(folder, `${map}.webp`);
    const file = existsSync(own) ? own : join(exportsFolder, 'textures', `${map}.webp`);
    assert.ok(existsSync(file), `There is no texture ${map}.`);
    assert.ok(LICENCES.has(room.licences[map]?.licence), `${map} has no approved licence.`);
    textureBytes += (await stat(file)).size;
  }
  const total = bytes.length + light.length + textureBytes;
  const limit = MAX_BYTES[room.id] ?? MAX_BYTES.other;
  assert.ok(total <= limit, `${tier} downloads ${total} bytes; the limit is ${limit}.`);
  const kb = (value) => Math.round(value / 1000);
  return { points, report: { triangles, draws: meshes.length, kB: kb(total), geometryKB: kb(bytes.length), lightKB: kb(light.length), textureKB: kb(textureBytes), atlasUsed: +covered.toFixed(2) } };
}

/** How far the camera can back away from a reader before furniture stops it. Walls are left out: it swings round those. */
function boomAt(room, [x, , z], yaw) {
  const toward = [Math.sin(yaw) * CAMERA.back + Math.cos(yaw) * CAMERA.shoulder, CAMERA.rise, Math.cos(yaw) * CAMERA.back - Math.sin(yaw) * CAMERA.shoulder];
  const reach = Math.hypot(...toward);
  const wide = room.solids.filter(({ half }) => Math.max(half[0], half[2]) >= CAMERA.slim);
  for (let along = 0; along < reach; along += 0.05) {
    const at = [x, CAMERA.eye, z].map((value, i) => value + toward[i] / reach * along);
    if (Math.abs(at[0]) > room.size[0] / 2 || Math.abs(at[2]) > room.size[2] / 2) return reach;
    if (wide.some((solid) => within(solid, ...at, CAMERA.ball))) return along;
  }
  return reach;
}

function checkLayout(room, points) {
  const warnings = [];
  const [width, height, depth] = room.size;
  const blocked = (x, z) => room.solids.some((solid) => solid.position[1] - solid.half[1] < 1.8 && within(solid, x, solid.position[1], z, BODY));
  if (room.id !== 'studio') {
    assert.ok(height > 3, 'Rooms are more than 3 m high.');
    assert.ok(!blocked(0, depth / 2 - ARRIVAL_GAP), 'Furniture stands where visitors arrive.');
    assert.ok(!blocked(0, depth / 2 - 0.5), 'Furniture stands in front of the way out.');
  }
  for (const [name, { position, yaw }] of Object.entries(room.spots)) {
    const [x, , z] = position;
    assert.ok(!blocked(x, z) && Math.abs(x) < width / 2 && Math.abs(z) < depth / 2, `Nobody can stand at ${name}.`);
    const boom = boomAt(room, position, yaw);
    assert.ok(boom >= CAMERA.roomy, `At ${name} furniture stops the camera ${boom.toFixed(1)} m behind the reader; it needs ${CAMERA.roomy} m.`);
  }
  // Every collider should be about as big as what is drawn inside it.
  for (const solid of room.solids) {
    const [c, s] = [Math.cos(solid.turn ?? 0), Math.sin(solid.turn ?? 0)];
    const reach = [0, 0, 0, 0];
    for (const { x, y, z } of points) {
      if (!within(solid, x, y, z, 0.03)) continue;
      const [dx, dz] = [x - solid.position[0], z - solid.position[2]];
      const [u, v] = [dx * c - dz * s, dx * s + dz * c];
      [u, -u, v, -v].forEach((value, side) => { reach[side] = Math.max(reach[side], value); });
    }
    const slack = Math.max(solid.half[0] - Math.min(reach[0], reach[1]), solid.half[2] - Math.min(reach[2], reach[3]));
    if (slack > 0.15) warnings.push(`The collider at ${solid.position} is ${slack.toFixed(2)} m bigger than what is drawn.`);
  }
  // And nothing drawn at body height may be open to walk through.
  const loose = points.filter(({ x, y, z }) => y > 0.35 && y < 1.7 && Math.abs(x) < width / 2 - 0.3 && Math.abs(z) < depth / 2 - 0.3
    && !room.solids.some((solid) => within(solid, x, Math.min(y, solid.position[1]), z, 0.12))); // Lamps on a table are out of reach.
  if (loose.length) warnings.push(`${loose.length} vertices at body height have no collider, such as ${loose[0].toArray().map((value) => +value.toFixed(2))}.`);
  return warnings;
}

const folders = process.argv.slice(2).map((name) => resolve(name));
if (!folders.length) {
  for (const entry of await readdir(exportsFolder)) if (existsSync(join(exportsFolder, entry, 'manifest.json'))) folders.push(join(exportsFolder, entry));
}
for (const folder of folders) {
  const room = JSON.parse(Buffer.from(await readFile(join(folder, 'manifest.json'))).toString());
  const report = {};
  let points = [];
  for (const tier of Object.keys(room.tiers)) {
    const checked = await checkTier(folder, room, tier);
    report[tier] = checked.report;
    points = tier === 'high' || !points.length ? checked.points : points;
  }
  const warnings = checkLayout(room, points);
  if (!process.env.ROOMS_DRAFT) assert.deepEqual(Object.keys(room.tiers).sort(), ['high', 'low'], `${room.id} needs both tiers.`);
  console.log(room.id, JSON.stringify(report, null, 1), warnings.length ? `\nWARNING ${warnings.join('\nWARNING ')}` : '');
}
