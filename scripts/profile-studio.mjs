/* global document, window, WebGL2RenderingContext, performance, requestAnimationFrame */
import console from 'node:console';
import process from 'node:process';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const port = 4198;
const url = `http://127.0.0.1:${port}`;
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true } });
const browser = await chromium.launch({ channel: 'chrome', headless: false });

try {
  const mobile = process.env.SRUJAN_PROFILE_MOBILE === '1';
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 820 };
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: mobile, isMobile: mobile });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const throttled = process.env.SRUJAN_PROFILE_THROTTLE === '1';
  if (throttled) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 60, downloadThroughput: 5_000_000, uploadThroughput: 2_000_000,
    });
  }
  const features = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  console.log(JSON.stringify({
    browser: browser.version(),
    viewport,
    mobileEmulation: mobile,
    network: throttled ? '40 Mbps / 60 ms simulated' : 'local preview',
    gpu: features.gpu.auxAttributes?.glRenderer,
    acceleration: features.gpu.featureStatus?.webgl,
  }));

  // Count production WebGL calls from outside the app. No debug hooks ship with the scene.
  await page.addInitScript(() => {
    const prototype = WebGL2RenderingContext.prototype;
    const counters = { draws: 0, triangles: 0 };
    Object.defineProperty(window, '__studioProfile', { value: counters });
    for (const [method, index, instances] of [
      ['drawArrays', 2], ['drawElements', 1], ['drawArraysInstanced', 2, 3], ['drawElementsInstanced', 1, 4],
    ]) {
      const original = prototype[method];
      prototype[method] = function (...args) {
        counters.draws++;
        if (args[0] === this.TRIANGLES) counters.triangles += args[index] / 3 * (args[instances] ?? 1);
        return Reflect.apply(original, this, args);
      };
    }
  });

  await page.goto(url + '/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.getByRole('button', { name: 'Enter Srujan Universe' }).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => performance.getEntriesByType('resource').filter((it) => it.name.endsWith('.glb')).length === 7);
  const load = await page.evaluate(() => {
    const assets = performance.getEntriesByType('resource').filter((item) => item.name.endsWith('.glb'));
    return {
      readyObservedMs: Math.round(performance.now()),
      navigationToLastGlbMs: Math.round(Math.max(...assets.map((item) => item.responseEnd))),
      glbTransferBytes: assets.reduce((sum, item) => sum + item.transferSize, 0),
    };
  });
  console.log(JSON.stringify(load));

  const settings = studio.locator('summary').filter({ hasText: 'Settings' });
  const quality = studio.getByLabel('Graphics quality');
  const moving = process.env.SRUJAN_PROFILE_MOVE === '1';
  for (const mode of process.argv.slice(2).length ? process.argv.slice(2) : ['baseline']) {
    if (mode !== 'baseline') {
      await settings.click();
      await quality.selectOption(mode);
      await settings.click();
    }
    await page.waitForTimeout(1500);
    if (moving) {
      const release = studio.getByRole('button', { name: 'Release movement' });
      if (!(await release.isVisible())) await studio.getByRole('button', { name: 'Enter Srujan Universe' }).click();
    }
    const heapBefore = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    const measurement = page.evaluate(async () => {
      const canvas = document.querySelector('#studio canvas');
      const metrics = window.__studioProfile;
      const startDraws = metrics.draws;
      const startTriangles = metrics.triangles;
      const intervals = [];
      await new Promise((resolve) => {
        const end = performance.now() + 5500;
        let previous = 0;
        function tick(timestamp) {
          if (previous) intervals.push(timestamp - previous);
          previous = timestamp;
          if (timestamp >= end) resolve();
          else requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
      intervals.sort((a, b) => a - b);
      const round = (n) => Number(n.toFixed(2));
      return {
        canvas: [canvas.width, canvas.height],
        frames: intervals.length,
        p50Ms: round(intervals[Math.floor(intervals.length * 0.5)]),
        p95Ms: round(intervals[Math.floor(intervals.length * 0.95)]),
        drawCallsPerFrame: round((metrics.draws - startDraws) / intervals.length),
        trianglesPerFrame: round((metrics.triangles - startTriangles) / intervals.length),
      };
    });
    if (moving) {
      for (const key of ['a', 'd', 'a', 'd', 'a', 'd']) {
        await page.keyboard.down(key);
        await page.waitForTimeout(870);
        await page.keyboard.up(key);
      }
    }
    const result = await measurement;
    const heapAfter = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    console.log(JSON.stringify({ mode, moving, ...result, heapBefore, heapAfter }));
  }
  await studio.getByRole('link', { name: 'Skip to info' }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
  const offscreenDraws = await page.evaluate(async () => {
    const before = window.__studioProfile.draws;
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    return window.__studioProfile.draws - before;
  });
  console.log(JSON.stringify({ offscreenDraws }));
  if (offscreenDraws) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
