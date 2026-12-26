/** Writes the seller: bones, two skinned meshes over the same points, a still one, and the tumbler. Packed with meshopt. */
import { Buffer } from 'node:buffer';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { Matrix4 } from 'three';
import { sealGlb } from '../../../../scripts/glb.mjs';

const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array };

/**
 * `bones` is a list of { name, parent, at } with places in the seller's metres. A mesh is { name, points, list, bones?, parent?, plain? }.
 * Meshes that name the same `points` share them. A point is { p, n, uv, joints: [[bone, share], ...] }.
 */
export function writeSeller(bones, meshes) {
  const chunks = [], bufferViews = [], accessors = [], kept = new Map(); let packed = 0, whole = 0;
  const view = (array, count, stride, mode, filter) => {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength), data = Buffer.from(MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode)), pad = Buffer.alloc((4 - data.length % 4) % 4);
    bufferViews.push({ buffer: 1, byteOffset: whole, byteLength: bytes.length, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: packed, byteLength: data.length, byteStride: stride, count, mode, ...(filter ? { filter } : {}) } } });
    chunks.push(data, pad); packed += data.length + pad.length; whole += Math.ceil(bytes.length / 4) * 4; return bufferViews.length - 1;
  };
  const accessor = (values, width, type, componentType, facts = {}) => {
    const count = values.length / width, size = TYPES[componentType].BYTES_PER_ELEMENT, exact = componentType === 5126 && width === 3, stride = Math.ceil(size * width / 4) * 4;
    let data; if (exact) data = MeshoptEncoder.encodeFilterExp(new Float32Array(values), count, 12, 15);
    else { const wide = stride / size, whole_ = new TYPES[componentType](count * wide); for (let i = 0; i < count; i += 1) for (let k = 0; k < width; k += 1) whole_[i * wide + k] = values[i * width + k]; data = whole_; }
    accessors.push({ bufferView: view(data, count, stride, 'ATTRIBUTES', exact ? 'EXPONENTIAL' : undefined), componentType, count, type, ...facts }); return accessors.length - 1;
  };
  const attributes = (points, skinned, plain) => {
    const all = points.map(({ p }) => p.toArray()), edge = (best) => [0, 1, 2].map((a) => all.reduce((m, p) => best(m, p[a]), all[0][a]));
    const result = { POSITION: accessor(all.flat(), 3, 'VEC3', 5126, { min: edge(Math.min), max: edge(Math.max) }), NORMAL: accessor(points.flatMap(({ n }) => n.toArray().map((x) => Math.round(x * 127))), 3, 'VEC3', 5120, { normalized: true }) };
    if (!plain) result.TEXCOORD_0 = accessor(points.flatMap(({ uv }) => uv.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 65535))), 2, 'VEC2', 5123, { normalized: true });
    if (!skinned) return result;
    const joints = [], weights = [];
    for (const { joints: own } of points) {
      const list = [...own].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = list.reduce((s, [, w]) => s + w, 0), bytes = list.map(([, w]) => Math.round(w / sum * 255)); bytes[0] += 255 - bytes.reduce((s, w) => s + w, 0);
      for (let k = 0; k < 4; k += 1) { joints.push(list[k] ? bones.findIndex(({ name }) => name === list[k][0]) : 0); weights.push(bytes[k] ?? 0); }
    }
    result.JOINTS_0 = accessor(joints, 4, 'VEC4', 5121); result.WEIGHTS_0 = accessor(weights, 4, 'VEC4', 5121, { normalized: true }); return result;
  };
  const where = (name) => bones.find((b) => b.name === name)?.at;
  const nodes = [{ name: 'Seller', children: [] }, ...bones.map(({ name, parent, at }) => ({ name, translation: at.clone().sub(where(parent) ?? at.clone().set(0, 0, 0)).toArray() }))];
  const child = (parent, node) => { const owner = nodes.find(({ name }) => name === parent) ?? nodes[0]; (owner.children ??= []).push(node); };
  bones.forEach(({ parent }, i) => child(parent, i + 1));
  const written = meshes.map(({ name, points, list, skinned, parent, plain }, i) => {
    const index = Uint16Array.from(list); if (points.length > 65535) throw new Error('Too many points for short numbers.');
    if (!kept.has(points)) kept.set(points, attributes(points, skinned, plain));
    accessors.push({ bufferView: view(index, index.length, 2, 'TRIANGLES'), componentType: 5123, count: index.length, type: 'SCALAR' });
    nodes.push({ name, mesh: i, ...(skinned ? { skin: 0 } : {}) }); child(parent, nodes.length - 1);
    return { name, primitives: [{ attributes: kept.get(points), indices: accessors.length - 1, material: plain ? 1 : 0 }] };
  });
  const inverse = Float32Array.from(bones.flatMap(({ at }) => new Matrix4().makeTranslation(-at.x, -at.y, -at.z).toArray()));
  accessors.push({ bufferView: view(inverse, bones.length, 64, 'ATTRIBUTES'), componentType: 5126, count: bones.length, type: 'MAT4' });
  return sealGlb({
    asset: { version: '2.0', generator: 'srujan-os tea seller' }, scene: 0, scenes: [{ nodes: [0] }], nodes, meshes: written, accessors, bufferViews,
    materials: [{ name: 'seller', doubleSided: true }, { name: 'glass' }], skins: [{ joints: bones.map((_, i) => i + 1), inverseBindMatrices: accessors.length - 1 }],
    buffers: [{ byteLength: packed }, { byteLength: whole, extensions: { EXT_meshopt_compression: { fallback: true } } }],
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  }, Buffer.concat(chunks));
}
