import { createContext } from 'react';
import { ShaderChunk, Vector3 } from 'three';
import type { Material, WebGLProgramParametersWithUniforms } from 'three';
import type { Climate } from '../climate';
import { DUSK } from '../climate';
import type { Point } from '../../world/room';
import { WINDOWS } from './windows';
import type { Pane } from './windows';

/**
 * The rooms are baked at blue hour. This is what the hour outside adds to them or takes away: another sky behind
 * the windows, and the daylight they let in. At `DUSK` all of it is nought, and a room is exactly as it was baked.
 */
export type Daylight = {
  /** 0 from blue hour to dawn, 1 in full day. */
  day: number;
  /** 0 until blue hour, 1 in the dead of night. */
  night: number;
  /** The sky over the roofs, and higher up. */
  low: Point; high: Point;
};

/** Slots of `Climate.sky`, by the order in climate.ts. */
const SLOT = { rimWest: 0, rimEast: 1, glow: 2, low: 4, middle: 5, weather: 13, grey: 19 };
const slot = ({ sky }: Climate, index: number) => Array.from(sky.subarray(index * 3, index * 3 + 3));
const blend = (a: number[], b: number[], share: number) => a.map((value, i) => value + (b[i]! - value) * share) as Point;
const duskSky = slot(DUSK, SLOT.low)[2]!;
const darkest = 0.35;

export function daylightOf(climate: Climate): Daylight {
  const overcast = slot(climate, SLOT.weather)[1]!;
  const grey = slot(climate, SLOT.grey);
  const rim = blend(slot(climate, SLOT.rimWest), slot(climate, SLOT.rimEast), 0.5);
  const glow = slot(climate, SLOT.glow);
  return {
    day: 1 - climate.lamps,
    night: Math.min(1, Math.max(0, 1 - slot(climate, SLOT.low)[2]! / duskSky) / (1 - darkest)),
    low: rim.map((value, i) => value + glow[i]! * 0.3) as Point,
    high: blend(blend(slot(climate, SLOT.low), slot(climate, SLOT.middle), 0.35), grey, overcast * 0.9),
  };
}

export const AT_DUSK = daylightOf(DUSK);
/** Set around a room by its canvas. */
export const DaylightContext = createContext<Daylight>(AT_DUSK);

/** Room for the most windows any room has. */
const MOST = 4;

/** Puts the corners back where they are in the room, before it is placed in the world. */
export function resetPanes(id: string, { uPaneFrom, uPaneTo }: Pick<DaylightUniforms, 'uPaneFrom' | 'uPaneTo'>) {
  (WINDOWS[id] ?? []).slice(0, MOST).forEach(({ from, to }, i) => {
    uPaneFrom.value[i]!.set(...from);
    uPaneTo.value[i]!.set(...to);
  });
}

/** One room's uniforms, shared by its materials. The corners are placed with the room. */
export function makeDaylight(id: string) {
  const list = WINDOWS[id] ?? [];
  const fill = (point: (item: Pane) => Point) => Array.from({ length: MOST }, (_, i) => new Vector3(...(list[i] ? point(list[i]) : [0, 0, 0] as const)));
  return {
    uDay: { value: 0 }, uNight: { value: 0 }, uSkyLow: { value: new Vector3() }, uSkyHigh: { value: new Vector3() },
    uPaneFrom: { value: fill(({ from }) => from) }, uPaneTo: { value: fill(({ to }) => to) },
    uPaneIn: { value: fill(({ inward, open }) => inward.map((value) => value * open) as Point) },
  };
}
export type DaylightUniforms = ReturnType<typeof makeDaylight>;

export function setDaylight({ uDay, uNight, uSkyLow, uSkyHigh }: DaylightUniforms, { day, night, low, high }: Daylight) {
  uDay.value = day;
  uNight.value = night;
  uSkyLow.value.set(...low);
  uSkyHigh.value.set(...high);
}

