import { expect, test } from '@playwright/test';
import { limit } from './limits';
import type { Page } from '@playwright/test';
import { routeLength, seatRoutes } from '../src/interactions/seat';
import { buildings, doorstep, nearestDoor } from '../src/universe/buildings';
import { arrivalPoint, EXIT, interiors, ROOM_FLOOR, spotAt } from '../src/universe/interiors';
import { portfolio } from '../src/content/portfolio';
import { canReachPC, cinematicDelta, timing, transition } from '../src/interactions/sequence';
import type { Phase, Sequence } from '../src/interactions/sequence';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';

const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
// The shared runner draws with software WebGL on two cores, several times slower than a laptop.
const slowRunner = Boolean(process.env.CI) && software;
const LONG_TEST = slowRunner ? 180_000 : 60_000;

if (software) {
  test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'low'), QUALITY_STORAGE_KEY);
  });
}

async function approachComputer(page: Page) {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  const enable = studio.getByRole('button', { name: 'Walk there myself' });
  await expect(enable).toBeVisible({ timeout: limit(15000) });
  await enable.click();
  const viewport = studio.getByRole('group', { name: 'Studio movement area' });
  await expect(viewport).toBeFocused();
  // Measure the strafe on render frames. Rapier clamps the delta on slow
  // frames, so a wall-clock hold can finish before the capsule clears the chair.
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
  await page.keyboard.down('d');
  try {
    await page.evaluate(() => new Promise<void>((resolve) => {
      let previous = performance.now();
      let elapsed = 0;
      function frame(now: number) {
        elapsed += Math.max(0, Math.min(500, now - previous));
        previous = now;
        if (elapsed >= 430) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }));
  } finally {
    await page.keyboard.up('d');
  }
  await page.keyboard.down('w');
  try {
    await expect(studio.getByRole('button', { name: 'Use computer' })).toHaveAttribute('data-available', 'true');
  } finally {
    await page.keyboard.up('w');
  }
  return { studio, viewport };
}

test('eligibility rejects occlusion and uses a wider radius only to retain an active target', () => {
  expect(canReachPC(false, 1.6, true)).toBe(false);
  expect(canReachPC(true, 1.6, true)).toBe(true);
  expect(canReachPC(true, 1.3, false)).toBe(false);
  expect(canReachPC(true, 1.8, true)).toBe(false);
});

test('slow cinematic frames retain the power cue and finish before the phase watchdog', () => {
  expect(cinematicDelta(1 / 60)).toBe(1 / 60);
  expect(cinematicDelta(10)).toBeLessThan(timing.boot * 0.48);
  for (const duration of [timing.sit, timing.boot, timing.handoff]) {
    // One frame every 750 ms used to exhaust the six-second fallback timer.
    const frames = Math.ceil(duration / cinematicDelta(0.75));
    expect(frames * 0.75).toBeLessThan(6);
  }
});

test('cancelling each cinematic phase invalidates callbacks and permits a new start', () => {
  const interrupted: Phase[] = ['align', 'sit', 'boot', 'handoff', 'exit'];
  for (const phase of interrupted) {
    const state: Sequence = { phase, token: 4 };
    const cancelled = transition(state, { type: 'cancel' });
    const fresh = transition(cancelled, { type: 'start' });
    expect(fresh).toEqual({ phase: 'align', token: 6 });
    expect(transition(fresh, { type: 'complete', phase, token: 4 })).toBe(fresh);
    expect(transition(fresh, { type: 'start' })).toBe(fresh);
  }
});

test('seat routes offer a detour around the front of the desk', () => {
  const [direct, detour] = seatRoutes([1.2, 0.87, -2]);
  expect(direct?.[0]?.[2]).toBe(0.12);
  // The detour comes straight forward before crossing, clear of the desk corner.
  expect(detour?.[0]).toEqual([1.2, 0.87, 0.12]);
  expect(detour?.slice(1)).toEqual(direct);
  expect(routeLength([0, 0, 0], [[3, 0, 4], [3, 0, 5]])).toBe(6);
});

test('one click walks from the doorway to the plaza, and Escape on the way returns to the entry', async ({ page }) => {
  test.setTimeout(LONG_TEST);
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  const enter = studio.getByRole('button', { name: 'Enter Srujan Universe' });
  await expect(enter).toBeVisible({ timeout: limit(15000) });
  await enter.press('Enter');
  await expect(studio.getByRole('status')).toContainText('Moving to the chair');
  await page.keyboard.press('Escape');
  await expect(enter).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toHaveCount(0);

  await enter.click();
  await expect(studio.getByRole('group', { name: 'Plaza movement area' })).toBeFocused({ timeout: limit(20000) });
  await studio.getByRole('button', { name: 'Leave' }).click();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toBeVisible();
  // Tabbing off the movement area removes the walking buttons, so focus moves to the entry.
  await page.keyboard.press('Tab');
  await expect(enter).toBeFocused();
});

test('every room keeps its arrival point, exit and displays clear of furniture', () => {
  const bodyRadius = 0.3;
  for (const [id, interior] of Object.entries(interiors)) {
    const [width, height, depth] = interior.size;
    const blocked = (x: number, z: number) => interior.solids.some(({ half, position, turn = 0 }) => {
      const [dx, dz] = [x - position[0], z - position[2]];
      return position[1] - half[1] < 1.8
        && Math.abs(dx * Math.cos(turn) - dz * Math.sin(turn)) < half[0] + bodyRadius
        && Math.abs(dx * Math.sin(turn) + dz * Math.cos(turn)) < half[2] + bodyRadius;
    });
    const [x, floor, z] = arrivalPoint(interior);
    expect(floor).toBe(ROOM_FLOOR);
    expect(blocked(x, z), `${id} arrival`).toBe(false);
    expect(blocked(0, depth / 2 - 0.5), `${id} exit`).toBe(false);
    expect(spotAt(interior, 0, depth / 2 - 0.5)).toBe(EXIT);
    expect(interior.exhibits.length, `${id} displays`).toBeGreaterThan(0);
    for (const { title, position } of interior.exhibits) {
      expect(blocked(position[0], position[2]), `${id}: ${title}`).toBe(false);
      expect(spotAt(interior, position[0], position[2])).toBe(title);
      expect(Math.abs(position[0])).toBeLessThan(width / 2);
      expect(Math.abs(position[2])).toBeLessThan(depth / 2);
    }
    expect(height).toBeGreaterThan(3);
  }
});

test('a Workshop panel stays selected from its face out to reading distance', () => {
  // The large displays. The two stands beside the aisle are narrower.
  const panels = interiors.workshop.solids.filter(({ turn, half }) => turn && half[0] > 2);
  expect(panels).toHaveLength(3);
  panels.forEach(({ position: [x, , z], turn = 0 }, index) => {
    const title = ['Buy N Build', 'VAJRA', 'Vision3D'][index];
    for (const [out, asides] of [[0.4, [-1.9, 0, 1.9]], [1.5, [-1.4, 0, 1.4]], [3, [0, -Math.sign(x)]]] as const) {
      for (const aside of asides) for (const glance of out < 1 ? [-0.6, 0, 0.6] : [0]) {
        const at = [x + Math.sin(turn) * out + Math.cos(turn) * aside, z + Math.cos(turn) * out - Math.sin(turn) * aside] as const;
        expect(spotAt(interiors.workshop, ...at, turn + glance), `${title}, ${out} m out, ${aside} m aside, looking ${glance}`).toBe(title);
      }
    }
  });
  // Walking the aisle offers each project once, in order.
  const aisle = Array.from({ length: 200 }, (_, step) => spotAt(interiors.workshop, 0, 5.1 - step * 0.05, 0));
  expect(aisle.filter((title, step) => title !== aisle[step - 1])).toEqual(['Buy N Build', 'VAJRA', 'Vision3D', 'SRUJAN OS']);
  // Between two panels, the one being looked at wins.
  expect(spotAt(interiors.workshop, 0, 0, 0.5)).toBe('Vision3D');
  expect(spotAt(interiors.workshop, 0, 0, -0.5)).toBe('VAJRA');
  // Two small screens that face each other: between them, the one being looked at wins.
  const [megha, trust] = ['MEGHA-DRISHTI', 'Trust Analyzer'].map((title) => interiors.workshop.exhibits.find((exhibit) => exhibit.title === title)!);
  const between = [(megha!.position[0] + trust!.position[0]) / 2, (megha!.position[2] + trust!.position[2]) / 2] as const;
  for (const { title, display } of [megha!, trust!]) {
    expect(spotAt(interiors.workshop, ...between, Math.atan2(between[0] - display![0], between[1] - display![2])), title).toBe(title);
  }
  // Every project hangs somewhere.
  const titles = new Set(interiors.workshop.exhibits.map(({ title }) => title));
  expect([...titles].sort()).toEqual(portfolio.projects.map(({ title }) => title).sort());
});

test('far use gives guidance and E runs the animated loop after a safe approach', async ({ page }) => {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.getByRole('button', { name: 'Walk there myself' }).click({ timeout: limit(15000) });
  await studio.getByRole('button', { name: 'Use computer' }).click();
  await expect(studio.getByRole('status')).toContainText('Move closer');

  const { viewport } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('status')).toContainText('Moving to the chair');
  await page.keyboard.press('Escape');
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Use computer' })).toHaveAttribute('data-available', 'true');
  await page.keyboard.press('e');
  await expect(studio.getByRole('status')).toContainText('Taking a seat');
  await expect(studio.getByRole('status')).toContainText('Starting SRUJAN OS', { timeout: limit(15000) });
  await expect(studio.getByRole('status')).toContainText('Opening Srujan Universe', { timeout: limit(15000) });
  await page.setViewportSize({ width: 375, height: 820 });
  const exit = studio.getByRole('button', { name: 'Leave' });
  await expect(exit).toBeVisible();
  await expect(studio.getByRole('group', { name: 'Plaza movement area' })).toBeFocused();
  await expect(studio.getByRole('navigation', { name: 'Plaza map' }).getByRole('button', { name: 'Travel to Workshop' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('status')).toContainText('Returning to the studio');
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toBeVisible();
});

test('20 reduced-motion computer cycles preserve plaza and studio focus', async ({ page }) => {
  // The aggregate budget includes 20 plaza mounts on the software renderer.
  // Keep individual clicks and focus checks bounded so a stalled lap fails early.
  // A software mount of the plaza with its ambient life can take over 10 seconds on the shared runner.
  const step = slowRunner ? 30_000 : 15_000;
  test.setTimeout(slowRunner ? 420_000 : 90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio, viewport } = await approachComputer(page);
  const useComputer = studio.getByRole('button', { name: 'Use computer' });
  const exit = studio.getByRole('button', { name: 'Leave' });
  for (let cycle = 0; cycle < 20; cycle += 1) {
    await useComputer.click({ timeout: step });
    await expect(studio.getByRole('group', { name: 'Plaza movement area' }), `entry ${cycle + 1}`).toBeFocused();
    await exit.click({ timeout: step });
    await expect(viewport, `return ${cycle + 1}`).toBeFocused();
    await expect(useComputer).toHaveAttribute('data-available', 'true');
  }
});

test('context loss during a handoff returns to the accessible fallback', async ({ page }) => {
  const { studio } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('status')).toContainText('Starting SRUJAN OS', { timeout: limit(15000) });
  await studio.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('The test browser cannot simulate WebGL loss.');
    extension.loseContext();
  });
  await expect(studio.getByRole('status')).toContainText('The 3D studio is unavailable');
  await studio.getByRole('status').getByRole('link', { name: 'Skip to info' }).click();
  await expect(page.getByRole('navigation', { name: 'Quick Access' })).toBeFocused();
});

