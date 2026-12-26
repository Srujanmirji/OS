// Drives the auto's whole road in Node: room round it, a road without jumps, starting and stopping, and the way in and out.
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { buildings, lamps, nearestDoor, planting } from '../src/universe/buildings.ts';
import { autoAt, besideAuto, drive, JOIN, LAP, offerAuto, parked, RADIUS } from '../src/universe/ride.ts';
import { AUTO, street } from '../src/universe/street.ts';

const ROOM = 0.3;
/** His capsule is 0.25 m. */
const BODY = 0.25;
const box = (x, z, halfX, halfZ, yaw = 0) => ({ x, z, halfX, halfZ, yaw });
const solid = ({ position, half, yaw }) => box(position[0], position[2], half[0], half[2], yaw);
const solids = [
  ...JSON.parse(readFileSync(new URL('../art/exports/universe/campus-colliders.json', import.meta.url), 'utf8')).map(solid),
  ...street.filter((thing) => thing !== AUTO).map(solid),
  ...buildings.map(({ position, size, facing }) => box(position[0], position[2], size[0] / 2, size[2] / 2, facing)),
  ...planting.map(([x, z]) => box(x, z, 0.17, 0.17)), ...lamps.map(([x, z]) => box(x, z, 0.09, 0.09)),
];
const corners = ({ x, z, halfX, halfZ, yaw }) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [
  x + i * halfX * Math.cos(yaw) + j * halfZ * Math.sin(yaw), z - i * halfX * Math.sin(yaw) + j * halfZ * Math.cos(yaw),
]);
/** From a point to a box: 0 inside it. */
const away = ([px, pz], { x, z, halfX, halfZ, yaw }) => {
  const [dx, dz] = [px - x, pz - z];
  return Math.hypot(Math.max(0, Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) - halfX), Math.max(0, Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) - halfZ));
};
/** Two boxes are nearest at a corner of one of them, unless they cross like a plus. Points along the sides catch that. */
const edge = (shape) => corners(shape).flatMap(([x, z], index, all) => {
  const [nextX, nextZ] = all[(index + 1) % 4];
  return Array.from({ length: 10 }, (_, step) => [x + (nextX - x) * step / 10, z + (nextZ - z) * step / 10]);
});
const between = (a, b) => Math.min(...edge(a).map((point) => away(point, b)), ...edge(b).map((point) => away(point, a)));

const start = autoAt(0);
assert.ok(Math.hypot(start.x - AUTO.position[0], start.z - AUTO.position[2]) < 1e-6 && Math.abs(start.yaw - AUTO.yaw) < 1e-6, 'the road does not start at the stand');
let nearest = Infinity;
let sharpest = 0;
const STEP = 0.05;
for (let at = 0, previous = start; at < JOIN + LAP + 1; at += STEP) {
  const now = autoAt(at);
  const moved = Math.hypot(now.x - previous.x, now.z - previous.z);
  assert.ok(moved < STEP * 1.05, `it jumps ${moved.toFixed(3)} m at ${at.toFixed(1)}`);
  sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(now.yaw - previous.yaw), Math.cos(now.yaw - previous.yaw))) / STEP);
  const shape = box(now.x, now.z, AUTO.half[0], AUTO.half[2], now.yaw);
  for (const other of solids) if (Math.hypot(other.x - now.x, other.z - now.z) < Math.hypot(other.halfX, other.halfZ) + 2.5) nearest = Math.min(nearest, between(shape, other));
  previous = now;
}
assert.ok(nearest > ROOM, `only ${nearest.toFixed(2)} m between the auto and something solid`);
assert.ok(sharpest < 1 / 2.8, `it turns inside ${(1 / sharpest).toFixed(1)} m`);
const [once, twice] = [autoAt(JOIN + 5), autoAt(JOIN + 5 + LAP)];
assert.ok(Math.hypot(once.x - twice.x, once.z - twice.z) < 1e-6 && Math.abs(Math.hypot(once.x, once.z) - RADIUS) < 0.1, 'a lap does not close');

// Slow frames give the same drive as fast ones, and it always stops.
const run = (rate) => {
  const auto = { ...parked(), isGoing: true };
  for (let frame = 0; frame < 10 * rate; frame += 1) drive(auto, 1 / rate);
  const going = { ...auto };
  auto.isGoing = false;
  let seconds = 0;
  for (; auto.speed && seconds < 5; seconds += 1 / rate) drive(auto, 1 / rate);
  assert.equal(auto.speed, 0);
  return { going, braked: auto.at - going.at, seconds };
};
const [fast, slow] = [run(120), run(12)];
assert.ok(Math.abs(fast.going.at - slow.going.at) < 0.3, 'slow frames drive a different way');
assert.ok(fast.going.speed <= 3 && fast.braked < 2 && fast.seconds < 2, `it needs ${fast.braked.toFixed(1)} m to stop`);

// He is offered it at both doors, and gets out where he can stand, away from any building's door.
for (const side of [1, -1]) {
  const spot = besideAuto(side);
  assert.equal(offerAuto(spot.x, spot.z), side);
  assert.equal(nearestDoor(spot.x, spot.z), null);
  for (const other of [...solids, solid(AUTO)]) assert.ok(away([spot.x, spot.z], other) > BODY, 'he gets out into something');
}
assert.equal(offerAuto(0, 0), null);
assert.equal(offerAuto(-4.4, -12.5), null);

console.log(`The auto goes ${JOIN.toFixed(1)} m out and ${LAP.toFixed(0)} m round, ${nearest.toFixed(2)} m from the nearest thing, stops in ${fast.braked.toFixed(1)} m and bends at ${(1 / sharpest).toFixed(1)} m.`);
