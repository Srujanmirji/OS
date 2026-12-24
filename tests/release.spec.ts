import { expect, test } from '@playwright/test';
import { limit } from './limits';

if (process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1') {
  test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
}

test('release CSP permits the lazy studio and retains protected routes and assets', async ({ page, request }) => {
  const policyViolations: string[] = [];
  await page.exposeFunction('noteReleasePolicyViolation', (directive: string) => { policyViolations.push(directive); });
  await page.addInitScript(() => {
    const audit = window as Window & { noteReleasePolicyViolation?: (directive: string) => void };
    document.addEventListener('securitypolicyviolation', (event) => audit.noteReleasePolicyViolation?.(event.violatedDirective));
  });

  const response = await page.goto('/projects/srujan-os');
  expect(response?.status()).toBe(200);
  expect(response?.headers()['content-security-policy']).toContain("script-src 'self' 'wasm-unsafe-eval'");
  expect(response?.headers()['x-content-type-options']).toBe('nosniff');
  expect(response?.headers()['x-frame-options']).toBe('DENY');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('SRUJAN OS');

  const image = await request.get('/projects/srujan-os.png');
  expect(image.ok()).toBe(true);
  expect(image.headers()['content-type']).toContain('image/png');

  const built = await request.get('/version.json');
  expect(built.ok()).toBe(true);
  expect(await built.json()).toMatchObject({ version: expect.any(String), revision: expect.stringMatching(/^[a-f\d]{40}$/) });

  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await expect(studio.getByRole('button', { name: 'Enter Srujan Universe' })).toBeVisible({ timeout: limit(15000) });
  // The room, the computer, the avatar, and the campus that is fetched ahead.
  await expect.poll(() => page.evaluate(() =>
    performance.getEntriesByType('resource').filter(({ name }) => name.endsWith('.glb')).length,
  )).toBe(4);
  await expect(studio.getByText('Some studio art could not load. Using greybox pieces.')).toHaveCount(0);
  expect(policyViolations).toEqual([]);
});
