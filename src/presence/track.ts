import { PLACES } from '../../relay/room';
import type { Stand } from '../../relay/room';
import { seatOf } from '../universe/chaha';

export type PlaceName = typeof PLACES[number];
type Sample = { at: number; place: PlaceName; x: number; z: number; yaw: number };
export type Track = Sample[];

/** Seconds are too coarse here: all times are in milliseconds. */
export const SEND_EVERY = 125;
/** Drawn this far behind, so there is nearly always a next position to walk towards. */
export const DELAY = 240;
/** Nobody walks this far between two messages. He travelled by the map. */
const LEAP = 4;

/** Metres a second. Anyone faster is on his way past. */
const SETTLED = 0.3;

/** Nobody says that he sits. It shows in where he is, so the relay need not know of seats. */
export function isSeated({ place, x, z, yaw }: Sample, speed: number) {
  return place === 'plaza' && speed < SETTLED && seatOf(x, z, yaw) !== null;
}

/** Adds what the relay said. A visitor who stood still sent nothing, so his walk begins now and not when he stopped. */
export function follow(track: Track, [index, x, z, yaw]: Readonly<Stand>, now: number) {
  const place = PLACES[index]!;
  const last = track.at(-1);
  if (last && now - last.at > SEND_EVERY * 2) track.push({ ...last, at: now - SEND_EVERY });
  track.push({ at: now, place, x, z, yaw });
  while (track.length > 2 && track[1]!.at < now - DELAY * 4) track.shift();
}

export function whereAt(track: Track, now: number): Sample | null {
  const time = now - DELAY;
  const index = track.findIndex(({ at }) => at > time);
  if (index === -1) return track.at(-1) ?? null;
  const [from, to] = [track[index - 1], track[index]!];
  if (!from) return to;
  if (from.place !== to.place || Math.hypot(to.x - from.x, to.z - from.z) > LEAP) return from;
  const share = (time - from.at) / (to.at - from.at);
  const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return { at: time, place: from.place, x: from.x + (to.x - from.x) * share, z: from.z + (to.z - from.z) * share, yaw: from.yaw + turn * share };
}
