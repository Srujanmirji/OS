/** Every sound, made from noise and oscillators. No React, no Three.js and no audio files, so a test can render it offline. */

/** Repeats exactly for a seed, so a rendering can be compared with the last one. */
export function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = state + 0x6d2b79f5 >>> 0;
    let mixed = Math.imul(state ^ state >>> 15, 1 | state);
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
    return ((mixed ^ mixed >>> 14) >>> 0) / 2 ** 32;
  };
}

function fill(context: BaseAudioContext, seconds: number, channels: number, write: (data: Float32Array, channel: number) => void) {
  const buffer = context.createBuffer(channels, Math.round(seconds * context.sampleRate), context.sampleRate);
  for (let channel = 0; channel < channels; channel += 1) write(buffer.getChannelData(channel), channel);
  return buffer;
}

export const makeNoise = (context: BaseAudioContext) => fill(context, 2, 1, (data) => {
  const random = seeded(7);
  for (let i = 0; i < data.length; i += 1) data[i] = random() * 2 - 1;
});

/** Four seconds of single drops on stone. They run over the end into the beginning, so the loop has no seam. */
export const makePatter = (context: BaseAudioContext) => fill(context, 4, 2, (data, channel) => {
  const random = seeded(31 + channel);
  const rate = context.sampleRate;
  for (let drop = 0; drop < 900; drop += 1) {
    const at = Math.floor(random() * data.length);
    const pitch = 1400 + 3800 * random() ** 2;
    const level = 0.5 * random() ** 4 + 0.03;
    const length = Math.floor(rate * (0.004 + 0.012 * random()));
    for (let i = 0; i < length; i += 1) {
      const place = (at + i) % data.length;
      data[place] = data[place]! + level * (1 - i / length) ** 3 * Math.sin(2 * Math.PI * pitch * i / rate);
    }
  }
});

/** The echo of a hard room: noise that dies away over `seconds` and loses its brightness first. */
export const makeEcho = (context: BaseAudioContext, seconds: number, damping: number) => fill(context, seconds, 2, (data, channel) => {
  const random = seeded(101 + channel);
  let smoothed = 0;
  for (let i = 0; i < data.length; i += 1) {
    const share = i / data.length;
    smoothed += (random() * 2 - 1 - smoothed) * (1 - damping * share ** 0.5);
    // Down 60 dB by the end.
    data[i] = smoothed * Math.exp(-6.9 * share);
  }
});

export type Kit = { context: BaseAudioContext; noise: AudioBuffer; patter: AudioBuffer; random: () => number };

type Shape = { at: number; level: number; attack: number; decay: number };

/** Rises and dies away, then lets go of its nodes. */
function strike({ context }: Kit, source: AudioScheduledSourceNode, chain: AudioNode, out: AudioNode, { at, level, attack, decay }: Shape, offset?: number) {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(level, at + attack);
  envelope.gain.setTargetAtTime(0, at + attack, decay / 5);
  chain.connect(envelope).connect(out);
  source.addEventListener('ended', () => {
    source.disconnect();
    chain.disconnect();
    envelope.disconnect();
  }, { once: true });
  if (offset === undefined) source.start(at);
  else (source as AudioBufferSourceNode).start(at, offset);
  source.stop(at + attack + decay * 1.6);
}

function hiss(kit: Kit, out: AudioNode, type: BiquadFilterType, frequency: number, q: number, shape: Shape) {
  const source = kit.context.createBufferSource();
  source.buffer = kit.noise;
  source.loop = true;
  const filter = kit.context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  source.connect(filter);
  strike(kit, source, filter, out, shape, kit.random() * kit.noise.duration);
}

function tone(kit: Kit, out: AudioNode, from: number, to: number, shape: Shape) {
  const source = kit.context.createOscillator();
  source.frequency.setValueAtTime(from, shape.at);
  source.frequency.exponentialRampToValueAtTime(to, shape.at + shape.attack + shape.decay);
  strike(kit, source, source, out, shape);
}

export type Ground = 'wood' | 'stone' | 'concrete';

