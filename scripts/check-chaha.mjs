// Walks every frame of sitting down for a chaha in Node: place, heading, room round the bench, the glass and the way out.
import assert from 'node:assert/strict';
import console from 'node:console';
import {
  BENCH, besideSeat, offerSeat, SEAT_YAW, seatOf, seats, sitMoment, startRising, startSitting, TABLE,
} from '../src/universe/chaha.ts';
import { STALL } from '../src/universe/street.ts';

const DT = 1 / 120;
/** His capsule is 0.25 m. */
const BODY = 0.235;
/** Measured on the seated avatar, from the seat: a wrist on the thigh, and the front of the face as [height, ahead]. */
const THIGH = [0.146, 0.68, 0.23];
const FACE = [[1.095, 0.178], [1.11, 0.211], [1.125, 0.213], [1.14, 0.219], [1.17, 0.23], [1.185, 0.232], [1.215, 0.217], [1.26, 0.219], [1.32, 0.184]];
/** The wrist sits this far from the glass, beside and behind it. A tilt swings it round. */
const PALM = [0.045, 0, -0.095];
const PALM_LENGTH = Math.hypot(...PALM);
/** How far his hands swing out from the seat while he sits down, measured over both clips. */
const HANDS_OUT = 0.38;
const GLASS_RADIUS = 0.03;

const solids = [BENCH, TABLE, { x: STALL.position[0], z: STALL.position[2], halfX: STALL.half[0], halfZ: STALL.half[2] }];
const inside = (x, z) => solids.some((box) => Math.abs(x - box.x) < box.halfX + BODY && Math.abs(z - box.z) < box.halfZ + BODY);
const turnBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const worst = { pace: 0, spin: 0, wrist: 0, face: Infinity, seconds: 0, standsIn: 0 };

/** Steps through a visit and holds each frame against the one before. */
function follow(name, visit, from, until) {
  const { end } = seats[visit.seat];
  let previous = sitMoment(visit, from);
  let before = null;
  const phases = [previous.phase];
  for (let time = from + DT; time <= until; time += DT) {
    const now = sitMoment(visit, time);
    const { glass } = now;
    for (const value of [now.x, now.z, now.yaw, now.sit, glass.x, glass.y, glass.z, glass.tilt, glass.amount]) assert.ok(Number.isFinite(value), `${name} breaks at ${time}`);
    assert.ok(now.sit >= 0 && now.sit <= 1 && glass.amount >= 0 && glass.amount <= 1, `${name}: out of range at ${time}`);
    worst.pace = Math.max(worst.pace, Math.hypot(now.x - previous.x, now.z - previous.z) / DT);
    worst.spin = Math.max(worst.spin, turnBetween(now.yaw, previous.yaw) / DT);
    if (now.phase === 'walk') assert.ok(!inside(now.x, now.z), `${name} walks into something at ${now.x.toFixed(2)}, ${now.z.toFixed(2)}`);
    else if (now.phase !== 'done') {
      // His feet are planted by the clip, so his place has to follow it exactly.
      const seat = seats[visit.seat];
      assert.ok(Math.abs(now.x - seat.x - end * 0.64 * (1 - now.sit)) < 1e-9 && now.z === seat.z && now.yaw === SEAT_YAW, `${name} slides off the clip at ${time}`);
    }

    const moved = Math.hypot(glass.x - previous.glass.x, glass.y - previous.glass.y, glass.z - previous.glass.z);
    if (glass.amount < 1 && previous.glass.amount < 1) assert.ok(moved < 1e-9, `${name}: the glass moves by itself at ${time}`);
    if (now.sit === 1) {
      const place = [(seats[visit.seat].x - glass.x) * end, glass.y, glass.z - seats[visit.seat].z];
      const wrist = place.map((value, axis) => THIGH[axis] + (value + PALM[axis] - THIGH[axis]) * glass.amount);
      if (before) {
        const speed = Math.hypot(...wrist.map((value, axis) => value - before[axis])) / DT + PALM_LENGTH * Math.abs(glass.tilt - previous.glass.tilt) / DT;
        worst.wrist = Math.max(worst.wrist, speed);
      }
      before = wrist;
      for (const [height, ahead] of FACE) worst.face = Math.min(worst.face, Math.hypot(place[0], place[1] - height, place[2] - ahead));
    } else before = null;
    if (now.phase !== phases.at(-1)) phases.push(now.phase);
    previous = now;
  }
  return { phases, last: previous };
}

// The furniture: both people swing their hands clear of the table and of each other's glass, and the glass stands on it.
for (const id of ['path', 'far']) {
  const { x, z, end } = seats[id];
  const { glass } = sitMoment(startSitting(id, { ...besideSeat(id), yaw: 0, speed: 0 }), 0);
  assert.ok(Math.abs(x - TABLE.x) - TABLE.halfX >= HANDS_OUT + 0.015, `${id}: his hand hits the table as he sits down.`);
  assert.ok(Math.abs(x - glass.x) - GLASS_RADIUS >= HANDS_OUT + 0.015, `${id}: his hand hits the glass as he sits down.`);
  assert.ok(Math.abs(glass.x - TABLE.x) + GLASS_RADIUS < TABLE.halfX && Math.abs(glass.z - TABLE.z) + GLASS_RADIUS < TABLE.halfZ, `${id}: the glass is off the table.`);
  assert.ok(Math.abs(x - BENCH.x) + 0.2 < BENCH.halfX && z === BENCH.z, `${id}: the seat is off the bench.`);
  assert.ok(!inside(besideSeat(id).x, besideSeat(id).z) && Math.sign(besideSeat(id).x - BENCH.x) === end, `${id} starts inside something.`);
}

