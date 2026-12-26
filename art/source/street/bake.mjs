/* global URL */
/**
 * Gives each patch its own piece of one picture, works out how much open sky every point sees, and paints it.
 * `paint` maps a material to a function that fills in a spot: colour, roughness, metal, bump and, for clear things, alpha.
 */
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/** Texels between charts at 2048, so smaller copies of the picture do not run together. */
const GAP = 8;

/** Shelves of rectangles, tallest first. Returns false when they do not fit. */
function shelve(charts, size, density) {
  const gap = Math.max(4, Math.round(GAP * size / 2048));
  let [x, y, row] = [gap, gap, 0];
  for (const chart of charts) {
    const scale = density * (chart.patch.density ?? 1);
    let [w, h] = [Math.max(2, Math.ceil(chart.patch.width * scale)), Math.max(2, Math.ceil(chart.patch.height * scale))];
    chart.turned = h > w;
    if (chart.turned) [w, h] = [h, w];
    if (w > size - 2 * gap) return false;
    Object.assign(chart, { scale, w, h });
  }
  charts.sort((a, b) => b.h - a.h || b.w - a.w);
  for (const chart of charts) {
    if (x + chart.w + gap > size) { x = gap; y += row + gap; row = 0; }
    if (y + chart.h + gap > size) return false;
    chart.x = x; chart.y = y;
    x += chart.w + gap; row = Math.max(row, chart.h);
  }
  return true;
}
function pack(patches, size) {
  const charts = patches.map((patch, id) => ({ patch, id }));
  let [low, high] = [4, 4000];
  for (let i = 0; i < 22; i += 1) { const middle = (low + high) / 2; if (shelve(charts, size, middle)) low = middle; else high = middle; }
  shelve(charts, size, low);
  charts.sort((a, b) => a.id - b.id);
  return { charts, density: low };
}
const pixel = (chart, [u, v]) => (chart.turned ? [chart.x + v * chart.scale, chart.y + u * chart.scale] : [chart.x + u * chart.scale, chart.y + v * chart.scale]);

/** For each texel: which patch, where it is, and which way it faces. */
function raster(charts, size) {
  const count = size * size;
  const map = { patch: new Int16Array(count).fill(-1), place: new Float32Array(count * 3), facing: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  for (const chart of charts) {
    const { positions, normals, uvs, triangles } = chart.patch;
    const near = new Map();
    for (const triangle of triangles) {
      const [a, b, c] = triangle.map((i) => pixel(chart, uvs[i]));
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(area) < 1e-9) continue;
      const pad = 1.5;
      for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - pad)); y <= Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1]) + pad)); y += 1) {
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - pad)); x <= Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0]) + pad)); x += 1) {
          const [px, py] = [x + 0.5, y + 0.5];
          const w1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area;
          const w2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area;
          const w0 = 1 - w1 - w2;
          // How far outside this triangle, in texels: the rim of a chart copies its nearest triangle.
          const out = Math.max(0, -Math.min(w0, w1, w2)) * Math.sqrt(Math.abs(area));
          if (out > pad * 1.5) continue;
          const i = y * size + x;
          if (map.patch[i] >= 0 && map.patch[i] !== chart.id) continue;
          if (near.has(i) && near.get(i) <= out) continue;
          near.set(i, out);
          let [k0, k1, k2] = [Math.max(0, w0), Math.max(0, w1), Math.max(0, w2)];
          const sum = k0 + k1 + k2; k0 /= sum; k1 /= sum; k2 /= sum;
          const [p, q, r] = triangle;
          map.patch[i] = chart.id;
          for (let axis = 0; axis < 3; axis += 1) {
            map.place[i * 3 + axis] = positions[p][axis] * k0 + positions[q][axis] * k1 + positions[r][axis] * k2;
            map.facing[i * 3 + axis] = normals[p][axis] * k0 + normals[q][axis] * k1 + normals[r][axis] * k2;
          }
          map.uv[i * 2] = uvs[p][0] * k0 + uvs[q][0] * k1 + uvs[r][0] * k2;
          map.uv[i * 2 + 1] = uvs[p][1] * k0 + uvs[q][1] * k1 + uvs[r][1] * k2;
        }
      }
    }
  }
  return map;
}

