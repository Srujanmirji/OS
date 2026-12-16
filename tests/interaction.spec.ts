import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { canReachPC, transition } from '../src/interactions/sequence';
import type { Phase, Sequence } from '../src/interactions/sequence';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function approachComputer(page: Page) {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  const enable = studio.getByRole('button', { name: 'Enter Srujan Universe' });
  await expect(enable).toBeVisible({ timeout: 15000 });
  await enable.click();
  const viewport = studio.getByRole('group', { name: 'Studio movement area' });
  await expect(viewport).toBeFocused();
  // The controls can mount before the first WebGL draw. Let the browser
  // present the scene before timing the short strafe past the chair.
  await page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }));
  await page.keyboard.down('d');
  try {
    await page.waitForTimeout(460);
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
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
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
  await expect(studio.getByRole('navigation', { name: 'Guest desktop apps' }).getByRole('button', { name: 'Projects' })).toBeVisible();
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
    await studio.getByRole('button', { name: 'Use computer' }).click();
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
  await studio.getByRole('status').getByRole('link', { name: 'Skip to info' }).click();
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

test('desktop windows support pointer and keyboard placement, restore, and studio re-entry', async ({ page }) => {
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio } = await approachComputer(page);
  await page.keyboard.press('e');
  const dock = studio.getByRole('navigation', { name: 'Guest desktop apps' });
  const about = dock.getByRole('button', { name: 'About' });
  const projects = dock.getByRole('button', { name: 'Projects' });
  await about.click();
  const aboutWindow = studio.getByRole('region', { name: 'About', exact: true });
  const title = aboutWindow.getByRole('heading', { name: 'About' });
  await expect(title).toBeFocused();
  await expect(aboutWindow).toContainText('Srujan Mirji');
  const initial = await aboutWindow.boundingBox();
  if (!initial) throw new Error('The About window did not render.');

  await title.press('ArrowRight');
  await expect.poll(async () => (await aboutWindow.boundingBox())?.x).toBe(initial.x + 16);
  await title.press('Shift+ArrowRight');
  await expect.poll(async () => (await aboutWindow.boundingBox())?.width).toBe(initial.width + 16);

  const titleBox = await title.boundingBox();
  if (!titleBox) throw new Error('The window title did not render.');
  await page.mouse.move(titleBox.x + titleBox.width / 2, titleBox.y + titleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(titleBox.x + titleBox.width / 2 + 80, titleBox.y + titleBox.height / 2 + 30, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await aboutWindow.boundingBox())?.x).toBe(initial.x + 96);

  const resize = await aboutWindow.locator('.window-resize').boundingBox();
  if (!resize) throw new Error('The window resize handle did not render.');
  await page.mouse.move(resize.x + resize.width / 2, resize.y + resize.height / 2);
  await page.mouse.down();
  await page.mouse.move(resize.x + resize.width / 2 + 55, resize.y + resize.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await aboutWindow.boundingBox())?.width).toBe(initial.width + 71);
  const beforeCancel = await aboutWindow.boundingBox();
  if (!beforeCancel) throw new Error('The window disappeared before cancellation.');
  const bar = await title.boundingBox();
  if (!bar) throw new Error('The window title disappeared before cancellation.');
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2 - 46, bar.y + bar.height / 2 + 10);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await expect.poll(async () => (await aboutWindow.boundingBox())?.x).toBe(beforeCancel.x);

  await projects.click();
  const projectsWindow = studio.getByRole('region', { name: 'Projects', exact: true });
  await expect(projectsWindow).toHaveAttribute('data-active', 'true');
  await projectsWindow.getByRole('button', { name: 'Maximize Projects' }).click();
  await expect(projectsWindow).toHaveAttribute('data-mode', 'maximized');
  await projectsWindow.getByRole('button', { name: 'Minimize Projects' }).click();
  await expect(projects).toBeFocused();
  await expect(projectsWindow).toHaveCount(0);
  await projects.press('Enter');
  await expect(projectsWindow).toHaveAttribute('data-mode', 'maximized');
  await projectsWindow.getByRole('button', { name: 'Restore Projects' }).click();
  await expect(projectsWindow).toHaveAttribute('data-mode', 'normal');
  await projectsWindow.getByRole('button', { name: 'Close Projects' }).click();
  await expect(projects).toBeFocused();
  await expect(aboutWindow).toHaveAttribute('data-active', 'true');

  await studio.getByRole('button', { name: 'Exit to studio' }).click();
  const usePC = studio.getByRole('button', { name: 'Use computer' });
  await expect(usePC).toHaveAttribute('data-available', 'true');
  await usePC.click();
  await expect(aboutWindow).toBeVisible();
  await expect.poll(async () => (await aboutWindow.boundingBox())?.width).toBe(initial.width + 71);
});

