import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { build } from 'vite';
import type { Rollup } from 'vite';
import { fileURLToPath } from 'node:url';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';
import { climateAt, DUSK } from '../src/universe/climate';
import type { createMixer, Place } from '../src/sound/mixer';
import { buildingById } from '../src/universe/buildings';
import { limit } from './limits';

const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
if (software) {
  test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
  test.beforeEach(({ page }) => page.addInitScript((key) => localStorage.setItem(key, 'low'), QUALITY_STORAGE_KEY));
}

type Heard = { peak: number; rms: number; left: number; right: number; bright: number; tail: number };
type Scene = { place: Place | null; seconds: number; rain?: number; wet?: number; steps?: number[]; doors?: ['open' | 'slide' | 'shut', number][]; thunder?: number; bell?: [note: number, x: number]; answer?: number;
  hum?: ['rotor' | 'stepper' | 'kettle', number, number, number, number]; from?: number; until?: number };

/** Renders the real mixer faster than time, without speakers, and measures the samples. */
async function render(page: Page, scene: Scene): Promise<Heard> {
  return page.evaluate(async (wanted) => {
    const rate = 44_100;
    const context = new OfflineAudioContext(2, rate * wanted.seconds, rate);
    let seed = 1;
    const mixer = (window as unknown as { sound: { createMixer: typeof createMixer } }).sound.createMixer(context, () => (seed = seed * 16807 % 2147483647) / 2147483647);
    mixer.hear({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
    mixer.setWeather({ rain: wanted.rain ?? 0, wet: wanted.wet ?? 0 });
    mixer.enter(wanted.place);
    wanted.steps?.forEach((at) => mixer.step(0.5, at));
    wanted.doors?.forEach(([sound, at]) => mixer.door(sound, null, at));
    if (wanted.bell) mixer.bell(wanted.bell[0], { x: wanted.bell[1], y: 0, z: -1 }, 1);
    if (wanted.answer !== undefined) mixer.answer(true, wanted.answer);
    if (wanted.thunder !== undefined) mixer.thunder(wanted.thunder);
    if (wanted.hum) {
      const [kind, x, y, z, effort] = wanted.hum;
      mixer.hum(kind, { x, y, z }).move({ x, y, z }, effort);
    }
    const buffer = await context.startRendering();
    const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
    const [from, until] = [Math.round((wanted.from ?? 0.8) * rate), Math.round((wanted.until ?? wanted.seconds) * rate)];
    let [peak, l, r, change, tail] = [0, 0, 0, 0, 0];
    const last = until - Math.round(0.4 * rate);
    for (let i = from; i < until; i += 1) {
      const [a, b] = [left[i]!, right[i]!];
      if (!Number.isFinite(a + b)) throw new Error(`Not a number at ${i}.`);
      peak = Math.max(peak, Math.abs(a), Math.abs(b));
      l += a * a;
      r += b * b;
      change += (a - left[i - 1]!) ** 2;
      if (i >= last) tail += a * a + b * b;
    }
    const count = until - from;
    // How fast the wave changes against how big it is grows with pitch.
    return { peak, rms: Math.sqrt((l + r) / 2 / count), left: Math.sqrt(l / count), right: Math.sqrt(r / count), bright: Math.sqrt(change / Math.max(l, 1e-12)), tail: Math.sqrt(tail / 2 / (until - last)) };
  }, scene);
}

test.describe('the mixer, rendered offline', () => {
  let code = '';
  test.beforeAll(async () => {
    const result = await build({
      configFile: false, logLevel: 'silent', publicDir: false,
      build: { write: false, minify: false, lib: { entry: fileURLToPath(new URL('../src/sound/mixer.ts', import.meta.url)), formats: ['iife'], name: 'sound' } },
    });
    code = ([result].flat()[0] as Rollup.RollupOutput).output[0].code;
  });
  test.beforeEach(async ({ page }) => {
    await page.goto('about:blank');
    await page.evaluate((source) => { (0, eval)(`${source}; window.sound = sound;`); }, code);
  });

  test('rain and wind grow with the rain, and walls hold them back', async ({ page }) => {
    const [calm, light, heavy] = await Promise.all([0, 0.4, 1].map((rain) => render(page, { place: 'plaza', seconds: 4, rain })));
    expect(calm!.rms).toBeGreaterThan(0.0005);
    expect(light!.rms).toBeGreaterThan(calm!.rms * 1.5);
    expect(heavy!.rms).toBeGreaterThan(light!.rms * 1.5);
    const indoors = await render(page, { place: 'contact', seconds: 4, rain: 1 });
    expect(indoors.rms).toBeLessThan(heavy!.rms * 0.4);
    expect(indoors.bright).toBeLessThan(heavy!.bright * 0.5);
    expect((await render(page, { place: 'studio', seconds: 3, rain: 1 })).peak).toBeLessThan(0.001);
    expect((await render(page, { place: null, seconds: 3, rain: 1 })).peak).toBeLessThan(0.001);
  });

  test('steps sound of what he walks on, and ring in the Institute and the Workshop', async ({ page }) => {
    const walk = { seconds: 2, steps: [1], from: 0.98 };
    const listen = (place: Place, wet = 0, from = 0.98, until = 1.3) => render(page, { ...walk, place, wet, from, until });
    const [wood, dry, wet] = [await listen('studio'), await listen('plaza'), await listen('plaza', 1)];
    expect(wood.peak).toBeGreaterThan(0.03);
    expect(dry.bright).toBeGreaterThan(wood.bright * 1.5);
    expect(wet.bright).toBeGreaterThan(dry.bright * 1.1);
    const [studio, institute, workshop] = [await listen('studio', 0, 1.4, 1.8), await listen('institute', 0, 1.4, 1.8), await listen('workshop', 0, 1.4, 1.8)];
    // Wind is heard through the walls of a room, so measure against a room without an echo.
    const plain = await listen('contact', 0, 1.4, 1.8);
    expect(studio.rms).toBeLessThan(0.0005);
    expect(institute.rms).toBeGreaterThan(plain.rms * 1.5);
    expect(workshop.rms).toBeGreaterThan(plain.rms * 1.1);
  });

  test('the drone, the kettle and the printer are heard from where they are', async ({ page }) => {
    const drone = (x: number, z: number) => render(page, { place: 'studio', seconds: 2, hum: ['rotor', x, 3, z, 1] });
    const [left, right, far] = [await drone(-6, 0), await drone(6, 0), await drone(30, 0)];
    expect(left.left).toBeGreaterThan(left.right * 1.4);
    expect(right.right).toBeGreaterThan(right.left * 1.4);
    expect(far.rms).toBeLessThan(right.rms * 0.45);
    const kettle = (x: number) => render(page, { place: 'studio', seconds: 2, hum: ['kettle', x, 0, 0, 1] });
    const [near, away] = [await kettle(-1), await kettle(-14)];
    expect(near.rms).toBeGreaterThan(0.002);
    expect(near.left).toBeGreaterThan(near.right * 1.4);
    expect(away.rms).toBeLessThan(near.rms * 0.2);
    const printer = (effort: number) => render(page, { place: 'studio', seconds: 2, hum: ['stepper', 0, 0, -1, effort] });
    expect((await printer(1)).rms).toBeGreaterThan((await printer(0)).rms * 1.5);
  });

  test('a latch clicks and is over, and thunder rolls on', async ({ page }) => {
    for (const sound of ['open', 'shut'] as const) {
      const door = await render(page, { place: 'studio', seconds: 2, doors: [[sound, 1]], from: 0.98 });
      expect(door.peak, sound).toBeGreaterThan(0.05);
      expect(door.tail, sound).toBeLessThan(0.002);
    }
    const storm = { place: 'plaza' as const, seconds: 6, rain: 1 };
    const [without, thunder] = [await render(page, { ...storm, from: 1, until: 4 }), await render(page, { ...storm, thunder: 1, from: 1, until: 4 })];
    expect(thunder.rms).toBeGreaterThan(without.rms * 1.15);
    expect(thunder.bright).toBeLessThan(without.bright);
  });

  test('a chime rings from where it was made and dies away, and the plaza answers all around', async ({ page }) => {
    const chime = (x: number, until?: number) => render(page, { place: 'studio', seconds: 6, bell: [440, x], from: 1, until });
    const [left, right, far] = [await chime(-6, 3), await chime(6, 3), await chime(25, 3)];
    expect(left.left).toBeGreaterThan(left.right * 1.2);
    expect(right.right).toBeGreaterThan(right.left * 1.2);
    expect(far.rms).toBeLessThan(right.rms * 0.5);
    expect((await chime(0)).tail).toBeLessThan(0.002);
    const answer = await render(page, { place: 'studio', seconds: 5, answer: 1, from: 1, until: 4 });
    expect(answer.rms).toBeGreaterThan(0.01);
    expect(answer.peak).toBeLessThan(0.6);
  });

  test('everything at once stays below full scale', async ({ page }) => {
    const heard = await render(page, {
      place: 'plaza', seconds: 5, rain: 1, wet: 1, thunder: 1, hum: ['rotor', 0.5, 1, 0, 1],
      steps: [1, 1.33, 1.66, 2, 2.33, 2.66, 3], doors: [['open', 1.5], ['shut', 2.5]], bell: [440, 0], answer: 1.2,
    });
    expect(heard.peak).toBeLessThan(0.99);
  });
});

test('only a thunderstorm brings thunder', () => {
  const noon = Date.parse('2026-12-25T12:30:00+05:30');
  const storm = (code: number) => climateAt(noon, { celsius: 24, code, cloud: 1 });
  for (const code of [95, 96, 99]) expect(storm(code)).toMatchObject({ hasThunder: true, wet: 1 });
  for (const code of [0, 3, 45, 65]) expect(storm(code).hasThunder).toBe(false);
  expect(DUSK).toMatchObject({ hasThunder: false, rain: 0 });
});

type Ears = Window & { heard: { contexts: AudioContext[]; clicks: number; panners: PannerNode[]; level: () => number } };

test('the plaza can be heard from the first click, and falls silent when the tab is hidden', async ({ page }) => {
  test.setTimeout(limit(90_000));
  await page.addInitScript(() => {
    const heard: Ears['heard'] = { contexts: [], clicks: 0, panners: [], level: () => 0 };
    (window as unknown as Ears).heard = heard;
    window.AudioContext = class extends AudioContext {
      constructor() { super(); heard.contexts.push(this); }
    };
    const panner = BaseAudioContext.prototype.createPanner;
    BaseAudioContext.prototype.createPanner = function () {
      const made = panner.call(this);
      heard.panners.push(made);
      return made;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...when) {
      // Loops start without an offset. A step, a latch or a clap begins somewhere in the noise.
      if (when.length > 1) heard.clicks += 1;
      start.apply(this, when);
    };
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
      if (to instanceof AudioDestinationNode) {
        const meter = to.context.createAnalyser();
        connect.call(this, meter);
        heard.level = () => {
          const samples = new Float32Array(meter.fftSize);
          meter.getFloatTimeDomainData(samples);
          return Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        };
      }
      return connect.call(this, to);
    } as typeof AudioNode.prototype.connect;
  });
  const read = () => page.evaluate(() => {
    const { contexts, clicks, panners, level } = (window as unknown as Ears).heard;
    return { contexts: contexts.length, state: contexts.at(-1)?.state, clicks, level: level(), at: panners.map(({ positionX, positionY, positionZ }) => [positionX.value, positionZ.value, positionY.value]) };
  });

  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await expect(studio.getByRole('button', { name: 'Take the 60-second tour' })).toBeVisible({ timeout: limit(15000) });
  expect((await read()).contexts, 'nothing is made before the first click').toBe(0);
  await studio.getByRole('button', { name: 'Take the 60-second tour' }).click({ timeout: limit(15000) });
  await studio.getByRole('button', { name: 'End tour' }).click({ timeout: limit(25000) });
  const plaza = studio.getByRole('group', { name: 'Plaza movement area' });
  await expect(plaza).toBeFocused({ timeout: limit(20000) });
  expect(await read()).toMatchObject({ contexts: 1, state: 'running' });

  await studio.locator('summary').click();
  const toggle = studio.getByRole('button', { name: 'Sound', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await studio.locator('summary').click();
  await expect.poll(async () => (await read()).level, { timeout: limit(8000) }).toBeGreaterThan(0.0005);

  // The drone was already flying. Its sound is within its circle and moves with it.
  const [first] = (await read()).at;
  expect(Math.hypot(first![0]! - 9.1, first![1]! + 9.1)).toBeCloseTo(3.4, 1);
  await expect.poll(async () => Math.hypot((await read()).at[0]![0]! - first![0]!, (await read()).at[0]![1]! - first![1]!), { timeout: limit(8000) }).toBeGreaterThan(0.2);

  // Standing still is silent, and walking is not.
  const { clicks } = await read();
  await page.waitForTimeout(600);
  expect((await read()).clicks).toBe(clicks);
  await plaza.focus();
  await page.keyboard.down('w');
  await expect.poll(async () => (await read()).clicks, { timeout: limit(8000) }).toBeGreaterThan(clicks);
  await page.keyboard.up('w');

  // The latch is at the door he walks through, and the printer is in the room below the plaza.
  const before = (await read()).at.length;
  await studio.getByRole('button', { name: 'Travel to Workshop' }).click();
  await studio.getByRole('button', { name: 'Enter Workshop' }).click({ timeout: limit(12000) });
  await expect.poll(async () => (await read()).at.length, { timeout: limit(12000) }).toBeGreaterThan(before);
  const [x, z, y] = (await read()).at[before]!;
  const { position, size } = buildingById.workshop;
  expect(Math.hypot(x! - position[0], z! - position[2])).toBeLessThan(size[2] / 2 + 0.5);
  expect(y).toBeCloseTo(1.23, 1);
  await expect.poll(async () => (await read()).at.at(-1)![2], { timeout: limit(20000) }).toBeLessThan(-50);

  const setHidden = (isHidden: boolean) => page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, isHidden);
  await setHidden(true);
  await expect.poll(async () => (await read()).state).toBe('suspended');
  await setHidden(false);
  await expect.poll(async () => (await read()).state).toBe('running');

  await studio.locator('summary').click();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await read()).state).toBe('closed');
});