/** One shoe landing. `weight` runs from 0, a slow step, to 1, a sprint. `wet` is how much water it lands in. */
export function footstep(kit: Kit, out: AudioNode, at: number, ground: Ground, weight: number, wet: number) {
  // No two steps are alike.
  const pitch = 0.9 + 0.2 * kit.random();
  const level = 1.5 * (0.55 + 0.45 * weight) * (0.85 + 0.3 * kit.random());
  if (ground === 'wood') {
    tone(kit, out, 165 * pitch, 80 * pitch, { at, level: 0.32 * level, attack: 0.004, decay: 0.11 });
    hiss(kit, out, 'bandpass', 620 * pitch, 1.4, { at, level: 0.34 * level, attack: 0.002, decay: 0.05 });
    return;
  }
  const isStone = ground === 'stone';
  tone(kit, out, 120 * pitch, 60 * pitch, { at, level: 0.24 * level, attack: 0.003, decay: 0.07 });
  hiss(kit, out, 'bandpass', (isStone ? 1900 : 1250) * pitch, 1.1, { at, level: (isStone ? 0.3 : 0.26) * level, attack: 0.001, decay: 0.035 });
  // The ball of the foot follows the heel.
  hiss(kit, out, 'bandpass', (isStone ? 1300 : 900) * pitch, 0.9, { at: at + 0.055 - 0.025 * weight, level: 0.13 * level, attack: 0.004, decay: 0.05 });
  if (wet > 0) hiss(kit, out, 'bandpass', 3600 * pitch, 0.7, { at: at + 0.008, level: 0.2 * wet * level, attack: 0.018, decay: 0.16 });
}

/** A bolt drawing back: two small clicks of metal and the knock of the leaf behind them. */
export function latch(kit: Kit, out: AudioNode, at: number, isShutting: boolean) {
  const clicks = isShutting ? [0] : [0, 0.07];
  for (const [index, wait] of clicks.entries()) {
    const level = index ? 1 : 0.7;
    for (const [frequency, share] of [[2130, 0.09], [3370, 0.06], [5210, 0.035]] as const) {
      tone(kit, out, frequency, frequency * 0.985, { at: at + wait, level: share * level, attack: 0.001, decay: 0.045 });
    }
    hiss(kit, out, 'highpass', 2600, 0.7, { at: at + wait, level: 0.22 * level, attack: 0.001, decay: 0.016 });
  }
  tone(kit, out, isShutting ? 130 : 210, isShutting ? 62 : 120, { at: at + (isShutting ? 0 : 0.07), level: isShutting ? 0.4 : 0.16, attack: 0.003, decay: isShutting ? 0.16 : 0.07 });
}

/** A small bell of glass. A fifth and an octave ring softly above the note, and the octave comes back once, further off. */
export function bell(kit: Kit, out: AudioNode, at: number, note: number) {
  for (const [ratio, level, wait, decay] of [[1, 0.12, 0, 2.6], [1.5, 0.03, 0.02, 1.9], [2, 0.042, 0.01, 1.5], [3.01, 0.014, 0, 0.7], [2, 0.02, 0.42, 1.8]] as const) {
    tone(kit, out, note * ratio, note * ratio * 0.999, { at: at + wait, level, attack: 0.012, decay });
  }
}

/** The plaza answers: a chord that rises voice by voice, and wings beating as the birds go up. */
export function answer(kit: Kit, out: AudioNode, at: number, hasBirds: boolean) {
  for (const [index, note] of [220, 329.63, 440, 554.37, 659.26, 880].entries()) {
    tone(kit, out, note, note, { at: at + index * 0.22, level: 0.075, attack: 0.9, decay: 3.4 });
  }
  if (!hasBirds) return;
  for (let beat = 0; beat < 26; beat += 1) {
    hiss(kit, out, 'bandpass', 900 + 700 * kit.random(), 0.9, { at: at + 0.35 + beat * 0.07 + 0.05 * kit.random(), level: 0.13 * (1 - beat / 26), attack: 0.012, decay: 0.05 });
  }
}

/** Leaves running aside on their rail. */
export function glide(kit: Kit, out: AudioNode, at: number, seconds: number) {
  hiss(kit, out, 'bandpass', 780, 0.8, { at, level: 0.16, attack: seconds * 0.4, decay: seconds * 0.7 });
}

/** Far off: several slow swells of low noise that run into each other, the first the strongest. */
export function thunder(kit: Kit, out: AudioNode, at: number) {
  for (let swell = 0; swell < 5; swell += 1) {
    const fade = 1 - swell * 0.16;
    hiss(kit, out, 'lowpass', (400 - swell * 50) * (0.8 + 0.4 * kit.random()), 0.6, {
      at: at + swell * (0.45 + 0.5 * kit.random()), level: 1.8 * fade, attack: 0.12 + 0.25 * kit.random(), decay: 1.5 + 1.3 * kit.random(),
    });
  }
}

/** A sound that goes on until it is stopped. */
export type Loop = { stop: () => void };

