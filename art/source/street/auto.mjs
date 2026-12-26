/**
 * A black passenger auto with thin yellow lines, as in Hubballi. No maker's name or badge. Front is +z, ground is y = 0.
 * People get in from the kerb, at +x; the other side is barred. Sizes come from maker's sheets and from measured photos (ADR 0025).
 */
import { TAU, both, box, curve, flat, lathe, loft, mix, place, plate, repeat, rounded, sheet, tube } from './kit.mjs';
import { blend, canvas, cap, dust, enamel, fbm, hex, metalwork, ramp, rexine, rubber, settle, streaks } from './paint.mjs';

const FRONT = 1.12, REAR = -0.88, TRACK = 0.575, TYRE = 0.209, STEER = 0.23;
const HALF = 0.608, BACK = -1.25, CORNER = 0.14, DOOR = -0.52, EAVE = 1.47, TUB = 0.86;
const spread = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n));
const mirrored = (list) => [...new Set([...list, ...list.map((s) => 1 - s)].map((s) => +s.toFixed(6)))].sort((a, b) => a - b);
/** A smooth line through [x, value...] rows, read by x. */
const table = (rows) => { const line = curve(rows); return (x) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i += 1; return line((i + cap((x - rows[i][0]) / (rows[i + 1][0] - rows[i][0]))) / (rows.length - 1)); }; };

/** Round the back of the body from the kerb-side door edge to the other one, by how far along. `out` pushes it outward. */
const straight = DOOR - (BACK + CORNER), arc = CORNER * Math.PI / 2, WAY = 2 * (straight + arc + HALF - CORNER);
function around(s, out = 0) {
  const side = s > 0.5 ? -1 : 1;
  let d = Math.min(s, 1 - s) * WAY;
  if (d < straight) return [side * (HALF + out), DOOR - d];
  d -= straight;
  if (d < arc) { const a = d / CORNER; return [side * (HALF - CORNER + Math.cos(a) * (CORNER + out)), BACK + CORNER - Math.sin(a) * (CORNER + out)]; }
  return [side * (HALF - CORNER - (d - arc)), BACK - out];
}
const sAt = (z) => (DOOR - z) / WAY;
const corner = (n) => spread(straight, straight + arc, n).map((d) => d / WAY);

/** The front, from chin to peak: height, how far forward, half width, and how square it is from above. */
const NOSE = table([[0.24, 0.79, 0.25, 2], [0.32, 0.89, 0.42, 2.1], [0.43, 0.95, 0.485, 2.2], [0.55, 0.98, 0.52, 2.2], [0.7, 1.02, 0.54, 2.3], [0.8, 1.035, 0.55, 2.3], [0.93, 1.05, 0.555, 2.4], [1.02, 1.03, 0.55, 2.4], [1.1, 0.98, 0.54, 2.5], [1.36, 0.83, 0.53, 2.6], [1.56, 0.71, 0.52, 2.7], [1.625, 0.7, 0.525, 2.7]]);
const POST = 0.54, BELT = 0.93;
function shell(a, y, out = 0) {
  const [, front, half, n] = NOSE(y), c = Math.cos(a), s = Math.sin(a), r = 1 / (Math.abs(c) ** n + Math.abs(s) ** n) ** (1 / n);
  const x = half * r * s;
  // The cover of the steering column stands out down the middle.
  const cover = 0.026 * (1 - ramp(0.066, 0.082, Math.abs(x))) * ramp(0.4, 0.44, y) * (1 - ramp(0.86, 0.9, y));
  return [x + out * r * s, y, POST + (front - POST) * r * c + out * r * c + cover];
}
/** The angle at which the front is `x` from the middle at this height. */
const angleOf = (x, y) => { let [low, high] = [-Math.PI / 2, Math.PI / 2]; for (let i = 0; i < 40; i += 1) { const m = (low + high) / 2; if (shell(m, y)[0] < x) low = m; else high = m; } return (low + high) / 2; };
const onShell = (x, y, out = 0) => shell(angleOf(x, y), y, out);
/** Where and how to stand a thing on the front so that its own +z (or a lathe's y, with `lathed`) points outward. */
function facing(x, y, { out = 0, lathed = false } = {}) {
  const e = 0.012, p = onShell(x, y, out), [l, r, d, u] = [onShell(x - e, y), onShell(x + e, y), onShell(x, y - e), onShell(x, y + e)];
  return { at: p, turn: Math.atan2(-(r[2] - l[2]), r[0] - l[0]), tilt: Math.atan2(u[2] - d[2], 2 * e) + (lathed ? Math.PI / 2 : 0) };
}
/** Half width of the glass by height. */
const paneHalf = (y) => mix(0.485, 0.465, (y - 1.1) / 0.46);
const pane = (u, v, out = 0) => { const y = mix(1.1, 1.56, v); return onShell((u * 2 - 1) * paneHalf(y), y, out); };

const CROWN = table([[-1.25, 1.655], [-1, 1.68], [-0.54, 1.7], [0.07, 1.655], [0.68, 1.625]]);
const BOWS = [0.55, 0.05, -0.55, -1.0], LIP = 0.69;
function roof(x, z) {
  const [cx, cz] = [Math.abs(x) - (HALF - CORNER), (BACK + CORNER) - z];
  const inside = Math.max(0, cx > 0 && cz > 0 ? CORNER - Math.hypot(cx, cz) : Math.min(HALF - Math.abs(x), z - BACK));
  const k = 1 - Math.min(1, inside / 0.17), rise = CROWN(z)[1] - EAVE;
  const near = Math.min(...BOWS.map((bow) => Math.abs(z - bow)));
  const sag = 0.017 * Math.min(1, near / 0.22) ** 1.4 * Math.min(1, inside / 0.14);
  return EAVE + rise * (0.84 * Math.max(0, 1 - k ** 2.2) ** (1 / 2.2) + 0.16 * (1 - (x / HALF) ** 2) * Math.min(1, inside / 0.17)) - sag;
}
function plan(u, v) {
  const z = mix(LIP, BACK, v), deep = Math.max(0, (BACK + CORNER - z) / CORNER);
  return [(u * 2 - 1) * (HALF - CORNER + CORNER * Math.sqrt(Math.max(0, 1 - deep * deep)) - 0.085 * ramp(0.2, LIP, z)), z];
}