test('compact desktop keeps Exit available and returns to the dock after opening an app', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio } = await approachComputer(page);
  await page.keyboard.press('e');
  await page.setViewportSize({ width: 375, height: 820 });
  const dock = studio.getByRole('navigation', { name: 'Guest desktop apps' });
  const resume = dock.getByRole('button', { name: 'Resume' });
  await resume.click();
  const resumeWindow = studio.getByRole('region', { name: 'Resume', exact: true });
  await expect(resumeWindow).toBeVisible();
  await expect(resumeWindow).toContainText('Srujan Mirji');
  await expect(dock).toBeHidden();
  await expect(studio.getByRole('button', { name: 'Exit to studio' })).toBeVisible();
  await resumeWindow.getByRole('button', { name: 'Back to apps' }).click();
  await expect(resume).toBeFocused();
  const contact = dock.getByRole('button', { name: 'Contact' });
  await contact.press('Enter');
  const contactWindow = studio.getByRole('region', { name: 'Contact', exact: true });
  await expect(resumeWindow).toHaveCount(0);
  await expect(contactWindow.getByRole('link', { name: 'Open Contact page' })).toHaveAttribute('href', '/contact');
  await contactWindow.getByRole('link', { name: 'Open Contact page' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contact' })).toBeVisible();
});

test('clicking the 3D computer initiates the handoff', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio } = await approachComputer(page);
  const canvas = studio.locator('canvas');
  const bounds = await canvas.boundingBox();
  if (!bounds) throw new Error('The studio canvas has no bounds.');

  let target: { x: number; y: number } | undefined;
  // Movement and the follow camera decelerate after keyup. Probe inside a
  // visible surface, so the first pixel of a moving edge cannot win the scan.
  async function overComputer(x: number, y: number) {
    await page.mouse.move(x, y);
    return canvas.evaluate((element) => element.style.cursor === 'pointer');
  }
  for (const yRatio of [0.44, 0.4, 0.48, 0.36]) {
    for (const xRatio of [0.4, 0.44, 0.36, 0.48, 0.52]) {
      const point = { x: bounds.x + bounds.width * xRatio, y: bounds.y + bounds.height * yRatio };
      if (await overComputer(point.x, point.y)
        && await overComputer(point.x - 5, point.y - 5)
        && await overComputer(point.x + 5, point.y + 5)
        && await overComputer(point.x, point.y)) {
        target = point;
        break;
      }
    }
    if (target) break;
  }

  if (!target) throw new Error('No computer surface was visible from the approach.');
  await page.mouse.click(target.x, target.y);
  await expect(studio.getByRole('button', { name: 'Exit to studio' })).toBeFocused();
});

test('opting in to sound plays the startup cue and stays muted after reload', async ({ page }) => {
  await page.addInitScript(() => {
    const original = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      document.documentElement.dataset.oscillators = String(Number(document.documentElement.dataset.oscillators ?? '0') + 1);
      return original.call(this);
    };
  });

  const { studio, viewport } = await approachComputer(page);
  const settings = studio.locator('summary').filter({ hasText: 'Settings' });
  await settings.click({ timeout: 15000 });
  const toggle = studio.getByRole('button', { name: 'Studio sound' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).not.toHaveAttribute('data-oscillators', /./);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await studio.getByRole('button', { name: 'Enter Srujan Universe' }).click();
  await expect(viewport).toBeFocused();
  await page.keyboard.press('e');
  // This test runs the full cinematic with software-rendered WebGL.
  await expect(studio.getByRole('button', { name: 'Exit to studio' })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('html')).toHaveAttribute('data-oscillators', '2');
  await page.reload();
  await settings.click({ timeout: 15000 });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('return from the guest desktop restores controls while animation frames are suspended', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { studio, viewport } = await approachComputer(page);
  await page.keyboard.press('e');
  await expect(studio.getByRole('button', { name: 'Exit to studio' })).toBeFocused();

  // Keep the page visible and its timers running while withholding render frames.
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
  });
  await page.keyboard.press('Escape');
  await expect(studio.getByText('Returning to the studio…')).toBeVisible();
  await expect(studio.getByRole('button', { name: 'Release movement' })).toBeVisible();
  await expect(viewport).toBeFocused();
  await expect(studio.getByRole('status').getByRole('link', { name: 'Skip to info' })).toHaveCount(0);
});
