/* global document, FontFace, OffscreenCanvas, btoa, atob, ImageData */
/** Bakes a list of patches and writes one GLB with a near and a far set of triangles over the same points, plus its pictures. */
import { Buffer } from 'node:buffer';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { sealGlb } from '../../../scripts/glb.mjs';
import { bake } from './bake.mjs';

const { chromium } = createRequire(import.meta.url)('@playwright/test');

/** Chrome draws the words, because Node cannot shape Kannada, and it writes the WebP files. */
export async function openStudio(fontFile, second) {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  for (const [face, file] of [['Sign', fontFile], ['Sign2', second]]) if (file) await page.evaluate(async ([name, data]) => { document.fonts.add(await new FontFace(name, `url(data:font/woff2;base64,${data})`, { weight: '100 900' }).load()); }, [face, file.toString('base64')]);
  return {
    /** Grey picture of some words: `draw` is the body of a function of (context, width, height). Returns a reader of 0 to 1 by u and v. */
    async words(width, height, draw) {
      const pixels = Buffer.from(await page.evaluate(([w, h, body]) => {
        const canvas = new OffscreenCanvas(w, h), context = canvas.getContext('2d', { willReadFrequently: true });
        context.fillStyle = '#000'; context.fillRect(0, 0, w, h); context.fillStyle = context.strokeStyle = '#fff';
        new Function('context', 'w', 'h', body)(context, w, h);
        const { data } = context.getImageData(0, 0, w, h); let text = '';
        for (let i = 0; i < data.length; i += 4) text += String.fromCharCode(data[i]);
        return btoa(text);
      }, [width, height, draw]), 'base64');
      return (u, v) => {
        const [x, y] = [Math.max(0, Math.min(width - 1.001, u * width - 0.5)), Math.max(0, Math.min(height - 1.001, v * height - 0.5))];
        const [i, j] = [Math.floor(x), Math.floor(y)], [fx, fy] = [x - i, y - j], at = (a, b) => pixels[b * width + a] / 255;
        return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
      };
    },
    async webp(rgba, size, to, quality) {
      const data = await page.evaluate(async ([text, from, side, q]) => {
        const bytes = Uint8ClampedArray.from(atob(text), (c) => c.charCodeAt(0));
        const source = new OffscreenCanvas(from, from); source.getContext('2d').putImageData(new ImageData(bytes, from, from), 0, 0);
        const canvas = new OffscreenCanvas(side, side), context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high'; context.drawImage(source, 0, 0, side, side);
        const out = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer());
        let body = ''; for (let i = 0; i < out.length; i += 32768) body += String.fromCharCode(...out.subarray(i, i + 32768));
        return btoa(body);
      }, [Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).toString('base64'), size, to, quality]);
      return Buffer.from(data, 'base64');
    },
    close: () => browser.close(),
  };
}

/** One mesh from patches and their places on the picture. Points that agree in everything are shared. */
function weld(patches, uvs) {
  const seen = new Map(), position = [], normal = [], uv = [], index = [];
  const point = (p, n, t) => {
    const key = [...p.map((x) => Math.round(x * 2e4)), ...n.map((x) => Math.round(x * 120)), ...t.map((x) => Math.round(x * 16384))].join();
    if (!seen.has(key)) { seen.set(key, position.length / 3); position.push(...p); normal.push(...n); uv.push(t[0], 1 - t[1]); }
    return seen.get(key);
  };
  patches.forEach((patch, id) => [patch, ...(patch.twins ?? [])].forEach((copy) => {
    const at = copy.positions.map((p, i) => point(p, copy.normals[i], uvs[id][i]));
    for (const t of copy.triangles) { const [a, b, c] = t.map((i) => at[i]); if (a !== b && b !== c && a !== c) index.push(a, b, c); }
  }));
  return { position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv), index: new Uint32Array(index) };
}

/** Fewer triangles over the same points, keeping the outline first and the picture and shading second. */
function thin({ position, normal, uv, index }, triangles) {
  const count = position.length / 3, extra = new Float32Array(count * 5);
  for (let i = 0; i < count; i += 1) extra.set([...normal.subarray(i * 3, i * 3 + 3), ...uv.subarray(i * 2, i * 2 + 2)], i * 5);
  const [list, error] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, extra, 5, [0.15, 0.15, 0.15, 0.6, 0.6], null, triangles * 3, 1, ['Prune']);
  return { list, error };
}