test('Escape cancels seating, startup, and the monitor transition in the live scene', async ({ page }) => {
  test.setTimeout(LONG_TEST);
  const { studio, viewport } = await approachComputer(page);
  for (const label of ['Taking a seat', 'Starting SRUJAN OS', 'Opening Srujan Universe']) {
    await expect(studio.getByRole('button', { name: 'Use computer' })).toHaveAttribute('data-available', 'true');
    await page.keyboard.press('e');
    // He walks to the chair, settles, sits and presses the button at a person's pace.
    await expect(studio.getByRole('status')).toContainText(label, { timeout: limit(15000) });
    await page.keyboard.press('Escape');
    await expect(viewport).toBeFocused();
    await expect(studio.getByRole('button', { name: 'Leave' })).toHaveCount(0);
  }
});

test('each door anchor resolves to its own building with a walkable gap', () => {
  expect(nearestDoor(0, 4)).toBeNull();
  for (const building of buildings) {
    const [x, , z] = doorstep(building);
    expect(nearestDoor(x, z)).toBe(building.id);
    expect(Math.hypot(x - building.position[0], z - building.position[2])).toBeCloseTo(building.size[2] / 2 + 1.6);
  }
});

test('the plaza supports walking, fast travel, four building panels, and Escape focus return', async ({ page }) => {
  test.setTimeout(LONG_TEST);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio, viewport } = await approachComputer(page);
  await page.keyboard.press('e');
  const movement = studio.getByRole('group', { name: 'Plaza movement area' });
  const map = studio.getByRole('navigation', { name: 'Plaza map' });
  await expect(movement).toBeFocused();
  await expect(studio.getByText('WASD or arrows to walk. Shift to sprint. Drag to look. Press E at a door.')).toBeVisible({ timeout: limit(15000) });
  await page.keyboard.down('w');
  try {
    await expect(studio.getByRole('button', { name: 'Enter Institute' })).toBeVisible({ timeout: limit(12000) });
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('e');
  await expect(studio.getByText('Inside Institute.', { exact: true })).toBeVisible();
  await expect(movement).toBeFocused();
  await page.keyboard.press('e');
  const institute = studio.getByRole('region', { name: 'Institute', exact: true });
  await expect(institute).toBeFocused();
  await expect(institute).toContainText('Jain College of Engineering and Technology');
  await page.keyboard.press('Escape');
  await expect(movement).toBeFocused();
  // Walking back to the door swaps reading for leaving, on the same key.
  await page.keyboard.down('s');
  try {
    await expect(studio.getByRole('button', { name: /^Read / })).toHaveCount(0, { timeout: limit(12000) });
  } finally {
    await page.keyboard.up('s');
  }
  await page.keyboard.press('e');
  await expect(studio.getByRole('button', { name: 'Enter Institute' })).toBeVisible();

  for (const [title, content] of [
    ['Company', 'AXILEX Group of Companies'],
    ['Workshop', 'SRUJAN OS'],
    ['Contact', 'Open Resume'],
  ] as const) {
    await map.getByRole('button', { name: `Travel to ${title}` }).click();
    const door = studio.getByRole('button', { name: `Enter ${title}` });
    await expect(door).toBeEnabled();
    await door.click();
    const read = studio.getByRole('button', { name: /^Read / });
    await read.click();
    const building = studio.getByRole('region', { name: title, exact: true });
    await expect(building).toBeFocused();
    await expect(building).toContainText(content);
    await building.getByRole('button', { name: 'Close building' }).click();
    await expect(read).toBeFocused();
    await studio.getByRole('button', { name: 'Back to plaza' }).click();
    await expect(movement).toBeFocused();
    await expect(door).toBeVisible();
  }

  await studio.getByRole('button', { name: 'Leave' }).click();
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toBeVisible();
});

