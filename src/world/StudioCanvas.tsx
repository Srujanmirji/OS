import { FootShadow } from './StudioFloor';
import type { RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider, CuboidCollider, Physics, RigidBody, useBeforePhysicsStep, useRapier,
} from '@react-three/rapier';
import type { RapierCollider, RapierRigidBody } from '@react-three/rapier';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { MathUtils, Vector3 } from 'three';
import type { Group, MeshStandardMaterial, PerspectiveCamera, PointLight } from 'three';
import type { Advance, Sequence } from '../interactions/sequence';
import { canReachPC, cinematicDelta, timing } from '../interactions/sequence';
import { routeLength, seatRoutes, seatWaypoints } from '../interactions/seat';
import { boomLift, ROOMY, runningFov, stepBoom, swingAside } from '../character/followCamera';
import { damp, facingGoal, headingOf, stepFacing, stepSpring, STROLL_SPEED, turnThrottle } from '../character/locomotion';
import { createMotionState, movementInput, RUN_SPEED, stepCapsule, turnDirection, wantsRun, WALK_SPEED } from '../character/movement';
import type { Input } from '../character/movement';
import { anchors, blocks, MONITOR_SIZE, CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, colliders, LANDING, loungeExits, STEP } from './room';
import type { Point } from './room';
import { makeMonitor } from './monitor';
import { StudioProps } from './StudioProps';
import { HoldScene, StudioAsset, usePatience } from './StudioAsset';
import { WhenShown } from './drawGate';
import { Effects, STUDIO_LOOK } from './Effects';
import { Grade } from './grade';
import { StudioQuality } from './StudioQuality';
import type { Quality } from '../preferences/quality';
import { StudioArrival, StudioRoom } from './StudioRoom';
import type { Climate } from '../universe/climate';
import { DaylightContext, daylightOf } from '../universe/interiors/daylight';
import { preloadRoom } from '../universe/interiors/shellFiles';
import { Ears } from '../sound/Ears';
import { AnimatedAvatar, AvatarArrival, createAvatarSample, seatProgress } from './AnimatedAvatar';
import { AVATAR_FRAME, avatarSeatOffset, STRIDE_LENGTH } from './avatar-fit';

const colors = { floor: '#504840', wall: '#383738', wood: '#976745', equipment: '#24252a' };
const followDistance = 3.04;
const FOV = 53;
const UP = new Vector3(0, 1, 0);
// Leave space for the recessed window trim and the avatar when the camera
// swings toward the right wall.
const windowCameraLimit = 2.15;
// The left wall's panelling stands proud of its collider.
const panelCameraLimit = -2.5;
// Seconds allowed beyond the time the walk to the chair should take.
const ALIGN_GRACE = 2;
// A waypoint this close is rounded off rather than turned on.
const CORNER = 0.2;
// Seconds to stand still, both feet down, before sitting.
const SETTLE = 0.2;
/** The controller keeps the body this far off the floor. The drawn feet go back down to it. */
const CONTROLLER_GAP = 0.018;

export type Interaction = {
  read: () => Sequence;
  advance: Advance;
  eligibility: (eligible: boolean) => void;
  isEligible: () => boolean;
  hint: (message: string) => void;
  powerCue: () => void;
  /** Walks to the chair. Needs the computer in reach unless `fromAnywhere` is set. */
  request: ((fromAnywhere?: boolean) => void) | null;
  reducedMotion: () => boolean;
};

