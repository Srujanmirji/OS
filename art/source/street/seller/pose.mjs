/** The pouring pose, solved on the avatar's own 66 bones. Feet at the middle, facing +z, his left is +x. */
import { Group, Quaternion, Vector3 } from 'three';
import { HELD } from '../../../../src/universe/sellerMotion.ts';
import { gapGlass, gapHandle } from './props.mjs';

export const SCALE = 0.965;
const v = (...a) => new Vector3(...a), RAD = Math.PI / 180;

/** Turns the body, reaches for both grips, curls the fingers. Returns how each bone moved and where its joint is. */
export function solve(scene, { body, l, r }, hands) {
  const root = new Group(); root.rotation.y = Math.PI; root.scale.setScalar(SCALE); root.add(scene); root.updateMatrixWorld(true);
  const B = {}; scene.traverse((node) => { if (node.isBone) B[node.name] = node; });
  const P = (n) => B[n].getWorldPosition(v()), Q = (n) => B[n].getWorldQuaternion(new Quaternion()), Y = (n) => v(0, 1, 0).applyQuaternion(Q(n));
  const rest = Object.fromEntries(Object.keys(B).map((n) => [n, B[n].matrixWorld.clone()]));
  const set = (n, q) => { B[n].quaternion.copy(B[n].parent.getWorldQuaternion(new Quaternion()).invert().multiply(q)); B[n].updateMatrixWorld(true); };
  const turn = (n, axis, angle) => set(n, new Quaternion().setFromAxisAngle(axis.clone().normalize(), angle * RAD).multiply(Q(n)));
  const aim = (n, way) => set(n, new Quaternion().setFromUnitVectors(Y(n), way.clone().normalize()).multiply(Q(n)));
  const palmLocal = {};
  for (const s of ['l', 'r']) {
    const n = P(`index_01_${s}`).sub(P(`pinky_01_${s}`)).cross(Y(`hand_${s}`)).normalize();
    if (P(`thumb_02_${s}`).sub(P(`hand_${s}`)).dot(n) < 0) n.negate(); // the root of the thumb lies on the palm's side
    palmLocal[s] = n.applyQuaternion(Q(`hand_${s}`).invert());
  }
  const palm = (s) => palmLocal[s].clone().applyQuaternion(Q(`hand_${s}`));
  for (const [n, axis, angle] of body) turn(n, v(...axis), angle);
  const reach = {}, gaps = {};
  for (const [s, h] of Object.entries({ l, r })) {
    const ahead = v(...h.fingers).normalize(), inward = v(...h.palm); inward.addScaledVector(ahead, -inward.dot(ahead)).normalize();
    const wrist = v(...h.grip).addScaledVector(ahead, -h.along * SCALE).addScaledVector(inward, -h.off * SCALE);
    const shoulder = P(`upperarm_${s}`), l1 = shoulder.distanceTo(P(`lowerarm_${s}`)), l2 = P(`lowerarm_${s}`).distanceTo(P(`hand_${s}`));
    const d = wrist.clone().sub(shoulder), length = Math.min(d.length(), (l1 + l2) * 0.995); reach[s] = d.length() / (l1 + l2); d.normalize();
    const pole = v(...h.pole); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const a = (l1 * l1 - l2 * l2 + length * length) / (2 * length);
    aim(`upperarm_${s}`, d.clone().multiplyScalar(a).addScaledVector(pole, Math.sqrt(Math.max(0, l1 * l1 - a * a))));
    aim(`lowerarm_${s}`, wrist.clone().sub(P(`lowerarm_${s}`)));
    // Half of the wrist's roll goes into the forearm, so the wrist does not wring.
    const full = () => { const q = new Quaternion().setFromUnitVectors(Y(`hand_${s}`), ahead).multiply(Q(`hand_${s}`)), n = palmLocal[s].clone().applyQuaternion(q); return { q, angle: Math.atan2(n.clone().cross(inward).dot(ahead), n.dot(inward)) }; };
    turn(`lowerarm_${s}`, Y(`lowerarm_${s}`), full().angle / RAD * 0.5);
    const f = full(); set(`hand_${s}`, new Quaternion().setFromAxisAngle(ahead, f.angle).multiply(f.q));
    // Each finger closes joint by joint until it touches what he holds, or as far as a finger goes.
    const mine = hands[s].map(({ p, w }) => ({ p, w: Object.entries(w), of: Object.entries(w).sort((x, y) => y[1] - x[1])[0][0] })), one = v();
    const gap = (test) => { const moves = {}; let least = 1; for (const q of mine) { if (!test(q.of)) continue; const at = v(); for (const [n, w] of q.w) at.addScaledVector(one.copy(q.p).multiplyScalar(SCALE).applyMatrix4(moves[n] ??= B[n].matrixWorld.clone().multiply(rest[n].clone().invert())), w); least = Math.min(least, h.gap(at)); } return least; };
    const curl = ahead.clone().cross(palm(s)).normalize(); gaps[s] = { palm: gap((n) => n === `hand_${s}`) };
    for (const [name, most] of Object.entries(h.curl)) {
      const joint = (i) => `${name}_0${i}_${s}`;
      if (name === 'thumb') h.thumb.forEach((way, i) => aim(joint(i + 1), v(...way)));
      // The avatar's hands rest spread open, so a finger is first gathered towards the way the hand points.
      else { const n = joint(1), y = Y(n), flat = y.clone().addScaledVector(palm(s), -y.dot(palm(s))).normalize(); turn(n, palm(s), Math.atan2(flat.clone().cross(ahead).dot(palm(s)), flat.dot(ahead)) / RAD * h.gather); }
      const bent = []; most.forEach((limit, i) => { const outer = (n) => n.startsWith(`${name}_`) && Number(n.split('_')[1]) > i, axis = name === 'thumb' ? Y(joint(i + 1)).cross(h.towards(P(joint(i + 1)))).normalize() : curl; let angle = 0; while (angle < limit && gap(outer) > 0.0004) { turn(joint(i + 1), axis, 2); angle += 2; } bent.push(angle); });
      gaps[s][name] = [...bent, +(gap((n) => n.startsWith(`${name}_`)) * 1000).toFixed(1)];
    }
  }
  return { reach, gaps, P, delta: Object.fromEntries(Object.keys(B).map((n) => [n, B[n].matrixWorld.clone().multiply(rest[n].clone().invert())])) };
}

