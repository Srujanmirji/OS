import { expect, test } from '@playwright/test';
import { reduceWindows } from '../src/desktop/windows';
import type { WindowAction, Windows } from '../src/desktop/windows';

const initial: Windows = { items: [], bounds: { width: 900, height: 560 } };
const apply = (...actions: WindowAction[]) => actions.reduce(reduceWindows, initial);

test('opening an existing app brings its one window to the front', () => {
  const state = apply(
    { type: 'open', appId: 'about' },
    { type: 'open', appId: 'resume' },
    { type: 'open', appId: 'about' },
  );
  expect(state.items.map(({ appId }) => appId)).toEqual(['resume', 'about']);
  expect(reduceWindows(state, { type: 'close', appId: 'about' }).items.map(({ appId }) => appId)).toEqual(['resume']);
});

test('minimizing a maximized app preserves its mode and its normal restore rectangle', () => {
  const open = apply({ type: 'open', appId: 'projects' });
  const lifecycle: WindowAction[] = [
    { type: 'maximize', appId: 'projects' },
    { type: 'minimize', appId: 'projects' },
    { type: 'open', appId: 'projects' },
  ];
  const restored = lifecycle.reduce(reduceWindows, open);
  expect(restored.items[0]).toMatchObject({ mode: 'maximized', rect: { x: 0, y: 0, ...initial.bounds } });
  expect(reduceWindows(restored, { type: 'maximize', appId: 'projects' })).toEqual(open);
});

test('moving and resizing cannot put a window outside the available desktop', () => {
  const state = apply(
    { type: 'open', appId: 'contact' },
    { type: 'place', appId: 'contact', rect: { x: 1200, y: -40, width: 100, height: 980 } },
  );
  expect(state.items[0]?.rect).toEqual({ x: 620, y: 0, width: 280, height: 560 });
  const compact = reduceWindows(state, { type: 'bounds', bounds: { width: 240, height: 170 } });
  expect(compact.items[0]?.rect).toEqual({ x: 0, y: 0, width: 240, height: 170 });
});