function hood() {
  const across = mirrored([0, 0.01, 0.03, 0.06, 0.1, 0.15, 0.24, 0.36, 0.5]);
  const along = [LIP, 0.62, 0.55, 0.45, 0.3, 0.15, 0.05, -0.05, -0.25, -0.45, -0.55, -0.65, -0.8, -0.93, -1, -1.06, -1.11, -1.16, -1.2, -1.23, -1.245, BACK].map((z) => (LIP - z) / (LIP - BACK));
  const stops = mirrored([0, 0.03, 0.07, 0.11, ...corner(5), 0.36, 0.5]);
  const wall = (material, out, facts) => sheet(material, stops, [0, 0.08, 0.3, 0.55, 0.8, 1], (s, v) => {
    const d = Math.min(s, 1 - s) * WAY, y = mix(TUB - 0.035, EAVE, v);
    const slack = 0.012 * Math.sin(v * Math.PI) * (d > straight + arc ? 1 : 0.7) - 0.006 * (1 - ramp(0, 0.08, v));
    const [x, z] = around(s, out - slack);
    return [x * mix(1, 0.985, v), y, z + (d < 0.2 ? (1 - d / 0.2) * -0.06 * Math.sin(v * Math.PI) : 0)];
  }, facts);
  const top = (material, drop, facts) => sheet(material, across, along, (u, v) => { const [x, z] = plan(u, v); return [x * (1 - drop) * 0.985, roof(x, z) - drop * 1.3, z]; }, facts);
  const eave = (z) => { const [x] = plan(1, (LIP - z) / (LIP - BACK)); return [x * 0.985 + 0.002, roof(x, z), z]; };
  const ring = (y, out, z = 0) => mirrored([0, 0.06, 0.12, ...corner(3), 0.4, 0.5]).map((s) => { const p = around(s, out); return [p[0] * 0.99, y, p[1] + z]; });
  const seamAt = (x, from, to) => spread(from, to, 12).map((z) => [x, roof(x, z) + 0.002, z]);
  const stud = lathe('chrome', [[0.009, 0], [0.007, 0.004], [0, 0.005]], 8, { smooth: 2 });
  const rolled = [
    ...tube('sheeting', [[0.575, 1.425, -0.05], [0.578, 1.412, -0.2], [0.576, 1.416, -0.36], [0.574, 1.42, -0.53]], (t) => 0.037 + 0.005 * Math.sin(t * 15 + 1), { sides: 10, along: 10 }),
    ...[-0.16, -0.42].flatMap((z) => [...place(lathe('strap', [[0.045, -0.012], [0.046, 0], [0.045, 0.012]], 10, { smooth: 2 }), { at: [0.577, 1.414, z], tilt: Math.PI / 2 }), ...tube('strap', [[0.6, 1.39, z], [0.606, 1.34, z + 0.006], [0.6, 1.3, z - 0.004]], 0.006, { sides: 4, along: 3 })]),
  ];
  return [
    ...wall('canvas', 0, { seams: 'wall' }), ...top('canvas', 0, { seams: 'roof' }),
    ...wall('lining', -0.012, { flip: true, density: 0.35 }), ...top('lining', 0.011, { flip: true, density: 0.35 }),
    // Pale piping: the hem over the doors, where the roof laps the back, and two seams along the roof.
    ...both(tube('piping', [LIP, 0.5, 0.25, 0, -0.25, -0.5].map(eave), 0.0065, { sides: 5, along: 12 })),
    ...tube('piping', ring(EAVE - 0.02, 0.003), 0.006, { sides: 5, along: 30 }), ...both(tube('piping', seamAt(0.36, 0.66, -1.08), 0.005, { sides: 4, along: 16 })),
    ...both(tube('piping', spread(0, 1, 5).map((v) => { const p = around(0, 0.003); return [p[0] * mix(1, 0.985, v), mix(TUB - 0.03, EAVE - 0.02, v), DOOR - 0.06 * Math.sin(v * Math.PI)]; }), 0.006, { sides: 5, along: 7 })),
    ...repeat(stud, [0.04, 0.12, ...spread(0.31, 0.69, 5), 0.88, 0.96].map((s) => { const [x, z] = around(s, 0.006), a = around(s, 1); return { at: [x, TUB + 0.018, z], tilt: Math.PI / 2, turn: Math.atan2(a[0] - x, a[1] - z) }; })),
    ...both(rolled),
    ...place([...plate('plastic', rounded([[-0.3, -0.135], [0.3, -0.135], [0.3, 0.135], [-0.3, 0.135]], 0.05, 4), 0.006, { back: false, bevel: 0.002 }), ...tube('rubber', rounded([[-0.31, -0.145], [0.31, -0.145], [0.31, 0.145], [-0.31, 0.145]], 0.055, 4).map(([x, y]) => [x, y, 0.003]), 0.011, { sides: 6, closed: true, along: 40 })], { at: [0, 1.255, BACK + 0.006], turn: Math.PI, tilt: 0.02 }),
    // The hoops inside, and the posts at the partition.
    ...BOWS.slice(1).flatMap((z) => tube('frame', [-0.56, -0.5, -0.36, 0, 0.36, 0.5, 0.56].map((x) => [x, roof(x, z) - 0.024 - (Math.abs(x) > 0.55 ? 0.05 : 0), z]), 0.011, { sides: 5, along: 12, caps: false, density: 0.35 })),
    ...both([...tube('frame', [[0.585, 0.74, -0.06], [0.575, EAVE - 0.01, -0.06]], 0.0125, { sides: 7 }), ...tube('frame', [[0.572, 1.44, -0.52], [0.57, 1.445, 0.1], [0.535, 1.47, 0.6]], 0.011, { sides: 6, along: 5 }), ...tube('frame', [[0.592, TUB, DOOR - 0.02], [0.585, EAVE - 0.03, DOOR - 0.04]], 0.0125, { sides: 6 })]),
  ];
}

