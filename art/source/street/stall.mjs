/**
 * A roadside chaha stall: worn teal boards, a steel counter, a gas stove with a sooty pan, and a faded cloth on bamboo.
 * Local metres: x to the right as seen from the plaza, +z towards it. The seller stands behind the counter (see `seller.mjs`).
 */
import { bench } from './bench.mjs';
import { TAU, both, box, curve, flat, lathe, mix, note, place, plate, repeat, rounded, sheet, tube } from './kit.mjs';
import { blend, cap, dents, dust, enamel, fbm, hex, metalwork, noise, ramp, rubber, rust, settle, streaks, wear } from './paint.mjs';

export const TOP = 0.98;
/** The pan of boiling chaha: middle of the surface. */
export const PAN = [-0.62, 1.275, 0.42];
export const BULB = [0.62, 1.8, 0.3];
/** Where the glass he has just filled is put down. */
export const SERVED = [0.2, TOP, 0.52];
const spread = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
/** A steady guess for the k-th thing, -1 to 1. */
const odd = (k) => noise(k * 7.31, k * 3.17 + 0.5, 2.2) * 2 - 1;

// ---- cloth ----
const cloth = (u, v) => {
  const x = mix(-1.18, 1.18, u), z = mix(-0.92, 0.92, v);
  const bay = Math.abs(Math.sin(Math.PI * u * 2)) ** 0.8 * Math.abs(Math.sin(Math.PI * v * 2)) ** 0.8;
  const pull = 0.012 * Math.sin((x * 1.7 + z) * 9) * bay + 0.006 * Math.sin((x - z * 1.4) * 17) * bay;
  return [x, mix(2.335, 2.085, v) - 0.07 * bay + pull, z];
};
const SCALLOPS = 11;
function hem(at, long, out) {
  // Hangs from the edge of the cloth, a little uneven, with a rounded lower edge between stitches.
  return sheet('awning', spread(0, 1, long), [0, 0.35, 0.7, 1], (u, v) => {
    const [x, y, z] = at(u), drop = 0.095 + 0.045 * Math.abs(Math.sin(u * Math.PI * SCALLOPS)) ** 0.7 + 0.012 * Math.sin(u * 9);
    const wave = 0.016 * v * Math.sin(u * TAU * 7.5 + 1) + 0.008 * v * Math.sin(u * TAU * 17);
    return [x + out[0] * (0.012 + wave), y - drop * v, z + out[1] * (0.012 + wave)];
  }, { flip: true, hem: true });
}
/** The same cloth seen from inside. */
const inner = (patches, at) => note(place(patches, { at }).map((p) => ({ ...p, normals: p.normals.map((n) => n.map((x) => -x)), triangles: p.triangles.map(([a, b, c]) => [a, c, b]) })), { density: 0.4 });
const awning = () => [
  ...sheet('awning', 28, 16, cloth, { flip: true, top: true, density: 0.8 }), ...sheet('awning', 28, 16, (u, v) => { const [x, y, z] = cloth(u, v); return [x, y - 0.007, z]; }, { under: true, density: 0.55 }),
  ...hem((u) => cloth(u, 1), 66, [0, 1]), ...inner(hem((u) => cloth(u, 1), 66, [0, 1]), [0, 0, -0.004]),
  ...both([...hem((u) => cloth(1, 1 - u), 32, [1, 0]), ...inner(hem((u) => cloth(1, 1 - u), 32, [1, 0]), [-0.004, 0, 0])]),
];

// ---- frame ----
const bamboo = (from, to, r, k) => {
  const long = Math.hypot(...to.map((x, i) => x - from[i])), knots = Math.round(long / 0.3);
  const bow = 0.012 * odd(k), middle = from.map((x, i) => (x + to[i]) / 2 + (i === 1 ? 0 : bow));
  return tube('bamboo', [from, middle, to], (t) => { const d = Math.abs(((t * knots + 0.3) % 1) - 0.5) * long / knots; return r * (1 - 0.1 * t) + 0.0032 * Math.exp(-((d / 0.008) ** 2)); }, { sides: 8, along: knots * 5, knots, seed: k });
};
const lashing = (at, turn = 0, tilt = 0) => place(lathe('rope', [[0.026, -0.024], [0.034, -0.018], [0.029, -0.012], [0.035, -0.006], [0.029, 0], [0.035, 0.006], [0.029, 0.012], [0.034, 0.018], [0.026, 0.024]], 10, { smooth: 3 }), { at, turn, tilt });
function frame() {
  const posts = [[-1.12, 0.84, 2.14], [1.12, 0.84, 2.13], [-1.12, -0.86, 2.37], [1.12, -0.86, 2.36]];
  return [
    ...posts.flatMap(([x, z, h], k) => bamboo([x, 0, z], [x + 0.012 * odd(k + 4), h, z + 0.012 * odd(k + 9)], 0.026, k)),
    ...bamboo([-1.195, 2.062, 0.862], [1.195, 2.055, 0.868], 0.018, 11), ...bamboo([-1.19, 2.18, 0.0], [1.19, 2.175, 0.0], 0.017, 12), ...bamboo([-1.19, 2.305, -0.885], [1.19, 2.3, -0.885], 0.018, 13),
    ...both(bamboo([1.095, 2.315, -0.93], [1.1, 2.035, 0.93], 0.016, 14)),
    ...posts.flatMap(([x, z]) => lashing([x, z > 0 ? 2.058 : 2.302, z > 0 ? 0.85 : -0.872], 0.3, 0.25)),
    // Each post stands in a tin of cement.
    ...posts.flatMap(([x, z], k) => place([...lathe('tinfoot', [[0.075, 0], [0.078, 0.003], [0.074, 0.05], [0.077, 0.055], [0.074, 0.1], [0.072, 0.1]], 16, { smooth: 0.9 }), ...lathe('cement', [[0.072, 0.088], [0.04, 0.095], [0.02, 0.1]], 12)], { at: [x, 0, z], turn: k })),
    ...tube('rope', [[-1.12, 2.06, 0.87], [-1.16, 1.98, 0.9], [-1.13, 1.86, 0.885], [-1.15, 1.78, 0.88]], 0.0045, { sides: 5, along: 10 }),
    ...tube('rope', [[1.12, 2.06, 0.87], [1.15, 1.99, 0.9], [1.14, 1.9, 0.885]], 0.0045, { sides: 5, along: 8 }),
  ];
}

// ---- boards ----
const board = (material, [w, h, d], at, k, facts = {}) => place(box(material, [w, h, d], [0, 0, 0], 0.004, { steps: 1, seed: k, density: material === 'wood' ? 0.8 : 1, ...facts }), { at, roll: 0.007 * odd(k), turn: 0.012 * odd(k + 31), tilt: 0.01 * odd(k + 57) });
function timber() {
  const front = [], edges = [[-1.085, -1.0], [-0.55, 0.35], [0.9, 1.085]];
  let k = 100;
  for (const [from, to] of edges) for (let x = from; x < to - 0.03;) { const w = Math.min(to - x, 0.098 + 0.018 * odd(k)); front.push(...board('teal', [w - 0.004, 0.83 + 0.008 * odd(k + 3), 0.018], [x + w / 2, 0.49, 0.805 + 0.003 * odd(k + 5)], k, { faces: '+x-x+y-y+z' })); x += w; k += 1; }
  return [
    ...front,
    ...both([0.17, 0.35, 0.53, 0.71].flatMap((y, i) => board('teal', [0.018, 0.172, 1.62], [1.098, y + 0.02, -0.01], 140 + i, { faces: '+x-x+y-y+z' }))),
    ...spread(0.2, 1.9, 8).flatMap((y, i) => board('backboard', [2.2, 0.206, 0.018], [0, y, -0.835 + 0.004 * odd(i)], 160 + i, { faces: '+y-y+z', cuts: 2 })), ...flat('backboard', [[-1.1, 0.1], [1.1, 0.1], [1.1, 2], [-1.1, 2]], -0.848, { back: true, density: 0.5 }), ...flat('gap', [[-1.1, 0.1], [1.1, 0.1], [1.1, 2], [-1.1, 2]], -0.846, { density: 0.1 }),
    // Rails that hold the front, and the plank under the counter where things are kept.
    ...board('wood', [2.2, 0.055, 0.035], [0, 0.9, 0.775], 180), ...board('wood', [2.2, 0.06, 0.035], [0, 0.085, 0.78], 181), ...both(board('wood', [0.045, 0.86, 0.04], [0.56, 0.5, 0.775], 182)), ...both(board('wood', [0.05, 0.92, 0.05], [1.07, 0.48, 0.28], 183)),
    ...[0.36, 0.52, 0.68].flatMap((z, i) => board('wood', [2.16, 0.02, 0.152], [0, 0.1, z], 184 + i, { faces: '+y+z' })),
    ...[1.415, 1.85].flatMap((y, i) => [...board('wood', [2.16, 0.024, 0.128], [0, y, -0.632], 190 + i), ...board('wood', [2.16, 0.024, 0.128], [0, y, -0.765], 193 + i), ...[-0.85, 0, 0.85].flatMap((x) => tube('iron', [[x, y - 0.13, -0.822], [x, y - 0.014, -0.6]], 0.006, { sides: 5 }))]),
  ];
}

