import { expect, test } from '@playwright/test';
import RAPIER from '@dimforge/rapier3d-compat';
import { PLAZA_SPEED, PLAZA_WEIGHT, plazaPace, SPRINT_SPEED, stepPace } from '../src/character/locomotion';
import { createMotionState, movementInput, noteShift, RUN_SPEED, stepCapsule, turnDirection, wantsRun } from '../src/character/movement';
import { anchors, CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, colliders, STEP } from '../src/world/room';

test.beforeAll(async () => {
  await RAPIER.init();
});

/** The furthest forward his centre can be: the inner face of the front wall, less his own radius. */
const front = colliders.find(({ name }) => name === 'Front wall')!;
const FRONT_LIMIT = front.position[2] - front.size[2] / 2 - CAPSULE_RADIUS;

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
    walk(keys: string[], ticks: number, active = true, speed?: number) {
      const input = { active, keys: new Set(keys), stickX: 0, stickY: 0, yaw: 0 };
      for (let step = 0; step < ticks; step += 1) {
        stepCapsule(body, capsule, controller, state, input, speed);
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
      expect(escape.z).toBeLessThanOrEqual(FRONT_LIMIT);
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
    expect(corner.z).toBeLessThanOrEqual(FRONT_LIMIT);
  } finally {
    room.free();
  }
  const vector = movementInput({ active: true, keys: new Set(['KeyW', 'KeyD']), stickX: 0, stickY: 0, yaw: 1.25 });
  expect(Math.hypot(vector.x, vector.z)).toBeCloseTo(1);
});

test('running accelerates movement without changing collision, and turning does not strafe', () => {
  const slow = simulate();
  const fast = simulate();
  try {
    const walk = slow.walk(['KeyW'], 18);
    const run = fast.walk(['KeyW', 'ShiftLeft'], 18, true, RUN_SPEED);
    expect(run.z).toBeLessThan(walk.z - 0.15);
    const stop = fast.walk(['KeyS', 'ShiftLeft'], 180, true, RUN_SPEED);
    expect(stop.z).toBeLessThanOrEqual(FRONT_LIMIT);
    const input = { active: true, keys: new Set(['KeyQ', 'ShiftRight']), stickX: 0, stickY: 0, yaw: 0 };
    expect(wantsRun(input)).toBe(true);
    expect(turnDirection(input)).toBe(1);
    expect(movementInput(input)).toEqual({ x: 0, z: 0 });
    input.keys.add('KeyR');
    expect(turnDirection(input)).toBe(0);
    input.active = false;
    expect(wantsRun(input)).toBe(false);
  } finally {
    slow.free();
    fast.free();
  }
});

test('Shift sprints across the plaza, builds up smoothly, gives way at a wall and never sticks', () => {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.1, 40).setTranslation(0, -0.1, 0));
  const wall = -20;
  world.createCollider(RAPIER.ColliderDesc.cuboid(5, 2, 0.5).setTranslation(0, 2, wall - 0.5));
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, CAPSULE_CENTER + 0.02, 0));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS), body);
  const controller = world.createCharacterController(0.02);
  controller.enableSnapToGround(0.3);
  const input = { active: true, keys: new Set(['KeyW']), stickX: 0, stickY: 0, yaw: 0 };
  const motion = createMotionState();
  let pace = { striding: 0, sprint: 0 };
  let blocked = false;
  let sharpest = 0;
  world.step();
  /** The plaza's own step, for a number of seconds. Returns the speed at the end of them. */
  const run = (seconds: number) => {
    for (let tick = 0; tick < Math.round(seconds / STEP); tick += 1) {
      const before = Math.hypot(motion.vx, motion.vz);
      pace = stepPace(pace, true, wantsRun(input) && !blocked, STEP);
      const moved = stepCapsule(body, capsule, controller, motion, input, plazaPace(pace), PLAZA_WEIGHT);
      const after = Math.hypot(motion.vx, motion.vz);
      blocked = Math.hypot(moved.x, moved.z) < 0.5 * STEP * after;
      sharpest = Math.max(sharpest, Math.abs(after - before) / STEP);
      world.step();
    }
    return Math.hypot(motion.vx, motion.vz);
  };
  try {
    noteShift(input.keys, true);
    expect(run(0.3), 'he works up to it').toBeLessThan(PLAZA_SPEED);
    expect(run(1.2)).toBeGreaterThan(SPRINT_SPEED * 0.97);
    // The key-up was lost. The next key event still says that Shift is up.
    noteShift(input.keys, false);
    expect(wantsRun(input)).toBe(false);
    expect(run(0.2), 'he eases off').toBeGreaterThan(PLAZA_SPEED);
    expect(run(1)).toBeCloseTo(PLAZA_SPEED, 1);
    expect(sharpest).toBeLessThanOrEqual(PLAZA_WEIGHT.grip + 1e-6);

    noteShift(input.keys, true);
    run(4);
    expect(body.translation().z).toBeGreaterThan(wall + CAPSULE_RADIUS - 0.01);
    expect(body.translation().z).toBeLessThan(wall + CAPSULE_RADIUS + 0.05);
    expect(pace.sprint, 'nobody sprints into a wall').toBeLessThan(0.1);
    expect(motion.vz).toBeCloseTo(-PLAZA_SPEED, 0);
  } finally {
    world.free();
  }
});

test('he can cross the open lounge but never pass the front wall', () => {
  const room = simulate();
  try {
    const far = room.walk(['KeyS'], 600);
    expect(far.z).toBeGreaterThan(3);
    expect(far.z).toBeLessThanOrEqual(FRONT_LIMIT);
  } finally {
    room.free();
  }
});
