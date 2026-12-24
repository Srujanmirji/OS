import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { CapsuleCollider, CuboidCollider, Physics, RigidBody, useBeforePhysicsStep, useRapier } from '@react-three/rapier';
import type { RapierCollider, RapierRigidBody } from '@react-three/rapier';
import { Suspense, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Box3, CanvasTexture, Raycaster, TextureLoader, Vector2, Vector3 } from 'three';
import type { Group, PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import campusUrl from '../../art/exports/universe/campus-v2.glb?url';
import colliderBoxes from '../../art/exports/universe/campus-colliders.json';
import { boomLift, ROOMY, runningFov, stepBoom, stepRecentre, swingAside } from '../character/followCamera';
import {
  damp, facingGoal, INDOOR_WEIGHT, mix, PLAZA_SPEED, PLAZA_WEIGHT, runShare, STROLL_SPEED, stepFacing, stepSpring, stepStriding, turnThrottle, isNewCommand,
} from '../character/locomotion';
import { createMotionState, movementInput, stepCapsule } from '../character/movement';
import type { Input } from '../character/movement';
import { AnimatedAvatar, createAvatarSample } from '../world/AnimatedAvatar';
import { StudioAsset } from '../world/StudioAsset';
import { Effects, PLAZA_LOOK, ROOM_LOOK } from '../world/Effects';
import { Grade } from '../world/grade';
import { StudioQuality } from '../world/StudioQuality';
import type { Quality } from '../preferences/quality';
import { AVATAR_FRAME } from '../world/avatar-fit';
import { CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, STEP } from '../world/room';
import type { Point } from '../world/room';
import { buildingById, buildings, doorstep, lamps, nearestDoor, planting } from './buildings';
import type { Building, BuildingId, UniverseLink } from './buildings';
import { breeze, campusMapUrls, applyFinishes } from './campusTextures';
import { wetStone } from './campusMaterials';
import { Dusk, WetStoneMirror } from './Dusk';
import { arrivalPoint, interiors, Room, ROOM_FLOOR, RoomFloor, spotAt } from './interiors';
import { PlazaLife } from './PlazaLife';
import { makeSign } from './sign';

const WORLD_EDGE = 40;
const CAMERA_DISTANCE = 4.9;
const CAMERA_SHOULDER = 0.62;
// Portrait screens stand far enough back to fit a whole sign, and look lower, lifting the avatar above the controls.
const PORTRAIT_DISTANCE = 7.1;
const PORTRAIT_AIM_DROP = 0.6;
const ROOM_CAMERA_DISTANCE = 3.4;
const ROOM_AIM_DROP = 0.42;
// Keeps the feet above the plaza map.
const AIM_DROP = 0.18;
const FOV = 52;
const UP = new Vector3(0, 1, 0);
/** The controller keeps the body about this far off its colliders. */
const CONTROLLER_GAP = 0.02;
const plumb = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 1);

/** Height of the drawn ground here. The collider is one flat sheet, but the slabs stand over it and the asphalt lies below. */
function groundAt(x: number, z: number) {
  plumb.ray.origin.set(x, 0.5, z);
  return plumb.intersectObjects(wetStone.ground, false)[0]?.point.y ?? 0;
}
// The drawn body never trails the physics by more than a step, which is well under this.
const TELEPORT_GAP = 0.25;
const CAMERA_RADIUS = 0.2;
// Lamp posts and saplings are too thin to pull the camera in for.
const SLIM = 0.2;
const GLANCE_RANGE = 7;
// A wall stops the camera backing off indoors, so tall screens widen the lens instead.
const PORTRAIT_ROOM_FOV = 70;
const SPAWN: Point = [0, 0, 4];
const SIGNPOST: Point = [-6.9, 0, -3.6];
// The camera's sphere cast starts 1.45 m up. Boxes that end below it stop the visitor but never jerk the view in.
const SLIM_HALF_HEIGHT = 0.6;
/** Planters, benches, bollards, bins, trees, shrubs, the signpost and the bike rack, written by the campus build. */
const obstacles = colliderBoxes as unknown as { position: Point; half: Point; yaw: number }[];
// Finger plates on the post, in the order of the buildings. The lowest hangs above the follow camera.
const BOARD_HEIGHTS = [3.93, 3.52, 3.11, 2.7];
const palette = { ground: '#323f35', plaza: '#4a4740', path: '#3f3c38', door: '#ff6a00', glass: '#ffd29a' };

