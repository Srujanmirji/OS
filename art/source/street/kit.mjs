/**
 * Shapes for the stall, the auto and other street things. Every surface is a patch with its own flat rectangle in metres,
 * so `bake.mjs` can give each one its own piece of a texture. Metres, y up, +z is the front.
 */
import { ShapeUtils, Vector2 } from 'three';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(...a);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** Moves for `place`: turn is about y, tilt about x, roll about z, applied in the order roll, tilt, turn, then the shift. */
export function matrix({ at = [0, 0, 0], turn = 0, tilt = 0, roll = 0, scale = 1 } = {}) {
  const [cy, sy, cx, sx, cz, sz] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  // Ry * Rx * Rz * S
  const r = [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
  return { r, s, at };
}
const point = (m, p) => { const q = [p[0] * m.s[0], p[1] * m.s[1], p[2] * m.s[2]]; return [0, 1, 2].map((i) => m.r[i * 3] * q[0] + m.r[i * 3 + 1] * q[1] + m.r[i * 3 + 2] * q[2] + m.at[i]); };
const normal = (m, n) => { const q = [n[0] / m.s[0], n[1] / m.s[1], n[2] / m.s[2]]; return unit([0, 1, 2].map((i) => m.r[i * 3] * q[0] + m.r[i * 3 + 1] * q[1] + m.r[i * 3 + 2] * q[2])); };

/** Moves a list of patches. Mirrored scales turn the triangles round, so faces still look outward. */
export function place(patches, move) {
  const m = move.r ? move : matrix(move);
  const flips = m.s[0] * m.s[1] * m.s[2] < 0;
  return patches.map((patch) => ({
    ...patch,
    positions: patch.positions.map((p) => point(m, p)), normals: patch.normals.map((n) => normal(m, n)),
    triangles: flips ? patch.triangles.map(([a, b, c]) => [a, c, b]) : patch.triangles,
  }));
}
/** The same thing in several places, sharing one piece of texture. The first place is the one whose shading is baked. */
export function repeat(patches, moves) {
  return patches.flatMap((patch) => {
    const copies = moves.map((move) => place([patch], move)[0]);
    return [{ ...copies[0], twins: copies.slice(1) }];
  });
}
/** The left half mirrored to the right, with its own shading. */
export const both = (patches) => [...patches, ...place(patches, { scale: [-1, 1, 1] })];
/** Extra facts for the painter, such as `{ tag: 'lip' }`, a `density` for finer texture, or `skip` for parts the far model leaves out. */
export const note = (patches, facts) => patches.map((patch) => ({ ...patch, ...facts }));

/**
 * A curved sheet. `at(u, v)` gives the place for u and v from 0 to 1. `us` and `vs` are counts or lists of stops.
 * Faces look along du x dv. Normals come from the shape itself, so few triangles still shade smoothly.
 */
export function sheet(material, us, vs, at, facts = {}) {
  const stops = (list) => (Array.isArray(list) ? list : Array.from({ length: list + 1 }, (_, i) => i / list));
  const [U, V] = [stops(us), stops(vs)];
  const positions = [], normals = [], uvs = [];
  const e = 1e-4;
  for (const v of V) for (const u of U) {
    positions.push(at(u, v));
    const slope = (du, dv) => sub(at(Math.min(1, u + du), Math.min(1, v + dv)), at(Math.max(0, u - du), Math.max(0, v - dv)));
    let n = cross(slope(e, 0), slope(0, e));
    // At a pole one direction vanishes; look a little way in.
    if (len(n) < 1e-13) { const [a, b] = [mix(u, 0.5, 0.02), mix(v, 0.5, 0.02)]; n = cross(sub(at(a + e, b), at(a - e, b)), sub(at(a, b + e), at(a, b - e))); }
    normals.push(unit(facts.flip ? n.map((x) => -x) : n));
  }
  const nu = U.length, nv = V.length;
  const span = (a, b) => len(sub(positions[a], positions[b]));
  let width = 0, height = 0;
  for (let j = 0; j < nv; j += 1) { let row = 0; for (let i = 1; i < nu; i += 1) row += span(j * nu + i, j * nu + i - 1); width = Math.max(width, row); }
  for (let i = 0; i < nu; i += 1) { let column = 0; for (let j = 1; j < nv; j += 1) column += span(j * nu + i, (j - 1) * nu + i); height = Math.max(height, column); }
  for (const v of V) for (const u of U) uvs.push([u * width, v * height]);
  const triangles = [];
  for (let j = 0; j + 1 < nv; j += 1) for (let i = 0; i + 1 < nu; i += 1) {
    const [a, b, c, d] = [j * nu + i, j * nu + i + 1, (j + 1) * nu + i, (j + 1) * nu + i + 1];
    for (const t of [[a, b, d], [a, d, c]]) {
      if (len(cross(sub(positions[t[1]], positions[t[0]]), sub(positions[t[2]], positions[t[0]]))) < 1e-10) continue;
      triangles.push(facts.flip ? [t[0], t[2], t[1]] : t);
    }
  }
  return [{ material, positions, normals, uvs, triangles, width, height, ...facts }];
}

/** A flat polygon in the x-y plane at z, facing +z (or -z with `back`). `holes` are more outlines. */
export function flat(material, outline, z = 0, { back = false, holes = [], ...facts } = {}) {
  const rings = [outline, ...holes].map((ring) => ring.map(([x, y]) => new Vector2(x, y)));
  if (ShapeUtils.isClockWise(rings[0])) rings[0].reverse();
  rings.slice(1).forEach((ring) => { if (!ShapeUtils.isClockWise(ring)) ring.reverse(); });
  const all = rings.flat();
  const [x0, y0] = [Math.min(...all.map((p) => p.x)), Math.min(...all.map((p) => p.y))];
  const [x1, y1] = [Math.max(...all.map((p) => p.x)), Math.max(...all.map((p) => p.y))];
  const faces = ShapeUtils.triangulateShape(rings[0], rings.slice(1));
  return [{
    material, width: x1 - x0, height: y1 - y0,
    positions: all.map((p) => [p.x, p.y, z]), normals: all.map(() => [0, 0, back ? -1 : 1]),
    uvs: all.map((p) => [back ? x1 - p.x : p.x - x0, p.y - y0]),
    triangles: faces.map(([a, b, c]) => (back ? [a, c, b] : [a, b, c])), ...facts,
  }];
}

/** A box with rounded edges, `size` over everything, centred on `at`. `faces` can leave some out, e.g. '+y-y+x-x+z'. */
export function box(material, [w, h, d], [x, y, z] = [0, 0, 0], radius = 0.008, { steps = 2, faces = '+x-x+y-y+z-z', cuts = 1, ...facts } = {}) {
  const half = [w / 2, h / 2, d / 2];
  const r = Math.min(radius, ...half.map((v) => v * 0.98));
  // Rows across a face: close together round the edge, then straight over the middle.
  const rows = (size) => {
    const curve = Array.from({ length: steps + 1 }, (_, i) => r * i / steps);
    const middle = Array.from({ length: cuts - 1 }, (_, i) => r + (size - 2 * r) * (i + 1) / cuts);
    return [...new Set([...curve, ...middle, ...curve.map((v) => size - v).reverse()].map((v) => v / size))];
  };
  const axes = { '+x': [2, 1, 0, -1, 1], '-x': [2, 1, 0, 1, -1], '+y': [0, 2, 1, 1, 1, -1], '-y': [0, 2, 1, 1, -1, 1], '+z': [0, 1, 2, 1, 1], '-z': [0, 1, 2, -1, -1] };
  return faces.match(/[+-][xyz]/g).flatMap((face) => {
    const [a, b, c, su, side, sv = 1] = axes[face];
    return sheet(material, rows(half[a] * 2), rows(half[b] * 2), (u, v) => {
      const p = [0, 0, 0];
      p[a] = su * (u * 2 - 1) * half[a]; p[b] = sv * (v * 2 - 1) * half[b]; p[c] = side * half[c];
      const core = p.map((value, i) => Math.max(-half[i] + r, Math.min(half[i] - r, value)));
      const out = unit(p.map((value, i) => value - core[i]));
      return core.map((value, i) => value + out[i] * r + [x, y, z][i]);
    }, { face, ...facts });
  });
}

/** Turned on a lathe about y: `profile` is [radius, y] from the bottom up the outside. Sharp corners stay sharp; the rest is smooth. */
export function lathe(material, profile, sides = 24, { smooth = 0.6, arc = TAU, start = 0, cuts = 1, ...facts } = {}) {
  const runs = [[profile[0]]];
  for (let i = 1; i < profile.length; i += 1) {
    runs.at(-1).push(profile[i]);
    const [p, q, s] = [profile[i - 1], profile[i], profile[i + 1]];
    if (!s) break;
    const bend = Math.abs(Math.atan2(s[1] - q[1], s[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]));
    if (Math.min(bend, TAU - bend) > smooth) runs.push([q]);
  }
  return runs.flatMap((run) => {
    const along = curve(run.map(([r, y]) => [r, y, 0]));
    const rows = (run.length - 1) * (run.length > 2 ? cuts : 1), stops = Array.from({ length: rows + 1 }, (_, i) => i / rows);
    return sheet(material, sides, stops, (u, v) => {
      const [r, y] = along(v);
      const angle = start + u * arc;
      return [Math.sin(angle) * r, y, Math.cos(angle) * r];
    }, facts);
  });
}

/** A smooth line through points: `curve(points)(t)`. Two points make a straight one. */
export function curve(points, closed = false) {
  const n = points.length;
  const pick = (i) => points[closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))];
  return (t) => {
    const f = Math.max(0, Math.min(1, t)) * (closed ? n : n - 1);
    const i = Math.min(Math.floor(f), (closed ? n : n - 1) - 1), k = f - i;
    const [a, b, c, d] = [pick(i - 1), pick(i), pick(i + 1), pick(i + 2)];
    return b.map((_, axis) => {
      const m0 = !closed && i === 0 ? c[axis] - b[axis] : (c[axis] - a[axis]) / 2;
      const m1 = !closed && i === n - 2 ? c[axis] - b[axis] : (d[axis] - b[axis]) / 2;
      const [k2, k3] = [k * k, k * k * k];
      return (2 * k3 - 3 * k2 + 1) * b[axis] + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * c[axis] + (k3 - k2) * m1;
    });
  };
}

