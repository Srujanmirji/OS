import { AURAS, PLACES, RING, TOO_MANY, VERSION } from '../../relay/room';
import type { FromRelay, Stand } from '../../relay/room';
import { DELAY, follow, SEND_EVERY, whereAt } from './track';
import type { PlaceName, Track } from './track';

/** The relay's address, set in index.html. Without one nobody is met and nothing is sent. */
export const relay = document.querySelector<HTMLMetaElement>('meta[name="srujan-relay"]')?.content || null;

const PING_EVERY = 25_000;
const RETRY = { first: 2000, longest: 120_000, full: 60_000 };
/** Smaller changes than these are only breathing. */
const MOVED = 0.02;
const TURNED = 0.05;

/** A little longer than the relay's own limit, so that what he sees is what the others get. */
export const RING_EVERY = 1500;

/** Something to see and hear at once. `isMine` is this visitor's own chime. */
export type Moment = { kind: 'ring'; place: PlaceName; x: number; z: number; aura: number; isMine: boolean } | { kind: 'pulse' };

export type Crowd = ReturnType<typeof createCrowd>;

/** Tells the relay where this visitor stands, and keeps where the others are. */
export function createCrowd() {
  const people = new Map<number, Track>();
  const listeners = new Set<() => void>();
  const watchers = new Set<(moment: Moment) => void>();
  const auras = new Map<number, number>();
  const late = new Set<number>();
  let socket: WebSocket | null = null;
  let isIn = false;
  let me: Stand | null = null;
  let sent: Stand | null = null;
  let sentAt = -Infinity;
  let count = 0;
  let aura = 0;
  /** The relay knows colours and chimes. */
  let isAble = false;
  let rangAt = -Infinity;

  /** The page only hears of a change in number. Positions are read by the canvas, frame by frame. */
  function recount() {
    if (people.size === count) return;
    count = people.size;
    for (const listener of listeners) listener();
  }

  function show(moment: Moment) {
    for (const watcher of watchers) watcher(moment);
  }

  /** The others are drawn a little late, so what they do is too. */
  function showLate(find: () => Moment | null) {
    const timer = window.setTimeout(() => {
      late.delete(timer);
      const moment = find();
      if (moment) show(moment);
    }, DELAY);
    late.add(timer);
  }

  function empty() {
    people.clear();
    auras.clear();
    late.forEach((timer) => window.clearTimeout(timer));
    late.clear();
  }

  function meet(id: number, stand: Stand, now: number) {
    follow(people.get(id) ?? people.set(id, []).get(id)!, stand, now);
    // Someone on an older page has no colour to give.
    auras.set(id, stand[4] ?? id % AURAS);
  }

  function send(now: number) {
    if (!isIn || !me || !socket) return;
    const [place, x, z, yaw] = me;
    if (sent) {
      const [toPlace, toX, toZ, toYaw, toAura] = sent;
      if (place === toPlace && aura === toAura && Math.hypot(x - toX, z - toZ) < MOVED && Math.abs(Math.sin((yaw - toYaw) / 2)) < TURNED / 2) return;
      if (now - sentAt < SEND_EVERY) return;
    }
    socket.send(JSON.stringify([place, +x.toFixed(2), +z.toFixed(2), +yaw.toFixed(2), ...(isAble ? [aura] : [])]));
    sent = [place, x, z, yaw, aura];
    sentAt = now;
  }

  function hear(text: string) {
    const message = JSON.parse(text) as FromRelay;
    const now = performance.now();
    if (message[0] === 'all') {
      isIn = true;
      isAble = (message[2] ?? 1) >= VERSION;
      sent = null;
      empty();
      for (const [id, ...stand] of message[1]) meet(id, stand, now);
      send(now);
    } else if (message[0] === 'at') {
      const [, id, ...stand] = message;
      meet(id, stand, now);
    } else if (message[0] === 'bye') {
      people.delete(message[1]);
      auras.delete(message[1]);
    } else if (message[0] === 'ring') {
      const id = message[1];
      showLate(() => {
        const at = people.has(id) ? whereAt(people.get(id)!, performance.now()) : null;
        return at && { kind: 'ring', place: at.place, x: at.x, z: at.z, aura: auras.get(id)!, isMine: false };
      });
    } else if (message[0] === 'pulse') showLate(() => ({ kind: 'pulse' }));
    recount();
  }

  return {
    people,
    auraOf: (id: number) => auras.get(id) ?? 0,
    count: () => count,
    /** The relay passes chimes on. */
    canChime: () => isAble,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    /** Hears of every chime, his own too. */
    watch(watcher: (moment: Moment) => void) {
      watchers.add(watcher);
      return () => { watchers.delete(watcher); };
    },
    wear(next: number) { aura = next; },
    /** False if it is too soon, or nobody stands anywhere yet. He sees his own chime without a relay, too. */
    ring() {
      const now = performance.now();
      if (!me || now - rangAt < RING_EVERY) return false;
      rangAt = now;
      const [index, x, z] = me;
      show({ kind: 'ring', place: PLACES[index]!, x, z, aura, isMine: true });
      if (isIn && isAble && socket?.readyState === WebSocket.OPEN) socket.send(RING);
      return true;
    },
    /** Called each frame. */
    stand(place: PlaceName, x: number, z: number, yaw: number) {
      me = [PLACES.indexOf(place), x, z, yaw];
      send(performance.now());
    },
    /** Connects, and keeps trying ever more slowly. Returns what to call to leave. */
    enter(address: string) {
      let timer = 0;
      let pings = 0;
      let wait = RETRY.first;
      let isOver = false;
      const connect = () => {
        const next = socket = new WebSocket(address);
        next.addEventListener('message', ({ data }) => {
          if (socket !== next || data === 'pong') return;
          wait = RETRY.first;
          hear(data as string);
        });
        next.addEventListener('close', ({ code }) => {
          if (isOver) return;
          isIn = isAble = false;
          empty();
          recount();
          // Apart from each other, so a relay that comes back is not met by everyone at once.
          timer = window.setTimeout(connect, (code === TOO_MANY ? RETRY.full : wait) * (1 + Math.random() / 2));
          wait = Math.min(wait * 2, RETRY.longest);
        });
      };
      connect();
      pings = window.setInterval(() => { if (isIn && socket?.readyState === WebSocket.OPEN) socket.send('ping'); }, PING_EVERY);
      return () => {
        isOver = true;
        isIn = isAble = false;
        window.clearTimeout(timer);
        window.clearInterval(pings);
        socket?.close();
        socket = null;
        empty();
        recount();
      };
    },
  };
}