function solidOf(patches) {
  const position = [], index = [];
  const add = ({ positions, triangles }) => { const base = position.length / 3; positions.forEach((p) => position.push(...p)); triangles.forEach((t) => index.push(...t.map((i) => i + base))); };
  for (const patch of patches) { if (patch.clear) continue; add(patch); patch.twins?.forEach(add); }
  // The ground, so what stands low is darker.
  add({ positions: [[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]], triangles: [[0, 2, 1], [0, 3, 2]] });
  return { position: new Float32Array(position), index: new Uint32Array(index) };
}

/** Share of the sky seen from each point, 0 to 1. Things farther than `reach` count less and less. */
function openness({ position, index, places, facings, rays, reach, from, to }) {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3)).setIndex(new BufferAttribute(index, 1));
  const tree = new MeshBVH(geometry);
  const ray = new Ray(), n = new Vector3(), a = new Vector3(), b = new Vector3();
  const result = new Float32Array(to - from);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = from; i < to; i += 1) {
    n.fromArray(facings, i * 3).normalize();
    a.set(Math.abs(n.y) > 0.9 ? 1 : 0, Math.abs(n.y) > 0.9 ? 0 : 1, 0).cross(n).normalize(); b.crossVectors(n, a);
    const spin = ((Math.imul(i, 2654435761) >>> 0) / 4294967296) * Math.PI * 2;
    let open = 0;
    for (let k = 0; k < rays; k += 1) {
      const r = Math.sqrt((k + 0.5) / rays), angle = k * golden + spin, z = Math.sqrt(1 - r * r);
      ray.origin.fromArray(places, i * 3).addScaledVector(n, 0.0025);
      ray.direction.copy(n).multiplyScalar(z).addScaledVector(a, Math.cos(angle) * r).addScaledVector(b, Math.sin(angle) * r);
      const hit = tree.raycastFirst(ray, DoubleSide, 0, reach);
      open += hit ? (hit.distance / reach) ** 1.4 : 1;
    }
    result[i - from] = open / rays;
  }
  return result;
}

if (!isMainThread && workerData?.street) parentPort.postMessage(openness(workerData.street));

async function shade(patches, map, size, { rays, reach }) {
  // Half size is enough: it is soft, and it is smoothed on the way back up.
  const half = size / 2, at = new Int32Array(half * half).fill(-1), places = [], facings = [], owner = [];
  for (let y = 0; y < half; y += 1) for (let x = 0; x < half; x += 1) {
    const i = [0, 1, size, size + 1].map((o) => y * 2 * size + x * 2 + o).find((j) => map.patch[j] >= 0);
    if (i === undefined) continue;
    at[y * half + x] = owner.length; owner.push(map.patch[i]);
    for (let axis = 0; axis < 3; axis += 1) { places.push(map.place[i * 3 + axis]); facings.push(map.facing[i * 3 + axis]); }
  }
  const solid = solidOf(patches), count = owner.length, crew = Math.max(1, Math.min(10, availableParallelism() - 4)), slice = Math.ceil(count / (crew * 6));
  const [P, F] = [new Float32Array(places), new Float32Array(facings)];
  const open = new Float32Array(count);
  const jobs = Array.from({ length: Math.ceil(count / slice) }, (_, k) => [k * slice, Math.min(count, (k + 1) * slice)]);
  await Promise.all(Array.from({ length: crew }, async () => {
    for (let job; (job = jobs.shift());) {
      const [from, to] = job;
      const part = await new Promise((done, fail) => { const worker = new Worker(new URL(import.meta.url), { workerData: { street: { ...solid, places: P, facings: F, rays, reach, from, to } } }); worker.once('message', done); worker.once('error', fail); });
      open.set(part, from);
    }
  }));
  const full = new Float32Array(size * size).fill(1);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const i = y * size + x; if (map.patch[i] < 0) continue;
    let [sum, weight] = [0, 0];
    for (let dy = -1; dy <= 2; dy += 1) for (let dx = -1; dx <= 2; dx += 1) {
      const [hx, hy] = [((x - 1) >> 1) + dx, ((y - 1) >> 1) + dy];
      if (hx < 0 || hy < 0 || hx >= half || hy >= half) continue;
      const j = at[hy * half + hx]; if (j < 0 || owner[j] !== map.patch[i]) continue;
      const d = Math.hypot(hx + 0.5 - (x + 0.5) / 2, hy + 0.5 - (y + 0.5) / 2), w = Math.max(0, 1.9 - d);
      sum += open[j] * w; weight += w;
    }
    full[i] = weight ? sum / weight : 1;
  }
  return full;
}

