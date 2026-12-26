/** Bakes and exports the street things: `node --no-deprecation art/source/street/build.mjs auto|stall [size] [rays]`. */
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { openGlb, sealGlb } from '../../../scripts/glb.mjs';
import { auto, autoGlass, autoPaint } from './auto.mjs';
import { openStudio, pack, packGlass } from './pack.mjs';
import { stall, stallGlass, stallPaint } from './stall.mjs';

const CENTRE = "context.textAlign='center';context.textBaseline='middle';";

/** The board's words. Each letter sits a hair off level, as from a brush. `Sign` is the Kannada face and `Sign2` the Latin one. */
const BOARD = `
  context.textBaseline = 'alphabetic';
  const put = (text, font, x, y, turn) => { context.save(); context.translate(x, y); context.rotate(turn); context.transform(1, 0, -0.05, 1, 0, 0); context.font = font; context.fillText(text, 0, 0); context.restore(); };
  put('ಚಹಾ', '700 226px Sign', 330, 232, -0.012);
  let x = 900;
  for (const [letter, turn, up] of [['C', -0.02, 3], ['h', 0.012, -3], ['a', -0.015, 2], ['h', 0.01, -1], ['a', 0.02, 3]]) { put(letter, '700 150px Sign2', x, 224 - up, turn); context.font = '700 150px Sign2'; x += context.measureText(letter).width + 7; }`;
// A glass of tea at the end of the board: an outline, and the tea in it.
const GLASS = "context.lineWidth=9;context.lineCap=context.lineJoin='round';context.beginPath();context.moveTo(150,88);context.lineTo(167,246);context.lineTo(233,246);context.lineTo(250,88);context.stroke();context.beginPath();context.moveTo(166,134);context.lineTo(234,130);context.lineTo(224,234);context.lineTo(176,234);context.fill()";
const CALENDAR = `${CENTRE}context.font='700 44px Arial';context.fillText('2026',w/2,36);context.font='600 24px Arial';for(let d=0;d<31;d++)context.fillText(d+1,40+(d%7)*53,92+Math.floor(d/7)*38)`;
const font = (name) => readFile(new URL(name === 'archivo' ? '../../../src/app/fonts/archivo.woff2' : `fonts/${name}.woff2`, import.meta.url));

const things = {
  auto: {
    patches: auto, glass: autoGlass, mid: 5000, far: 1900,
    async paint({ words }) {
      const [plates, small, stop, meter] = await Promise.all([
        words(600, 180, `${CENTRE}context.font='800 110px Arial';context.fillText('KA 63 0000',w/2,h/2+6,w-70);context.lineWidth=5;context.strokeRect(8,8,w-16,h-16)`),
        words(330, 240, `${CENTRE}context.font='800 96px Arial';context.fillText('KA 63',w/2,h*.31,w-40);context.fillText('0000',w/2,h*.73,w-40)`),
        words(330, 240, `${CENTRE}context.font='800 104px Arial';context.fillText('STOP',w/2,h*.53,w-44);context.lineWidth=6;context.strokeRect(12,12,w-24,h-24)`),
        words(260, 100, `${CENTRE}context.font='700 74px monospace';context.fillText('30.00',w/2,h/2)`),
      ]);
      return autoPaint({ plates, small, stop, meter });
    },
  },
  stall: {
    patches: stall, glass: stallGlass, reach: 0.6, mid: 6400, far: 1100, fonts: ['noto-sans-kannada', 'archivo'],
    // What each level leaves out: anything shorter or narrower than this, and these materials. The far one has no clear parts, so nothing that sits in or on a jar.
    pieces: {
      mid: { long: 0.02, thick: 0.004, skip: ['flame', 'knob', 'behind'] },
      far: { long: 0.1, thick: 0.022, skip: ['small', 'banana', 'bulb', 'biscuit', 'rusk', 'khari', 'tea', 'foam', 'wire', 'rope', 'brass', 'hose', 'lemon', 'chilli', 'ladle', 'iron', 'rubber', 'stalk', 'cement', 'soot', 'crate', 'grip', 'sack', 'water', 'regulator', 'holder'] },
    },
    async paint({ words }) {
      const [board, tumbler, calendar] = await Promise.all([words(1600, 330, BOARD), words(1600, 330, GLASS), words(400, 280, CALENDAR)]);
      return stallPaint({ board, tumbler, calendar });
    },
  },
};

