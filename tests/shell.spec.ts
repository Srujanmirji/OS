import { expect, test } from '@playwright/test';

test('direct links reload without WebGL and unavailable projects have a recovery link', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      if (kind.startsWith('webgl') || kind === 'experimental-webgl') return null;
      return Reflect.apply(getContext, this, [kind, ...args]);
    } as typeof getContext;
  });

  for (const [url, title] of [
    ['/about', 'About'],
    ['/projects', 'Projects'],
    ['/resume', 'Resume'],
    ['/contact', 'Contact'],
    ['/projects/unpublished', 'Page unavailable'],
  ] as const) {
    await page.goto(url);
    expect(await page.reload().then((response) => response?.status())).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }

  await page.getByRole('link', { name: 'Back to the portfolio' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Srujan Mirji' })).toBeVisible();
});

for (const width of [320, 375, 1280]) {
  test(`keyboard can reach the HTML resume at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    const skip = page.getByRole('link', { name: 'Skip to content' });
    const quickLink = page.getByRole('link', { name: 'Quick access' });
    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS('outline-style', 'solid');
    const skipLink = await skip.boundingBox();
    const header = await page.getByRole('banner').boundingBox();
    expect(skipLink && header && skipLink.y + skipLink.height <= header.y).toBe(true);

    // Every stop on the way shows where it is: the home link, the pages or the menu, sound, and the way in.
    for (let stop = 0; stop < 8 && !(await quickLink.evaluate((link) => link === document.activeElement)); stop++) {
      await page.keyboard.press('Tab');
      await expect(page.locator(':focus')).toHaveCSS('outline-style', 'solid');
    }
    await expect(quickLink).toBeFocused();

    await page.keyboard.press('Enter');
    const quickAccess = page.getByRole('navigation', { name: 'Explore my work' });
    await expect(quickAccess).toBeFocused();
    await expect(page.locator('#studio canvas')).toHaveCount(0);
    for (const name of ['About', 'Projects', 'Resume', 'Contact']) {
      await page.keyboard.press('Tab');
      const link = quickAccess.getByRole('link', { name });
      await expect(link).toBeFocused();
      await expect(link.locator('..')).toHaveCSS('outline-style', 'solid');
    }

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/resume$/);
    await expect(page.getByRole('main')).toContainText('Srujan Mirji');
    await expect(page.getByRole('link', { name: 'Download resume PDF' })).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('heading', { level: 1, name: 'Srujan Mirji' })).toBeVisible();
  });
}

test('the phone menu opens, closes with Escape and leads to every page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const menu = page.getByRole('banner').getByLabel('Menu').first();
  await menu.press('Enter');
  const pages = page.getByRole('navigation', { name: 'Menu' });
  for (const name of ['About', 'Projects', 'Resume', 'Contact']) await expect(pages.getByRole('link', { name })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pages).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await pages.getByRole('link', { name: 'Contact' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contact' })).toBeVisible();
});

test('sound set at the top of the page is the sound the studio uses', async ({ page }) => {
  await page.goto('/');
  const sound = page.getByRole('banner').getByRole('button', { name: 'Sound' });
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  const studio = page.locator('#studio');
  await studio.scrollIntoViewIfNeeded();
  await studio.getByText('Settings', { exact: true }).click({ timeout: 25_000 });
  await expect(studio.getByRole('button', { name: 'Sound', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
});

for (const [width, height] of [[390, 844], [320, 568], [820, 1180], [1280, 720]] as const) {
  test(`reading the first screen or jumping to the cards downloads no 3D at ${width} by ${height}`, async ({ page }) => {
    const heavy: string[] = [];
    page.on('request', (request) => { const url = request.url(); if (/StudioCanvas.*\.js|\.glb/.test(url)) heavy.push(url); });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.waitForTimeout(1500);
    expect(heavy).toEqual([]);
    await page.getByRole('link', { name: 'Quick access' }).click();
    await page.waitForTimeout(1500);
    expect(heavy).toEqual([]);
  });
}

test('the top bar marks the page he is on and its phone menu reaches the others', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/projects/vajra');
  const projects = page.getByRole('navigation', { name: 'Pages' }).getByRole('link', { name: 'Projects' });
  await expect(projects).toHaveAttribute('aria-current', 'location');
  await projects.click();
  await expect(projects).toHaveAttribute('aria-current', 'page');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.locator('summary[aria-label="Menu"]').click();
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Contact' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Contact' })).toBeVisible();
});