const ARCH = 0.285, HUB = 0.25;
const archAt = (z) => { const d = Math.abs(z - REAR); return d < ARCH ? HUB + Math.sqrt(ARCH * ARCH - d * d) : 0; };
function tub() {
  const base = (s) => { const d = Math.min(s, 1 - s) * WAY, z = around(s)[1]; return d > straight + arc * 0.5 ? 0.345 : Math.max(0.3 + 0.05 * ramp(DOOR, BACK, z), archAt(z)); };
  // The door edge comes forward as it goes down.
  const forward = (s, y) => { const d = Math.min(s, 1 - s) * WAY; return d < 0.1 ? (1 - d / 0.1) * 0.13 * (1 - ramp(0.32, 0.66, y)) : 0; };
  const stops = mirrored([0, ...spread(REAR + ARCH, REAR - 0.12, 12).map(sAt), ...corner(6), 0.36, 0.5]);
  const skin = (material, out, facts) => sheet(material, stops, [0, 0.04, 0.2, 0.45, 0.7, 0.95, 1], (s, v) => { const y = mix(base(s), TUB, v), [x, z] = around(s, out + 0.006 * Math.sin(v * Math.PI)); return [x, y, z + forward(s, y)]; }, facts);
  const fender = both(sheet('body', spread(0, 1, 14), [0, 0.35, 0.7, 0.9, 1], (u, v) => {
    const a = mix(-0.08, Math.PI + 0.06, u), r = ARCH + 0.012 - 0.03 * ramp(0.55, 1, v) + 0.012 * (1 - v);
    return [mix(HALF - 0.004, 0.652, Math.sin(v * Math.PI / 2)), HUB + Math.sin(a) * r, REAR + Math.cos(a) * r];
  }, { flip: true, panel: 'fender' }));
  return [
    ...skin('body', 0, { panel: 'tub' }), ...skin('inside', -0.02, { flip: true, density: 0.3 }), ...fender,
    ...both(tube('body', spread(-0.08, Math.PI + 0.06, 12).map((a) => [0.652, HUB + Math.sin(a) * 0.268, REAR + Math.cos(a) * 0.268]), 0.008, { sides: 5, along: 18 })),
    ...both(tube('body', [0.31, 0.42, 0.55, 0.68, 0.8].map((y) => [HALF, y, DOOR + 0.13 * (1 - ramp(0.32, 0.66, y))]), 0.0085, { sides: 6, along: 8 })),
    ...both(sheet('inside', 8, 1, (u, v) => { const a = u * Math.PI; return [mix(0.45, HALF, v), HUB + Math.sin(a) * 0.28, REAR + Math.cos(a) * 0.28]; }, { density: 0.35, flip: true })),
    ...flat('inside', [[-0.45, 0.2], [0.45, 0.2], [0.45, 0.6], [-0.45, 0.6]], -0.62, { density: 0.35 }),
    ...rear(),
  ];
}

