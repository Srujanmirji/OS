/* global URL, process, console */
/**
 * Builds the tea seller from the project's own CC0 avatar: a different man, posed, dressed, painted on one picture, in three sizes.
 *   node art/source/street/seller/build.mjs [folder] [picture size]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { Bone, Group, Vector3 } from 'three';
import { HELD, SELLER_BONES, TEA, moveSeller } from '../../../../src/universe/sellerMotion.ts';
import { bake, ramp } from '../bake.mjs';
import { openStudio } from '../pack.mjs';
import { openAvatar, openPictures } from './avatar.mjs';
import { makeBrushes } from './brushes.mjs';
import { writeSeller } from './glb.mjs';
import { makeMan } from './man.mjs';
import { makeGlass, makeProps, makeThread } from './props.mjs';

const folder = process.argv[2] ?? fileURLToPath(new URL('../../../exports/universe/street/', import.meta.url)), size = Number(process.argv[3] ?? 2048);
/** Most triangles each group of parts may keep, near and on phones. */
const BUDGET = { head: [3350, 1180], hands: [2100, 560], arms: [1000, 200], shirt: [1500, 590], collar: [460, 230], buttons: [220, 0], cloth: [900, 300], hairs: [960, 240], props: [1080, 360] };
/** The far man, part by part. */
const FAR = [[/^(face|scalp|chest)$/, 118], [/^hand_l$/, 46], [/^hand_r$/, 48], [/^arm_l$/, 14], [/^arm_r$/, 14], [/^(shirt|cuff)$/, 86], [/^towel$/, 26], [/^lungi$/, 14], [/^kettle$/, 60], [/^stream$/, 6]];
const started = Date.now(), v3 = (p) => new Vector3(...p);
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready, mkdir(folder, { recursive: true })]);

const avatar = await openAvatar(), read = await openPictures(['skin-base', 'skin-normal', 'shirt-normal']);
const man = makeMan(avatar), forehead = [0, 1, 2].map((c) => { let sum = 0; for (let i = 0; i < 100; i += 1) sum += read['skin-base'](0.43 + (i % 10) * 0.01, 0.895 + Math.floor(i / 10) * 0.004)[c]; return sum / 100; });

// ---- points and their patches ----
const wristAt = Object.fromEntries(['l', 'r'].map((s) => [s, { at: man.joints[`hand_${s}`], way: man.joints[`hand_${s}`].clone().sub(man.joints[`lowerarm_${s}`]).normalize() }]));
const parents = avatar.parents, boss = (n) => { while (n && !SELLER_BONES.includes(n)) n = parents[n]; return n ?? 'pelvis'; };
const fromKit = (patches, group) => patches.map((patch) => ({ ...patch, group, v: patch.positions.map((p, i) => ({ p: v3(p), n: v3(patch.normals[i]), uv: patch.uvs[i], w: patch.bone ? { [patch.bone]: 1 } : { lowerarm_r: 0.5, hand_r: 0.5 } })), t: patch.triangles }));
const parts = [...man.parts, ...fromKit(makeProps(), 'props'), ...fromKit(makeThread(man.parts.find(({ name }) => name === 'arm_r')), 'hands')];
const patches = parts.map((part) => ({
  ...part, positions: part.v.map(({ p }) => p.toArray()), normals: part.v.map(({ n }) => n.toArray()), uvs: part.v.map(({ uv }) => uv), triangles: part.t,
  ...(part.material === 'hand' ? { wrist: ({ x, y, z }) => { const { at, way } = wristAt[part.name.at(-1)]; return ramp(0.035, 0.004, (x - at.x) * way.x + (y - at.y) * way.y + (z - at.z) * way.z); } } : {}),
}));