// ---- counter ----
const slab = (w, h, r) => rounded([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, 3);
const counter = () => [
  // One big sheet for the top, so its scratches and rings are sharp, folded over the front.
  ...sheet('steel', [0, 0.004, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.996, 1], [0, 0.01, 0.35, 0.7, 0.93, 0.945, 0.955, 0.965, 0.98, 1], (u, v) => {
    const s = v * 0.71, x = (u - 0.5) * 2.3, warp = 0.0016 * Math.sin(x * 5 + 1) * Math.sin(s * 7);
    const [z, y] = s < 0.66 ? [0.235 + s * (0.63 / 0.66), TOP + warp] : [0.865 + 0.007 * Math.sin(Math.min(1, (s - 0.66) / 0.012) * Math.PI / 2), TOP - 0.006 * (1 - Math.cos(Math.min(1, (s - 0.66) / 0.012) * Math.PI / 2)) - Math.max(0, s - 0.672)];
    return [x, y, z];
  }, { flip: true, counter: true, density: 1.6 }),
  ...flat('steel', [[-1.15, 0.24], [1.15, 0.24], [1.15, 0.865], [-1.15, 0.865]], 0, { density: 0.35 }).map((p) => place([p], { tilt: Math.PI / 2, at: [0, TOP - 0.05, 0] })[0]),
  ...both(flat('steel', [[-0.865, TOP - 0.045], [-0.235, TOP - 0.045], [-0.235, TOP], [-0.865, TOP]], 0, { density: 0.7 }).map((p) => place([p], { turn: Math.PI / 2, at: [1.15, 0, 0] })[0])),
  ...flat('steel', [[-1.15, TOP - 0.05], [1.15, TOP - 0.05], [1.15, TOP], [-1.15, TOP]], 0.235, { back: true, density: 0.5 }),
  ...repeat(lathe('brass', [[0.005, 0], [0.004, 0.0025], [0, 0.003]], 6, { smooth: 2 }), spread(-1.08, 1.08, 12).map((x) => ({ at: [x, TOP - 0.03, 0.871], tilt: Math.PI / 2 }))),
];

// ---- stove, pan, gas ----
const ring = (r, thick, y, sides = 20) => lathe('soot', spread(0, 1, 6).map((t) => [r + Math.cos(t * TAU) * thick, y + Math.sin(t * TAU) * thick]), sides, { smooth: 3 });
function stove() {
  const [x, , z] = PAN;
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * 0.115, b * 0.115]);
  const ripple = (r, a) => 0.003 * Math.sin(r * 90 + a) * Math.sin(a * 3) + 0.004 * noise(Math.cos(a) * r * 60 + 9, Math.sin(a) * r * 60 + 9, 1);
  return [
    ...place([
      ...legs.flatMap(([a, b]) => tube('soot', [[a, TOP, b], [a, 1.165, b]], 0.0085, { sides: 6 })),
      ...tube('soot', legs.map(([a, b]) => [a, 1.16, b]), 0.0085, { sides: 6, closed: true, bend: true, along: 28 }), ...tube('soot', legs.map(([a, b]) => [a, 1.02, b]), 0.007, { sides: 5, closed: true, along: 28 }),
      ...ring(0.1, 0.008, 1.172), ...[0, 1, 2, 3].flatMap((i) => { const a = i * TAU / 4 + 0.4; return tube('soot', [[Math.sin(a) * 0.12, 1.166, Math.cos(a) * 0.12], [Math.sin(a) * 0.05, 1.18, Math.cos(a) * 0.05]], 0.0075, { sides: 6 }); }),
      ...lathe('brass', [[0.03, 1.02], [0.05, 1.06], [0.055, 1.09], [0.05, 1.105], [0.02, 1.108], [0, 1.108]], 20), ...tube('brass', [[0, 1.03, 0.04], [0, 1.02, 0.15], [0, 1.02, 0.19]], 0.011, { sides: 8 }), ...place(lathe('knob', [[0.02, 0], [0.022, 0.012], [0.018, 0.022], [0, 0.024]], 12), { at: [0, 1.02, 0.19], tilt: Math.PI / 2 }),
      ...Array.from({ length: 12 }, (_, i) => i * TAU / 12).flatMap((a, i) => place(lathe('flame', [[0.0065, 0], [0.006, 0.012], [0.003, 0.026], [0, 0.036]], 6, { smooth: 3 }), { at: [Math.sin(a) * 0.045, 1.105, Math.cos(a) * 0.045], turn: a, tilt: 0.3 + 0.1 * odd(i) })),
    ], { at: [x, 0, z] }),
    // The pan: bright at the rim, burnt below.
    ...place([
      ...lathe('pan', [[0, 1.182], [0.095, 1.183], [0.118, 1.192], [0.128, 1.215], [0.132, 1.26], [0.134, 1.312], [0.138, 1.316], [0.134, 1.318], [0.13, 1.312], [0.128, 1.26]], 30, { smooth: 0.9, density: 1.4 }),
      ...sheet('tea', 28, [0, 0.2, 0.4, 0.6, 0.8, 0.94, 1], (u, v) => { const a = u * TAU, r = (1 - v) * 0.1295; return [Math.sin(a) * r, 1.272 + ripple(r, a) + (r > 0.12 ? 0.003 : 0), Math.cos(a) * r]; }, { boil: true, density: 1.6 }),
      ...tube('pan', [[0.13, 1.295, 0.02], [0.19, 1.305, 0.04], [0.24, 1.315, 0.055]], 0.008, { sides: 8, along: 6 }), ...tube('grip', [[0.225, 1.312, 0.05], [0.34, 1.328, 0.083]], 0.0135, { sides: 10 }),
    ], { at: [x, 0, z], turn: 2.45 }),
    ...tube('ladle', [[x + 0.02, 1.25, z - 0.03], [x + 0.055, 1.36, z - 0.09], [x + 0.095, 1.5, z - 0.155], [x + 0.115, 1.505, z - 0.175], [x + 0.118, 1.48, z - 0.18]], 0.0048, { sides: 6, along: 12 }),
    // A bent sheet keeps the wind off the flame.
    ...[false, true].flatMap((flip) => sheet('guard', [0, 0.25, 0.42, 0.46, 0.5, 0.54, 0.58, 0.8, 1], 3, (u, v) => { const p = curve([[-0.835, 0.27], [-0.835, 0.42], [-0.83, 0.57], [-0.8, 0.59], [-0.62, 0.592], [-0.47, 0.6]])(u), o = flip ? -0.002 : 0; return [p[0] - o, TOP + v * (0.27 - 0.05 * ramp(0.55, 1, u)), p[1] - o]; }, { flip })),
    // Milk pot with its lid ajar.
    ...place([...lathe('alu', [[0, TOP], [0.105, TOP + 0.001], [0.118, 1.0], [0.122, 1.06], [0.118, 1.13], [0.108, 1.15], [0.12, 1.168], [0.123, 1.172], [0.116, 1.168]], 26, { smooth: 0.9 }), ...place(lathe('alu', [[0.128, 0], [0.126, 0.006], [0.07, 0.016], [0.02, 0.02], [0.012, 0.03], [0.016, 0.042], [0, 0.046]], 26, { smooth: 0.9, small: true }), { at: [0.012, 1.172, 0], roll: -0.09 })], { at: [-0.985, 0, 0.43] }),
    ...gas(),
  ];
}
function gas() {
  const [x, z] = [-0.8, 0.5];
  return [
    ...place([
      ...lathe('gas', [[0.13, 0.11], [0.132, 0.14], [0.118, 0.15], [0.14, 0.165], [0.159, 0.2], [0.163, 0.26], [0.163, 0.44], [0.1655, 0.447], [0.163, 0.454], [0.163, 0.62], [0.158, 0.67], [0.135, 0.71], [0.09, 0.735], [0.03, 0.745], [0, 0.746]], 28, { smooth: 0.8, gas: true }),
      ...[0, 1, 2].flatMap((i) => { const a = i * TAU / 3 + 0.5; return tube('gas', [[Math.sin(a) * 0.1, 0.71, Math.cos(a) * 0.1], [Math.sin(a) * 0.1, 0.815, Math.cos(a) * 0.1]], 0.011, { sides: 6, small: true }); }),
      ...lathe('gas', spread(0, 1, 6).map((t) => [0.1 + Math.cos(t * TAU) * 0.012, 0.82 + Math.sin(t * TAU) * 0.012]), 24, { smooth: 3 }),
      ...lathe('brass', [[0.02, 0.74], [0.02, 0.77], [0.013, 0.775], [0.013, 0.8], [0, 0.802]], 12), ...lathe('regulator', [[0.034, 0.79], [0.038, 0.796], [0.038, 0.822], [0.026, 0.834], [0, 0.836]], 16),
    ], { at: [x, 0, z] }),
    ...tube('hose', [[x + 0.03, 0.81, z], [x + 0.13, 0.8, z + 0.02], [x + 0.19, 0.6, z - 0.06], [x + 0.17, 0.62, z - 0.22], [x + 0.17, 0.86, z - 0.29], [x + 0.18, 1.0, z - 0.285], [x + 0.18, 1.03, z - 0.2], [x + 0.18, 1.02, z - 0.13]], 0.0068, { sides: 7, along: 40 }),
  ];
}