function Room({ interaction, high, onPropFailure }: { interaction: Interaction; high: boolean; onPropFailure: () => void }) {
  const canvas = useThree(({ gl }) => gl.domElement);
  const monitor = useMemo(makeMonitor, []);
  const paintState = useRef<'off' | 'boot' | 'plaza'>('off');
  const bootTime = useRef(0);
  const spill = useRef<PointLight>(null);
  const caseMaterial = useRef<MeshStandardMaterial>(null);
  useEffect(() => () => monitor.texture.dispose(), [monitor]);

  useFrame((_, dt) => {
    const { phase } = interaction.read();
    bootTime.current = phase === 'boot' ? bootTime.current + cinematicDelta(dt) : 0;
    const painting = phase === 'handoff' || phase === 'universe' || phase === 'exit' ? 'plaza'
      : phase === 'boot' && (interaction.reducedMotion() || bootTime.current > timing.boot * 0.48) ? 'boot' : 'off';
    if (paintState.current !== painting) {
      paintState.current = painting;
      monitor.paint(painting);
      if (painting === 'boot') interaction.powerCue();
    }
    if (spill.current) {
      const level = painting === 'plaza' ? 1.16 : painting === 'boot' ? 0.9 : 0.62;
      spill.current.intensity = interaction.reducedMotion() ? level
        : MathUtils.damp(spill.current.intensity, level, 12, Math.min(dt, 0.1));
    }
    if (caseMaterial.current) caseMaterial.current.emissiveIntensity = interaction.isEligible() ? 0.32 : 0;
    if (phase !== 'explore' && canvas.style.cursor === 'pointer') canvas.style.removeProperty('cursor');
  });

  const pcEvents = {
    onClick(event: { stopPropagation(): void; delta: number }) {
      event.stopPropagation();
      if (event.delta < 6) interaction.request?.();
    },
    onPointerOver() {
      if (interaction.read().phase === 'explore') canvas.style.cursor = 'pointer';
    },
    onPointerOut() { canvas.style.removeProperty('cursor'); },
  };
  const renderBlock = ({ name, material, position, size, turn = 0 }: (typeof blocks)[number]) => material && (
    <mesh key={name} name={name} position={position} rotation-y={turn} {...(name === 'PC case' ? pcEvents : {})}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        ref={name === 'PC case' ? caseMaterial : undefined}
        color={colors[material]} roughness={0.88} emissive="#ad621e" emissiveIntensity={0}
      />
    </mesh>
  );

  return (
    <>
      <pointLight ref={spill} position={[0, 1.18, -1.37]} color="#b3d4ff" intensity={0} distance={1.55} />
      <StudioRoom high={high} greybox={blocks.filter(({ material }) => material !== 'wall' && material !== 'floor').map(renderBlock)} onFailure={onPropFailure} />
      <StudioProps interaction={interaction} events={pcEvents} onFailure={onPropFailure} />
      <RigidBody type="fixed" colliders={false}>
        {/* Leave out collisionGroups altogether: passing undefined means group 0, which the camera's sweep ignores. */}
        {colliders.map(({ name, position, size: [x, y, z], turn = 0 }) => (
          <CuboidCollider key={name} args={[x / 2, y / 2, z / 2]} position={position} rotation={[0, turn, 0]} />
        ))}
      </RigidBody>
      {Object.entries(anchors).map(([name, position]) => name === 'Monitor_Surface' ? (
        <mesh key={name} name={name} position={position} {...pcEvents}>
          <planeGeometry args={[MONITOR_SIZE.width, MONITOR_SIZE.height]} />
          <meshBasicMaterial map={monitor.texture} toneMapped={false} />
        </mesh>
      ) : <group key={name} name={name} position={position} />)}
    </>
  );
}

