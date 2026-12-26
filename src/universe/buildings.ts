import type { Point } from '../world/room';
import type { TourShot } from './tour';

export type BuildingId = 'institute' | 'company' | 'workshop' | 'contact';

export type Building = {
  id: BuildingId;
  title: string;
  label: string;
  /** Centre of the footprint on the ground. */
  position: Point;
  size: Point;
  color: string;
  /** Rotation about Y so the door faces the plaza. */
  facing: number;
};

const RING = 22;

export const buildings: Building[] = [
  { id: 'institute', title: 'Institute', label: 'School and college', position: [0, 0, -RING], size: [13, 9.45, 8], color: '#8a6f5a', facing: 0 },
  { id: 'company', title: 'Company', label: 'Work experience', position: [RING, 0, 0], size: [8, 19, 8], color: '#55606e', facing: -Math.PI / 2 },
  { id: 'workshop', title: 'Workshop', label: 'Projects', position: [-RING, 0, 0], size: [12, 7.6, 10], color: '#6c5d48', facing: Math.PI / 2 },
  { id: 'contact', title: 'Contact', label: 'Get in touch', position: [0, 0, RING], size: [7, 5.4, 7], color: '#4f5d57', facing: Math.PI },
];

// Terrain coordinates feed both Blender placement and the Rapier trunk colliders.
export const planting = [-13.5, 13.5].flatMap((x) =>
  [-13.5, 13.5].flatMap((z) =>
    ([[0, 0], [-2, -2], [2, 2], [2, -2]] as const).map(([dx, dz]) => [x + dx, z + dz] as const),
  ),
);

/** Lamp posts around the plaza ring, clear of the four paths. */
export const lamps = [[-5.6, -5.6], [5.6, -5.6], [-5.6, 5.6], [5.6, 5.6]] as const;

export const buildingById = Object.fromEntries(buildings.map((building) => [building.id, building])) as Record<BuildingId, Building>;

/** Ground point just outside the door, on the plaza side. */
export function doorstep({ position: [x, , z], size: [, , depth], facing }: Building, gap = 1.6): Point {
  const reach = depth / 2 + gap;
  return [x + Math.sin(facing) * reach, 0, z + Math.cos(facing) * reach];
}

export const DOOR_RADIUS = 2.6;

export function nearestDoor(x: number, z: number): BuildingId | null {
  let best: BuildingId | null = null;
  let bestDistance = DOOR_RADIUS;
  for (const building of buildings) {
    const [dx, , dz] = doorstep(building);
    const distance = Math.hypot(dx - x, dz - z);
    if (distance < bestDistance) {
      best = building.id;
      bestDistance = distance;
    }
  }
  return best;
}

/** Commands and proximity updates shared by the canvas and its DOM controls. */
export type UniverseLink = {
  destination: { id: BuildingId; inside: boolean; walk?: boolean } | null;
  /** A building whose door he should walk up to and open. The canvas answers with `covering` and then `entered`. */
  entrance: BuildingId | null;
  /** He is through the door, so the picture may darken. */
  covering: () => void;
  /** Time to cut to the room. `walk` is false if there was no door to go through. */
  entered: (walk: boolean) => void;
  /** What the visitor can use inside a room: an exhibit title, the exit, or nothing. */
  spot: (spot: string | null) => void;
  near: (id: BuildingId | null) => void;
  arrived: (id: BuildingId) => void;
  /** What the page asks of the chaha bench: sit down, get up, or be beside it at once. */
  bench: 'sit' | 'rise' | 'cut' | null;
  /** He stands where he can sit down. */
  offered: (isOffered: boolean) => void;
  /** He has his glass, or he is on his feet again. */
  sat: (state: 'seated' | 'stood') => void;
  /** What the page asks of the auto. Getting out is always at once, and leaves the auto and him at its stand. */
  auto: 'drive' | 'go' | 'stop' | 'out' | null;
  /** He stands at one of the parked auto's doors. */
  autoOffered: (isOffered: boolean) => void;
  /** He is out of the auto, whether or not the page asked. */
  leftAuto: () => void;
  /** The shot of the guided tour being filmed. It has the camera to itself. */
  tour: TourShot | null;
  /** That shot has run its time. */
  toured: () => void;
  pick: ((x: number, y: number) => BuildingId | null) | null;
};
