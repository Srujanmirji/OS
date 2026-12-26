import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import deployment from '../vercel.json' with { type: 'json' };
import { AURAS, hear, isWelcome, join, leave, newNote, PULSE_GAP, readStand, RING_GAP, TOGETHER } from '../relay/room';
import type { Peer, Stand } from '../relay/room';
import { AUTO, STALL } from '../src/universe/street';
import { DELAY, follow, whereAt } from '../src/presence/track';
import type { Track } from '../src/presence/track';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';
import { limit } from './limits';

const software = process.env.PLAYWRIGHT_HARDWARE_WEBGL !== '1';
if (software) test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
const address = /name="srujan-relay" content="([^"]*)"/.exec(readFileSync('index.html', 'utf8'))![1]!;

test('the relay passes on positions and nothing else', () => {
  expect(readStand('[0,1.234,-2,9]')).toEqual([0, 1.23, -2, 2.72]);
  expect(readStand('[0,1,2,3,4]'), 'with a colour').toEqual([0, 1, 2, 3, 4]);
  for (const text of ['', '{}', '[0,1,2]', '[0,1,2,3,4,5]', `[0,1,2,3,${AURAS}]`, '[0,1,2,3,-1]', '[0,1,2,3,1.5]', '[0,1,2,3,null]', '[5,0,0,0]', '[-1,0,0,0]', '[0.5,0,0,0]', '[0,"1",0,0]', '[0,null,0,0]', '[0,99,0,0]', '[3,20,0,0]', '[0,1e999,0,0]', `[0,0,0,${'0'.repeat(80)}]`, new ArrayBuffer(4)]) {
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
  expect(c.got, 'one who has not said where he stands is not listed').toEqual([`["all",[[${a.note.id},0,1,2,0]],2]`]);
  for (let i = 0; i < 200; i += 1) hear(a, [b], '[0,1,2,0]', 100);
  expect(b.got.length, 'a flood is cut short').toBeLessThan(30);
  hear(a, [b], 'hello', 200);
  expect(a.closed).toBe(1008);
  leave(a, [c]);
  expect(c.got.at(-1)).toBe(`["bye",${a.note.id}]`);
});

/** Cloudflare hands the relay a copy of each note, which does not change when a new one is saved. */
const snapshot = (peer: Peer): Peer => ({ note: structuredClone(peer.note), save: (note) => peer.save(note), send: (text) => peer.send(text), close: (code, reason) => peer.close(code, reason) });
const say = (me: Peer, others: Peer[], text: string, now: number) => hear(snapshot(me), others.map(snapshot), text, now);

test('a chime reaches those in the same place, and not too often', () => {
  const [a, b, c] = [makePeer(), makePeer(), makePeer()];
  say(a, [b, c], 'ring', 0);
  expect(b.got, 'nobody hears one who has not said where he stands').toEqual([]);
  say(a, [b, c], '[0,20,20,0,3]', 0);
  say(b, [a, c], '[0,-20,20,0]', 0);
  say(c, [a, b], '[2,1,1,0]', 0);
  expect(b.got, 'his colour comes with where he stands').toContain(`["at",${a.note.id},0,20,20,0,3]`);
  for (const peer of [a, b, c]) peer.got.length = 0;
  for (let now = 0; now < RING_GAP; now += 100) say(a, [b, c], 'ring', now);
  expect(b.got).toEqual([`["ring",${a.note.id}]`]);
  expect([...a.got, ...c.got], 'not himself, and not someone in a room').toEqual([]);
  say(a, [b, c], 'ring', RING_GAP);
  expect(b.got).toHaveLength(2);
  expect([a.closed, b.closed]).toEqual([0, 0]);
});

test('two who chime together in the middle wake the plaza, and it then rests', () => {
  const [a, b, c] = [makePeer(), makePeer(), makePeer()];
  const all = [a, b, c];
  const ring = (me: Peer, now: number) => say(me, all.filter((peer) => peer !== me), 'ring', now);
  const pulses = () => all.map(({ got }) => got.filter((text) => text === '["pulse"]').length);
  say(a, [b, c], '[0,2,0,0]', 0);
  say(b, [a, c], '[0,30,0,0]', 0);
  say(c, [a, b], '[1,0,0,0]', 0);
  ring(a, 0);
  ring(b, 100);
  ring(a, 2000);
  expect(pulses(), 'one alone, one too far off').toEqual([0, 0, 0]);
  say(b, [a, c], '[0,-2,0,0]', 3000);
  ring(a, 3500);
  expect(pulses(), 'he chimed far off and only then came near').toEqual([0, 0, 0]);
  ring(b, 3500 + TOGETHER + 1);
  expect(pulses(), 'too long after').toEqual([0, 0, 0]);
  const woke = 3500 + TOGETHER + 500;
  ring(a, woke);
  expect(pulses(), 'both, and nobody in a room').toEqual([1, 1, 0]);
  for (let now = woke; now < woke + PULSE_GAP; now += RING_GAP) all.forEach((peer) => ring(peer, now));
  expect(pulses(), 'it rests').toEqual([1, 1, 0]);
  ring(b, woke + PULSE_GAP);
  ring(a, woke + PULSE_GAP);
  expect(pulses()).toEqual([2, 2, 0]);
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
      await page.addInitScript(([quality, sky, sound]) => {
        localStorage.setItem(quality!, 'low');
        localStorage.setItem(sound!, 'off');
        if (!localStorage.getItem(sky!)) localStorage.setItem(sky!, 'dusk');
      }, [QUALITY_STORAGE_KEY, 'srujan.plaza.sky.v1', 'srujan.plaza.sound.v1']);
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

  // They chime near the middle, where both arrived. They turned sound off, and are told so once.
  await studio.getByRole('button', { name: 'Chime' }).click();
  await expect(studio.getByText('Chimes make sound once Sound is on in Settings.')).toBeVisible();
  await expect(studio.getByRole('group', { name: 'Plaza movement area' }), 'he can walk on').toBeFocused();
  await second.keyboard.press('c');
  // The answer comes with the second one's first chime, and may not hide what it says about sound.
  await expect(other.getByText('Visitors chimed together, and the plaza answered. Chimes make sound once Sound is on in Settings.')).toBeVisible({ timeout: limit(8000) });
  await expect(studio.getByText('Visitors chimed together, and the plaza answered.')).toBeVisible({ timeout: limit(8000) });

  await other.getByText('Settings', { exact: true }).click();
  await other.getByLabel('Your light').selectOption('Violet');
  await expect.poll(() => relay.heard.at(-1)![4], { timeout: limit(8000) }).toBe(4);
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

test('the stall and the auto stop him where they stand', async ({ browser, baseURL }) => {
  test.setTimeout(limit(60_000));
  const relay = makeRelay();
  const [page, other] = [await relay.open(browser, baseURL!), await relay.open(browser, baseURL!)];
  await enterPlaza(other);
  await enterPlaza(page);
  await expect.poll(() => relay.inside.size).toBe(2);
  const [X, Z] = [1, 2];
  const at = (axis: number) => relay.heard.at(-1)![axis] as number;
  await page.keyboard.down('KeyW');
  await expect.poll(() => at(Z), { timeout: limit(15000), intervals: [50] }).toBeLessThan(-13.2);
  await page.keyboard.up('KeyW');
  // From the middle of the path straight at each of them, for longer than it takes to walk through. He may slide along a side.
  for (const [key, side] of [['KeyA', -1], ['KeyD', 1]] as const) {
    await page.keyboard.down(key);
    await expect.poll(() => at(X) * side, { timeout: limit(15000) }).toBeGreaterThan(2.6);
    await page.waitForTimeout(limit(3000));
    await page.keyboard.up(key);
  }
  for (const { position: [x, , z], half, yaw } of [STALL, AUTO]) {
    const gaps = relay.heard.map((stand) => {
      const [dx, dz] = [stand[X]! - x, stand[Z]! - z];
      return Math.max(Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) - half[0], Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) - half[2]);
    });
    expect(Math.min(...gaps), 'he walked up to it').toBeLessThan(0.6);
    expect(Math.min(...gaps), 'and not into it').toBeGreaterThan(0.1);
  }
  await Promise.all([page.context().close(), other.context().close()]);
});

test('a relay that is older than the page hears only what it knows', async ({ page }) => {
  test.setTimeout(limit(40_000));
  const told: string[] = [];
  await page.route(({ pathname }) => pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace(/(name="srujan-relay" content=")[^"]*/, '$1wss://relay.test/') });
  });
  await page.addInitScript(() => localStorage.setItem('srujan.plaza.visitors.v1', 'shared'));
  await page.routeWebSocket('wss://relay.test/', (socket) => {
    socket.onMessage((text) => { told.push(String(text)); });
    socket.send('["all",[]]');
  });
  const studio = await enterPlaza(page);
  await expect.poll(() => told.length).toBeGreaterThan(0);
  await page.keyboard.press('c');
  await page.keyboard.down('KeyW');
  await expect.poll(() => told.length, { timeout: limit(10000) }).toBeGreaterThan(3);
  await page.keyboard.up('KeyW');
  await expect(studio.getByText('Chimes make sound once Sound is on in Settings.'), 'sound is already on').toHaveCount(0);
  for (const text of told) if (text !== 'ping') expect(JSON.parse(text)).toHaveLength(4);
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
