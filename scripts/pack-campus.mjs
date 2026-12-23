// Compress the campus GLB that campus-v2/campus.py exports, then check the result as the game will load it.
// node scripts/pack-campus.mjs [input.glb] [output.glb]
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const root = new URL('../', import.meta.url);
const path = (relative) => fileURLToPath(new URL(relative, root));
const [input = path('art/exports/universe/campus-raw.glb'), output = path('art/exports/universe/campus-v2.glb')] = process.argv.slice(2);
const LIMITS = { High: { triangles: 180_000, draws: 60 }, Low: { triangles: 60_000, draws: 60 }, bytes: 7_000_000 };
const TIERS = { High: ['Core', 'HighOnly'], Low: ['Core', 'LowOnly'] };

await MeshoptEncoder.ready;
const source = await readFile(input);
assert.equal(source.toString('ascii', 0, 4), 'glTF', `${input} is not a GLB.`);
const jsonLength = source.readUInt32LE(12);
const gltf = JSON.parse(source.subarray(20, 20 + jsonLength).toString());
const binary = source.subarray(28 + jsonLength);

const read = (accessor) => {
  const view = gltf.bufferViews[accessor.bufferView];
  return Uint8Array.from(binary.subarray(view.byteOffset, view.byteOffset + view.byteLength));
};
const chunks = [];
let length = 0;
let fallback = 0;
function store(bytes, target, count, stride, mode, filter) {
  const packed = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
  const padding = (4 - (length % 4)) % 4;
  chunks.push(Buffer.alloc(padding), Buffer.from(packed));
  length += padding;
  const extension = { buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: stride, count, mode, ...(filter && { filter }) };
  length += packed.length;
  const view = {
    buffer: 1, byteOffset: fallback, byteLength: bytes.length, target,
    ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), extensions: { EXT_meshopt_compression: extension },
  };
  fallback += bytes.length + ((4 - (bytes.length % 4)) % 4);
  return view;
}

const views = [];
for (const { primitives: [primitive] } of gltf.meshes) {
  const indexAccessor = gltf.accessors[primitive.indices];
  const indices = new Uint32Array(read(indexAccessor).buffer);
  const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true);
  for (const id of Object.values(primitive.attributes)) {
    const accessor = gltf.accessors[id];
    const bytes = read(accessor);
    const stride = bytes.length / accessor.count;
    const sorted = new Uint8Array(unique * stride);
    remap.forEach((to, from) => { if (to < unique) sorted.set(bytes.subarray(from * stride, (from + 1) * stride), to * stride); });
    // Sharing one exponent per axis turns metre-scaled UVs into small integers that compress well.
    const isUv = id === primitive.attributes.TEXCOORD_0;
    const stream = isUv ? MeshoptEncoder.encodeFilterExp(new Float32Array(sorted.buffer), unique, stride, 17, 'SharedComponent') : sorted;
    views.push(store(stream, 34962, unique, stride, 'ATTRIBUTES', isUv && 'EXPONENTIAL'));
    accessor.bufferView = views.length - 1;
    accessor.count = unique;
  }
  const small = unique < 65_536;
  const sized = small ? Uint16Array.from(indices) : indices;
  views.push(store(new Uint8Array(sized.buffer), 34963, indices.length, sized.BYTES_PER_ELEMENT, 'TRIANGLES'));
  indexAccessor.bufferView = views.length - 1;
  indexAccessor.componentType = small ? 5123 : 5125;
}
gltf.bufferViews = views;
gltf.buffers = [{ byteLength: length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }];
gltf.extensionsUsed = gltf.extensionsRequired = ['KHR_mesh_quantization', 'EXT_meshopt_compression'];

const pad = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);
const head = (size, kind) => { const header = Buffer.alloc(8); header.writeUInt32LE(size, 0); header.writeUInt32LE(kind, 4); return header; };
const text = pad(Buffer.from(JSON.stringify(gltf)), ' ');
const body = pad(Buffer.concat(chunks), 0);
const header = Buffer.alloc(12);
header.write('glTF', 0, 'ascii');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + text.length + body.length, 8);
const packed = Buffer.concat([header, head(text.length, 0x4e4f534a), text, head(body.length, 0x004e4942), body]);

// Load it back with the game's own loader before writing anything.
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(packed).buffer, '');
const known = new Set(Object.keys(JSON.parse(await readFile(path('art/source/blender/campus-v2/materials.json'), 'utf8')).materials));
assert.equal(gltf.images?.length ?? 0, 0, 'Textures are attached in code; the GLB must not embed images.');
const report = {};
for (const [quality, tiers] of Object.entries(TIERS)) {
  let triangles = 0;
  let draws = 0;
  for (const tier of tiers) {
    scene.getObjectByName(tier)?.traverse((node) => {
      if (!node.isMesh) return;
      const { position, normal, uv, color } = node.geometry.attributes;
      assert.ok(position && normal && uv && color, `${node.name} lacks a position, normal, uv or color attribute.`);
      assert.ok(uv.array.every(Number.isFinite), `${node.name} has an invalid UV.`);
      assert.ok(known.has(node.material.name), `Unknown finish ${node.material.name}.`);
      triangles += node.geometry.index.count / 3;
      draws += 1;
    });
  }
  report[quality] = { triangles, draws };
  assert.ok(triangles <= LIMITS[quality].triangles, `${quality} draws ${triangles} triangles; the limit is ${LIMITS[quality].triangles}.`);
  assert.ok(draws <= LIMITS[quality].draws, `${quality} needs ${draws} draws; the limit is ${LIMITS[quality].draws}.`);
}
const folder = path('art/exports/universe/textures/');
const sizes = await Promise.all((await readdir(folder)).filter((name) => name.endsWith('.webp')).map((name) => stat(folder + name)));
const textures = sizes.reduce((total, { size }) => total + size, 0);
const stored = gltf.accessors.filter(({ type }) => type === 'SCALAR').reduce((total, { count }) => total + count / 3, 0);
assert.ok(packed.length + textures <= LIMITS.bytes, `The campus downloads ${packed.length + textures} bytes; the limit is ${LIMITS.bytes}.`);
await writeFile(output, packed);
console.log(JSON.stringify({
  output, rawBytes: source.length, bytes: packed.length, bytesPerStoredTriangle: +((packed.length - text.length) / stored).toFixed(2),
  textureBytes: textures, downloadBytes: packed.length + textures, ...report,
}, null, 2));
