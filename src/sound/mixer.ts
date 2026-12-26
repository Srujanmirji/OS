import type { BuildingId } from '../universe/buildings';
import { answer, bell, footstep, glide, latch, makeEcho, makeKettle, makeNoise, makePatter, makeRotor, makeStepper, makeWeather, thunder } from './synths';
import type { Ground, Kit } from './synths';

export type Place = 'studio' | 'plaza' | BuildingId;
export type Spot = { x: number; y: number; z: number };
export type HumKind = 'rotor' | 'stepper' | 'kettle';
export type DoorSound = 'open' | 'slide' | 'shut';
/** What the sky does. `wet` is how much water lies on the plaza. */
export type Weather = { rain: number; wet: number };

/** What he walks on, and how much of each sound comes back from the walls. */
const places: Record<Place, { ground: Ground; echo?: { seconds: number; damping: number; level: number } }> = {
  studio: { ground: 'wood' },
  plaza: { ground: 'stone' },
  institute: { ground: 'wood', echo: { seconds: 1.8, damping: 0.8, level: 2 } },
  company: { ground: 'concrete' },
  workshop: { ground: 'concrete', echo: { seconds: 1, damping: 0.86, level: 2.8 } },
  contact: { ground: 'wood' },
};
/** Weather through walls and glass. */
const INDOORS = { level: 0.3, cutoff: 480 };
const OUTDOORS = { level: 1, cutoff: 18_000 };
const FADE = 0.12;
const LEVEL = 0.85;

