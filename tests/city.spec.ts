import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import deployment from '../vercel.json' with { type: 'json' };
import { COMPANY_STORAGE_KEY } from '../src/preferences/company';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';
import { countActivity, MOST_EVENTS, readEvents } from '../src/universe/activity';
import { climateAt, describeWeather, DUSK, readWeather, SKY_SLOTS, sunOver } from '../src/universe/climate';
import { AT_DUSK, daylightOf } from '../src/universe/interiors/daylight';
import { paintInstitute } from '../src/universe/laterite';
import { limit } from './limits';

const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
test.use({
  // The live sky, but never the real relay.
  storageState: { cookies: [], origins: [{ origin: 'http://127.0.0.1:4173', localStorage: [{ name: COMPANY_STORAGE_KEY, value: 'alone' }] }] },
  ...(software && { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } }),
});
if (software) test.beforeEach(({ page }) => page.addInitScript((key) => localStorage.setItem(key, 'low'), QUALITY_STORAGE_KEY));

const at = (clock: string, day = '2026-12-25') => Date.parse(`${day}T${clock}:00+05:30`);
const HOUR = 3_600_000;

test('the sun over Hubballi rises, peaks and sets when the almanac says', () => {
  // Sunrise 06:52 and sunset 18:06 on 25 December 2026, from Open-Meteo.
  for (const clock of ['06:52', '18:06']) expect(Math.abs(sunOver(at(clock)).altitude + 0.8)).toBeLessThan(0.7);
  expect(sunOver(at('08:00')).isRising).toBe(true);
  expect(sunOver(at('16:00')).isRising).toBe(false);
  // At noon the sun stands 90° less the gap between its latitude and the city's.
  expect(sunOver(at('12:29')).altitude).toBeCloseTo(90 - 15.36 - 23.4, 0);
  expect(sunOver(at('00:30')).altitude).toBeLessThan(-60);
});

test('every hour and weather gives a whole sky, and lamps follow the dark', () => {
  expect(DUSK.sky).toHaveLength(SKY_SLOTS * 3);
  for (let hour = 0; hour < 24; hour += 0.5) {
    for (const weather of [null, ...[0, 3, 45, 51, 65, 95].map((code) => ({ celsius: 25, code, cloud: code ? 1 : 0 }))]) {
      const { sky, key, lamps } = climateAt(at('00:00') + hour * HOUR, weather);
      expect(sky.every(Number.isFinite)).toBe(true);
      expect(key.position[1]).toBeGreaterThan(5);
      expect(lamps).toBeGreaterThanOrEqual(0);
    }
  }
  expect(climateAt(at('12:30'), null).lamps).toBe(0);
  expect(climateAt(at('22:00'), null).lamps).toBe(1);
  expect(climateAt(at('12:30'), { celsius: 24, code: 65, cloud: 1 }).rain).toBe(1);
  expect(climateAt(at('12:30'), { celsius: 24, code: 0, cloud: 0 }).rain).toBe(0);
});

test('answers that make no sense count as not knowing', () => {
  expect(readWeather({ current: { temperature_2m: 25.1, weather_code: 3, cloud_cover: 85 } })).toEqual({ celsius: 25.1, code: 3, cloud: 0.85 });
  for (const answer of [null, {}, { current: { temperature_2m: '25', weather_code: 3, cloud_cover: 1 } }, 'no']) expect(readWeather(answer)).toBeNull();
  expect(describeWeather({ celsius: 20, code: 61, cloud: 1 })).toBe('light rain');
  expect(readEvents({ message: 'API rate limit exceeded' })).toBeNull();
});

test('a window stands for one piece of work in the past week', () => {
  const now = at('12:00');
  const event = (id: number, type: string, hours: number) => ({ id: `${id}`, type, at: now - hours * HOUR });
  const events = [event(1, 'PushEvent', 1), event(1, 'PushEvent', 1), event(2, 'WatchEvent', 2), event(3, 'DeleteEvent', 2), event(4, 'PullRequestEvent', 30), event(5, 'PushEvent', 24 * 8)];
  expect(countActivity(events, now, false)).toEqual({ week: 2, today: 1, isPartial: false });
  expect(countActivity(Array.from({ length: 400 }, (_, id) => event(id, 'PushEvent', 1)), now, true).week).toBe(MOST_EVENTS);
});

test('at dusk the rooms keep their baked light, by day the windows light them, and at night the view darkens', () => {
  expect(AT_DUSK).toMatchObject({ day: 0, night: 0 });
  const noon = daylightOf(climateAt(at('12:30'), null));
  expect(noon).toMatchObject({ day: 1, night: 0 });
  expect(Math.min(...noon.low, ...noon.high)).toBeGreaterThan(0.2);
  const midnight = daylightOf(climateAt(at('23:30'), null));
  expect(midnight.day).toBe(0);
  expect(midnight.night).toBeGreaterThan(0.5);
});

