/** Makes a different, older man out of the avatar, poses him and dresses him. Returns parts for the painter, in the pouring pose. */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { noise } from '../bake.mjs';
import { SCALE, solve, spec } from './pose.mjs';
import { bell, clip, compact, ease, grid, keep, moved, pieces, shade, share, solid, v3 } from './shape.mjs';

const TORSO = /pelvis|spine|thigh/, ARM = /upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/;

/** Moves a point of the head: a function of its place alone, so doubled points along seams stay together. */
function face(p) {
  let [x, y, z] = p.toArray();
  const side = Math.sign(x), ax = Math.abs(x), front = ease(-0.02, 0.09, z), nose = ease(0.13, 0.155, z);
  const jaw = bell(y - 1.52, 0.03) * ease(-0.05, 0.03, z), temple = bell(y - 1.61, 0.016) * bell(ax - 0.066, 0.02) * front;
  x *= 1 + 0.02 * ease(1.5, 1.6, y) + 0.1 * jaw - 0.045 * temple;                         // broader skull and jaw, hollow temples
  z += 0.005 * bell(y - 1.558, 0.012) * bell(ax - 0.042, 0.013) * front;                  // cheekbone
  z -= 0.0045 * bell(y - 1.533, 0.012) * bell(ax - 0.05, 0.012) * front;                  // hollow under it
  { const w = bell(y - 1.502, 0.012) * bell(ax - 0.042, 0.014) * front; x += side * 0.004 * w; y -= 0.005 * w; z += 0.002 * w; } // jowls
  { const w = bell(y - 1.478, 0.02) * bell(x, 0.045) * ease(0.02, 0.1, z); z += 0.003 * w; y -= 0.008 * w; } // loose skin under the chin
  { const w = bell(y - 1.551, 0.011) * bell(x, 0.018) * nose; x += x * 0.36 * w; y -= 0.0035 * w; z += 0.0035 * w; } // a wide, drooping nose
  { const w = bell(y - 1.574, 0.012) * bell(x, 0.009) * nose; z += 0.004 * w; x += x * 0.22 * w; } // the bump on its bridge
  { const w = bell(y - 1.571, 0.0032) * bell(ax - 0.031, 0.011) * front; z += 0.0026 * w; } // bags under the eyes
  y -= 0.0022 * bell(y - 1.592, 0.0045) * bell(ax - 0.032, 0.013) * front;                // heavy lids
  z += 0.0022 * bell(y - 1.606, 0.007) * bell(x, 0.045) * front;                          // brow
  y += 0.0026 * bell(y - 1.508, 0.004) * bell(x, 0.018) * ease(0.11, 0.13, z);            // lips closed
  if (ax > 0.066 && y > 1.52 && y < 1.62) { const w = ease(0.066, 0.078, ax) * bell(y - 1.57, 0.03); x += side * 0.005 * w; y += (y - 1.576) * 0.22 * w; } // big old ears
  { const w = ease(1.52, 1.46, y); x *= 1 + 0.12 * w; z += z * 0.07 * w; }
  return v3(x, y, z);
}
function belly(point) {
  const { p } = point, t = share(point, TORSO), front = ease(-0.06, 0.09, p.z), b = bell(p.y - 1.075, 0.1) * t;
  p.z += 0.07 * b * front * bell(p.x, 0.14) - 0.01 * b * (1 - front); p.x *= 1 + 0.11 * b;
  p.z += 0.01 * bell(p.y - 1.27, 0.06) * bell(Math.abs(p.x) - 0.07, 0.05) * front * t;
}
/** Gives a mesh its own flat rectangle in metres. `src` remembers where on the avatar's picture its corner was. */
function part(name, material, mesh, metres, facts = {}) {
  const { v, t } = compact(mesh), [u0, v0] = [0, 1].map((i) => Math.min(...v.map(({ uv }) => uv[i]))), [u1, v1] = [0, 1].map((i) => Math.max(...v.map(({ uv }) => uv[i])));
  return { name, material, v: v.map((point) => ({ ...point, uv: [(point.uv[0] - u0) * metres, (point.uv[1] - v0) * metres] })), t, width: (u1 - u0) * metres, height: (v1 - v0) * metres, src: [u0, v0, metres], ...facts };
}
const bone = (name) => ({ [name]: 1 });

