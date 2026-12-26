import { clamp, mix, smoothstep, wrapAngle } from '../character/locomotion.ts';
import { timing } from '../interactions/sequence.ts';
import { CAPSULE_RADIUS } from '../world/room.ts';
import type { Spot } from './entrance.ts';
import { STALL } from './street.ts';

/**
 * Sitting down for a glass of chaha, as a function of time. No Three.js and no React, so Node can check every frame of it.
 *
 * Positions are in the world. The bench faces the plaza, so whoever sits on it has a yaw of half a turn. The two
 * seats mirror each other: each is entered from its own end of the bench and shares the table between them.
 */

type Place = { x: number; z: number };
type Box = { x: number; z: number; halfX: number; halfZ: number };

export type SeatId = 'path' | 'far';
type Seat = Place & {
  /** The end he steps in from: 1 is +X, the side of the Institute path. */
  end: 1 | -1;
  clip: 'SitDownLeft' | 'SitDown';
  /** The hand on the table's side. */
  hand: 'L' | 'R';
};

/** His hands swing 0.38 m out as he sits down, so the table stands 0.4 m from both seats. That sets the bench's length. */
export const BENCH = { x: -5.53, z: -12.5, halfX: 0.77, halfZ: 0.16, top: 0.46 };
export const TABLE = { x: -5.53, z: -12.24, halfX: 0.13, halfZ: 0.13, top: 0.66 };
export const seats: Record<SeatId, Seat> = {
  path: { x: -5, z: BENCH.z, end: 1, clip: 'SitDownLeft', hand: 'R' },
  far: { x: -6.06, z: BENCH.z, end: -1, clip: 'SitDown', hand: 'L' },
};
export const SEAT_YAW = Math.PI;

/** How far to the side of the seat the sit-down clips start. */
const STEP_IN = 0.64;
/** Where he starts and ends, beside the open end of the bench. */
export const besideSeat = (id: SeatId): Place => ({ x: seats[id].x + seats[id].end * STEP_IN, z: seats[id].z });

/** The seat a figure is on, from the place and heading that others receive. */
export function seatOf(x: number, z: number, yaw: number): SeatId | null {
  if (Math.abs(wrapAngle(yaw - SEAT_YAW)) > 0.2) return null;
  return (['path', 'far'] as const).find((id) => Math.hypot(x - seats[id].x, z - seats[id].z) < 0.06) ?? null;
}

const solids: Box[] = [
  BENCH, TABLE,
  { x: STALL.position[0], z: STALL.position[2], halfX: STALL.half[0], halfZ: STALL.half[2] },
];
/** A little under his real radius, or standing against the bench would count as standing in it. */
const BODY = CAPSULE_RADIUS - 0.01;

function crosses(from: Place, to: Place, { x, z, halfX, halfZ }: Box) {
  let [enter, leave] = [0, 1];
  for (const [start, end, low, high] of [
    [from.x, to.x, x - halfX - BODY, x + halfX + BODY], [from.z, to.z, z - halfZ - BODY, z + halfZ + BODY],
  ] as const) {
    if (start === end) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const [a, b] = [(low - start) / (end - start), (high - start) / (end - start)];
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  }
  return enter < leave;
}
const isClear = (from: Place, to: Place) => !solids.some((solid) => crosses(from, to, solid));

/** How far in front of the bench he walks when he goes round to its other end. */
const FRONT = -11.5;
const inFrontOf = (id: SeatId): Place => ({ x: besideSeat(id).x, z: FRONT });

const OFFER = 1.5;
/** The offer holds on a little further out, so that the button does not flicker at the edge. */
const KEEP_OFFER = 1.7;

/**
 * The seat to offer from where he stands, or null away from both ends of the bench. `taken` lists the seats others
 * are on. He gets the free one if there is one, and shares if not: nobody is refused.
 */
