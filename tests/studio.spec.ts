import { expect, test } from '@playwright/test';
import { limit } from './limits';
import type { Page } from '@playwright/test';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';

async function useLowQualityOnSoftware(page: Page) {
  if (process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1') {
    await page.addInitScript((key) => localStorage.setItem(key, 'low'), QUALITY_STORAGE_KEY);
  }
}

if (process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1') {
  test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
}

test('scroll loads the studio, explicit focus enables movement, and Escape returns control', async ({ page }) => {
  await useLowQualityOnSoftware(page);
  await page.goto('/');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await expect(studio.locator('canvas')).toHaveCount(0);
  await page.getByRole('link', { name: 'Scroll to know more about me' }).click();
  const button = studio.getByRole('button', { name: 'Enter Srujan Universe' });
  await expect(button).toBeVisible({ timeout: limit(15000) });
  const movement = studio.getByRole('group', { name: 'Studio movement area' });
  await studio.getByRole('button', { name: 'Walk there myself' }).press('Enter');
  await expect(movement).toBeFocused();
  const before = await studio.locator('canvas').screenshot();
  await page.keyboard.down('w');
  try {
    // A first moving frame can take many seconds on the runner's software renderer.
    await expect.poll(async () => (await studio.locator('canvas').screenshot()).equals(before), { timeout: limit(15000) }).toBe(false);
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await studio.getByRole('link', { name: 'Skip to info' }).click();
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
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await expect(studio.getByRole('status')).toContainText('The 3D studio is unavailable', { timeout: limit(15000) });
  await studio.getByRole('status').getByRole('link', { name: 'Skip to info' }).click();
  await expect(page.getByRole('navigation', { name: 'Quick Access' })).toBeFocused();
});

test.describe('touch controls', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 810 } });

  test('the movement pad drives the studio and the release button restores page controls', async ({ page, context }) => {
    await useLowQualityOnSoftware(page);
    await page.goto('/');
    await page.getByRole('link', { name: 'Scroll to know more about me' }).tap();
    const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
    const enable = studio.getByRole('button', { name: 'Enter Srujan Universe' });
    await expect(enable).toBeVisible({ timeout: limit(15000) });
    await expect(enable).toBeInViewport({ ratio: 1 });
    await studio.getByRole('button', { name: 'Walk there myself' }).tap();
    await expect(studio.getByRole('button', { name: 'Use computer' })).toBeInViewport({ ratio: 1 });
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
  await useLowQualityOnSoftware(page);
  const glbs = new Set<string>();
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.ok() && url.pathname.endsWith('.glb')) glbs.add(url.pathname);
  });

  await page.goto('/resume');
  await expect(page.getByRole('heading', { name: 'Resume', level: 1 })).toBeVisible();
  expect(glbs.size).toBe(0);
  await page.goto('/#studio');
  // The plaza's own model starts to download as soon as the studio opens, so it may be here already.
  await expect.poll(() => [...glbs].filter((path) => !path.includes('/campus-')).length).toBe(3);
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await expect(studio.getByRole('button', { name: 'Enter Srujan Universe' })).toBeVisible();

  await page.route('**/assets/pc-*.glb', (route) => route.abort());
  await page.reload();
  await expect(studio.getByText('Some studio art could not load. Using greybox pieces.')).toBeVisible();
  await studio.getByRole('button', { name: 'Walk there myself' }).click();
  await expect(studio.getByRole('group', { name: 'Studio movement area' })).toBeFocused();
  await studio.getByRole('button', { name: 'Use computer' }).click();
  await expect(studio.getByRole('status')).toContainText('Move closer');
});

test.describe('studio settings', () => {
  test.use({ deviceScaleFactor: 2 });

  test('graphics selection changes canvas resolution and survives reload', async ({ page }) => {
    await page.goto('/#studio');
    const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
    const settings = studio.locator('summary').filter({ hasText: 'Settings' });
    await settings.click({ timeout: limit(15000) });
    const quality = studio.getByLabel('Graphics quality');
    await expect(quality).toBeVisible({ timeout: limit(15000) });
    await expect(quality).toHaveValue('auto');

    const density = () => studio.locator('canvas').evaluate((canvas: HTMLCanvasElement) =>
      Math.round(canvas.width / canvas.clientWidth),
    );
    await quality.selectOption('low');
    await expect.poll(density).toBe(1);
    await quality.selectOption('high');
    await expect.poll(density).toBe(2);
    await page.reload();
    await settings.click({ timeout: limit(15000) });
    await expect(quality).toHaveValue('high');
    await expect.poll(density).toBe(2);
  });

  test('keyboard disclosure keeps settings collapsed initially and sound muted', async ({ page }) => {
    await page.goto('/#studio');
    const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
    const settings = studio.locator('summary').filter({ hasText: 'Settings' });
    await expect(settings).toBeVisible({ timeout: limit(15000) });
    const controls = studio.getByRole('group', { name: 'Studio settings' });
    await expect(controls).toBeHidden();
    await settings.press('Enter');
    await expect(settings).toBeFocused();
    await expect(settings).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Tab');
    await expect(controls.getByLabel('Graphics quality')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(controls.getByLabel('Sky outside')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(controls.getByLabel('Other visitors')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(controls.getByLabel('Your light')).toBeFocused();
    const sound = controls.getByRole('button', { name: 'Sound', exact: true });
    await page.keyboard.press('Tab');
    await expect(sound).toBeFocused();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await settings.press('Enter');
    await expect(controls).toBeHidden();
  });
});
