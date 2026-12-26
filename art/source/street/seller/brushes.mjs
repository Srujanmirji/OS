/** Paint for the seller. Faces are painted in the head's own space, so a line or a hair does not stop at a seam. */
import { Matrix4, Vector3 } from 'three';
import { blend, cap, fbm, hex, metalwork, noise, ramp, settle } from '../paint.mjs';

const bell = (d, s) => Math.exp(-d * d / (2 * s * s)), luma = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
/** How near a point is to a line through points, 0 to 1. */
const line = (x, y, points, wide) => { let best = 0; for (let i = 1; i < points.length; i += 1) { const [a, b] = [points[i - 1], points[i]], dx = b[0] - a[0], dy = b[1] - a[1], t = cap(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)), w = points[i][2] ?? 1, w0 = a[2] ?? 1; best = Math.max(best, bell(Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t), wide) * (w0 + (w - w0) * t)); } return best; };
const mm = (list) => list.map(([x, y, w]) => [x / 1000, y / 1000, w ?? 1]);
// Lines of the face, for x to either side, in millimetres: [out from the middle, height, strength].
const FOLD = mm([[15, 1558, 0.4], [20, 1550, 1], [26, 1539, 1], [31, 1526, 0.9], [33, 1514, 0.4]]), JOWL = mm([[27, 1512, 0.3], [30, 1503, 0.9], [31, 1494, 0.5]]);
const BAG = mm([[17, 1572, 0.4], [24, 1567, 1], [33, 1566, 1], [42, 1571, 0.5]]), CREASE = mm([[17, 1594, 0.6], [26, 1599, 1], [36, 1598, 1], [47, 1589, 0.7]]);
const CROW = [mm([[47, 1587, 1], [56, 1593, 0.7], [64, 1597, 0]]), mm([[48, 1583, 1], [58, 1583, 0.8], [67, 1581, 0]]), mm([[47, 1579, 0.9], [55, 1573, 0.7], [62, 1564, 0]])];
const FROWN = mm([[5, 1611, 0.8], [6.5, 1602, 1], [5, 1594, 0.3]]);

// His arms move, so the shade between them and his shirt may not be painted black.
const airy = (spot) => { spot.ao = 0.42 + 0.58 * spot.ao; };

