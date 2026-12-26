import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { hear, newNote } from '../relay/room';
import type { Peer, Stand } from '../relay/room';
import { isSeated } from '../src/presence/track';
import { besideSeat, SEAT_YAW, seats } from '../src/universe/chaha';
import type { SeatId } from '../src/universe/chaha';
import { BENCH_BOX } from '../src/universe/street';
import { limit } from './limits';
import { enterPlaza, gap, makeRelay, movementOf, placeOf, plazaOf, walkTo } from './visitor';
import type { Spot, Visitor } from './visitor';

// ADR 0024, steps 2 and 3: sit for a chaha, and be seen sitting.
const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
if (software) test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

const SIT = 'Sit for a chaha';
const SEATED = 'Seated at the chaha stall with a glass of chaha. Press E to get up.';
const STANDING = 'You are standing by the chaha stall.';
/** Each seat is entered from its own end of the bench. */
const spots = (id: SeatId): { seat: Spot; beside: Spot } => ({ seat: [seats[id].x, seats[id].z], beside: [besideSeat(id).x, besideSeat(id).z] });
const [EAST, WEST] = [spots('path'), spots('far')];
const sitButton = (page: Page) => plazaOf(page).getByRole('button', { name: SIT });
const getUpButton = (page: Page) => plazaOf(page).getByRole('button', { name: 'Get up' });

async function walkToBench(visitor: Visitor) {
  // Off the path first, clear of its posts.
  await walkTo(visitor, [-3.6, -8], 0.5);
  await walkTo(visitor, EAST.beside);
  await expect(sitButton(visitor.page)).toBeVisible();
}

async function expectSeated({ page }: Visitor) {
  await expect(plazaOf(page).getByText(SEATED, { exact: true })).toBeVisible({ timeout: limit(10000) });
  await expect(getUpButton(page)).toBeVisible();
  await expect(sitButton(page)).toHaveCount(0);
}

async function sit(visitor: Visitor) {
  await visitor.page.keyboard.press('e');
  await expectSeated(visitor);
}

/** He stands beside the bench, in the plaza, and the keys are his again. */
async function expectStanding(visitor: Visitor, beside: Spot = EAST.beside) {
  const { page } = visitor;
  await expect(getUpButton(page)).toHaveCount(0, { timeout: limit(10000) });
  await expect(plazaOf(page).getByText(STANDING, { exact: true })).toBeVisible({ timeout: limit(10000) });
  await expect(movementOf(page), 'the plaza is still open').toBeFocused();
  await expect.poll(() => gap(placeOf(visitor), beside), { message: 'beside the bench', timeout: limit(8000) }).toBeLessThan(0.5);
}