// ---- glasses, jars and what is in them ----
const teaIn = (h = 0.055) => [...lathe('tea', [[0.0195, 0.008], [0.0215, 0.012], [0.0262, h + 0.002]], 14, { glass: true }), ...lathe('foam', [[0.0262, h + 0.002], [0.0235, h + 0.0035], [0.02, h + 0.0025], [0, h + 0.002]], 14, { smooth: 3 })];
// The glass at SERVED is not here: it is the one in his hand.
const FULL = [[0.12, 0.66], [0.205, 0.685], [0.29, 0.655]].map(([x, z], i) => ({ at: [x, TOP, z], turn: i }));
const CARRIER = [0.52, TOP, 0.42];
const slots = [-0.068, 0, 0.068].flatMap((x) => [-0.035, 0.035].map((z) => [x, z]));
const inCarrier = (list) => list.map(([x, z]) => ({ at: [CARRIER[0] + x, TOP + 0.014, CARRIER[2] + z] }));
const washed = [[-0.05, 0.72], [-0.012, 0.655], [-0.088, 0.66], [0.022, 0.715], [-0.12, 0.728]].map(([x, z], i) => ({ at: [x, TOP + 0.087, z], roll: Math.PI, turn: i * 0.7 }));
const small = [0.5, 0.64, 0.78, 0.92].map((x, i) => [x, TOP, 0.755 - 0.012 * (i % 2)]), large = [-0.95, -0.72, -0.49, -0.26, 0.42, 0.66, 0.9].map((x) => [x, 1.427, -0.7]);
const LARGE = 1.3;
function wares() {
  // Dozens of each, so every one is as plain as it can be; the paint gives the crust and the layers.
  const biscuit = lathe('biscuit', [[0.0225, 0], [0.024, 0.0045], [0, 0.0075]], 9, { smooth: 2, density: 2 });
  const loaf = (name, size) => ['+x-x+y+z', '-z'].flatMap((faces, i) => box(name, size, [0, 0, 0], 0, { steps: 1, density: 2, faces, behind: i > 0 }));
  const rusk = loaf('rusk', [0.062, 0.036, 0.013]);
  const puff = loaf('khari', [0.052, 0.019, 0.03]);
  const fill = [
    (k) => Array.from({ length: 24 }, (_, i) => { const c = i % 3, a = c * TAU / 3 + k; return { item: biscuit, move: { at: [Math.sin(a) * 0.028, 0.006 + Math.floor(i / 3) * 0.0105 + 0.006 * c / 3, Math.cos(a) * 0.028], tilt: 0.08 * odd(i + k), roll: 0.1 * odd(i * 3 + k), turn: i } }; }),
    (k) => Array.from({ length: 16 }, (_, i) => ({ item: rusk, move: { at: [0.012 * odd(i + k), 0.024 + Math.floor(i / 4) * 0.031, -0.026 + (i % 4) * 0.017], tilt: 0.16 * odd(i * 5 + k), roll: 0.3 * odd(i * 2 + k) } })),
    (k) => Array.from({ length: 15 }, (_, i) => { const row = Math.floor(i / 2); return { item: puff, move: { at: [0.006 * odd(i + k), 0.014 + row * 0.0185, (i % 2 ? 0.019 : -0.019) + 0.004 * odd(i * 3 + k)], turn: row % 2 * 1.4 + 0.5 * odd(i + k), tilt: 0.25 * odd(i * 2 + k), roll: 0.25 * odd(i * 7 + k) } }; }),
  ];
  const loads = new Map();
  const load = (jars, size, seed) => jars.forEach((at, i) => fill[(i + seed) % 3](i + seed * 9).forEach(({ item, move }) => {
    const moved = { ...move, at: move.at.map((v, axis) => v * size + at[axis]), scale: size };
    // The last one put in lies on top. It goes first, because the shading of the first is what all the others get.
    loads.set(item, [moved, ...(loads.get(item) ?? [])]);
  }));
  load(large, LARGE, 1); load(small, 1, 0);
  const lid = (material) => lathe(material, [[0.05, 0], [0.051, 0.004], [0.051, 0.02], [0.047, 0.025], [0.02, 0.026], [0, 0.026]], 16, { smooth: 0.9, small: true });
  const lids = [...small.map((at) => [at, 1]), ...large.map((at) => [at, LARGE])].map(([at, size]) => ({ at: [at[0], at[1] + 0.196 * size, at[2]], scale: size }));
  return [
    ...[...loads].flatMap(([item, moves]) => repeat(item, moves)), ...repeat(lid('redlid'), lids.filter((_, i) => i % 3 !== 1)), ...repeat(lid('alu'), lids.filter((_, i) => i % 3 === 1)),
    ...repeat(teaIn(), [...FULL, ...inCarrier([slots[0], slots[1], slots[3]])]),
    // The carrier: two loops, six rings and a handle of wire.
    ...place([
      ...[0.012, 0.06].flatMap((y) => tube('wire', [[-0.105, y, -0.068], [0.105, y, -0.068], [0.105, y, 0.068], [-0.105, y, 0.068]], 0.0018, { sides: 5, closed: true, along: 28 })), ...slots.flatMap(([x, z]) => tube('wire', Array.from({ length: 8 }, (_, i) => [x + Math.sin(i * TAU / 8) * 0.031, 0.05, z + Math.cos(i * TAU / 8) * 0.031]), 0.0016, { sides: 4, closed: true, along: 16 })),
      ...tube('wire', [[-0.105, 0.012, 0], [-0.105, 0.17, 0], [-0.08, 0.2, 0], [0.08, 0.2, 0], [0.105, 0.17, 0], [0.105, 0.012, 0]], 0.0024, { sides: 5, along: 34 }), ...[-0.068, 0, 0.068].flatMap((x) => tube('wire', [[x, 0.012, -0.068], [x, 0.012, 0.068]], 0.0016, { sides: 4 })),
    ], { at: CARRIER, turn: 0 }),
    ...place(lathe('alu', [[0, 0], [0.135, 0.001], [0.147, 0.008], [0.15, 0.016], [0.146, 0.015], [0.133, 0.006], [0, 0.005]], 36, { smooth: 0.9 }), { at: [-0.05, TOP, 0.695] }),
    // Tins of tea and sugar, a wash basin, a steel pot and a folded cloth.
    ...place([...lathe('tin', [[0, 0], [0.052, 0], [0.054, 0.004], [0.052, 0.01], [0.052, 0.135], [0.054, 0.14]], 22, { smooth: 0.9, label: 0 }), ...lathe('alu', [[0.055, 0.128], [0.056, 0.142], [0.05, 0.148], [0, 0.15]], 22)], { at: [-0.305, TOP, 0.745] }),
    ...place([...lathe('tin', [[0, 0], [0.045, 0], [0.047, 0.004], [0.045, 0.01], [0.045, 0.1], [0.047, 0.105]], 20, { smooth: 0.9, label: 1 }), ...lathe('alu', [[0.048, 0.094], [0.049, 0.107], [0.043, 0.112], [0, 0.114]], 20)], { at: [-0.41, TOP, 0.78], turn: 1 }),
    ...place(lathe('alu', [[0, 0], [0.085, 0.001], [0.105, 0.02], [0.128, 0.09], [0.136, 0.094], [0.135, 0.098], [0.124, 0.092], [0.1, 0.024], [0.08, 0.008], [0, 0.007]], 32, { smooth: 0.9 }), { at: [0.86, TOP, 0.44] }), ...place(lathe('water', [[0.112, 0], [0.05, 0.001], [0, 0]], 24, { smooth: 3 }), { at: [0.86, TOP + 0.058, 0.44] }),
    ...place(sheet('gamcha', 14, 10, (u, v) => { const fold = 0.006 * Math.sin(u * 21) + 0.005 * Math.sin(v * 17 + u * 5), e = Math.min(u, 1 - u, v, 1 - v); return [(u - 0.5) * 0.2 + 0.008 * Math.sin(v * 7), 0.004 + 0.022 * Math.min(1, e * 9) + fold * Math.min(1, e * 6), -(v - 0.5) * 0.14 + 0.006 * Math.sin(u * 9)]; }), { at: [0.72, TOP, 0.585], turn: 0.3 }),
  ];
}
/** What hangs, stands and is pinned up behind him and below the counter. */
function clutter() {
  const [bx, by, bz] = BULB;
  const pillow = (side) => sheet('packet', side > 0 ? [0, 0.06, 0.2, 0.5, 0.8, 0.94, 1] : [0, 0.12, 0.5, 0.88, 1], side > 0 ? [0, 0.07, 0.12, 0.35, 0.65, 0.88, 0.93, 1] : [0, 0.09, 0.5, 0.91, 1], (u, v) => { const [a, b] = [u * 2 - 1, v * 2 - 1]; return [side * a * 0.045, b * 0.066, side * (0.001 + (0.013 * (1 - a ** 4) + 0.0015 * Math.sin(a * 14 + b * 5)) * Math.max(0, 1 - (b / 0.86) ** 4))]; }, { density: 2.6 });
  const strip = (x, z, top, count, tone) => [
    ...tube('rope', [[x, top + 0.2, z], [x + 0.004, top, z], [x - 0.004, top - count * 0.137, z]], 0.0018, { sides: 4, along: 4 }),
    ...[0, 1].flatMap((half) => repeat(note([...pillow(1), ...note(pillow(-1), { rear: true, density: 1 })], { tone, half }), Array.from({ length: count }, (_, i) => i).filter((i) => i % 2 === half).map((i) => ({ at: [x + 0.004 * odd(i + x * 9), top - 0.07 - i * 0.137, z + 0.006], turn: 0.35 * odd(i * 3 + x * 11), roll: 0.06 * odd(i + 5) })))),
  ];
  const banana = (k) => { const a = -1.1 + (k % 6) * 0.44, y = k < 6 ? 0 : -0.045, r = k < 6 ? 0.05 : 0.036; const d = [Math.sin(a), Math.cos(a)]; return tube('banana', [[d[0] * 0.012, y, d[1] * 0.012], [d[0] * r, y - 0.02, d[1] * r], [d[0] * (r + 0.026), y - 0.075, d[1] * (r + 0.026)], [d[0] * (r + 0.012), y - 0.135, d[1] * (r + 0.012)]], (t) => 0.0045 + 0.0125 * Math.sin(Math.min(1, Math.max(0, (t - 0.08) / 0.86)) * Math.PI) ** 0.5, { sides: 6, along: 9 }); };
  const chilli = (k) => tube('chilli', [[0, -0.045 - k * 0.008, 0], [0.028 * Math.sin(k * 2.4), -0.05 - k * 0.008, 0.028 * Math.cos(k * 2.4)], [0.045 * Math.sin(k * 2.4), -0.075 - k * 0.008, 0.045 * Math.cos(k * 2.4)]], (t) => 0.0045 * (1 - t * 0.85), { sides: 5, along: 5 });
  const paper = (name, w, h, x, y, k, curl = 0.012) => place(sheet(name, 5, 5, (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0.004 + curl * Math.max(0, u + (1 - v) - 1.25) ** 1.5 + 0.0015 * Math.sin(u * 8 + v * 5)], { density: 2.6 }), { at: [x, y, -0.822], roll: 0.03 * odd(k) });
  return [
    ...tube('rubber', [[-1.1, 2.04, 0.83], [-0.5, 2.0, 0.6], [0.2, 2.03, 0.4], [0.58, 2.1, 0.3], [bx, 2.05, bz], [bx, by + 0.09, bz]], 0.0032, { sides: 5, along: 30 }),
    ...place(lathe('holder', [[0, 0.1], [0.012, 0.1], [0.016, 0.088], [0.019, 0.07], [0.019, 0.042], [0.016, 0.038]].reverse(), 14), { at: BULB }), ...place(lathe('bulb', [[0, -0.03], [0.014, -0.0275], [0.0255, -0.015], [0.0285, 0], [0.025, 0.015], [0.016, 0.031], [0.0135, 0.042]], 18, { smooth: 3 }), { at: BULB }),
    ...strip(0.79, 0.02, 1.95, 4, 0), ...strip(0.92, 0.05, 1.96, 5, 1), ...strip(1.04, 0.01, 1.95, 4, 2), ...strip(-0.98, 0.02, 1.95, 4, 3),
    ...place([...Array.from({ length: 11 }, (_, k) => banana(k)).flat(), ...tube('stalk', [[0, -0.05, 0], [0.004, 0.03, 0], [0.012, 0.1, 0]], (t) => 0.017 - 0.009 * t, { sides: 7, along: 4 }), ...tube('rope', [[0.004, 0.06, 0], [0, 0.35, 0]], 0.0025, { sides: 4 })], { at: [1.0, 1.72, 0.62], turn: 0.4 }),
    ...place([...tube('rope', [[0, 0.09, 0], [0, -0.1, 0]], 0.0012, { sides: 4 }), ...lathe('lemon', [[0, -0.021], [0.004, -0.019], [0.014, -0.012], [0.0175, 0], [0.014, 0.012], [0.004, 0.019], [0, 0.021]], 14, { smooth: 3 }), ...Array.from({ length: 7 }, (_, k) => chilli(k)).flat()], { at: [-0.34, 1.93, 0.88], scale: 1.25 }),
    ...paper('calendar', 0.25, 0.36, 0.17, 1.64, 1), ...paper('notice', 0.17, 0.22, -0.28, 1.2, 2), ...paper('notice', 0.14, 0.19, 0.62, 1.18, 3), ...paper('scene', 0.3, 0.22, 0.42, 1.17, 4, 0),
    // On the top shelf: cartons, tins and a stack of steel plates.
    ...[[-0.92, 0.2, 0.17, 0], [-0.66, 0.24, 0.13, 1], [-0.38, 0.18, 0.2, 2], [0.5, 0.26, 0.15, 3], [0.82, 0.22, 0.19, 4]].flatMap(([x, w, h, tone], i) => place(box('carton', [w, h, 0.15], [0, h / 2, 0], 0.003, { steps: 1, tone, faces: '+x-x+y+z' }), { at: [x, 1.863, -0.7], turn: 0.12 * odd(i + 40) })),
    ...place(lathe('alu', spread(0, 6, 6).flatMap((i) => [[0.09, i * 0.009], [0.1, i * 0.009 + 0.006], [0.092, i * 0.009 + 0.0085]]), 18, { smooth: 0.9, small: true }), { at: [0.12, 1.863, -0.69] }), ...place(lathe('alu', [[0, 0], [0.05, 0], [0.062, 0.03], [0.055, 0.075], [0.035, 0.09], [0.05, 0.11], [0.045, 0.108]], 20, { smooth: 0.9, small: true }), { at: [-0.12, 1.863, -0.68] }),
    // Below: a bucket of water, a sack of sugar and a crate.
    ...place([...lathe('bucket', [[0, 0.004], [0.105, 0.003], [0.11, 0], [0.114, 0.01], [0.148, 0.262], [0.156, 0.266], [0.155, 0.278], [0.146, 0.276], [0.142, 0.262], [0.13, 0.17]], 28, { smooth: 0.8 }), ...lathe('water', [[0.134, 0.2], [0.06, 0.201], [0, 0.2]], 24, { smooth: 3 }), ...tube('wire', [[-0.15, 0.262, 0], [-0.13, 0.33, 0.06], [0, 0.36, 0.1], [0.13, 0.33, 0.06], [0.15, 0.262, 0]], 0.003, { sides: 5, along: 16 })], { at: [0.66, 0.112, 0.54], turn: 0.5 }),
    ...place(sheet('sack', 22, [0, 0.06, 0.2, 0.4, 0.6, 0.75, 0.86, 0.93, 0.97, 1], (u, v) => { const a = u * TAU, bulge = v > 0.99 ? 0 : 0.115 + 0.03 * Math.sin(v * 2.6) - 0.085 * ramp(0.72, 0.93, v) + 0.05 * ramp(0.93, 0.97, v), lump = 1 + 0.05 * Math.sin(a * 3 + v * 6) + 0.014 * Math.sin(a * 7) * v; return [Math.sin(a) * bulge * lump, v * 0.42 - 0.005 * Math.sin(a * 5) * v, Math.cos(a) * bulge * 0.85 * lump]; }), { at: [0.42, 0.112, 0.42] }),
    ...place([...[0.05, 0.14].flatMap((y) => [...box('crate', [0.4, 0.07, 0.012], [0, y, 0.15], 0.003, { steps: 1 }), ...box('crate', [0.4, 0.07, 0.012], [0, y, -0.15], 0.003, { steps: 1 })])], { at: [-0.4, 0.112, 0.5], turn: 0.1 }),
  ];
}
const sign = () => place([...plate('sign', slab(1.62, 0.335, 0.012), 0.006, { bevel: 0.002, back: false, density: 1.5 }), ...[[-0.165, 1.64, 0.03], [0.165, 1.64, 0.03]].flatMap(([y, w, h]) => box('wood', [w, h, 0.02], [0, y, -0.012], 0.003, { steps: 1 })), ...both(box('wood', [0.03, 0.34, 0.018], [0.8, 0, -0.012], 0.003, { steps: 1 })), ...flat('wood', slab(1.6, 0.32, 0.01), -0.02, { back: true, density: 0.4 }), ...both(box('wood', [0.045, 0.46, 0.024], [0.62, -0.1, -0.034], 0.003, { steps: 1 })), ...[[-0.77, 0.13], [0.77, 0.13], [-0.77, -0.13], [0.77, -0.13]].flatMap(([x, y]) => place(lathe('iron', [[0.009, 0], [0.007, 0.003], [0, 0.004]], 8, { smooth: 2 }), { at: [x, y, 0.003], tilt: Math.PI / 2 }))], { at: [0, 2.315, 0.922], tilt: 0.03, roll: 0.011 });