// ---- the picture ----
const brushes = makeBrushes({ read, head: man.head, forehead });
const baked = await bake(patches, brushes, { size, rays: size > 1024 ? 48 : 16, reach: 0.35 });
// The avatar's own folds, knuckles and pores come from his normal pictures: a second pass copies them, then the two are joined.
const NORMALS = { skin: 'skin-normal', hand: 'skin-normal', shirt: 'shirt-normal' }, copy = (spot) => { const { patch, id, ny } = spot; spot.rough = id / 255; spot.metal = Math.max(0, Math.min(1, 0.38 + 0.3 * ramp(-0.3, 1, ny) - 0.22 * Math.exp(-(((ny + 0.12) / 0.18) ** 2)) + 0.4 * Math.exp(-(((ny - 0.5) / 0.16) ** 2)))); /* a made-up reflection for phones */ if (!NORMALS[patch.material]) { spot.colour = [0.5, 0.5, 1]; return; } const [u, v, metres] = patch.src; spot.colour = read[NORMALS[patch.material]](u + spot.u / metres, v + spot.v / metres); };
const own = await bake(patches, Object.fromEntries(Object.keys(brushes).map((name) => [name, copy])), { size, rays: 1, reach: 0.01 });
const lying = patches.map((_, id) => turned(id));
function turned(id) { // a chart laid on its side has its width along the picture's height
  const xs = baked.uvs[id].map(([x]) => x), wide = (Math.max(...xs) - Math.min(...xs)) * size, { uvs } = patches[id], us = uvs.map(([u]) => u), vs = uvs.map(([, v]) => v), [w, h] = [Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)], ys = baked.uvs[id].map(([, y]) => y), high = (Math.max(...ys) - Math.min(...ys)) * size;
  return Math.abs(wide / high - h / w) < Math.abs(wide / high - w / h);
}
for (let i = 0; i < size * size; i += 1) {
  const id = own.orm[i * 4 + 1]; let [a, b] = [own.base[i * 4] / 127.5 - 1, own.base[i * 4 + 1] / 127.5 - 1]; if (Math.abs(a) < 0.012 && Math.abs(b) < 0.012) continue;
  if (lying[id]) [a, b] = [-b, -a];
  const x = baked.normal[i * 4] / 127.5 - 1 + a, y = baked.normal[i * 4 + 1] / 127.5 - 1 + b, z = Math.max(0.2, baked.normal[i * 4 + 2] / 127.5 - 1), l = Math.hypot(x, y, z);
  baked.normal[i * 4] = (x / l * 0.5 + 0.5) * 255; baked.normal[i * 4 + 1] = (y / l * 0.5 + 0.5) * 255; baked.normal[i * 4 + 2] = (z / l * 0.5 + 0.5) * 255;
}

// ---- fewer triangles ----
const points = [], groups = {};
parts.forEach((part, id) => { const base = points.length; part.v.forEach((q, i) => { const joints = {}; for (const [n, w] of Object.entries(q.w)) { const b = boss(n); joints[b] = (joints[b] ?? 0) + w; } const [u, v] = baked.uvs[id][i]; points.push({ p: q.p, n: q.n, uv: [u, 1 - v], joints: Object.entries(joints) }); }); (groups[part.group] ??= []).push(...part.t.flatMap((f) => f.map((i) => i + base))); });
const place = Float32Array.from(points.flatMap(({ p }) => p.toArray())), extra = Float32Array.from(points.flatMap(({ n, uv }) => [...n.toArray(), ...uv]));
const report = {}, thin = (list, triangles, flags = [], weights = [0.4, 0.4, 0.4, 1.2, 1.2]) => { if (list.length / 3 <= triangles) return list; const [out] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(list), place, 3, extra, 5, weights, null, triangles * 3, 1, flags); return [...out]; };
// The lining of his shirt front faces inwards. Thinned for phones, it would show through as a dark chip.
const outside = (list) => list.filter((_, i) => { const face = Math.floor(i / 3) * 3; return ![0, 1, 2].every((k) => { const { p, n } = points[list[face + k]]; return p.z > 0.06 && n.z < -0.4; }); });
const levels = [0, 1].map((level) => Object.entries(BUDGET).flatMap(([group, budget]) => { const list = !budget[level] ? [] : group === 'hairs' ? sliver(groups.hairs, budget[level]) : thin(level && group === 'shirt' ? outside(groups[group]) : groups[group], budget[level]); (report[group] ??= [groups[group].length / 3]).push(list.length / 3); return list; }));
/** Loose hairs are left out whole, never half. */
function sliver(list, triangles) { const n = list.length / 9, wanted = Math.min(n, Math.floor(triangles / 3)); return Array.from({ length: wanted }, (_, i) => Math.floor(i * n / wanted)).flatMap((i) => list.slice(i * 9, i * 9 + 9)); }

