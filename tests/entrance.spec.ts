import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { limit } from './limits';

type Logged = { place: string; at: number };

/** Opens the plaza in front of a door, and logs each change of place from then on. */
async function standAt(page: Page, title: string) {
  await page.goto('/#studio');
  await page.getByRole('button', { name: 'Enter Srujan Universe' }).click({ timeout: limit(20000) });
  const plaza = page.getByRole('region', { name: 'Plaza', exact: true });
  await plaza.getByRole('button', { name: `Travel to ${title}` }).click({ timeout: limit(40000) });
  const door = plaza.getByRole('button', { name: `Enter ${title}` });
  await expect(door).toBeEnabled({ timeout: limit(15000) });
  // The arrival fade ignores E for its first half second.
  await expect(plaza.locator('.universe-fade')).toHaveCSS('opacity', '0');
  await page.evaluate(() => {
    const log: { place: string; at: number }[] = [];
    Object.assign(window, { placeLog: log });
    const read = () => {
      const entering = document.querySelector<HTMLElement>('[data-entering]')?.dataset.entering;
      const inside = document.querySelector<HTMLElement>('[data-inside]')?.dataset.inside;
      const place = entering ? `entering ${entering}` : inside ? `inside ${inside}` : 'plaza';
      if (log.at(-1)?.place !== place) log.push({ place, at: performance.now() });
    };
    read();
    new MutationObserver(read).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-entering', 'data-inside'] });
  });
  return { plaza, door, movement: plaza.getByRole('group', { name: 'Plaza movement area' }) };
}

/**
 * Presses a button, or hides the page, soon after the next entrance begins. It acts from inside the page,
 * because a slow runner can finish the whole walk before a command from the test arrives.
 */
