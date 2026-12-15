import { expect, test } from '@playwright/test';
import RAPIER from '@dimforge/rapier3d-compat';
import { createMotionState, movementInput, stepCapsule } from '../src/character/movement';
import { anchors, CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, colliders, STEP } from '../src/world/room';

test.beforeAll(async () => {
  await RAPIER.init();
});

function simulate() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const [x, , z] = anchors.Spawn_Player;
  world.timestep = STEP;
  for (const { position: [px, py, pz], size: [w, h, d] } of colliders) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(px, py, pz));
  }
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, CAPSULE_CENTER + 0.02, z));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS), body);
  const controller = world.createCharacterController(0.018);
  controller.enableSnapToGround(0.18);
  const state = createMotionState();
  world.step();
  return {
    walk(keys: string[], ticks: number, active = true) {
      const input = { active, keys: new Set(keys), stickX: 0, stickY: 0, yaw: 0 };
      for (let step = 0; step < ticks; step += 1) {
        stepCapsule(body, capsule, controller, state, input);
        world.step();
      }
      return body.translation();
    },
    free() { world.free(); },
  };
}

test('ten keyboard traversals reach the desk from either aisle, stop on collision and back out', () => {
  for (let trial = 0; trial < 10; trial += 1) {
    const room = simulate();
    try {
      const side = trial % 2 ? 'KeyA' : 'KeyD';
      const suspended = room.walk([side], 30, false);
      expect(suspended.x).toBeCloseTo(0);
      const aisle = room.walk([side], 23 + trial % 5);
      expect(Math.abs(aisle.x)).toBeGreaterThan(0.50);
      const desk = room.walk(['KeyW'], 150);
      expect(desk.z).toBeGreaterThan(-1.01);
      expect(desk.z).toBeLessThan(-0.82);
      expect(desk.y).toBeCloseTo(CAPSULE_CENTER, 1);
      const escape = room.walk(['KeyS'], 105);
      expect(escape.z).toBeGreaterThan(1.5);
      expect(escape.z).toBeLessThanOrEqual(2.25);
    } finally {
      room.free();
    }
  }
});

test('the capsule stays within room corners and diagonal input retains a unit length', () => {
  const room = simulate();
  try {
    const corner = room.walk(['KeyD', 'KeyS'], 250);
    expect(corner.x).toBeGreaterThan(2.64);
    expect(corner.x).toBeLessThanOrEqual(2.75);
    expect(corner.z).toBeLessThanOrEqual(2.25);
  } finally {
    room.free();
  }
  const vector = movementInput({ active: true, keys: new Set(['KeyW', 'KeyD']), stickX: 0, stickY: 0, yaw: 1.25 });
  expect(Math.hypot(vector.x, vector.z)).toBeCloseTo(1);
});