// ---- bones, and the far man in the pose people see at rest ----
const TREE = { pelvis: null, spine_01: 'pelvis', spine_03: 'spine_01', neck_01: 'spine_03', head: 'neck_01', eye_l: 'head', eye_r: 'head', upperarm_l: 'spine_03', lowerarm_l: 'upperarm_l', hand_l: 'lowerarm_l', upperarm_r: 'spine_03', lowerarm_r: 'upperarm_r', hand_r: 'lowerarm_r', kettle: null, glass: null, stream: null, tea: 'glass' };
const joints = { ...man.joints, kettle: v3(HELD.grip), glass: v3(HELD.glass), stream: v3(HELD.spout), tea: v3(HELD.glass).add(new Vector3(0, TEA.foot, 0)) };
const bones = SELLER_BONES.map((name) => ({ name, parent: TREE[name], at: joints[name] }));
const live = Object.fromEntries(SELLER_BONES.map((name) => [name, new Bone()])), root = new Group();
for (const { name, parent, at } of bones) { live[name].position.copy(at); if (parent) live[name].position.sub(joints[parent]); (live[parent] ?? root).add(live[name]); }
moveSeller(live, 0, true); root.updateMatrixWorld(true);
const still = points.map(({ p, n, uv, joints: list }) => { const at = new Vector3(), way = new Vector3(), one = new Vector3(); for (const [b, w] of list) { at.addScaledVector(one.copy(p).sub(joints[b]).applyMatrix4(live[b].matrixWorld), w); way.addScaledVector(one.copy(n).transformDirection(live[b].matrixWorld), w); } return { p: at, n: way.normalize(), uv }; });
const farPoints = [], farList = []; { let base = 0; const starts = parts.map((part) => (base += part.v.length) - part.v.length);
  for (const [names, triangles] of FAR) {
    // One closed skin first, seams and all; then every triangle takes its picture from the one chart it lies nearest to.
    const members = parts.flatMap((part, id) => (names.test(part.name) && part.material !== 'inside' ? [id] : [])), welded = new Map(), where = [], list = [], corner = (i) => { const p = still[i].p.toArray(), key = p.map((x) => Math.round(x * 1500)).join(); if (!welded.has(key)) { welded.set(key, where.length / 3); where.push(...p); } return welded.get(key); };
    for (const id of members) for (const f of parts[id].t) { const t = f.map((i) => corner(i + starts[id])); if (new Set(t).size === 3) list.push(...t); }
    const spots = Float32Array.from(where); let [out] = MeshoptSimplifier.simplify(Uint32Array.from(list), spots, 3, triangles * 3, 1, ['Prune']); if (out.length > triangles * 4.5) [out] = MeshoptSimplifier.simplifySloppy(Uint32Array.from(list), spots, 3, null, triangles * 3, 1);
    const large = members.filter((id) => parts[id].t.length > 60 || parts[id].group === 'props'), charts = large.length ? large : members;
    const nearest = (p, ids) => { let best = [9, 0, 0]; for (const id of ids) for (let i = starts[id]; i < starts[id] + parts[id].v.length; i += 1) { const d = still[i].p.distanceToSquared(p); if (d < best[0]) best = [d, id, i]; } return best; };
    for (let i = 0; i < out.length; i += 3) {
      const c = [0, 1, 2].map((k) => new Vector3().fromArray(spots, out[i + k] * 3)), [, id, hub] = nearest(c[0].clone().add(c[1]).add(c[2]).divideScalar(3), charts), on = c.map((p) => still[nearest(p, [id])[2]]), scale = baked.density * (parts[id].density ?? 1) / size;
      const torn = [0, 1, 2].some((k) => { const a = on[k].uv, b = on[(k + 1) % 3].uv, long = Math.hypot(a[0] - b[0], a[1] - b[1]) / scale, real = c[k].distanceTo(c[(k + 1) % 3]); return long > real * 1.8 + 0.01 || long < real * 0.4 - 0.01; });
      let uv = on.map((q) => q.uv);
      if (torn) { // it would cross a seam of the picture: carry on from its middle instead
        const f = parts[id].t.find((t) => t.includes(hub - starts[id])).map((k) => still[k + starts[id]]), [e1, e2] = [f[1].p.clone().sub(f[0].p), f[2].p.clone().sub(f[0].p)], [a, b, d] = [e1.dot(e1), e1.dot(e2), e2.dot(e2)], det = a * d - b * b || 1e-12;
        const all = still.slice(starts[id], starts[id] + parts[id].v.length).map((q) => q.uv), edge = [0, 1].map((k) => [Math.min(...all.map((q) => q[k])), Math.max(...all.map((q) => q[k]))]);
        uv = c.map((p) => { const r = p.clone().sub(f[0].p), [x, y] = [r.dot(e1), r.dot(e2)], [g, h] = [(d * x - b * y) / det, (a * y - b * x) / det]; return [0, 1].map((k) => Math.max(edge[k][0], Math.min(edge[k][1], f[0].uv[k] + g * (f[1].uv[k] - f[0].uv[k]) + h * (f[2].uv[k] - f[0].uv[k])))); });
      }
      const mean = on.reduce((sum, q) => sum.add(q.n), new Vector3()).normalize(); // the inside of a lip faces the wrong way
      c.forEach((p, k) => { farList.push(farPoints.length); farPoints.push({ p, n: on[k].n.dot(mean) < 0.4 ? mean : on[k].n, uv: uv[k] }); });
    }
    (report.far ??= []).push(out.length / 3);
  } }
