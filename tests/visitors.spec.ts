import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import deployment from '../vercel.json' with { type: 'json' };
import { hear, isWelcome, join, leave, newNote, readStand } from '../relay/room';
import type { Peer, Stand } from '../relay/room';
import { DELAY, follow, whereAt } from '../src/presence/track';
import type { Track } from '../src/presence/track';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';
import { limit } from './limits';

const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
if (software) test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
const address = /name="srujan-relay" content="([^"]*)"/.exec(readFileSync('index.html', 'utf8'))![1]!;

test('the relay passes on positions and nothing else', () => {
  expect(readStand('[0,1.234,-2,9]')).toEqual([0, 1.23, -2, 2.72]);
  for (const text of ['', '{}', '[0,1,2]', '[0,1,2,3,4]', '[5,0,0,0]', '[-1,0,0,0]', '[0.5,0,0,0]', '[0,"1",0,0]', '[0,null,0,0]', '[0,99,0,0]', '[3,20,0,0]', '[0,1e999,0,0]', `[0,0,0,${'0'.repeat(80)}]`, new ArrayBuffer(4)]) {
    expect(readStand(text), String(text)).toBeNull();
  }
});

test('the relay answers the site and its previews only', () => {
  const sites = 'https://srujan-os-beta.vercel.app, https://srujan-os-*-srujan-mirjis-projects.vercel.app';
  for (const origin of ['https://srujan-os-beta.vercel.app', 'https://srujan-os-git-feat-x-srujan-mirjis-projects.vercel.app']) expect(isWelcome(origin, sites)).toBe(true);
  for (const origin of [null, 'http://srujan-os-beta.vercel.app', 'https://srujan-os-betaxvercel.app', 'https://srujan-os-beta.vercel.app.evil.com', 'https://srujan-os-a.evil.com/-srujan-mirjis-projects.vercel.app']) expect(isWelcome(origin, sites)).toBe(false);
});

function makePeer() {
  const got: string[] = [];
  const peer: Peer & { got: string[]; closed: number } = { note: newNote(0), got, closed: 0, save(note) { peer.note = note; }, send(text) { got.push(text); }, close(code) { peer.closed = code; } };
  return peer;
}

test('visitors hear who is there, who moves and who leaves', () => {
  const [a, b, c] = [makePeer(), makePeer(), makePeer()];
  join(a, []);
  hear(a, [b], '[0,1,2,0]', 100);
  expect(b.got).toEqual([`["at",${a.note.id},0,1,2,0]`]);
  join(c, [a, b]);
  expect(c.got, 'one who has not said where he stands is not listed').toEqual([`["all",[[${a.note.id},0,1,2,0]]]`]);
  for (let i = 0; i < 200; i += 1) hear(a, [b], '[0,1,2,0]', 100);
  expect(b.got.length, 'a flood is cut short').toBeLessThan(30);
  hear(a, [b], 'hello', 200);
  expect(a.closed).toBe(1008);
  leave(a, [c]);
  expect(c.got.at(-1)).toBe(`["bye",${a.note.id}]`);
});

test('a figure walks between positions, and never through walls to get to another place', () => {
  const track: Track = [];
  follow(track, [0, 0, 0, 3], 0);
  // He stood for five seconds and then took a step.
  follow(track, [0, 1, 0, -3], 5000);
  expect(whereAt(track, 4000 + DELAY)!.x).toBe(0);
  const middle = whereAt(track, 4937.5 + DELAY)!;
  expect(middle.x).toBeCloseTo(0.5);
  expect(Math.abs(middle.yaw), 'the short way round').toBeGreaterThan(3);
  follow(track, [3, 5, 5, 0], 5125);
  expect(whereAt(track, 5100 + DELAY)).toMatchObject({ place: 'plaza', x: 1 });
  expect(whereAt(track, 5200 + DELAY)).toMatchObject({ place: 'workshop', x: 5 });
});

