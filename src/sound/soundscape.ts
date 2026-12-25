import { createMixer } from './mixer';
import type { DoorSound, HumKind, Mixer, Place, Spot, Weather } from './mixer';

/**
 * What the world is doing, whether or not anyone listens. The scene reports here, and nothing is made until the visitor's
 * first click or key press, if sound is on. Turning it on halfway through picks up everything that is already running.
 */

type Hum = { kind: HumKind; spot: Spot; voice: ReturnType<Mixer['hum']> | null };

let live: { context: AudioContext; mixer: Mixer } | null = null;
/** Every scene that is running, the newest last. A paused one is not in here. */
const running = new Map<symbol, Place>();
const hums = new Set<Hum>();
let weather: Weather & { hasThunder: boolean } = { rain: 0, wet: 1, hasThunder: false };
let nextClap = 0;

const place = () => [...running.values()].at(-1) ?? null;
const FIRST_CLAP = [4, 9] as const;
const NEXT_CLAP = [16, 45] as const;
const between = ([from, to]: readonly [number, number]) => 1000 * (from + (to - from) * Math.random());

function rumble() {
  window.clearTimeout(nextClap);
  const wait = (range: readonly [number, number]) => {
    nextClap = window.setTimeout(() => {
      const here = place();
      if (live?.context.state === 'running' && here && here !== 'studio') live.mixer.thunder();
      wait(NEXT_CLAP);
    }, between(range));
  };
  if (live && weather.hasThunder) wait(FIRST_CLAP);
}

export const soundscape = {
  /** Needs a click or a key press first, or the browser keeps it silent. */
  async start() {
    if (live || !window.AudioContext) return false;
    const context = new AudioContext();
    const mixer = createMixer(context);
    live = { context, mixer };
    try {
      await context.resume();
    } catch {
      // The state below tells.
    }
    if (live?.context !== context) return false;
    if (context.state !== 'running') {
      soundscape.stop();
      return false;
    }
    mixer.setWeather(weather);
    mixer.enter(place());
    for (const hum of hums) hum.voice = mixer.hum(hum.kind, hum.spot);
    rumble();
    return true;
  },
  stop() {
    if (!live) return;
    const { context } = live;
    live = null;
    for (const hum of hums) hum.voice = null;
    window.clearTimeout(nextClap);
    void context.close().catch(() => undefined);
  },
  /** Holds every sound where it is while the tab is hidden. */
  async hold(isHeld: boolean) {
    if (!live) return;
    try {
      await (isHeld ? live.context.suspend() : live.context.resume());
    } catch {
      // It was turned off meanwhile.
    }
  },
  /** A scene starts running. Returns what to call when it stops. */
  enter(at: Place) {
    const key = Symbol(at);
    running.set(key, at);
    live?.mixer.enter(place());
    return () => {
      running.delete(key);
      live?.mixer.enter(place());
    };
  },
  setWeather(next: typeof weather) {
    const changes = next.hasThunder !== weather.hasThunder;
    weather = next;
    live?.mixer.setWeather(next);
    if (changes) rumble();
  },
  /** A machine that hums as long as it is there. */
  hum(kind: HumKind, spot: Spot) {
    const hum: Hum = { kind, spot: { ...spot }, voice: live?.mixer.hum(kind, spot) ?? null };
    hums.add(hum);
    return {
      /** Called each frame. `effort` is how hard it works, from 0 to 1. */
      move({ x, y, z }: Spot, effort = 1) {
        hum.spot.x = x;
        hum.spot.y = y;
        hum.spot.z = z;
        hum.voice?.move(hum.spot, effort);
      },
      stop() {
        hums.delete(hum);
        hum.voice?.stop();
      },
    };
  },
  step(weight: number) { live?.mixer.step(weight); },
  door(sound: DoorSound, spot: Spot | null) { live?.mixer.door(sound, spot); },
  bell(note: number, spot: Spot) { live?.mixer.bell(note, spot); },
  answer(hasBirds: boolean) { live?.mixer.answer(hasBirds); },
  hear(at: Spot, forward: Spot, up: Spot) { live?.mixer.hear(at, forward, up); },
  chime() {
    if (live?.context.state === 'running' && !document.hidden) live.mixer.chime();
  },
  isOn: () => live !== null,
};