export const DAYLIGHT_UNIFORMS = /* glsl */ `
  uniform float uDay; uniform float uNight; uniform vec3 uSkyLow; uniform vec3 uSkyHigh;
  uniform vec3 uPaneFrom[ ${MOST} ]; uniform vec3 uPaneTo[ ${MOST} ]; uniform vec3 uPaneIn[ ${MOST} ];
  /** Light from the sky on a surface at \`at\` facing \`facing\`: straight from each window, and once round the walls. */
  vec3 daylightAt( vec3 at, vec3 facing ) {
    vec3 sky = ( uSkyLow + uSkyHigh ) * .5;
    // Sunlit walls and streets outside send in light too, and it is whiter than the sky.
    sky = mix( sky, vec3( dot( sky, vec3( .333 ) ) ) * vec3( 1.04, 1., .95 ), .55 );
    float direct = 0., entering = 0.;
    for ( int i = 0; i < ${MOST}; i ++ ) {
      vec3 span = abs( uPaneTo[ i ] - uPaneFrom[ i ] );
      float open = length( uPaneIn[ i ] );
      if ( open < .01 ) continue;
      float size = ( span.x * span.y + span.y * span.z + span.z * span.x ) * open;
      vec3 centre = ( uPaneFrom[ i ] + uPaneTo[ i ] ) * .5;
      // A long window is mostly the part beside you.
      vec3 way = mix( centre, clamp( at, min( uPaneFrom[ i ], uPaneTo[ i ] ), max( uPaneFrom[ i ], uPaneTo[ i ] ) ), .5 ) - at;
      float far = dot( way, way );
      way /= sqrt( far + .0001 );
      // A window is wide, so its light still reaches a surface that is turned a little away.
      float turned = saturate( ( dot( facing, way ) + .25 ) / 1.25 );
      direct += size * turned * saturate( - dot( way, uPaneIn[ i ] / open ) ) / ( PI * far + size );
      entering += size;
    }
    return sky * ( direct * 4.6 + entering / ( entering + 40. ) * 1.7 );
  }`;

/** Goes where the baked light has just been read into `lightMapIrradiance`, with `facing` as the wall's own normal. */
export const DAYLIGHT = /* glsl */ `
  if ( uDay > 0. ) {
    vec3 dayAt = cameraPosition + ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz;
    vec3 dayFacing = ( vec4( nonPerturbedNormal, 0. ) * viewMatrix ).xyz;
    // The bake knows which corners are closed in. Where hardly any lamplight reaches, neither does the day.
    float dayOpen = smoothstep( 0., .5, dot( lightMapIrradiance, vec3( .333 ) ) );
    // Eyes used to the window see less of the lamps.
    lightMapIrradiance = lightMapIrradiance * ( 1. - .3 * uDay ) + PI * daylightAt( dayAt, dayFacing ) * dayOpen * uDay;
  }`;

/** Gives a painted view the hour's sky. Its alpha says where the city begins (art/source/blender/rooms-v2/skies.py). */
export function wearSky(material: Material, uniforms: DaylightUniforms, isExact: boolean) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDay; uniform float uNight; uniform vec3 uSkyLow; uniform vec3 uSkyHigh;')
      .replace('#include <opaque_fragment>', /* glsl */ `
        if ( uDay > 0. ) {
          vec4 view = texture2D( map, vMapUv );
          vec3 sky = mix( uSkyLow, uSkyHigh, smoothstep( .62, 1., vMapUv.y ) );
          // What dusk left of each wall and roof is enough to tell them apart by day. Lit windows turn into plain ones.
          float seen = min( pow( dot( view.rgb, vec3( .3, .5, .2 ) ), .42 ), .56 );
          vec3 sun = uSkyLow + uSkyHigh;
          sun = mix( sun, vec3( dot( sun, vec3( .333 ) ) ) * vec3( 1.07, 1., .9 ), .8 );
          vec3 hue = view.rgb / max( dot( view.rgb, vec3( .333 ) ), .004 );
          vec3 city = mix( vec3( 1. ), clamp( hue, .4, 1.7 ), .25 ) * ( .05 + seen * .62 ) * sun;
          // Streets and roofs close by are clear. The skyline fades into the air.
          city = mix( city, uSkyLow, .3 * smoothstep( .38, .66, vMapUv.y ) );
          vec3 daily = mix( sky, city, smoothstep( .1, .9, view.a ) ) * ${isExact ? '1.' : '1.15'};
          outgoingLight = mix( outgoingLight, daily, smoothstep( 0., .55, uDay ) );
        }
        outgoingLight *= 1. - uNight * mix( .62, .3, smoothstep( .1, .9, texture2D( map, vMapUv ).a ) );
        ${ShaderChunk.opaque_fragment}`);
  };
  material.customProgramCacheKey = () => `room view ${isExact}`;
}