function Avatar({ input, interaction, onArtFailure }: {
  input: Input; interaction: Interaction; onArtFailure: () => void;
}) {
  const body = useRef<RapierRigidBody>(null);
  const capsule = useRef<RapierCollider>(null);
  const visual = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const leftShin = useRef<Group>(null);
  const rightShin = useRef<Group>(null);
  const eligible = useRef(false);
  const path = useRef<Point[]>([]);
  const alignAge = useRef(0);
  const alignLimit = useRef(0);
  const settled = useRef(0);
  const parked = useRef<Point>([0, 0, 0]);
  const hasSat = useRef(false);
  const frameState = useRef({ phase: 'loading', time: 0 });
  const cameraStart = useMemo(() => new Vector3(), []);
  const lookStart = useMemo(() => new Vector3(), []);
  const currentLook = useMemo(() => new Vector3(), []);
  const cameraLook = useMemo(() => new Vector3(), []);
  const screen = useMemo(() => new Vector3(...anchors.Monitor_Surface), []);
  const screenCamera = useMemo(() => new Vector3(), []);
  const armGoal = useMemo(() => new Vector3(), []);
  const armDown = useMemo(() => new Vector3(0, -1, 0), []);
  // Pace and step of the block figure shown if the avatar cannot load.
  const stride = useRef(0);
  const step = useRef(0);
  const pace = useRef(0);
  const facing = useRef({ yaw: 0, rate: 0 });
  const offset = useMemo(() => new Vector3(), []);
  const [spawnX, spawnY, spawnZ] = anchors.Spawn_Player;
  const state = useRef(createMotionState());
  const animation = useRef(createAvatarSample('loading'));
  const { world, rapier } = useRapier();
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const view = useMemo(() => ({
    x: { value: 0, speed: 0 },
    y: { value: 1.12, speed: 0 },
    z: { value: 2, speed: 0 },
    fov: FOV,
    target: new Vector3(0, 1.12, 2),
    glance: new Vector3(),
    desiredCamera: new Vector3(),
    direction: new Vector3(),
    cameraPosition: new Vector3(),
    sphere: new rapier.Ball(0.17),
    distance: followDistance,
    swing: 0,
  }), [rapier]);

  useEffect(() => {
    const next = world.createCharacterController(CONTROLLER_GAP);
    next.enableSnapToGround(0.18);
    controller.current = next;
    return () => {
      controller.current = null;
      world.removeCharacterController(next);
    };
  }, [world]);

  useEffect(() => {
    interaction.request = (fromAnywhere = false) => {
      const player = body.current;
      const playerCollider = capsule.current;
      if (!player || !playerCollider || interaction.read().phase !== 'explore') return;
      if (!eligible.current && !fromAnywhere) {
        interaction.hint('Move closer to the computer and keep it in view.');
        return;
      }
      const { x: startX, y: startY, z: startZ } = player.translation();
      const start: Point = [startX, startY, startZ];
      const shape = new rapier.Capsule(CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS);
      const isClear = (waypoints: Point[]) => {
        let previous = new Vector3(startX, startY + 0.05, startZ);
        return waypoints.every(([x, , z]) => {
          const target = new Vector3(x, previous.y, z);
          const direction = target.clone().sub(previous);
          const distance = direction.length();
          const hit = distance > 0.01 && world.castShape(
            previous, { x: 0, y: 0, z: 0, w: 1 }, direction.normalize(), shape, 0, distance,
            false, undefined, undefined, playerCollider, player,
          );
          previous = target;
          return !hit;
        });
      };
      const around = loungeExits(start).map((exit) => [...exit, ...seatWaypoints(exit.at(-1)!)]);
      const route = [...seatRoutes(start), ...around].find(isClear);
      if (!route) {
        interaction.hint('The path to the chair is blocked. Approach from the front of the desk.');
        return;
      }
      path.current = route;
      alignAge.current = 0;
      settled.current = 0;
      alignLimit.current = routeLength(start, route) / STROLL_SPEED + ALIGN_GRACE;
      // Skipping the walk leaves him in the chair, so he gets up from where the walk would have ended.
      const [endX, , endZ] = route.at(-1)!;
      parked.current = [endX, startY, endZ];
      animation.current.left = endX < 0;
      interaction.advance({ type: 'start' });
    };
    return () => { interaction.request = null; };
  }, [interaction, rapier, world]);

  /** Where the monitor fills the view. */
  function atScreen({ aspect, fov }: PerspectiveCamera) {
    const fitDistance = Math.min(MONITOR_SIZE.height, MONITOR_SIZE.width / aspect) / (2 * Math.tan(fov * Math.PI / 360));
    return screenCamera.set(screen.x, screen.y, screen.z + fitDistance * 0.97);
  }

  useBeforePhysicsStep(() => {
    const player = body.current;
    const playerCollider = capsule.current;
    const motor = controller.current;
    if (!player || !playerCollider || !motor) return;
    const sequence = interaction.read();
    const pose = player.translation();

    if (sequence.phase === 'explore') {
      const position = new Vector3(pose.x, pose.y + 0.48, pose.z);
      const target = new Vector3(...anchors.PC_Interact).sub(position);
      const distance = Math.hypot(target.x, target.z);
      const rayLength = target.length();
      const visible = distance <= 1.7 && !world.castRay(
        new rapier.Ray(position, target.normalize()), rayLength - 0.05, true,
        undefined, undefined, playerCollider, player,
      );
      // Whoever just got up from the chair is still at the computer, on whichever side of it he stands.
      const inRange = canReachPC(eligible.current || hasSat.current, distance, visible);
      hasSat.current = false;
      if (eligible.current !== inRange) {
        eligible.current = inRange;
        interaction.eligibility(inRange);
      }
      const run = wantsRun(input) && !interaction.reducedMotion();
      const way = movementInput(input);
      const throttle = input.active ? turnThrottle(facing.current.yaw, way.x, way.z, 0.8) : 1;
      const delta = stepCapsule(player, playerCollider, motor, state.current, input, (run ? RUN_SPEED : WALK_SPEED) * throttle);
      const travelled = Math.hypot(delta.x, delta.z);
      stride.current = Math.min(1, travelled / STEP / WALK_SPEED);
      step.current = (step.current + travelled / STRIDE_LENGTH) % 1;
      pace.current = travelled / STEP;
      animation.current.turn = pace.current < 0.08 ? turnDirection(input) : 0;
      return;
    }

    if (eligible.current) {
      eligible.current = false;
      interaction.eligibility(false);
    }
    stride.current = 0;
    animation.current.turn = 0;
    if (sequence.phase !== 'align') {
      hasSat.current = true;
      pace.current = 0;
      state.current = createMotionState();
      if (sequence.phase === 'exit') player.setNextKinematicTranslation({ x: parked.current[0], y: pose.y, z: parked.current[2] });
      return;
    }

    alignAge.current += STEP;
    const away = ([x, , z]: Point) => Math.hypot(x - pose.x, z - pose.z);
    // Carry on to the next waypoint within the same step, or the stride would falter at every corner.
    while (path.current[0] && away(path.current[0]) < (path.current.length > 1 ? CORNER : 0.012)) path.current.shift();
    const [waypoint] = path.current;
    if (!waypoint) {
      pace.current = 0;
      settled.current += STEP;
      if (settled.current < SETTLE && !interaction.reducedMotion()) return;
      parked.current = [pose.x, pose.y, pose.z];
      animation.current.left = pose.x < 0;
      interaction.advance({ type: 'complete', ...sequence });
      return;
    }
    if (alignAge.current > alignLimit.current) {
      interaction.advance({ type: 'cancel' });
      interaction.hint('The seat could not be reached. Move and try again.');
      return;
    }
    const x = waypoint[0] - pose.x;
    const z = waypoint[2] - pose.z;
    const remaining = Math.hypot(x, z);
    if (interaction.reducedMotion()) {
      player.setNextKinematicTranslation({ x: waypoint[0], y: pose.y, z: waypoint[2] });
      path.current.shift();
      return;
    }
    // Ease off the mark, around the corner and into the last half step.
    const arriving = path.current.length === 1 ? MathUtils.clamp(remaining / 0.32, 0.3, 1) : 1;
    pace.current = damp(pace.current, WALK_SPEED * arriving * turnThrottle(facing.current.yaw, x, z, 0.45), 11, STEP);
    const scale = Math.min(1, STEP * pace.current / remaining);
    motor.computeColliderMovement(playerCollider, { x: x * scale, y: -0.008, z: z * scale });
    const moved = motor.computedMovement();
    player.setNextKinematicTranslation({ x: pose.x + moved.x, y: pose.y + moved.y, z: pose.z + moved.z });
    const travelled = Math.hypot(moved.x, moved.z);
    step.current = (step.current + travelled / STRIDE_LENGTH) % 1;
    stride.current = Math.min(1, travelled / (STEP * WALK_SPEED));
  });

  useFrame(({ camera }, frameDelta) => {
    const player = body.current;
    const avatar = visual.current;
    if (!player || !avatar?.parent || !capsule.current) return;
    const dt = Math.min(frameDelta, 0.05);
    const reduced = interaction.reducedMotion();
    // The drawn body, which glides between physics steps. The raw one jumps.
    const p = avatar.parent.position;
    if (reduced) {
      view.x = { value: p.x, speed: 0 };
      view.y = { value: p.y + 0.34, speed: 0 };
      view.z = { value: p.z, speed: 0 };
    } else {
      view.x = stepSpring(view.x, p.x, 0.16, dt);
      view.y = stepSpring(view.y, p.y + 0.34, 0.22, dt);
      view.z = stepSpring(view.z, p.z, 0.16, dt);
    }
    view.target.set(view.x.value, view.y.value, view.z.value);
    // Orbit around the same collision-tested pivot. The left shoulder opens
    // a sightline to the power button as the player approaches from the right.
    const azimuth = input.yaw - 0.49;
    view.direction.set(Math.sin(azimuth), 0.36, Math.cos(azimuth)).normalize();
    view.desiredCamera.copy(view.target).addScaledVector(view.direction, followDistance);
    view.desiredCamera.x = MathUtils.clamp(view.desiredCamera.x, panelCameraLimit, windowCameraLimit);
    view.direction.subVectors(view.desiredCamera, view.target);
    const requestedDistance = view.direction.length();
    view.direction.divideScalar(requestedDistance);
    const clearance = (turn: number) => {
      const { x, y, z } = view.direction;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const hit = world.castShape(
        view.target, { x: 0, y: 0, z: 0, w: 1 }, { x: x * c + z * s, y, z: z * c - x * s }, view.sphere,
        0, requestedDistance, true, undefined, undefined, capsule.current ?? undefined, player,
      );
      return hit ? Math.max(0.035, hit.time_of_impact - 0.03) : requestedDistance;
    };
    // The lounge ends at a wall, so there the camera slides along it as in the plaza's rooms. By the desk it never needs to.
    const aside = view.target.z > LANDING ? swingAside(clearance, view.swing) : 0;
    const eased = damp(view.swing, aside, 10, dt);
    const isHidden = clearance(eased) < Math.min(ROOMY, clearance(aside));
    view.swing = reduced || (aside && isHidden) ? aside : eased;
    const clear = clearance(view.swing);
    view.distance = reduced ? clear : stepBoom(view.distance, clear, aside ? clear : Math.min(clearance(0.25), clearance(-0.25)), dt);
    view.direction.applyAxisAngle(UP, view.swing);
    const lift = boomLift(view.distance);
    view.cameraPosition.copy(view.target).addScaledVector(view.direction, view.distance);
    view.cameraPosition.y += lift * 0.75;
    const sequence = interaction.read();
    const { phase: stage } = sequence;
    const clock = frameState.current;
    if (clock.phase !== stage) {
      clock.phase = stage;
      clock.time = 0;
      // The move to the monitor begins with boot and runs on through handoff.
      if (stage !== 'handoff') {
        cameraStart.copy(camera.position);
        lookStart.copy(currentLook);
      }
      // After a skip the camera and his body are still wherever the walk had got to.
      if (stage === 'exit') {
        cameraStart.copy(atScreen(camera as PerspectiveCamera));
        lookStart.copy(screen);
        facing.current = { yaw: 0, rate: 0 };
      }
    }
    clock.time += cinematicDelta(frameDelta);
    animation.current.stage = stage;
    animation.current.time = clock.time;
    animation.current.reduced = reduced;
    const exploring = stage === 'explore';
    // The handoff frames the monitor from the resting lens, so only free walking widens it.
    const lens = camera as PerspectiveCamera;
    view.fov = reduced ? FOV : damp(view.fov, FOV + (exploring ? runningFov(pace.current, WALK_SPEED, RUN_SPEED) : 0), 4, dt);
    if (Math.abs(lens.fov - view.fov) > 0.01) {
      lens.fov = view.fov;
      lens.updateProjectionMatrix();
    }
    // Close to the desk the monitor draws the eye. Elsewhere it follows the camera and the next step.
    const way = exploring && input.active ? movementInput(input) : { x: 0, z: 0 };
    view.glance.set(p.x - Math.sin(input.yaw) * 6 + way.x * 5, p.y + 0.65, p.z - Math.cos(input.yaw) * 6 + way.z * 5);
    if (screen.distanceTo(p) < 1.9) view.glance.copy(screen);
    animation.current.look = view.glance;
    let seating = 0;
    cameraLook.copy(view.target);
    const framing = Math.min(1, view.distance / followDistance);
    const bearing = azimuth + view.swing;
    cameraLook.x -= Math.cos(bearing) * 0.42 * framing;
    cameraLook.z += Math.sin(bearing) * 0.42 * framing;
    // With a wall close behind, look past the player instead of down at the crown of the head.
    cameraLook.x -= Math.sin(bearing) * lift * 1.8;
    cameraLook.y += lift * 0.3;
    cameraLook.z -= Math.cos(bearing) * lift * 1.8;

    if (stage === 'sit' || stage === 'boot' || stage === 'handoff' || stage === 'exit') {
      const { sit, boot, handoff, exitCamera, stand } = timing;
      if (stage === 'sit') seating = reduced ? 1 : seatProgress(clock.time, 0, sit);
      if (stage === 'boot' || stage === 'handoff') seating = 1;
      if (stage === 'exit') seating = reduced ? 0 : 1 - seatProgress(clock.time, exitCamera, exitCamera + stand);

      if (stage === 'boot' || stage === 'handoff') {
        const approach = reduced ? 1 : MathUtils.smoothstep(clock.time + (stage === 'handoff' ? boot : 0), 0, boot + handoff);
        view.cameraPosition.lerpVectors(cameraStart, atScreen(camera as PerspectiveCamera), approach);
        cameraLook.lerpVectors(lookStart, screen, approach);
      }

      if (stage === 'exit') {
        const returning = reduced ? 1 : MathUtils.smoothstep(clock.time, 0, exitCamera);
        view.cameraPosition.lerpVectors(cameraStart, view.cameraPosition, returning);
        cameraLook.lerpVectors(lookStart, cameraLook, returning);
      }

      const duration = { sit, boot, handoff, exit: exitCamera + stand }[stage];
      if (reduced || clock.time >= duration) interaction.advance({ type: 'complete', ...sequence });
    }

    camera.position.copy(view.cameraPosition);
    camera.lookAt(cameraLook);
    currentLook.copy(cameraLook);

    const seated = seating > 0;
    const reach = stage === 'boot' && !reduced ? Math.sin(Math.min(1, clock.time / timing.boot) * Math.PI) : 0;
    const seatHeight = avatarSeatOffset(seating, anchors.Seat_Root[1]);
    offset.set(
      seated ? MathUtils.lerp(parked.current[0], anchors.Seat_Root[0], seating) - p.x + reach * 0.12 : 0,
      -CAPSULE_CENTER - CONTROLLER_GAP + seatHeight,
      seated ? MathUtils.lerp(parked.current[2], anchors.Seat_Root[2], seating) - p.z - reach * 0.13 : 0,
    );
    // Cancelling part-way leaves the chair over a few frames instead of in one.
    if (exploring && !reduced) avatar.position.lerp(offset, 1 - Math.exp(-14 * dt));
    else avatar.position.copy(offset);

    // Turning keeps pace with the physics on slow frames, since it governs the walking speed.
    const turnDelta = Math.min(frameDelta, 0.5);
    const { turn } = animation.current;
    if (stage === 'align') {
      const [waypoint] = path.current;
      const heading = waypoint && !reduced ? headingOf(waypoint[0] - p.x, waypoint[2] - p.z) : 0;
      const near = waypoint && Math.hypot(waypoint[0] - p.x, waypoint[2] - p.z) < 0.12;
      facing.current = stepFacing(facing.current, near ? facing.current.yaw : heading, pace.current, turnDelta);
    } else if (turn) facing.current = { yaw: facing.current.yaw + turn * 1.45 * turnDelta, rate: turn * 1.45 };
    else if (exploring) {
      const { vx, vz } = state.current;
      facing.current = stepFacing(facing.current, facingGoal(facing.current.yaw, vx, vz, way.x, way.z), pace.current, turnDelta);
    } else facing.current = stepFacing(facing.current, 0, 0, turnDelta);
    if (reduced && !exploring) facing.current = { yaw: 0, rate: 0 };
    avatar.rotation.y = facing.current.yaw;
    const swing = Math.cos(step.current * Math.PI * 2) * 0.39 * stride.current;
    if (leftLeg.current && rightLeg.current && leftArm.current && rightArm.current && leftShin.current && rightShin.current) {
      leftLeg.current.rotation.x = swing + seating * 1.52;
      rightLeg.current.rotation.x = -swing + seating * 1.52;
      leftShin.current.rotation.x = rightShin.current.rotation.x = -seating * 1.52;
      leftArm.current.rotation.x = -swing * 0.68;
      if (reach > 0.01) {
        armGoal.set(...anchors.Power_Button);
        avatar.worldToLocal(armGoal);
        armGoal.sub(rightArm.current.position).normalize().lerp(armDown, 1 - reach).normalize();
        rightArm.current.quaternion.setFromUnitVectors(armDown, armGoal);
      } else {
        rightArm.current.rotation.set(swing * 0.68, 0, 0);
      }
    }
  }, AVATAR_FRAME.body);

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawnX, spawnY + CAPSULE_CENTER + 0.02, spawnZ]}>
      <CapsuleCollider ref={capsule} args={[CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS]} />
      <group ref={visual} position={[0, -CAPSULE_CENTER, 0]}>
        <FootShadow />
        <StudioAsset fallback={(
          <>
            <mesh position={[0, 1.19, 0]}><boxGeometry args={[0.42, 0.53, 0.25]} /><meshStandardMaterial color="#697d7d" /></mesh>
            <mesh position={[0, 1.59, 0]}><sphereGeometry args={[0.155, 16, 10]} /><meshStandardMaterial color="#b3a295" /></mesh>
            <group ref={leftLeg} position={[-0.11, 0.95, 0]}>
              <Limb size={[0.17, 0.43, 0.17]} color="#353944" />
              <group ref={leftShin} position={[0, -0.43, 0]}><Limb size={[0.15, 0.43, 0.15]} color="#353944" /></group>
            </group>
            <group ref={rightLeg} position={[0.11, 0.95, 0]}>
              <Limb size={[0.17, 0.43, 0.17]} color="#353944" />
              <group ref={rightShin} position={[0, -0.43, 0]}><Limb size={[0.15, 0.43, 0.15]} color="#353944" /></group>
            </group>
            <group ref={leftArm} position={[-0.28, 1.43, 0]}><Limb size={[0.13, 0.56, 0.16]} color="#697d7d" /></group>
            <group ref={rightArm} position={[0.28, 1.43, 0]}><Limb size={[0.13, 0.56, 0.16]} color="#697d7d" /></group>
          </>
        )} onFailure={onArtFailure}>
          <AnimatedAvatar pose={animation.current} />
        </StudioAsset>
      </group>
    </RigidBody>
  );
}

