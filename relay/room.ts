/**
 * What the relay does with each message, without anything of Cloudflare's, so the site's tests can run it too.
 * It passes on where people stand and when they chime, and remembers nothing once they have gone.
 */

export const PLACES = ['plaza', 'institute', 'company', 'workshop', 'contact'] as const;
/** The site has this many colours of light. They go by number. */
export const AURAS = 5;
/** Place, metres east, metres south, which way he faces in radians, and his colour. Older pages send no colour. */
export type Stand = [place: number, x: number, z: number, yaw: number, aura?: number];
/** A chime is this one word. Where it rings is where the relay last heard he stands. */
export const RING = 'ring';
/** Told on arrival. A page sends colours and chimes only to a relay that knows them, because an older one hangs up. */
export const VERSION = 2;
export type FromRelay =
  | ['all', people: [id: number, ...stand: Stand][], version?: number]
  | ['at', id: number, ...stand: Stand]
  | ['bye', id: number]
  | ['ring', id: number]
  /** Two or more chimed together in the middle of the plaza. */
  | ['pulse'];

/** Kept with the connection, for as long as it lasts. */
export type Note = { id: number; stand: Stand | null; heardAt: number; budget: number; rangAt: number;
  /** The last chime, if it was near the middle. Where he has walked since makes no difference. */
  rangNearAt: number; pulsedAt: number };
export type Peer = { note: Note; save: (note: Note) => void; send: (text: string) => void; close: (code: number, reason: string) => void };

export const MOST_PEOPLE = 32;
export const TOO_MANY = 1013;
const REFUSED = 1008;
/** The site sends 8 a second at most. */
const PER_SECOND = 12;
const BURST = 24;
const LONGEST = 64;
/** Half the width of the plaza and of the largest room. */
const EDGE = { plaza: 42, room: 13 };

/** Milliseconds between two chimes of one person, and within which two people chime together. */
export const RING_GAP = 1200;
export const TOGETHER = 4000;
/** The plaza answers this seldom, however many chime. */
export const PULSE_GAP = 12_000;
/** Metres from the middle of the plaza. The four lamps stand at its edge. */
export const CENTRE = 8;

const round = (value: number) => Math.round(value * 100) / 100;

/** Null for anything but four sensible numbers and perhaps a colour. Nothing a visitor sends is ever passed on as text. */
export function readStand(text: unknown): Stand | null {
  if (typeof text !== 'string' || text.length > LONGEST) return null;
  let given: unknown;
  try {
    given = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(given) || given.length < 4 || given.length > 5 || !given.every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
  const [place, x, z, yaw, aura] = given as Stand;
  if (!Number.isInteger(place) || place < 0 || place >= PLACES.length) return null;
  if (aura !== undefined && (!Number.isInteger(aura) || aura < 0 || aura >= AURAS)) return null;
  const edge = place ? EDGE.room : EDGE.plaza;
  if (Math.abs(x) > edge || Math.abs(z) > edge || Math.abs(yaw) > 1000) return null;
  const heading = round(Math.atan2(Math.sin(yaw), Math.cos(yaw)));
  return aura === undefined ? [place, round(x), round(z), heading] : [place, round(x), round(z), heading, aura];
}

/** `*` in a pattern stands for one part of a host name. */
export const isWelcome = (origin: string | null, patterns: string) => origin !== null && patterns.split(',').some((pattern) =>
  new RegExp(`^${pattern.trim().split('*').map((part) => part.replace(/[^\w]/g, '\\$&')).join('[a-z0-9-]+')}$`).test(origin));

const tell = (peers: Iterable<Peer>, message: FromRelay) => {
  const text = JSON.stringify(message);
  for (const peer of peers) peer.send(text);
};

export const newNote = (now: number): Note => ({ id: 1 + Math.floor(Math.random() * 2 ** 31), stand: null, heardAt: now, budget: BURST, rangAt: -Infinity, rangNearAt: -Infinity, pulsedAt: -Infinity });

export function join(me: Peer, others: Peer[]) {
  tell([me], ['all', others.flatMap(({ note: { id, stand } }) => stand ? [[id, ...stand] as [number, ...Stand]] : []), VERSION]);
}

/** Tells those in the same place. What a peer's `note` holds is from before any `save`, so each note is saved once. */
function ring(me: Peer, others: Peer[], now: number) {
  const { note } = me;
  if (!note.stand || now - note.rangAt < RING_GAP) return;
  const [place, x, z] = note.stand;
  const isNear = place === 0 && Math.hypot(x, z) <= CENTRE;
  const inPlaza = others.filter((peer) => peer.note.stand?.[0] === 0);
  const isTogether = isNear
    && others.some((peer) => now - peer.note.rangNearAt <= TOGETHER)
    && [me, ...others].every((peer) => now - peer.note.pulsedAt >= PULSE_GAP);
  me.save({ ...note, rangAt: now, rangNearAt: isNear ? now : -Infinity, pulsedAt: isTogether ? now : note.pulsedAt });
  tell(others.filter((peer) => peer.note.stand?.[0] === place), [RING, note.id]);
  if (!isTogether) return;
  for (const peer of others) peer.save({ ...peer.note, pulsedAt: now });
  tell([me, ...inPlaza], ['pulse']);
}

export function hear(me: Peer, others: Peer[], text: unknown, now: number) {
  if (text === RING) {
    ring(me, others, now);
    return;
  }
  const stand = readStand(text);
  if (!stand) {
    me.close(REFUSED, 'Not a position');
    return;
  }
  const { note } = me;
  const budget = Math.min(BURST, note.budget + Math.max(0, now - note.heardAt) / 1000 * PER_SECOND);
  if (budget < 1) {
    me.save({ ...note, heardAt: now, budget });
    return;
  }
  me.save({ ...note, stand, heardAt: now, budget: budget - 1 });
  tell(others, ['at', note.id, ...stand]);
}

export function leave(me: Peer, others: Peer[]) {
  if (me.note.stand) tell(others, ['bye', me.note.id]);
}
