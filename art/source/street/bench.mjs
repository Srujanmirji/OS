/**
 * The bench in front of the chaha stall and its small table.
 * The stall's own coordinates, in metres, so these join the stall's mesh and use its paint.
 */
import { TAU, box, flat, note, place, plate, repeat } from './kit.mjs';

/** `src/universe/chaha.ts` holds the same places. Middle of the seat. People sit on it facing +z, at `top`. */
export const BENCH = { at: [-0.03, 0, 1.5], size: [1.54, 0.32], top: 0.46 };
export const TABLE = { at: [-0.03, 0, 1.76], size: [0.26, 0.26], top: 0.66 };
/** One box round both, still in the stall's coordinates: its centre and half its size. */
export const BENCH_BOX = { position: [-0.03, 0.33, 1.615], half: [0.77, 0.33, 0.275] };

/** A plank lying flat with its top at y = 0. `edge` lists how far each corner is worn back, so no two ends match. */
const plank = (w, thick, d, seed, edge) => {
  const [x, y] = [w / 2, d / 2], [a, b, c, e] = edge;
  const outline = [[-x + a, -y], [x - b, -y], [x, -y + b * 1.6], [x - c * 0.4, y - c], [x - c * 2, y], [-x + e, y], [-x + e * 0.3, y - e * 1.4]];
  return place(plate('wood', outline, thick, { bevel: 0.004, steps: 1, seed, density: 0.8 }), { at: [0, -thick / 2, 0], tilt: -Math.PI / 2 });
};
/** A sawn length of wood. Only the ones that catch the light get a rolled edge. */
const post = ([w, h, d], seed, facts = {}) => note(plate('wood', [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], d, { bevel: 0.003, steps: 1 }), { seed, density: 0.7, ...facts });
const rail = (size, at, seed, faces = '+x-x+y-y+z-z') => box('wood', size, at, 0, { seed, density: 0.6, faces });
/** `place` leaves twins behind, so nails are put straight where they end up: `on` is the middle of the bench or the table. */
const nails = (on, spots) => repeat(flat('iron', Array.from({ length: 6 }, (_, i) => [Math.cos(i * TAU / 6) * 0.0045, Math.sin(i * TAU / 6) * 0.0045])), spots.map(([x, y, z]) => ({ at: [x + on[0], y, z + on[2]], tilt: -Math.PI / 2 })));

/** Too thin and too far under to be seen from across the plaza, so the far shape leaves them out. */
const HIDDEN = { small: true };

function seat() {
  const thick = 0.032, under = BENCH.top - thick, ends = [-0.61, 0.61];
  // Legs lean out along z, and stand on the ground at y = 0.
  const lean = 0.07;
  return [
    ...place(plank(1.54, thick, 0.156, 301, [0.004, 0.012, 0.007, 0.01]), { at: [0, BENCH.top, 0.082] }),
    ...place(plank(1.532, thick, 0.154, 302, [0.014, 0.005, 0.011, 0.004]), { at: [-0.002, BENCH.top, -0.083] }),
    ...ends.flatMap((x, i) => [
      ...[1, -1].flatMap((side) => place(post([0.05, under / Math.cos(lean) + 0.001, 0.036], 310 + i * 2 + (side > 0 ? 1 : 0)), { at: [x, -0.001, side * 0.133], tilt: -side * lean })),
      ...note(rail([0.03, 0.05, 0.27], [x - Math.sign(x) * 0.04, under - 0.025, 0], 320 + i), HIDDEN),
      ...note(rail([0.024, 0.04, 0.27], [x + Math.sign(x) * 0.037, 0.15, 0], 322 + i), HIDDEN),
    ]),
    // The long stretcher and two braces keep it from rocking.
    ...rail([1.2, 0.045, 0.022], [0, 0.15, 0], 330),
    ...note([-1, 1].flatMap((side) => place(rail([0.03, 0.34, 0.02], [0, 0.17, 0], 331 + side), { at: [side * 0.37, 0.155, 0.018 * side], roll: -side * 0.6 })), HIDDEN),
  ];
}

function table() {
  const thick = 0.022, under = TABLE.top - thick, x = 0.095, front = 0.1;
  // The top reaches a little over the bench, so the back legs stand forward, clear of the seat.
  const back = -0.05, middle = (front + back) / 2, deep = front - back;
  return [
    ...place(plank(0.26, thick, 0.128, 340, [0.003, 0.006, 0.004, 0.007]), { at: [0, TABLE.top, 0.066] }),
    ...place(plank(0.258, thick, 0.127, 341, [0.007, 0.003, 0.006, 0.003]), { at: [0.001, TABLE.top, -0.0655] }),
    ...[[-x, front], [x, front], [-x, back], [x, back]].flatMap(([px, pz], i) => place(post([0.032, under, 0.032], 350 + i), { at: [px, 0, pz] })),
    ...[front, back].flatMap((z, i) => rail([2 * x, 0.05, 0.016], [0, under - 0.025, z], 360 + i, '+z-z-y')),
    ...[-x, x].flatMap((px, i) => rail([0.016, 0.05, deep], [px, under - 0.025, middle], 362 + i, '+x-x-y')),
    ...note([front, back].flatMap((z, i) => rail([2 * x, 0.028, 0.014], [0, 0.17 + 0.02 * i, z], 364 + i, '+y-y+z-z')), HIDDEN),
  ];
}

export const bench = () => [
  ...place(seat(), { at: BENCH.at }), ...place(table(), { at: TABLE.at }),
  ...nails(BENCH.at, [-0.61, 0.61].flatMap((x) => [0.12, 0.045, -0.05, -0.125].map((z, i) => [x + 0.006 * (i % 2) - Math.sign(x) * 0.036, BENCH.top + 0.0006, z]))),
  ...nails(TABLE.at, [[-0.095, 0.1], [0.095, 0.096], [-0.095, -0.05], [0.095, -0.046]].map(([x, z]) => [x, TABLE.top + 0.0006, z])),
];