function Limb({ size, color }: { size: [number, number, number]; color: string }) {
  return (
    <mesh position={[0, -size[1] / 2, 0]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.86} />
    </mesh>
  );
}

function CanvasStatus({ onFailure }: { onFailure: () => void }) {
  const element = useThree(({ gl }) => gl.domElement);
  useEffect(() => {
    element.addEventListener('webglcontextlost', onFailure);
    return () => element.removeEventListener('webglcontextlost', onFailure);
  }, [element, onFailure]);
  return null;
}

const aboveMonitor = new Vector3(0, 1.38, -1.53);
const onScreen = new Vector3();

/** Keeps the sign for the computer above the monitor, wherever the camera goes. */
function ComputerSign({ sign }: { sign: RefObject<HTMLElement | null> }) {
  useFrame(({ camera, size }) => {
    if (!sign.current) return;
    onScreen.copy(aboveMonitor).project(camera);
    sign.current.style.translate = `${((onScreen.x + 1) * size.width / 2).toFixed(1)}px ${((1 - onScreen.y) * size.height / 2).toFixed(1)}px`;
    sign.current.style.visibility = onScreen.z < 1 && Math.abs(onScreen.x) < 0.95 && Math.abs(onScreen.y) < 0.9 ? 'visible' : 'hidden';
  }, AVATAR_FRAME.pose);
  return null;
}

