import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PerspectiveCamera, Vector3 } from 'three';
import company from '../art/exports/rooms/company/manifest.json' with { type: 'json' };
import contact from '../art/exports/rooms/contact/manifest.json' with { type: 'json' };
import institute from '../art/exports/rooms/institute/manifest.json' with { type: 'json' };
import workshop from '../art/exports/rooms/workshop/manifest.json' with { type: 'json' };
import { pages } from '../src/content/pages';
import { portfolio } from '../src/content/portfolio';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';
import { ROOM_FLOOR } from '../src/universe/interiors';
import { readManifest } from '../src/universe/interiors/shellFiles';
import { FEATURED } from '../src/universe/interiors/workshopPlan';
import { tourStops } from '../src/universe/tour';
import { makeTourCamera } from '../src/universe/tourCamera';
import { limit } from './limits';

const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
if (software) {
  test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'low'), QUALITY_STORAGE_KEY);
  });
}

const last = tourStops.length;

async function takeTour(page: Page) {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.getByRole('button', { name: /60-second tour/ }).click({ timeout: limit(15000) });
  const card = studio.getByRole('region', { name: 'Guided tour' });
  await expect(card).toBeFocused({ timeout: limit(20000) });
  return { studio, card, movement: studio.getByRole('group', { name: 'Plaza movement area' }) };
}

test('the tour lasts about a minute and shows the main work', () => {
  const seconds = tourStops.reduce((sum, stop) => sum + stop.seconds, 0);
  expect(seconds).toBeGreaterThan(50);
  expect(seconds).toBeLessThan(70);
  const titles = tourStops.map(({ title }) => title);
  for (const { title } of portfolio.experience) expect(titles).toContain(title);
  const featured = FEATURED.map(({ slug }) => portfolio.projects.find((project) => project.slug === slug)?.title);
  expect(titles.filter((title) => portfolio.projects.some((project) => project.title === title))).toEqual(featured);
  expect(featured[0], 'the main project leads').toBe(portfolio.projects[0]!.title);
  expect(titles).toContain(portfolio.education[0]!.title);
});

test('every shot frames its boards, on a computer and on a phone', () => {
  const rooms = { company, contact, institute, workshop };
  const film = makeTourCamera();
  for (const [screen, aspect] of [['computer', 16 / 9], ['phone', 390 / 844]] as const) {
    for (const stop of tourStops) {
      if (!stop.room) continue;
      const { prints } = readManifest(rooms[stop.room]);
      const camera = new PerspectiveCamera(50, aspect, 0.1, 100);
      const seenAt = (seconds: number) => {
        film.step(camera, { stop, at: seconds, isPaused: false, isOver: false }, false);
        camera.updateMatrixWorld();
        return stop.boards.filter((name) => {
          const board = prints[name];
          expect(board, `${stop.title} has a board called ${name}`).toBeDefined();
          const [x, y, z] = board!.position;
          const at = new Vector3(x, y + ROOM_FLOOR, z).project(camera);
          return Math.abs(at.x) < 1 && Math.abs(at.y) < 1 && at.z < 1;
        });
      };
      const [start, end] = [seenAt(0), seenAt(stop.seconds)];
      if (screen === 'computer') expect(end, `${stop.title} on a ${screen}`).toEqual(stop.boards);
      else expect(end.length, `${stop.title} on a ${screen}`).toBeGreaterThan(0);
      // On a phone the wide pictures of the other two hang too close to the next display. Nothing may block these.
      const cover = stop.boards.find((name) => /^(trust-analyzer|srujan-os) cover$/.test(name));
      if (cover) expect([...start, ...end], `${stop.title} on a ${screen}`).toContain(cover);
    }
  }
});

test('the tour runs by itself, pauses, and ends with ways to get in touch', async ({ page }) => {
  test.setTimeout(limit(90_000));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio, card, movement } = await takeTour(page);
  await expect(card).toContainText(`1 of ${last}`);
  await expect(card).toContainText(`2 of ${last}`, { timeout: limit(20000) });

  await card.getByRole('button', { name: 'Pause' }).click();
  await page.waitForTimeout((tourStops[1]!.seconds + 1) * 1000);
  await expect(card).toContainText(`2 of ${last}`);
  await card.getByRole('button', { name: 'Play' }).click();

  // An open Settings panel holds it too.
  await studio.getByText('Settings', { exact: true }).click();
  await page.waitForTimeout((tourStops[1]!.seconds + 1) * 1000);
  await expect(card).toContainText(`2 of ${last}`);
  await page.keyboard.press('Escape');

  await card.getByRole('button', { name: 'Pause' }).click();
  for (let stop = 3; stop <= last; stop += 1) {
    await card.getByRole('button', { name: 'Next' }).click();
    await expect(card).toContainText(`${stop} of ${last}`);
  }
  await expect(card.getByRole('link', { name: 'Read the resume' })).toHaveAttribute('href', '/resume');
  await expect(card.getByRole('link', { name: 'Email me' })).toHaveAttribute('href', `mailto:${portfolio.email}`);
  await card.getByRole('button', { name: 'Walk around' }).click();
  await expect(card).toHaveCount(0);
  await expect(movement).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Back to plaza' })).toBeVisible({ timeout: limit(15000) });
});

test('Escape or a movement key ends the tour, and the plaza offers it again', async ({ page }) => {
  test.setTimeout(limit(60_000));
  const { studio, card, movement } = await takeTour(page);
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(movement).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Leave' })).toBeVisible();

  await studio.getByRole('button', { name: '60-second tour' }).click();
  await expect(card).toBeFocused();
  await card.getByRole('button', { name: 'Next' }).focus();
  await page.keyboard.press('w');
  await expect(card).toHaveCount(0);
  await expect(movement).toBeFocused();
});

test('a shared link has a title, a description and a picture that exists', async ({ page, request }) => {
  await page.goto('/');
  const content = (selector: string) => page.locator(`meta[${selector}]`).getAttribute('content');
  expect(await content('property="og:title"')).toContain(portfolio.name);
  expect(await content('name="description"')).toBe(portfolio.bio);
  expect(await content('name="twitter:card"')).toBe('summary_large_image');
  const image = new URL((await content('property="og:image"'))!);
  expect(image.protocol).toBe('https:');
  const picture = await request.get(image.pathname);
  expect(picture.headers()['content-type']).toBe('image/jpeg');
  expect((await picture.body()).byteLength).toBeLessThan(300_000);
});

test('every page answers with its own title and description, and the sitemap lists them all', async ({ request }) => {
  const heads = await Promise.all(pages.map(async ({ path, title }) => {
    const html = await (await request.get(path)).text();
    expect(html.match(/<title>/g), path).toHaveLength(1);
    expect(html).toContain(`<title>${title}</title>`);
    expect(html).toMatch(new RegExp(`rel="canonical" href="https://[^/"]+${path}"`));
    return /name="description" content="([^"]+)"/.exec(html)?.[1];
  }));
  expect(new Set(heads).size).toBe(pages.length);

  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect([...sitemap.matchAll(/<loc>https:\/\/[^/]+(\/[^<]*)<\/loc>/g)].map(([, path]) => path)).toEqual(pages.map(({ path }) => path));
  expect(await (await request.get('/robots.txt')).text()).toContain('/sitemap.xml');
  expect(await (await request.get('/404.html')).text()).toContain('noindex');
});