/** The back: engine door with its slots, lamps, plates, the painted bumper board and what hangs under it. */
function rear() {
  const at = (patches, x, y, out = 0) => place(patches, { at: [x, y, BACK - 0.012 - out], turn: Math.PI });
  const slab = (w, h, r) => rounded([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, 3);
  const slot = sheet('body', [0, 0.06, 0.5, 0.94, 1], [0, 0.35, 0.8, 1], (u, v) => [(0.5 - u) * -0.25, (v - 0.5) * 0.03, 0.012 * Math.sin((1 - v) * Math.PI * 0.62) * Math.min(1, Math.min(u, 1 - u) * 16)], { density: 0.8 });
  const bulbs = [['amber', 0.052, 0.03], ['clear', 0.012, 0.03], ['red', -0.043, 0.055]].flatMap(([material, y, h]) => place(sheet(material, [0, 0.1, 0.3, 0.7, 0.9, 1], [0, 0.15, 0.5, 0.85, 1], (u, v) => { const [a, b] = [u * 2 - 1, v * 2 - 1]; return [a * 0.034, b * h / 2 * 1.02, 0.024 * (1 - a ** 6) ** 0.5 * (1 - 0.25 * b ** 4)]; }, { density: 1.5 }), { at: [0, y, 0.012] }));
  const lamp = [...plate('chrome', slab(0.1, 0.165, 0.02), 0.022, { bevel: 0.007, back: false }), ...bulbs];
  return [
    ...at(plate('body', slab(0.65, 0.4, 0.025), 0.012, { bevel: 0.004, back: false, panel: 'door' }), 0, 0.625),
    ...repeat(slot, [-0.155, 0.155].flatMap((x) => spread(0, 6, 6).map((i) => ({ at: [x, 0.485 + i * 0.046, BACK - 0.0185], turn: Math.PI })))),
    ...at(lathe('chrome', [[0.02, 0], [0.02, 0.008], [0.008, 0.012], [0.008, 0.018], [0, 0.019]], 12).map((p) => place([p], { tilt: Math.PI / 2 })[0]), -0.298, 0.64, 0.004),
    ...repeat(box('body', [0.02, 0.06, 0.016], [0, 0, 0], 0.005, { steps: 1, faces: '+x-x+y-y-z' }), [0.5, 0.75].map((y) => ({ at: [0.335, y, BACK - 0.02] }))),
    ...repeat(lamp, [-0.46, 0.46].map((x) => ({ at: [x, 0.655, BACK - 0.014], turn: Math.PI }))),
    ...at(plate('plateSmall', slab(0.165, 0.12, 0.008), 0.006, { bevel: 0.002, back: false, density: 2.2 }), -0.46, 0.49, 0.003), ...at(plate('stop', slab(0.165, 0.12, 0.008), 0.006, { bevel: 0.002, back: false, density: 2.2 }), 0.46, 0.49, 0.003),
    ...place(plate('bumper', slab(1.18, 0.105, 0.02), 0.024, { bevel: 0.006, density: 1.2 }), { at: [0, 0.268, -1.305], turn: Math.PI }),
    ...both(tube('frame', [[0.34, 0.27, -1.29], [0.34, 0.3, -1.15]], 0.014, { sides: 6 })),
    ...place(lathe('engine', [[0, -0.225], [0.03, -0.225], [0.036, -0.2], [0.036, 0.2], [0.03, 0.225], [0, 0.225]], 12), { at: [0.12, 0.25, -1.14], roll: Math.PI / 2 }),
    ...tube('engine', [[-0.1, 0.25, -1.14], [-0.19, 0.24, -1.17], [-0.21, 0.225, -1.29]], 0.014, { sides: 7, along: 6 }),
    ...box('engine', [0.46, 0.24, 0.34], [0, 0.34, -0.9], 0.05, { faces: '+x-x-y-z' }),
    ...tube('engine', [[-TRACK + 0.04, TYRE, REAR], [TRACK - 0.04, TYRE, REAR]], 0.024, { sides: 7, caps: false }), ...both(place(lathe('rubber', [[0.028, -0.05], [0.05, -0.035], [0.034, -0.02], [0.055, -0.005], [0.036, 0.01], [0.058, 0.025], [0.03, 0.05]], 10, { smooth: 2 }), { at: [0.36, TYRE, REAR], roll: Math.PI / 2 })),
    ...both(loft('rubber', [[0.33, 0.08], [0.22, 0.1], [0.125, 0.112]].map(([y, w]) => [[TRACK - w, y, -1.2 - (0.33 - y) * 0.12], [TRACK + w * 0.6, y, -1.2 - (0.33 - y) * 0.12]]), 1, 3, { flip: true, straight: true, panel: 'flap' })),
    ...both(loft('rubber', [[0.33, 0.08], [0.22, 0.1], [0.125, 0.112]].map(([y, w]) => [[TRACK - w, y, -1.194 - (0.33 - y) * 0.12], [TRACK + w * 0.6, y, -1.194 - (0.33 - y) * 0.12]]), 1, 3, { straight: true, density: 0.5 })),
  ];
}

function nose() {
  const xs = [0, 0.03, 0.064, 0.074, 0.084, 0.13, 0.2, 0.28, 0.36, 0.43, 0.49], sides = [0.4, 0.2, 0];
  const right = [...xs.map((x) => angleOf(x, 0.8)), ...sides.map((k) => mix(Math.PI / 2, angleOf(0.49, 0.8), k))];
  const angles = [...new Set([...right.map((a) => -a), ...right].map((a) => +(a / Math.PI + 0.5).toFixed(6)))].sort((a, b) => a - b), angle = (u) => (u - 0.5) * Math.PI;
  const heights = [0.24, 0.27, 0.32, 0.38, 0.43, 0.5, 0.6, 0.72, 0.86, 0.9, BELT, 0.98, 1.03, 1.07, 1.1];
  const skin = (material, out, facts) => sheet(material, angles, heights.map((y) => (y - 0.24) / 0.86), (u, v) => shell(angle(u), mix(0.24, 1.1, v), out), facts);
  const line = (y, out, from = 0, to = 1, n = 18) => spread(from, to, n).map((u) => shell(angle(u), y, out));
  const post = (side, inner) => sheet('body', [0, 0.5, 1], [0, 0.25, 0.5, 0.75, 1], (u, v) => { const y = mix(1.1, 1.56, v), k = side > 0 ? u : 1 - u; return onShell(side * (paneHalf(y) + mix(0, 0.046, k)), y, inner ? -0.022 : 0.003); }, { panel: 'screen', flip: inner });
  const edge = [1.1, 1.2, 1.32, 1.44, 1.56];
  const blinker = [...plate('rubber', rounded([[-0.062, -0.034], [0.062, -0.034], [0.062, 0.034], [-0.062, 0.034]], 0.012, 3), 0.02, { back: false }), ...place(sheet('amber', [0, 0.06, 0.25, 0.5, 0.75, 0.94, 1], [0, 0.12, 0.5, 0.88, 1], (u, v) => { const [a, b] = [u * 2 - 1, v * 2 - 1]; return [a * 0.055, b * 0.027, 0.022 * ((1 - a ** 8) * (1 - b ** 6)) ** 0.5]; }, { density: 1.5 }), { at: [0, 0, 0.008] })];
  return [
    ...skin('body', 0, { panel: 'nose' }), ...skin('inside', -0.018, { flip: true, density: 0.3 }),
    ...sheet('body', angles, [0, 0.4, 0.8, 1], (u, v) => shell(angle(u), mix(1.555, 1.632, v), 0.004 + 0.012 * v), { panel: 'screen' }), ...sheet('inside', angles, 1, (u, v) => shell(angle(u), mix(1.555, 1.632, v), -0.02), { flip: true, density: 0.3 }),
    ...[1, -1].flatMap((side) => [...post(side, false), ...post(side, true)]),
    // The door-side edge: a rolled post from floor to peak.
    ...both(tube('body', [0.27, 0.45, 0.7, 0.95, 1.1, 1.3, 1.5, 1.6].map((y) => { const p = shell(Math.PI / 2, y); return [p[0] - 0.006, y, p[2]]; }), 0.017, { sides: 8, along: 14, panel: 'edge' })),
    ...tube('chrome', line(BELT, 0.004, 0.02, 0.98, 26), 0.0075, { sides: 6, along: 44 }), ...tube('body', line(0.245, 0, 0, 1, 14), 0.011, { sides: 5, along: 22 }),
    // Black rubber round the glass, and the two strips that part it.
    ...tube('rubber', [...spread(0.03, 0.97, 9).map((u) => pane(u, 0, 0.007)), ...edge.slice(1, -1).map((y) => onShell(paneHalf(y), y, 0.007)), ...spread(0.97, 0.03, 9).map((u) => pane(u, 1, 0.007)), ...edge.slice(1, -1).reverse().map((y) => onShell(-paneHalf(y), y, 0.007))], 0.0115, { sides: 6, closed: true, along: 60 }),
    ...both(tube('rubber', edge.map((y) => onShell(0.31, y, 0.006)), 0.0125, { sides: 6, along: 6 })),
    ...[-1, 1].flatMap((side) => place(blinker, facing(side * 0.425, 0.985, { out: 0.008 }))),
    ...place(plate('numberplate', rounded([[-0.15, -0.045], [0.15, -0.045], [0.15, 0.045], [-0.15, 0.045]], 0.008, 2), 0.006, { bevel: 0.002, density: 2, back: false }), facing(0, 0.79, { out: 0.008 })),
    // One wiper, parked at a slant.
    ...place(lathe('rubber', [[0.018, 0], [0.018, 0.016], [0, 0.02]], 10), facing(0.05, 1.075, { out: 0.002, lathed: true })), ...tube('rubber', [onShell(0.05, 1.08, 0.022), onShell(-0.04, 1.22, 0.026), onShell(-0.12, 1.35, 0.022)], 0.0055, { sides: 5, along: 4 }), ...tube('rubber', [onShell(-0.02, 1.215, 0.012), onShell(-0.12, 1.35, 0.012), onShell(-0.205, 1.47, 0.012)], 0.0065, { sides: 5, along: 5 }),
    // The shelf behind the shell.
    ...sheet('inside', [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1], [0, 0.5, 1], (u, v) => { const p = shell(angle(mix(0.04, 0.96, u)), 1.07, -0.02); return [p[0], mix(1.07, 0.96, v * v), mix(p[2], 0.7, v)]; }, { density: 0.5 }),
    ...sheet('inside', 2, 1, (u, v) => [mix(-0.5, 0.5, u), mix(0.96, 0.9, v), 0.7], { density: 0.4, flip: true }),
    ...place(lathe('dial', [[0.045, 0], [0.045, 0.03], [0.038, 0.034], [0, 0.031]], 18, { density: 1.4 }), { at: [0, 1.0, 0.76], tilt: -0.9 }),
    ...both([...tube('frame', [[0.53, 1.25, 0.575], [0.6, 1.2, 0.6], [0.64, 1.22, 0.59]], 0.0055, { sides: 6, along: 6 }), ...place([...lathe('rubber', [[0.057, 0], [0.057, 0.004], [0.045, 0.02], [0.012, 0.03], [0, 0.031]], 18, { smooth: 2 }).map((p) => place([p], { tilt: Math.PI / 2 })[0]), ...place(lathe('mirror', [[0.054, 0], [0, 0.002]], 18, { density: 1.2 }), { tilt: -Math.PI / 2 })], { at: [0.645, 1.235, 0.585], turn: -0.22 })]),
  ];
}

/** Everything that turns with the bars: wheel, mudguard with the lamp on it, spring and link. Drawn round its own hub. */
function steered() {
  const rim = table([[-0.62, 0.262], [-0.2, 0.268], [0.5, 0.262], [1.05, 0.275], [Math.PI / 2, 0.292], [2.1, 0.285], [2.75, 0.268], [3.05, 0.262]]);
  const guard = (material, inset, facts) => sheet(material, [0, 0.03, 0.09, 0.18, 0.3, 0.5, 0.7, 0.82, 0.91, 0.97, 1], spread(0, 1, 13), (u, v) => {
    const a = mix(0.62, 2.95, v), w = mix(0.098, 0.12, Math.sin(v * Math.PI)) * Math.min(1, 0.72 + 2.2 * Math.min(v, 1 - v)) - inset, t = u * 2 - 1;
    const x = w * Math.sign(t) * Math.min(1, Math.abs(t) * 1.5) ** 0.85, hang = 0.09 * Math.max(0, (Math.abs(t) - 0.45) / 0.55) ** 1.5, r = rim(a)[1] - inset - hang + 0.01 * (1 - (x / w) ** 2);
    return [x, Math.sin(a) * r, Math.cos(a) * r];
  }, facts);
  const lampLathe = (patches, z) => place(patches, { at: [0, 0.352, z], tilt: Math.PI / 2 });
  const coil = spread(0, 1, 60).map((t) => [0.142 + 0.021 * Math.cos(t * TAU * 6), mix(0.03, 0.2, t), -0.06 - t * 0.045 + 0.021 * Math.sin(t * TAU * 6)]);
  return [
    ...guard('body', 0, { panel: 'guard' }), ...guard('inside', 0.007, { flip: true, density: 0.35 }),
    ...lampLathe([...lathe('body', [[0, -0.1], [0.028, -0.09], [0.056, -0.05], [0.074, 0], [0.08, 0.055]], 24, { smooth: 2, cuts: 2, panel: 'bucket' }), ...lathe('chrome', [[0.081, 0.05], [0.0865, 0.056], [0.086, 0.068], [0.079, 0.074], [0.076, 0.068]], 28, { smooth: 2 }), ...lathe('lens', [[0.078, 0.069], [0.056, 0.079], [0.028, 0.084], [0, 0.086]], 28, { smooth: 2, density: 1.8 })], 0.08),
    ...box('body', [0.05, 0.05, 0.08], [0, 0.29, 0.07], 0.012, { faces: '+x-x+z-z' }),
    // A tube guard hooped round the lamp.
    ...tube('chrome', [[-0.115, 0.17, 0.15], [-0.125, 0.29, 0.165], [-0.105, 0.42, 0.15], [-0.05, 0.46, 0.14], [0.05, 0.46, 0.14], [0.105, 0.42, 0.15], [0.125, 0.29, 0.165], [0.115, 0.17, 0.15]], 0.0095, { sides: 7, along: 28 }), ...tube('chrome', [[-0.12, 0.235, 0.16], [0, 0.23, 0.21], [0.12, 0.235, 0.16]], 0.008, { sides: 6, along: 10 }),
    ...tube('frame', [[0.09, 0, 0], [0.13, 0.01, -0.05], [0.14, 0.03, -0.17], [0.06, 0.12, -0.21], [0, 0.22, -0.2]], 0.019, { sides: 8, along: 14 }), ...tube('chrome', coil, 0.005, { sides: 4, along: 60 }), ...tube('frame', [[0.142, 0.0, -0.05], [0.142, 0.22, -0.11]], 0.009, { sides: 6 }),
  ];
}

function wheel() {
  const tyre = lathe('tyre', [[0.113, -0.045], [0.125, -0.052], [0.15, -0.057], [0.175, -0.056], [0.194, -0.05], [0.205, -0.036], [TYRE, -0.018], [TYRE, 0.018], [0.205, 0.036], [0.194, 0.05], [0.175, 0.056], [0.15, 0.057], [0.125, 0.052], [0.113, 0.045]], 34, { smooth: 3 });
  const disc = [
    ...lathe('rim', [[0.117, 0.044], [0.112, 0.05], [0.103, 0.044], [0.094, 0.018], [0.078, 0.014], [0.062, 0.03], [0.04, 0.032]], 30, { smooth: 3 }),
    ...lathe('chrome', [[0.038, 0.03], [0.037, 0.05], [0.028, 0.061], [0, 0.064]], 16, { smooth: 2, cuts: 2 }),
    ...repeat(lathe('chrome', [[0.008, 0], [0.008, 0.011], [0, 0.013]], 6, { smooth: 0.2 }), [0, 1, 2, 3].map((i) => ({ at: [Math.sin(i * TAU / 4 + 0.4) * 0.052, 0.031, Math.cos(i * TAU / 4 + 0.4) * 0.052] }))),
  ];
  return { tyre, disc };
}

function cabin() {
  const pad = (w, h, d, facts = {}) => sheet('seat', [0, 0.015, 0.05, 0.12, 0.3, 0.5, 0.7, 0.88, 0.95, 0.985, 1], [0, 0.04, 0.12, 0.3, 0.6, 0.85, 0.95, 1], (u, v) => {
    const [a, b] = [u * 2 - 1, v * 2 - 1], puff = (Math.max(0, 1 - Math.abs(a) ** 9) * Math.max(0, 1 - Math.abs(b) ** 6)) ** 0.45, sit = 0.012 * Math.exp(-(((Math.abs(a) - 0.45) * 3) ** 2) - (b * 2) ** 2);
    return [a * w / 2, h * (puff - 0.5) - sit, -b * d / 2];
  }, facts);
  const back = (w, h, d) => plate('lining', rounded([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], 0.03, 3), d, { density: 0.4 });
  const grip = lathe('rubber', [[0, -0.06], [0.016, -0.06], [0.018, -0.054], [0.0155, 0.05], [0.02, 0.058], [0, 0.06]], 10);
  const press = sheet('body', 1, spread(0, 1, 2), (u, v) => [mix(-0.585, 0.585, u), mix(0.35, 0.75, v), -0.045], { panel: 'partition' });
  return [
    ...box('floor', [1.14, 0.03, 0.62], [0, 0.275, 0.24], 0.008, { steps: 1, faces: '+y-y+x-x' }), ...box('floor', [1.18, 0.03, 0.5], [0, 0.335, -0.3], 0.008, { steps: 1, faces: '+y-y+x-x' }),
    ...both(tube('body', [[0.57, 0.272, 0.54], [0.575, 0.272, 0.2], [0.585, 0.29, -0.1], [0.6, 0.305, -0.38]], 0.024, { sides: 8, along: 10, panel: 'sill' })),
    ...press, ...place(press, { at: [0, 0, -0.105], turn: Math.PI }), ...tube('body', [[-0.59, 0.752, -0.052], [0.59, 0.752, -0.052]], 0.014, { sides: 6 }),
    ...[[0.9, -0.06], [1.02, -0.075]].flatMap(([y, z]) => tube('chrome', [[-0.585, y, -0.06], [-0.5, y, z], [0.5, y, z], [0.585, y, -0.06]], 0.0105, { sides: 7, along: 8 })),
    ...tube('chrome', [[-0.605, 0.55, -0.06], [-0.612, 0.55, -0.12], [-0.612, 0.55, -0.44], [-0.605, 0.55, -0.5]], 0.0105, { sides: 6, along: 8 }), ...tube('chrome', [[-0.605, 0.82, -0.06], [-0.612, 0.82, -0.12], [-0.612, 0.82, -0.46], [-0.605, 0.82, -0.53]], 0.0105, { sides: 6, along: 8 }),
    ...place(pad(1.14, 0.14, 0.5), { at: [0, 0.655, -0.74] }), ...flat('seat', [[-0.57, 0.35], [0.57, 0.35], [0.57, 0.62], [-0.57, 0.62]], -0.51, { panel: 'skirt', density: 0.7 }),
    ...place(pad(1.14, 0.1, 0.44), { at: [0, 0.93, -1.0], tilt: Math.PI / 2 - 0.2 }),
    ...place(pad(0.5, 0.1, 0.45), { at: [0, 0.68, 0.265] }), ...both([0.06, 0.44].flatMap((z) => tube('frame', [[0.2, 0.29, z], [0.2, 0.64, z + 0.01]], 0.0105, { sides: 6 }))),
    ...place([...pad(0.36, 0.07, 0.24), ...place(back(0.34, 0.22, 0.012), { at: [0, -0.03, 0], tilt: Math.PI / 2 })], { at: [0, 0.96, -0.022], tilt: Math.PI / 2 - 0.05 }),
    // Column, bars, grips, levers.
    ...tube('frame', [[0, 0.5, 0.98], [0, 0.93, 0.775]], 0.025, { sides: 9 }), ...lathe('inside', [[0.045, 0], [0.06, 0.03], [0.05, 0.065], [0, 0.075]], 14, { smooth: 2 }).map((p) => place([p], { at: [0, 0.92, 0.755], tilt: -0.4 })[0]),
    ...place([...tube('chrome', [[-0.25, 0, -0.045], [-0.14, 0.004, -0.01], [0, 0, 0], [0.14, 0.004, -0.01], [0.25, 0, -0.045]], 0.012, { sides: 8, along: 12 }), ...[-1, 1].flatMap((s) => [...place(grip, { at: [s * 0.285, -0.002, -0.054], roll: -s * Math.PI / 2, turn: s * 0.2 }), ...tube('chrome', [[s * 0.2, 0, 0.0], [s * 0.26, -0.004, 0.012], [s * 0.35, -0.01, -0.03]], 0.0055, { sides: 5, along: 5 }), ...box('rubber', [0.04, 0.035, 0.04], [s * 0.205, 0.002, -0.028], 0.008, { steps: 1 })])], { at: [0, 0.965, 0.745], turn: STEER }),
    // The fare meter hangs on the rail by the kerb-side post, with its wire.
    ...place([...box('meter', [0.17, 0.2, 0.09], [0, 0, 0], 0.012, { density: 1.6 }), ...tube('frame', [[0, -0.1, 0], [0, -0.17, 0]], 0.012, { sides: 6 })], { at: [0.42, 1.15, -0.03] }), ...tube('rubber', [[0.45, 1.05, -0.04], [0.5, 0.95, -0.03], [0.52, 0.7, -0.02], [0.5, 0.36, -0.02]], 0.0045, { sides: 4, along: 8 }),
    // The belly.
    ...sheet('inside', 2, [0, 0.5, 1], (u, v) => [mix(-0.5, 0.5, u), mix(0.245, 0.27, v), mix(0.8, -0.6, v)], { density: 0.25, flip: true }),
  ];
}

export function auto() {
  const { tyre, disc } = wheel(), lying = (side) => ({ roll: -side * Math.PI / 2 });
  const turned = (at) => ({ at: [0, TYRE, FRONT], turn: STEER, ...at });
  return [
    ...hood(), ...tub(), ...nose(), ...cabin(), ...place(steered(), { at: [0, TYRE, FRONT], turn: STEER }),
    ...repeat(place(tyre, lying(1)), [{ at: [TRACK, TYRE, REAR] }, { at: [-TRACK, TYRE, REAR], tilt: 1 }, turned({ tilt: 2 })]),
    ...[1, -1].flatMap((side) => repeat(place(disc, lying(side)), [{ at: [side * TRACK, TYRE, REAR] }, turned({ tilt: side })])),
  ];
}

/** Clear things, drawn as their own see-through layer. */
export const autoGlass = () => [
  ...sheet('glass', 10, 4, (u, v) => pane(u, v)),
  ...both(sheet('glass', 2, 4, (u, v) => { const y = mix(1.11, 1.55, v), a = onShell(paneHalf(y) + 0.046, y), b = shell(Math.PI / 2, y); return [mix(a[0], b[0], u), y, mix(a[2], b[2], u)]; })),
];

/** The words come as readers of 0 to 1 by u and v, v down. */
export function autoPaint({ plates, small, stop, meter }) {
  const [black, yellow, red] = ['#1b1c20', '#dd9c14', '#8f2226'];
  const coat = enamel(black, { rough: 0.24, dirt: 0.62 }), band = enamel(yellow, { rough: 0.33, dirt: 0.65, chips: 1.2, under: '#2a2926' }), pin = enamel(red, { rough: 0.4 });
  const cloth = canvas('#292b2f', { rough: 0.66, dirt: 0.6 }), tyre = rubber('#1d1d1c', { dirt: 1 });
  const lampShell = (colour) => (spot) => { spot.colour = hex(colour).map((c) => c * (0.75 + 0.3 * spot.ao)); spot.rough = 0.16; spot.bump += 0.0007 * Math.abs(Math.sin(spot.v * 520)); settle(spot, 0.4); dust(spot, 0.3); };
  const sign = (words, paper, ink) => (spot) => {
    spot.colour = hex(paper); spot.rough = 0.45;
    const [u, v] = [spot.u / spot.w, 1 - spot.v / spot.h], on = !spot.patch.rim && spot.w > 0.1 ? words(u, v) : 0;
    spot.colour = blend(spot.colour, hex(ink), on); spot.bump += on * 0.001; streaks(spot, 0.3); dust(spot, 0.5);
  };
  return {
    body(spot) {
      const { panel } = spot.patch, { x, y, z } = spot, column = panel === 'nose' && Math.abs(x) < 0.077 && y > 0.4 && y < 0.89;
      const gold = panel === 'tub' ? (y > 0.785 && y < 0.852) || (y > 0.36 && y < 0.41) : panel === 'nose' ? y > BELT : panel === 'screen' ? true : panel === 'edge' ? y > BELT : false;
      const line = panel === 'tub' && y > 0.757 && y < 0.776;
      if (column) { spot.colour = hex('#1f2022'); spot.rough = 0.62; if ([0.56, 0.59, 0.62, 0.65].some((h) => Math.abs(y - h) < 0.0055) && Math.abs(x) < 0.05) { spot.colour = [0.01, 0.01, 0.01]; spot.bump -= 0.003; } settle(spot); dust(spot, 0.6); return; }
      (gold ? band : line ? pin : coat)(spot);
      // Pressed ribs round the tub, panels in the partition, and the gap round the engine door.
      if (panel === 'tub') spot.bump += [0.47, 0.57, 0.67].reduce((sum, h) => sum + 0.005 * (1 - ramp(0.004, 0.012, Math.abs(y - h))), 0) * (z < BACK + 0.02 && Math.abs(x) < 0.34 ? 0 : 1);
      if (panel === 'partition') { const cell = ((x + 0.585) / 0.234) % 1, d = Math.min(cell, 1 - cell) * 0.234, e = Math.min(d, y - 0.36, 0.74 - y); spot.bump -= 0.007 * ramp(0.018, 0.034, e); }
      if (panel === 'door') { const slot = [-0.155, 0.155].some((c) => Math.abs(x - c) < 0.118), k = (y - 0.466) / 0.046; if (slot && k > 0 && k < 7 && k % 1 < 0.2) { spot.colour = [0.012, 0.011, 0.01]; spot.rough = 0.95; spot.metal = 0; } }
      if (panel === 'tub' && z < BACK + 0.01 && Math.abs(Math.max(Math.abs(x) - 0.33, Math.abs(y - 0.625) - 0.205)) < 0.0045) { spot.colour = [0.01, 0.01, 0.01]; spot.rough = 0.9; }
      // Hands and boots rub the edges bright.
      if (panel === 'edge' || panel === 'sill') { const rub = ramp(0.5, 0.75, fbm(x * 12, y * 7, z * 7)) * 0.55; spot.colour = blend(spot.colour, hex('#6f6b64'), rub); spot.metal = Math.max(spot.metal, rub * 0.7); }
    },
    canvas(spot) {
      cloth(spot);
      const { x, y, z, patch, ny } = spot;
      const stitch = (d, along) => { if (Math.abs(d) < 0.0018 && Math.sin(along * 700) > -0.3) { spot.colour = blend(spot.colour, hex('#8a8375'), 0.75); spot.bump += 0.0005; } };
      if (patch.seams === 'roof') {
        const d = Math.min(...BOWS.map((b) => Math.abs(z - b)));
        spot.bump += 0.0025 * (1 - ramp(0.004, 0.03, d)); spot.colour = blend(spot.colour, hex('#4b4f52'), 0.4 * (1 - ramp(0, 0.035, d))); stitch(d - 0.03, x); stitch(Math.abs(Math.abs(x) - 0.36) - 0.016, z);
        spot.colour = blend(spot.colour, hex('#47494a'), 0.35 * Math.max(0, ny) * fbm(x * 4, 2, z * 4));
      } else {
        const fold = Math.sin(z * 34 + x * 34 + 7 * fbm(x * 4, y * 2, z * 4)), pull = 1 - ramp(0, 0.24, Math.min(y - TUB, EAVE - y));
        spot.bump += 0.0026 * fold * pull; stitch(y - EAVE + 0.04, x + z); stitch(y - TUB - 0.045, x + z);
        const scuff = ramp(0.6, 0.8, fbm(x * 16, y * 16, z * 16)) * (Math.hypot(Math.abs(x) - HALF, z - BACK) < 0.16 ? 1 : 0); spot.colour = blend(spot.colour, hex('#6a665e'), scuff * 0.5);
      }
    },
    lining: canvas('#33475a', { dirt: 0.25 }), rubber: rubber('#161617', { dirt: 0.55 }), piping: canvas('#bdb7a6', { dirt: 0.5 }), strap: canvas('#1c1c1e', { dirt: 0.5 }), sheeting: canvas('#a79f8c', { rough: 0.5, dirt: 0.6 }),
    plastic(spot) { const k = fbm(spot.x * 4, spot.y * 5, 3); spot.colour = blend(hex('#3b4345'), hex('#7b8483'), k); spot.rough = 0.22 + 0.3 * fbm(spot.x * 14, spot.y * 14, 1); spot.bump += 0.004 * fbm(spot.x * 5, spot.y * 8, 9); streaks(spot, 0.35); dust(spot, 0.35); },
    frame: enamel('#1b1c1e', { rough: 0.45, dirt: 0.5, chips: 1 }), inside: enamel('#2a2c2f', { rough: 0.6, dirt: 0.7 }), engine: metalwork('#5b564f', { rough: 0.55, dirt: 1, rusty: 0.9 }),
    chrome: metalwork('#c6c8c8', { rough: 0.17, dirt: 0.4, rusty: 0.35 }), rim: enamel('#a5a69f', { rough: 0.45, dirt: 0.9, chips: 1.2, under: '#5c4a3c' }),
    mirror(spot) { spot.colour = [0.82, 0.85, 0.88]; spot.metal = 1; spot.rough = 0.05 + 0.2 * ramp(0.55, 0.8, fbm(spot.x * 30, spot.y * 30, spot.z * 30)); },
    tyre(spot) {
      tyre(spot);
      const { u, v, w, h } = spot, k = v / h, turn = u / w * TAU;
      if (k > 0.35 && k < 0.65) { const groove = [0.4, 0.467, 0.533, 0.6].some((g) => Math.abs(k - g - 0.004 * Math.sin(turn * 40)) < 0.011); if (groove) { spot.bump -= 0.005; spot.colour = spot.colour.map((c) => c * 0.35); } else spot.colour = blend(spot.colour, hex('#47413a'), 0.3); }
      else { if ([0.08, 0.13, 0.87, 0.92, 0.24, 0.76].some((g) => Math.abs(k - g) < 0.005)) spot.bump += 0.0014; if ((k < 0.33 || k > 0.67) && (k > 0.29 && k < 0.71)) spot.bump += 0.002 * (Math.sin(turn * 60) > 0 ? 1 : 0); spot.colour = blend(spot.colour, hex('#4a443b'), 0.35 * fbm(spot.x * 9, spot.y * 9, spot.z * 9)); }
    },
    floor(spot) { rubber('#242526', { dirt: 1.05 })(spot); if (spot.ny > 0.7) spot.bump += 0.002 * (Math.sin(spot.x * 190) > 0.1 ? 1 : 0); },
    seat: rexine('#5a2320', { stripe: (spot) => {
      const { panel } = spot.patch, d = Math.abs(((spot.x + 9.3) % 0.095) - 0.0475);
      spot.bump -= 0.0045 * (1 - ramp(0, 0.012, d));
      if (panel === 'skirt') return;
      const e = Math.min(spot.u, spot.w - spot.u, spot.v, spot.h - spot.v); if (Math.abs(e - 0.05) < 0.0045) { spot.colour = hex('#b9ad97').map((c) => c * 0.85); spot.bump += 0.0025; }
      const torn = ramp(0.8, 0.83, fbm(spot.x * 13, spot.y * 13, spot.z * 13, 3) + 0.08 * (1 - ramp(0, 0.05, e))); spot.colour = blend(spot.colour, hex('#a5854f'), torn); spot.rough += 0.4 * torn;
    } }),
    red: lampShell('#8c161c'), amber: lampShell('#c95f12'), clear: lampShell('#b9b6ac'),
    lens(spot) { spot.colour = blend(hex('#e9e6d8'), hex('#9a9d9b'), ramp(0.35, 1, spot.v / spot.h)); spot.rough = 0.1; spot.metal = 0.3; spot.bump += 0.0009 * Math.abs(Math.sin(spot.u / spot.w * TAU * 9)) * (1 - spot.v / spot.h); dust(spot, 0.2); },
    numberplate: sign(plates, '#dca70f', '#15161a'), plateSmall: sign(small, '#dca70f', '#15161a'), stop: sign(stop, '#a3262b', '#e6e0d0'),
    bumper(spot) {
      const { x, y } = spot, k = ((x + y * 0.9 + 9) / 0.12) % 1, edge = Math.min(y - 0.216, 0.32 - y);
      enamel(edge < 0.012 ? red : k < 0.5 ? '#cfcbbd' : yellow, { rough: 0.5, dirt: 1.1, chips: 2 })(spot);
    },
    dial(spot) { spot.colour = spot.ny > 0.4 ? [0.8, 0.79, 0.74] : [0.06, 0.06, 0.065]; spot.rough = 0.2; },
    meter(spot) { spot.colour = hex('#1f2022'); spot.rough = 0.5; settle(spot); if (spot.patch.face === '-z') { const [u, v] = [spot.u / spot.w, 1 - spot.v / spot.h]; if (u > 0.12 && u < 0.88 && v > 0.12 && v < 0.42) { const ink = meter((u - 0.12) / 0.76, (v - 0.12) / 0.3); spot.colour = blend([0.05, 0.03, 0.03], [0.95, 0.14, 0.07], ink); spot.rough = 0.1; } else if (v > 0.55 && Math.abs((v * 9) % 1 - 0.5) < 0.12 && u > 0.2 && u < 0.8) spot.colour = [0.5, 0.49, 0.46]; } dust(spot, 0.3); },
  };
}
