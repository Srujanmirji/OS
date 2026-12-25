import { AURAS } from '../../relay/room';

/** The colours of light a visitor can wear. Each has a note of its own, and any of them sound well together. */
export const auras = [
  { name: 'Dusk blue', color: [0.42, 0.78, 1], css: '#8fd0ff', note: 440 },
  { name: 'Lamplight', color: [1, 0.66, 0.34], css: '#ffc48a', note: 493.88 },
  { name: 'Leaf green', color: [0.55, 1, 0.72], css: '#a4ffcb', note: 554.37 },
  { name: 'Rose', color: [1, 0.5, 0.62], css: '#ffa3b8', note: 659.26 },
  { name: 'Violet', color: [0.72, 0.58, 1], css: '#c4b0ff', note: 739.99 },
] as const;
if (auras.length !== AURAS) throw new Error('The relay and the site disagree about how many colours there are.');

const vec = (color: readonly number[]) => `vec3(${color.map((value) => value.toFixed(3)).join(', ')})`;
/**
 * `auraColor(index)` for shaders. All are pale enough to read as light. Low draws straight to the screen, where the
 * film curve would bleach a bright colour before it is blended, so there it starts out deeper.
 */
export const AURA_COLOR = /* glsl */ `
  vec3 auraOf(float index) {
    ${auras.slice(0, -1).map(({ color }, i) => `if (index < ${i + 0.5}) return ${vec(color)};`).join('\n    ')}
    return ${vec(auras.at(-1)!.color)};
  }
  vec3 auraColor(float index) {
    #ifdef TONE_MAPPING
      return pow(auraOf(index), vec3(2.8)) * .8;
    #else
      return auraOf(index);
    #endif
  }`;
