import { CuboidCollider, RigidBody } from '@react-three/rapier';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { SpotLight } from 'three';
import type { Camera, Group } from 'three';
import type { Point } from '../../world/room';
import { StudioAsset } from '../../world/StudioAsset';
import { buildings } from '../buildings';
import type { BuildingId } from '../buildings';
import { Company } from './Company';
import { Contact } from './Contact';
import { Institute } from './Institute';
import { preloadRoom } from './shellFiles';
import type { Interior } from './types';
import { Workshop } from './Workshop';

export const interiors: Record<BuildingId, Interior> = {
  institute: Institute, company: Company, workshop: Workshop, contact: Contact,
};

/** Rooms sit far below the plaza, so neither can be seen or bumped into from the other. */
export const ROOM_FLOOR = -60;
const ARRIVAL_GAP = 3.4;
const EXIT_RADIUS = 1.3;
const WALL = 0.2;
const FLOOR_HALF = 12;

/** Where a visitor stands after coming through the door. */
export function arrivalPoint({ size: [, , depth] }: Interior): Point {
  return [0, ROOM_FLOOR, depth / 2 - ARRIVAL_GAP];
}

/** A display counts as this many metres further away once it is outside about 35 degrees of the view. */
const OUT_OF_VIEW = 3;
const VIEW_EDGE = Math.cos(0.61);

/** The title of the exhibit being read, 'exit' at the way out, or null. `yaw` is the camera's heading. */
export function spotAt({ size: [, , depth], exhibits }: Interior, x: number, z: number, yaw?: number): string | null {
  if (Math.hypot(x, z - depth / 2) < EXIT_RADIUS) return EXIT;
  let best: string | null = null;
  let bestScore = Infinity;
  for (const { title, position, radius, display } of exhibits) {
    const distance = Math.hypot(position[0] - x, position[2] - z);
    if (distance >= radius) continue;
    let score = distance;
    if (display && yaw !== undefined) {
      const [dx, dz] = [display[0] - x, display[2] - z];
      const ahead = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
      if (ahead < VIEW_EDGE * Math.hypot(dx, dz)) score += OUT_OF_VIEW;
    }
    if (score < bestScore) {
      best = title;
      bestScore = score;
    }
  }
  return best;
}

export const EXIT = 'exit';

/** The plaza's own files and first frames come before any room's. */
const PRELOAD_DELAY = 1500;

/** Fetches every room while the visitor is still outside, one at a time and always the nearest first. */
async function preloadRooms(high: boolean, camera: Camera, wanted: () => boolean) {
  const away = ({ position }: (typeof buildings)[number]) => Math.hypot(position[0] - camera.position.x, position[2] - camera.position.z);
  const waiting = [...buildings];
  while (waiting.length && wanted()) {
    waiting.sort((a, b) => away(b) - away(a));
    await preloadRoom(waiting.pop()!.id, high);
  }
}

/** Always present, so arriving a frame before the room itself never means falling. */
export function RoomFloor({ high }: { high: boolean }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    let mounted = true;
    const timer = window.setTimeout(() => { void preloadRooms(high, camera, () => mounted); }, PRELOAD_DELAY);
    return () => {
      mounted = false;
      window.clearTimeout(timer);
    };
  }, [camera, high]);
  return (
    <RigidBody type="fixed" colliders={false}>
      <CuboidCollider args={[FLOOR_HALF, 0.1, FLOOR_HALF]} position={[0, ROOM_FLOOR - 0.1, 0]} />
    </RigidBody>
  );
}

export function Room({ id, high, reducedMotion, onFailure }: {
  id: BuildingId; high: boolean; reducedMotion: () => boolean; onFailure: () => void;
}) {
  const { size: [width, height, depth], solids, Scene } = interiors[id];
  const [x, y, z] = [width / 2, height / 2, depth / 2];
  const root = useRef<Group>(null);
  // A spotlight's target starts outside the scene, so it would aim at the plaza overhead.
  useLayoutEffect(() => {
    const lights: SpotLight[] = [];
    root.current?.traverse((object) => { if (object instanceof SpotLight && !object.target.parent) lights.push(object); });
    lights.forEach((light) => light.parent?.add(light.target));
  }, [id, high]);
  return (
    <group ref={root} position={[0, ROOM_FLOOR, 0]}>
      <RigidBody type="fixed" colliders={false}>
        {[-1, 1].map((side) => (
          <group key={side}>
            <CuboidCollider args={[WALL, y, z + WALL * 2]} position={[side * (x + WALL), y, 0]} />
            <CuboidCollider args={[x, y, WALL]} position={[0, y, side * (z + WALL)]} />
          </group>
        ))}
        <CuboidCollider args={[x, WALL, z]} position={[0, height + WALL, 0]} />
        {solids.map(({ half, position, turn = 0 }) => <CuboidCollider key={position.join()} args={half} position={position} rotation={[0, turn, 0]} />)}
      </RigidBody>
      <StudioAsset fallback={null} onFailure={onFailure}>
        <Scene high={high} reducedMotion={reducedMotion} />
      </StudioAsset>
    </group>
  );
}
