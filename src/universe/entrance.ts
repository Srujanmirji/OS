import { clamp, mix, smoothstep, wrapAngle } from '../character/locomotion.ts';
import type { BuildingId } from './buildings.ts';

/**
 * Walking through a door, as a function of time. No Three.js and no React, so Node can check every frame of it.
 *
 * Positions are in the building's own frame, the same one as its footprint: x to the right as seen from the
 * plaza, y up, and z out through the front, which stands at half the building's depth.
 */

/** A moving leaf. Its node in the campus GLB is `${name}_High` or `${name}_Low`, with the origin on the hinge. */
export type Leaf = { name: string; hinge: readonly [x: number, z: number] };

type Shared = {
  leaves: Leaf[];
  /** Height of the floor at the door, and the stretch of z over which steps climb to it. */
  floor: number;
  climb: readonly [foot: number, top: number];
  /** Front edges of those steps, from the bottom. */
  steps: readonly number[];
  /** Where he passes the leaf, and where the light inside hangs. */
  passX: number;
};
/** Pushed open by its handle. `turn` is the sign that swings the leaf inwards. `handle` is measured from the hinge. */
export type SwingDoor = Shared & { kind: 'swing'; turn: 1 | -1; handle: readonly [x: number, y: number, z: number]; standX: number };
/** Opens by itself: each leaf comes out of its frame, inwards, and slides `travel` metres aside. */
export type SlideDoor = Shared & { kind: 'slide'; travel: number; plug: number };
export type Door = SwingDoor | SlideDoor;

/** Matches the doors in art/source/blender/campus-v2. scripts/check-blender-universe.mjs compares the hinges. */
export const doors: Record<BuildingId, Door> = {
  institute: {
    kind: 'swing', leaves: [{ name: 'Institute_Leaf', hinge: [1.174, 1.73] }], turn: -1, handle: [-1.1255, 1.2, 0.1],
    floor: 0.47, climb: [4.12, 3.22], steps: [4, 3.66, 3.32], standX: 0.24, passX: 0.4,
  },
  company: {
    kind: 'slide', leaves: [{ name: 'Company_LeafL', hinge: [-1.074, 2.93] }, { name: 'Company_LeafR', hinge: [1.074, 2.93] }], travel: 0.98, plug: 0.2,
    floor: 0.05, climb: [4.1, 3.7], steps: [], passX: 0,
  },
  workshop: {
    kind: 'swing', leaves: [{ name: 'Workshop_Leaf', hinge: [0.844, 3.97] }], turn: -1, handle: [-0.7955, 1.2, 0.1],
    floor: 0.03, climb: [5.1, 4.8], steps: [], standX: 0.24, passX: 0.38,
  },
  contact: {
    kind: 'swing', leaves: [{ name: 'Contact_Leaf', hinge: [-0.48, 2.46] }], turn: 1, handle: [0.93, 1.2, 0.095],
    floor: 0.165, climb: [3.72, 3.3], steps: [3.5], standX: 0.26, passX: 0.17,
  },
};

export type Phase = 'approach' | 'reach' | 'open' | 'cover' | 'done';
/** Coming out has no handle to reach for: the door stands open and closes behind him. */
export type Kind = 'enter' | 'leave';
export type Spot = { x: number; z: number; yaw: number; speed: number };

/** One walk through a door. Everything is fixed when it starts, so any moment of it can be worked out by itself. */
export type Passage = {
  id: BuildingId; kind: Kind; from: Spot;
  /** Half the building's depth. */
  front: number;
  /** When each phase begins, in seconds. */
  marks: { reach: number; open: number; cover: number; done: number };
  bend: { x: number; z: number }; to: { x: number; z: number };
  length: number;
};

/** What the canvas draws. Yaw 0 faces the door from outside. */
export type Moment = {
  phase: Phase;
  x: number; y: number; z: number; yaw: number;
  /** 0 shut, 1 wide open. */
  open: number;
  /** How far his hand has gone to the handle: 0 hangs, 1 holds. */
  hand: number;
  /** Light coming out of the doorway, 0 to 1. */
  glow: number;
};

const WIDE = 1.43;
/** Arm's reach in front of the handle. */
const STAND_OFF = 0.4;
const PACE = 2.9;
const GLIDE_PACE = 2.3;
const REACH_TIME = 0.34;
const SQUEEZE = 0.08;
/** Seconds a leaf takes to swing, for each metre from its hinge to its handle. */
const SWING_TIME = 0.88;
const PUSH_PACE = 1.9;
const PUSH_UP = 0.24;
/** The cut to the room comes this long after the leaf starts to move, and the picture darkens before it. */
const THROUGH = 0.86;
export const COVER_TIME = 0.2;
/** Where he lets go: past this the handle is out of reach. */
const LET_GO = 0.5;
const SLIDE_TIME = 0.75;
const SENSOR = 1.9;
const LEAVE_PACE = 2.2;
const CLOSE_AFTER = 0.42;
const CLOSE_TIME = 0.95;

