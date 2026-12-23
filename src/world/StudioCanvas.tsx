import { FootShadow } from './StudioFloor';
import { StudioReflections } from './StudioReflections';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider, CuboidCollider, interactionGroups, Physics, RigidBody, useBeforePhysicsStep, useRapier,
} from '@react-three/rapier';
import type { RapierCollider, RapierRigidBody } from '@react-three/rapier';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { MathUtils, Vector3 } from 'three';
import type { Group, MeshStandardMaterial, PerspectiveCamera, PointLight } from 'three';
import type { Advance, Sequence } from '../interactions/sequence';
import { canReachPC, cinematicDelta, timing } from '../interactions/sequence';
import { routeLength, seatRoutes } from '../interactions/seat';
import { createMotionState, RUN_SPEED, stepCapsule, turnDirection, wantsRun, WALK_SPEED } from '../character/movement';
import type { Input } from '../character/movement';
import { anchors, blocks, MONITOR_SIZE, CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, colliders, STEP } from './room';
import type { Point } from './room';
import { makeMonitor } from './monitor';
import { StudioProps } from './StudioProps';
import { StudioAsset } from './StudioAsset';
import { StudioQuality } from './StudioQuality';
import type { Quality } from '../preferences/quality';
import { BlenderRoom } from './BlenderRoom';
import { AnimatedAvatar } from './AnimatedAvatar';
import type { AvatarSample } from './AnimatedAvatar';
import { avatarSeatOffset, RUN_STRIDE, STRIDE_LENGTH, TURN_ANGLE } from './avatar-fit';

const colors = { floor: '#504840', wall: '#383738', wood: '#976745', equipment: '#24252a' };
const frontCameraGroups = interactionGroups(0, [0]);
const followDistance = 3.04;
// Leave space for the recessed window trim and the avatar when the camera
// swings toward the right wall.
const windowCameraLimit = 2.15;
// Seconds allowed beyond the time the walk to the chair should take.
const ALIGN_GRACE = 2;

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

