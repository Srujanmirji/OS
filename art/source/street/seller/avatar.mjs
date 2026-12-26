/* global URL, createImageBitmap, fetch, OffscreenCanvas, btoa */
/** Reads the project's own avatar: his meshes in the +z frame (his left is +x), and his pictures as plain bytes. */
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { openGlb, sealGlb } from '../../../../scripts/glb.mjs';

const HOME = new URL('../../../exports/studio/', import.meta.url);
globalThis.self ??= globalThis;

/** A mesh is points `v` of { p, uv, w } and triangles `t`. `w` maps a bone's name to its share. */
export async function openAvatar() {
  const { gltf, binary } = openGlb(readFileSync(new URL('avatar-v2-packed.glb', HOME)));
  for (const key of ['images', 'textures', 'samplers']) delete gltf[key];
  gltf.materials = gltf.materials.map(({ name }) => ({ name })); // Node has no pictures to give them
  const bytes = sealGlb(gltf, binary);
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  scene.updateMatrixWorld(true);
  const meshes = {}, joints = {};
  scene.traverse((node) => {
    if (node.isBone) { const p = node.getWorldPosition(new Vector3()); joints[node.name] = new Vector3(-p.x, p.y, -p.z); }
    if (!node.isMesh) return;
    const { position, uv, skinIndex, skinWeight } = node.geometry.attributes, index = node.geometry.index.array;
    const v = Array.from({ length: position.count }, (_, i) => {
      const w = {}; let sum = 0;
      for (let k = 0; k < 4; k += 1) { const share = skinWeight.getComponent(i, k), name = node.skeleton.bones[skinIndex.getComponent(i, k)].name; if (share) { w[name] = (w[name] ?? 0) + share; sum += share; } }
      for (const name in w) w[name] /= sum;
      return { p: new Vector3(-position.getX(i), position.getY(i), -position.getZ(i)), uv: [uv.getX(i), uv.getY(i)], w };
    });
    meshes[node.name] = { v, t: Array.from({ length: index.length / 3 }, (_, i) => [...index.slice(i * 3, i * 3 + 3)]) };
  });
  const parents = {}; scene.traverse((node) => { if (node.isBone) parents[node.name] = node.parent?.isBone ? node.parent.name : null; });
  return { scene, meshes, joints, parents };
}

/** Readers of the avatar's pictures: (u, v) with v down gives [r, g, b] from 0 to 1. Chrome opens the WebP files. */
export async function openPictures(names) {
  const { chromium } = createRequire(import.meta.url)('@playwright/test');
  const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage(), read = {};
  for (const name of names) {
    const [size, text] = await page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(data)).blob(), { colorSpaceConversion: 'none' });
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d'); context.drawImage(image, 0, 0);
      const { data: rgba } = context.getImageData(0, 0, image.width, image.height); let body = '';
      for (let i = 0; i < rgba.length; i += 32768) body += String.fromCharCode(...rgba.subarray(i, i + 32768));
      return [image.width, btoa(body)];
    }, `data:image/webp;base64,${readFileSync(new URL(`avatar-v2/${name}.webp`, HOME)).toString('base64')}`);
    const pixels = Buffer.from(text, 'base64');
    read[name] = (u, v) => {
      const x = Math.max(0, Math.min(size - 1.001, u * size - 0.5)), y = Math.max(0, Math.min(size - 1.001, v * size - 0.5)), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      return [0, 1, 2].map((c) => { const at = (a, b) => pixels[(b * size + a) * 4 + c] / 255; return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy; });
    };
  }
  await browser.close();
  return read;
}