export function offerSeat(from: Place, taken: readonly SeatId[] = [], wasOffered = false): SeatId | null {
  const range = wasOffered ? KEEP_OFFER : OFFER;
  const near = (['path', 'far'] as const).find((id) => {
    const spot = besideSeat(id);
    return Math.hypot(from.x - spot.x, from.z - spot.z) < range && isClear(from, spot);
  });
  if (!near) return null;
  const other = near === 'path' ? 'far' : 'path';
  return taken.includes(near) && !taken.includes(other) && isClear(from, inFrontOf(near)) ? other : near;
}

const PACE = 1.6;
const STEP = 0.05;
/** Seconds to turn on the spot by `angle`. */
const turnTime = (angle: number) => 0.3 + 0.5 * Math.abs(wrapAngle(angle)) / Math.PI;
const CORNER = 0.4;

/** One point of his walk. `yaw` never wraps, so that it can be blended. */
type Waypoint = Place & { yaw: number };

/** The way to the seat's open end: straight, or round the front of the bench with the corners cut. */
function route(id: SeatId, from: Spot): { path: Waypoint[]; length: number } {
  const spot = besideSeat(id);
  const corner = inFrontOf(id);
  const points: Place[] = isClear(from, spot) ? [from, spot]
    : isClear(from, corner) ? [from, corner, spot]
      : [from, inFrontOf(id === 'path' ? 'far' : 'path'), corner, spot];
  const line: Place[] = [from];
  const go = (to: Place) => {
    const start = line.at(-1)!;
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - start.x, to.z - start.z) / STEP));
    for (let step = 1; step <= steps; step += 1) line.push({ x: mix(start.x, to.x, step / steps), z: mix(start.z, to.z, step / steps) });
  };
  points.slice(1, -1).forEach((bend, index) => {
    const [before, after] = [points[index]!, points[index + 2]!];
    const cut = (to: Place) => {
      const share = Math.min(0.5, CORNER / Math.max(0.01, Math.hypot(to.x - bend.x, to.z - bend.z)));
      return { x: mix(bend.x, to.x, share), z: mix(bend.z, to.z, share) };
    };
    const [into, out] = [cut(before), cut(after)];
    go(into);
    for (let step = 1; step <= 12; step += 1) {
      const t = step / 12;
      line.push({ x: mix(mix(into.x, bend.x, t), mix(bend.x, out.x, t), t), z: mix(mix(into.z, bend.z, t), mix(bend.z, out.z, t), t) });
    }
  });
  go(spot);

  // Even steps along the line, each looking a little ahead and behind for its heading.
  const lengths = line.map(() => 0);
  for (let index = 1; index < line.length; index += 1) {
    lengths[index] = lengths[index - 1]! + Math.hypot(line[index]!.x - line[index - 1]!.x, line[index]!.z - line[index - 1]!.z);
  }
  const length = lengths.at(-1)!;
  const at = (distance: number): Place => {
    const next = Math.max(1, lengths.findIndex((value) => value >= clamp(distance, 0, length)));
    const span = lengths[next]! - lengths[next - 1]!;
    const share = span ? (clamp(distance, 0, length) - lengths[next - 1]!) / span : 1;
    return { x: mix(line[next - 1]!.x, line[next]!.x, share), z: mix(line[next - 1]!.z, line[next]!.z, share) };
  };
  const count = Math.max(1, Math.ceil(length / STEP));
  let yaw = from.yaw;
  const path = Array.from({ length: count + 1 }, (_, index) => {
    const distance = length * index / count;
    const [behind, ahead] = [at(distance - 0.2), at(distance + 0.2)];
    // A shuffle of a few centimetres is not worth turning for.
    if (length > 0.3) yaw += wrapAngle(Math.atan2(behind.x - ahead.x, behind.z - ahead.z) - yaw);
    return { ...at(distance), yaw };
  });
  return { path, length };
}