// Cheap smooth noise, the same every time.
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y = 0, z = 0) {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - ix, y - iy, z - iz].map((f) => f * f * (3 - 2 * f));
  const row = (j, k) => hash(ix, iy + j, iz + k) * (1 - fx) + hash(ix + 1, iy + j, iz + k) * fx;
  return (row(0, 0) * (1 - fy) + row(1, 0) * fy) * (1 - fz) + (row(0, 1) * (1 - fy) + row(1, 1) * fy) * fz;
}
/** Several sizes of noise at once, 0 to 1 and mostly near a half. */
export const fbm = (x, y = 0, z = 0, octaves = 4) => { let [sum, size, total] = [0, 1, 0]; for (let i = 0; i < octaves; i += 1) { sum += noise(x, y, z) * size; total += size; size *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; z = z * 2.03 + 3.7; } return sum / total; };
export const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hex = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
export const blend = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

/**
 * Returns { size, base, orm, normal } as RGBA bytes, plus `uvs`: one list of [u, v] in 0..1 (v down) for each patch.
 * orm is openness, roughness, metal. The normal picture suits three.js and glTF.
 */
export async function bake(patches, paint, { size = 2048, rays = 64, reach = 0.9 } = {}) {
  const { charts, density } = pack(patches, size);
  const map = raster(charts, size);
  const open = await shade(patches, map, size, { rays, reach });
  const bytes = () => new Uint8ClampedArray(size * size * 4);
  const [base, orm, normal, bump] = [bytes(), bytes(), bytes(), new Float32Array(size * size)];
  for (let i = 0; i < size * size; i += 1) {
    const id = map.patch[i];
    base[i * 4 + 3] = 255; orm.set([255, 200, 0, 255], i * 4); normal.set([128, 128, 255, 255], i * 4);
    if (id < 0) continue;
    const patch = patches[id], [u, v] = [map.uv[i * 2], map.uv[i * 2 + 1]];
    const [x, y, z] = map.place.subarray(i * 3, i * 3 + 3), [nx, ny, nz] = map.facing.subarray(i * 3, i * 3 + 3);
    const spot = { u, v, w: patch.width, h: patch.height, x, y, z, nx, ny, nz, ao: open[i], id, patch, edge: Math.min(u, v, patch.width - u, patch.height - v), colour: [1, 0, 1], rough: 0.7, metal: 0, bump: 0, alpha: 1 };
    const brush = paint[patch.material];
    if (!brush) throw new Error(`No paint for ${patch.material}`);
    brush(spot);
    for (let c = 0; c < 3; c += 1) base[i * 4 + c] = spot.colour[c] * 255;
    base[i * 4 + 3] = spot.alpha * 255;
    orm[i * 4] = spot.ao * 255; orm[i * 4 + 1] = spot.rough * 255; orm[i * 4 + 2] = spot.metal * 255;
    bump[i] = spot.bump;
  }
  // Slope of the bumps, seen across the picture: right is +x and up the picture is -y.
  for (let y = 1; y < size - 1; y += 1) for (let x = 1; x < size - 1; x += 1) {
    const i = y * size + x, id = map.patch[i]; if (id < 0) continue;
    const scale = charts[id].scale;
    const slope = (o) => { const [a, b] = [map.patch[i - o] === id ? i - o : i, map.patch[i + o] === id ? i + o : i]; return a === b ? 0 : (bump[b] - bump[a]) * scale / (o === 1 ? b - a : (b - a) / size); };
    const [sx, sy] = [slope(1), slope(size)], l = Math.hypot(sx, sy, 1);
    normal[i * 4] = (-sx / l * 0.5 + 0.5) * 255; normal[i * 4 + 1] = (sy / l * 0.5 + 0.5) * 255; normal[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255;
  }
  // Fill the whole background from the nearest rim, so smaller copies of the picture have no dark seams.
  const reached = map.patch.slice();
  let edge = [];
  for (let i = 0; i < size * size; i += 1) if (reached[i] >= 0) edge.push(i);
  while (edge.length) {
    const next = [];
    for (const i of edge) {
      const x = i % size;
      for (const j of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) {
        if (j < 0 || j >= size * size || reached[j] >= 0) continue;
        reached[j] = reached[i];
        for (const picture of [base, orm, normal]) picture.copyWithin(j * 4, i * 4, i * 4 + 4);
        next.push(j);
      }
    }
    edge = next;
  }
  return { size, density, base, orm, normal, uvs: charts.map((chart) => chart.patch.uvs.map((uv) => pixel(chart, uv).map((value) => value / size))) };
}
