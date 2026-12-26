/** What he holds: a dented aluminium kettle, the glass, the tea in it and the thin stream. */
import { Vector3 } from 'three';
import { HELD, STREAM, TEA } from '../../../../src/universe/sellerMotion.ts';
import { fbm } from '../bake.mjs';
import { TAU, curve, lathe, note, place, sheet, tube } from '../kit.mjs';

export const TILT = 55 * Math.PI / 180;
/** In the kettle's own space, spout along +x: the middle of its lip, and the part of the handle he holds. Turned by TILT they meet HELD. */
const LIP = [0.15, 0.06], GRIP = [-0.035, 0.14];
const [c, s] = [Math.cos(TILT), Math.sin(TILT)], turned = ([x, y]) => [x * c + y * s, y * c - x * s];
const middle = [HELD.spout[0] - turned(LIP)[0], HELD.spout[1] - turned(LIP)[1], HELD.spout[2]];
{ const g = turned(GRIP), off = Math.hypot(middle[0] + g[0] - HELD.grip[0], middle[1] + g[1] - HELD.grip[1]); if (off > 0.002) throw new Error(`The handle misses his hand by ${off} m`); }

/** Years of knocks: broad flat places and two real dents. */
const knocks = (x, y, z) => 0.0042 * (fbm(x * 16 + 3, y * 16, z * 16, 2) - 0.5) - 0.005 * Math.exp(-((x - 0.02) ** 2 + (y - 0.005) ** 2 + (z - 0.075) ** 2) / 0.0004) - 0.004 * Math.exp(-((x + 0.055) ** 2 + (y + 0.02) ** 2 + (z - 0.05) ** 2) / 0.0003);
const turnedBody = (profile, sides, rows, facts) => { const line = curve(profile.map(([r, y]) => [r, y, 0])); return sheet('kettle', sides, rows, (u, v) => { const [r, y] = line(v), a = u * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r, k = r > 0.002 ? 1 + knocks(x, y, z) / Math.max(0.03, r) : 1; return [x * k, y, z * k]; }, facts); };

const handle = curve([[-0.071, 0.034, 0], [-0.07, 0.085, 0], [...GRIP, 0], [0.002, 0.153, 0], [0.038, 0.14, 0], [0.069, 0.088, 0], [0.071, 0.034, 0]]);
/** How far a point in the seller's metres is from the outside of the glass, and from the wound handle. Less than 0 is inside. */
export const gapGlass = ({ x, y, z }) => { const up = y - HELD.glass[1], out = Math.hypot(x - HELD.glass[0], z - HELD.glass[2]) - (0.0246 + 0.008 * up / 0.092), over = Math.max(-up, up - 0.092); return over > 0 ? Math.hypot(Math.max(0, out), over) : out; };
const bar = Array.from({ length: 61 }, (_, i) => { const [x, y] = turned(handle(0.1 + i / 60 * 0.5)); return [middle[0] + x, middle[1] + y, middle[2]]; });
export const gapHandle = ({ x, y, z }) => bar.reduce((least, p) => Math.min(least, Math.hypot(x - p[0], y - p[1], z - p[2])), 1) - 0.0088;