export function makeBrushes({ read, head, forehead }) {
  const back = new Matrix4().copy(head).invert(), p = new Vector3();
  const TINT = [0.79, 0.735, 0.69];
  const source = (spot, name) => { const [u, v, metres] = spot.patch.src; return read[name](u + spot.u / metres, v + spot.v / metres); };
  const pores = (x, y, z) => fbm(x * 900, y * 900, z * 900, 2) - 0.5;

  /** How much hair grows here: bald at the temples' corners, thin on top, thick at the sides and back. */
  const growth = (x, y, z) => {
    const ax = Math.abs(x), wave = 0.006 * (fbm(x * 45, y * 45, z * 45) - 0.5);
    const line0 = 1.65 + 0.009 * bell(ax - 0.036, 0.014), front = ramp(line0 - 0.004, line0 + 0.022, y + wave) * (0.66 + 0.34 * ramp(0.09, 0.05, z)), edge = 0.078 + 0.016 * ramp(1.615, 1.655, y) + wave;
    // The ears are at z 0.027 to 0.072, up to 1.595: hair grows over them, slants down behind them, and leaves a short sideburn in front.
    const over = 1.601 - 1.15 * Math.max(0, 0.03 - z), side = ramp(edge + 0.007, edge - 0.012, z) * ramp(over - 0.006, over + 0.009, y + wave) * ramp(1.49, 1.51, y);
    const burn = ramp(0.067, 0.071, z) * ramp(edge + 0.006, edge - 0.006, z) * ramp(1.56, 1.58, y + wave * 1.5) * ramp(0.06, 0.066, ax), bald = 0.34 * bell(Math.hypot(x, z - 0.02), 0.045) * ramp(1.66, 1.69, y);
    return cap(Math.max(front, side, burn * 0.62) - bald);
  };
  /** Strands: thin lines that run back from the forehead and round the sides. Returns 0 to 1, a new number for each hair. */
  const strands = (x, y, z) => { const a = Math.atan2(x, y - 1.565) * 0.1, bend = 0.0015 * Math.sin(z * 45 + a * 30) + 0.003 * noise(z * 40, a * 60, 2); return { fine: noise((a + bend) * 1650, z * 30, 1.5), clump: noise((a + bend) * 480, z * 24, 6.5), own: noise((a + bend) * 1500, z * 12, 8.5) }; };
  function hair(spot, x, y, z, skin) {
    const grow = growth(x, y, z); if (grow <= 0.004) { spot.colour = skin; return; }
    if (Math.abs(x) > 0.082 && y < 1.6 && z > 0.022) { spot.colour = skin; return; } // not on his ears
    const { fine, clump, own } = strands(x, y, z), mass = fine * 0.62 + clump * 0.38, on = ramp(0.94 - grow * 1.12, 1.24 - grow * 1.12, mass + 0.02);
    const grey = cap(0.4 + 0.36 * ramp(1.655, 1.6, y) + 0.1 * ramp(0.02, 0.05, z)), // Grey hairs lie among dark ones, so from any distance they mix.
      white = ramp(1.0 - grey, 1.75 - grey, own * 0.55 + clump * 0.2 + noise(own * 91, z * 60, x * 60) * 0.4);
    const strand = blend(hex('#231e1b'), hex('#8b847d'), white).map((c) => c * (0.72 + 0.45 * fine));
    spot.colour = blend(skin.map((c, i) => c * (1 - [0.58, 0.62, 0.64][i] * grow)), strand, on); spot.rough = 0.84 - 0.14 * fine * on; spot.bump += 0.0011 * on * (mass - 0.3);
  }
  function bare(spot, c) { // skin that has stood by a stove for forty years
    const { x, y, z } = spot, blotch = fbm(x * 38, y * 38, z * 38), mole = ramp(0.955, 0.97, noise(x * 210, y * 210, z * 210));
    spot.colour = c.map((q, i) => q * TINT[i] * (0.9 + 0.2 * blotch) * (1 + 0.12 * pores(x, y, z))); spot.colour = blend(spot.colour, hex('#2c1a13'), mole * 0.45);
    spot.bump += 0.00022 * pores(x, y, z) + 0.0005 * (fbm(x * 210, y * 210, z * 210, 2) - 0.5);
  }
  return {
    skin(spot) {
      p.set(spot.x, spot.y, spot.z).applyMatrix4(back); const { x, y, z } = p, ax = Math.abs(x), front = ramp(0.03, 0.075, z);
      let c = source(spot, 'skin-base');
      // The young man's hairline is painted on his skin: plain skin goes over it.
      const old = cap(Math.max(ramp(1.628, 1.638, y) * ramp(-0.05, 0.02, z), Math.max(ramp(0.07, 0.05, z), ramp(0.054, 0.058, ax)) * ramp(1.53, 1.55, y) * ramp(0.52, 0.42, luma(c)))); c = blend(c, forehead, old);
      if (y < 1.565 && front > 0) c = blend(c, forehead, front * 0.55 * ramp(0.03, 0.05, ax)); // his neat stubble goes too
      spot.rough = 0.6 + 0.16 * fbm(x * 60, y * 60, z * 60) - 0.1 * bell(x, 0.03) * ramp(1.55, 1.63, y) * front; bare(spot, c);
      const mouth = bell(y - 1.5195, 0.007) * bell(x, 0.021) * front;
      spot.colour = blend(spot.colour, hex('#5d3a33'), 0.62 * mouth); // dull lips
      const wob = 0.0012 * (fbm(x * 130, y * 130, 5) - 0.5), [X, Y] = [ax + wob, y + 0.0012 * (fbm(x * 90, y * 90, 9) - 0.5)];
      const crow = Math.max(...CROW.map((l) => line(X, Y, l, 0.0009))), lines = [1.6245, 1.6335, 1.6425].reduce((m, h, i) => Math.max(m, bell(Y - h - 0.0016 * Math.cos(x * 62 + i * 2.1) - 0.0016 * fbm(x * 75, i * 9), 0.0008) * bell(x, 0.032 - i * 0.003) * ramp(0.12, 0.7, noise(x * 85 + 7, i * 7))), 0);
      const creases = [[line(X, Y, FOLD, 0.0024), 0.36, 0.0013], [line(X, Y, JOWL, 0.0026), 0.2, 0.0007], [line(X, Y, BAG, 0.0015), 0.3, 0.0008], [line(X, Y, CREASE, 0.0012), 0.36, 0.0008], [crow, 0.24, 0.00055], [line(X, Y, FROWN, 0.0012), 0.26, 0.0007], [lines, 0.2, 0.00042]];
      let dark = 0; for (const [k, shade, deep] of creases) { dark = Math.max(dark, k * shade * front); spot.bump -= k * deep * front; }
      dark = Math.max(dark, 0.3 * bell(y - 1.576, 0.007) * bell(ax - 0.03, 0.013) * front); // tired eyes
      spot.colour = blend(spot.colour, hex('#2a1610'), dark);
      const neck = ramp(1.5, 1.47, y), rings = neck * ramp(0.62, 0.8, noise(y * 95 + 2 * noise(x * 20, 1), x * 6, 3)); spot.bump -= 0.0008 * rings; spot.colour = blend(spot.colour, hex('#2a1610'), 0.2 * rings);
      const warm = bell(y - 1.552, 0.009) * bell(x, 0.018) * ramp(0.13, 0.15, z) + 0.5 * bell(y - 1.552, 0.012) * bell(ax - 0.045, 0.012) * front; spot.colour = blend(spot.colour, hex('#8a4a38'), 0.22 * cap(warm));
      // White and black stubble, a few days old.
      const beard = cap(ramp(1.553, 1.535, y + 0.18 * Math.max(0, ax - 0.045)) * ramp(1.468, 1.485, y) * ramp(0.025, 0.05, z) - 0.9 * mouth), bristle = noise(x * 1500, y * 750, z * 1500);
      spot.colour = blend(spot.colour, hex('#3c302b'), 0.24 * beard); spot.colour = blend(spot.colour, hex('#b9b2a8'), beard * 0.42 * ramp(0.66, 0.8, bristle)); spot.colour = blend(spot.colour, hex('#1c1513'), beard * 0.5 * ramp(0.7, 0.85, noise(x * 1500 + 40, y * 750, z * 1500)));
      const lip = bell(y - 1.533 + 9 * ax * ax, 0.0045) * ramp(0.036, 0.028, ax) * front, brow = bell(y - 1.6035 - 0.006 * Math.sin(Math.min(1, (ax - 0.0125) / 0.027) * 2.1) + 0.0035, 0.0034) * ramp(0.01, 0.015, ax) * ramp(0.052, 0.04, ax) * front;
      spot.colour = blend(spot.colour, hex('#2b2421'), 0.85 * lip + 0.72 * brow * (0.55 + 0.45 * noise(x * 700 - y * 500, y * 300)));
      hair(spot, x, y, z, spot.colour); settle(spot, 0.3);
    },
    scalp(spot) { p.set(spot.x, spot.y, spot.z).applyMatrix4(back); spot.rough = 0.5; bare(spot, forehead); hair(spot, p.x, p.y, p.z, spot.colour); settle(spot, 0.2); },
    hairs(spot) { const own = Math.floor(spot.u / 0.0006), k = cap((spot.u - 0.0008) / 0.0104); spot.colour = blend(hex('#1d1816'), hex('#c2bcb3'), ramp(0.25, 0.85, k + 0.3 * (noise(own * 3.7, 2.2) - 0.5))).map((c) => c * (0.8 + 0.35 * spot.v / 0.012)); spot.rough = 0.55; spot.ao = 0.9; },
    eye(spot) { const c = source(spot, 'skin-base'), white = ramp(0.35, 0.6, luma(c)); spot.colour = blend(blend(c, hex('#25160e'), 0.6), [0.6, 0.52, 0.44], white); spot.rough = 0.12; spot.ao = 0.55 + 0.45 * spot.ao; },
    inside(spot) { spot.colour = hex('#2e1512'); spot.rough = 0.7; spot.ao *= 0.5; },
    hand(spot) {
      const c = source(spot, 'skin-base'); spot.rough = 0.62; const l = luma(c) / luma(forehead);
      // Palms stay paler; the join with the forearm fades to its plain colour.
      const wrist = spot.patch.wrist ? cap(spot.patch.wrist(spot)) : 0; bare(spot, blend(c.map((q, i) => q * (0.72 + 0.28 * l) * [1, 0.98, 0.96][i]), forehead, wrist));
      spot.colour = blend(spot.colour, hex('#38211a'), 0.4 * cap(ramp(0.94, 0.72, l)) * (1 - wrist)); settle(spot, 0.4);
    },
    arm(spot) { spot.rough = 0.62; bare(spot, forehead); const { x, y, z } = spot, vein = 1 - ramp(0, 0.035, Math.abs(fbm(x * 13 + 3, y * 9, z * 13, 2) - 0.5)), down = ramp(0.8, 0.95, noise(spot.u * 2100, spot.v * 240 + spot.u * 90, 4)); spot.bump += 0.0007 * vein; spot.colour = blend(spot.colour, hex('#241714'), 0.2 * down * ramp(0.02, 0.08, spot.v) * ramp(0.2, 0.0, Math.abs(spot.u - 0.12) - 0.02)); spot.ao = 0.9; settle(spot, 0.3); },
    shirt: (spot) => cloth(spot), cuff: (spot) => cloth(spot),
    button(spot) { spot.colour = hex('#cfc8b8'); spot.rough = 0.35; },
    lungi(spot) { const [a, b] = [spot.u % 0.06, spot.v % 0.06].map((q) => (q < 0.004 || (q > 0.03 && q < 0.032) ? 1 : 0)); spot.colour = blend(hex('#3b4763'), hex('#8d8f96'), 0.3 * (a + b)).map((c) => c * (0.8 + 0.35 * fbm(spot.x * 9, spot.y * 9, spot.z * 9))); spot.rough = 0.9; settle(spot, 0.7); },
    towel(spot) {
      airy(spot);
      const { u, v, x, y, z } = spot, bandU = ramp(0.35, 0.5, Math.abs((u / 0.021) % 1 - 0.5) * 2) , bandV = ramp(0.35, 0.5, Math.abs((v / 0.021) % 1 - 0.5) * 2), check = (bandU + bandV) / 2, thread = 0.5 + 0.5 * Math.sin(u * 5200) * Math.sin(v * 5200), end = ramp(0.055, 0.05, v) * ramp(0.03, 0.034, v);
      spot.colour = blend(blend(hex('#cbb9a4'), hex('#8f2f2a'), 0.12 + 0.8 * check), hex('#7a2522'), end * 0.8).map((c) => c * (0.78 + 0.34 * fbm(x * 14, y * 14, z * 14)) * (0.93 + 0.1 * thread));
      stain(spot, 0.5); spot.rough = 0.95; spot.bump += 0.00018 * thread + 0.002 * fbm(x * 40, y * 12, z * 40, 3); settle(spot, 0.7);
    },
    thread(spot) { spot.colour = hex(noise(spot.v * 300) > 0.6 ? '#b0702f' : '#8e2320').map((c) => c * (0.7 + 0.4 * noise(spot.v * 1200, spot.u * 400))); spot.rough = 0.9; spot.ao = 0.85; },
    kettle(spot) {
      const { x, y, z, u, v, patch } = spot; metalwork('#bdbcb7', { rough: 0.3, dirt: 0.12, rusty: 0, scratch: 0.8 })(spot);
      const low = patch.spout ? 0 : patch.ear ? 0.2 : patch.under ? 1 : ramp(0.055, 0.0, v + 0.03 * (fbm(u * 30, v * 30, 2) - 0.5)); // soot from the stove, burnt on
      spot.colour = blend(spot.colour, hex('#1b1613'), low * 0.85 * (0.5 + 0.6 * fbm(x * 50, y * 50, z * 50))); spot.metal *= 1 - 0.8 * low; spot.rough += 0.4 * low;
      const drip = patch.spout ? ramp(patch.height * 0.72, patch.height, v) * (0.5 + 0.5 * noise(u * 160, v * 30)) : ramp(0.7, 0.85, noise(u * 95 + 0.3, 4)) * ramp(0.06, 0.13, v) * 0.3;
      spot.colour = blend(spot.colour, hex('#5b3620'), 0.55 * drip); spot.metal *= 1 - 0.6 * drip; spot.rough += 0.12 * drip; spot.ao = 0.5 + 0.5 * spot.ao;
    },
    wire: metalwork('#9b9a96', { rough: 0.4, dirt: 0.2, rusty: 0.2 }), knob(spot) { spot.colour = hex('#1d1a18'); spot.rough = 0.4; }, hole(spot) { spot.colour = hex('#3a2114'); spot.rough = 0.5; },
    cord(spot) { const turn = Math.abs(((spot.v * 260 + spot.u * 18) % 1) - 0.5) * 2; spot.colour = blend(hex('#3a2c20'), hex('#9b7f5a'), turn * (0.6 + 0.4 * noise(spot.u * 300, spot.v * 300))); spot.bump += 0.0009 * turn; spot.rough = 0.92; },
    tea(spot) { const froth = spot.patch.top ? ramp(0.5, 0.72, fbm(spot.x * 190, spot.z * 190, 3) + 0.3 * ramp(0.006, 0.0, spot.v)) : 0.25 * ramp(0.058, 0.066, spot.v); spot.colour = blend(hex('#9c5a29'), hex('#c8985a'), froth * 0.75); spot.rough = 0.2 + 0.3 * froth; spot.ao = 0.85; },
    stream(spot) { spot.colour = blend(hex('#b0713f'), hex('#d9ab7a'), 0.6 * noise(spot.u * 500, spot.v * 60)); spot.rough = 0.14; spot.ao = 1; },
  };
  function stain(spot, amount) { // old splashes of tea, darker at their rims
    const { x, y, z } = spot, n = fbm(x * 17 + 4, y * 17, z * 17, 3), pool = ramp(0.6, 0.63, n), ring = pool * (1 - ramp(0.63, 0.67, n)), drops = ramp(0.86, 0.9, noise(x * 85, y * 85, z * 85));
    spot.colour = blend(spot.colour, hex('#8a6238'), amount * cap(0.28 * pool + 0.35 * ring + 0.5 * drops));
  }
  function cloth(spot) { // a cotton shirt washed too often
    airy(spot);
    const { u, v, x, y, z } = spot, near = (q, step, wide) => { const d = Math.abs(((q / step) % 1 + 1) % 1 - 0.5) * step; return 1 - ramp(wide - 0.0004, wide + 0.0004, d); };
    const weave = 0.5 + 0.5 * Math.sin(u * 4700) * Math.sin(v * 4700), blue = (near(u, 0.024, 0.0026) + near(v, 0.024, 0.0026)) * 0.42, brown = (near(u + 0.0095, 0.024, 0.0008) + near(v + 0.0095, 0.024, 0.0008)) * 0.4;
    let c = blend(blend(hex('#c9c2af'), hex('#5f7489'), blue), hex('#7d5440'), brown); const old = fbm(x * 7, y * 7, z * 7);
    spot.colour = c.map((q) => q * (0.84 + 0.22 * old) * (0.95 + 0.07 * weave)); stain(spot, 0.45 + 0.4 * ramp(1.3, 1.05, y));
    spot.colour = blend(spot.colour, hex('#7a6a55'), 0.22 * ramp(0.02, 0.0, spot.edge)); spot.rough = 0.88 + 0.08 * old; spot.bump += 0.0001 * weave + 0.0035 * fbm(x * 11, y * 15, z * 11, 3); settle(spot, 0.75);
  }
}