const tip = 25 * RAD; // how far the part of the handle he holds slopes down towards his left
export const spec = {
  body: [['spine_01', [1, 0, 0], 3], ['spine_02', [1, 0, 0], 4], ['spine_02', [0, 1, 0], -6], ['spine_03', [0, 1, 0], -8], ['spine_03', [1, 0, 0], 3],
    ['clavicle_l', [0, 1, 0], -16], ['clavicle_r', [0, 0, 1], -12], ['clavicle_r', [0, 1, 0], 6], ['neck_01', [1, 0, 0], 4], ['neck_01', [0, 1, 0], -2], ['head', [1, 0, 0], 7], ['head', [0, 1, 0], -6], ['head', [0, 0, 1], 2]],
  // Round the glass from his left, at the middle of its height. `curl` holds the most each joint may bend.
  l: { grip: [HELD.glass[0], HELD.glass[1] + 0.061, HELD.glass[2]], fingers: [-0.82, 0.05, 0.57], palm: [-0.5, 0.1, -0.86], along: 0.095, off: 0.0475, pole: [0.75, -0.75, -0.1], gather: 0.7, gap: gapGlass,
    curl: { index: [50, 70, 45], middle: [55, 70, 45], ring: [58, 72, 45], pinky: [62, 74, 45], thumb: [20, 40, 40] }, thumb: [[-0.1, 0.4, -0.9], [-0.7, 0.28, -0.65], [-0.95, 0.1, 0.05]], towards: (p) => v(HELD.glass[0] - p.x, 0, HELD.glass[2] - p.z) },
  // Over the kettle's handle from behind it, with the thumb closing underneath.
  r: { grip: HELD.grip, fingers: [0, 0.1, 1], palm: [-Math.sin(tip), -Math.cos(tip), 0], along: 0.085, off: 0.03, pole: [-0.85, -0.3, -0.1], gather: 0.85, gap: gapHandle,
    curl: { index: [80, 100, 65], middle: [80, 100, 65], ring: [80, 100, 65], pinky: [80, 100, 65], thumb: [20, 45, 60] }, thumb: [[0.55, -0.45, 0.6], [0.3, -0.5, 0.8], [0, -0.3, 0.9]], towards: (p) => v(...HELD.grip).sub(p) },
};