// Every start inside the offer: a straight or bent walk, any heading, at rest or running.
let starts = 0;
const near = [];
for (let x = -9; x <= -2; x += 0.2) for (let z = -15.5; z <= -9.5; z += 0.2) {
  if (inside(x, z)) continue;
  const offered = offerSeat({ x, z });
  if (!offered) continue;
  near.push([x, z]);
  assert.ok(Math.sign(x - BENCH.x) === seats[offered].end, `${x}, ${z} is offered the seat of the other end.`);
  assert.equal(offerSeat({ x, z }, ['path', 'far']), offered, 'Refused when both seats are taken.');
  assert.equal(offerSeat({ x, z }, [], true), offered, 'The offer flickers.');
  for (const taken of [[], [offered]]) for (const [yaw, speed] of [[0, 0], [2.6, 0], [-1.5, 1.5], [9, 3.1]]) {
    const seat = offerSeat({ x, z }, taken);
    const name = `${seat} from ${x.toFixed(1)}, ${z.toFixed(1)} at ${yaw}`;
    const visit = startSitting(seat, { x, z, yaw, speed });
    const first = sitMoment(visit, 0);
    assert.ok(Math.hypot(first.x - x, first.z - z) < 1e-6 && turnBetween(first.yaw, yaw) < 1e-6, `${name} jumps at the start.`);
    const { last } = follow(name, visit, 0, visit.sitAt + 1.5);
    assert.equal(seatOf(last.x, last.z, last.yaw), seat);
    worst.seconds = Math.max(worst.seconds, visit.sitAt);
    starts += 1;
  }
}
const free = near.filter(([x, z]) => offerSeat({ x, z }, ['path']) === 'far').length;
assert.ok(starts > 200 && free > 20);
assert.equal(offerSeat({ x: BENCH.x, z: -11.6 }), null, 'Offered from in front, with the table in the way.');
assert.equal(offerSeat({ x: BENCH.x, z: -13 }), null, 'Offered from behind the bench.');
assert.equal(offerSeat({ x: 0, z: 0 }), null);

// Getting up at any moment, from the walk to the end of the third sip.
for (const id of ['path', 'far']) {
  const spot = besideSeat(id);
  const visit = startSitting(id, { x: spot.x + seats[id].end * 0.9, z: spot.z + 0.6, yaw: 1, speed: 1.5 });
  const whole = follow(id, visit, 0, 40);
  assert.deepEqual(whole.phases, ['walk', 'sit', 'drink'], `${id} gets up by himself.`);
  for (let leaveAt = 0; leaveAt < visit.sitAt + 22; leaveAt += 0.05) {
    const name = `${id}, up at ${leaveAt.toFixed(2)}`;
    const [stays, leaves] = [sitMoment(visit, leaveAt), sitMoment(startRising(visit, leaveAt), leaveAt)];
    for (const key of ['x', 'z', 'yaw', 'sit']) assert.ok(Math.abs(stays[key] - leaves[key]) < 1e-9, `${name}: ${key} jumps.`);
    for (const key of ['x', 'y', 'z', 'tilt', 'amount']) assert.ok(Math.abs(stays.glass[key] - leaves.glass[key]) < 1e-9, `${name}: the glass's ${key} jumps.`);
    const plan = startRising(visit, leaveAt);
    assert.equal(startRising(plan, leaveAt + 1), plan, 'Telling him twice starts it again.');
    let end = leaveAt;
    while (!sitMoment(plan, end).over && end < leaveAt + 9) end += DT;
    const { last } = follow(name, plan, leaveAt, end + 0.1);
    assert.ok(last.over && last.sit === 0 && last.glass.amount === 0, `${name} never ends.`);
    if (leaveAt >= visit.sitAt) {
      assert.deepEqual([last.x, last.z, last.yaw], [spot.x, spot.z, SEAT_YAW], `${name} ends in the wrong place.`);
      worst.standsIn = Math.max(worst.standsIn, end - leaveAt);
    } else assert.equal(end, leaveAt, `${name} holds him while he is only walking.`);
  }

  // Reduced motion: seated at once, nothing moves, and up at once.
  assert.deepEqual(sitMoment(visit, 0, true), sitMoment(visit, 9.3, true));
  const seated = sitMoment(visit, 0, true);
  assert.ok(seatOf(seated.x, seated.z, seated.yaw) === id && seated.sit === 1 && seated.glass.amount === 1 && !seated.over);
  const up = sitMoment(startRising(visit, 2), 2, true);
  assert.deepEqual([up.over, up.x, up.z], [true, spot.x, spot.z]);
}

// Others know him as seated only on the seat and facing its way.
assert.equal(seatOf(seats.far.x + 0.02, seats.far.z, SEAT_YAW - 2 * Math.PI), 'far');
assert.equal(seatOf(seats.far.x, seats.far.z, 0), null);
assert.equal(seatOf(seats.path.x + 0.1, seats.path.z, SEAT_YAW), null);

assert.ok(worst.pace < 5.2, `He moves at ${worst.pace.toFixed(2)} m/s.`);
assert.ok(worst.spin < 13, `He turns at ${worst.spin.toFixed(1)} rad/s.`);
assert.ok(worst.wrist > 0.4 && worst.wrist < 1.2, `The wrist moves at ${worst.wrist.toFixed(2)} m/s.`);
assert.ok(worst.face > 0.04, `The glass is ${(worst.face * 100).toFixed(1)} cm from his face.`);
assert.ok(worst.standsIn < 3.5, `Getting up takes ${worst.standsIn.toFixed(2)} s.`);
console.log(JSON.stringify({ starts, ...worst }, (_, value) => (typeof value === 'number' ? +value.toFixed(3) : value)));
