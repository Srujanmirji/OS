import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { canReachPC, transition } from '../src/interactions/sequence';
import type { Phase, Sequence } from '../src/interactions/sequence';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function approachComputer(page: Page) {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Studio', exact: true });
  const enable = studio.getByRole('button', { name: 'Enable movement' });
  await expect(enable).toBeVisible({ timeout: 15000 });
  await enable.click();
  const viewport = studio.getByRole('group', { name: 'Studio movement area' });
  await expect(viewport).toBeFocused();
  await page.keyboard.down('d');
  await page.waitForTimeout(460);
  await page.keyboard.up('d');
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

test('far use gives guidance and E runs the animated loop after a safe approach', async ({ page }) => {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Studio', exact: true });
  await studio.getByRole('button', { name: 'Use computer' }).click({ timeout: 15000 });
  await expect(studio.getByRole('status')).toContainText('Move closer');

  const { viewport } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('status')).toContainText('Moving to the chair');
  await page.keyboard.press('Escape');
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Use computer' })).toHaveAttribute('data-available', 'true');
  await page.keyboard.press('e');
  await expect(studio.getByRole('status')).toContainText('Taking a seat');
  await expect(studio.getByRole('status')).toContainText('Starting SRUJAN OS');
  await expect(studio.getByRole('status')).toContainText('Opening the guest desktop');
  await page.setViewportSize({ width: 375, height: 820 });
  const exit = studio.getByRole('button', { name: 'Exit to studio' });
  await expect(exit).toBeFocused();
  await expect(studio.getByRole('navigation', { name: 'Guest desktop apps' }).getByRole('link', { name: 'Projects' })).toHaveAttribute('href', '/projects');
  await page.keyboard.press('Escape');
  await expect(studio.getByRole('status')).toContainText('Returning to the studio');
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toBeVisible();
});

test('20 reduced-motion computer cycles preserve control and desktop focus', async ({ page }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio, viewport } = await approachComputer(page);
  for (let cycle = 0; cycle < 20; cycle += 1) {
    if (cycle === 0) {
      const canvas = studio.locator('canvas');
      const bounds = await canvas.boundingBox();
      if (!bounds) throw new Error('The studio canvas has no bounds.');
      await canvas.click({ position: { x: bounds.width * 0.4, y: bounds.height * 0.44 } });
    } else {
      await studio.getByRole('button', { name: 'Use computer' }).click();
    }
    const exit = studio.getByRole('button', { name: 'Exit to studio' });
    await expect(exit, `entry ${cycle + 1}`).toBeFocused();
    await exit.click();
    await expect(viewport, `return ${cycle + 1}`).toBeFocused();
    await expect(studio.getByRole('button', { name: 'Use computer' })).toHaveAttribute('data-available', 'true');
  }
});

test('context loss during a handoff returns to the accessible fallback', async ({ page }) => {
  const { studio } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('status')).toContainText('Starting SRUJAN OS');
  await studio.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    const extension = canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('The test browser cannot simulate WebGL loss.');
    extension.loseContext();
  });
  await expect(studio.getByRole('status')).toContainText('The 3D studio is unavailable');
  await studio.getByRole('link', { name: 'Browse the portfolio' }).click();
  await expect(page.getByRole('navigation', { name: 'Quick Access' })).toBeFocused();
});

test('Escape cancels seating, startup, and the monitor transition in the live scene', async ({ page }) => {
  test.setTimeout(60000);
  const { studio, viewport } = await approachComputer(page);
  for (const label of ['Taking a seat', 'Starting SRUJAN OS', 'Opening the guest desktop']) {
    await expect(studio.getByRole('button', { name: 'Use computer' })).toHaveAttribute('data-available', 'true');
    await page.keyboard.press('e');
    await expect(studio.getByRole('status')).toContainText(label);
    await page.keyboard.press('Escape');
    await expect(viewport).toBeFocused();
    await expect(studio.getByRole('button', { name: 'Exit to studio' })).toHaveCount(0);
  }
});
