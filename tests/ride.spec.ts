import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { besideAuto } from '../src/universe/ride';
import { AUTO } from '../src/universe/street';
import { limit } from './limits';
import { enterPlaza, gap, makeRelay, movementOf, placeOf, plazaOf, walkTo } from './visitor';
import type { Spot, Visitor } from './visitor';

// ADR 0026, step 2: one visitor drives the parked auto round the plaza.
const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
if (software) test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

const ABOARD = 'You are in the driver’s seat of the auto. Press W to go, S to stop and E to get out.';
const LEFT = 'You are standing beside the parked auto.';
const door = besideAuto(-1);
const DOOR: Spot = [door.x, door.z];

const button = (page: Page, name: string) => plazaOf(page).getByRole('button', { name, exact: true });
const driveButton = (page: Page) => button(page, 'Drive the auto');
const getOutButton = (page: Page) => button(page, 'Get out');

async function walkToAuto(visitor: Visitor) {
  await button(visitor.page, 'Travel to Institute').click();
  await expect(button(visitor.page, 'Enter Institute')).toBeVisible();
  // The relay hears a little later where he is now.
  await visitor.page.waitForTimeout(limit(350));
  // Between the door and the posts of the path.
  await walkTo(visitor, [2.6, -13.6], 0.5);
  await walkTo(visitor, DOOR, 0.4);
}

async function getIn({ page }: Visitor) {
  await page.keyboard.press('e');
  await expect(plazaOf(page).getByText(ABOARD, { exact: true })).toBeVisible({ timeout: limit(10000) });
  await expect(getOutButton(page)).toBeVisible();
  await expect(driveButton(page)).toHaveCount(0);
}

/** The auto is at its stand again, with him beside it and the keys his. */
async function expectOut(visitor: Visitor) {
  const { page } = visitor;
  await expect(plazaOf(page).getByText(LEFT, { exact: true })).toBeVisible({ timeout: limit(10000) });
  await expect(getOutButton(page)).toHaveCount(0);
  await expect(movementOf(page)).toBeFocused();
  await expect(driveButton(page)).toBeVisible({ timeout: limit(5000) });
  await expect.poll(() => gap(placeOf(visitor), DOOR), { message: 'beside the stand', timeout: limit(5000) }).toBeLessThan(0.6);
}

/** The share of the 3D view, from 0 to 1, that is not the same after `milliseconds`. */
const change = (page: Page, milliseconds: number) => movementOf(page).locator('canvas').evaluate(async (canvas, wait) => {
  const picture = () => new Promise<Uint8ClampedArray>((resolve) => {
    requestAnimationFrame(() => {
      const context = new OffscreenCanvas(160, 120).getContext('2d')!;
      context.drawImage(canvas as HTMLCanvasElement, 0, 0, 160, 120);
      resolve(context.getImageData(0, 0, 160, 120).data);
    });
  });
  const before = await picture();
  await new Promise((resolve) => { setTimeout(resolve, wait); });
  const after = await picture();
  return after.filter((value, index) => Math.abs(value - before[index]!) > 12).length / after.length;
}, milliseconds);