export function makeProps() {
  const spout = [[0.058, -0.03, 0], [0.09, -0.018, 0], [0.112, 0.012, 0], [0.126, 0.042, 0], [...LIP, 0]], wide = curve([[0.021, 0, 0], [0.0155, 0, 0], [0.0115, 0, 0], [0.0095, 0, 0], [0.0088, 0, 0]]);
  const kettle = place([
    ...turnedBody([[0.052, -0.066], [0.066, -0.061], [0.076, -0.04], [0.079, -0.01], [0.075, 0.018], [0.064, 0.04], [0.053, 0.05], [0.0505, 0.054]], 30, 14, { density: 1.5 }),
    ...lathe('kettle', [[0, -0.0655], [0.0545, -0.0657]], 30, { under: true, density: 0.8 }),
    ...lathe('kettle', [[0.0555, 0.0535], [0.056, 0.056], [0.053, 0.059], [0.036, 0.067], [0.012, 0.071], [0.0095, 0.0715]], 24, { smooth: 2, density: 1.4 }),
    ...lathe('knob', [[0.0065, 0.0705], [0.0055, 0.076], [0.009, 0.08], [0.0095, 0.085], [0.006, 0.0885], [0, 0.089]], 10, { smooth: 2 }),
    ...tube('kettle', spout, (v) => wide(v)[0] + (v > 0.96 ? 0.0012 : 0), { sides: 12, along: 12, caps: false, spout: true, density: 1.5 }),
    ...tube('hole', [[0.144, 0.0495, 0], [0.1445, 0.0505, 0]], 0.0088, { sides: 10 }).filter((p) => p.lid),
    ...tube('wire', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => handle(i / 12)), 0.0034, { sides: 6, along: 24 }),
    ...tube('cord', [0.13, 0.2, 0.28, 0.36, 0.44, 0.52, 0.58].map(handle), (v) => 0.0088 - 0.0016 * Math.abs(v * 2 - 1) ** 6, { sides: 9, along: 14, density: 1.6 }),
    ...[-1, 1].flatMap((side) => sheet('kettle', 4, 4, (u, v) => [side * (0.0705 + 0.004 * Math.sin(u * Math.PI)), 0.022 + v * 0.02, (u - 0.5) * 0.02 * (1 - 0.4 * v)], { flip: side > 0, ear: true })),
  ], { roll: -TILT, at: middle });
  const [gx, gy, gz] = HELD.glass, y0 = TEA.foot, inside = (y) => 0.0222 + 0.0082 * y / 0.092;
  const tea = place([
    ...sheet('tea', 16, 3, (u, v) => [Math.sin(u * TAU) * inside(y0 + v * TEA.full), v * TEA.full, Math.cos(u * TAU) * inside(y0 + v * TEA.full)], { density: 1.2 }),
    ...sheet('tea', 16, [0, 0.5, 1], (u, v) => [Math.sin(u * TAU) * inside(y0 + TEA.full) * (1 - v), TEA.full, Math.cos(u * TAU) * inside(y0 + TEA.full) * (1 - v)], { density: 1.6, top: true }),
  ], { at: [gx, gy + y0, gz] });
  const fall = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [STREAM.throw * Math.sqrt(k), -STREAM.height * k, 0]; });
  const stream = place(tube('stream', fall, (v) => 0.0033 - 0.0011 * v + 0.0003 * Math.sin(v * 31), { sides: 7, along: 14, caps: false, density: 1.2 }), { at: HELD.spout });
  const facts = { clear: true };
  return [...note(kettle, { ...facts, name: 'kettle', bone: 'kettle' }), ...note(tea, { ...facts, name: 'tea', bone: 'tea' }), ...note(stream, { ...facts, name: 'stream', bone: 'stream' })];
}

/** The clear tumbler: fluted below, plain at the rim, with a thick foot. Its own small mesh, standing on 0. */
export function makeGlass() {
  const ribbed = (r, y, a) => r - 0.0009 * Math.abs(Math.sin(a * 5)) * Math.max(0, 1 - Math.abs(y - 0.03) / 0.03) ** 0.5;
  const outside = [[0, 0.001], [0.0225, 0], [0.0246, 0.003], [0.0262, 0.018], [0.0282, 0.04], [0.0302, 0.064], [0.0326, 0.0905], [0.0322, 0.092], [0.0312, 0.0905], [0.0288, 0.064], [0.0268, 0.04], [0.0246, 0.018], [0.0232, 0.0065], [0, 0.0055]];
  return sheet('glass', 30, outside.map((_, i) => i / (outside.length - 1)), (u, v) => { const f = v * (outside.length - 1), i = Math.min(outside.length - 2, Math.floor(f)), k = f - i, r = outside[i][0] + (outside[i + 1][0] - outside[i][0]) * k, y = outside[i][1] + (outside[i + 1][1] - outside[i][1]) * k, a = u * TAU, q = i < 6 ? ribbed(r, y, a) : r; return [Math.sin(a) * q, y, Math.cos(a) * q]; });
}
/** A worn red thread tied round his right wrist. `rows` are the points of the forearm. */
export function makeThread(arm) {
  const n = arm.columns, at = (row) => arm.v.slice(row * n, row * n + n - 1), wrist = at(1).map((q, i) => q.p.clone().lerp(at(2)[i].p, 0.15).addScaledVector(q.n, 0.0022)), one = new Vector3();
  const ring = Array.from({ length: 20 }, (_, i) => one.copy(wrist[Math.floor(i / 20 * wrist.length)]).toArray());
  return note([...tube('thread', ring, 0.0016, { sides: 5, along: 40, closed: true }), ...tube('thread', ring.map((p, i) => [p[0] + 0.0028 + 0.0007 * Math.sin(i), p[1] + 0.0005, p[2]]), 0.0014, { sides: 5, along: 40, closed: true })], { name: 'thread', clear: true, density: 1.2 });
}
