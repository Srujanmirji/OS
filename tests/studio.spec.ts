import { expect, test } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

test('scroll loads the studio, explicit focus enables movement, and Escape returns control', async ({ page }) => {
  await page.goto('/');
  const studio = page.getByRole('region', { name: 'Studio', exact: true });
  await expect(studio.locator('canvas')).toHaveCount(0);
  await page.getByRole('link', { name: 'Explore the studio' }).click();
  const button = studio.getByRole('button', { name: 'Enable movement' });
  await expect(button).toBeVisible({ timeout: 15000 });
  const movement = studio.getByRole('group', { name: 'Studio movement area' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(movement).toBeFocused();
  const before = await studio.locator('canvas').screenshot();
  await page.keyboard.down('w');
  try {
    await expect.poll(async () => (await studio.locator('canvas').screenshot()).equals(before)).toBe(false);
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await studio.getByRole('link', { name: 'Quick Access' }).click();
  await expect(page.getByRole('navigation', { name: 'Quick Access' })).toBeFocused();
});

test('WebGL failure leaves the portfolio reachable from the studio', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...args: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Studio', exact: true });
  await expect(studio.getByRole('status')).toContainText('The 3D studio is unavailable', { timeout: 15000 });
  await studio.getByRole('link', { name: 'Browse the portfolio' }).click();
  await expect(page.getByRole('navigation', { name: 'Quick Access' })).toBeFocused();
});

test.describe('touch controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 810 } });

  test('the movement pad drives the studio and the release button restores page controls', async ({ page, context }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Explore the studio' }).tap();
    const studio = page.getByRole('region', { name: 'Studio', exact: true });
    const enable = studio.getByRole('button', { name: 'Enable movement' });
    await expect(enable).toBeVisible({ timeout: 15000 });
    await expect(enable).toBeInViewport({ ratio: 1 });
    const useComputer = studio.getByRole('button', { name: 'Use computer' });
    await expect(useComputer).toBeInViewport({ ratio: 1 });
    await enable.tap();
    await expect(useComputer).toBeInViewport({ ratio: 1 });
    const pad = studio.getByRole('button', { name: 'Move with touch pad' });
    await expect(pad).toBeVisible();
    await pad.scrollIntoViewIfNeeded();
    const rect = await pad.boundingBox();
    if (!rect) throw new Error('Cannot locate the touch movement pad.');

    const canvas = studio.locator('canvas');
    const before = await canvas.screenshot();
    const touch = await context.newCDPSession(page);
    try {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 5 }],
      });
      await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
    } finally {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touch.detach();
    }
    await studio.getByRole('button', { name: 'Release movement' }).tap();
    await expect(enable).toBeVisible();
    await expect(pad).toHaveCount(0);
  });
});

test('studio art is lazy and a failed prop export preserves greybox movement', async ({ page }) => {
  const glbs = new Set<string>();
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.ok() && url.pathname.endsWith('.glb')) glbs.add(url.pathname);
  });

  await page.goto('/resume');
  await expect(page.getByRole('heading', { name: 'Resume', level: 1 })).toBeVisible();
  expect(glbs.size).toBe(0);
  await page.goto('/#studio');
  await expect.poll(() => glbs.size).toBe(7);
  const studio = page.getByRole('region', { name: 'Studio', exact: true });
  await expect(studio.getByRole('button', { name: 'Enable movement' })).toBeVisible();

  await page.route('**/assets/pc-*.glb', (route) => route.abort());
  await page.reload();
  await expect(studio.getByText('Some studio art could not load. Using greybox pieces.')).toBeVisible();
  await studio.getByRole('button', { name: 'Enable movement' }).click();
  await expect(studio.getByRole('group', { name: 'Studio movement area' })).toBeFocused();
  await studio.getByRole('button', { name: 'Use computer' }).click();
  await expect(studio.getByRole('status')).toContainText('Move closer');
});

test.describe('studio graphics and notes', () => {
  test.use({ deviceScaleFactor: 2 });

  test('graphics selection changes canvas resolution and survives reload', async ({ page }) => {
    await page.goto('/#studio');
    const studio = page.getByRole('region', { name: 'Studio', exact: true });
    const quality = studio.getByLabel('Graphics quality');
    await expect(quality).toBeVisible({ timeout: 15000 });
    await expect(quality).toHaveValue('auto');

    const density = () => studio.locator('canvas').evaluate((canvas: HTMLCanvasElement) =>
      Math.round(canvas.width / canvas.clientWidth),
    );
    await quality.selectOption('low');
    await expect.poll(density).toBe(1);
    await quality.selectOption('high');
    await expect.poll(density).toBe(2);
    await page.reload();
    await expect(quality).toHaveValue('high');
    await expect.poll(density).toBe(2);
  });

  test('studio notes can be opened and closed from the keyboard and sound starts muted', async ({ page }) => {
    await page.goto('/#studio');
    const studio = page.getByRole('region', { name: 'Studio', exact: true });
    const toggle = studio.getByRole('button', { name: 'Studio notes' });
    await expect(toggle).toBeVisible({ timeout: 15000 });
    await expect(studio.getByRole('button', { name: 'Studio sound' })).toHaveAttribute('aria-pressed', 'false');
    await toggle.press('Enter');
    const notes = studio.getByRole('complementary', { name: 'Studio notes' });
    await expect(notes).toBeFocused();
    await expect(notes).toContainText('Sculta');
    await page.keyboard.press('Escape');
    await expect(notes).toBeHidden();
    await expect(toggle).toBeFocused();
  });
});