/** Which rows of points a surface needs so that none it leaves out lies farther than `error` from the straight line between its neighbours. */
function rowsKept(rows, error) {
  const off = (row, a, b) => Math.max(...row.map((p, i) => {
    const way = b[i].map((x, k) => x - a[i][k]), l = way.reduce((sum, x) => sum + x * x, 0) || 1, t = Math.max(0, Math.min(1, way.reduce((sum, x, k) => sum + x * (p[k] - a[i][k]), 0) / l));
    return Math.hypot(...p.map((x, k) => x - a[i][k] - t * way[k]));
  }));
  const split = (from, to) => {
    let [worst, at] = [error, -1];
    for (let i = from + 1; i < to; i += 1) { const d = off(rows[i], rows[from], rows[to]); if (d > worst) [worst, at] = [d, i]; }
    return at < 0 ? [from] : [...split(from, at), ...split(at, to)];
  };
  return [...split(0, rows.length - 1), rows.length - 1];
}
/** The triangles of one patch with fewer rows and columns. Flat cut-outs stay as they are. */
function fewer({ positions, uvs, triangles, face, counter, knots, hem }, most) {
  const across = uvs.findIndex((t) => t[1] !== uvs[0][1]), down = positions.length / across;
  if (across < 2 || uvs[across][0] !== uvs[0][0] || !Number.isInteger(down) || uvs.some((t, i) => t[1] !== uvs[Math.floor(i / across) * across][1])) return triangles;
  // The place on the picture counts too, or painted bands would slide.
  const points = positions.map((p, i) => [...p, uvs[i][0] * 0.6, uvs[i][1] * 0.6]), closed = Math.hypot(...positions[0].map((x, k) => x - positions[across - 1][k])) < 1e-6;
  const half = Math.floor(across / 2);
  // Pipes keep four sides and bigger rounds six.
  const radius = closed ? Math.max(...Array.from({ length: down }, (_, j) => Math.hypot(...positions[j * across].map((x, k) => x - positions[j * across + half][k])))) / 2 : 0, round = closed ? Math.min(most, radius * (radius < 0.045 ? 0.32 : 0.14)) : most, error = counter ? Math.min(most, 0.004) : hem && most < 0.06 ? Math.min(most, 0.022) : radius > 0.033 && !knots ? Math.min(most, radius * Math.min(0.28, most * 5)) : most;
  const rows = Array.from({ length: down }, (_, j) => points.slice(j * across, (j + 1) * across)), columns = Array.from({ length: across }, (_, i) => rows.map((row) => row[i]));
  // A face of a box is flat inside its rounded rim, so without the rim it is shaded flat.
  const inner = (list, off) => { const kept = rowsKept(list, off); return face && kept.length === 2 && list.length > 3 ? [1, list.length - 2] : kept; };
  const [us, vs] = [inner(columns, counter ? error : round), inner(rows, error)], out = [], turned = triangles[0][1] - triangles[0][0] >= across;
  const same = (a, b) => Math.hypot(...positions[a].map((x, k) => x - positions[b][k])) < 1e-6;
  for (let j = 0; j + 1 < vs.length; j += 1) for (let i = 0; i + 1 < us.length; i += 1) {
    const [a, b, c, d] = [vs[j] * across + us[i], vs[j] * across + us[i + 1], vs[j + 1] * across + us[i], vs[j + 1] * across + us[i + 1]];
    for (const [p, q, r] of [[a, b, d], [a, d, c]]) if (!same(p, q) && !same(q, r) && !same(p, r)) out.push(turned ? [p, r, q] : [p, q, r]);
  }
  return out;
}

/**
 * `pack` thins a whole model at once, which eats the stall's boards and leaves cones for glasses. The stall is hundreds of separate
 * surfaces, so here each one gives up rows of points by itself, and small, thin or named ones are dropped. Writes `_mid` and `_far` again.
 */