export function makeMan({ scene, meshes, joints }) {
  // ---- 1. a different man ----
  const skin = { v: meshes.Skin.v.map((q) => ({ ...q, p: q.p.clone() })), t: meshes.Skin.t };
  const eyes = {}, isEye = new Set();
  for (const m of pieces(skin, true)) {
    if (m.t.length !== 86) continue;
    const c = m.v.reduce((s, q) => s.add(q.p), v3()).divideScalar(m.v.length); if (c.y < 1.55) continue;
    const s = c.x > 0 ? 'l' : 'r', to = face(c), look = new Quaternion().setFromAxisAngle(v3(1, 0, 0), 0.36).premultiply(new Quaternion().setFromAxisAngle(v3(0, 1, 0), -0.24));
    for (const q of m.v) { q.p.sub(c).applyQuaternion(look).add(to); q.w = bone('head'); q.eye = s; isEye.add(q); } // he looks down at the glass
    eyes[s] = to;
  }
  if (!eyes.l || !eyes.r) throw new Error('The avatar has no eyes where they were.');
  const teeth = new Set(pieces(skin).filter((m) => m.t.length < 60).flatMap((m) => m.v));
  const seen = { v: skin.v, t: skin.t.filter((t) => !t.some((i) => teeth.has(skin.v[i]))) };
  for (const q of seen.v) if (!isEye.has(q) && q.p.y > 1.36) q.p = face(q.p);
  const shirt = { v: meshes.Shirt.v.map((q) => ({ ...q, p: q.p.clone() })), t: meshes.Shirt.t }; shirt.v.forEach(belly);
  const trousers = { v: meshes.Trousers.v.map((q) => ({ ...q, p: q.p.clone() })), t: meshes.Trousers.t }; trousers.v.forEach(belly);
  for (const q of shirt.v) if (q.p.y > 1.4) { const w = ease(1.4, 1.46, q.p.y); q.p.x *= 1 + 0.07 * w; q.p.z += (q.p.z - 0.01) * 0.09 * w; } // the collar clears his neck
  const shell = pieces(meshes.Hair, true)[0]; // the dark shell under the avatar's hair fills the open top of the skull

  // ---- 2. arms: the avatar has none under his sleeves ----
  const limbs = Object.fromEntries(['l', 'r'].map((s) => [s, { s, a: joints[`upperarm_${s}`], e: joints[`lowerarm_${s}`], w: joints[`hand_${s}`] }]));
  const hands = {}, arms = {};
  for (const { s, a, e, w } of Object.values(limbs)) {
    const d1 = e.clone().sub(a), d2 = w.clone().sub(e), l2 = d2.length(), way = d2.clone().normalize(), own = keep(seen, (q) => Math.sign(q.p.x) === Math.sign(w.x) && q.p.y < 1.05);
    const cut = clip(own, (q) => q.p.clone().sub(w).dot(way) + 0.003); hands[s] = cut.mesh;
    const rim = [...new Map(cut.rim.map((q) => [q.p.toArray().map((x) => Math.round(x * 2e4)).join(), q])).values()];
    const c = rim.reduce((sum, q) => sum.add(q.p), v3()).divideScalar(rim.length), ux = v3(0, 0, 1).cross(way).normalize(), uz = way.clone().cross(ux);
    rim.sort((p, q) => { const at = (k) => Math.atan2(k.p.clone().sub(c).dot(uz), k.p.clone().sub(c).dot(ux)); return at(p) - at(q); });
    const n = rim.length, first = rim.map((q) => q.p.clone()), r0 = first.map((p) => p.distanceTo(c)), angle = first.map((p) => Math.atan2(p.clone().sub(c).dot(uz), p.clone().sub(c).dot(ux)));
    // [upper arm 0 or forearm 1, share of the way, half width, half depth], from the wrist up into the sleeve
    const rings = [[1, 0.93, 0.0285, 0.0225], [1, 0.82, 0.0285, 0.025], [1, 0.68, 0.032, 0.03], [1, 0.52, 0.037, 0.036], [1, 0.36, 0.0415, 0.0405], [1, 0.22, 0.0435, 0.043], [1, 0.1, 0.042, 0.043], [0, 1, 0.0405, 0.043], [0, 0.9, 0.0405, 0.0435], [0, 0.78, 0.042, 0.044], [0, 0.66, 0.041, 0.042]];
    const row = (points, along) => [...points, points[0]].map((p, k) => { const [seg, t] = along, el = seg ? ease(-0.12, 0.14, t) : ease(0.86, 1.12, t), hd = seg ? ease(0.84, 1.08, t) : 0;
      return { p: p.clone(), uv: [k / n * 0.24, (seg ? 1 - t : 1 + (1 - t)) * 0.24], w: { [`upperarm_${s}`]: 1 - el, [`lowerarm_${s}`]: el * (1 - hd), [`hand_${s}`]: el * hd }, arm: 1 }; });
    const rows = [row(first, [1, (l2 - 0.003) / l2])]; rows[0].forEach((q, k) => { q.w = rim[k % n].w; });
    for (const [seg, t, rx, rz] of rings) {
      const middle = seg ? e.clone().addScaledVector(d2, t) : a.clone().addScaledVector(d1, t), blend = seg ? ease(0.72, 0.99, t) : 0;
      if (seg && t > 0.9) middle.lerp(c.clone().addScaledVector(way, -(1 - t) * l2), 0.6);
      // The hand's rim has its points bunched together. Away from the wrist they spread out evenly, or the arm looks cut from planks.
      const spread = angle.map((an, k) => an + (angle[0] + k / n * Math.PI * 2 - an) * (1 - blend));
      const ring = row(spread.map((an, k) => { const r = 1 / Math.hypot(Math.cos(an) / rx, Math.sin(an) / rz); return middle.clone().addScaledVector(ux, Math.cos(an) * (r + (r0[k] - r) * blend)).addScaledVector(uz, Math.sin(an) * (r + (r0[k] - r) * blend)); }), [seg, t]);
      if (!blend) ring.forEach((q, k) => { const an = spread[k % n]; q.n = v3().addScaledVector(ux, Math.cos(an) / rx).addScaledVector(uz, Math.sin(an) / rz).normalize(); });
      rows.push(ring);
    }
    arms[s] = { ...grid(rows), columns: n + 1 };
  }
  const armAt = (q) => { const { a, e } = limbs[q.p.x > 0 ? 'l' : 'r'], d = e.clone().sub(a); return q.p.clone().sub(a).dot(d) / d.lengthSq(); };
  const CUT = 0.72;
  let dress = keep(shirt, (q) => share(q, ARM) < 0.5 || armAt(q) < CUT); dress = compact(dress);
  for (const q of dress.v) if (share(q, ARM) > 0.45) { // the sleeve narrows to the roll
    const { a, e } = limbs[q.p.x > 0 ? 'l' : 'r'], d = e.clone().sub(a), t = armAt(q), c = a.clone().addScaledVector(d, t), o = q.p.clone().sub(c), r = o.length(), w = ease(0.3, 0.6, t);
    q.p = c.addScaledVector(o, (r * (1 - w) + Math.min(r, 0.06 + (r - 0.06) * 0.3) * w) / r);
  }

  // ---- 3. the pose ----
  const pose = solve(scene, spec, { l: compact(hands.l).v, r: compact(hands.r).v }), size = new Matrix4().makeScale(SCALE, SCALE, SCALE), D = Object.fromEntries(Object.entries(pose.delta).map(([n, m]) => [n, m.clone().multiply(size)]));
  const bend = (mesh) => { const done = new Set(); for (const q of mesh.v) if (!done.has(q)) { done.add(q); const at = v3(), one = new Vector3(); for (const [n, w] of Object.entries(q.w)) at.addScaledVector(one.copy(q.p).applyMatrix4(D[n]), w); q.p = at; } return mesh; };
  const headOnly = compact(keep(seen, (q) => q.p.y > 1.445 || (q.p.y > 1.2 && Math.abs(q.p.x) < 0.047 && q.p.z > 0))), handL = compact(hands.l), handR = compact(hands.r), bare = [headOnly, handL, handR, arms.l, arms.r];
  // Points shared by two meshes must bend once only.
  for (const m of bare) m.v = m.v.map((q) => ({ ...q, p: q.p.clone() }));
  for (const m of [...bare, dress, trousers]) bend(m);
  shade(bare);
  const head = moved(D.head), chest = moved(D.spine_03);
  const eyeAt = Object.fromEntries(Object.entries(eyes).map(([s, p]) => [`eye_${s}`, head.to(p)]));
  for (const q of headOnly.v) if (q.eye) q.w = bone(`eye_${q.eye}`);

  const parts = [];
  // ---- skin ----
  for (const m of pieces(headOnly)) {
    const y = m.v.reduce((s, q) => s + head.back(q.p).y, 0) / m.v.length, eye = m.v[0].eye, inside = !eye && (m.t.length === 490 || m.t.length === 586);
    parts.push(part(eye ? 'eye' : inside ? 'inside' : y < 1.44 ? 'chest' : 'face', eye ? 'eye' : inside ? 'inside' : 'skin', m, 0.63, { group: 'head', density: eye ? 2.4 : inside ? 0.3 : y < 1.44 ? 0.8 : 2.5, smooth: true }));
  }
  for (const [s, m] of [['l', handL], ['r', handR]]) for (const piece of pieces(m)) parts.push(part(`hand_${s}`, 'hand', piece, 0.88, { group: 'hands', density: 1.9 }));
  for (const s of ['l', 'r']) parts.push(part(`arm_${s}`, 'arm', arms[s], 1, { group: 'arms', density: 1.1, clear: true, columns: arms[s].columns }));

  // ---- scalp and hair: one shell from inside the hairline over the open crown ----
  const scalp = solid([headOnly]), hairShell = solid([bend({ v: shell.v.map((q) => ({ ...q, p: face(q.p) })), t: shell.t })]);
  { const O = v3(0, 1.6, 0.036), N = 44, R = 13, rows = [];
    const cast = (what, d) => { const h = what(head.to(O.clone().addScaledVector(d, 0.35)), head.way(d.clone().negate())); if (!h) return null; const p = head.back(h.p).sub(O); return p.dot(d) > 0 ? { r: p.length(), n: h.n } : null; };
    for (let j = 0; j <= R; j += 1) rows.push(Array.from({ length: N }, (_, k) => {
      const an = k / N * Math.PI * 2, [sx, sz] = [Math.cos(an), Math.sin(an)], low = sz > 0 ? -0.03 + 0.52 * ease(0.5, 0.85, sz) - 0.05 * bell(sz - 0.47, 0.07) : -0.03 - 0.67 * ease(0.15, 0.75, -sz);
      const el = low + (Math.PI / 2 - low) * (j / R) ** 0.95, d = v3(Math.cos(el) * sx, Math.sin(el), Math.cos(el) * sz), on = cast(scalp, d), hair = cast(hairShell, d);
      const dome = 1 / Math.hypot(d.x / 0.084, d.y / 0.1, d.z / 0.1), thick = j === 0 ? -0.0004 : j === 1 ? 0.0006 : 0.0022 * ease(1, 5, j) + 0.0006;
      return { d, el, an, r: on ? on.r + thick : hair ? hair.r - 0.007 : dome, n: j < 2 ? on?.n : undefined };
    }));
    for (let n = 0; n < 4; n += 1) for (let j = 2; j < R; j += 1) for (let k = 0; k < N; k += 1) rows[j][k].r = (rows[j][k].r * 2 + rows[j - 1][k].r + rows[j + 1][k].r + rows[j][(k + 1) % N].r + rows[j][(k + N - 1) % N].r) / 6;
    const top = rows[R].reduce((s, q) => s + q.r, 0) / N; rows[R].forEach((q) => { q.r = top; });
    const points = rows.map((row) => row.map(({ d, r, el, an, n }) => { const flatR = (Math.PI / 2 - el) * 0.1; return { p: head.to(O.clone().addScaledVector(d, r)), uv: [Math.cos(an) * flatR, Math.sin(an) * flatR], w: bone('head'), ...(n ? { n } : {}) }; }));
    parts.push(part('scalp', 'scalp', grid(points, true), 1, { group: 'head', density: 2.3 })); }
  shade([parts.at(-1)]);
  const headSolid = solid([headOnly, parts.at(-1)]);
  const onHead = (p, d) => { const h = headSolid(head.to(p), head.way(d)); return h && { p: head.back(h.p), n: h.n }; };

  // ---- loose hairs: thin opaque slivers that break the outline ----
  const inward = (n) => head.back(head.to(v3()).add(n)).normalize(); // a direction seen from the head's own space
  const slivers = [], lock = (root, way, out, length, width, tone, skew = 0, puff = 0.12) => { // all in the head's own space
    const across = way.clone().cross(out).normalize().multiplyScalar(width / 2), mid = root.clone().addScaledVector(way, length * 0.5).addScaledVector(out, length * puff + 0.0006), end = root.clone().addScaledVector(way, length).addScaledVector(out, length * skew);
    const base = slivers.length, u = 0.0008 + tone * 0.0104, n = head.way(out), point = (p, x, y) => ({ p: head.to(p), uv: [u + x * 0.0004, y * 0.012], w: bone('head'), n });
    slivers.push([point(root.clone().sub(across), -1, 0), point(root.clone().add(across), 1, 0), point(mid.clone().sub(across.clone().multiplyScalar(0.8)), -1, 0.5), point(mid.clone().add(across.clone().multiplyScalar(0.8)), 1, 0.5), point(end, 0, 1)]); return base; };
  const chance = (i, k) => noise(i * 7.31 + 0.5, k * 3.17 + 0.5, 4.5);
  // Moustache: rows of hairs from under the nose, combed out and down over the lip.
  { let i = 0; for (let row = 0; row < 5; row += 1) for (let k = 0; k <= 32; k += 1) { i += 1; const u = (k + chance(i, 1) - 0.5) / 32 * 2 - 1, a = Math.abs(u); if (a < 0.03 && row < 2) continue;
    const x = u * 0.034, y = 1.539 - row * 0.002 - 0.011 * a ** 2.2 - 0.0012 * chance(i, 2), h = onHead(v3(x, y, 0.4), v3(0, 0, -1)); if (!h) continue;
    const way = v3(Math.sign(u) * (0.15 + 0.55 * a), -1, 0.1 - 0.2 * a).normalize(); lock(h.p.add(v3(0, 0, 0.0002 + 0.0007 * (4 - row) * (1 - a * 0.7))), way, inward(h.n), 0.0095 + 0.003 * chance(i, 3) - 0.002 * a, 0.0015, chance(i, 4) * 0.6 + 0.4 * chance(i, 6), -0.05); } }
  // Eyebrows, bushy at the inner end.
  for (const s of [-1, 1]) for (let k = 0; k < 26; k += 1) { const a = k / 25, x = s * (0.0135 + 0.033 * a), y = 1.6015 + 0.0055 * Math.sin(Math.min(1, a * 1.25) * 2.1) - 0.006 * a * a + 0.0022 * (chance(k, 7 + s) - 0.5), h = onHead(v3(x, y, 0.4), v3(0, 0, -1)); if (!h) continue;
    lock(h.p, v3(s * (0.35 + a), 0.55 - 0.9 * a, 0.1).normalize(), v3(s * 0.2, 0.15, 1).normalize(), 0.0075, 0.0016, 0.15 + 0.5 * chance(k, 9 + s), 0.08); }
  // Hair standing off the temples, the back and the thin top.
  for (let i = 0; i < 170; i += 1) { const an = (i * 0.61803 % 1) * Math.PI * 2, sz = Math.sin(an), el = (sz > 0.45 ? 0.75 : sz > 0 ? 0.2 : 0.1 - 0.7 * ease(0.15, 0.75, -sz)) + (chance(i, 11) ** 1.4) * (sz > 0.45 ? 0.75 : 1), d = v3(Math.cos(el) * Math.cos(an), Math.sin(el), Math.cos(el) * sz), h = onHead(v3(0, 1.6, 0.036).addScaledVector(d, 0.35), d.clone().negate()); if (!h || el > 0.95 || sz > 0.55 || h.p.y < 1.55) continue;
    const down = v3(0, -1, -0.8 - 1.2 * Math.max(0, d.y)), way = down.addScaledVector(d, -down.dot(d)).normalize(), grey = ease(1.66, 1.6, h.p.y);
const long = 0.012 + 0.007 * chance(i, 12), far = h.p.clone().addScaledVector(way, long).sub(v3(0, 1.6, 0.036)).normalize(), tip = onHead(v3(0, 1.6, 0.036).addScaledVector(far, 0.35), far.clone().negate()); if (!tip) continue; // it lies along the head, its end a little loose
    const along = tip.p.addScaledVector(far, 0.0006 + 0.0022 * chance(i, 14) ** 2).sub(h.p); lock(h.p.addScaledVector(d, -0.0004), along.clone().normalize(), d, along.length(), 0.0009, Math.min(1, 0.05 + 0.4 * grey + 0.4 * chance(i, 13)), 0, 0.05); }
  { const v = slivers.flat(), t = slivers.flatMap((_, i) => { const b = i * 5; return [[b, b + 1, b + 2], [b + 1, b + 3, b + 2], [b + 2, b + 3, b + 4]]; }); parts.push(part('hairs', 'hairs', { v, t }, 1, { group: 'hairs', density: 5, clear: true })); }

  // ---- 4. clothes ----
  shade([dress]);
  for (const piece of pieces(dress)) if (piece.t.length > 20 && (piece.t.length !== 54 || piece.v[0].p.y > 1.03 * SCALE)) parts.push(part('shirt', piece.t.length === 54 ? 'button' : 'shirt', piece, 1.24, { group: { 54: 'buttons', 972: 'collar' }[piece.t.length] ?? 'shirt', density: piece.t.length === 54 ? 1.6 : 0.95 }));
  for (const { s, a, e } of Object.values(limbs)) { // the sleeve rolled up over itself, a little uneven
    const up = moved(D[`upperarm_${s}`]), d = e.clone().sub(a), n = d.clone().normalize(), ux = v3(0, 0, 1).cross(n).normalize(), uz = n.clone().cross(ux), sleeve = solid([keep(dress, (q) => share(q, /upperarm/) > 0.4)]), rows = [];
    const profile = [[-0.2, -0.003], [-0.195, 0.0045], [-0.15, 0.008], [-0.1, 0.0075], [-0.085, 0.0065], [-0.08, 0.0105], [-0.05, 0.013], [-0.012, 0.0125], [0.004, 0.008], [0.002, 0.002], [-0.03, -0.004], [-0.07, -0.007]];
    let run = 0;
    for (const [j, [t, o]] of profile.entries()) { if (j) run += Math.hypot((t - profile[j - 1][0]) * 0.27, o - profile[j - 1][1]);
      rows.push(Array.from({ length: 25 }, (_, k) => { const an = k / 24 * Math.PI * 2, way = ux.clone().multiplyScalar(Math.cos(an)).addScaledVector(uz, Math.sin(an)), wob = noise(Math.cos(an) * 1.7 + 5, Math.sin(an) * 1.7 + 5, t * 9 + (s === 'l' ? 3 : 8)) - 0.5, slant = 0.03 * Math.sin(an + 1);
        const c = a.clone().addScaledVector(d, Math.min(CUT + t, CUT - 0.06)), h = sleeve(up.to(c.clone().addScaledVector(way, 0.25)), up.way(way.clone().negate())), r = Math.min(0.062, Math.max(0.052, h ? up.back(h.p).sub(c).dot(way) : 0.056));
        return { p: up.to(a.clone().addScaledVector(d, CUT + t + slant * (0.4 + j * 0.05)).addScaledVector(way, r + o + wob * 0.007)), uv: [k / 24 * 0.37, run], w: bone(`upperarm_${s}`) }; })); }
    const roll = grid(rows, false, true); shade([roll]); parts.push(part('cuff', 'cuff', roll, 1, { group: 'shirt', density: 1, clear: true })); }
  const torso = (q) => share(q, ARM) < 0.35;
  { // lungi: from under the shirt to mid-thigh, where the counter hides the rest
    const body = solid([keep(dress, torso), keep(trousers, torso)]), rows = [], N = 28; let last = null;
    for (const y of [0.995, 0.975, 0.955, 0.93, 0.86, 0.76, 0.66, 0.56]) { const now = [], row = [];
      for (let k = 0; k <= N; k += 1) { const an = k / N * Math.PI * 2, way = v3(Math.cos(an), 0, Math.sin(an)), h = body(v3(0, y * SCALE, 0.02).add(way), way.clone().negate()), found = h ? Math.hypot(h.p.x, h.p.z - 0.02) + 0.007 : 0, r = Math.max(found, last ? last[k % N] * 0.975 : 0);
        if (k < N) now.push(r); const bulge = y > 0.94 ? 0.01 * Math.sin((0.995 - y) / 0.04 * Math.PI / 1.4) : 0, fold = 0.009 * ease(0.95, 0.6, y) * Math.sin(an * 7 + 1.3 * Math.sin(an * 2));
        row.push({ p: v3(0, y * SCALE, 0.02).addScaledVector(way, r + bulge + fold), uv: [k / N * 1.05, (1 - y)], w: bone('pelvis') }); }
      last = now; rows.push(row); }
    const cloth = grid(rows, false, true); shade([cloth]); parts.push(part('lungi', 'lungi', cloth, 1, { group: 'cloth', density: 0.45 })); }
  { // the towel over his left shoulder: gathered lengthwise, so it lies in soft ridges
    const under = solid([keep(dress, (q) => share(q, ARM) < 0.6)]), path = [], C = 17, width = 0.105;
    for (let y = 1.03; y < 1.24; y += 0.024) path.push([y, 0]); for (let a = 0; a <= 180; a += 9) path.push([1.24, a]); for (let y = 1.21; y > 1.05; y -= 0.026) path.push([y, 180]);
    const base = path.map(([y, a], i) => { const t = i / (path.length - 1), way = v3(0, Math.sin(a * Math.PI / 180), Math.cos(a * Math.PI / 180)); return Array.from({ length: C }, (_, c) => ({ way, u: c / (C - 1) * 2 - 1, t, b: v3(0.113 - 0.022 * ease(0, 0.45, t) + (c / (C - 1) - 0.5) * width * (1 + 0.16 * Math.sin(t * 9)), y, -0.015) })); });
    const height = base.map((row) => row.map(({ b, way }) => { const h = under(chest.to(b.clone().addScaledVector(way, 0.6)), chest.way(way.clone().negate())); return h ? chest.back(h.p).sub(b).dot(way) : 0; }));
    let lie = height.map((row, i) => row.map((_, c) => { let m = 0; for (let j = -1; j < 2; j += 1) for (let k = -1; k < 2; k += 1) m = Math.max(m, height[i + j]?.[c + k] ?? 0); return m; }));
    for (let n = 0; n < 2; n += 1) lie = lie.map((row, i) => row.map((x, c) => Math.max(height[i][c], (x * 2 + (lie[i - 1]?.[c] ?? x) + (lie[i + 1]?.[c] ?? x)) / 4)));
    lie = lie.map((row, i) => row.map((x, c) => { const side = Math.abs(c / (C - 1) * 2 - 1), own = height[i][c]; return own ? x + (Math.min(x, own + 0.007) - x) * ease(0.55, 1, side) : x; })); // the long edges hang down on the cloth below
    for (let n = 0; n < 4; n += 1) lie = lie.map((row, i) => row.map((x, c) => Math.max(height[i][c], (x + (lie[i - 1]?.[c] ?? x) + (lie[i + 1]?.[c] ?? x)) / 3)));
    const at = (i, c, lift) => { const { b, way, u, t } = base[i][c], ridge = 0.0055 * (1 + Math.sin(u * 8.2 + 1.5 * Math.sin(t * 7))) * (1 - 0.35 * Math.abs(u)) + 0.004 * noise(u * 3 + 9, t * 13); return chest.to(b.clone().addScaledVector(way, lie[i][c] + 0.004 + ridge * (lift ? 1 : 0.2) + lift)); };
    const w = bone('spine_03'), run = (i) => i * 0.0265, n = path.length, rows = Array.from({ length: n }, (_, i) => [ // edges turned under give it thickness
      { p: at(i, 0, -0.003), uv: [0, run(i)], w }, ...Array.from({ length: C }, (__, c) => ({ p: at(i, c, 0.0045), uv: [0.012 + c / (C - 1) * 0.17, run(i)], w })), { p: at(i, C - 1, -0.003), uv: [0.194, run(i)], w }]);
    const fall = (row, by) => row.map((q) => ({ ...q, p: q.p.clone().addScaledVector(v3(0, -1, 0), by + 0.006 * noise(q.uv[0] * 70, by * 99)) }));
    const front = fall(rows[0], 0.018).map((q) => ({ ...q, uv: [q.uv[0], -0.02] })); const cloth = grid([front, ...rows], false, true); shade([cloth]);
    parts.push(part('towel', 'towel', cloth, 1, { group: 'cloth', density: 1.05 })); }
  return { parts, joints: { ...Object.fromEntries(['pelvis', 'spine_01', 'spine_03', 'neck_01', 'head', ...['l', 'r'].flatMap((s) => [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`])].map((n) => [n, pose.P(n)])), ...eyeAt }, head: D.head, chest: D.spine_03, reach: pose.reach, gaps: pose.gaps };
}
