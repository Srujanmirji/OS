// Write the campus Low loads: the packed campus without the parts only High draws. High keeps the whole file,
// because its puddles mirror the Low parts. Run after scripts/pack-campus.mjs.
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { openGlb, sealGlb } from './glb.mjs';

const folder = new URL('../art/exports/universe/', import.meta.url);
const { gltf, binary } = openGlb(await readFile(new URL('campus-v2.glb', folder)));

/** Copies what `keep` allows into a new list, and says where each entry went. */
function sift(list, keep) {
  const moved = new Map();
  const kept = list.filter((_, index) => keep.has(index) && moved.set(index, moved.size));
  return { kept, moved };
}
const wanted = new Set();
const visit = (index) => {
  const node = gltf.nodes[index];
  if (node.name === 'HighOnly') return;
  wanted.add(index);
  node.children?.forEach(visit);
};
gltf.scenes[0].nodes.forEach(visit);
const nodes = sift(gltf.nodes, wanted);
const meshes = sift(gltf.meshes, new Set(nodes.kept.flatMap(({ mesh }) => mesh ?? [])));
const primitives = meshes.kept.flatMap((mesh) => mesh.primitives);
const accessors = sift(gltf.accessors, new Set(primitives.flatMap(({ attributes, indices }) => [...Object.values(attributes), indices])));
const views = sift(gltf.bufferViews, new Set(accessors.kept.map(({ bufferView }) => bufferView)));
const materials = sift(gltf.materials, new Set(primitives.map(({ material }) => material)));

for (const node of nodes.kept) {
  if (node.children) node.children = node.children.filter((child) => wanted.has(child)).map((child) => nodes.moved.get(child));
  if (node.mesh !== undefined) node.mesh = meshes.moved.get(node.mesh);
}
for (const primitive of primitives) {
  primitive.attributes = Object.fromEntries(Object.entries(primitive.attributes).map(([name, id]) => [name, accessors.moved.get(id)]));
  primitive.indices = accessors.moved.get(primitive.indices);
  primitive.material = materials.moved.get(primitive.material);
}
for (const accessor of accessors.kept) accessor.bufferView = views.moved.get(accessor.bufferView);
const chunks = [];
let length = 0;
let fallback = 0;
for (const view of views.kept) {
  const { EXT_meshopt_compression: packed } = view.extensions;
  const bytes = binary.subarray(packed.byteOffset, packed.byteOffset + packed.byteLength);
  const padding = Buffer.alloc((4 - (length % 4)) % 4);
  chunks.push(padding, bytes);
  packed.byteOffset = length + padding.length;
  length = packed.byteOffset + bytes.length;
  view.byteOffset = fallback;
  fallback += view.byteLength + ((4 - (view.byteLength % 4)) % 4);
}
gltf.scenes[0].nodes = gltf.scenes[0].nodes.filter((index) => wanted.has(index)).map((index) => nodes.moved.get(index));
Object.assign(gltf, { nodes: nodes.kept, meshes: meshes.kept, accessors: accessors.kept, bufferViews: views.kept, materials: materials.kept });
gltf.buffers[0].byteLength = length;
gltf.buffers[1].byteLength = fallback;
const low = sealGlb(gltf, Buffer.concat(chunks));
await writeFile(new URL('campus-v2-low.glb', folder), low);
console.log(`[campus] Low: ${Math.round(low.length / 1024)} KB`);