export const stall = () => [...awning(), ...frame(), ...timber(), ...counter(), ...stove(), ...wares(), ...clutter(), ...sign(), ...bench()];

/** One tumbler, foot at y = 0. Ten flutes turn its sides a little to and fro, so each one catches the light. */
export const tumbler = (sides = 20) => {
  const line = [[0.022, 0], [0.0235, 0.004], [0.0275, 0.056], [0.0305, 0.078], [0.0292, 0.0785], [0.028, 0.076]];
  return [
    ...sheet('glass', sides, line.map((_, i) => i / 5), (u, v) => { const i = Math.min(4, Math.floor(v * 5)), k = v * 5 - i, a = u * TAU, r = mix(line[i][0], line[i + 1][0], k) + 0.0008 * Math.sin(a * 10) * (v < 0.42 ? 1 : 0); return [Math.sin(a) * r, mix(line[i][1], line[i + 1][1], k), Math.cos(a) * r]; }),
    ...flat('glass', Array.from({ length: 10 }, (_, i) => [Math.cos(i * TAU / 10) * 0.022, Math.sin(i * TAU / 10) * 0.022])).map((p) => place([p], { tilt: Math.PI / 2 })[0]),
  ];
};
export const stallGlass = () => [
  ...repeat(tumbler(), [...FULL, ...washed, ...inCarrier(slots)]),
  ...repeat(lathe('glass', [[0.05, 0.001], [0.058, 0.006], [0.06, 0.02], [0.06, 0.15], [0.056, 0.172], [0.046, 0.184], [0.046, 0.198]], 20, { smooth: 0.9 }), [...small.map((at) => ({ at })), ...large.map((at) => ({ at, scale: LARGE }))]),
];

