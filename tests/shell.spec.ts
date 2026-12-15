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

for (const width of [375, 1280]) {
  test(`keyboard can reach the HTML resume at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    const skip = page.getByRole('link', { name: 'Skip to content' });
    const stops = [
      page.getByRole('link', { name: 'SRUJAN OS home' }),
      page.getByRole('banner').getByRole('link', { name: 'Resume' }),
      page.getByRole('link', { name: 'Browse the portfolio' }),
    ];

    await page.keyboard.press('Tab');
    await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS('outline-style', 'solid');
    const skipLink = await skip.boundingBox();
    const header = await page.getByRole('banner').boundingBox();
    expect(skipLink && header && skipLink.y + skipLink.height <= header.y).toBe(true);

    for (const stop of stops) {
      await page.keyboard.press('Tab');
      await expect(stop).toBeFocused();
      await expect(stop).toHaveCSS('outline-style', 'solid');
    }

    await page.keyboard.press('Enter');
    const quickAccess = page.getByRole('navigation', { name: 'Quick Access' });
    await expect(quickAccess).toBeFocused();
    for (const name of ['About', 'Projects', 'Resume', 'Contact']) {
      await page.keyboard.press('Tab');
      const link = quickAccess.getByRole('link', { name });
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS('outline-style', 'solid');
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