/** One sit, fixed when it starts, so any moment of it can be worked out by itself. `leaveAt` is when he was told to get up. */
export type Visit = {
  seat: SeatId; from: Spot;
  path: Waypoint[]; length: number;
  /** When he starts to sit down, in seconds. */
  sitAt: number;
  leaveAt: number | null;
};

export function startSitting(seat: SeatId, from: Spot): Visit {
  const { path, length } = route(seat, from);
  return { seat, from, path, length, sitAt: turnTime(SEAT_YAW - path.at(-1)!.yaw) + length / PACE, leaveAt: null };
}

/** He sits with the glass in his hand by now. */
export const settledAt = ({ sitAt }: Visit) => sitAt + timing.sit + REACH + LIFT;

/** Told to get up, at any moment. Telling him twice changes nothing. */
export const startRising = (visit: Visit, time: number): Visit => (visit.leaveAt === null ? { ...visit, leaveAt: time } : visit);

/** Fits `AvatarPose['glass']`: the glass's centre in the world, its lean towards the mouth, and how far the hand holds it. */
export type Glass = { hand: 'L' | 'R'; x: number; y: number; z: number; tilt: number; amount: number };

export type SitPhase = 'walk' | 'sit' | 'drink' | 'putBack' | 'stand' | 'done';
export type SitMoment = {
  phase: SitPhase;
  /** His place on the floor and his heading. Others receive the same ones. */
  x: number; z: number; yaw: number;
  clip: Seat['clip'];
  /** 0 to 1 through `clip`, and through the drop to the seat: `avatarSeatOffset(sit, BENCH.top)`. */
  sit: number;
  /** Draw it for the whole visit. At amount 0 it stands on the table. */
  glass: Glass;
  over: boolean;
};

/** Where the glass's centre goes, seen from the seat: `side` towards the table, `ahead` of him, and height. */
type Held = { side: number; ahead: number; y: number; tilt: number };
const ON_TABLE: Held = { side: 0.44, ahead: 0.3, y: TABLE.top + 0.04, tilt: 0 };
const AT_REST: Held = { side: 0.1, ahead: 0.36, y: 0.76, tilt: 0 };
/** The rim touches his lips. */
const AT_LIPS: Held = { side: 0, ahead: 0.273, y: 1.132, tilt: 0.6 };
/** It swings out on the way, clear of his chest and face, by this share of the distance. */
const SWING_OUT = 0.12;

const REACH = 0.6;
const LIFT = 0.75;
/** Each sip takes one PERIOD, and starts a little earlier or later in it than the last. */
const PERIOD = 6;
const RAISE = 0.9;
const SIP = 0.8;
/** Seconds to put the glass back, for each metre it is away, and to let go of it. */
const PUT_BACK = 1.9;
const LET_GO = 0.6;

const smooth = (time: number, length: number) => (length > 0 ? smoothstep(time / length, 0, 1) : 1);
/** 0 to 1, leaving at slope `out` and arriving at rest. */
const arrive = (t: number, out: number) => t * (t - 1) * (t - 1) * out + t * t * (3 - 2 * t);

const between = (a: Held, b: Held) => Math.hypot(a.side - b.side, a.ahead - b.ahead, a.y - b.y);
const carry = (from: Held, to: Held, amount: number, tilt = amount): Held => ({
  side: mix(from.side, to.side, amount),
  ahead: mix(from.ahead, to.ahead, amount) + SWING_OUT * between(from, to) * Math.sin(Math.PI * amount),
  y: mix(from.y, to.y, amount), tilt: mix(from.tilt, to.tilt, tilt),
});

function sipping(time: number): Held {
  const index = Math.floor(time / PERIOD);
  const since = time - index * PERIOD - 0.7 - 1.8 * ((index + 1) * 0.618 % 1);
  const raised = smooth(since, RAISE) * (1 - smooth(since - RAISE - SIP, RAISE));
  return carry(AT_REST, AT_LIPS, raised, smoothstep(raised, 0.6, 1));
}

type Body = { phase: SitPhase; x: number; z: number; yaw: number; sit: number; held: Held; amount: number };