export default function StudioCanvas({
  input, interaction, climate, paused, quality, adaptive, reportQuality, onReady, onFailure, onPropFailure, computerSign,
}: {
  input: Input;
  /** The hour outside the window. */
  climate: Climate;
  interaction: Interaction;
  paused: boolean;
  quality: Quality;
  adaptive: boolean;
  reportQuality: (p90: number) => void;
  onReady: () => void;
  onFailure: () => void;
  onPropFailure: () => void;
  computerSign: RefObject<HTMLElement | null>;
}) {
  const high = quality === 'high';
  const isLate = usePatience();
  const daylight = useMemo(() => daylightOf(climate), [climate]);
  // The canvas starts its physics first, so ask for the room now.
  useEffect(() => { void preloadRoom('studio', high); }, [high]);
  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'} dpr={high ? [1, 1.5] : 1} shadows={high ? 'percentage' : false}
      camera={{ near: 0.025, far: 60, fov: FOV, position: [0, 2.5, 4.7] }} gl={{ toneMapping: Grade, toneMappingExposure: 1.45 }}
    >
      <color attach="background" args={['#1b1d26']} />
      <Effects enabled={high} look={STUDIO_LOOK} />
      <Ears place="studio" paused={paused} />
      <StudioQuality active={adaptive && !paused} high={high} report={reportQuality} />
      <Suspense fallback={null}>
        <Physics timeStep={STEP} colliders={false} updatePriority={AVATAR_FRAME.physics}>
          <DaylightContext value={daylight}><Room interaction={interaction} high={high} onPropFailure={onPropFailure} /></DaylightContext>
          <Avatar input={input} interaction={interaction} onArtFailure={onPropFailure} />
          <StudioArrival high={high} />
          <ComputerSign sign={computerSign} />
          {!isLate && <HoldScene><AvatarArrival /></HoldScene>}
          <CanvasStatus onFailure={onFailure} />
          <WhenShown onShown={onReady} />
        </Physics>
      </Suspense>
    </Canvas>
  );
}
