import { expect, test } from '@playwright/test';
import { portfolio } from '../src/content/portfolio';

test('the project index and case studies are readable with WebGL disabled', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
      if (kind.startsWith('webgl')) return null;
      return Reflect.apply(original, this, [kind, ...args]);
    } as typeof original;
  });

  const glbs: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('.glb')) glbs.push(request.url()); });
  await page.goto('/projects');
  const main = page.getByRole('main');
  for (const title of portfolio.projects.map(({ title }) => title)) {
    await expect(main.getByRole('link', { name: title })).toBeVisible();
  }

  await main.getByRole('link', { name: 'SRUJAN OS' }).press('Enter');
  await expect(page).toHaveURL(/\/projects\/srujan-os$/);
  await page.reload();
  await expect(main.getByRole('heading', { level: 1, name: 'SRUJAN OS' })).toBeVisible();
  const screenshot = main.getByRole('img', { name: /avatar stands on the wet plaza/ });
  await screenshot.scrollIntoViewIfNeeded();
  await expect.poll(() => screenshot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(main.getByRole('link', { name: 'GitHub repository' })).toHaveAttribute('href', 'https://github.com/Srujanmirji/OS');
  expect(glbs).toEqual([]);
});

test('the HTML resume shows approved entries and the contact page has the known profiles', async ({ page }) => {
  await page.goto('/resume');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Technologies used' })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Experience', exact: true })).toBeVisible();
  await expect(main.getByRole('link', { name: 'Download resume PDF' })).toHaveCount(0);
  await page.goto('/contact');
  await expect(main.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/Srujanmirji');
  await expect(main.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/srujanmirji');
  await expect(main.locator('a[href^="mailto:"]')).toHaveAttribute('href', 'mailto:Srujanmirji10@gmail.com');
});
