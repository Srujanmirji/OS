import { expect, test } from '@playwright/test';
import { limit } from './limits';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 810 } });

test('touch orbit keeps the studio visible beside the window', async ({ page, context }) => {
  test.setTimeout(limit(60000));
  await page.goto('/#studio');
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.locator('summary').filter({ hasText: 'Settings' }).click({ timeout: limit(15000) });
  await studio.getByLabel('Graphics quality').selectOption('low', { timeout: limit(15000) });
  // The open menu lies over the place the drags start from.
  await studio.locator('summary').filter({ hasText: 'Settings' }).click();
  await studio.getByRole('button', { name: 'Walk there myself' }).tap();
  const pad = studio.getByRole('button', { name: 'Move with touch pad' });
  const canvas = studio.locator('canvas');
  const renderer = await canvas.evaluate((element: HTMLCanvasElement) => {
    const gl = element.getContext('webgl2');
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return debug && gl ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '';
  });
  test.skip(/SwiftShader|llvmpipe|Software Rasterizer/i.test(renderer),
    'This timed visual orbit is calibrated for hardware WebGL. The studio touch smoke test covers software WebGL.');
  const padBounds = await pad.boundingBox();
  const view = await canvas.boundingBox();
  if (!padBounds || !view) throw new Error('Missing studio touch surfaces.');
  const { x: padX, y: padY, width: padWidth, height: padHeight } = padBounds;

  const touch = await context.newCDPSession(page);
  const start = (x: number, y: number) => touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x, y }],
  });
  const end = () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  async function walk(x: number, y: number, duration: number) {
    await start(padX + padWidth * x, padY + padHeight * y);
    try {
      await page.waitForTimeout(duration);
    } finally {
      await end();
    }
  }

  try {
    await canvas.screenshot();
    // Walk to the right boundary, then forward alongside the window.
    await walk(.96, .5, 3000);
    await walk(.5, .04, 1050);
    const x = view.x + view.width * .26;
    const y = view.y + view.height * .31;
    for (let heading = 1; heading <= 8; heading++) {
      await start(x, y);
      try {
        await touch.send('Input.dispatchTouchEvent', {
          type: 'touchMove', touchPoints: [{ x: x + 87, y }],
        });
      } finally {
        await end();
      }
      // Let the follow camera settle on slow renderers before judging the view.
      await expect.poll(async () => {
        const png = await canvas.screenshot({ scale: 'css' });
        return page.evaluate(async (base64) => {
          const bytes = Uint8Array.from(atob(base64), (value) => value.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const buffer = new OffscreenCanvas(64, 64).getContext('2d');
          if (!buffer) throw new Error('Unable to sample the studio screenshot.');
          buffer.drawImage(image, 0, 0, 64, 64);
          image.close();
          const { data } = buffer.getImageData(0, 0, 64, 64);
          let visible = 0;
          for (let i = 0; i < data.length; i += 4) {
            if (Math.max(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0) > 65) visible++;
          }
          return visible / (64 * 64);
        }, png.toString('base64'));
      }, { message: `visible studio detail at heading ${heading}`, timeout: limit(8000) }).toBeGreaterThan(.025);
    }
  } finally {
    await touch.detach();
  }
});