function loop(context: BaseAudioContext, buffer: AudioBuffer, rate = 1) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = rate;
  source.start();
  return source;
}

function filtered(context: BaseAudioContext, type: BiquadFilterType, frequency: number, q = 0.7) {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  return filter;
}

function gained(context: BaseAudioContext, level: number) {
  const gain = context.createGain();
  gain.gain.value = level;
  return gain;
}

/** Rain on stone, from a drizzle to a downpour, and wind that comes in gusts. */
export function makeWeather({ context, noise, patter: drip }: Kit, out: AudioNode) {
  const [hissing, drops, wind] = [gained(context, 0), gained(context, 0), gained(context, 0)];
  const sheet = loop(context, noise);
  sheet.connect(filtered(context, 'highpass', 900)).connect(filtered(context, 'lowpass', 6500)).connect(hissing).connect(out);
  const patter = loop(context, drip);
  patter.connect(drops).connect(out);

  const air = loop(context, noise, 0.5);
  const howl = filtered(context, 'bandpass', 320, 0.9);
  const gusts = gained(context, 0.7);
  air.connect(howl).connect(gusts).connect(wind).connect(out);
  // Two slow waves that never line up keep the gusts from repeating.
  const waves = [[0.083, 0.22, 110], [0.137, 0.16, 70]].map(([frequency = 0, swell = 0, sweep = 0]) => {
    const wave = context.createOscillator();
    wave.frequency.value = frequency;
    wave.connect(gained(context, swell)).connect(gusts.gain);
    wave.connect(gained(context, sweep)).connect(howl.frequency);
    wave.start();
    return wave;
  });
  return {
    /** `rain` runs from 0 to 1. A calm day still has a breath of wind. */
    set(rain: number, at: number, ease: number) {
      hissing.gain.setTargetAtTime(0.065 * rain ** 1.3, at, ease);
      drops.gain.setTargetAtTime(rain ? 0.08 + 0.2 * rain : 0, at, ease);
      wind.gain.setTargetAtTime(0.045 + 0.2 * rain, at, ease);
    },
    stop() {
      for (const source of [sheet, patter, air, ...waves]) source.stop();
    },
  };
}

/** Two ducted fans a hair apart in speed, so they beat against each other. */
export function makeRotor({ context, noise }: Kit, out: AudioNode): Loop {
  const body = filtered(context, 'lowpass', 720);
  body.connect(gained(context, 0.18)).connect(out);
  const blades = [94, 95.3, 188.7].map((frequency) => {
    const blade = context.createOscillator();
    blade.type = 'sawtooth';
    blade.frequency.value = frequency;
    blade.connect(body);
    blade.start();
    return blade;
  });
  const wash = loop(context, noise);
  wash.connect(filtered(context, 'bandpass', 1500, 0.6)).connect(gained(context, 0.1)).connect(out);
  return { stop() { for (const source of [...blades, wash]) source.stop(); } };
}

/** Milk tea on a low boil: bubbles against the metal, and a thin breath of steam. */
export function makeKettle({ context, noise, patter }: Kit, out: AudioNode): Loop {
  const bubbles = loop(context, patter, 0.6);
  bubbles.connect(filtered(context, 'lowpass', 900)).connect(gained(context, 0.3)).connect(out);
  const steam = loop(context, noise);
  steam.connect(filtered(context, 'bandpass', 3600, 0.7)).connect(gained(context, 0.035)).connect(out);
  return { stop() { for (const source of [bubbles, steam]) source.stop(); } };
}

/** Its pitch is the speed of the head, as on a real stepper motor. A small fan runs all the time. */
export function makeStepper({ context, noise }: Kit, out: AudioNode) {
  const motor = context.createOscillator();
  motor.type = 'square';
  motor.frequency.value = 200;
  const turning = gained(context, 0);
  motor.connect(filtered(context, 'bandpass', 640, 0.8)).connect(turning).connect(out);
  motor.start();
  const fan = loop(context, noise);
  fan.connect(filtered(context, 'bandpass', 1100, 0.8)).connect(gained(context, 0.05)).connect(out);
  return {
    /** `effort` is 0 at rest and 1 at full speed. */
    run(effort: number, at: number) {
      motor.frequency.setTargetAtTime(150 + 290 * effort, at, 0.012);
      turning.gain.setTargetAtTime(effort > 0.02 ? 0.055 + 0.035 * effort : 0, at, 0.015);
    },
    stop() { for (const source of [motor, fan]) source.stop(); },
  };
}
