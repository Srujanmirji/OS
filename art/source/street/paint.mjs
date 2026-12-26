/** Brushes shared by the street things. A spot has its place, its way, its open sky `ao`, and how far it is from the chart's `edge`. */
import { blend, fbm, hex, noise, ramp } from './bake.mjs';

const DUST = hex('#8d7358'), SOOT = hex('#14110f');
const cap = (x) => Math.max(0, Math.min(1, x));

/** Road dust: low down, on what faces up, and in the corners, in uneven clouds. `amount` is 0 to 1. */
export function dust(spot, amount = 1, { low = 0.75, colour = DUST } = {}) {
  const { x, y, z, ny, ao } = spot;
  const cloud = fbm(x * 5, y * 5, z * 5), grain = fbm(x * 46, y * 46, z * 46, 3);
  const height = 1 - ramp(0.1, low, y + (cloud - 0.5) * 0.5);
  const much = cap(amount * (0.1 + height * 0.62 + Math.max(0, ny) * 0.3 + (1 - ao) * 0.25) * (0.35 + 1.3 * cloud) * (0.6 + 0.8 * grain));
  spot.colour = blend(spot.colour, colour, much * 0.8);
  spot.rough = spot.rough + (0.93 - spot.rough) * cap(much * 1.5);
  spot.metal *= 1 - cap(much * 1.1);
}
/** Rain marks running down an upright face. */
export function streaks(spot, amount = 0.3, colour = DUST) {
  const across = Math.abs(spot.nx) > Math.abs(spot.nz) ? spot.z : spot.x;
  const line = ramp(0.55, 0.85, fbm(across * 60, spot.y * 1.6, 3.1, 3)) * (1 - Math.abs(spot.ny));
  spot.colour = blend(spot.colour, colour, line * amount);
  spot.rough += line * amount * 0.4;
}
/** Thin scratches and chips to whatever is under the paint. */
export function wear(spot, under, { amount = 1, rough = 0.5, metal = 0.7, edge = 0.006 } = {}) {
  const { x, y, z } = spot;
  const chips = ramp(0.8, 0.84, fbm(x * 38, y * 38, z * 38, 3) + amount * 0.13 * (1 - ramp(0, edge, spot.edge)) + amount * 0.03);
  const scratch = ramp(0.9, 0.97, noise(x * 9 + y * 3, y * 160 + x * 11, z * 9)) * ramp(0.62, 0.75, fbm(x * 4, y * 4, z * 4 + 7));
  const bare = cap(chips + scratch * 0.5 * amount);
  spot.colour = blend(spot.colour, under, bare); spot.rough += (rough - spot.rough) * bare; spot.metal += (metal - spot.metal) * bare; spot.bump -= bare * 0.0004;
}
export function rust(spot, amount = 0.5) {
  const { x, y, z, ao } = spot;
  const much = cap(ramp(0.56, 0.74, fbm(x * 14, y * 14, z * 14) + (1 - ao) * 0.12) * amount);
  spot.colour = blend(spot.colour, blend(hex('#6d3a1f'), hex('#3a2217'), fbm(x * 60, y * 60, z * 60)), much);
  spot.rough += (0.95 - spot.rough) * much; spot.metal *= 1 - much; spot.bump += much * 0.0006 * noise(x * 300, y * 300, z * 300);
}
/** Sheet metal is never quite flat. */
export const dents = (spot, depth = 0.0025) => { spot.bump += depth * (fbm(spot.x * 5.5, spot.y * 5.5, spot.z * 5.5, 2) - 0.5); };
/** Darkens the corners a little more than the lights will. */
export const settle = (spot, amount = 0.45) => { spot.colour = blend(spot.colour, SOOT, cap((1 - spot.ao) ** 1.6 * amount)); };

/** Gloss paint over steel. */
export const enamel = (colour, { rough = 0.24, dirt = 0.7, chips = 0.7, under = '#5a5a58' } = {}) => {
  const [paint, steel] = [hex(colour), hex(under)];
  return (spot) => {
    const { x, y, z } = spot, faded = fbm(x * 2.2, y * 2.2, z * 2.2);
    spot.colour = paint.map((c) => c * (0.86 + 0.28 * faded)); spot.rough = rough + 0.16 * fbm(x * 9, y * 9, z * 9); spot.metal = 0;
    dents(spot); wear(spot, steel, { amount: chips }); settle(spot); streaks(spot, 0.16 * dirt); dust(spot, dirt);
  };
};
export const metalwork = (colour, { rough = 0.28, dirt = 0.5, rusty = 0.35, scratch = 1 } = {}) => {
  const base = hex(colour);
  return (spot) => {
    const { x, y, z } = spot, smear = fbm(x * 12, y * 12, z * 12);
    spot.colour = base.map((c) => c * (0.88 + 0.2 * smear)); spot.metal = 1;
    spot.rough = rough + 0.22 * smear + 0.12 * scratch * noise(x * 210, y * 14, z * 210);
    spot.bump += 0.0002 * scratch * noise(x * 260, y * 18, z * 260);
    if (rusty) rust(spot, rusty); settle(spot, 0.5); dust(spot, dirt);
  };
};
/** Coated canvas: a fine weave, soft creases, and dust in the folds. */
export const canvas = (colour, { rough = 0.78, dirt = 0.8, weave = 900 } = {}) => {
  const cloth = hex(colour);
  return (spot) => {
    const { x, y, z, u, v } = spot, crease = Math.abs(fbm(x * 4, y * 5, z * 4, 2) - 0.5), fold = (1 - ramp(0, 0.09, crease)) * ramp(0.45, 0.7, fbm(x * 2.5, y * 2.5, z * 2.5 + 5));
    spot.colour = cloth.map((c) => c * (0.85 + 0.4 * fbm(x * 3, y * 3, z * 3)) + 0.018 * fold);
    spot.rough = rough + 0.12 * noise(x * 20, y * 20, z * 20);
    spot.bump += 0.0022 * fold + 0.004 * fbm(x * 5, y * 6, z * 5, 2) + 0.00012 * Math.sin(u * weave * 3) * Math.sin(v * weave * 3);
    settle(spot); dust(spot, dirt, { low: 0.9 });
  };
};
export const rubber = (colour = '#19191a', { dirt = 0.9 } = {}) => {
  const base = hex(colour);
  return (spot) => { spot.colour = base.map((c) => c * (0.85 + 0.3 * fbm(spot.x * 9, spot.y * 9, spot.z * 9))); spot.rough = 0.82; settle(spot, 0.3); dust(spot, dirt); };
};
/** Rexine: a pebbled grain, worn pale and shiny where people sit. */
export const rexine = (colour, { shine = 0.2, stripe } = {}) => {
  const base = hex(colour);
  return (spot) => {
    const { x, y, z } = spot, worn = ramp(0.45, 0.75, fbm(x * 4, y * 4, z * 4)) * Math.max(0, spot.ny, 0.3);
    spot.colour = base.map((c) => c * (0.8 + 0.3 * fbm(x * 6, y * 6, z * 6)) + 0.05 * worn);
    spot.rough = 0.55 - shine * worn + 0.1 * noise(x * 40, y * 40, z * 40);
    spot.bump += 0.00025 * noise(x * 420, y * 420, z * 420) - 0.001 * (1 - ramp(0, 0.05, Math.abs(fbm(x * 8, y * 8, z * 8) - 0.5)));
    stripe?.(spot); settle(spot); dust(spot, 0.3, { low: 0.5 });
  };
};
export { blend, cap, fbm, hex, noise, ramp };