test('he sits for a chaha, and gets up by E, the button, W and Escape', async ({ browser, baseURL }) => {
  test.setTimeout(limit(120_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  const errors: string[] = [];
  page.on('pageerror', ({ message }) => errors.push(message));
  await enterPlaza(visitor);
  await expect(sitButton(page), 'only near the bench').toHaveCount(0);
  await walkToBench(visitor);

  const ways: [name: string, getUp: () => Promise<void>][] = [
    ['E', () => page.keyboard.press('e')],
    ['the button', () => getUpButton(page).click()],
    ['W', () => page.keyboard.press('w', { delay: 100 })],
    ['Escape', () => page.keyboard.press('Escape')],
  ];
  for (const [name, getUp] of ways) {
    await test.step(name, async () => {
      // A click takes the focus, and has to give it back for E and W to work.
      if (name === 'E') await sitButton(page).click();
      else await page.keyboard.press('e');
      await expectSeated(visitor);
      await expect(movementOf(page)).toBeFocused();
      await expect.poll(() => gap(placeOf(visitor), EAST.seat), { timeout: limit(5000) }).toBeLessThan(0.06);
      await getUp();
      await expectStanding(visitor);
      await walkTo(visitor, EAST.beside);
    });
  }
  await test.step('asking twice before the next picture', async () => {
    // Both clicks land before the plaza can answer the first.
    await sitButton(page).evaluate(async (button: HTMLButtonElement) => {
      const { parentElement } = button;
      button.click();
      await Promise.resolve();
      parentElement!.querySelectorAll('button').forEach((other) => { if (other.textContent?.includes('Get up')) other.click(); });
    });
    await expectStanding(visitor);
    await expect(sitButton(page)).toBeVisible();
    await sit(visitor);
    await page.keyboard.press('e');
    await expectStanding(visitor);
  });
  await test.step('the bench is solid', async () => {
    await walkTo(visitor, EAST.beside);
    const before = visitor.heard.length;
    await page.keyboard.press('a', { delay: 1500 });
    await page.waitForTimeout(limit(350));
    const { position: [x, , z], half } = BENCH_BOX;
    expect(visitor.heard.slice(before).filter(([, atX, atZ]) => atX - x > half[0] - 0.3 && atX - x < half[0] && Math.abs(atZ - z) < half[2])).toEqual([]);
    expect(placeOf(visitor)[0]).toBeGreaterThan(x + half[0]);
  });
  expect(errors).toEqual([]);
  await page.context().close();
});

test('only somebody still, in the plaza, on a seat and facing the plaza counts as seated', () => {
  for (const { x, z } of Object.values(seats)) {
    const on = { at: 0, place: 'plaza', x, z, yaw: SEAT_YAW } as const;
    expect(isSeated(on, 0)).toBe(true);
    for (const off of [{ ...on, yaw: 0 }, { ...on, x: x + 0.07 }, { ...on, place: 'workshop' as const }]) expect(isSeated(off, 0)).toBe(false);
    expect(isSeated(on, 1.36), 'he walks across it').toBe(false);
  }
});

test('W still held from the walk does not stand him up again', async ({ browser, baseURL }) => {
  test.setTimeout(limit(60_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  await enterPlaza(visitor);
  await walkToBench(visitor);
  await page.keyboard.down('w');
  await sit(visitor);
  for (let i = 0; i < 8; i += 1) {
    // Pressing a key that is down sends what a held key repeats.
    await page.keyboard.down('w');
    await page.waitForTimeout(100);
  }
  await expect(getUpButton(page)).toBeVisible();
  await page.keyboard.up('w');
  await page.waitForTimeout(limit(400));
  await expect(getUpButton(page), 'letting go is not a press').toBeVisible();
  await page.keyboard.press('w', { delay: 100 });
  await expectStanding(visitor);
  await page.context().close();
});

test('the map and the tour both take him off the bench', async ({ browser, baseURL }) => {
  test.setTimeout(limit(120_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  const plaza = plazaOf(page);
  await enterPlaza(visitor);
  await walkToBench(visitor);
  await sit(visitor);
  await plaza.getByRole('button', { name: 'Travel to Workshop' }).click();
  await expect(plaza.getByRole('button', { name: 'Enter Workshop' })).toBeVisible();
  await expect(getUpButton(page)).toHaveCount(0);
  const [x] = placeOf(visitor);
  await page.keyboard.press('d', { delay: 500 });
  await expect.poll(() => Math.abs(placeOf(visitor)[0] - x) + Math.abs(placeOf(visitor)[1]), { message: 'he can walk', timeout: limit(5000) }).toBeGreaterThan(0.5);

  await plaza.getByRole('button', { name: 'Travel to Institute' }).click();
  await expect(plaza.getByRole('button', { name: 'Enter Institute' })).toBeVisible();
  // Round the stall by way of the path.
  await walkTo(visitor, [0, -12.5], 0.6);
  await walkToBench(visitor);
  await sit(visitor);
  await plaza.getByRole('button', { name: '60-second tour' }).click();
  await expect(getUpButton(page)).toHaveCount(0);
  await expect(plaza).toHaveAttribute('data-touring', 'true');
  await page.keyboard.press('Escape');
  await expect(plaza).not.toHaveAttribute('data-touring');
  await expect(movementOf(page)).toBeFocused();
  await expect(getUpButton(page), 'the tour does not sit him down again').toHaveCount(0);
  await page.context().close();
});

test('a new graphics quality leaves him seated, and he can still get up', async ({ browser, baseURL }) => {
  test.skip(software, 'The high tier needs hardware WebGL.');
  test.setTimeout(limit(60_000));
  const visitor = await makeRelay(browser, baseURL!).open();
  const { page } = visitor;
  await enterPlaza(visitor);
  await walkToBench(visitor);
  await sit(visitor);
  await page.getByText('Settings', { exact: true }).click();
  for (const quality of ['high', 'low']) {
    await page.getByLabel('Graphics quality').selectOption(quality);
    await page.waitForTimeout(1500);
    await expect(getUpButton(page)).toBeVisible();
    expect(gap(placeOf(visitor), EAST.seat)).toBeLessThan(0.06);
  }
  await page.getByText('Settings', { exact: true }).click();
  await getUpButton(page).click();
  await expectStanding(visitor);
  await page.context().close();
});

test('with reduced motion he is simply seated, also when it is turned on in the seat', async ({ browser, baseURL }) => {
  test.setTimeout(limit(90_000));
  const visitor = await makeRelay(browser, baseURL!).open({ reducedMotion: 'reduce' });
  const { page, heard } = visitor;
  await enterPlaza(visitor);
  await walkToBench(visitor);
  const before = heard.length;
  await sit(visitor);
  await expect.poll(() => gap(placeOf(visitor), EAST.seat), { timeout: limit(3000) }).toBeLessThan(0.06);
  expect(heard.length - before, 'one cut, and no walk to the bench').toBeLessThanOrEqual(2);
  await page.keyboard.press('e');
  await expectStanding(visitor);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await walkTo(visitor, EAST.beside);
  await sit(visitor);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(limit(500));
  await expect(getUpButton(page)).toBeVisible();
  await page.keyboard.press('e');
  await expectStanding(visitor);
  await page.context().close();
});

test('on an upright phone the button is large enough, the page scrolls and the pad stands him up', async ({ browser, baseURL }) => {
  test.setTimeout(limit(90_000));
  const visitor = await makeRelay(browser, baseURL!).open({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  const { page } = visitor;
  await enterPlaza(visitor);
  const turn = plazaOf(page).getByRole('button', { name: 'Continue like this' });
  await expect(turn).toBeVisible();
  await walkToBench(visitor);
  await expect(turn, 'the turn message does not cover the button').toHaveCount(0);

  const expectLarge = async (button: Locator) => {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  };
  await expectLarge(sitButton(page));
  await sitButton(page).tap();
  await expectSeated(visitor);
  await expectLarge(getUpButton(page));

  const canvas = movementOf(page).locator('canvas');
  await canvas.scrollIntoViewIfNeeded();
  const view = (await canvas.boundingBox())!;
  const [x, y] = [Math.round(view.x + view.width / 2), Math.round(view.y + view.height * 0.4)];
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(limit(400));
  await expect(getUpButton(page), 'a tap on the view goes nowhere').toBeVisible();

  const scrolled = await page.evaluate(() => window.scrollY);
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (const moved of [25, 50, 75, 100]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - moved }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.detach();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(getUpButton(page), 'scrolling does not stand him up').toBeVisible();

  const pad = plazaOf(page).getByRole('button', { name: 'Move through the plaza' });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.1);
  await page.mouse.down();
  await page.waitForTimeout(100);
  await page.mouse.up();
  await expectStanding(visitor);
  await page.context().close();
});

test('everyone gets a seat, from either end of the bench', async ({ browser, baseURL }) => {
  test.setTimeout(limit(120_000));
  const relay = makeRelay(browser, baseURL!);
  const first = await relay.open();
  await enterPlaza(first);
  await walkToBench(first);
  const before = first.heard.length;
  await sit(first);
  await expect.poll(() => gap(placeOf(first), EAST.seat), { timeout: limit(5000) }).toBeLessThan(0.06);
  expect(Math.abs(Math.sin((first.heard.at(-1)![3] - Math.PI) / 2)), 'he faces the plaza').toBeLessThan(0.05);
  if (!software) {
    const way = first.heard.slice(before - 1).map(([, x, z]): Spot => [x, z]);
    const steps = way.slice(1).map((at, i) => gap(at, way[i]!));
    expect(Math.max(...steps), 'the others see him go there, and no slide').toBeLessThan(0.4);
  }

  // The second one comes later, and sits down from the far end.
  const second = await relay.open({ reducedMotion: 'reduce' });
  await enterPlaza(second);
  await expect(plazaOf(second.page).getByText('2 people exploring right now')).toBeVisible({ timeout: limit(10000) });
  await walkTo(second, [0, -10], 0.6);
  await walkTo(second, [-7.6, -10], 0.6);
  await walkTo(second, WEST.beside);
  await expect(sitButton(second.page)).toBeVisible();
  await sit(second);
  await expect.poll(() => gap(placeOf(second), WEST.seat), { timeout: limit(5000) }).toBeLessThan(0.06);
  await second.page.keyboard.press('e');
  await expectStanding(second, WEST.beside);

  // Both may also want the same end. Nobody is refused, and nobody is moved.
  await walkTo(second, [-7.6, -10], 0.6);
  await walkTo(second, [-3, -10], 0.6);
  await walkToBench(second);
  await sit(second);
  await expect.poll(() => Math.min(gap(placeOf(second), EAST.seat), gap(placeOf(second), WEST.seat)), { timeout: limit(5000) }).toBeLessThan(0.06);
  await expect(getUpButton(first.page)).toBeVisible();
  expect(gap(placeOf(first), EAST.seat)).toBeLessThan(0.06);
  await Promise.all([first.page.context().close(), second.page.context().close()]);
});

test('a second page draws a seated visitor lower than a standing one, also when it joins later', async ({ browser, baseURL }) => {
  test.setTimeout(limit(90_000));
  const relay = makeRelay(browser, baseURL!);
  // A visitor without a page, so that only his place and heading differ between the pictures.
  const other: Peer = { note: newNote(Date.now()), save(note) { other.note = note; }, send() {}, close() {} };
  const put = (stand: Stand) => hear(other, [...relay.inside].filter((peer) => peer !== other), JSON.stringify(stand), Date.now());
  relay.inside.add(other);
  put([0, ...EAST.seat, SEAT_YAW, 0]);
  const visitor = await relay.open({ reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });
  await enterPlaza(visitor);
  const canvas = movementOf(visitor.page).locator('canvas');

  /** The brightness of the 3D view alone, without the page's own labels over it. */
  const [width, height] = [1280, 720];
  const picture = () => canvas.evaluate((element, size) => new Promise<number[]>((resolve, reject) => {
    requestAnimationFrame(() => {
      const context = new OffscreenCanvas(size[0]!, size[1]!).getContext('2d');
      if (!context) return reject(new Error('Unable to sample the plaza.'));
      context.drawImage(element as HTMLCanvasElement, 0, 0, size[0]!, size[1]!);
      const { data } = context.getImageData(0, 0, size[0]!, size[1]!);
      resolve(Array.from({ length: data.length / 4 }, (_, i) => Math.round((data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3)));
    });
  }), [width, height]);
  /** The first and last row where two pictures differ. */
  const rows = (one: number[], two: number[]) => {
    const changed = Array.from({ length: height }, (_, y) => y).filter((y) => {
      let count = 0;
      for (let i = y * width; i < (y + 1) * width; i += 1) if (Math.abs(one[i]! - two[i]!) > 12) count += 1;
      return count >= 3;
    });
    return { top: changed[0] ?? NaN, bottom: changed.at(-1) ?? NaN };
  };
  const shoot = async () => {
    await visitor.page.waitForTimeout(limit(1000));
    return picture();
  };

  // His figure is made after the plaza is ready.
  await visitor.page.waitForTimeout(limit(3000));
  const joinedLater = await shoot();
  put([1, 0, 0, 0, 0]);
  const empty = await shoot();
  expect(rows(empty, await shoot()).top, 'nothing else moves').toBeNaN();
  const drawn = async (yaw: number) => {
    put([0, ...EAST.seat, yaw, 0]);
    return rows(empty, await shoot());
  };
  const away = await drawn(SEAT_YAW + Math.PI);
  const across = await drawn(SEAT_YAW + Math.PI / 2);
  const seated = await drawn(SEAT_YAW);
  const tall = away.bottom - away.top;
  expect(tall, 'he is seen at all').toBeGreaterThan(20);
  expect(Math.abs(across.top - away.top), 'one who passes by stands').toBeLessThan(tall * 0.08);
  expect(seated.top - away.top, 'seated').toBeGreaterThan(tall * 0.15);
  expect(Math.abs(rows(empty, joinedLater).top - seated.top), 'seated already when the page joined').toBeLessThanOrEqual(2);
  await visitor.page.context().close();
});
