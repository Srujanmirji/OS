import { PLACES, TOO_MANY } from '../../relay/room';
import type { FromRelay, Stand } from '../../relay/room';
import { follow, SEND_EVERY } from './track';
import type { PlaceName, Track } from './track';

/** The relay's address, set in index.html. Without one nobody is met and nothing is sent. */
export const relay = document.querySelector<HTMLMetaElement>('meta[name="srujan-relay"]')?.content || null;

const PING_EVERY = 25_000;
const RETRY = { first: 2000, longest: 120_000, full: 60_000 };
/** Smaller changes than these are only breathing. */
const MOVED = 0.02;
const TURNED = 0.05;

export type Crowd = ReturnType<typeof createCrowd>;

/** Tells the relay where this visitor stands, and keeps where the others are. */
export function createCrowd() {
  const people = new Map<number, Track>();
  const listeners = new Set<() => void>();
  let socket: WebSocket | null = null;
  let isIn = false;
  let me: Stand | null = null;
  let sent: Stand | null = null;
  let sentAt = -Infinity;
  let count = 0;

  /** The page only hears of a change in number. Positions are read by the canvas, frame by frame. */
  function recount() {
    if (people.size === count) return;
    count = people.size;
    for (const listener of listeners) listener();
  }

  function send(now: number) {
    if (!isIn || !me || !socket) return;
    const [place, x, z, yaw] = me;
    if (sent) {
      const [toPlace, toX, toZ, toYaw] = sent;
      if (place === toPlace && Math.hypot(x - toX, z - toZ) < MOVED && Math.abs(Math.sin((yaw - toYaw) / 2)) < TURNED / 2) return;
      if (now - sentAt < SEND_EVERY) return;
    }
    socket.send(JSON.stringify([place, +x.toFixed(2), +z.toFixed(2), +yaw.toFixed(2)]));
    sent = me;
    sentAt = now;
  }

  function hear(text: string) {
    const message = JSON.parse(text) as FromRelay;
    const now = performance.now();
    if (message[0] === 'all') {
      isIn = true;
      sent = null;
      people.clear();
      for (const [id, ...stand] of message[1]) follow(people.get(id) ?? people.set(id, []).get(id)!, stand, now);
      send(now);
    } else if (message[0] === 'at') {
      const [, id, ...stand] = message;
      follow(people.get(id) ?? people.set(id, []).get(id)!, stand, now);
    } else if (message[0] === 'bye') people.delete(message[1]);
    recount();
  }

  return {
    people,
    count: () => count,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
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
          isIn = false;
          people.clear();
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
        isIn = false;
        window.clearTimeout(timer);
        window.clearInterval(pings);
        socket?.close();
        socket = null;
        people.clear();
        recount();
      };
    },
  };
}
