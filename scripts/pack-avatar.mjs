// Compress the avatar the game loads. Blender's export stays as it is, for the checks and for later edits.
// node scripts/pack-avatar.mjs [input.glb] [output.glb]
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer';
import { openGlb, sealGlb } from './glb.mjs';

const root = new URL('../art/exports/studio/', import.meta.url);
const [input = new URL('avatar-v2.glb', root), output = new URL('avatar-v2-packed.glb', root)] = process.argv.slice(2);
/** Bits kept: 1.7 m over 2^16 steps for positions, and well under a tenth of a degree for normals and turns. */
const BITS = { position: 17, normal: 10, turn: 14 };

await MeshoptEncoder.ready;
const { gltf, binary } = openGlb(await readFile(input));
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const TYPES = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5126: Float32Array };

/** An accessor's numbers without the padding Blender puts between them. */
function read({ bufferView, byteOffset = 0, componentType, type, count }) {
  const view = gltf.bufferViews[bufferView];
  const Numbers = TYPES[componentType];
  const width = WIDTH[type];
  const stride = view.byteStride ?? width * Numbers.BYTES_PER_ELEMENT;
  const numbers = new Numbers(count * width);
  const bytes = new Uint8Array(numbers.buffer);
  for (let i = 0; i < count; i += 1) {
    const from = (view.byteOffset ?? 0) + byteOffset + i * stride;
    bytes.set(binary.subarray(from, from + bytes.length / count), i * bytes.length / count);
  }
  return numbers;
}

const chunks = [];
const views = [];
let length = 0;
let fallback = 0;
function store(source, count, mode, { filter, target } = {}) {
  const bytes = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
  const stride = bytes.length / count;
  const packed = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
  const padding = (4 - (length % 4)) % 4;
  chunks.push(Buffer.alloc(padding), Buffer.from(packed));
  length += padding;
  views.push({
    buffer: 1, byteOffset: fallback, byteLength: bytes.length, ...(target && { target }), ...(target === 34962 && { byteStride: stride }),
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: stride, count, mode, ...(filter && { filter }) } },
  });
  length += packed.length;
  fallback += bytes.length + ((4 - (bytes.length % 4)) % 4);
  return views.length - 1;
}

/** Whole steps as fractions of one, with `extra` further places for each entry. */
const spread = (numbers, width, extra = 0) => {
  const count = numbers.length / width;
  const into = new Float32Array(count * (width + extra));
  for (let i = 0; i < count; i += 1) for (let axis = 0; axis < width; axis += 1) into[i * (width + extra) + axis] = Math.max(-1, numbers[i * width + axis] / 32767);
  return into;
};
/** Four-byte steps, which the codec needs. */
const padded = (numbers, width) => {
  const wide = Math.ceil(width * numbers.BYTES_PER_ELEMENT / 4) * 4 / numbers.BYTES_PER_ELEMENT;
  if (wide === width) return numbers;
  const into = new numbers.constructor(numbers.length / width * wide);
  for (let i = 0; i < numbers.length; i += 1) into[Math.floor(i / width) * wide + i % width] = numbers[i];
  return into;
};

const sources = gltf.accessors.map(read);
for (const { primitives: [primitive] } of gltf.meshes) {
  const [remap, unique] = MeshoptEncoder.reorderMesh(Uint32Array.from(sources[primitive.indices]), true, true);
  const indices = Uint32Array.from(sources[primitive.indices], (index) => remap[index]);
  for (const [name, id] of Object.entries(primitive.attributes)) {
    const accessor = gltf.accessors[id];
    const width = WIDTH[accessor.type];
    const sorted = new sources[id].constructor(unique * width);
    remap.forEach((to, from) => { if (to < unique) sorted.set(sources[id].subarray(from * width, (from + 1) * width), to * width); });
    accessor.count = unique;
    delete accessor.byteOffset;
    if (name === 'POSITION') {
      const packed = MeshoptEncoder.encodeFilterExp(sorted, unique, 12, BITS.position, 'SharedComponent');
      accessor.bufferView = store(packed, unique, 'ATTRIBUTES', { filter: 'EXPONENTIAL', target: 34962 });
    } else if (name === 'NORMAL') {
      const packed = MeshoptEncoder.encodeFilterOct(spread(sorted, 3, 1), unique, 8, BITS.normal);
      accessor.bufferView = store(packed, unique, 'ATTRIBUTES', { filter: 'OCTAHEDRAL', target: 34962 });
    } else accessor.bufferView = store(padded(sorted, width), unique, 'ATTRIBUTES', { target: 34962 });
  }
  const accessor = gltf.accessors[primitive.indices];
  accessor.componentType = 5123;
  delete accessor.byteOffset;
  accessor.bufferView = store(Uint16Array.from(indices), indices.length, 'TRIANGLES', { target: 34963 });
}

/** Everything of one kind in one stream. Hundreds of short ones cost more to describe than to hold. */
function together(ids, encode) {
  const all = [...new Set(ids)];
  if (!all.length) return;
  const { constructor } = sources[all[0]];
  const joined = new constructor(all.reduce((sum, id) => sum + sources[id].length, 0));
  const width = WIDTH[gltf.accessors[all[0]].type];
  let at = 0;
  const starts = all.map((id) => { joined.set(sources[id], at); at += sources[id].length; return (at - sources[id].length) / width; });
  const count = joined.length / width;
  const [stream, filter] = encode(joined, count);
  const view = store(stream, count, 'ATTRIBUTES', { filter });
  all.forEach((id, index) => Object.assign(gltf.accessors[id], { bufferView: view, byteOffset: starts[index] * stream.byteLength / count }));
}
const samplers = gltf.animations.flatMap(({ channels, samplers: list }) => channels.map(({ sampler, target }) => ({ ...list[sampler], path: target.path })));
const plain = (numbers) => [numbers];
together(samplers.map(({ input: id }) => id), plain);
together(samplers.filter(({ path }) => path === 'rotation').map(({ output: id }) => id),
  (numbers, count) => [MeshoptEncoder.encodeFilterQuat(spread(numbers, 4), count, 8, BITS.turn), 'QUATERNION']);
together(samplers.filter(({ path }) => path !== 'rotation').map(({ output: id }) => id), plain);
together(gltf.skins.map(({ inverseBindMatrices }) => inverseBindMatrices), plain);

gltf.bufferViews = views;
gltf.buffers = [{ byteLength: length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }];
gltf.extensionsUsed = [...new Set([...gltf.extensionsUsed, 'EXT_meshopt_compression'])];
gltf.extensionsRequired = [...new Set([...gltf.extensionsRequired, 'EXT_meshopt_compression'])];
const packed = sealGlb(gltf, Buffer.concat(chunks));
await writeFile(output, packed);
console.log(`[avatar] ${Math.round(packed.length / 1024)} KB`);
