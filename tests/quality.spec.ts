import { expect, test } from '@playwright/test';
import { adaptQuality, parseQuality } from '../src/preferences/quality';
import type { Adaptation } from '../src/preferences/quality';

test('Auto requires sustained pressure to drop quality and a longer recovery to raise it', () => {
  let state: Adaptation = { quality: 'high', slow: 0, fast: 0 };
  state = [29, 28].reduce(adaptQuality, state);
  expect(state.quality).toBe('high');
  expect(adaptQuality(state, 20).slow).toBe(0);
  state = adaptQuality(state, 28);
  expect(state.quality).toBe('low');
  state = Array<number>(7).fill(16).reduce(adaptQuality, state);
  expect(state.quality).toBe('low');
  expect(adaptQuality(state, 16).quality).toBe('high');
  expect(parseQuality('unsupported')).toBe('auto');
  expect(parseQuality(null)).toBe('auto');
});
