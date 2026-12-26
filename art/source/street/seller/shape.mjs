/** Small tools for meshes of points `v` { p, uv, w } and triangles `t`. */
import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

export const v3 = (...a) => new Vector3(...a);
export const bell = (d, s) => Math.exp(-d * d / (2 * s * s));
export const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const share = (point, names) => Object.entries(point.w).reduce((sum, [name, w]) => sum + (names.test(name) ? w : 0), 0);
export const keep = (mesh, test) => ({ v: mesh.v, t: mesh.t.filter((t) => t.every((i) => test(mesh.v[i], i))) });
export const compact = ({ v, t }) => { const map = new Map(), out = []; const at = (i) => { if (!map.has(i)) { map.set(i, out.length); out.push(v[i]); } return map.get(i); }; const faces = t.map((f) => f.map(at)); return { v: out, t: faces }; };
/** Pieces that hold together, biggest first. `byPlace` joins points in the same place, so picture seams do not cut. */
export function pieces(mesh, byPlace = false) {
  const up = mesh.v.map((_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  if (byPlace) { const seen = new Map(); mesh.v.forEach(({ p }, i) => { const key = p.toArray().map((x) => Math.round(x * 1e4)).join(); if (seen.has(key)) up[find(i)] = find(seen.get(key)); else seen.set(key, i); }); }
  for (const [a, b, c] of mesh.t) { up[find(a)] = find(b); up[find(b)] = find(c); }
  const groups = new Map(); for (const t of mesh.t) { const k = find(t[0]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); }
  return [...groups.values()].sort((a, b) => b.length - a.length).map((t) => compact({ v: mesh.v, t }));
}
const between = (a, b, k) => {
  const w = {}; for (const [n, x] of Object.entries(a.w)) w[n] = x * (1 - k); for (const [n, x] of Object.entries(b.w)) w[n] = (w[n] ?? 0) + x * k;
  return { p: a.p.clone().lerp(b.p, k), uv: a.uv.map((x, i) => x + (b.uv[i] - x) * k), w };
};
/** Cuts a mesh with a plane and keeps what `far(point)` calls positive. Returns the points along the cut too. */
export function clip(mesh, far) {
  const v = [...mesh.v], d = v.map(far), t = [], made = new Map(), rim = new Set();
  const cut = (a, b) => { const key = a < b ? `${a}_${b}` : `${b}_${a}`; if (!made.has(key)) { made.set(key, v.length); rim.add(v.length); v.push(between(mesh.v[a], mesh.v[b], d[a] / (d[a] - d[b]))); } return made.get(key); };
  for (const f of mesh.t) {
    const out = [];
    f.forEach((a, i) => { const b = f[(i + 1) % 3]; if (d[a] >= 0) out.push(a); if (d[a] >= 0 !== d[b] >= 0) out.push(cut(a, b)); });
    for (let i = 2; i < out.length; i += 1) t.push([out[0], out[i - 1], out[i]]);
  }
  return { mesh: { v, t }, rim: [...rim].map((i) => v[i]) };
}
/** Faces between rows of points. `closed` joins the ends. */
export function grid(rows, closed = false, flip = false) {
  const n = rows[0].length, t = [];
  for (let r = 0; r + 1 < rows.length; r += 1) for (let c = 0; c < (closed ? n : n - 1); c += 1) {
    const d = (c + 1) % n, [a, b, e, f] = [r * n + c, r * n + d, (r + 1) * n + c, (r + 1) * n + d];
    for (const face of [[a, e, b], [b, e, f]]) t.push(flip ? [face[0], face[2], face[1]] : face);
  }
  return { v: rows.flat(), t };
}
/** Smooth normals over all the parts together, shared wherever points meet. */
export function shade(parts) {
  const sums = new Map(), key = ({ p }) => p.toArray().map((x) => Math.round(x * 2e4)).join();
  for (const { v, t } of parts) for (const f of t) {
    const [a, b, c] = f.map((i) => v[i].p), n = b.clone().sub(a).cross(c.clone().sub(a));
    for (const i of f) { const k = key(v[i]); if (!sums.has(k)) sums.set(k, v3()); sums.get(k).add(n); }
  }
  for (const { v } of parts) for (const point of v) point.n ??= (sums.get(key(point)) ?? v3(0, 1, 0)).clone().normalize();
}
/** Something to throw rays at: `hit(from, way)` gives the place, the point's own normal and the face. */
export function solid(parts) {
  const v = [], index = [];
  for (const part of parts) { const base = v.length; v.push(...part.v); part.t.forEach((f) => index.push(...f.map((i) => i + base))); }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(v.flatMap(({ p }) => p.toArray())), 3)).setIndex(index);
  const tree = new MeshBVH(geometry, { indirect: true }), ray = new Ray();
  return (from, way) => {
    ray.origin.copy(from); ray.direction.copy(way).normalize();
    const found = tree.raycastFirst(ray, DoubleSide); if (!found) return null;
    const { a, b, c } = found.face, near = [a, b, c].map((i) => v[i]), weight = near.map(({ p }) => 1 / (p.distanceTo(found.point) + 1e-5));
    return { p: found.point.clone(), n: near.reduce((sum, { n }, i) => (n ? sum.addScaledVector(n, weight[i]) : sum), v3()).normalize() };
  };
}
export const moved = (matrix) => ({ to: (p) => p.clone().applyMatrix4(matrix), way: (d) => d.clone().transformDirection(matrix), back: ((m) => (p) => p.clone().applyMatrix4(m))(new Matrix4().copy(matrix).invert()) });
