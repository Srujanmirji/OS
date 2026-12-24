import type { useRapier } from '@react-three/rapier';
import { STEP } from '../world/room';
import { INDOOR_WEIGHT, stepVelocity, WALK_SPEED } from './locomotion';
import type { Weight } from './locomotion';

type World = ReturnType<typeof useRapier>['world'];
type Body = ReturnType<World['createRigidBody']>;
type Collider = ReturnType<World['createCollider']>;
type Controller = ReturnType<World['createCharacterController']>;

export { RUN_SPEED, WALK_SPEED } from './locomotion';

export function wantsRun(input: Input) {
  return input.active && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight'));
}

/**
 * Browsers can lose a key-up, most often when both Shift keys are down. Every key event
 * says whether Shift is held, so listen to that instead and he can never be stuck running.
 */
export function noteShift(keys: Set<string>, held: boolean) {
  if (held) keys.add('ShiftLeft');
  else keys.delete('ShiftLeft');
}

export function turnDirection(input: Input) {
  return input.active ? Number(input.keys.has('KeyQ')) - Number(input.keys.has('KeyR')) : 0;
}

export type Input = {
  active: boolean;
  keys: Set<string>;
  stickX: number;
  stickY: number;
  yaw: number;
};

export function movementInput(input: Input) {
  const { keys, stickX, stickY, yaw } = input;
  const axis = (positive: string[], negative: string[]) =>
    Number(positive.some((key) => keys.has(key))) - Number(negative.some((key) => keys.has(key)));
  const side = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + stickX;
  const back = axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + stickY;
  const length = Math.max(1, Math.hypot(side, back));
  return {
    x: (side * Math.cos(yaw) + back * Math.sin(yaw)) / length,
    z: (back * Math.cos(yaw) - side * Math.sin(yaw)) / length,
  };
}

export function createMotionState() {
  return { vx: 0, vz: 0, vy: 0 };
}

export function stepCapsule(
  body: Body,
  collider: Collider,
  controller: Controller,
  state: ReturnType<typeof createMotionState>,
  input: Input,
  speed = WALK_SPEED,
  weight: Weight = INDOOR_WEIGHT,
) {
  const direction = movementInput(input);
  [state.vx, state.vz] = input.active
    ? stepVelocity(state.vx, state.vz, direction.x * speed, direction.z * speed, weight, STEP)
    : [0, 0];
  state.vy = controller.computedGrounded() ? -0.7 : Math.max(-12, state.vy - 9.81 * STEP);

  controller.computeColliderMovement(collider, {
    x: state.vx * STEP,
    y: state.vy * STEP,
    z: state.vz * STEP,
  });

  const pose = body.translation();
  const delta = controller.computedMovement();
  body.setNextKinematicTranslation({ x: pose.x + delta.x, y: pose.y + delta.y, z: pose.z + delta.z });
  return delta;
}
