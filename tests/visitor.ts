import { expect } from '@playwright/test';
import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { hear, join, leave, newNote, readStand } from '../relay/room';
import type { Peer, Stand } from '../relay/room';
import { QUALITY_STORAGE_KEY } from '../src/preferences/quality';
import { limit } from './limits';

const RELAY = 'wss://relay.test/';
/** On the floor, as x and z. */
export type Spot = readonly [x: number, z: number];
/** A page in the plaza, and everywhere it told the relay it stood. */
export type Visitor = { page: Page; heard: Stand[] };

/** The relay's own code. It is also how a test knows where he stands. */
export function makeRelay(browser: Browser, baseURL: string) {
  const inside = new Set<Peer>();
  return {
    inside,
    async open(options: BrowserContextOptions = {}): Promise<Visitor> {
      const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] }, viewport: { width: 640, height: 480 }, ...options });
      const page = await context.newPage();
      const heard: Stand[] = [];
      await page.addInitScript((quality) => {
        if (!localStorage.getItem(quality)) localStorage.setItem(quality, 'low');
        localStorage.setItem('srujan.plaza.sound.v1', 'off');
        localStorage.setItem('srujan.plaza.sky.v1', 'dusk');
      }, QUALITY_STORAGE_KEY);
      await page.route(({ pathname }) => pathname === '/', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace(/(name="srujan-relay" content=")[^"]*/, `$1${RELAY}`) });
      });
      await page.routeWebSocket(RELAY, (socket) => {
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
      return { page, heard };
    },
  };
}

export const plazaOf = (page: Page) => page.getByRole('region', { name: 'Plaza', exact: true });
export const movementOf = (page: Page) => plazaOf(page).getByRole('group', { name: 'Plaza movement area' });

export async function enterPlaza({ page, heard }: Visitor) {
  await page.goto('/#studio');
  await page.getByRole('button', { name: 'Enter Srujan Universe' }).click({ timeout: limit(15000) });
  await expect(movementOf(page)).toBeFocused({ timeout: limit(20000) });
  await expect(plazaOf(page).getByRole('button', { name: '60-second tour' })).toBeVisible({ timeout: limit(20000) });
  await expect.poll(() => heard.length, { timeout: limit(10000) }).toBeGreaterThan(0);
}

export const placeOf = ({ heard }: Visitor): Spot => [heard.at(-1)![1], heard.at(-1)![2]];
export const gap = ([x, z]: Spot, [toX, toZ]: Spot) => Math.hypot(x - toX, z - toZ);

/** Walks in short holds, the longer way first, and looks where he got to after each. */
export async function walkTo(visitor: Visitor, [x, z]: Spot, near = 0.25) {
  const { page } = visitor;
  for (let step = 0; step < 60; step += 1) {
    const at = placeOf(visitor);
    const [dx, dz] = [x - at[0], z - at[1]];
    if (Math.hypot(dx, dz) < near) return;
    const isAcross = Math.abs(dx) > Math.abs(dz);
    const key = isAcross ? (dx < 0 ? 'KeyA' : 'KeyD') : dz < 0 ? 'KeyW' : 'KeyS';
    // He starts at a stroll and speeds up, so this falls short and does not run past.
    await page.keyboard.press(key, { delay: Math.min(3000, Math.max(50, Math.abs(isAcross ? dx : dz) * 380)) });
    // The relay hears every 125 ms, so the last place it was told is the one where he stopped.
    await page.waitForTimeout(limit(350));
  }
  throw new Error(`He did not get to ${x}, ${z}. He is at ${placeOf(visitor).join(', ')}.`);
}
