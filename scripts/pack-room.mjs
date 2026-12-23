// Compress one room's raw GLBs and write its manifest. Run by scripts/export-rooms.sh.
// node scripts/pack-room.mjs RAW_DIR OUT_DIR
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { MeshoptEncoder } from 'meshoptimizer';

const [raw, out] = process.argv.slice(2);
await MeshoptEncoder.ready;

/** Reorders, filters and meshopt-compresses every buffer of a GLB that holds one mesh per finish. */
function pack(source) {
  const jsonLength = source.readUInt32LE(12);
  const gltf = JSON.parse(source.subarray(20, 20 + jsonLength).toString());
  const binary = source.subarray(28 + jsonLength);
  const read = ({ bufferView }) => {
    const { byteOffset, byteLength } = gltf.bufferViews[bufferView];
    return Uint8Array.from(binary.subarray(byteOffset, byteOffset + byteLength));
  };
  const chunks = [];
  const views = [];
  let length = 0;
  let fallback = 0;
  function store(bytes, target, count, stride, mode, filter) {
    const packed = MeshoptEncoder.encodeGltfBuffer(bytes, count, stride, mode);
    const padding = (4 - (length % 4)) % 4;
    chunks.push(Buffer.alloc(padding), Buffer.from(packed));
    length += padding;
    views.push({
      buffer: 1, byteOffset: fallback, byteLength: bytes.length, target, ...(mode === 'ATTRIBUTES' && { byteStride: stride }),
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: stride, count, mode, ...(filter && { filter }) } },
    });
    length += packed.length;
    fallback += bytes.length + ((4 - (bytes.length % 4)) % 4);
    return views.length - 1;
  }
  for (const { primitives: [primitive] } of gltf.meshes) {
    const indexAccessor = gltf.accessors[primitive.indices];
    const indices = new Uint32Array(read(indexAccessor).buffer);
    const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true);
    for (const [name, id] of Object.entries(primitive.attributes)) {
      const accessor = gltf.accessors[id];
      const bytes = read(accessor);
      const stride = bytes.length / accessor.count;
      const sorted = new Uint8Array(unique * stride);
      remap.forEach((to, from) => { if (to < unique) sorted.set(bytes.subarray(from * stride, (from + 1) * stride), to * stride); });
      // Sharing one exponent per axis turns metre-scaled UVs into small integers that compress well.
      const metres = name === 'TEXCOORD_0';
      const stream = metres ? MeshoptEncoder.encodeFilterExp(new Float32Array(sorted.buffer), unique, stride, 17, 'SharedComponent') : sorted;
      accessor.bufferView = store(stream, 34962, unique, stride, 'ATTRIBUTES', metres && 'EXPONENTIAL');
      accessor.count = unique;
    }
    const sized = unique < 65_536 ? Uint16Array.from(indices) : indices;
    indexAccessor.bufferView = store(new Uint8Array(sized.buffer), 34963, indices.length, sized.BYTES_PER_ELEMENT, 'TRIANGLES');
    indexAccessor.componentType = unique < 65_536 ? 5123 : 5125;
  }
  gltf.bufferViews = views;
  gltf.buffers = [{ byteLength: length }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  gltf.extensionsUsed = gltf.extensionsRequired = ['KHR_mesh_quantization', 'EXT_meshopt_compression'];
  const pad = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);
  const text = pad(Buffer.from(JSON.stringify(gltf)), ' ');
  const body = pad(Buffer.concat(chunks), 0);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'ascii');
  [2, 28 + text.length + body.length, text.length, 0x4e4f534a].forEach((value, index) => head.writeUInt32LE(value, 4 + index * 4));
  const middle = Buffer.alloc(8);
  middle.writeUInt32LE(body.length, 0);
  middle.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, middle, body]);
}

const room = JSON.parse(await readFile(join(raw, 'room.json'), 'utf8'));
for (const tier of Object.keys(room.tiers)) {
  const source = await readFile(join(raw, `${tier}.glb`));
  const packed = pack(source);
  await writeFile(join(out, `${tier}.glb`), packed);
  console.log(`[rooms] ${tier}.glb: ${Math.round(packed.length / 1024)} KB, from ${Math.round(source.length / 1024)} KB`);
}
await writeFile(join(out, 'manifest.json'), `${JSON.stringify(room, null, 1)}\n`);
