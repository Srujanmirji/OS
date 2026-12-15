import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  CapsuleCollider, CuboidCollider, interactionGroups, Physics, RigidBody, useBeforePhysicsStep, useRapier,
} from '@react-three/rapier';
import type { RapierCollider, RapierRigidBody } from '@react-three/rapier';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { MathUtils, Vector3 } from 'three';
import type { Group } from 'three';
import { createMotionState, stepCapsule } from '../character/movement';
import type { Input } from '../character/movement';
import { anchors, blocks, CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, colliders, STEP } from './room';

const colors = { floor: '#504840', wall: '#383738', wood: '#976745', equipment: '#24252a' };
const frontCameraGroups = interactionGroups(0, [0]);

function Room() {
  return (
    <>
      {blocks.map(({ name, material, position, size }) => material && (
        <mesh key={name} name={name} position={position}>
          <boxGeometry args={size} />
          <meshStandardMaterial color={colors[material]} roughness={0.88} />
        </mesh>
      ))}
      <RigidBody type="fixed" colliders={false}>
        {colliders.map(({ name, position, size: [x, y, z] }) => (
          <CuboidCollider
            key={name} args={[x / 2, y / 2, z / 2]} position={position}
            collisionGroups={name === 'Front boundary' ? interactionGroups(1, [0]) : undefined}
          />
        ))}
      </RigidBody>
      {Object.entries(anchors).map(([name, position]) => name === 'Monitor_Surface' ? (
        <mesh key={name} name={name} position={position}>
          <planeGeometry args={[0.68, 0.38]} />
          <meshStandardMaterial color="#263036" roughness={0.7} />
        </mesh>
      ) : <group key={name} name={name} position={position} />)}
    </>
  );
}

function Avatar({ input }: { input: Input }) {
  const body = useRef<RapierRigidBody>(null);
  const capsule = useRef<RapierCollider>(null);
  const visual = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const leftArm = useRef<Group>(null);
  const rightArm = useRef<Group>(null);
  const phase = useRef(0);
  const stride = useRef(0);
  const facing = useRef(0);
  const [spawnX, spawnY, spawnZ] = anchors.Spawn_Player;
  const state = useRef(createMotionState());
  const { world, rapier } = useRapier();
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const view = useMemo(() => ({
    target: new Vector3(0, 1.12, 2),
    desiredTarget: new Vector3(),
    direction: new Vector3(),
    cameraPosition: new Vector3(),
    sphere: new rapier.Ball(0.17),
    distance: 3.04,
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

  useBeforePhysicsStep(() => {
    if (!body.current || !capsule.current || !controller.current) return;
    const delta = stepCapsule(body.current, capsule.current, controller.current, state.current, input);
    const speed = Math.hypot(delta.x, delta.z) / STEP;
    stride.current = Math.min(1, speed / 1.7);
    if (speed > 0.08) facing.current = Math.atan2(-delta.x, -delta.z);
  });

  useFrame(({ camera }, frameDelta) => {
    const player = body.current;
    const avatar = visual.current;
    if (!player || !avatar || !capsule.current) return;
    const dt = Math.min(frameDelta, 0.05);
    const p = player.translation();
    view.desiredTarget.set(p.x, p.y + 0.34, p.z);
    view.target.lerp(view.desiredTarget, 1 - Math.exp(-12 * dt));
    view.direction.set(Math.sin(input.yaw) * 2.72, 1.36, Math.cos(input.yaw) * 2.72).normalize();
    const hit = world.castShape(
      view.target, { x: 0, y: 0, z: 0, w: 1 }, view.direction, view.sphere,
      0, 3.04, true, undefined, frontCameraGroups, capsule.current, player,
    );
    const clearDistance = hit ? Math.max(0.035, hit.time_of_impact - 0.03) : 3.04;
    view.distance = Math.min(clearDistance, MathUtils.damp(view.distance, clearDistance, 10, dt));
    view.cameraPosition.copy(view.target).addScaledVector(view.direction, view.distance);
    camera.position.copy(view.cameraPosition);
    camera.lookAt(view.target);

    const angle = MathUtils.euclideanModulo(facing.current - avatar.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    avatar.rotation.y += angle * (1 - Math.exp(-14 * dt));
    phase.current += dt * 9;
    const swing = Math.sin(phase.current) * 0.58 * stride.current;
    if (leftLeg.current && rightLeg.current && leftArm.current && rightArm.current) {
      leftLeg.current.rotation.x = swing;
      rightLeg.current.rotation.x = -swing;
      leftArm.current.rotation.x = -swing * 0.68;
      rightArm.current.rotation.x = swing * 0.68;
    }
  });

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[spawnX, spawnY + CAPSULE_CENTER + 0.02, spawnZ]}>
      <CapsuleCollider ref={capsule} args={[CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS]} />
      <group ref={visual} position={[0, -CAPSULE_CENTER, 0]}>
        <mesh position={[0, 1.19, 0]}><boxGeometry args={[0.42, 0.53, 0.25]} /><meshStandardMaterial color="#697d7d" /></mesh>
        <mesh position={[0, 1.59, 0]}><sphereGeometry args={[0.155, 16, 10]} /><meshStandardMaterial color="#b3a295" /></mesh>
        <group ref={leftLeg} position={[-0.11, 0.95, 0]}><Limb size={[0.17, 0.86, 0.17]} color="#353944" /></group>
        <group ref={rightLeg} position={[0.11, 0.95, 0]}><Limb size={[0.17, 0.86, 0.17]} color="#353944" /></group>
        <group ref={leftArm} position={[-0.28, 1.43, 0]}><Limb size={[0.13, 0.56, 0.16]} color="#697d7d" /></group>
        <group ref={rightArm} position={[0.28, 1.43, 0]}><Limb size={[0.13, 0.56, 0.16]} color="#697d7d" /></group>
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

export default function StudioCanvas({ input, onReady, onFailure }: {
  input: Input;
  onReady: () => void;
  onFailure: () => void;
}) {
  return (
    <Canvas dpr={[1, 1.5]} camera={{ near: 0.025, far: 30, fov: 53, position: [0, 2.5, 4.7] }}>
      <color attach="background" args={['#161719']} />
      <hemisphereLight args={['#dfe7ef', '#827366', 2]} />
      <directionalLight position={[1.9, 3.4, 1.8]} color="#ffe0b8" intensity={2} />
      <Suspense fallback={null}>
        <Physics timeStep={STEP} colliders={false}>
          <Room />
          <Avatar input={input} />
          <CanvasStatus onReady={onReady} onFailure={onFailure} />
        </Physics>
      </Suspense>
    </Canvas>
  );
}