function Roof({ building }: { building: Building }) {
  const [width, height, depth] = building.size;
  switch (building.id) {
    case 'institute':
      return (
        <>
          <mesh position={[0, height + 1.2, 0]} rotation={[0, 0, Math.PI / 2]} scale={[1, 1, 1.9]}>
            <cylinderGeometry args={[1.4, 1.4, width + 0.6, 3]} />
            <meshStandardMaterial color="#5b4636" roughness={0.9} />
          </mesh>
          {[-5.6, -3.6, 3.6, 5.6].map((x) => (
            <mesh key={x} position={[x, height / 2, depth / 2 + 0.9]}>
              <cylinderGeometry args={[0.28, 0.32, height, 12]} />
              <meshStandardMaterial color="#cbbba6" roughness={0.8} />
            </mesh>
          ))}
        </>
      );
    case 'company':
      return (
        <mesh position={[0, height + 0.6, 0]}>
          <boxGeometry args={[width * 0.6, 1.2, depth * 0.6]} />
          <meshStandardMaterial color="#3d4651" roughness={0.7} />
        </mesh>
      );
    case 'workshop':
      return (
        <mesh position={[0, height, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[width / 2, width / 2, depth, 24, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#4c4134" roughness={0.85} side={2} />
        </mesh>
      );
    case 'contact':
      return (
        <>
          <mesh position={[width / 4, height + 2.2, 0]}>
            <cylinderGeometry args={[0.08, 0.12, 4.4, 8]} />
            <meshStandardMaterial color="#9aa3a0" />
          </mesh>
          <mesh position={[width / 4, height + 4.5, 0]}>
            <sphereGeometry args={[0.28, 16, 10]} />
            <meshBasicMaterial color={palette.door} toneMapped={false} />
          </mesh>
        </>
      );
  }
}

function Windows({ building }: { building: Building }) {
  const [width, height, depth] = building.size;
  const rows = Math.max(1, Math.floor((height - 3) / 2.4));
  const columns = Math.max(2, Math.floor(width / 2.6));
  const panes: Point[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = (column - (columns - 1) / 2) * (width / columns);
      if (row === 0 && Math.abs(x) < 1.6) continue;
      panes.push([x, 3.4 + row * 2.4, depth / 2 + 0.02]);
    }
  }
  return panes.map((position) => (
    <mesh key={position.join()} position={position}>
      <planeGeometry args={[1.1, 1.2]} />
      <meshBasicMaterial color={palette.glass} toneMapped={false} />
    </mesh>
  ));
}

function BuildingCollider({ building }: { building: Building }) {
  const [width, height, depth] = building.size;
  return (
    <RigidBody type="fixed" colliders={false} position={building.position} rotation={[0, building.facing, 0]}>
      <CuboidCollider args={[width / 2, height / 2, depth / 2]} position={[0, height / 2, 0]} />
    </RigidBody>
  );
}

function BuildingSign({ building }: { building: Building }) {
  const sign = useMemo(() => makeSign(building.title, building.label), [building]);
  useEffect(() => () => sign.dispose(), [sign]);
  return (
    <group position={building.position} rotation={[0, building.facing, 0]}>
      <mesh position={[0, 3.39, building.size[2] / 2 + 0.37]}>
        <planeGeometry args={[3.2, 1]} />
        <meshBasicMaterial map={sign} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
}

function GreyboxBuilding({ building }: { building: Building }) {
  const [, height, depth] = building.size;
  return (
    <group name={building.title} position={building.position} rotation={[0, building.facing, 0]}>
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={building.size} />
        <meshStandardMaterial color={building.color} roughness={0.92} />
      </mesh>
      <Roof building={building} />
      <Windows building={building} />
      <mesh position={[0, 1.3, depth / 2 + 0.03]}>
        <planeGeometry args={[2, 2.6]} />
        <meshStandardMaterial color="#141416" emissive={palette.door} emissiveIntensity={0.35} />
      </mesh>
    </group>
  );
}

const readMeshopt = (loader: GLTFLoader) => { loader.setMeshoptDecoder(MeshoptDecoder); };

/** Starts the campus download, or does nothing if it has begun already. */
export function preloadCampus(high: boolean) {
  useLoader.preload(GLTFLoader, campusUrl, readMeshopt);
  useLoader.preload(TextureLoader, campusMapUrls(high));
}

function CampusArt({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  // A new quality loads behind the current one, so the campus never drops back to its greybox.
  const tier = useDeferredValue(high);
  const urls = useMemo(() => campusMapUrls(tier), [tier]);
  preloadCampus(tier);
  const { scene } = useLoader(GLTFLoader, campusUrl, readMeshopt);
  const maps = useLoader(TextureLoader, urls);
  const anisotropy = useThree(({ gl }) => gl.capabilities.getMaxAnisotropy());
  useLayoutEffect(() => applyFinishes(scene, maps, tier, anisotropy), [scene, maps, tier, anisotropy]);
  useFrame((_, delta) => {
    if (!reducedMotion()) breeze.value += Math.min(delta, 0.05);
  });
  return <primitive object={scene} />;
}

function GreyboxCampus() {
  return (
    <>
      <GreyboxGround />
      {buildings.map((building) => <GreyboxBuilding key={building.id} building={building} />)}
      {planting.map(([x, z]) => (
        <mesh key={`${x},${z}`} position={[x, 0.8, z]}>
          <boxGeometry args={[0.34, 1.6, 0.34]} />
          <meshStandardMaterial color={palette.path} />
        </mesh>
      ))}
      {obstacles.map(({ position, half, yaw }, index) => (
        <mesh key={`obstacle ${index}`} position={position} rotation={[0, yaw, 0]} scale={2}>
          <boxGeometry args={half} />
          <meshStandardMaterial color={palette.path} />
        </mesh>
      ))}
      {[SIGNPOST, ...lamps.map(([x, z]): Point => [x, 0, z])].map(([x, y, z]) => (
        <mesh key={`${x},${z}`} position={[x, y + 1.75, z]}>
          <cylinderGeometry args={[0.06, 0.08, 3.5, 10]} />
          <meshStandardMaterial color="#2b2b2f" />
        </mesh>
      ))}
    </>
  );
}

function Signpost() {
  const boards = useMemo(() => buildings.map((building) => ({ building, texture: makeSign(building.title, building.label) })), []);
  useEffect(() => () => boards.forEach(({ texture }) => texture.dispose()), [boards]);
  return (
    <group name="Plaza_Signpost" position={SIGNPOST}>
      {boards.map(({ building, texture }, index) => {
        const [x, , z] = building.position;
        return (
          <group key={building.id} position={[0, BOARD_HEIGHTS[index] ?? 0, 0]} rotation={[0, Math.atan2(x, z) - Math.PI / 2, 0]}>
            {[0, Math.PI].map((turn) => (
              <mesh key={turn} position={[0.72, 0, turn ? -0.028 : 0.028]} rotation={[0, turn, 0]}>
                <planeGeometry args={[1.2, 0.375]} />
                <meshBasicMaterial map={texture} toneMapped={false} fog={false} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function GroundColliders() {
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[WORLD_EDGE, 0.1, WORLD_EDGE]} position={[0, -0.1, 0]} />
      {([[WORLD_EDGE, 0], [-WORLD_EDGE, 0], [0, WORLD_EDGE], [0, -WORLD_EDGE]] as const).map(([x, z]) => (
        <CuboidCollider key={`${x},${z}`} args={[x ? 0.2 : WORLD_EDGE, 3, z ? 0.2 : WORLD_EDGE]} position={[x, 3, z]} />
      ))}
      {planting.map(([x, z]) => (
        <CuboidCollider key={`${x},${z}`} args={[0.17, SLIM_HALF_HEIGHT, 0.17]} position={[x, SLIM_HALF_HEIGHT, z]} />
      ))}
      {lamps.map(([x, z]) => (
        <CuboidCollider key={`lamp ${x},${z}`} args={[0.09, SLIM_HALF_HEIGHT, 0.09]} position={[x, SLIM_HALF_HEIGHT, z]} />
      ))}
      {obstacles.map(({ position, half, yaw }, index) => (
        <CuboidCollider key={`obstacle ${index}`} args={half} position={position} rotation={[0, yaw, 0]} />
      ))}
    </RigidBody>
  );
}

function GreyboxGround() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[WORLD_EDGE * 2.6, WORLD_EDGE * 2.6]} />
        <meshStandardMaterial color={palette.ground} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[7, 48]} />
        <meshStandardMaterial color={palette.plaza} roughness={0.95} />
      </mesh>
      {buildings.map((building) => {
        const [x, , z] = doorstep(building, 0);
        const distance = Math.hypot(x, z);
        const start = 6.5;
        const midpoint = (distance + start) / (2 * distance);
        return (
          <mesh key={building.id} rotation={[0, Math.atan2(x, z), 0]} position={[x * midpoint, 0.005, z * midpoint]}>
            <boxGeometry args={[3, 0.008, distance - start]} />
            <meshStandardMaterial color={palette.path} roughness={0.95} />
          </mesh>
        );
      })}
    </>
  );
}

function BuildingPicker({ link }: { link: UniverseLink }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const raycaster = new Raycaster();
    const point = new Vector2();
    const intersection = new Vector3();
    const targets = buildings.map((building) => {
      const [width, height, depth] = building.size;
      const [x, y, z] = building.position;
      const rotated = Math.abs(Math.sin(building.facing)) > 0.5;
      return {
        id: building.id,
        bounds: new Box3().setFromCenterAndSize(
          new Vector3(x, y + height / 2, z),
          new Vector3(rotated ? depth : width, height, rotated ? width : depth),
        ),
      };
    });

    link.pick = (x, y) => {
      const bounds = gl.domElement.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return null;
      point.set(((x - bounds.left) / bounds.width) * 2 - 1, 1 - ((y - bounds.top) / bounds.height) * 2);
      raycaster.setFromCamera(point, camera);
      let nearest: BuildingId | null = null;
      let distance = Infinity;
      for (const target of targets) {
        const hit = raycaster.ray.intersectBox(target.bounds, intersection);
        if (!hit) continue;
        const next = raycaster.ray.origin.distanceToSquared(hit);
        if (next >= distance) continue;
        nearest = target.id;
        distance = next;
      }
      return nearest;
    };
    return () => { link.pick = null; };
  }, [camera, gl, link]);
  return null;
}

function PlayerShadow() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    if (context) {
      const gradient = context.createRadialGradient(32, 32, 4, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(8, 8, 12, 0.56)');
      gradient.addColorStop(0.5, 'rgba(8, 8, 12, 0.26)');
      gradient.addColorStop(1, 'rgba(8, 8, 12, 0)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 64, 64);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[0, 0.06, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1.5, 1.85]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

function isWide(collider: { halfExtents(): { x: number; z: number } | undefined }) {
  const half = collider.halfExtents();
  return !half || Math.max(half.x, half.z) >= SLIM;
}

/** Puts the nearest thing worth a look in `into`: a door sign outside, a display inside. */
function glance(into: Vector3, near: BuildingId | null, room: BuildingId | null, spot: string | null) {
  if (room) {
    const exhibit = interiors[room].exhibits.find(({ title }) => title === spot);
    if (!exhibit) return false;
    // Displays stand between the reading spot and the wall behind it.
    const [x, , z] = exhibit.position;
    const outward = Math.hypot(x, z);
    if (outward < 0.5) return false;
    into.set(x + x / outward * 1.4, arrivalPoint(interiors[room])[1] + 1.5, z + z / outward * 1.4);
    return true;
  }
  if (!near) return false;
  const [x, , z] = doorstep(buildingById[near], 0);
  into.set(x, 3, z);
  return true;
}

function Player({ input, link, softShadow, reducedMotion, onReady }: {
  input: Input; link: UniverseLink; softShadow: boolean; reducedMotion: () => boolean; onReady: () => void;
}) {
  const body = useRef<RapierRigidBody>(null);
  const capsule = useRef<RapierCollider>(null);
  const visual = useRef<Group>(null);
  const motion = useRef(createMotionState());
  const striding = useRef(0);
  const footing = useRef(0);
  const command = useRef({ x: 0, z: 0 });
  const ready = useRef(false);
  const facing = useRef({ yaw: 0, rate: 0 });
  const near = useRef<BuildingId | null>(null);
  const room = useRef<BuildingId | null>(null);
  const spot = useRef<string | null>(null);
  const snapCamera = useRef(true);
  const pose = useRef(createAvatarSample('explore'));
  const { world, rapier } = useRapier();
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const view = useMemo(() => {
    const still = { value: 0, speed: 0 };
    return {
      target: new Vector3(), direction: new Vector3(), look: new Vector3(), sphere: new rapier.Ball(CAMERA_RADIUS),
      x: still, y: still, z: still, boom: CAMERA_DISTANCE, fov: FOV, swing: 0, recentre: { yaw: 0, wait: 0 },
    };
  }, [rapier]);

  /** Makes the direction on screen the one the controls use, without moving the camera. */
  function faceView() {
    input.yaw += view.swing;
    view.recentre = { ...view.recentre, yaw: input.yaw };
    view.swing = 0;
  }

  useEffect(() => {
    const next = world.createCharacterController(CONTROLLER_GAP);
    next.enableSnapToGround(0.3);
    controller.current = next;
    return () => {
      controller.current = null;
      world.removeCharacterController(next);
    };
  }, [world]);

  useBeforePhysicsStep(() => {
    const player = body.current;
    const collider = capsule.current;
    const motor = controller.current;
    if (!player || !collider || !motor) return;

    if (link.destination) {
      const { id, inside } = link.destination;
      const building = buildingById[id];
      link.destination = null;
      const [x, floor, z] = inside ? arrivalPoint(interiors[id]) : doorstep(building);
      player.setNextKinematicTranslation({ x, y: floor + CAPSULE_CENTER + CONTROLLER_GAP, z });
      motion.current = createMotionState();
      striding.current = 0;
      input.yaw = inside ? 0 : building.facing;
      facing.current = { yaw: input.yaw, rate: 0 };
      snapCamera.current = true;
      view.swing = 0;
      room.current = inside ? id : null;
      spot.current = null;
      link.spot(null);
      near.current = building.id;
      link.near(building.id);
      link.arrived(building.id);
      return;
    }

    // With the view swung aside, a new command means what is on screen. A held key keeps its heading.
    const asked = movementInput({ ...input, yaw: 0 });
    if (input.active && isNewCommand(command.current, asked)) faceView();
    command.current = asked;
    const way = movementInput(input);
    striding.current = stepStriding(striding.current, Math.hypot(way.x, way.z) > 0.05 && input.active, STEP);
    const pace = room.current ? STROLL_SPEED : mix(STROLL_SPEED, PLAZA_SPEED, runShare(striding.current));
    const throttle = input.active ? turnThrottle(facing.current.yaw, way.x, way.z, 0.4) : 1;
    stepCapsule(player, collider, motor, motion.current, input, pace * throttle, room.current ? INDOOR_WEIGHT : PLAZA_WEIGHT);

    const { x, z } = player.translation();
    if (room.current) {
      const next = spotAt(interiors[room.current], x, z, input.yaw);
      if (next !== spot.current) {
        spot.current = next;
        link.spot(next);
      }
      return;
    }
    const door = nearestDoor(x, z);
    if (door !== near.current) {
      near.current = door;
      link.near(door);
    }
  });

  useFrame(({ camera }, frameDelta) => {
    const player = body.current;
    const avatar = visual.current;
    if (!player || !avatar?.parent) return;
    const dt = Math.min(frameDelta, 0.05);
    // Turning keeps pace with the physics on slow frames, since it governs the walking speed.
    const turnDelta = Math.min(frameDelta, 0.5);
    const reduced = reducedMotion();
    const { vx, vz } = motion.current;
    const speed = Math.hypot(vx, vz);
    // The drawn body, which glides between physics steps. The raw one jumps.
    const p = avatar.parent.position;
    // Physics also glides the drawn body across a teleport, so put it where it is going until it lands.
    const lands = player.translation();
    const inTransit = p.distanceTo(lands) > TELEPORT_GAP;
    if (snapCamera.current) p.copy(lands);

    const way = input.active ? movementInput(input) : { x: 0, z: 0 };
    facing.current = stepFacing(facing.current, facingGoal(facing.current.yaw, vx, vz, way.x, way.z), speed, turnDelta);
    avatar.rotation.y = facing.current.yaw;
    // The body drifts a centimetre within its gap as it walks, so stand him on the ground itself.
    const ground = room.current ? ROOM_FLOOR : groundAt(p.x, p.z);
    footing.current = snapCamera.current || Math.abs(ground - footing.current) > 1 ? ground : damp(footing.current, ground, 16, dt);
    avatar.position.y = footing.current - p.y;

    const [goalX, goalY, goalZ] = [p.x, p.y + 0.55, p.z];
    if (snapCamera.current || reduced) {
      [view.x, view.y, view.z] = [goalX, goalY, goalZ].map((value) => ({ value, speed: 0 })) as [typeof view.x, typeof view.y, typeof view.z];
      view.recentre = { yaw: input.yaw, wait: 1 };
    } else {
      view.x = stepSpring(view.x, goalX, 0.17, dt);
      view.y = stepSpring(view.y, goalY, 0.24, dt);
      view.z = stepSpring(view.z, goalZ, 0.17, dt);
    }
    view.target.set(view.x.value, view.y.value, view.z.value);
    // A drag turns the view the visitor sees, so it starts from there too.
    if (input.yaw !== view.recentre.yaw) {
      const dragged = input.yaw - view.recentre.yaw;
      faceView();
      view.recentre = { ...view.recentre, yaw: input.yaw - dragged };
    }
    view.recentre = stepRecentre(view.recentre, input.yaw, vx, vz, dt, !reduced);
    input.yaw = view.recentre.yaw;

    // Sit over the right shoulder so the avatar never hides the way ahead.
    // Narrow screens centre the avatar and the door signs outdoors, and keep a smaller offset in the rooms.
    const lens = camera as PerspectiveCamera;
    const { aspect } = lens;
    const portrait = aspect < 0.8;
    const rush = reduced || room.current ? 0 : runningFov(speed, 2, PLAZA_SPEED);
    view.fov = snapCamera.current ? FOV : damp(view.fov, FOV + rush, 3, dt);
    const fov = room.current && portrait ? PORTRAIT_ROOM_FOV : view.fov;
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov = fov;
      lens.updateProjectionMatrix();
    }
    const shoulder = portrait && !room.current ? 0 : CAMERA_SHOULDER * Math.min(1, aspect);
    const back = room.current ? ROOM_CAMERA_DISTANCE : portrait ? PORTRAIT_DISTANCE : CAMERA_DISTANCE;
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    view.direction.set(sin * back + cos * shoulder, 0.8, cos * back - sin * shoulder);
    const reach = view.direction.length();
    view.direction.divideScalar(reach);
    const clearance = (turn: number) => {
      const { x, y, z } = view.direction;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const hit = world.castShape(
        view.target, { x: 0, y: 0, z: 0, w: 1 }, { x: x * c + z * s, y, z: z * c - x * s }, view.sphere,
        0, reach, true, undefined, undefined, capsule.current ?? undefined, player, isWide,
      );
      return hit ? Math.max(0.1, hit.time_of_impact - 0.04) : reach;
    };
    // Rooms are small enough to back into a wall. Slide along it then, but keep the controls as they were.
    const swing = room.current ? swingAside(clearance, view.swing) : 0;
    const eased = damp(view.swing, swing, 10, dt);
    // Something thin can cross the view faster than it turns. Step past it instead of closing in on the head.
    const isHidden = clearance(eased) < Math.min(ROOMY, clearance(swing));
    view.swing = snapCamera.current || reduced || isHidden ? swing : eased;
    const clear = clearance(view.swing);
    view.boom = snapCamera.current || reduced ? clear
      // Once it has moved aside there is always a wall next to it, which is no reason to creep closer.
      : stepBoom(view.boom, clear, swing ? clear : Math.min(clearance(0.3), clearance(-0.3)), dt);
    view.direction.applyAxisAngle(UP, view.swing);
    if (!inTransit) snapCamera.current = false;
    const lift = boomLift(view.boom);
    camera.position.copy(view.target).addScaledVector(view.direction, view.boom);
    camera.position.y += lift * 0.62;
    const aside = shoulder * view.boom / reach;
    const azimuth = input.yaw + view.swing;
    const drop = portrait ? PORTRAIT_AIM_DROP : room.current ? ROOM_AIM_DROP : AIM_DROP;
    // With a wall close behind, look past the player instead of down at the crown of the head.
    camera.lookAt(
      view.target.x + Math.cos(azimuth) * aside - sin * lift * 2,
      view.target.y + 0.5 - drop + lift * 0.35,
      view.target.z - Math.sin(azimuth) * aside - cos * lift * 2,
    );

    const sample = pose.current;
    sample.reduced = reduced;
    sample.look = glance(view.look, near.current, room.current, spot.current)
      && view.look.distanceTo(p) < GLANCE_RANGE ? view.look
      : view.look.set(p.x - sin * 8 + way.x * 6, p.y + 0.6, p.z - cos * 8 + way.z * 6);
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  }, AVATAR_FRAME.body);

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[SPAWN[0], CAPSULE_CENTER + CONTROLLER_GAP, SPAWN[2]]}>
      <CapsuleCollider ref={capsule} args={[CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS]} />
      <group ref={visual} position={[0, -CAPSULE_CENTER, 0]}>
        {softShadow && <PlayerShadow />}
        <StudioAsset
          fallback={<mesh position={[0, 0.9, 0]}><capsuleGeometry args={[0.25, 1.2, 4, 12]} /><meshStandardMaterial color="#697d7d" /></mesh>}
          onFailure={() => undefined}
        >
          <AnimatedAvatar pose={pose.current} />
        </StudioAsset>
      </group>
    </RigidBody>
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

export default function UniverseCanvas({ input, link, inside, paused, quality, adaptive, reportQuality, reducedMotion, onReady, onFailure, onArtFailure, onRoomFailure }: {
  input: Input;
  link: UniverseLink;
  inside: BuildingId | null;
  paused: boolean;
  quality: Quality;
  adaptive: boolean;
  reportQuality: (p90: number) => void;
  reducedMotion: () => boolean;
  onReady: () => void;
  onFailure: () => void;
  onArtFailure: () => void;
  onRoomFailure: () => void;
}) {
  const high = quality === 'high';
  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'} dpr={high ? [1, 1.5] : 1} shadows={high ? 'percentage' : false}
      camera={{ near: 0.1, far: 300, fov: FOV, position: [0, 3, 10] }} gl={{ toneMapping: Grade, toneMappingExposure: 1.3 }}
    >
      {!inside && <Dusk high={high} reducedMotion={reducedMotion} />}
      <Effects enabled={high} look={inside ? ROOM_LOOK : PLAZA_LOOK} />
      {/* Only step down here. The studio, with its lighter scene, can step back up. */}
      <StudioQuality active={adaptive && high && !paused} high={high} report={reportQuality} />
      <CanvasStatus onFailure={onFailure} />
      <BuildingPicker link={link} />
      <Suspense fallback={null}>
        <Physics timeStep={STEP} colliders={false} updatePriority={AVATAR_FRAME.physics}>
          <GroundColliders />
          <RoomFloor />
          <group visible={!inside}>
            <Signpost />
            {buildings.map((building) => <BuildingCollider key={building.id} building={building} />)}
            {buildings.map((building) => <BuildingSign key={building.id} building={building} />)}
            <StudioAsset fallback={<GreyboxCampus />} onFailure={onArtFailure}>
              <CampusArt high={high} reducedMotion={reducedMotion} />
            </StudioAsset>
          </group>
          {!inside && <PlazaLife high={high} reducedMotion={reducedMotion} />}
          {inside && <Room key={inside} id={inside} high={high} reducedMotion={reducedMotion} onFailure={onRoomFailure} />}
          <Player input={input} link={link} softShadow={!high} reducedMotion={reducedMotion} onReady={onReady} />
          {high && !inside && <WetStoneMirror />}
        </Physics>
      </Suspense>
    </Canvas>
  );
}
