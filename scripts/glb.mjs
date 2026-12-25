// Opening and closing GLB files, for the pack scripts.
import { Buffer } from 'node:buffer';

export function openGlb(bytes) {
  if (bytes.toString('ascii', 0, 4) !== 'glTF') throw new Error('This is not a GLB.');
  const length = bytes.readUInt32LE(12);
  return { gltf: JSON.parse(bytes.subarray(20, 20 + length).toString()), binary: bytes.subarray(28 + length) };
}

export function sealGlb(gltf, binary) {
  const pad = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);
  const text = pad(Buffer.from(JSON.stringify(gltf)), ' ');
  const body = pad(binary, 0);
  const head = Buffer.alloc(20);
  head.write('glTF', 0, 'ascii');
  [2, 28 + text.length + body.length, text.length, 0x4e4f534a].forEach((value, index) => head.writeUInt32LE(value, 4 + index * 4));
  const middle = Buffer.alloc(8);
  middle.writeUInt32LE(body.length, 0);
  middle.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, middle, body]);
}
