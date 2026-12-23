import { expect, test } from '@playwright/test';

const email = 'Srujanmirji10@gmail.com';

test('the contact page copies the email address and opens profiles safely in a new tab', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = (text) => { document.documentElement.dataset.copied = text; return Promise.resolve(); };
  });
  await page.goto('/contact');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Copy address' }).press('Enter');
  await expect(main.getByText('Email address copied.')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-copied', email);
  for (const name of ['GitHub', 'LinkedIn']) {
    const link = main.getByRole('link', { name });
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
});

test('a refused clipboard leaves the email address selected and says so', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'));
    document.execCommand = () => false;
  });
  await page.goto('/contact');
  await page.getByRole('button', { name: 'Copy address' }).click();
  await expect(page.getByText('Your browser blocked the copy.', { exact: false })).toBeVisible();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(email);
});

for (const width of [320, 375]) {
  test(`the email address stays on one line at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/contact');
    const lines = await page.locator('.contact-address').evaluate(async (element) => {
      await document.fonts.ready;
      const range = document.createRange();
      range.selectNodeContents(element);
      return new Set(Array.from(range.getClientRects(), ({ top }) => Math.round(top))).size;
    });
    expect(lines).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