/** A pipe or wire along points. `radius` may be a function of the way along. `bend` false keeps straight legs between points. */
export function tube(material, points, radius, { sides = 10, along, caps = true, closed = false, bend = true, ...facts } = {}) {
  if (!bend) return points.slice(1).flatMap((p, i) => tube(material, [points[i], p], radius, { sides, along: 1, caps, ...facts }));
  const line = curve(points, closed);
  const segments = along ?? (points.length === 2 ? 1 : points.length * 5);
  const size = typeof radius === 'function' ? radius : () => radius;
  // Carry one side direction along the line, so the pipe never twists.
  const rings = [];
  let side = null;
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const ahead = unit(sub(line(Math.min(1, t + 1e-3)), line(Math.max(0, t - 1e-3))));
    if (!side) side = unit(cross(ahead, Math.abs(ahead[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    side = unit(cross(cross(ahead, side), ahead));
    rings.push({ at: line(t), side, up: cross(ahead, side), ahead });
  }
  const ring = (v) => {
    const f = v * segments, i = Math.min(segments - 1, Math.floor(f)), k = f - i;
    const blend = (key) => rings[i][key].map((value, axis) => mix(value, rings[i + 1][key][axis], k));
    return { at: blend('at'), side: blend('side'), up: blend('up') };
  };
  const wall = sheet(material, sides, segments, (u, v) => {
    const { at, side: s, up } = ring(v), a = u * TAU, r = size(v);
    return at.map((value, i) => value + (Math.cos(a) * s[i] + Math.sin(a) * up[i]) * r);
  }, facts);
  if (!caps || closed) return wall;
  const cap = (v, back) => sheet(material, sides, [0, 1], (u, k) => {
    const { at, side: s, up } = ring(v), a = u * TAU, r = size(v) * (back ? k : 1 - k);
    return at.map((value, i) => value + (Math.cos(a) * s[i] + Math.sin(a) * up[i]) * r);
  }, { ...facts, lid: true });
  // A lid's normal is the way the pipe points.
  const face = (patches, direction) => patches.map((patch) => {
    const [a, b, c] = patch.triangles[0].map((i) => patch.positions[i]);
    const way = cross(sub(b, a), sub(c, a));
    const turned = way[0] * direction[0] + way[1] * direction[1] + way[2] * direction[2] < 0;
    return { ...patch, normals: patch.normals.map(() => direction), triangles: turned ? patch.triangles.map(([p, q, r]) => [p, r, q]) : patch.triangles };
  });
  return [...wall, ...face(cap(0, true), rings[0].ahead.map((x) => -x)), ...face(cap(1, false), rings.at(-1).ahead)];
}

/** Skin over ribs: each rib is a list of points, all of one length. `closed` joins each rib's ends. Smooth both ways unless `straight`. */
export function loft(material, ribs, us, vs, { closed = false, straight = false, ...facts } = {}) {
  const lines = ribs.map((rib) => curve(rib, closed));
  return sheet(material, us, vs, (u, v) => {
    const here = lines.map((line) => line(u));
    if (!straight) return curve(here)(v);
    const f = v * (here.length - 1), i = Math.min(here.length - 2, Math.floor(f));
    return here[i].map((value, axis) => mix(value, here[i + 1][axis], f - i));
  }, facts);
}

/** Rounds the corners of an outline. `radii` is one size, or one for each corner. */
export function rounded(outline, radii, steps = 4) {
  return outline.flatMap((corner, i) => {
    const [before, after] = [outline.at(i - 1), outline[(i + 1) % outline.length]];
    const size = Array.isArray(radii) ? radii[i] ?? 0 : radii;
    const [a, b] = [before, after].map(([x, y]) => { const l = Math.hypot(x - corner[0], y - corner[1]); return [(x - corner[0]) / l, (y - corner[1]) / l, l]; });
    const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
    if (!size || angle > 3.1) return [corner];
    const reach = Math.min(size / Math.tan(angle / 2), a[2] * 0.49, b[2] * 0.49);
    const [p, q] = [a, b].map(([x, y]) => [corner[0] + x * reach, corner[1] + y * reach]);
    return Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps, s = 1 - t;
      return [s * s * p[0] + 2 * s * t * corner[0] + t * t * q[0], s * s * p[1] + 2 * s * t * corner[1] + t * t * q[1]];
    });
  });
}

/** A plate cut to an outline in x-y and `depth` thick about z = 0, with its edges rolled over by `bevel`. */
export function plate(material, outline, depth, { bevel = 0.004, holes = [], steps = 2, sharp = 0.7, back = true, ...facts } = {}) {
  const ring = outline.map((p) => new Vector2(...p));
  const line = ShapeUtils.isClockWise(ring) ? [...outline].reverse() : outline;
  const n = line.length;
  const way = (i) => { const [a, b] = [line[i % n], line[(i + 1) % n]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
  const outward = line.map((_, i) => { const [p, q] = [way((i + n - 1) % n), way(i)]; const s = [p[0] + q[0], p[1] + q[1]], k = Math.max(0.35, (s[0] * s[0] + s[1] * s[1]) / 2); return [s[0] / k, s[1] / k]; });
  const inset = line.map(([x, y], i) => [x - outward[i][0] * bevel, y - outward[i][1] * bevel]);
  const half = depth / 2;
  const corner = (i) => { const [p, q] = [way((i + n - 1) % n), way(i)]; return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1]))) > sharp; };
  const starts = line.map((_, i) => i).filter(corner);
  const first = starts[0] ?? 0;
  const runs = [];
  for (let k = 0; k < n; k += 1) { const i = (first + k) % n; if (k === 0 || corner(i)) runs.push([i]); runs.at(-1).push((i + 1) % n); }
  const profile = [...Array.from({ length: steps + 1 }, (_, i) => i / steps * Math.PI / 2).map((a) => [Math.sin(a), -half + bevel * (1 - Math.cos(a))]), ...Array.from({ length: steps + 1 }, (_, i) => (1 - i / steps) * Math.PI / 2).map((a) => [Math.sin(a), half - bevel * (1 - Math.cos(a))])];
  const sides = runs.flatMap((run) => {
    const lengths = [0];
    run.slice(1).forEach((i, k) => lengths.push(lengths[k] + Math.hypot(line[i][0] - line[run[k]][0], line[i][1] - line[run[k]][1])));
    const total = lengths.at(-1) || 1;
    const spot = (u) => { const f = u * total; let k = 1; while (k < lengths.length - 1 && lengths[k] < f) k += 1; return [run[k - 1], run[k], (f - lengths[k - 1]) / (lengths[k] - lengths[k - 1] || 1)]; };
    return sheet(material, lengths.map((l) => l / total), profile.map((_, i) => i / (profile.length - 1)), (u, v) => {
      const [i, j, t] = spot(u), f = v * (profile.length - 1), a = Math.min(profile.length - 2, Math.floor(f)), k = f - a;
      const [out, z] = [mix(profile[a][0], profile[a + 1][0], k), mix(profile[a][1], profile[a + 1][1], k)];
      const at = (index) => [mix(inset[index][0], line[index][0], out), mix(inset[index][1], line[index][1], out)];
      const [p, q] = [at(i), at(j)];
      return [mix(p[0], q[0], t), mix(p[1], q[1], t), z];
    }, { ...facts, rim: true });
  });
  return [...flat(material, inset, half, { holes, ...facts }), ...(back ? flat(material, inset, -half, { holes, back: true, ...facts }) : []), ...sides];
}

export const triangleCount = (patches) => patches.reduce((sum, patch) => sum + patch.triangles.length * (1 + (patch.twins?.length ?? 0)), 0);
