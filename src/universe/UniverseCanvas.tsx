import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { CapsuleCollider, CuboidCollider, Physics, RigidBody, useBeforePhysicsStep, useRapier } from '@react-three/rapier';
import type { RapierCollider, RapierRigidBody } from '@react-three/rapier';
import { Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Box3, CanvasTexture, Matrix4, Ray, Raycaster, Vector2, Vector3 } from 'three';
import type { Group, PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import campusUrl from '../../art/exports/universe/campus-v2.glb?url';
import lowCampusUrl from '../../art/exports/universe/campus-v2-low.glb?url';
import colliderBoxes from '../../art/exports/universe/campus-colliders.json';
import { boomLift, ROOMY, runningFov, stepBoom, stepRecentre, swingAside } from '../character/followCamera';
import {
  damp, facingGoal, INDOOR_WEIGHT, mix, PLAZA_SPEED, PLAZA_WEIGHT, plazaPace, SPRINT_SPEED, STROLL_SPEED, stepFacing, stepPace, stepSpring, turnThrottle, isNewCommand, wrapAngle,
} from '../character/locomotion';
import { createMotionState, movementInput, stepCapsule, wantsRun } from '../character/movement';
import type { Input } from '../character/movement';
import { AnimatedAvatar, AvatarArrival, createAvatarSample } from '../world/AnimatedAvatar';
import { PictureLoader } from '../world/PictureLoader';
import { HoldScene, StudioAsset, usePatience } from '../world/StudioAsset';
import { isHeld, useHoldFor, WhenShown } from '../world/drawGate';
import { ActivityTower } from './ActivityTower';
import type { City } from './useLiveCity';
import type { Crowd } from '../presence/crowd';
import { Ghosts } from '../presence/Ghosts';
import { Rings } from '../presence/Rings';
import { whereAt } from '../presence/track';
import { makeTourCamera } from './tourCamera';
import { BENCH, offerSeat, seatOf, settledAt, sitMoment, startRising, startSitting } from './chaha';
import type { Glass, SeatId, Visit } from './chaha';
import { ChahaGlass } from './ChahaSeat';
import { Effects, PLAZA_LOOK, ROOM_LOOK } from '../world/Effects';
import { Grade } from '../world/grade';
import { StudioQuality } from '../world/StudioQuality';
import type { Quality } from '../preferences/quality';
import { AVATAR_FRAME, avatarSeatOffset } from '../world/avatar-fit';
import { CAPSULE_CENTER, CAPSULE_HALF_SEGMENT, CAPSULE_RADIUS, STEP } from '../world/room';
import type { Point } from '../world/room';
import { buildingById, buildings, doorstep, lamps, nearestDoor, planting } from './buildings';
import type { Building, BuildingId, UniverseLink } from './buildings';
import { breeze, campusMapUrls, applyFinishes } from './campusTextures';
import { wetStone } from './campusMaterials';
import { ANKLES, autoAt, besideAuto, drive, DRIVER, DRIVER_DROP, inAuto, offerAuto, parked, WRISTS } from './ride';
import type { Auto } from './ride';
import { Dusk, WetStoneMirror } from './Dusk';
import { DaylightContext, daylightOf } from './interiors/daylight';
import { arrivalPoint, interiors, Room, ROOM_FLOOR, RoomFloor, spotAt } from './interiors';
import { doors, handleAt, handOf, momentOf, returningAt, startEntering, startLeaving, treadAt, WALK_IN_TIME, walkInLeft } from './entrance';
import type { Passage, Phase, SwingDoor } from './entrance';
import { hangDoors, hasDoor, makeEntranceCamera, makeSpill, setDoor, setGlow, toLocal, toWorld } from './entranceStage';
import { preloadRoom } from './interiors/shellFiles';
import { PlazaAnswer } from './PlazaAnswer';
import { PlazaLife } from './PlazaLife';
import { Ears } from '../sound/Ears';
import { soundscape } from '../sound/soundscape';
import { Signs } from './Signs';
import { AUTO, street } from './street';
import { StreetArrival, StreetLife } from './StreetLife';

/** Buildings he has been in since the page opened. */
const visited = new Set<BuildingId>();
const WORLD_EDGE = 40;
const CAMERA_DISTANCE = 4.9;
const CAMERA_SHOULDER = 0.62;
// Portrait screens stand far enough back to fit a whole sign, and look lower, lifting the avatar above the controls.
const PORTRAIT_DISTANCE = 7.1;
const PORTRAIT_AIM_DROP = 0.6;
/** At the chaha bench, close enough to see the glass. */
const SEAT_DISTANCE = 2.6;
const PORTRAIT_SEAT_DISTANCE = 3.4;
/** How far the view sinks with him as he sits. */
const SEAT_DROP = 0.4;
/** Nobody is offered a seat from farther off than this, so nothing need be worked out. */
const NEAR_BENCH = 4;
const ROOM_CAMERA_DISTANCE = 3.4;
const ROOM_AIM_DROP = 0.42;
// Keeps the feet above the plaza map.
const AIM_DROP = 0.18;
const FOV = 52;
const UP = new Vector3(0, 1, 0);
/** The controller keeps the body about this far off its colliders. */
const CONTROLLER_GAP = 0.02;
// The drawn body never trails the physics by more than a step, which is well under this.
const TELEPORT_GAP = 0.25;
const CAMERA_RADIUS = 0.2;
// Lamp posts and saplings are too thin to pull the camera in for.
const SLIM = 0.2;
const GLANCE_RANGE = 7;
// A wall stops the camera backing off indoors, so tall screens widen the lens instead.
const PORTRAIT_ROOM_FOV = 70;
/** Longest step a walk through a door takes in one frame. Slow machines skip ahead instead of dragging it out. */
const LONGEST_FRAME = 0.25;
/** This far out from a front, he stands outside its collider. */
const CLEAR_OF_WALL = 0.45;
const SPAWN: Point = [0, 0, 4];
/** Behind the auto he drives, far and high enough to see the road over its hood, and a little to its left, short of the sign that hangs over the Workshop path. */
const [RIDE_DISTANCE, RIDE_HEIGHT, RIDE_ASIDE] = [5.2, 1.7, 0.3];
const SIGNPOST: Point = [-6.9, 0, -3.6];
// The camera's sphere cast starts 1.45 m up. Boxes that end below it stop the visitor but never jerk the view in.
const SLIM_HALF_HEIGHT = 0.6;
/** Planters, benches, bollards, bins, trees, shrubs, the signpost and the bike rack, written by the campus build. */
const obstacles = colliderBoxes as unknown as { position: Point; half: Point; yaw: number }[];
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

/** The whole campus holds the Low parts too, so once it is here nothing else is fetched. */
let hasWhole = false;
function campusFile(high: boolean) {
  hasWhole ||= high;
  return hasWhole ? campusUrl : lowCampusUrl;
}

/** Starts the campus download, or does nothing if it has begun already. */
export function preloadCampus(high: boolean) {
  useLoader.preload(GLTFLoader, campusFile(high), readMeshopt);
  useLoader.preload(PictureLoader, campusMapUrls(high));
}

function useCampus(high: boolean) {
  const urls = useMemo(() => campusMapUrls(high), [high]);
  preloadCampus(high);
  return { scene: useLoader(GLTFLoader, campusFile(high), readMeshopt).scene, maps: useLoader(PictureLoader, urls) };
}

/** Goes in a `HoldScene`. A later change of quality loads behind the campus on screen instead. */
function CampusArrival({ high }: { high: boolean }) {
  const [first] = useState(high);
  useCampus(first);
  return null;
}

function CampusArt({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  // A new quality loads behind the current one, so the campus never drops back to its greybox.
  const tier = useDeferredValue(high);
  const { scene, maps } = useCampus(tier);
  const anisotropy = useThree(({ gl }) => gl.capabilities.getMaxAnisotropy());
  useLayoutEffect(() => applyFinishes(scene, maps, tier, anisotropy), [scene, maps, tier, anisotropy]);
  useLayoutEffect(() => hangDoors(scene), [scene]);
  useHoldFor(maps);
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

function GroundColliders({ autoBox }: { autoBox: RefObject<RapierCollider | null> }) {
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
      {[...obstacles, ...street].map(({ position, half, yaw }, index) => (
        <CuboidCollider key={`obstacle ${index}`} ref={position === AUTO.position ? autoBox : undefined} args={half} position={position} rotation={[0, yaw, 0]} />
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
    const ray = new Ray();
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

    // Each box in its own frame, where its sides line up with the axes.
    const blockers = street.map(({ position, half, yaw }) => ({
      toBox: new Matrix4().makeRotationY(yaw).setPosition(...position).invert(),
      bounds: new Box3(new Vector3(...half).negate(), new Vector3(...half)),
    }));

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
      for (const { toBox, bounds: box } of blockers) {
        const hit = ray.copy(raycaster.ray).applyMatrix4(toBox).intersectBox(box, intersection);
        if (hit && ray.origin.distanceToSquared(hit) < distance) return null;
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
    if (exhibit.display) {
      into.set(exhibit.display[0], arrivalPoint(interiors[room])[1] + 1.5, exhibit.display[2]);
      return true;
    }
    // Other displays stand between the reading spot and the wall behind it.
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

/** The seats at the bench that others are on now. */
function takenSeats(crowd: Crowd): SeatId[] {
  const now = performance.now();
  return [...crowd.people.values()].flatMap((track) => {
    const at = whereAt(track, now);
    return (at?.place === 'plaza' && seatOf(at.x, at.z, at.yaw)) || [];
  });
}

function Player({ input, link, crowd, glass, auto, autoBox, softShadow, reducedMotion }: {
  input: Input; link: UniverseLink; crowd: Crowd; glass: RefObject<Glass | null>; auto: RefObject<Auto>; autoBox: RefObject<RapierCollider | null>; softShadow: boolean; reducedMotion: () => boolean;
}) {
  const body = useRef<RapierRigidBody>(null);
  const capsule = useRef<RapierCollider>(null);
  const visual = useRef<Group>(null);
  const motion = useRef(createMotionState());
  const effort = useRef({ striding: 0, sprint: 0 });
  const isBlocked = useRef(false);
  const footing = useRef(0);
  const command = useRef({ x: 0, z: 0 });
  const facing = useRef({ yaw: 0, rate: 0 });
  const near = useRef<BuildingId | null>(null);
  const room = useRef<BuildingId | null>(null);
  const spot = useRef<string | null>(null);
  const snapCamera = useRef(true);
  const pose = useRef(createAvatarSample('explore'));
  /** A walk through a door that is under way. It moves the body, so the controls and the physics stand aside until `isFree`. */
  const passage = useRef<{ plan: Passage; time: number; told: Phase; isFree: boolean; open: number } | null>(null);
  /** Seconds into the last steps after arriving in a room, or null. */
  const walkIn = useRef<number | null>(null);
  /** The seat he can take from where he stands. */
  const offer = useRef<SeatId | null>(null);
  /** A sit at the chaha bench that is under way. Like a passage, it moves the body. */
  const sitting = useRef<{ visit: Visit; time: number; isTold: boolean; isOver: boolean } | null>(null);
  /** The auto's door he stands at, and later the one he got in by. */
  const autoDoor = useRef<1 | -1 | null>(null);
  const stage = useMemo(() => ({ camera: makeEntranceCamera(), spill: makeSpill(), at: new Vector3(), grip: new Vector3(), door: new Vector3(),
    /** World position of the handle on a door that is `open`. */
    hold(id: BuildingId, door: SwingDoor, open: number) {
      const { x, y, z } = handleAt(door, open);
      return toWorld(id, x, y, z, this.grip);
    },
  }), []);
  const film = useMemo(makeTourCamera, []);
  const { world, rapier } = useRapier();
  const controller = useRef<ReturnType<typeof world.createCharacterController> | null>(null);
  const view = useMemo(() => {
    const still = { value: 0, speed: 0 };
    return {
      target: new Vector3(), goal: new Vector3(), direction: new Vector3(), look: new Vector3(), sphere: new rapier.Ball(CAMERA_RADIUS),
      x: still, y: still, z: still, boom: CAMERA_DISTANCE, seat: 0, fov: FOV, swing: 0, ride: 0, course: 0, recentre: { yaw: 0, wait: 0 },
    };
  }, [rapier]);

  /** Makes the direction on screen the one the controls use, without moving the camera. */
  function faceView() {
    input.yaw += view.swing;
    view.recentre = { ...view.recentre, yaw: input.yaw };
    view.swing = 0;
  }

  /** Shuts the door behind him, whatever became of the walk. */
  const endPassage = useCallback(() => {
    if (!passage.current) return;
    const { id } = passage.current.plan;
    passage.current = null;
    setDoor(id, 0);
    setGlow(id, 0);
    stage.spill.set(id, 0);
    pose.current.grip = pose.current.groundAt = null;
  }, [stage]);
  const beginPassage = useCallback((plan: Passage, time = 0) => {
    passage.current = { plan, time, told: 'approach', isFree: false, open: plan.kind === 'leave' ? 1 : 0 };
    pose.current.groundAt = (x, z) => treadAt(doors[plan.id], toLocal(plan.id, x, z).z, wetStone.heightAt(x, z));
  }, []);
  const endSitting = useCallback(() => {
    sitting.current = glass.current = null;
    pose.current.held = pose.current.glass = null;
  }, [glass]);
  useEffect(() => endSitting, [endSitting]);
  /** Puts the auto back at its stand with nobody in it. */
  const endRide = useCallback(() => {
    if (!auto.current.isDriven) return;
    Object.assign(auto.current, { ...parked(), isShown: auto.current.isShown });
    pose.current.held = pose.current.drive = null;
  }, [auto]);
  useEffect(() => endRide, [endRide]);
  useEffect(() => () => {
    endPassage();
    stage.spill.dispose();
  }, [endPassage, stage]);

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
      const { id, inside, walk } = link.destination;
      const building = buildingById[id];
      // Without the walk he is simply there, and the door is all there is to hear. A tour cuts from place to place.
      if (!walk && !link.tour && inside !== Boolean(room.current)) soundscape.door('open', null);
      link.destination = link.entrance = link.bench = link.auto = null;
      endPassage();
      endSitting();
      endRide();
      offer.current = autoDoor.current = null;
      walkIn.current = inside && walk ? 0 : null;
      const [x, floor, z] = inside ? arrivalPoint(interiors[id]) : doorstep(building);
      const y = floor + CAPSULE_CENTER + CONTROLLER_GAP;
      stage.at.set(x, y, walkIn.current === null ? z : z + walkInLeft(0));
      if (!inside && walk && hasDoor(id)) {
        const plan = startLeaving(id, building.size[2] / 2, toLocal(id, x, z));
        beginPassage(plan);
        toWorld(id, plan.from.x, y, plan.from.z, stage.at);
      }
      player.setNextKinematicTranslation(stage.at);
      motion.current = createMotionState();
      effort.current = { striding: 0, sprint: 0 };
      input.yaw = inside ? 0 : building.facing;
      facing.current = { yaw: input.yaw, rate: 0 };
      snapCamera.current = true;
      view.swing = 0;
      room.current = inside ? id : null;
      if (inside) visited.add(id);
      spot.current = null;
      link.spot(null);
      near.current = building.id;
      link.near(building.id);
      link.arrived(building.id);
      return;
    }
    if ((passage.current && !passage.current.isFree) || walkIn.current !== null) {
      player.setNextKinematicTranslation(stage.at);
      return;
    }

    if (sitting.current) {
      player.setNextKinematicTranslation(stage.at);
      // Only now is the body sure to stand where he does.
      if (sitting.current.isOver) endSitting();
      return;
    }

    if (auto.current.isDriven) {
      player.setNextKinematicTranslation(stage.at);
      return;
    }

    // With the view swung aside, a new command means what is on screen. A held key keeps its heading.
    const asked = movementInput({ ...input, yaw: 0 });
    if (input.active && isNewCommand(command.current, asked)) faceView();
    command.current = asked;
    const way = movementInput(input);
    effort.current = stepPace(effort.current, Math.hypot(way.x, way.z) > 0.05 && input.active, wantsRun(input) && !isBlocked.current, STEP);
    const pace = room.current ? STROLL_SPEED : plazaPace(effort.current);
    const throttle = input.active ? turnThrottle(facing.current.yaw, way.x, way.z, 0.4) : 1;
    const moved = stepCapsule(player, collider, motor, motion.current, input, pace * throttle, room.current ? INDOOR_WEIGHT : PLAZA_WEIGHT);
    isBlocked.current = Math.hypot(moved.x, moved.z) < 0.5 * STEP * Math.hypot(motion.current.vx, motion.current.vz);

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
    const seat = Math.hypot(x - BENCH.x, z - BENCH.z) < NEAR_BENCH ? offerSeat({ x, z }, takenSeats(crowd), offer.current !== null) : null;
    if (Boolean(seat) !== Boolean(offer.current)) link.offered(seat !== null);
    offer.current = seat;
    const side = !seat && auto.current.isShown ? offerAuto(x, z, autoDoor.current !== null) : null;
    if (Boolean(side) !== Boolean(autoDoor.current)) link.autoOffered(side !== null);
    autoDoor.current = side;
  });

  /** Does what the page asked of the bench. */
  function answerBench(p: Vector3, speed: number, reduced: boolean) {
    const asked = link.bench;
    link.bench = null;
    const now = sitting.current;
    if (asked === 'sit') {
      // The page already thinks he stands once he is over, so asking again starts a new sit.
      if (now && !now.isOver) return;
      if (!offer.current) {
        link.sat('stood');
        return;
      }
      endPassage();
      const visit = startSitting(offer.current, { x: p.x, z: p.z, yaw: facing.current.yaw, speed: Math.min(speed, PLAZA_SPEED) });
      sitting.current = { visit, time: 0, isTold: false, isOver: false };
      motion.current = createMotionState();
      effort.current = { striding: 0, sprint: 0 };
      command.current = { x: 0, z: 0 };
      if (reduced) snapCamera.current = true;
    } else if (asked && !now) {
      // Asked before the sit began: he never left his feet.
      link.sat('stood');
    } else if (asked && now) {
      now.visit = startRising(now.visit, now.time);
      if (asked === 'cut') now.time = Infinity;
      if (asked === 'cut' || reduced) snapCamera.current = true;
    }
  }

  /** Moves him, his glass and what the page knows along the sit that is under way. */
  function stepSitting(now: NonNullable<typeof sitting.current>, p: Vector3, seconds: number, reduced: boolean) {
    now.time += seconds;
    // Should he want motion again, he is long seated.
    if (reduced && now.visit.leaveAt === null) now.time = Math.max(now.time, settledAt(now.visit));
    const moment = sitMoment(now.visit, now.time, reduced);
    p.set(moment.x, p.y, moment.z);
    stage.at.copy(p);
    facing.current = { yaw: wrapAngle(moment.yaw), rate: 0 };
    pose.current.held = moment.sit > 0 ? { clip: moment.clip, progress: moment.sit } : null;
    pose.current.glass = glass.current = moment.glass;
    now.isOver = moment.over;
    if (!now.isTold && moment.phase === 'drink') {
      now.isTold = true;
      link.sat('seated');
    }
    if (moment.over) link.sat('stood');
    return moment;
  }

  /** He stands by the parked auto at once, on the side he got in by. */
  function getOut(p: Vector3) {
    const { x, z } = besideAuto(autoDoor.current ?? 1);
    endRide();
    // The way the parked auto points, as when he got in, wherever the ride ended.
    facing.current = { yaw: wrapAngle(AUTO.yaw + Math.PI), rate: 0 };
    input.yaw = facing.current.yaw;
    stage.at.set(x, p.y, z);
    // The drawn body is left behind for now, so that this counts as a cut and not as a walk.
    body.current?.setTranslation(stage.at, true);
    snapCamera.current = true;
    link.leftAuto();
  }

  /** Does what the page asked of the auto. */
  function answerAuto(p: Vector3, reduced: boolean) {
    const asked = link.auto;
    link.auto = null;
    const now = auto.current;
    if (asked === 'drive') {
      if (now.isDriven) return;
      if (!autoDoor.current || !now.isShown || reduced || sitting.current) {
        link.leftAuto();
        return;
      }
      endPassage();
      now.isDriven = true;
      motion.current = createMotionState();
      effort.current = { striding: 0, sprint: 0 };
      command.current = { x: 0, z: 0 };
      view.course = autoAt(0).yaw;
      input.yaw = wrapAngle(view.course + Math.PI - RIDE_ASIDE);
      view.swing = 0;
      snapCamera.current = true;
    } else if (asked === 'out') {
      if (now.isDriven) getOut(p);
    } else now.isGoing = now.isDriven && asked === 'go';
  }

  /** Moves the auto along its road, with him at the handlebar and the view behind them. */
  function stepRide(p: Vector3, seconds: number, dt: number) {
    drive(auto.current, seconds);
    const place = autoAt(auto.current.at);
    const seat = inAuto(place, DRIVER);
    p.set(seat.x, p.y, seat.z);
    stage.at.copy(p);
    facing.current = { yaw: wrapAngle(place.yaw + Math.PI), rate: 0 };
    pose.current.held = { clip: 'SeatedIdle', progress: 0 };
    pose.current.drive = { wrists: WRISTS.map((at) => inAuto(place, at)), ankles: ANKLES.map((at) => inAuto(place, at)) };
    // The view turns with the auto, a little behind it. That is not a drag, so the recentring must not see one.
    const turn = wrapAngle(place.yaw - view.course) * (1 - Math.exp(-3 * dt));
    view.course += turn;
    input.yaw += turn;
    view.recentre = { ...view.recentre, yaw: view.recentre.yaw + turn };
  }

  /** Keeps the camera over his shoulder, looking at `goal`. */
  function follow(camera: PerspectiveCamera, goal: Vector3, dt: number, reduced: boolean) {
    const player = body.current;
    if (!player) return;
    const { vx, vz } = motion.current;
    const speed = Math.hypot(vx, vz);
    if (snapCamera.current || reduced) {
      [view.x, view.y, view.z] = [goal.x, goal.y + 0.55, goal.z].map((value) => ({ value, speed: 0 })) as [typeof view.x, typeof view.y, typeof view.z];
      view.recentre = { yaw: input.yaw, wait: 1 };
    } else {
      view.x = stepSpring(view.x, goal.x, 0.17, dt);
      view.y = stepSpring(view.y, goal.y + 0.55, 0.24, dt);
      view.z = stepSpring(view.z, goal.z, 0.17, dt);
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
    const { aspect } = camera;
    const portrait = aspect < 0.8;
    const rush = reduced || room.current ? 0 : runningFov(speed, 2, PLAZA_SPEED) + 0.8 * runningFov(speed, PLAZA_SPEED, SPRINT_SPEED);
    view.fov = snapCamera.current ? FOV : damp(view.fov, FOV + rush, 3, dt);
    const fov = room.current && portrait ? PORTRAIT_ROOM_FOV : view.fov;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const shoulder = (portrait && !room.current) || view.ride ? 0 : CAMERA_SHOULDER * Math.min(1, aspect);
    const back = room.current ? ROOM_CAMERA_DISTANCE : view.ride ? RIDE_DISTANCE
      : portrait ? mix(PORTRAIT_DISTANCE, PORTRAIT_SEAT_DISTANCE, view.seat) : mix(CAMERA_DISTANCE, SEAT_DISTANCE, view.seat);
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    view.direction.set(sin * back + cos * shoulder, view.ride ? RIDE_HEIGHT : 0.8, cos * back - sin * shoulder);
    const reach = view.direction.length();
    view.direction.divideScalar(reach);
    const clearance = (turn: number) => {
      const { x, y, z } = view.direction;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const hit = world.castShape(
        view.target, { x: 0, y: 0, z: 0, w: 1 }, { x: x * c + z * s, y, z: z * c - x * s }, view.sphere,
        0, reach, true, undefined, undefined, capsule.current ?? undefined, player,
        // The view starts inside the auto he drives, and its solid box stays at the stand.
        (collider) => isWide(collider) && !(view.ride && collider.handle === autoBox.current?.handle),
      );
      return hit ? Math.max(0.1, hit.time_of_impact - 0.04) : reach;
    };
    // With a wall close behind, or beside the shoulder the view hangs over, slide along it but keep the controls as they were.
    const swing = swingAside(clearance, view.swing);
    const eased = damp(view.swing, swing, 10, dt);
    // Something thin can cross the view faster than it turns. Step past it instead of closing in on the head.
    const isHidden = clearance(eased) < Math.min(ROOMY, clearance(swing));
    view.swing = snapCamera.current || reduced || isHidden ? swing : eased;
    const clear = clearance(view.swing);
    view.boom = snapCamera.current || reduced ? clear
      // Once it has moved aside there is always a wall next to it, which is no reason to creep closer.
      : stepBoom(view.boom, clear, swing ? clear : Math.min(clearance(0.3), clearance(-0.3)), dt,
        // Walking sideways behind something outdoors, start closing in before its edge arrives.
        swing || room.current ? clear : clearance(0.3 * (vx * cos - vz * sin) / PLAZA_SPEED));
    view.direction.applyAxisAngle(UP, view.swing);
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
  }

  useFrame(({ camera, gl }, frameDelta) => {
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
    // A press while he still comes out waits until he is outside.
    if (link.entrance && passage.current?.plan.kind !== 'leave') {
      const id = link.entrance;
      link.entrance = null;
      void preloadRoom(id, !softShadow);
      if (hasDoor(id)) {
        endPassage();
        const plan = startEntering(id, buildingById[id].size[2] / 2, {
          ...toLocal(id, p.x, p.z), yaw: facing.current.yaw - buildingById[id].facing, speed: Math.min(speed, PLAZA_SPEED),
        });
        beginPassage(plan, visited.has(id) ? returningAt(plan) : 0);
        stage.at.copy(p);
        stage.camera.begin(camera as PerspectiveCamera, id, momentOf(plan, 0, footing.current));
      } else link.entered(false);
    }
    // As of the last picture: travelling by the map ends a ride before this runs.
    const wasDriving = view.ride === 1;
    if (link.auto) answerAuto(p, reduced);
    if (auto.current.isDriven && reduced) getOut(p);
    // Physics also glides the drawn body across a teleport, so put it where it is going until it lands.
    const lands = player.translation();
    const inTransit = p.distanceTo(lands) > TELEPORT_GAP;
    if (snapCamera.current) p.copy(lands);

    const way = input.active ? movementInput(input) : { x: 0, z: 0 };
    const isPushing = Math.hypot(way.x, way.z) > 0.05;
    // The camera waits where a scripted walk will end, and lets him come into the picture.
    const goal = view.goal.copy(p);
    const run = passage.current;
    if (walkIn.current !== null && room.current) {
      const [x, , z] = arrivalPoint(interiors[room.current]);
      const before = walkInLeft(walkIn.current);
      // His steps into a room, or out of a door, wait until they can be seen.
      if (!isHeld(gl)) walkIn.current += dt;
      const left = walkInLeft(walkIn.current);
      goal.set(x, p.y, z);
      stage.at.set(x, p.y, z + left);
      p.copy(stage.at);
      // The controls take over in his stride.
      if (isPushing) motion.current = { ...motion.current, vx: 0, vz: (left - before) / dt };
      if (isPushing || walkIn.current >= WALK_IN_TIME) walkIn.current = null;
    }
    if (run) {
      const { plan } = run;
      const { id, kind, marks } = plan;
      if (kind === 'enter' || !isHeld(gl)) run.time = Math.min(run.time + Math.min(frameDelta, LONGEST_FRAME), marks.done);
      const now = momentOf(plan, run.time, wetStone.heightAt(p.x, p.z));
      if (!run.isFree) {
        p.copy(toWorld(id, now.x, p.y, now.z, stage.at));
        facing.current = { yaw: buildingById[id].facing + now.yaw, rate: 0 };
        footing.current = now.y;
        if (kind === 'leave') toWorld(id, plan.to.x, p.y, plan.to.z, goal);
      }
      setDoor(id, now.open);
      setGlow(id, now.glow);
      const starts = !run.open && now.open > 0;
      if (starts || (run.open && !now.open)) {
        soundscape.door(!starts ? 'shut' : doors[id].kind === 'slide' ? 'slide' : 'open', toWorld(id, 0, doors[id].floor + 1.2, doors[id].leaves[0]!.hinge[1], stage.door));
      }
      run.open = now.open;
      stage.spill.set(id, now.glow);
      const door = doors[id];
      pose.current.grip = door.kind === 'swing' && now.hand > 0 ? { hand: handOf(door), ...stage.hold(id, door, now.open), amount: now.hand } : null;
      if (kind === 'enter') stage.camera.step(camera as PerspectiveCamera, plan, now, run.time, dt);
      if (run.told !== now.phase) {
        run.told = now.phase;
        if (now.phase === 'cover') link.covering();
        if (now.phase === 'done' && kind === 'enter') link.entered(true);
      }
      if (kind === 'leave') {
        // Outside the building's collider the visitor may take over, while the door still closes.
        if (isPushing && now.z > plan.front + CLEAR_OF_WALL) run.isFree = true;
        if (now.phase === 'done') endPassage();
      }
    }
    if (link.bench) answerBench(p, speed, reduced);
    const sit = sitting.current && !sitting.current.isOver
      ? stepSitting(sitting.current, p, isHeld(gl) ? 0 : Math.min(frameDelta, LONGEST_FRAME), reduced) : null;
    if (sitting.current && !sit) p.copy(stage.at);
    if (sit) goal.copy(p);
    const isDriving = auto.current.isDriven;
    view.ride = isDriving ? 1 : 0;
    if (isDriving) {
      stepRide(p, isHeld(gl) ? 0 : Math.min(frameDelta, LONGEST_FRAME), dt);
      goal.copy(p);
    }
    const isClose = sit && sit.sit > 0 && sitting.current!.visit.leaveAt === null ? 1 : 0;
    view.seat = reduced || snapCamera.current ? isClose : damp(view.seat, isClose, 2.4, dt);
    goal.y -= SEAT_DROP * view.seat;
    if (sitting.current) footing.current = damp(footing.current, wetStone.heightAt(p.x, p.z), 16, dt);
    else if (!isDriving && (!run || run.isFree)) {
      facing.current = stepFacing(facing.current, facingGoal(facing.current.yaw, vx, vz, way.x, way.z), speed, turnDelta);
      // The body drifts a centimetre within its gap as it walks, so stand him on the ground itself.
      const ground = room.current ? ROOM_FLOOR : wetStone.heightAt(p.x, p.z);
      footing.current = snapCamera.current || Math.abs(ground - footing.current) > 1 ? ground : damp(footing.current, ground, 16, dt);
    }
    avatar.rotation.y = facing.current.yaw;
    // The bench stands at height 0, which is not quite the height of the slabs under his feet.
    avatar.position.y = isDriving ? DRIVER_DROP - p.y : footing.current - p.y + (sit ? avatarSeatOffset(sit.sit, BENCH.top - footing.current) : 0);
    // Others see no auto drive, so to them he waits where he got in.
    if (!inTransit && !isDriving) crowd.stand(room.current ?? 'plaza', p.x, p.z, facing.current.yaw);
    const { tour } = link;
    if (tour) {
      if (!tour.isPaused && !isHeld(gl)) tour.at += Math.min(frameDelta, LONGEST_FRAME);
      film.step(camera as PerspectiveCamera, tour, reduced);
      // The view goes straight back over his shoulder when the tour ends.
      snapCamera.current = true;
      if (tour.at >= tour.stop.seconds && !tour.isOver) {
        tour.isOver = true;
        link.toured();
      }
    } else if (run?.plan.kind !== 'enter') {
      follow(camera as PerspectiveCamera, goal, dt, reduced);
      if (!inTransit) snapCamera.current = false;
    }
    const [sin, cos] = [Math.sin(input.yaw), Math.cos(input.yaw)];

    const sample = pose.current;
    // Getting in and out are cuts, so he does not fade between sitting and standing.
    sample.reduced = reduced || wasDriving !== isDriving;
    // Over his glass he looks straight ahead.
    sample.look = sitting.current || isDriving ? null : glance(view.look, near.current, room.current, spot.current)
      && view.look.distanceTo(p) < GLANCE_RANGE ? view.look
      : view.look.set(p.x - sin * 8 + way.x * 6, p.y + 0.6, p.z - cos * 8 + way.z * 6);
  }, AVATAR_FRAME.body);

  return (
    <>
    <primitive object={stage.spill.mesh} />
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
    </>
  );
}

const roomFloor = () => ROOM_FLOOR;
const plazaGround = (x: number, z: number) => wetStone.heightAt(x, z);

function CanvasStatus({ onFailure }: { onFailure: () => void }) {
  const element = useThree(({ gl }) => gl.domElement);
  useEffect(() => {
    element.addEventListener('webglcontextlost', onFailure);
    return () => element.removeEventListener('webglcontextlost', onFailure);
  }, [element, onFailure]);
  return null;
}

export default function UniverseCanvas({ input, link, city, crowd, others, inside, paused, quality, adaptive, reportQuality, reducedMotion, onShown, onFailure, onArtFailure, onRoomFailure }: {
  input: Input;
  link: UniverseLink;
  city: City;
  crowd: Crowd;
  /** How many visitors there are besides him, in any place. */
  others: number;
  inside: BuildingId | null;
  paused: boolean;
  quality: Quality;
  adaptive: boolean;
  reportQuality: (p90: number) => void;
  reducedMotion: () => boolean;
  /** The place he is in now can be seen, for the first time since he came. */
  onShown: () => void;
  onFailure: () => void;
  onArtFailure: () => void;
  onRoomFailure: () => void;
}) {
  const high = quality === 'high';
  const isLate = usePatience();
  const glass = useRef<Glass | null>(null);
  const auto = useRef(parked());
  const autoBox = useRef<RapierCollider>(null);
  const daylight = useMemo(() => daylightOf(city.climate), [city.climate]);
  const { rain, wet, hasThunder } = city.climate;
  useEffect(() => soundscape.setWeather({ rain, wet, hasThunder }), [rain, wet, hasThunder]);
  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'} dpr={high ? [1, 1.5] : 1} shadows={high ? 'percentage' : false}
      camera={{ near: 0.1, far: 300, fov: FOV, position: [0, 3, 10] }} gl={{ toneMapping: Grade, toneMappingExposure: 1.3 }}
    >
      {!inside && <Dusk high={high} climate={city.climate} reducedMotion={reducedMotion} />}
      <Effects enabled={high} look={inside ? ROOM_LOOK : PLAZA_LOOK} />
      {/* Only step down here. The studio, with its lighter scene, can step back up. */}
      <StudioQuality active={adaptive && high && !paused} high={high} report={reportQuality} />
      <CanvasStatus onFailure={onFailure} />
      <Ears place={inside ?? 'plaza'} paused={paused} />
      <BuildingPicker link={link} />
      <Suspense fallback={null}>
        <Physics timeStep={STEP} colliders={false} updatePriority={AVATAR_FRAME.physics}>
          {!isLate && <HoldScene><CampusArrival high={high} /><AvatarArrival /></HoldScene>}
          {!isLate && <HoldScene><StreetArrival high={high} /></HoldScene>}
          <GroundColliders autoBox={autoBox} />
          <RoomFloor high={high} />
          <group visible={!inside}>
            <Signs post={SIGNPOST} />
            <StudioAsset fallback={null} onFailure={() => undefined}><StreetLife high={high} auto={auto} reducedMotion={reducedMotion} /></StudioAsset>
            <ChahaGlass glass={glass} />
            {buildings.map((building) => <BuildingCollider key={building.id} building={building} />)}
            <StudioAsset fallback={<GreyboxCampus />} onFailure={onArtFailure}>
              <CampusArt high={high} reducedMotion={reducedMotion} />
              {city.activity && <ActivityTower activity={city.activity} reducedMotion={reducedMotion} />}
            </StudioAsset>
          </group>
          {!inside && <PlazaLife high={high} climate={city.climate} reducedMotion={reducedMotion} />}
          {!inside && <PlazaAnswer crowd={crowd} high={high} paused={paused} reducedMotion={reducedMotion} />}
          <Rings crowd={crowd} place={inside ?? 'plaza'} groundAt={inside ? roomFloor : plazaGround} paused={paused} reducedMotion={reducedMotion} />
          <DaylightContext value={daylight}>
            {inside && <Room key={inside} id={inside} high={high} reducedMotion={reducedMotion} onFailure={onRoomFailure} />}
          </DaylightContext>
          <Player input={input} link={link} crowd={crowd} glass={glass} auto={auto} autoBox={autoBox} softShadow={!high} reducedMotion={reducedMotion} />
          <StudioAsset fallback={null} onFailure={() => undefined}>
            <Suspense fallback={null}>
              <Ghosts crowd={crowd} others={others} place={inside ?? 'plaza'} groundAt={inside ? roomFloor : plazaGround} reducedMotion={reducedMotion} />
            </Suspense>
          </StudioAsset>
          <WhenShown place={inside ?? 'plaza'} onShown={onShown} />
          {high && !inside && <WetStoneMirror />}
        </Physics>
      </Suspense>
    </Canvas>
  );
}