// ---- paint ----
/** Wood grain along the longer side of a board. */
function grain(spot, light, dark, { dirt = 0.6, seed: which = spot.patch.seed ?? 1 } = {}) {
  const { u, v, w, h } = spot, seed = which * 3.7, [along, over] = w > h ? [u, v] : [v, u];
  const line = fbm(over * 70 + 0.6 * fbm(along * 4, seed, 1, 2) * 9, along * 2.4, seed, 3), fine = noise(over * 420, along * 9, seed), knot = ramp(0.8, 0.9, fbm(over * 9, along * 5, seed + 9, 2));
  spot.colour = blend(hex(light), hex(dark), cap(line * 1.25 - 0.15 + knot * 0.7)).map((c) => c * (0.88 + 0.2 * fine) * (0.92 + 0.12 * Math.abs(odd(seed))));
  spot.rough = 0.82; spot.metal = 0; spot.bump += 0.0007 * (1 - line) - 0.0004 * fine;
  settle(spot, 0.6); dust(spot, dirt);
}
export function stallPaint({ board, tumbler: glassMark, calendar }) {
  const alu = metalwork('#bdbdb8', { rough: 0.26, dirt: 0.25, rusty: 0.1 }), steel = metalwork('#a9a8a2', { rough: 0.3, dirt: 0.15, rusty: 0.18 }), iron = metalwork('#4a4643', { rough: 0.6, dirt: 0.5, rusty: 0.9 });
  const plain = (colour, rough = 0.6, much = 0.12) => (spot) => { spot.colour = hex(colour).map((c) => c * (1 - much + 2 * much * fbm(spot.x * 60, spot.y * 60, spot.z * 60))); spot.rough = rough; settle(spot, 0.4); };
  const PACK = [['#b8402c', '#e6d3a4'], ['#c8921f', '#efe0b6'], ['#3d7a4a', '#e4dcc0'], ['#5d4386', '#ddcf9c']], BOX = [['#a98559', 0], ['#8f3a30', 0.85], ['#a98559', 0], ['#cbb98c', 0.8], ['#3f5f78', 0.85]];
  const rings = Array.from({ length: 26 }, (_, i) => [-0.35 + 1.2 * noise(i * 5.1, 3), 0.3 + 0.5 * noise(i * 9.7, 8), 0.02 + 0.006 * noise(i, 4), noise(i * 3.3, 1)]);
  return {
    awning(spot) {
      const { patch, x, y, z, u, v, h } = spot, k = patch.hem && Math.abs(patch.normals[0][0]) > 0.5 ? null : (x + 1.18) / 2.36 * SCALLOPS;
      const red = k === null ? Math.floor((z + 1) * 4.6) % 2 === 0 : Math.floor(cap(k / SCALLOPS) * (SCALLOPS - 0.001)) % 2 === 0;
      const sun = patch.top ? 0.55 : patch.hem ? 0.3 * (1 - v / h) + 0.1 : 0.05, cloud = fbm(x * 2.4, y * 2, z * 2.4);
      spot.colour = blend(hex(red ? '#96301f' : '#d3c19a'), hex(red ? '#b9725c' : '#cfc4aa'), cap(sun * (0.5 + cloud)));
      if (patch.under) spot.colour = spot.colour.map((c) => c * 0.72);
      const thread = Math.sin(u * 2600) * Math.sin(v * 2600), crease = Math.abs(fbm(x * 5, 3, z * 5, 2) - 0.5);
      spot.rough = 0.88; spot.bump += 0.00012 * thread + 0.0018 * (1 - ramp(0, 0.08, crease)); spot.colour = spot.colour.map((c) => c * (0.97 + 0.03 * thread));
      if (k !== null) { const seam = Math.abs(k % 1 - 0.5); if (seam > 0.485) { spot.colour = spot.colour.map((c) => c * 0.72); spot.bump -= 0.0008; } }
      // Smoke above the stove, a tide mark where rain sits, and a dark, grubby hem.
      const smoke = Math.exp(-(((x + 0.6) / 0.42) ** 2) - ((z - 0.42) / 0.4) ** 2) * (patch.top ? 0.12 : 0.85) * (0.6 + 0.8 * fbm(x * 7, y * 7, z * 7)); spot.colour = blend(spot.colour, hex('#2b211b'), cap(smoke));
      const tide = 1 - ramp(0, 0.035, Math.abs(fbm(x * 1.8, 7, z * 1.8, 2) - 0.56)); spot.colour = blend(spot.colour, hex('#7a5c3e'), tide * 0.28);
      if (patch.hem) { spot.colour = blend(spot.colour, hex('#4d3a2c'), 0.42 * ramp(0.4, 1, v / h) * (0.5 + fbm(x * 9, y * 9, z * 9))); if (Math.abs(v / h - 0.9) < 0.03 && Math.sin(u * 420) > 0) { spot.colour = spot.colour.map((c) => c * 0.7); spot.bump -= 0.0006; } streaks(spot, 0.3, hex('#5b4532')); }
      settle(spot, 0.5); dust(spot, patch.top ? 0.7 : 0.25, { low: 0.4 });
    },
    bamboo(spot) {
      const { u, v, h, patch } = spot, t = v / h, d = Math.abs(((t * patch.knots + 0.3) % 1) - 0.5) * h / patch.knots, seed = patch.seed * 5;
      spot.colour = blend(hex('#a98f5a'), hex('#6d5636'), cap(fbm(u * 60, v * 2.5, seed) * 1.3 - 0.25)).map((c) => c * (0.9 + 0.2 * noise(u * 700, v * 6, seed)));
      spot.colour = blend(spot.colour, hex('#3a2c1c'), 0.75 * Math.exp(-((d / 0.005) ** 2)) + 0.25 * Math.exp(-((d / 0.03) ** 2))); spot.rough = 0.62 + 0.2 * fbm(spot.x * 9, spot.y * 9, spot.z * 9); spot.bump += 0.0003 * noise(u * 700, v * 6, seed); settle(spot, 0.6); dust(spot, 0.6);
    },
    rope(spot) { const twist = Math.sin((spot.u + spot.v * 0.9) * 900); spot.colour = hex('#a98d60').map((c) => c * (0.78 + 0.22 * twist)); spot.rough = 0.95; spot.bump += 0.0008 * twist; settle(spot, 0.8); },
    tinfoot(spot) { enamel(spot.x > 0 ? '#3d6a86' : '#a2803c', { rough: 0.45, dirt: 1, chips: 2 })(spot); rust(spot, 1); }, cement: plain('#8d877d', 0.95),
    teal(spot) {
      const { x, y, z, u, v, w, h, patch } = spot;
      grain(spot, '#8b6a48', '#4a3422', { dirt: 0 });
      const { colour: wood } = spot, bump = spot.bump, seed = patch.seed * 1.3, long = w > h ? u : v, over = w > h ? v : u;
      const flake = fbm(over * 34 + seed, long * 7, seed, 4) + 0.2 * (1 - ramp(0, 0.012, spot.edge)) + 0.14 * Math.exp(-(((y - 0.42) / 0.12) ** 2)) + 0.1 * (1 - ramp(0.1, 0.24, y)), bare = ramp(0.68, 0.72, flake);
      const coat = blend(hex('#1f5f5a'), hex('#4f8a80'), cap(ramp(0.35, 0.95, y) * 0.75 + (fbm(x * 5, y * 5, z * 5) - 0.5) * 0.8)).map((c) => c * (0.9 + 0.18 * noise(over * 300, long * 7, seed)));
      const old = ramp(0.63, 0.68, flake) * (1 - bare);
      spot.colour = blend(blend(coat, hex('#8fb0a0'), old * 0.45), wood, bare); spot.rough = mix(0.5, 0.85, bare); spot.bump = bump * mix(0.5, 1, bare) - 0.0007 * bare;
      const mud = 1 - ramp(0.02, 0.1, y - 0.17 * fbm(x * 26, 2, z * 26, 3)); spot.colour = blend(spot.colour, hex('#75513a'), 0.72 * mud); spot.rough = mix(spot.rough, 0.95, mud);
      streaks(spot, 0.25, hex('#3a2a1c')); settle(spot, 0.6); dust(spot, 0.45);
      if (x > -0.4 && x < 0.35 && z > 0.7) { const run = ramp(0.62, 0.8, fbm(x * 48, 1.7, 4, 3)) * ramp(0.35, 0.9, y); spot.colour = blend(spot.colour, hex('#4c2f1c'), run * 0.55); }
    },
    gap: plain('#15100c', 0.95),
    backboard(spot) {
      // Behind, one sheet stands for all eight boards.
      const row = (spot.y - 0.094) / 0.2125, k = Math.floor(row), seed = spot.patch.seed ?? 160 + k, joint = spot.patch.seed ? 1 : ramp(0.002, 0.005, Math.min(row - k, 1 - row + k) * 0.2125);
      grain(spot, '#8f7a5e', '#5b4835', { dirt: 0.25, seed }); if (joint < 1) { spot.colour = spot.colour.map((c) => c * (0.12 + 0.88 * joint)); spot.bump -= 0.004 * (1 - joint); }
      const limed = (0.35 * ramp(0.25, 0.5, fbm(spot.x * 2, spot.y * 7, seed, 3)) + 0.65 * ramp(0.38, 0.62, 0.55 * fbm(spot.x * 9 + seed, spot.y * 60, seed, 4) + 0.45 * fbm(spot.x * 3, spot.y * 16, seed + 4, 3) - 0.1 * (1 - ramp(0, 0.02, spot.edge)))) * joint; spot.colour = blend(spot.colour, blend(hex('#5f8a84'), hex('#86a398'), fbm(spot.x * 3, spot.y * 3, seed)), limed * 0.8); const smoke = Math.exp(-(((spot.x + 0.6) / 0.42) ** 2)) * 0.5; spot.colour = blend(spot.colour, hex('#241b15'), smoke * fbm(spot.x * 4, spot.y * 3, 1) * 1.4);
    },
    wood(spot) { grain(spot, '#8a6844', '#432e1d'); }, crate(spot) { grain(spot, '#b08d5c', '#6a4c2e'); },
    steel(spot) {
      const { x, y, z, patch } = spot;
      steel(spot); spot.rough = 0.24 + 0.3 * fbm(x * 3, 1, z * 16) + 0.1 * noise(x * 20, 1, z * 380); spot.bump += 0.0006 * fbm(x * 7, 1, z * 7, 2);
      const scratch = ramp(0.86, 0.96, noise(x * 1.7 + z * 3, 3, z * 150 + x * 9)) * ramp(0.4, 0.6, fbm(x * 3, 8, z * 5)); spot.colour = spot.colour.map((c) => c * (1 - 0.25 * scratch));
      if (!patch.counter) return;
      let tea = 0; for (const [cx, cz, r, k] of rings) { const d = Math.hypot(x - cx, z - cz), a = Math.atan2(x - cx, z - cz); tea = Math.max(tea, Math.exp(-(((d - r) / 0.0022) ** 2)) * ramp(0.25, 0.6, noise(a * 1.4 + k * 9, k * 20)) * (0.35 + 0.4 * k)); }
      const spill = ramp(0.55, 0.66, fbm(x * 9, 5, z * 11, 3) + 0.35 * Math.exp(-(((x - 0.08) / 0.12) ** 2) - ((z - 0.36) / 0.09) ** 2) - 0.12); spot.colour = blend(spot.colour, hex('#4f2f1c'), cap(tea + spill * 0.38)); spot.metal *= 1 - 0.6 * cap(tea + spill * 0.4); spot.rough = mix(spot.rough, 0.13, spill * 0.8);
      const burnt = Math.exp(-((Math.max(0, Math.hypot(x - PAN[0], z - PAN[2]) - 0.1) / 0.09) ** 2)); spot.colour = blend(spot.colour, hex('#17120f'), cap(burnt * (0.55 + 0.7 * fbm(x * 30, 2, z * 30)))); spot.metal *= 1 - 0.8 * burnt; spot.rough = mix(spot.rough, 0.8, burnt);
      const hand = ramp(0.8, 0.86, z) * ramp(0.4, 0.6, fbm(x * 8, y * 20, 2)); spot.colour = blend(spot.colour, hex('#5b4a38'), hand * 0.3);
    },
    alu, brass: metalwork('#a8813c', { rough: 0.34, dirt: 0.3, rusty: 0 }), wire: metalwork('#8f8d88', { rough: 0.35, dirt: 0.1, rusty: 0.45 }), ladle: metalwork('#aaa9a4', { rough: 0.25, dirt: 0, rusty: 0 }), iron,
    soot(spot) { iron(spot); const k = 0.5 + 0.5 * fbm(spot.x * 30, spot.y * 30, spot.z * 30); spot.colour = blend(spot.colour, hex('#15110f'), k); spot.rough = 0.8; spot.metal *= 0.5; },
    pan(spot) {
      alu(spot); const { x, y, z } = spot, a = Math.atan2(x - PAN[0], z - PAN[2]), out = Math.hypot(x - PAN[0], z - PAN[2]) > 0.05 && spot.v < spot.h;
      const burn = cap(1 - ramp(1.2, 1.31, y + 0.05 * (fbm(a * 5, y * 30, 1) - 0.5))); spot.colour = blend(spot.colour, blend(hex('#4a2a17'), hex('#130f0d'), ramp(0.3, 0.9, burn)), burn); spot.metal = mix(1, 0.1, burn); spot.rough = mix(spot.rough, 0.8, burn);
      const drip = out ? ramp(0.72, 0.8, noise(a * 5.5 + 3, 1, 2)) * ramp(1.2, 1.3, y + 0.05 * noise(a * 9, 7)) : 0; spot.colour = blend(spot.colour, hex('#c9a276'), drip * 0.7); spot.bump += drip * 0.0012; spot.metal *= 1 - drip;
    },
    guard(spot) { steel(spot); const near = Math.exp(-(((Math.hypot(spot.x - PAN[0], spot.z - PAN[2]) - 0.15) / 0.12) ** 2)); spot.colour = blend(spot.colour, hex('#3a2618'), cap(near * 1.1 * fbm(spot.x * 9, spot.y * 7, spot.z * 9))); rust(spot, 0.6); dents(spot, 0.006); },
    grip: rubber('#1a1816', { dirt: 0.2 }), knob: plain('#1c1b1a', 0.45), rubber: rubber('#161616', { dirt: 0.2 }), holder: plain('#1a1816', 0.4), bulb(spot) { spot.colour = [1, 0.95, 0.85]; spot.rough = 0.1; },
    flame(spot) { const t = spot.v / spot.h; spot.colour = blend([0.2, 0.45, 1], [0.65, 0.8, 1], t); spot.rough = 1; },
    tea(spot) { const cloud = fbm(spot.x * 44, spot.y * 20, spot.z * 44, 3); spot.colour = spot.patch.glass ? blend(hex('#a06a3f'), hex('#b07b4e'), cloud) : blend(hex('#94552a'), hex('#b87b4b'), cloud); spot.rough = 0.22; if (spot.patch.boil) { const r = Math.hypot(spot.x - PAN[0], spot.z - PAN[2]); spot.colour = blend(spot.colour, hex('#dcb88c'), cap(ramp(0.108, 0.126, r) + ramp(0.62, 0.7, fbm(spot.x * 70, 2, spot.z * 70, 3)))); spot.bump += 0.0015 * noise(spot.x * 260, 1, spot.z * 260); } },
    foam(spot) { spot.colour = blend(hex('#b98657'), hex('#dcbb92'), ramp(0.4, 0.75, noise(spot.x * 900, 1, spot.z * 900) * 0.5 + 0.5 * ramp(0.3, 0, spot.v / spot.h))); spot.rough = 0.4; },
    gas(spot) {
      const { y } = spot, band = spot.patch.gas && y > 0.5 && y < 0.56;
      enamel(band ? '#a8261e' : '#1f3a66', { rough: 0.38, dirt: 0.8, chips: 2.6, under: '#7d766e' })(spot); if (Math.abs(y - 0.447) < 0.012 || y < 0.17 || y > 0.7) rust(spot, 0.9); dents(spot, 0.004);
    },
    regulator: plain('#6f7d86', 0.45), hose(spot) { plain('#b0482c', 0.5)(spot); dust(spot, 0.4); },
    biscuit(spot) { const { x, y, z, u, v, w, h } = spot, pricks = ramp(0.8, 0.95, noise(x * 330, 2, z * 330)); spot.colour = blend(hex('#cf9a58'), hex('#9a6230'), 0.75 * ramp(0.35, 0.7, fbm(x * 90, y * 90, z * 90)) + 0.3 * pricks * (v / h > 0.4 ? 1 : 0)).map((c) => c * (0.92 + 0.08 * Math.sin(u / w * TAU * 24))); spot.rough = 0.85; spot.bump += 0.0006 * noise(x * 400, y * 400, z * 400); settle(spot, 0.35); },
    rusk(spot) { const { x, y, z, patch } = spot, crust = patch.face?.[1] !== 'z' ? 1 : 1 - ramp(0.001, 0.004, spot.edge + 0.002 * noise(x * 300, y * 300, z * 300)), crumb = fbm(x * 260, y * 260, z * 260, 3); spot.colour = blend(blend(hex('#d6a260'), hex('#b2763a'), crumb), blend(hex('#8f572b'), hex('#6e3d1c'), crumb), crust); spot.rough = 0.92; spot.bump -= 0.0012 * ramp(0.55, 0.7, crumb) * (1 - crust); settle(spot, 0.35); },
    khari(spot) { const { x, y, z, v, h, patch } = spot, side = patch.face?.[1] !== 'y', leaf = side ? 0.5 + 0.5 * Math.sin(v / h * TAU * 5 + 3 * fbm(x * 60, y * 60, z * 60)) : 0; spot.colour = side ? blend(hex('#e6c68c'), hex('#a26a30'), leaf * 0.75) : blend(hex('#cf9447'), hex('#93571f'), ramp(0.35, 0.7, fbm(x * 70, y * 70, z * 70))); spot.rough = side ? 0.85 : 0.55; spot.bump -= 0.0012 * leaf; settle(spot, 0.35); },
    redlid(spot) { plain('#a82a20', 0.36)(spot); spot.bump += 0.0008 * (Math.sin(spot.u * 900) > 0 && spot.h > 0.01 && spot.h < 0.03 ? 1 : 0); dust(spot, 0.4); },
    tin(spot) { const { h, v, patch } = spot, t = v / h; enamel(t > 0.3 && t < 0.8 ? '#d9c48a' : patch.label ? '#2f5d43' : '#8f2a1f', { rough: 0.35, dirt: 0.3, chips: 2 })(spot); rust(spot, 0.5); },
    water(spot) { spot.colour = blend(hex('#5b5446'), hex('#8b8674'), fbm(spot.x * 14, 1, spot.z * 14)); spot.rough = 0.06; spot.bump += 0.0012 * fbm(spot.x * 30, 1, spot.z * 30, 2); },
    gamcha(spot) { check(spot, '#a93f36', '#e2d6bd'); },
    packet(spot) {
      // Printed foil: a wavy pale band over the maker's colour, a blurred picture of what is inside, and crimped ends.
      const { patch, x, y, z } = spot, [tone, band] = PACK[patch.tone].map(hex), t = spot.v / spot.h, s = spot.u / spot.w, k = patch.tone * 7 + patch.half * 3, ends = 1 - ramp(0.075, 0.085, Math.min(t, 1 - t));
      const wave = t - 0.56 - 0.05 * Math.sin(s * 4.4 + k), crumbs = fbm(s * 13, t * 18, k, 3), food = ramp(1, 0.75, Math.hypot((s - 0.5) / 0.36, (t - 0.27) / 0.17) + 0.5 * (crumbs - 0.5));
      spot.colour = tone.map((c) => c * (0.78 + 0.4 * t));
      if (!patch.rear) { spot.colour = blend(spot.colour, blend(hex('#c98a3a'), hex('#7a4316'), ramp(0.35, 0.65, crumbs)), food * 0.9); spot.colour = blend(spot.colour, band, ramp(0.0, 0.012, wave) * ramp(0.2, 0.188, wave)); }
      else spot.colour = blend(spot.colour, hex('#cfcabd'), 0.75 * ramp(0.3, 0.29, Math.abs(s - 0.5)) * ramp(0.32, 0.31, Math.abs(t - 0.5)));
      const crinkle = Math.abs(fbm(s * 5, t * 6, k, 3) - 0.5), pull = fbm(s * 26, t * 5, k + 3, 2) * ramp(0.32, 0.5, Math.abs(t - 0.5));
      spot.colour = blend(spot.colour, hex('#d8d4ca'), 0.3 * (1 - ramp(0, 0.03, crinkle)) + ends * (0.25 + 0.2 * Math.sin(t * 330))); spot.colour = blend(spot.colour, hex('#b9ab90'), 0.16);
      spot.rough = 0.24 + 0.16 * fbm(x * 30, y * 30, z * 30); spot.metal = 0.1 + 0.3 * ends; spot.bump += 0.0035 * ramp(0, 0.16, crinkle) + 0.0012 * pull; settle(spot, 0.4); dust(spot, 0.3);
    },
    banana(spot) { const t = spot.v / spot.h, spots = ramp(0.7, 0.78, fbm(spot.x * 95, spot.y * 60, spot.z * 95, 3)); spot.colour = blend(blend(hex('#d9ab2b'), hex('#9a9a34'), ramp(0.2, 0, t)), hex('#4a3018'), cap(spots * 0.8 + ramp(0.93, 0.98, t) + ramp(0.07, 0.02, t) * 0.7)); spot.rough = 0.5; settle(spot, 0.6); },
    stalk: plain('#5b5a2c', 0.8), lemon: plain('#d8c52e', 0.42), chilli: plain('#3f7a2a', 0.3),
    calendar(spot) { const [u, v] = [spot.u / spot.w, 1 - spot.v / spot.h]; spot.colour = v < 0.52 ? blend(blend(hex('#7fa7bd'), hex('#e8c88a'), ramp(0.05, 0.35, v)), hex('#40603a'), ramp(0.36, 0.38, v + 0.05 * noise(u * 6, 2))) : hex('#e2d9c0'); spot.colour = blend(spot.colour, hex(v < 0.64 ? '#8f241c' : '#26262a'), v > 0.52 ? calendar(u, (v - 0.52) / 0.48) : 0); spot.rough = 0.75; aged(spot); },
    notice(spot) {
      const [u, v] = [spot.u / spot.w, 1 - spot.v / spot.h], k = Math.floor(v * 17), inside = u > 0.1 && u < 0.62 + 0.28 * noise(k * 3.3, spot.id) && v > 0.24 && v < 0.88, type = inside && k % 5 !== 4 ? ramp(0.34, 0.5, noise(u * 46, k * 3, spot.id)) * ramp(0.22, 0.32, Math.min((v * 17) % 1, 0.8 - (v * 17) % 1)) : 0;
      spot.colour = blend(hex(spot.x > 0 ? '#d3c69f' : '#c7c0ab'), hex('#4c443d'), type * 0.7); if (v < 0.17 && v > 0.07 && u > 0.18 && u < 0.82) spot.colour = blend(spot.colour, hex('#8f3a2c'), 0.75 * ramp(0.3, 0.45, noise(u * 20, 2, spot.id))); spot.rough = 0.9; aged(spot);
    },
    scene(spot) {
      // A faded print of hills behind a field, in a wooden frame.
      const { x, y } = spot, blot = (a, b) => fbm(x * a, y * b, 3) - 0.5, [u, v] = [spot.u / spot.w, 1 - spot.v / spot.h], rim = Math.min(spot.u, spot.w - spot.u, spot.v, spot.h - spot.v) < 0.014, far = 0.42 + 0.07 * Math.sin(u * 7 + 1) + 0.05 * blot(30, 1), trees = 0.56 + 0.16 * blot(55, 40), k = 0.03 * blot(90, 90);
      spot.colour = blend(hex('#8fa3a6'), hex('#d9bb86'), ramp(0.05, 0.42, v + k)); spot.colour = blend(spot.colour, hex('#7f8c86'), ramp(far, far + 0.02, v + k)); spot.colour = blend(spot.colour, blend(hex('#3f4f30'), hex('#66703f'), blot(80, 80) + 0.5), ramp(trees, trees + 0.02, v + k)); spot.colour = blend(spot.colour, blend(hex('#94884c'), hex('#6f7440'), blot(60, 160) + 0.5), ramp(0.66, 0.7, v + k));
      spot.rough = 0.3; if (rim) { spot.colour = blend(hex('#6e4a2a'), hex('#46301c'), fbm(x * 60, y * 60, 1)); spot.rough = 0.55; spot.bump += 0.002; } aged(spot, 0.6);
    },
    carton(spot) {
      // Plain or once printed board, rubbed back to brown at the corners, shut with tape that has yellowed.
      const { patch, x, y, z, u, v, w, h } = spot, [print, much] = BOX[patch.tone], t = v / h, cloud = fbm(x * 9, y * 9, z * 9 + patch.tone), flutes = Math.sin(u * 900);
      spot.colour = blend(hex('#a98559'), hex('#80603b'), cloud).map((c) => c * (0.97 + 0.03 * flutes)); spot.rough = 0.88; spot.bump += 0.00015 * flutes + 0.003 * fbm(x * 12, y * 12, z * 12, 2);
      const rub = fbm(x * 40, y * 40, z * 40, 3), kept = much * ramp(0.003, 0.02, spot.edge + 0.02 * (rub - 0.5)) * (1 - 0.7 * ramp(0.6, 0.72, rub)); if (patch.face !== '+y' && t < 0.8) spot.colour = blend(spot.colour, hex(print), kept * (0.75 + 0.3 * cloud));
      const tape = Math.abs(u - w / 2) < 0.022 && (patch.face === '+y' || t > 0.72 + 0.03 * noise(u * 500, 1)); if (tape) { spot.colour = blend(spot.colour, hex('#c0924e'), 0.6); spot.rough = 0.35; }
      aged(spot, 0.7); dust(spot, 0.9, { low: 3 });
    },
    bucket(spot) { plain('#9a3d33', 0.45)(spot); wear(spot, hex('#b8786c'), { amount: 1, metal: 0, rough: 0.8 }); streaks(spot, 0.4); dust(spot, 0.9); },
    sack(spot) { const weave = Math.sin(spot.u * 1500) * Math.sin(spot.v * 1500); spot.colour = blend(hex('#a98f66'), hex('#7d6442'), fbm(spot.x * 9, spot.y * 9, spot.z * 9)).map((c) => c * (0.9 + 0.12 * weave)); spot.rough = 0.96; spot.bump += 0.0005 * weave; settle(spot, 0.8); dust(spot, 0.6); },
    sign(spot) {
      const [u, v] = [spot.u / spot.w, 1 - spot.v / spot.h];
      spot.colour = hex('#dda33a').map((c) => c * (0.9 + 0.2 * fbm(u * 5, v * 2, 3))); spot.rough = 0.42; spot.metal = 0;
      if (!spot.patch.rim) {
        const inset = Math.min(u * 4.84, (1 - u) * 4.84, v, 1 - v); if (inset > 0.055 && inset < 0.1) spot.colour = hex('#7c2018');
        // The hand shakes a little, and the brush runs dry in places.
        const [du, dv] = [0.0022 * (fbm(u * 34, v * 8, 1, 2) - 0.5), 0.02 * (fbm(u * 30, v * 7, 9, 2) - 0.5)], ink = board(u + du, v + dv) * (0.93 - 0.3 * ramp(0.62, 0.8, fbm(u * 24, v * 40, 5, 3))), shade = board(u + du - 0.0045, v + dv - 0.024); spot.colour = blend(blend(spot.colour, hex('#f3e6c4'), shade), hex('#7c2018'), ink); spot.bump += 0.0002 * ink;
        const cup = glassMark(u, v); spot.colour = blend(spot.colour, hex('#7c2018'), cup);
      }
      dents(spot, 0.004); wear(spot, hex('#6b625a'), { amount: 0.9, metal: 0.5 });
      for (const [a, b] of [[0.025, 0.11], [0.975, 0.11], [0.025, 0.89], [0.975, 0.89]]) { const run = Math.exp(-(((u - a) * 90) ** 2)) * ramp(b - 0.02, b + 0.03, v) * (1 - ramp(b + 0.1, b + 0.5, v)); spot.colour = blend(spot.colour, hex('#6b3a1f'), run * 0.7); }
      streaks(spot, 0.2, hex('#5a4128')); spot.colour = blend(spot.colour, hex('#c9b48a'), 0.16 * ramp(0.5, 1, v)); settle(spot, 0.4);
    },
  };
}
/** A checked cotton towel. */
export function check(spot, line, ground) { const at = (t) => { const k = ((t / 0.024) % 1 + 1) % 1; return k < 0.42 ? 1 : k > 0.6 && k < 0.68 ? 0.8 : 0; }; const much = (at(spot.u) + at(spot.v)) / 2, thread = Math.sin(spot.u * 2400) * Math.sin(spot.v * 2400); spot.colour = blend(hex(ground), hex(line), much).map((c) => c * (0.92 + 0.08 * thread) * (0.9 + 0.2 * fbm(spot.x * 12, spot.y * 12, spot.z * 12))); spot.rough = 0.95; spot.bump += 0.0003 * thread; settle(spot, 0.6); }
function aged(spot, much = 1) { const stain = fbm(spot.x * 13, spot.y * 13, 5); spot.colour = blend(spot.colour, hex('#8a6a42'), cap(much * (0.1 + 0.35 * ramp(0.5, 0.8, stain) + 0.3 * (1 - ramp(0, 0.03, spot.edge))))); settle(spot, 0.4); }