async function thinPieces(file, name, patches, levels) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
  const { gltf, binary } = openGlb(await readFile(file)), scale = gltf.nodes[0].scale[0], move = gltf.nodes[0].translation;
  const read = (k) => { const { byteOffset, byteLength, byteStride, count, mode, filter } = gltf.bufferViews[k].extensions.EXT_meshopt_compression, out = new Uint8Array(count * byteStride); MeshoptDecoder.decodeGltfBuffer(out, count, byteStride, binary.subarray(byteOffset, byteOffset + byteLength), mode, filter); return out.buffer; };
  const place = new Uint16Array(read(0)), wide = gltf.accessors[3].componentType === 5125, index = wide ? new Uint32Array(read(3)) : new Uint16Array(read(3));
  const away = (i, p) => Math.hypot(...p.map((x, k) => place[i * 4 + k] / 65535 * scale + move[k] - x));
  // The near list holds the patches in order, so it tells which point of the file each point of a patch became. Packing may turn a triangle round.
  let next = 0;
  const copies = patches.flatMap((patch) => [patch, ...(patch.twins ?? [])].map((copy) => {
    const at = [];
    for (const t of copy.triangles) {
      const turns = [0, 1, 2].map((s) => t.map((_, k) => index[next + (k + s) % 3])), errors = turns.map((turn) => Math.max(...turn.map((i, k) => away(i, copy.positions[t[k]])))), best = errors.indexOf(Math.min(...errors));
      if (errors[best] > 0.0005) throw new Error(`The near list of ${name} does not follow its patches.`);
      t.forEach((i, k) => { at[i] = turns[best][k]; }); next += 3;
    }
    // A pole is many points in one place, and not every one is in use.
    copy.positions.forEach((p, i) => { at[i] ??= at[copy.positions.findIndex((q, k) => at[k] !== undefined && Math.hypot(...q.map((x, a) => x - p[a])) < 1e-6)]; });
    const [low, high] = [Math.min, Math.max].map((best) => [0, 1, 2].map((k) => best(...copy.positions.map((p) => p[k])))), long = Math.hypot(...high.map((x, k) => x - low[k]));
    const area = copy.triangles.reduce((sum, t) => { const [a, b, c] = t.map((i) => copy.positions[i]), p = b.map((x, k) => x - a[k]), q = c.map((x, k) => x - a[k]); return sum + Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]) / 2; }, 0);
    return { ...patch, ...copy, at, long, thick: area / long };
  }));
  if (next !== index.length) throw new Error(`The near list of ${name} is longer than its patches.`);
  // The first four pieces of the file are the points and the near list.
  const kept = gltf.bufferViews.slice(0, 4), end = gltf.bufferViews[4].extensions.EXT_meshopt_compression.byteOffset, chunks = [binary.subarray(0, end)], counts = {};
  let length = end;
  levels.forEach(([label, triangles, { long, thick, skip }], i) => {
    const some = copies.filter((copy) => copy.long >= long && copy.thick >= thick && !skip.some((what) => copy.material === what || copy[what])), thinned = (error) => some.flatMap((copy) => fewer(copy, error).flatMap((t) => t.map((k) => copy.at[k])));
    let [low, high] = [0, 0.075]; for (let step = 0; step < 10; step += 1) { const middle = (low + high) / 2; if (thinned(middle).length > triangles * 3) low = middle; else high = middle; }
    const list = thinned(high), array = wide ? Uint32Array.from(list) : Uint16Array.from(list), stride = wide ? 4 : 2, packed = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(array.buffer), list.length, stride, 'TRIANGLES');
    kept.push({ ...gltf.bufferViews[4 + i], byteLength: array.byteLength, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: stride, count: list.length, mode: 'TRIANGLES' } } });
    gltf.accessors[4 + i].count = list.length; chunks.push(packed, new Uint8Array((4 - packed.length % 4) % 4)); length += Math.ceil(packed.length / 4) * 4; counts[`${name}_${label}`] = { triangles: list.length / 3, error: high };
  });
  let whole = 0; for (const view of kept) { view.byteOffset = whole; whole += Math.ceil(view.byteLength / 4) * 4; }
  gltf.bufferViews = kept; gltf.buffers[0].byteLength = length; gltf.buffers[1].byteLength = whole;
  const data = sealGlb(gltf, Buffer.concat(chunks)); await writeFile(file, data);
  return { ...counts, bytes: data.length };
}

const [name, size = 2048, rays = 48, folder = fileURLToPath(new URL('../../exports/universe/street', import.meta.url))] = process.argv.slice(2);
if (!things[name]) throw new Error(`Say which thing: ${Object.keys(things).join(' or ')}.`);
const { patches, glass, paint, pieces, fonts = [], ...options } = things[name];
const model = patches();
const studio = await openStudio(...await Promise.all(fonts.map(font)));
try {
  console.log(JSON.stringify(await pack(studio, name, model, await paint(studio), folder, { size: +size, rays: +rays, ...options })));
  if (pieces) console.log(JSON.stringify(await thinPieces(`${folder}/${name}.glb`, name, model, [['mid', options.mid, pieces.mid], ['far', options.far, pieces.far]])));
  console.log(JSON.stringify(await packGlass(name, glass(), folder)));
} finally { await studio.close(); }
