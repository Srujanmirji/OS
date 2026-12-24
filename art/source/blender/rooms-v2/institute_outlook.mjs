/* global localStorage, window */
// Photograph what stands outside the Institute's left windows, in the running game, so that the view through them has
// the plaza's own sky, light and wet paving.
//
//   node art/source/blender/rooms-v2/institute_outlook.mjs URL OUT_FOLDER      (URL of a served production build)
//   python3 art/source/blender/rooms-v2/institute_textures.py POLY_HAVEN_FOLDER outlook OUT_FOLDER
//
// Three upright pictures meet at 120 degrees, 7 m from the wall. Each is taken in two halves: the view, and the ground
// that leads up to it, which institute_textures.py lays flat.
import { join } from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const [url, out] = process.argv.slice(2);
/** institute_finish.py hangs the pictures with the same numbers. */
const REACH = 7;
const EYE = 2;
const HALF = REACH * Math.tan(Math.PI / 6);
const PLACE = [-7.3, EYE, -22]; // In the plaza, clear of the piers of the Institute's left wall.
const PIECES = [{ name: 'view', low: -EYE, high: 5, px: 100 }, { name: 'ground', low: -EYE * 6, high: -EYE, px: 60 }];
/** The game darkens the corners of its frame, so only the middle of a wider one is kept. */
const SPARE = 2;

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', bypassCSP: true });
  await page.addInitScript(() => {
    localStorage.setItem('srujan.studio.quality.v1', 'high');
    // Three.js marks its cameras and scenes with these flags as it makes them.
    window.made = { isScene: [], isPerspectiveCamera: [] };
    for (const [flag, list] of Object.entries(window.made)) {
      Object.defineProperty(Object.prototype, flag, {
        configurable: true,
        get: () => undefined,
        set(value) {
          Object.defineProperty(this, flag, { value, writable: true, configurable: true, enumerable: true });
          list.push(this);
        },
      });
    }
  });
  await page.goto(`${url}/#studio`);
  const studio = page.getByRole('region', { name: 'Srujan Universe', exact: true });
  await studio.getByRole('button', { name: 'Enter Srujan Universe' }).click({ timeout: 30_000 });
  await page.getByRole('group', { name: 'Plaza movement area' }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(6000);
  await page.addStyleTag({ content: 'body *:not(:has(canvas)):not(canvas) { visibility: hidden !important; } canvas { position: fixed !important; top: 0; left: 0; }' });
  for (const [index, name] of ['left', 'middle', 'right'].entries()) {
    for (const { name: piece, low, high, px } of PIECES) {
      // As much above the horizon as below it, because the wet paving mirrors the one in the other.
      const tall = Math.max(-low, high) * SPARE;
      const size = { width: Math.round(HALF * 2 * SPARE * px), height: Math.round(tall * 2 * px) };
      await page.setViewportSize(size);
      await page.evaluate(({ place, yaw, reach, wide, tall }) => {
        // Nobody stands in the picture.
        for (const scene of window.made.isScene) scene.traverse((node) => { if (node.isSkinnedMesh) node.visible = false; });
        for (const camera of window.made.isPerspectiveCamera.filter(({ fov }) => fov === 52)) {
          const near = 0.05;
          const k = near / reach;
          const matrix = camera.projectionMatrix.clone().makePerspective(-wide * k, wide * k, tall * k, -tall * k, near, 600);
          camera.updateProjectionMatrix = function hold() {
            this.near = near;
            this.far = 600;
            this.projectionMatrix.copy(matrix);
            this.projectionMatrixInverse.copy(matrix).invert();
          };
          const { updateMatrixWorld } = Object.getPrototypeOf(camera);
          camera.updateMatrixWorld = function hold(...rest) {
            this.position.set(...place);
            this.rotation.set(0, yaw, 0, 'YXZ');
            this.updateProjectionMatrix();
            updateMatrixWorld.apply(this, rest);
          };
        }
      }, { place: PLACE, yaw: Math.PI / 2 + Math.PI / 3 * (1 - index), reach: REACH, wide: HALF * SPARE, tall });
      await page.waitForTimeout(1800);
      await page.screenshot({
        path: join(out, `${name}-${piece}.png`),
        clip: { x: size.width / 2 - HALF * px, y: (tall - high) * px, width: Math.round(HALF * 2 * px), height: Math.round((high - low) * px) },
      });
    }
  }
} finally {
  await browser.close();
}
