import { expect, test } from '@playwright/test';

test('the production build starts and mounts the DOM without browser errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Srujan Mirji, creative developer');
  await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText('Srujan Mirji');
  expect(errors).toEqual([]);
});