test('the studio follows the clock and asks nobody for the weather', async ({ page }) => {
  test.setTimeout(limit(60_000));
  const asked: string[] = [];
  page.on('request', (request) => { if (!request.url().startsWith('http://127.0.0.1')) asked.push(request.url()); });
  await page.clock.setFixedTime(at('12:30'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#studio');
  await expect(page.getByRole('button', { name: 'Enter Srujan Universe' })).toBeVisible({ timeout: limit(15000) });
  await page.waitForTimeout(1500);
  expect(asked.filter((url) => !/^(blob|data):/.test(url))).toEqual([]);
});

test('Low downloads only its own part of the campus', async ({ page }) => {
  test.setTimeout(limit(60_000));
  await page.addInitScript((key) => localStorage.setItem(key, 'low'), QUALITY_STORAGE_KEY);
  await page.route(/api\.(open-meteo|github)\.com/, (route) => route.fulfill({ status: 403, json: {} }));
  const campuses = new Set<string>();
  page.on('request', (request) => { const name = /campus-v2[^/]*\.glb/.exec(request.url()); if (name) campuses.add(name[0]); });
  await enterPlaza(page);
  expect([...campuses]).toEqual([expect.stringMatching(/^campus-v2-low-/)]);
});

test('the Institute turns red once, and the Company keeps its limestone', () => {
  const stone = [0.8, 0.8, 0.8, 1];
  const geometry = new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute([6.5, 3, -18, 18, 3, -4], 3))
    .setAttribute('color', new Float32BufferAttribute([...stone, ...stone], 4));
  const wall = new Mesh(geometry, new MeshStandardMaterial({ name: 'Limestone' }));
  paintInstitute(wall);
  const once = [...geometry.getAttribute('color').array];
  expect(once[0]! / once[1]!).toBeGreaterThan(3);
  once.slice(3).forEach((channel, index) => expect(channel).toBeCloseTo([1, ...stone][index]!));
  // Every visit and every change of quality dresses the same cached geometry again.
  paintInstitute(wall);
  expect([...geometry.getAttribute('color').array]).toEqual(once);
});

async function enterPlaza(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.getByRole('button', { name: 'Enter Srujan Universe' }).click({ timeout: limit(15000) });
  await expect(studio.getByRole('group', { name: 'Plaza movement area' })).toBeFocused({ timeout: limit(20000) });
  return studio;
}

test('the plaza says what its sky and windows stand for, and the visitor can choose dusk', async ({ page }) => {
  test.setTimeout(limit(60_000));
  const asked: string[] = [];
  await page.clock.setFixedTime(at('15:00'));
  await page.route('https://api.open-meteo.com/**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({ json: { current: { temperature_2m: 23.6, weather_code: 63, cloud_cover: 100 } } });
  });
  await page.route('https://api.github.com/**', (route) => {
    asked.push(route.request().url());
    return route.fulfill({ json: [{ id: '1', type: 'PushEvent', created_at: new Date(at('14:00')).toISOString() }, { id: '2', type: 'PullRequestEvent', created_at: new Date(at('14:00', '2026-12-22')).toISOString() }] });
  });
  const studio = await enterPlaza(page);
  await expect(studio.getByText('Hubballi–Dharwad 3:00 pm, 24°C, rain')).toBeVisible({ timeout: limit(15000) });
  await expect(studio.getByRole('link', { name: /^2 windows lit by this week’s GitHub activity/ })).toHaveAttribute('href', /^https:\/\/github\.com\//);
  await expect(studio.getByText('1 in the past day')).toBeVisible();
  expect(asked).toHaveLength(2);

  await studio.getByText('Settings', { exact: true }).click();
  await expect(studio.getByRole('link', { name: /Open-Meteo/ })).toBeVisible();
  await studio.getByLabel('Sky outside').selectOption('dusk');
  await expect(studio.getByText('Hubballi–Dharwad 3:00 pm')).toHaveCount(0);
  await page.reload();
  await enterPlaza(page);
  await expect(studio.getByRole('navigation', { name: 'Plaza map' })).toBeVisible();
  expect(asked, 'dusk asks nobody').toHaveLength(2);
});

test('without an answer the plaza still opens, and claims nothing', async ({ page }) => {
  test.setTimeout(limit(60_000));
  await page.route(/api\.(open-meteo|github)\.com/, (route) => route.fulfill({ status: 403, json: {} }));
  await page.clock.setFixedTime(at('10:05'));
  const studio = await enterPlaza(page);
  await expect(studio.getByText('The Plaza, Hubballi–Dharwad.', { exact: true })).toBeAttached({ timeout: limit(15000) });
  await expect(studio.getByText('A chaha stall selling tea and a parked auto-rickshaw')).toBeAttached();
  await expect(studio.locator('.city-note')).toHaveText('Hubballi–Dharwad 10:05 am', { timeout: limit(15000) });
});

test('the site may reach the two live sources, the relay and nothing else', () => {
  const policy = deployment.headers.flatMap(({ headers }) => headers).find(({ key }) => key === 'Content-Security-Policy')!.value;
  expect(policy).toContain("connect-src 'self' https://api.open-meteo.com https://api.github.com wss://srujan-universe-relay.srujanmirji10.workers.dev;");
});