/** The visit as if he never got up. */
function staying(visit: Visit, time: number): Body {
  const { seat, from, path, length, sitAt } = visit;
  const { x, z, end } = seats[seat];
  if (time < sitAt) {
    const along = arrive(clamp(time / sitAt, 0, 1), Math.min(3, from.speed * sitAt / Math.max(length, 0.01))) * (path.length - 1);
    const index = Math.min(path.length - 2, Math.floor(along));
    const [here, next, share] = [path[index]!, path[index + 1]!, along - index];
    const heading = mix(from.yaw, mix(here.yaw, next.yaw, share), smooth(time, turnTime(path[0]!.yaw - from.yaw)));
    const last = path.at(-1)!.yaw;
    const facing = last + wrapAngle(SEAT_YAW - last);
    const turning = turnTime(SEAT_YAW - last);
    return {
      phase: 'walk', x: mix(here.x, next.x, share), z: mix(here.z, next.z, share),
      yaw: mix(heading, facing, smooth(time - sitAt + turning, turning)), sit: 0, held: ON_TABLE, amount: 0,
    };
  }
  const sit = clamp((time - sitAt) / timing.sit, 0, 1);
  // The clips plant his feet for exactly this slide, so it keeps their even pace.
  const body = { x: x + end * STEP_IN * (1 - sit), z, yaw: SEAT_YAW, sit };
  const drinking = time - sitAt - timing.sit;
  if (drinking < 0) return { ...body, phase: 'sit', held: ON_TABLE, amount: 0 };
  const lifting = drinking - REACH;
  return {
    ...body, phase: 'drink', amount: smooth(drinking, REACH),
    held: lifting < LIFT ? carry(ON_TABLE, AT_REST, smooth(lifting, LIFT)) : sipping(lifting - LIFT),
  };
}

/** Puts the glass back from wherever it is, then plays the sit-down clip backwards. */
function rising(visit: Visit, leaveAt: number, time: number): Body {
  const start = staying(visit, leaveAt);
  if (start.phase === 'walk') return { ...start, phase: 'done' };
  const { held, amount } = start;
  const putBack = between(held, ON_TABLE) * PUT_BACK;
  const letGo = amount * LET_GO;
  const since = time - leaveAt;
  if (since < putBack + letGo) {
    return {
      ...start, phase: 'putBack', held: carry(held, ON_TABLE, smooth(since, putBack)),
      amount: amount * (1 - smooth(since - putBack, letGo)),
    };
  }
  const sit = Math.max(0, start.sit - (since - putBack - letGo) / timing.sit);
  const { x, end } = seats[visit.seat];
  return { ...start, phase: sit ? 'stand' : 'done', x: x + end * STEP_IN * (1 - sit), sit, held: ON_TABLE, amount: 0 };
}

/** With reduced motion he is simply seated with the glass in his hand, and then simply beside the bench. */
function still({ seat, leaveAt }: Visit): Body {
  const shared = { z: seats[seat].z, yaw: SEAT_YAW };
  return leaveAt === null
    ? { ...shared, phase: 'drink', x: seats[seat].x, sit: 1, held: AT_REST, amount: 1 }
    : { ...shared, phase: 'done', x: besideSeat(seat).x, sit: 0, held: ON_TABLE, amount: 0 };
}

/** `ground` is the height of the floor at the bench. */
export function sitMoment(visit: Visit, time: number, reduced = false, ground = 0): SitMoment {
  const { leaveAt, seat } = visit;
  const { held, amount, ...body } = reduced ? still(visit)
    : leaveAt !== null && time >= leaveAt ? rising(visit, leaveAt, time) : staying(visit, Math.max(0, time));
  const { x, z, end, clip, hand } = seats[seat];
  return {
    ...body, clip, over: body.phase === 'done',
    glass: { hand, x: x - end * held.side, y: ground + held.y, z: z + held.ahead, tilt: held.tilt, amount },
  };
}