/** Everyone who is in the plaza, by way of the relay's own code. */
function makeRelay() {
  const inside = new Set<Peer>();
  const heard: Stand[] = [];
  return {
    inside, heard,
    async open(browser: Browser, baseURL: string) {
      const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] }, reducedMotion: 'reduce', viewport: { width: 640, height: 480 } });
      const page = await context.newPage();
      await page.addInitScript(([quality, sky]) => {
        localStorage.setItem(quality!, 'low');
        if (!localStorage.getItem(sky!)) localStorage.setItem(sky!, 'dusk');
      }, [QUALITY_STORAGE_KEY, 'srujan.plaza.sky.v1']);
      await page.route(({ pathname }) => pathname === '/', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace(/(name="srujan-relay" content=")[^"]*/, '$1wss://relay.test/') });
      });
      await page.routeWebSocket('wss://relay.test/', (socket) => {
        const me: Peer = { note: newNote(Date.now()), save(note) { me.note = note; }, send: (text) => socket.send(text), close: (code, reason) => { void socket.close({ code, reason }); } };
        const others = () => [...inside].filter((peer) => peer !== me);
        inside.add(me);
        join(me, others());
        socket.onMessage((text) => {
          if (text === 'ping') return;
          const stand = readStand(text);
          if (stand) heard.push(stand);
          hear(me, others(), text, Date.now());
        });
        socket.onClose(() => { inside.delete(me); leave(me, others()); });
      });
      return page;
    },
  };
}

async function enterPlaza(page: Page) {
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.getByRole('button', { name: 'Enter Srujan Universe' }).click({ timeout: limit(15000) });
  await expect(studio.getByRole('group', { name: 'Plaza movement area' })).toBeFocused({ timeout: limit(20000) });
  await expect(studio.getByRole('button', { name: '60-second tour' })).toBeVisible({ timeout: limit(20000) });
  return studio;
}

test('two visitors meet in the plaza, and one can choose to be alone', async ({ browser, baseURL }) => {
  test.setTimeout(limit(60_000));
  const relay = makeRelay();
  const errors: string[] = [];
  const [first, second] = [await relay.open(browser, baseURL!), await relay.open(browser, baseURL!)];
  first.on('pageerror', ({ message }) => errors.push(message));
  first.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const studio = await enterPlaza(first);
  await expect.poll(() => relay.inside.size).toBe(1);
  await expect(studio.locator('.city-people'), 'nobody is counted alone').toHaveCount(0);

  const other = await enterPlaza(second);
  for (const place of [studio, other]) await expect(place.getByText('2 people exploring right now')).toBeVisible({ timeout: limit(10000) });
  const before = relay.heard.length;
  await second.keyboard.down('KeyW');
  await expect.poll(() => relay.heard.length, { timeout: limit(10000) }).toBeGreaterThan(before + 3);
  await second.keyboard.up('KeyW');
  expect(relay.heard.at(-1)![2], 'he walked north').toBeLessThan(relay.heard[before]![2]);

  await other.getByText('Settings', { exact: true }).click();
  await other.getByLabel('Other visitors').selectOption('alone');
  await expect(studio.locator('.city-people')).toHaveCount(0);
  await expect.poll(() => relay.inside.size).toBe(1);
  await second.reload();
  await enterPlaza(second);
  await second.waitForTimeout(500);
  expect(relay.inside.size, 'the choice is kept').toBe(1);
  expect(errors).toEqual([]);
  await Promise.all([first.context().close(), second.context().close()]);
});

test('without a relay nobody is contacted and nothing is offered', async ({ page }) => {
  test.setTimeout(limit(40_000));
  await page.route(({ pathname }) => pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(/(name="srujan-relay" content=")[^"]*/, '$1') });
  });
  const sockets: string[] = [];
  page.on('websocket', (socket) => sockets.push(socket.url()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const studio = await enterPlaza(page);
  await studio.getByText('Settings', { exact: true }).click();
  await expect(studio.getByLabel('Sky outside')).toBeVisible();
  await expect(studio.getByLabel('Other visitors')).toHaveCount(0);
  expect(sockets).toEqual([]);
});

test('the site may reach the relay it names', () => {
  const policy = deployment.headers.flatMap(({ headers }) => headers).find(({ key }) => key === 'Content-Security-Policy')!.value;
  if (address) {
    expect(address).toMatch(/^wss:\/\/[\w.-]+$/);
    expect(/connect-src ([^;]*)/.exec(policy)![1]!.split(' ')).toContain(address);
  } else expect(policy).not.toContain('wss:');
});