const duringEntrance = (page: Page, action: { press: string } | 'hide') => page.evaluate((step) => {
  new MutationObserver((_, observer) => {
    if (!document.querySelector('[data-entering]')) return;
    observer.disconnect();
    window.setTimeout(() => {
      Object.assign(window, { actedAt: performance.now() });
      if (step === 'hide') {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        return;
      }
      [...document.querySelectorAll('button')].find((button) => button.textContent?.includes(step.press))?.click();
    }, 100);
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-entering'] });
}, action);

const places = (page: Page) => page.evaluate(() => (window as unknown as { placeLog: Logged[] }).placeLog);
/** How long after the press, or after the page was hidden, he was in the last place. */
const waitAfterAction = (page: Page) => page.evaluate(() => {
  const { placeLog, actedAt } = window as unknown as { placeLog: { at: number }[]; actedAt: number };
  return placeLog.at(-1)!.at - actedAt;
});
const names = (log: Logged[]) => log.map(({ place }) => place);

test.beforeEach(() => { test.setTimeout(limit(120000)); });

for (const title of ['Institute', 'Company', 'Workshop', 'Contact']) {
  test(`he walks through the ${title} door before the room opens, and E still works inside and out`, async ({ page }) => {
    const id = title.toLowerCase();
    const { plaza, door, movement } = await standAt(page, title);
    await movement.focus();
    await page.keyboard.press('e');
    await expect(plaza.getByRole('button', { name: 'Skip' })).toBeVisible();
    await expect(door).toHaveCount(0);
    await expect(plaza.getByRole('button', { name: /^Read / })).toBeVisible({ timeout: limit(15000) });
    const log = await places(page);
    expect(names(log)).toEqual(['plaza', `entering ${id}`, `inside ${id}`]);
    // Long enough to be a walk, and never held open by the watchdog. scripts/check-entrance.mjs holds the exact plan.
    const seconds = (log[2]!.at - log[1]!.at) / 1000;
    expect(seconds).toBeGreaterThan(1.6);
    if (!process.env.CI) expect(seconds).toBeLessThan(5);
    await expect(movement).toBeFocused();

    // The controls are his again once inside, and again once outside.
    await plaza.getByRole('button', { name: /^Read / }).click();
    await expect(plaza.getByRole('region', { name: title, exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await plaza.getByRole('button', { name: 'Back to plaza' }).click();
    await expect(door).toBeVisible();
    await expect(movement).toBeFocused();
    await page.keyboard.down('s');
    await expect(door).toHaveCount(0, { timeout: limit(12000) });
    await page.keyboard.up('s');
  });
}

for (const [way, skip] of [
  ['a second E', (page: Page) => page.keyboard.press('e')],
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
  ['a click on the view', (page: Page) => page.mouse.click(640, 300)],
] as const) {
  test(`${way} finishes the entrance at once`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const { plaza, movement } = await standAt(page, 'Institute');
    await movement.focus();
    await page.keyboard.press('e');
    await expect(plaza).toHaveAttribute('data-entering', 'institute');
    // Escape must not also leave the plaza, and E must not also open the first board.
    await skip(page);
    await expect(plaza).toHaveAttribute('data-inside', 'institute', { timeout: 1000 });
    await expect(plaza.getByRole('button', { name: /^Read / })).toBeVisible({ timeout: limit(5000) });
    expect(names(await places(page))).toEqual(['plaza', 'entering institute', 'inside institute']);
    await expect(plaza.getByRole('region', { name: 'Institute', exact: true })).toHaveCount(0);
    await expect(movement).toBeFocused();
  });
}

test('the Skip button finishes the entrance at once', async ({ page }) => {
  const { plaza, door, movement } = await standAt(page, 'Institute');
  await duringEntrance(page, { press: 'Skip' });
  await door.click();
  await expect(plaza.getByRole('button', { name: /^Read / })).toBeVisible({ timeout: limit(15000) });
  expect(names(await places(page))).toEqual(['plaza', 'entering institute', 'inside institute']);
  // The walk alone takes longer than 1.6 seconds.
  expect(await waitAfterAction(page)).toBeLessThan(limit(1000));
  await expect(movement).toBeFocused();
});

test('reduced motion goes straight into the room', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { plaza, door } = await standAt(page, 'Workshop');
  await door.click();
  await expect(plaza.getByRole('button', { name: /^Read / })).toBeVisible({ timeout: limit(5000) });
  expect(names(await places(page))).toEqual(['plaza', 'inside workshop']);
});

test('travelling away, hiding the page or leaving the plaza interrupts the entrance without getting stuck', async ({ page }) => {
  const { plaza, door, movement } = await standAt(page, 'Institute');
  await duringEntrance(page, { press: 'Travel to Workshop' });
  await door.click();
  const workshop = plaza.getByRole('button', { name: 'Enter Workshop' });
  await expect(workshop).toBeEnabled({ timeout: limit(15000) });
  await expect(plaza.locator('.universe-fade')).toHaveCSS('opacity', '0');
  // The abandoned walk must not pull him into the Institute later on.
  await page.waitForTimeout(3500);
  expect(names(await places(page))).toEqual(['plaza', 'entering institute', 'plaza']);

  // Out of sight, frames stop. He is simply in the room when the visitor comes back.
  await duringEntrance(page, 'hide');
  await workshop.click();
  await expect(plaza).toHaveAttribute('data-inside', 'workshop', { timeout: limit(5000) });
  expect(names(await places(page)).slice(-2)).toEqual(['entering workshop', 'inside workshop']);
  expect(await waitAfterAction(page)).toBeLessThan(limit(1000));
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await plaza.getByRole('button', { name: 'Back to plaza' }).click();
  await expect(workshop).toBeEnabled({ timeout: limit(15000) });
  await expect(movement).toBeFocused();

  // Leaving halfway returns to the studio, and the plaza opens as usual next time.
  await expect(plaza.locator('.universe-fade')).toHaveCSS('opacity', '0');
  await duringEntrance(page, { press: 'Leave' });
  await workshop.click();
  await expect(page.getByRole('button', { name: 'Release movement' })).toBeVisible({ timeout: limit(15000) });
  await page.getByRole('button', { name: 'Use computer' }).click();
  await expect(plaza.getByRole('button', { name: 'Travel to Contact' })).toBeVisible({ timeout: limit(30000) });
  await expect(plaza).not.toHaveAttribute('data-entering');
  await expect(plaza).not.toHaveAttribute('data-inside');
});

for (const [state, delay] of [['never arrives', null], ['arrives late', 6000]] as const) {
  test(`room art that ${state} does not hold him at the door`, async ({ page }) => {
    let requests = 0;
    await page.route(/assets\/(high|low)-[\w-]+\.glb/, async (route) => {
      requests += 1;
      if (delay === null) return route.abort();
      await new Promise((resolve) => { setTimeout(resolve, delay); });
      return route.continue().catch(() => undefined);
    });
    const { plaza, door } = await standAt(page, 'Company');
    await door.click();
    await expect(plaza).not.toHaveAttribute('data-entering', { timeout: limit(9000) });
    expect(names(await places(page)).slice(0, 3)).toEqual(['plaza', 'entering company', 'inside company']);
    expect(requests).toBeGreaterThan(0);
    // Without its art the room gives its information as text, or stays usable as it is.
    const content = plaza.getByRole('region', { name: 'Company', exact: true }).or(plaza.getByRole('button', { name: /^Read / }));
    await expect(content.first()).toBeVisible({ timeout: limit(20000) });
    await expect(plaza.locator('.universe-fade')).toHaveCSS('opacity', '0', { timeout: limit(5000) });
  });
}

for (const [way, skip] of [
  ['the Skip button', (page: Page) => page.getByRole('button', { name: 'Skip', exact: true }).click()],
  ['E', (page: Page) => page.keyboard.press('e')],
] as const) {
  test(`${way} skips the walk to the computer, and he gets up from the chair afterwards`, async ({ page }) => {
    await page.goto('/#studio');
    const enter = page.getByRole('button', { name: 'Enter Srujan Universe' });
    await enter.click({ timeout: limit(20000) });
    await expect(page.getByText('Moving to the chair…')).toBeVisible();
    await skip(page);
    await expect(page.getByText('Moving to the chair…')).toHaveCount(0, { timeout: 1000 });
    await expect(page.getByRole('button', { name: 'Skip', exact: true })).toHaveCount(0);
    const plaza = page.getByRole('region', { name: 'Plaza', exact: true });
    await plaza.getByRole('button', { name: 'Travel to Contact' }).click({ timeout: limit(30000) });
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
    // Beside the desk, not back where the walk was cut short, which is out of reach.
    await expect(page.getByText('Computer in reach.')).toBeVisible({ timeout: limit(15000) });
  });
}

test('a second visit opens at the door instead of repeating the walk', async ({ page }) => {
  const { plaza, door, movement } = await standAt(page, 'Institute');
  for (const visit of [0, 1]) {
    await expect(plaza.locator('.universe-fade')).toHaveCSS('opacity', '0');
    if (visit) await page.waitForTimeout(limit(2600));
    await movement.focus();
    await page.keyboard.press('e');
    await expect(plaza).toHaveAttribute('data-inside', 'institute', { timeout: limit(8000) });
    await plaza.getByRole('button', { name: 'Back to plaza' }).click();
    await expect(door).toBeVisible();
  }
  const log = await places(page);
  const walks = log.flatMap(({ place, at }, index) => place === 'entering institute' ? [log[index + 1]!.at - at] : []);
  expect(walks).toHaveLength(2);
  expect(walks[1]!).toBeLessThan(walks[0]! - 500);
});

test('a slow connection still opens the plaza, with plain shapes until its art arrives', async ({ page }) => {
  // The code comes late, and the art later still. The wait for each must not add up to a failure.
  await page.route('**/assets/UniverseCanvas-*.js', async (route) => {
    await new Promise((resolve) => { setTimeout(resolve, 6000); });
    await route.continue();
  });
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/assets/campus-*.glb', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/#studio');
  await page.getByRole('button', { name: 'Enter Srujan Universe' }).click({ timeout: limit(20000) });
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  const plaza = page.getByRole('region', { name: 'Plaza', exact: true });
  await expect(plaza.getByText('Loading the plaza…')).toBeVisible();
  await expect(plaza.getByText('Loading the plaza…')).toHaveCount(0, { timeout: limit(25000) });
  await expect(plaza.getByText('The plaza could not load', { exact: false })).toHaveCount(0);
  release();
});