test('he drives the auto, stops, and gets out by E, the button and Escape while it moves', async ({ browser, baseURL }) => {
  test.setTimeout(limit(120_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await enterPlaza(visitor);
  await expect(driveButton(page), 'only near the auto').toHaveCount(0);
  await walkToAuto(visitor);

  await test.step('it waits, goes and stops', async () => {
    await getIn(visitor);
    await expect(button(page, 'Chime')).toHaveCount(0);
    await page.waitForTimeout(limit(1500));
    expect(await change(page, limit(700)), 'it waits for Go').toBeLessThan(0.05);
    await button(page, 'Go').press('Enter');
    await expect(button(page, 'Stop'), 'the same button, so the focus stays').toBeFocused();
    await page.waitForTimeout(limit(1500));
    expect(await change(page, limit(700)), 'it drives').toBeGreaterThan(0.2);
    await button(page, 'Stop').press('Enter');
    await expect(button(page, 'Go')).toBeFocused();
    await page.waitForTimeout(limit(4000));
    expect(await change(page, limit(700)), 'it has stopped').toBeLessThan(0.05);
  });
  await test.step('everyone else sees him wait at the stand', () => {
    expect(gap(placeOf(visitor), DOOR)).toBeLessThan(0.6);
  });
  await getOutButton(page).click();
  await expectOut(visitor);

  for (const [name, getOut] of [
    ['E', () => page.keyboard.press('e')],
    ['the button', () => getOutButton(page).click()],
    ['Escape', () => page.keyboard.press('Escape')],
  ] as const) {
    await test.step(`${name}, while it moves`, async () => {
      await getIn(visitor);
      await page.keyboard.press('w');
      await expect(button(page, 'Stop')).toBeVisible();
      for (const key of ['a', 'd', 'c']) await page.keyboard.press(key);
      await page.waitForTimeout(limit(1200));
      await expect(getOutButton(page), 'the other keys do not put him out').toBeVisible();
      await getOut();
      await expectOut(visitor);
    });
  }

  await test.step('he can walk, and the auto is solid again', async () => {
    const before = visitor.heard.length;
    // The view points along the auto, which stands on his right or his left.
    await page.keyboard.press('a', { delay: 900 });
    await page.keyboard.press('d', { delay: 2000 });
    await page.waitForTimeout(limit(350));
    const walked = visitor.heard.slice(before);
    expect(Math.max(...walked.map(([, x, z]) => gap([x, z], DOOR)))).toBeGreaterThan(0.5);
    const { position: [x, , z], half, yaw } = AUTO;
    const inside = walked.filter(([, atX, atZ]) => {
      const [dx, dz] = [atX - x, atZ - z];
      return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < half[0] && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < half[2];
    });
    expect(inside).toEqual([]);
  });
  expect(errors).toEqual([]);
  await page.context().close();
});

test('the map ends the ride, and the tour works after one', async ({ browser, baseURL }) => {
  test.setTimeout(limit(120_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  await enterPlaza(visitor);
  await walkToAuto(visitor);
  await getIn(visitor);
  await page.keyboard.press('w');
  await page.waitForTimeout(limit(1500));
  await button(page, 'Travel to Workshop').click();
  await expect(button(page, 'Enter Workshop')).toBeVisible();
  await expect(getOutButton(page)).toHaveCount(0);
  const at = placeOf(visitor);
  await page.keyboard.press('d', { delay: 500 });
  await expect.poll(() => gap(placeOf(visitor), at), { message: 'he can walk', timeout: limit(5000) }).toBeGreaterThan(0.5);

  await walkToAuto(visitor);
  await expect(driveButton(page), 'the auto is back at its stand').toBeVisible();
  await getIn(visitor);
  await page.keyboard.press('w');
  await page.waitForTimeout(limit(1500));
  // The tour is not offered on board, so this is the way to it.
  await getOutButton(page).click();
  await button(page, '60-second tour').click();
  await expect(plazaOf(page)).toHaveAttribute('data-touring', 'true');
  await page.keyboard.press('Escape');
  await expect(plazaOf(page)).not.toHaveAttribute('data-touring');
  await expect(getOutButton(page)).toHaveCount(0);
  await page.context().close();
});

test('a new graphics quality leaves him driving', async ({ browser, baseURL }) => {
  test.skip(software, 'The high tier needs hardware WebGL.');
  test.setTimeout(limit(60_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  await enterPlaza(visitor);
  await walkToAuto(visitor);
  await getIn(visitor);
  await page.keyboard.press('w');
  await page.getByText('Settings', { exact: true }).click();
  for (const quality of ['high', 'low']) {
    await page.getByLabel('Graphics quality').selectOption(quality);
    await page.waitForTimeout(1500);
    await expect(button(page, 'Stop')).toBeVisible();
    expect(await change(page, 700), 'it still drives').toBeGreaterThan(0.2);
  }
  await page.getByText('Settings', { exact: true }).click();
  await getOutButton(page).click();
  await expectOut(visitor);
  await page.context().close();
});

test('with reduced motion the auto stays parked, also when it is turned on during a ride', async ({ browser, baseURL }) => {
  test.setTimeout(limit(90_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  await enterPlaza(visitor);
  await walkToAuto(visitor);
  await getIn(visitor);
  await page.keyboard.press('w');
  await page.waitForTimeout(limit(1000));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(getOutButton(page)).toHaveCount(0, { timeout: limit(5000) });
  await expect(plazaOf(page).getByText('The auto stays parked while reduced motion is on.')).toBeVisible();
  await expect(driveButton(page)).toHaveCount(0);
  await page.keyboard.press('e');
  await expect(getOutButton(page)).toHaveCount(0);
  await page.context().close();
});

test('on an upright phone the ride works by touch, with buttons that are large enough', async ({ browser, baseURL }) => {
  test.setTimeout(limit(90_000));
  const visitor = await makeRelay(browser, baseURL!).open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const { page } = visitor;
  await enterPlaza(visitor);
  await walkToAuto(visitor);
  await expect(button(page, 'Continue like this'), 'the turn message does not cover the button').toHaveCount(0);
  await driveButton(page).tap();
  await expect(getOutButton(page)).toBeVisible({ timeout: limit(10000) });
  await expect(button(page, 'Move through the plaza')).toHaveCount(0);
  for (const name of ['Go', 'Get out']) {
    const box = (await button(page, name).boundingBox())!;
    expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width, `${name} is on the screen`).toBeLessThanOrEqual(390);
  }
  await button(page, 'Go').tap();
  await page.waitForTimeout(limit(1500));
  expect(await change(page, limit(700)), 'it drives').toBeGreaterThan(0.2);
  await getOutButton(page).tap();
  await expect(driveButton(page)).toBeVisible({ timeout: limit(10000) });
  await expect(button(page, 'Move through the plaza')).toBeVisible();
  await page.context().close();
});