function glb({ position, normal, uv }, lists) {
  const chunks = [], views = [], accessors = [];
  let length = 0;
  const count = position.length / 3;
  const add = (packed, size, stride, mode, filter) => {
    views.push({ buffer: 1, byteLength: size * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: stride, count: size, mode, ...(filter ? { filter } : {}) } } });
    const padded = Buffer.concat([packed, Buffer.alloc((4 - packed.length % 4) % 4)]);
    chunks.push(padded); length += padded.length;
    return views.length - 1;
  };
  // Whole steps of 1/16384 m reach 2 m either way, which holds every one of these things.
  const low = [0, 1, 2].map((a) => position.reduce((m, x, i) => (i % 3 === a ? Math.min(m, x) : m), Infinity));
  const span = Math.max(...[0, 1, 2].map((a) => position.reduce((m, x, i) => (i % 3 === a ? Math.max(m, x) : m), -Infinity) - low[a]));
  const place = new Uint16Array(count * 4), facing = new Int8Array(count * 4), picture = new Uint16Array(count * 2);
  for (let i = 0; i < count; i += 1) for (let a = 0; a < 3; a += 1) { place[i * 4 + a] = Math.round((position[i * 3 + a] - low[a]) / span * 65535); facing[i * 4 + a] = Math.round(normal[i * 3 + a] * 127); if (uv && a < 2) picture[i * 2 + a] = Math.round(uv[i * 2 + a] * 65535); }
  const bytes = (array) => new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  const encode = (array, stride) => Buffer.from(MeshoptEncoder.encodeGltfBuffer(bytes(array), count, stride, 'ATTRIBUTES'));
  const range = (a, best) => { let m = place[a]; for (let i = 0; i < count; i += 1) m = best(m, place[i * 4 + a]); return m; };
  accessors.push(
    { bufferView: add(encode(place, 8), count, 8, 'ATTRIBUTES'), componentType: 5123, normalized: true, count, type: 'VEC3', min: [0, 1, 2].map((a) => range(a, Math.min)), max: [0, 1, 2].map((a) => range(a, Math.max)) },
    { bufferView: add(encode(facing, 4), count, 4, 'ATTRIBUTES'), componentType: 5120, normalized: true, count, type: 'VEC3' },
    ...(uv ? [{ bufferView: add(encode(picture, 4), count, 4, 'ATTRIBUTES'), componentType: 5123, normalized: true, count, type: 'VEC2' }] : []),
  );
  const meshes = lists.map(([name, list]) => {
    const short = count <= 65535, array = short ? Uint16Array.from(list) : list, stride = short ? 2 : 4;
    const packed = Buffer.from(MeshoptEncoder.encodeGltfBuffer(bytes(array), list.length, stride, 'TRIANGLES'));
    accessors.push({ bufferView: add(packed, list.length, stride, 'TRIANGLES'), componentType: short ? 5123 : 5125, count: list.length, type: 'SCALAR' });
    return { name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, ...(uv ? { TEXCOORD_0: 2 } : {}) }, indices: accessors.length - 1 }] };
  });
  let whole = 0;
  for (const view of views) { view.byteOffset = whole; whole += Math.ceil(view.byteLength / 4) * 4; }
  return sealGlb({
    asset: { version: '2.0', generator: 'srujan-os street kit' }, scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }],
    nodes: meshes.map(({ name }, mesh) => ({ name, mesh, translation: low, scale: [span, span, span] })), meshes, accessors, bufferViews: views,
    buffers: [{ byteLength: length }, { byteLength: whole, extensions: { EXT_meshopt_compression: { fallback: true } } }],
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  }, Buffer.concat(chunks));
}

/**
 * Writes `<name>.glb`, and `<name>-d`, `-arm` and `-n` pictures, into `folder`. `far` and `mid` are how many triangles those keep.
 * The colour picture of a phone is half as wide and has the shading in it, because phones skip the other two.
 */
export async function pack(studio, name, patches, paint, folder, { size = 2048, rays = 64, reach = 0.9, mid = 0, far = 1000, side = size / 2 } = {}) {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  await mkdir(folder, { recursive: true });
  const baked = await bake(patches, paint, { size, rays, reach });
  const mesh = weld(patches, baked.uvs);
  const lists = [[name, mesh.index]];
  for (const [label, triangles] of [['mid', mid], ['far', far]]) if (triangles) { const { list } = thin(mesh, triangles); lists.push([`${name}_${label}`, list]); }
  const plain = baked.base.slice();
  for (let i = 0; i < size * size; i += 1) { const k = 0.35 + 0.65 * baked.orm[i * 4] / 255; for (let c = 0; c < 3; c += 1) plain[i * 4 + c] *= k; }
  const files = {
    [`${name}.glb`]: glb(mesh, lists),
    [`${name}-d.webp`]: await studio.webp(baked.base, size, size, 0.86),
    [`${name}-arm.webp`]: await studio.webp(baked.orm, size, side, 0.86),
    [`${name}-n.webp`]: await studio.webp(baked.normal, size, side, 0.9),
    [`${name}-low.webp`]: await studio.webp(plain, size, size / 2, 0.82),
  };
  await Promise.all(Object.entries(files).map(([file, data]) => writeFile(`${folder}/${file}`, data)));
  return { density: Math.round(baked.density), points: mesh.position.length / 3, triangles: Object.fromEntries(lists.map(([label, list]) => [label, list.length / 3])), bytes: Object.fromEntries(Object.entries(files).map(([file, data]) => [file, data.length])) };
}

/** Writes the clear parts as `<name>-glass.glb`: one mesh called `<name>_glass`, with places and normals but no picture. */
export async function packGlass(name, patches, folder) {
  await MeshoptEncoder.ready;
  await mkdir(folder, { recursive: true });
  const { position, normal, index } = weld(patches, patches.map((p) => p.positions.map(() => [0, 0])));
  const data = glb({ position, normal }, [[`${name}_glass`, index]]);
  await writeFile(`${folder}/${name}-glass.glb`, data);
  return { points: position.length / 3, triangles: index.length / 3, bytes: data.length };
}