test('a compact plaza keeps its map, Contact, and return path available when its canvas fails', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.route('**/assets/UniverseCanvas-*.js', (route) => route.abort());
  const { studio, viewport } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('button', { name: 'Open Institute' })).toBeFocused();
  await page.setViewportSize({ width: 375, height: 820 });
  await expect(studio.getByRole('status')).toContainText('The plaza could not load');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  const map = studio.getByRole('navigation', { name: 'Plaza map' });
  const contact = map.getByRole('button', { name: 'Open Contact' });
  await contact.click();
  const panel = studio.getByRole('region', { name: 'Contact', exact: true });
  await expect(panel.getByRole('link', { name: 'Open Resume' })).toHaveAttribute('href', '/resume');
  await page.keyboard.press('Escape');
  await expect(contact).toBeFocused();
  await studio.getByRole('button', { name: 'Leave' }).click();
  await expect(viewport).toBeFocused();
});

test.describe('plaza touch travel', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('an upright phone is asked to turn sideways once, and may say no', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { studio } = await approachComputer(page);
    const enter = () => studio.getByRole('button', { name: 'Use computer' }).tap();
    const movement = studio.getByRole('group', { name: 'Plaza movement area' });
    const ask = studio.getByText('Turn your phone sideways', { exact: false });
    await enter();
    await expect(ask).toBeVisible({ timeout: limit(15000) });
    await studio.getByRole('button', { name: 'Continue like this' }).tap();
    await expect(ask).toHaveCount(0);
    await expect(movement).toBeFocused();
    await studio.getByRole('button', { name: 'Leave' }).tap();
    await enter();
    await expect(movement).toBeVisible({ timeout: limit(15000) });
    await expect(ask).toHaveCount(0);

    // Turning the phone answers it too.
    await studio.getByRole('button', { name: 'Leave' }).tap();
    await page.evaluate(() => sessionStorage.removeItem('srujan.hint.turn.v1'));
    await enter();
    await expect(ask).toBeVisible({ timeout: limit(15000) });
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(ask).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(movement).toBeVisible();
    await expect(ask).toHaveCount(0);
  });

  test('tapping a facade travels, swiping does not, and building focus returns', async ({ page, context }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { studio, viewport } = await approachComputer(page);
    await studio.getByRole('button', { name: 'Use computer' }).tap();
    const plaza = studio.getByRole('region', { name: 'Plaza', exact: true });
    const movement = plaza.getByRole('group', { name: 'Plaza movement area' });
    await expect(plaza.getByText('Tap a building to travel there.', { exact: false })).toBeVisible({ timeout: limit(15000) });
    await expect(movement).toHaveCSS('touch-action', 'pan-y pinch-zoom');
    const canvas = movement.locator('canvas');
    await canvas.scrollIntoViewIfNeeded();
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error('The plaza does not have a canvas.');
    const x = Math.round(bounds.x + bounds.width / 2);
    const y = Math.round(bounds.y + bounds.height * 0.4);
    const touch = await context.newCDPSession(page);
    async function swipe(endX: number, endY: number) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      try {
        for (const part of [0.25, 0.5, 0.75, 1]) {
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x + (endX - x) * part, y: y + (endY - y) * part }],
          });
        }
      } finally {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
    }
    try {
      await swipe(x + 48, y);
      await expect(plaza.getByRole('button', { name: /^Enter / })).toHaveCount(0);
      const initialScroll = await page.evaluate(() => window.scrollY);
      await swipe(x, y - 100);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(initialScroll);
      await expect(plaza.getByRole('button', { name: /^Enter / })).toHaveCount(0);
    } finally {
      await touch.detach();
    }
    await studio.getByRole('button', { name: 'Leave' }).tap();
    await expect(viewport).toBeFocused();
    await studio.getByRole('button', { name: 'Use computer' }).tap();
    await expect(plaza.getByText('Tap a building to travel there.', { exact: false })).toBeVisible({ timeout: limit(15000) });
    await canvas.scrollIntoViewIfNeeded();
    const initialView = await canvas.boundingBox();
    if (!initialView) throw new Error('The reopened plaza does not have a canvas.');
    // The stall stands before the Institute's wall, at the left edge of a phone. A tap on it goes nowhere.
    await page.touchscreen.tap(initialView.x + 14, Math.round(initialView.y + initialView.height * 0.415));
    await page.waitForTimeout(limit(400));
    await expect(plaza.getByRole('button', { name: 'Travel to Institute' })).not.toHaveAttribute('aria-current');
    await page.touchscreen.tap(
      Math.round(initialView.x + initialView.width / 2),
      Math.round(initialView.y + initialView.height * 0.4),
    );
    const door = plaza.getByRole('button', { name: 'Enter Institute' });
    await expect(door).toBeVisible();
    await expect(plaza.getByText('Arrived at Institute.', { exact: true })).toBeVisible();
    await expect(plaza.getByRole('button', { name: 'Travel to Institute' })).toHaveAttribute('aria-current', 'location');
    await door.tap();
    const read = plaza.getByRole('button', { name: /^Read / });
    await read.tap();
    const institute = plaza.getByRole('region', { name: 'Institute', exact: true });
    await expect(institute).toBeFocused();
    await institute.getByRole('button', { name: 'Close building' }).tap();
    await expect(read).toBeFocused();
    // Phones hide the map indoors, so the plaza is one tap away and the map returns with it.
    await expect(plaza.getByRole('button', { name: 'Travel to Contact' })).toBeHidden();
    await plaza.getByRole('button', { name: 'Back to plaza' }).tap();
    await expect(door).toBeVisible();
    await plaza.getByRole('button', { name: 'Travel to Contact' }).tap();
    await expect(plaza.getByText('Arrived at Contact.', { exact: true })).toBeVisible();
    await studio.getByRole('button', { name: 'Leave' }).tap();
    await expect(viewport).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  for (const reading of [false, true]) {
    test(`losing the 3D view inside a room gives the map back${reading ? ' after closing the open panel' : ''}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const { studio } = await approachComputer(page);
      await studio.getByRole('button', { name: 'Use computer' }).tap();
      const plaza = studio.getByRole('region', { name: 'Plaza', exact: true });
      await plaza.getByRole('button', { name: 'Travel to Workshop' }).tap({ timeout: limit(15000) });
      await plaza.getByRole('button', { name: 'Enter Workshop' }).tap();
      const read = plaza.getByRole('button', { name: /^Read / });
      await expect(read).toBeVisible();
      if (reading) await read.tap();
      await plaza.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
        if (!extension) throw new Error('The test browser cannot simulate WebGL loss.');
        extension.loseContext();
      });
      await expect(plaza.getByRole('status')).toContainText('The plaza could not load');
      if (reading) await plaza.getByRole('button', { name: 'Close building' }).tap();
      await expect(plaza.getByRole('button', { name: /^Open / }).first()).toBeFocused();
      await plaza.getByRole('button', { name: 'Open Contact' }).tap();
      await expect(plaza.getByRole('region', { name: 'Contact', exact: true })).toBeFocused();
    });
  }
});

test('at a room door the E key is shown on the button it presses', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio } = await approachComputer(page);
  await page.keyboard.press('e');
  const plaza = studio.getByRole('region', { name: 'Plaza', exact: true });
  await plaza.getByRole('button', { name: 'Travel to Workshop' }).click({ timeout: limit(15000) });
  await plaza.getByRole('button', { name: 'Enter Workshop' }).click();
  const leave = plaza.getByRole('button', { name: 'Back to plaza' });
  await expect(leave.locator('kbd')).toHaveCount(0);
  await page.keyboard.down('s');
  await expect(plaza.getByRole('button', { name: /^Read / })).toHaveCount(0);
  await page.keyboard.up('s');
  await expect(leave.locator('kbd')).toHaveText('E');
  await expect(plaza.getByText('Press E to leave', { exact: false })).toBeVisible();
  await page.keyboard.press('e');
  await expect(plaza.getByRole('button', { name: 'Enter Workshop' })).toBeVisible();
});

test('a data-saving visitor fetches the campus only on the way in, and a failed GLB leaves the plaza playable', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { value: { saveData: true } }); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let requests = 0;
  await page.route('**/assets/campus-*.glb', (route) => {
    requests += 1;
    return route.abort();
  });
  const { studio, viewport } = await approachComputer(page);
  expect(requests).toBe(0);
  await page.keyboard.press('e');
  const plaza = studio.getByRole('region', { name: 'Plaza', exact: true });
  await expect(plaza.getByText('Campus art could not load. You can still explore the plaza.')).toBeVisible({ timeout: limit(15000) });
  expect(requests).toBe(1);
  await plaza.getByRole('button', { name: 'Travel to Workshop' }).click();
  await plaza.getByRole('button', { name: 'Enter Workshop' }).click();
  await plaza.getByRole('button', { name: /^Read / }).click();
  await expect(plaza.getByRole('region', { name: 'Workshop' })).toBeFocused();
  await studio.getByRole('button', { name: 'Leave' }).click();
  await expect(viewport).toBeFocused();
});

test('clicking the 3D computer initiates the handoff', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio } = await approachComputer(page);
  const canvas = studio.locator('canvas');
  // Wait for the final PC model and a presented frame before ray-testing it.
  // The camera can still be settling after the final movement input.
  await page.waitForFunction(() => performance.getEntriesByType('resource')
    .some(({ name }) => /\/assets\/pc-[^/]+\.glb$/.test(name)));
  await canvas.screenshot();
  const useComputer = studio.getByRole('button', { name: 'Use computer' });

  async function overComputer(x: number, y: number) {
    await page.mouse.move(x, y);
    return canvas.evaluate((element) => element.style.cursor === 'pointer');
  }

  // A slow last movement frame can leave the avatar further along the aisle.
  // Sample the full projected range of the case after the screenshot scrolls.
  await expect(async () => {
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error('The studio canvas has no bounds.');
    for (const yRatio of [0.5, 0.44, 0.56]) {
      for (const xRatio of [0.46, 0.5, 0.42, 0.38, 0.54, 0.34, 0.3, 0.26, 0.22, 0.58]) {
        const x = bounds.x + bounds.width * xRatio;
        const y = bounds.y + bounds.height * yRatio;
        if (!(await overComputer(x - 5, y)) || !(await overComputer(x + 5, y)) || !(await overComputer(x, y))) continue;
        await page.mouse.down();
        await page.mouse.up();
        await expect(useComputer).toBeHidden({ timeout: 1500 });
        return;
      }
    }
    throw new Error('No interior point on the computer was under the pointer.');
  }).toPass({ timeout: limit(25000) });
  await expect(studio.getByRole('group', { name: 'Plaza movement area' })).toBeFocused({ timeout: limit(20000) });
});

test('sound is on for the startup cue, and stays off once turned off', async ({ page }) => {
  await page.addInitScript(() => {
    const original = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (when) {
      const { dataset } = document.documentElement;
      // The plaza has oscillators of its own. These are the two notes of the cue.
      if (this.type === 'sine' && [392, 523.25].includes(this.frequency.value)) dataset.oscillators = String(Number(dataset.oscillators ?? '0') + 1);
      original.call(this, when);
    };
  });

  const { studio, viewport } = await approachComputer(page);
  const settings = studio.locator('summary').filter({ hasText: 'Settings' });
  await settings.press('Enter', { timeout: limit(15000) });
  const toggle = studio.getByRole('button', { name: 'Sound', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).not.toHaveAttribute('data-oscillators', /./);
  await settings.press('Enter');
  await studio.getByRole('button', { name: 'Walk there myself' }).click();
  await expect(viewport).toBeFocused();
  await page.keyboard.press('e');
  // Distinguish a missed interaction or cue from a slow monitor transition.
  await expect(studio.getByRole('button', { name: 'Use computer' })).toBeHidden();
  const audio = page.locator('html');
  await expect(audio).toHaveAttribute('data-oscillators', '2', { timeout: limit(20000) });
  await expect(studio.getByRole('button', { name: 'Leave' })).toBeVisible({ timeout: limit(15000) });
  await expect(audio).toHaveAttribute('data-oscillators', '2');
  await page.reload();
  await settings.press('Enter', { timeout: limit(15000) });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await settings.press('Enter', { timeout: limit(15000) });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('return from the plaza restores controls while animation frames are suspended', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const requestFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => requestFrame((time) => {
      if (!document.documentElement.hasAttribute('data-suspend-test-frames')) callback(time);
    });
  });
  const { studio, viewport } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('group', { name: 'Plaza movement area' })).toBeFocused();

  // Keep the page visible and its timers running while withholding render frames.
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-suspend-test-frames', '');
  });
  await page.keyboard.press('Escape');
  await expect(studio.getByText('Returning to the studio…')).toBeVisible();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toBeVisible();
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('status').getByRole('link', { name: 'Skip to info' })).toHaveCount(0);
});

test('the high quality plaza compiles its shaders and reflects again on a second visit', async ({ page }) => {
  test.skip(software, 'The high tier needs hardware WebGL.');
  const errors: string[] = [];
  page.on('console', (message) => { if (/shader|WebGL|THREE\.\w*Error/i.test(message.text()) && message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript((key) => localStorage.setItem(key, 'high'), QUALITY_STORAGE_KEY);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  const enter = studio.getByRole('button', { name: 'Enter Srujan Universe' });
  const plaza = studio.getByRole('region', { name: 'Plaza', exact: true });

  // The stone ahead of the avatar mirrors lit windows. About 15% of it is this bright, and under 1% without the mirror.
  const brightStone = async () => {
    const png = await plaza.locator('canvas').screenshot({ scale: 'css' });
    return page.evaluate(async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (value) => value.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
      if (!context) throw new Error('Unable to sample the plaza.');
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(image.width * 0.42, image.height * 0.54, image.width * 0.2, image.height * 0.12);
      let bright = 0;
      for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 0) > 140) bright++;
      return bright / (data.length / 4);
    }, png.toString('base64'));
  };

  // Largest change in average brightness between frames drawn one after another. A still view changes by about 0.01 of 255.
  const flicker = () => plaza.locator('canvas').evaluate(async (canvas) => {
    const frame = () => new Promise<number>((resolve) => { requestAnimationFrame(() => {
      const context = new OffscreenCanvas(320, 180).getContext('2d');
      if (!context) throw new Error('Unable to sample the plaza.');
      context.drawImage(canvas as HTMLCanvasElement, 0, 0, 320, 180);
      const { data } = context.getImageData(0, 0, 320, 180);
      resolve(data.reduce((sum, value) => sum + value, 0) / data.length);
    }); });
    const levels: number[] = [];
    while (levels.length < 6) levels.push(await frame());
    return Math.max(...levels.slice(1).map((level, index) => Math.abs(level - levels[index]!)));
  });

  for (const visit of [1, 2]) {
    await enter.click({ timeout: limit(15000) });
    await expect(plaza.getByText('WASD or arrows to walk. Shift to sprint. Drag to look. Press E at a door.')).toBeVisible({ timeout: limit(15000) });
    await expect.poll(brightStone, { message: `reflections on visit ${visit}`, timeout: limit(10000) }).toBeGreaterThan(0.05);
    await expect.poll(flicker, { message: `steady shadows on visit ${visit}`, timeout: limit(10000) }).toBeLessThan(0.1);
    await studio.getByRole('button', { name: 'Leave' }).click();
    await studio.getByRole('button', { name: 'Release movement' }).click();
  }
  expect(errors).toEqual([]);
});