/** The whole desk: what is heard, where from, and how loud. It works the same on a live and on an offline context. */
export function createMixer(context: BaseAudioContext, random: () => number = Math.random) {
  const kit: Kit = { context, noise: makeNoise(context), patter: makePatter(context), random };
  const now = () => context.currentTime;
  const gain = (level: number) => {
    const node = context.createGain();
    node.gain.value = level;
    return node;
  };

  // Storm, steps and doors can meet, so the last thing on the way out holds the peaks.
  const limit = context.createDynamicsCompressor();
  limit.threshold.value = -9;
  limit.ratio.value = 12;
  limit.attack.value = 0.002;
  limit.release.value = 0.18;
  limit.connect(context.destination);
  const world = gain(0);
  world.connect(limit);
  /** Steps, doors and machines: straight to the ear, and by way of the walls. */
  const near = gain(1);
  near.connect(world);

  const walls = context.createBiquadFilter();
  walls.type = 'lowpass';
  walls.frequency.value = OUTDOORS.cutoff;
  const sky = gain(0);
  walls.connect(sky).connect(world);
  let weather: ReturnType<typeof makeWeather> | null = null;
  let current: Weather = { rain: 0, wet: 0 };
  let place: Place | null = null;

  const echoes = new Map<Place, GainNode>();
  function echoOf(id: Place) {
    const { echo } = places[id];
    if (!echo) return null;
    let send = echoes.get(id);
    if (!send) {
      send = gain(0);
      const room = context.createConvolver();
      room.buffer = makeEcho(context, echo.seconds, echo.damping);
      near.connect(send).connect(room).connect(world);
      echoes.set(id, send);
    }
    return send;
  }

  function placed({ x, y, z }: Spot, reach: number) {
    const panner = context.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = reach;
    panner.rolloffFactor = 1.5;
    panner.positionX.value = x;
    panner.positionY.value = y;
    panner.positionZ.value = z;
    panner.connect(near);
    return panner;
  }

  /** An empty source marks the moment a panner can go. */
  function letGo(out: AudioNode, at: number) {
    const last = context.createConstantSource();
    last.offset.value = 0;
    last.addEventListener('ended', () => out.disconnect(), { once: true });
    last.start(now());
    last.stop(at);
  }

  return {
    /** Null is nowhere: the world falls silent, as it does while it stands still. */
    enter(next: Place | null) {
      if (next === place) return;
      place = next;
      world.gain.setTargetAtTime(next ? LEVEL : 0, now(), FADE);
      if (!next) return;
      const wanted = echoOf(next);
      for (const send of echoes.values()) send.gain.setTargetAtTime(send === wanted ? places[next].echo!.level : 0, now(), 0.03);
      // The studio is heard without the weather, although its window shows it.
      const isHeard = next !== 'studio';
      if (isHeard && !weather) {
        weather = makeWeather(kit, walls);
        weather.set(current.rain, now(), 0.01);
      }
      const { level, cutoff } = next === 'plaza' ? OUTDOORS : INDOORS;
      sky.gain.setTargetAtTime(isHeard ? level : 0, now(), FADE);
      walls.frequency.setTargetAtTime(cutoff, now(), FADE);
    },
    setWeather(next: Weather) {
      current = next;
      weather?.set(next.rain, now(), 1.2);
    },
    /** `at` lets a test place a sound ahead of time. */
    step(weight: number, at = now()) {
      if (place) footstep(kit, near, at, places[place].ground, weight, place === 'plaza' ? current.wet : 0);
    },
    thunder(at = now()) { thunder(kit, walls, at); },
    /** Without a spot the door is right beside him. */
    door(sound: DoorSound, spot: Spot | null, at = now()) {
      const out = spot ? placed(spot, 2.5) : near;
      latch(kit, out, at, sound === 'shut');
      if (sound === 'slide') glide(kit, out, at + 0.05, 0.75);
      if (spot) letGo(out, at + 2);
    },
    /** A visitor's chime, from where he stands. */
    bell(note: number, spot: Spot, at = now()) {
      const out = placed(spot, 4);
      bell(kit, out, at, note);
      letGo(out, at + 6);
    },
    /** All around, because the whole plaza answers. */
    answer(hasBirds: boolean, at = now()) { answer(kit, near, at, hasBirds); },
    hum(kind: HumKind, spot: Spot) {
      const panner = placed(spot, { rotor: 2.6, stepper: 0.8, kettle: 1.2 }[kind]);
      const fade = gain(0);
      fade.gain.setTargetAtTime(1, now(), FADE);
      fade.connect(panner);
      const machine = kind === 'rotor' ? makeRotor(kit, fade) : kind === 'kettle' ? makeKettle(kit, fade) : null;
      const motor = kind === 'stepper' ? makeStepper(kit, fade) : null;
      return {
        move({ x, y, z }: Spot, effort: number) {
          panner.positionX.value = x;
          panner.positionY.value = y;
          panner.positionZ.value = z;
          motor?.run(effort, now());
        },
        stop() {
          (machine ?? motor)?.stop();
          fade.disconnect();
          panner.disconnect();
        },
      };
    },
    /** Puts the ears at the camera. Firefox has only the older calls. */
    hear(at: Spot, forward: Spot, up: Spot) {
      const { listener } = context;
      if (!('positionX' in listener)) {
        const older = listener as { setPosition(...at: number[]): void; setOrientation(...way: number[]): void };
        older.setPosition(at.x, at.y, at.z);
        older.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
        return;
      }
      listener.positionX.value = at.x;
      listener.positionY.value = at.y;
      listener.positionZ.value = at.z;
      listener.forwardX.value = forward.x;
      listener.forwardY.value = forward.y;
      listener.forwardZ.value = forward.z;
      listener.upX.value = up.x;
      listener.upY.value = up.y;
      listener.upZ.value = up.z;
    },
    /** The two notes of the computer starting. */
    chime() {
      const at = now() + 0.04;
      for (const [offset, hz] of [[0, 392], [0.1, 523.25]] as const) {
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        const start = at + offset;
        oscillator.type = 'sine';
        oscillator.frequency.value = hz;
        envelope.gain.setValueAtTime(0.001, start);
        envelope.gain.exponentialRampToValueAtTime(0.075, start + 0.025);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
        oscillator.connect(envelope).connect(context.destination);
        oscillator.addEventListener('ended', () => {
          oscillator.disconnect();
          envelope.disconnect();
        }, { once: true });
        oscillator.start(start);
        oscillator.stop(start + 0.17);
      }
    },
  };
}

export type Mixer = ReturnType<typeof createMixer>;
