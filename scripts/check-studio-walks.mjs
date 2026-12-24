// Walks and looks round the studio with the real colliders. Run by check-blender-studio.mjs.
import RAPIER from '@dimforge/rapier3d-compat';
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';
import { anchors, CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, colliders, loungeExits } from '../src/world/room.ts';

const FLAT = { x: 0, y: 0, z: 0, w: 1 };
const FEET = CAPSULE_CENTER + 0.02;
// As in StudioCanvas.tsx.
const BOOM = 3.04;
const LENS = 0.17;

function makeWorld() {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  for (const { position: [x, y, z], size: [w, h, d], turn = 0 } of colliders) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }));
  }
  world.step();
  return world;
}

/** The seat's waypoints, as src/interactions/seat.ts makes them. Node cannot import that file. */
function toSeat([x, , z]) {
  const [ax, , az] = anchors.Seat_Approach;
  const side = x < 0 ? -ax : ax;
  return [[side, FEET, Math.max(az, z)], [side, FEET, anchors.Seat_Root[2]]];
}

function* standingSpots(world, step) {
  const body = new RAPIER.Capsule(CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS + 0.018);
  for (let x = -2.7; x <= 2.7; x += step) {
    for (let z = -2.2; z <= 5.2; z += step) {
      if (!world.intersectionWithShape({ x, y: FEET + 0.02, z }, FLAT, body)) yield [x, FEET, z];
    }
  }
}

/** Every spot in the lounge must have a way back to the chair, or "Enter Srujan Universe" would refuse there. */
function checkRoutes(world) {
  const body = new RAPIER.Capsule(CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS);
  const isClear = (start, route) => {
    let from = start;
    return route.every((to) => {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const length = Math.hypot(dx, dz);
      const hit = length > 0.01 && world.castShape({ x: from[0], y: FEET + 0.05, z: from[2] }, FLAT, { x: dx / length, y: 0, z: dz / length }, body, 0, length, false);
      from = to;
      return !hit;
    });
  };
  let spots = 0;
  for (const start of standingSpots(world, 0.1)) {
    if (start[2] <= 2.25) continue;
    spots += 1;
    const routes = [toSeat(start), ...loungeExits(start).map((exit) => [...exit, ...toSeat(exit.at(-1))])];
    assert.ok(routes.some((route) => isClear(start, route)), `No way to the chair from ${start.map((v) => v.toFixed(2))}`);
  }
  return spots;
}

/** Turns the follow camera right round at every spot. It must stay in the room and outside the furniture. */
function checkCamera(world) {
  const lens = new RAPIER.Ball(LENS);
  let views = 0;
  for (const [x, , z] of standingSpots(world, 0.5)) {
    const from = { x, y: CAPSULE_CENTER + 0.34, z };
    for (let turn = 0; turn < 24; turn += 1) {
      const angle = turn * Math.PI / 12;
      const length = Math.hypot(1, 0.36);
      const way = { x: Math.sin(angle) / length, y: 0.36 / length, z: Math.cos(angle) / length };
      const hit = world.castShape(from, FLAT, way, lens, 0, BOOM, true);
      const reach = hit ? Math.max(0.035, hit.time_of_impact - 0.03) : BOOM;
      const at = { x: x + way.x * reach, y: from.y + way.y * reach, z: z + way.z * reach };
      const where = `Standing at ${x.toFixed(1)}, ${z.toFixed(1)} and looking round, the camera`;
      assert.ok(Math.abs(at.x) < 3 && at.z > -2.5 && at.z < 5.5 && at.y < 3, `${where} leaves the room`);
      assert.ok(!world.intersectionWithShape(at, FLAT, new RAPIER.Ball(0.1)), `${where} stands inside something`);
      views += 1;
    }
  }
  return views;
}

/** The sweep above holds only while the canvas lets the camera see every collider. */
async function checkGroups() {
  const canvas = await readFile(new URL('../src/world/StudioCanvas.tsx', import.meta.url), 'utf8');
  assert.ok(!/collisionGroups=|interactionGroups\(/.test(canvas), 'Collision groups would let the follow camera pass through walls');
}

export async function checkWalks() {
  await RAPIER.init();
  const world = makeWorld();
  try {
    const spots = checkRoutes(world);
    const views = checkCamera(world);
    await checkGroups();
    console.log(`${spots} spots in the lounge lead back to the chair, and ${views} camera views stay in the room.`);
  } finally {
    world.free();
  }
}