function Room({ interaction, onPropFailure }: { interaction: Interaction; onPropFailure: () => void }) {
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
      const level = painting === 'boot' ? 0.77 : painting === 'plaza' ? 1.16 : 0;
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
  const renderBlock = ({ name, material, position, size }: (typeof blocks)[number]) => material && (
    <mesh key={name} name={name} position={position} {...(name === 'PC case' ? pcEvents : {})}>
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
      <StudioAsset fallback={blocks.filter(({ reviewProp }) => !reviewProp).map(renderBlock)} onFailure={onPropFailure}>
        <BlenderRoom />
      </StudioAsset>
      <StudioProps interaction={interaction} fallback={blocks.filter(({ reviewProp }) => reviewProp).map(renderBlock)} onFailure={onPropFailure} />
      <RigidBody type="fixed" colliders={false}>
        {colliders.map(({ name, position, size: [x, y, z] }) => (
          <CuboidCollider
            key={name} args={[x / 2, y / 2, z / 2]} position={position}
            collisionGroups={name === 'Front boundary' ? interactionGroups(1, [0]) : undefined}
          />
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
  const parked = useRef<Point>([0, 0, 0]);
  const frameState = useRef({ phase: 'loading', time: 0 });
  const cameraStart = useMemo(() => new Vector3(), []);
  const lookStart = useMemo(() => new Vector3(), []);
  const currentLook = useMemo(() => new Vector3(), []);
  const cameraLook = useMemo(() => new Vector3(), []);
  const screen = useMemo(() => new Vector3(...anchors.Monitor_Surface), []);
  const screenCamera = useMemo(() => new Vector3(), []);
  const armGoal = useMemo(() => new Vector3(), []);
  const armDown = useMemo(() => new Vector3(0, -1, 0), []);
  const stride = useRef(0);
  const facing = useRef(0);
  const [spawnX, spawnY, spawnZ] = anchors.Spawn_Player;
  const state = useRef(createMotionState());
  const animation = useRef<AvatarSample>({ stage: 'loading', time: 0, gaitPhase: 0, walking: false, running: false, turn: 0, turnProgress: 0, reduced: false });
  const { world, rapier } = useRapier();
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const view = useMemo(() => ({
    target: new Vector3(0, 1.12, 2),
    desiredTarget: new Vector3(),
    desiredCamera: new Vector3(),
    direction: new Vector3(),
    cameraPosition: new Vector3(),
    sphere: new rapier.Ball(0.17),
    distance: followDistance,
  }), [rapier]);

  useEffect(() => {
    const next = world.createCharacterController(0.018);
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
      const route = seatRoutes(start).find(isClear);
      if (!route) {
        interaction.hint('The path to the chair is blocked. Approach from the front of the desk.');
        return;
      }
      path.current = route;
      alignAge.current = 0;
      alignLimit.current = routeLength(start, route) / WALK_SPEED + ALIGN_GRACE;
      interaction.advance({ type: 'start' });
    };
    return () => { interaction.request = null; };
  }, [interaction, rapier, world]);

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
      const inRange = canReachPC(eligible.current, distance, visible);
      if (eligible.current !== inRange) {
        eligible.current = inRange;
        interaction.eligibility(inRange);
      }
      const prior = animation.current;
      const run = wantsRun(input) && !interaction.reducedMotion();
      const delta = stepCapsule(player, playerCollider, motor, state.current, input, run ? RUN_SPEED : WALK_SPEED);
      const travelled = Math.hypot(delta.x, delta.z);
      const speed = travelled / STEP;
      prior.running = run && speed > WALK_SPEED + 0.12;
      prior.gaitPhase = (prior.gaitPhase + travelled / (prior.running ? RUN_STRIDE : STRIDE_LENGTH)) % 1;
      stride.current = Math.min(1, speed / WALK_SPEED);
      const turn = speed < 0.08 ? turnDirection(input) : 0;
      if (turn !== prior.turn) prior.turnProgress = 0;
      prior.turn = turn;
      if (turn) {
        const radians = 1.45 * STEP;
        facing.current += turn * radians;
        prior.turnProgress = (prior.turnProgress + radians / TURN_ANGLE) % 1;
      } else if (speed > 0.08) {
        facing.current = Math.atan2(-delta.x, -delta.z);
      }
      return;
    }

    if (eligible.current) {
      eligible.current = false;
      interaction.eligibility(false);
    }
    stride.current = 0;
    animation.current.running = false;
    animation.current.turn = 0;
    if (sequence.phase !== 'align') return;

    alignAge.current += STEP;
    const waypoint = path.current[0];
    if (!waypoint) {
      parked.current = [pose.x, pose.y, pose.z];
      animation.current.left = pose.x < 0;
      facing.current = 0;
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
    if (remaining < 0.026) {
      path.current.shift();
      return;
    }
    if (interaction.reducedMotion()) {
      player.setNextKinematicTranslation({ x: waypoint[0], y: pose.y, z: waypoint[2] });
      path.current.shift();
      return;
    }
    const scale = Math.min(1, STEP * WALK_SPEED / remaining);
    motor.computeColliderMovement(playerCollider, { x: x * scale, y: -0.008, z: z * scale });
    const offset = motor.computedMovement();
    player.setNextKinematicTranslation({ x: pose.x + offset.x, y: pose.y + offset.y, z: pose.z + offset.z });
    const travelled = Math.hypot(offset.x, offset.z);
    animation.current.gaitPhase = (animation.current.gaitPhase + travelled / STRIDE_LENGTH) % 1;
    stride.current = Math.min(1, travelled / (STEP * WALK_SPEED));
    facing.current = Math.atan2(-x, -z);
  });

  useFrame(({ camera }, frameDelta) => {
    const player = body.current;
    const avatar = visual.current;
    if (!player || !avatar || !capsule.current) return;
    const dt = Math.min(frameDelta, 0.05);
    const p = player.translation();
    view.desiredTarget.set(p.x, p.y + 0.34, p.z);
    view.target.lerp(view.desiredTarget, 1 - Math.exp(-12 * dt));
    // Orbit around the same collision-tested pivot. The left shoulder opens
    // a sightline to the power button as the player approaches from the right.
    const azimuth = input.yaw - 0.49;
    view.direction.set(Math.sin(azimuth), 0.36, Math.cos(azimuth)).normalize();
    view.desiredCamera.copy(view.target).addScaledVector(view.direction, followDistance);
    view.desiredCamera.x = Math.min(view.desiredCamera.x, windowCameraLimit);
    view.direction.subVectors(view.desiredCamera, view.target);
    const requestedDistance = view.direction.length();
    view.direction.divideScalar(requestedDistance);
    const hit = world.castShape(
      view.target, { x: 0, y: 0, z: 0, w: 1 }, view.direction, view.sphere,
      0, requestedDistance, true, undefined, frontCameraGroups, capsule.current, player,
    );
    const clearDistance = hit ? Math.max(0.035, hit.time_of_impact - 0.03) : requestedDistance;
    view.distance = Math.min(clearDistance, MathUtils.damp(view.distance, clearDistance, 10, dt));
    view.cameraPosition.copy(view.target).addScaledVector(view.direction, view.distance);
    const sequence = interaction.read();
    const { phase: stage } = sequence;
    const clock = frameState.current;
    if (clock.phase !== stage) {
      clock.phase = stage;
      clock.time = 0;
      cameraStart.copy(camera.position);
      lookStart.copy(currentLook);
    }
    const reduced = interaction.reducedMotion();
    clock.time += cinematicDelta(frameDelta);
    animation.current.stage = stage;
    animation.current.time = clock.time;
    animation.current.walking = stride.current > 0.056;
    animation.current.reduced = reduced;
    let seating = 0;
    cameraLook.copy(view.target);
    const framing = Math.min(1, view.distance / followDistance);
    cameraLook.x -= Math.cos(azimuth) * 0.42 * framing;
    cameraLook.z += Math.sin(azimuth) * 0.42 * framing;

    if (stage === 'sit' || stage === 'boot' || stage === 'handoff' || stage === 'exit') {
      const { sit, boot, handoff, exitCamera, stand } = timing;
      if (stage === 'sit') seating = reduced ? 1 : MathUtils.smoothstep(clock.time, 0, sit);
      if (stage === 'boot' || stage === 'handoff') seating = 1;
      if (stage === 'exit') seating = reduced ? 0 : 1 - MathUtils.smoothstep(clock.time, exitCamera, exitCamera + stand);

      if (stage === 'handoff') {
        const perspective = camera as PerspectiveCamera;
        const fitDistance = Math.min(MONITOR_SIZE.height, MONITOR_SIZE.width / perspective.aspect) / (2 * Math.tan(perspective.fov * Math.PI / 360));
        const approach = reduced ? 1 : MathUtils.smoothstep(clock.time, 0, handoff);
        screenCamera.set(screen.x, screen.y, screen.z + fitDistance * 0.97);
        view.cameraPosition.lerpVectors(cameraStart, screenCamera, approach);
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
    avatar.position.set(
      seated ? MathUtils.lerp(parked.current[0], anchors.Seat_Root[0], seating) - p.x + reach * 0.12 : 0,
      -CAPSULE_CENTER + seatHeight,
      seated ? MathUtils.lerp(parked.current[2], anchors.Seat_Root[2], seating) - p.z - reach * 0.13 : 0,
    );
    const angle = MathUtils.euclideanModulo(facing.current - avatar.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    if (animation.current.turn) avatar.rotation.y = facing.current;
    else avatar.rotation.y += angle * (1 - Math.exp(-14 * dt));
    const swing = Math.cos(animation.current.gaitPhase * Math.PI * 2) * 0.39 * stride.current;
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
  });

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

function CanvasStatus({ onReady, onFailure }: { onReady: () => void; onFailure: () => void }) {
  const element = useThree(({ gl }) => gl.domElement);
  useEffect(() => {
    onReady();
    element.addEventListener('webglcontextlost', onFailure);
    return () => element.removeEventListener('webglcontextlost', onFailure);
  }, [element, onReady, onFailure]);
  return null;
}

export default function StudioCanvas({
  input, interaction, paused, quality, adaptive, reportQuality, onReady, onFailure, onPropFailure,
}: {
  input: Input;
  interaction: Interaction;
  paused: boolean;
  quality: Quality;
  adaptive: boolean;
  reportQuality: (p90: number) => void;
  onReady: () => void;
  onFailure: () => void;
  onPropFailure: () => void;
}) {
  const high = quality === 'high';
  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'} dpr={high ? [1, 2] : 1} shadows={high ? 'percentage' : false}
      camera={{ near: 0.025, far: 30, fov: 53, position: [0, 2.5, 4.7] }} gl={{ toneMappingExposure: 1.4 }}
    >
      <color attach="background" args={['#1b1d26']} />
      <hemisphereLight args={['#cee0f4', '#a79181', 1.9]} />
      <pointLight position={[-0.53, 1.27, -1.64]} color="#ffc17d" intensity={2.15} distance={3.15} />
      {[-0.84, 0.84].map((x) => (
        <pointLight key={x} position={[x, 2.59, -1.97]} color="#ffc08b" intensity={0.91} distance={3.4} />
      ))}
      <pointLight position={[0, 1.04, -1.85]} color="#ffd09b" intensity={0.34} distance={1.72} />
      <directionalLight
        position={[3, 2.43, 0.36]} color="#c4daff" intensity={1.52}
        castShadow={high} shadow-mapSize={[1024, 1024]} shadow-normalBias={0.015} shadow-radius={3}
        shadow-camera-near={0.3} shadow-camera-far={10}
        shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4}
      />
      <StudioReflections enabled={high} />
      <StudioQuality active={adaptive && !paused} report={reportQuality} />
      <Suspense fallback={null}>
        <Physics timeStep={STEP} colliders={false}>
          <Room interaction={interaction} onPropFailure={onPropFailure} />
          <Avatar input={input} interaction={interaction} onArtFailure={onPropFailure} />
          <CanvasStatus onReady={onReady} onFailure={onFailure} />
        </Physics>
      </Suspense>
    </Canvas>
  );
}