const used = (all, lists) => { const map = new Map(), out = []; const next = lists.map((list) => list.map((i) => { if (!map.has(i)) { map.set(i, out.length); out.push(all[i]); } return map.get(i); })); return { out, next }; };
const far_ = [], near = used(points, levels), shared = new Map(), far = { out: [], next: [farList.map((i) => { const q = farPoints[i], key = [...q.p.toArray(), ...q.uv].map((x) => Math.round(x * 4e3)).join(); if (!shared.has(key)) { shared.set(key, far_.length); far_.push(q); } return shared.get(key); })] }; far.out = far_;
const tumbler = makeGlass()[0], tumblerPoints = tumbler.positions.map((p, i) => ({ p: v3(p), n: v3(tumbler.normals[i]) }));
const glb = writeSeller(bones, [
  { name: 'seller', points: near.out, list: near.next[0], skinned: true }, { name: 'seller_phone', points: near.out, list: near.next[1], skinned: true },
  { name: 'seller_far', points: far.out, list: far.next[0] }, { name: 'seller_glass', points: tumblerPoints, list: tumbler.triangles.flat(), parent: 'glass', plain: true },
]);

// ---- files ----
const plain = baked.base.slice(); for (let i = 0; i < size * size; i += 1) { const metal = baked.orm[i * 4 + 2] / 255, k = (0.35 + 0.65 * baked.orm[i * 4] / 255) * (1 - metal + metal * own.orm[i * 4 + 2] / 255 * 1.15); for (let c = 0; c < 3; c += 1) plain[i * 4 + c] *= k; }
const studio = await openStudio(), files = { 'seller.glb': glb, 'seller-d.webp': await studio.webp(baked.base, size, size, 0.86), 'seller-arm.webp': await studio.webp(baked.orm, size, size / 2, 0.86), 'seller-n.webp': await studio.webp(baked.normal, size, size, 0.86), 'seller-low.webp': await studio.webp(plain, size, 1024, 0.82) };
await studio.close(); await Promise.all(Object.entries(files).map(([name, data]) => writeFile(`${folder}/${name}`, data)));
console.log(JSON.stringify({ seconds: (Date.now() - started) / 1000, density: Math.round(baked.density), reach: man.reach, gaps: man.gaps, groups: report, triangles: { near: levels[0].length / 3, phone: levels[1].length / 3, far: farList.length / 3, glass: tumbler.triangles.length }, points: { near: near.out.length, far: far.out.length }, bytes: Object.fromEntries(Object.entries(files).map(([name, data]) => [name, data.length])) }));
