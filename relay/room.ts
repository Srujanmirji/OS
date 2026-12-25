/**
 * What the relay does with each message, without anything of Cloudflare's, so the site's tests can run it too.
 * It passes on where people stand and remembers nothing once they have gone.
 */

export const PLACES = ['plaza', 'institute', 'company', 'workshop', 'contact'] as const;
/** Place, metres east, metres south, and which way he faces in radians. */
export type Stand = [place: number, x: number, z: number, yaw: number];
export type FromRelay =
  | ['all', people: [id: number, ...stand: Stand][]]
  | ['at', id: number, ...stand: Stand]
  | ['bye', id: number];

/** Kept with the connection, for as long as it lasts. */
export type Note = { id: number; stand: Stand | null; heardAt: number; budget: number };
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

const round = (value: number) => Math.round(value * 100) / 100;

/** Null for anything but four sensible numbers. Nothing a visitor sends is ever passed on as text. */
export function readStand(text: unknown): Stand | null {
  if (typeof text !== 'string' || text.length > LONGEST) return null;
  let given: unknown;
  try {
    given = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(given) || given.length !== 4 || !given.every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
  const [place, x, z, yaw] = given as Stand;
  if (!Number.isInteger(place) || place < 0 || place >= PLACES.length) return null;
  const edge = place ? EDGE.room : EDGE.plaza;
  if (Math.abs(x) > edge || Math.abs(z) > edge || Math.abs(yaw) > 1000) return null;
  return [place, round(x), round(z), round(Math.atan2(Math.sin(yaw), Math.cos(yaw)))];
}

/** `*` in a pattern stands for one part of a host name. */
export const isWelcome = (origin: string | null, patterns: string) => origin !== null && patterns.split(',').some((pattern) =>
  new RegExp(`^${pattern.trim().split('*').map((part) => part.replace(/[^\w]/g, '\\$&')).join('[a-z0-9-]+')}$`).test(origin));

const tell = (peers: Iterable<Peer>, message: FromRelay) => {
  const text = JSON.stringify(message);
  for (const peer of peers) peer.send(text);
};

export const newNote = (now: number): Note => ({ id: 1 + Math.floor(Math.random() * 2 ** 31), stand: null, heardAt: now, budget: BURST });

export function join(me: Peer, others: Peer[]) {
  tell([me], ['all', others.flatMap(({ note: { id, stand } }) => stand ? [[id, ...stand] as [number, ...Stand]] : [])]);
}

export function hear(me: Peer, others: Peer[], text: unknown, now: number) {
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