/** 0 to 1, leaving at slope `out` and arriving at slope `into`. */
const hermite = (t: number, out: number, into: number) => t * (t - 1) * (t - 1) * out + t * t * (3 - 2 * t) + t * t * (t - 1) * into;
const bezier = (t: number, a: number, b: number, c: number) => (1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * c;
const turnTo = (from: number, to: number, amount: number) => from + wrapAngle(to - from) * amount;

/** World position of the handle's grip in the building's frame, with the leaf `open`. */
export function handleAt(door: SwingDoor, open: number) {
  const [hinge] = door.leaves;
  const angle = door.turn * WIDE * open;
  const [x, y, z] = door.handle;
  return {
    x: hinge!.hinge[0] + x * Math.cos(angle) + z * Math.sin(angle), y: door.floor + y,
    z: hinge!.hinge[1] - x * Math.sin(angle) + z * Math.cos(angle),
  };
}

/** Where a leaf's node stands, relative to closed. */
export function leafPose(door: Door, index: number, open: number) {
  if (door.kind === 'swing') return { x: 0, z: 0, yaw: door.turn * WIDE * open };
  const side = index ? 1 : -1;
  return { x: side * door.travel * smoothstep(open, 0.18, 1), z: -door.plug * smoothstep(open, 0, 0.3), yaw: 0 };
}

/** The hand on the handle's side, so that the arm does not cross his body. */
export const handOf = ({ turn }: SwingDoor) => (turn === 1 ? 'R' : 'L');

const leafZ = ({ leaves }: Door) => leaves[0]!.hinge[1];

function measure({ x, z }: Spot, bend: { x: number; z: number }, to: { x: number; z: number }) {
  let length = 0;
  let [px, pz] = [x, z];
  for (let step = 1; step <= 16; step += 1) {
    const [nx, nz] = [bezier(step / 16, x, bend.x, to.x), bezier(step / 16, z, bend.z, to.z)];
    length += Math.hypot(nx - px, nz - pz);
    [px, pz] = [nx, nz];
  }
  return Math.max(length, 0.01);
}

export function startEntering(id: BuildingId, front: number, from: Spot): Passage {
  const door = doors[id];
  const to = door.kind === 'swing'
    ? { x: door.standX, z: handleAt(door, 0).z + STAND_OFF }
    : { x: 0, z: leafZ(door) - 0.85 };
  // Line up with the opening before the first step, clear of rails and jambs.
  const bend = { x: to.x, z: Math.max(to.z, Math.min(front + 0.9, mix(from.z, to.z, 0.3))) };
  const length = measure(from, bend, to);
  const turning = 0.28 * Math.abs(wrapAngle(from.yaw)) / Math.PI;
  if (door.kind === 'slide') {
    const done = 0.3 + turning + length / GLIDE_PACE;
    return { id, kind: 'enter', front, from, to, bend, length, marks: { reach: done, open: 0, cover: done - COVER_TIME, done } };
  }
  const walk = clamp(0.3 + turning + length / PACE, 0.45, 2.6);
  const open = walk + SQUEEZE;
  return {
    id, kind: 'enter', front, from, to, bend, length,
    marks: { reach: Math.max(0, walk - REACH_TIME), open, cover: open + THROUGH - COVER_TIME, done: open + THROUGH },
  };
}

/** From just inside the open door to `goal`, the usual spot outside it. */
export function startLeaving(id: BuildingId, front: number, goal: { x: number; z: number }): Passage {
  const door = doors[id];
  const from = { x: door.passX, z: leafZ(door) - 0.35, yaw: Math.PI, speed: LEAVE_PACE };
  const bend = { x: door.passX, z: mix(from.z, goal.z, 0.6) };
  const length = measure(from, bend, goal);
  const done = Math.max(CLOSE_AFTER + CLOSE_TIME, length / LEAVE_PACE + 0.35);
  return { id, kind: 'leave', front, from, to: goal, bend, length, marks: { reach: done, open: 0, cover: done, done } };
}

/** On a later visit the walk is known, so it opens on his hand at the door. */
const RETURNING = 0.9;
export const returningAt = ({ marks }: Passage) => Math.max(0, marks.done - RETURNING);

export function phaseAt({ marks }: Passage, time: number): Phase {
  if (time >= marks.done) return 'done';
  if (time >= marks.cover) return 'cover';
  if (time >= marks.open && marks.open > 0) return 'open';
  return time >= marks.reach ? 'reach' : 'approach';
}

/** Height of the ground he walks on, climbing any steps as one even slope. `outside` is the height in front of them. */
export const groundAt = ({ floor, climb: [foot, top] }: Door, z: number, outside: number) => mix(outside, floor, clamp((foot - z) / (foot - top), 0, 1));

/** Height of the tread under one foot. */
export function treadAt(door: Door, z: number, outside: number) {
  if (!door.steps.length) return groundAt(door, z, outside);
  const climbed = door.steps.filter((edge) => z < edge).length;
  return climbed ? door.floor * climbed / door.steps.length : outside;
}

/** Time at which a sliding door's sensor sees him. */
function sensed(passage: Passage) {
  const { from, bend, to, length, marks } = passage;
  const far = leafZ(doors[passage.id]) + SENSOR;
  for (let step = 0; step <= 30; step += 1) {
    const time = marks.done * step / 30;
    if (bezier(hermite(step / 30, Math.min(2, from.speed * marks.done / length), 1), from.z, bend.z, to.z) <= far) return time;
  }
  return 0;
}

export function momentOf(passage: Passage, time: number, outside = 0): Moment {
  const { from, bend, to, length, marks, kind } = passage;
  const door = doors[passage.id];
  const at = clamp(time, 0, marks.done);
  const phase = phaseAt(passage, time);
  const along = (t: number) => ({ x: bezier(t, from.x, bend.x, to.x), z: bezier(t, from.z, bend.z, to.z) });
  /** The way the path runs at `t`, as a yaw. */
  const heading = (t: number) => Math.atan2(
    -mix(bend.x - from.x, to.x - bend.x, t), -mix(bend.z - from.z, to.z - bend.z, t));

  if (kind === 'leave') {
    const walk = length / LEAVE_PACE + 0.35;
    const t = hermite(clamp(at / walk, 0, 1), Math.min(3, LEAVE_PACE * walk / length), 0);
    const { x, z } = along(t);
    const open = 1 - smoothstep(at, CLOSE_AFTER, CLOSE_AFTER + CLOSE_TIME);
    return { phase, x, z, y: groundAt(door, z, outside), yaw: turnTo(heading(t), Math.PI, smoothstep(t, 0.5, 1)), open, hand: 0, glow: open };
  }

  if (door.kind === 'slide') {
    const t = hermite(at / marks.done, Math.min(2, from.speed * marks.done / length), 1);
    const { x, z } = along(t);
    const seen = sensed(passage);
    const open = smoothstep(at, seen, seen + SLIDE_TIME);
    const yaw = turnTo(turnTo(from.yaw, heading(t), smoothstep(at, 0, 0.45)), 0, smoothstep(t, 0.45, 0.8));
    return { phase, x, z, y: groundAt(door, z, outside), yaw, open, hand: 0, glow: open };
  }

  const walk = marks.open - SQUEEZE;
  const t = hermite(clamp(at / walk, 0, 1), Math.min(3, from.speed * walk / length), 0);
  const { x, z } = along(t);
  const yaw = turnTo(turnTo(from.yaw, heading(t), smoothstep(at, 0, 0.4)), 0, smoothstep(at, walk * 0.5, walk));
  const pushing = Math.max(0, at - marks.open);
  const open = smoothstep(pushing, 0, SWING_TIME * Math.abs(door.handle[0]));
  // He leans into the door as it gives, then walks on through at a steady pace.
  const rolling = pushing;
  const through = PUSH_PACE * (rolling < PUSH_UP ? rolling * rolling / (2 * PUSH_UP) : rolling - PUSH_UP / 2);
  return {
    phase, x: mix(x, door.passX, smoothstep(pushing, 0.02, 0.62)), z: z - through, y: groundAt(door, z - through, outside), yaw, open,
    hand: smoothstep(at, marks.reach, walk) * (1 - smoothstep(open, LET_GO, LET_GO + 0.3)), glow: open,
  };
}

/** The last steps into a room: metres still to go before the usual arrival point. */
const WALK_IN = 1.35;
export const WALK_IN_TIME = 1;
export const walkInLeft = (time: number) => WALK_IN * (1 - hermite(clamp(time / WALK_IN_TIME, 0, 1), PUSH_PACE * WALK_IN_TIME / WALK_IN, 0));
