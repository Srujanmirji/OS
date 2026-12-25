import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ShaderChunk, ShaderLib, Vector4 } from 'three';
import type { Texture } from 'three';
import { DUSK, SKY_SLOTS } from './climate';
import type { Climate } from './climate';

/** Compiled shaders outlive a plaza visit, so they keep these holders and each visit fills them. */
export const air = {
  noise: { value: null as Texture | null },
  time: { value: 0 },
  /** The colours and amounts of the current climate, slot by slot as `build` lists them in climate.ts. */
  sky: { value: DUSK.sky.slice() },
  /** Brightness of everything lit by electricity outdoors, 0 to 1. */
  lamps: { value: DUSK.lamps },
  /** Extra light of each of the four lamps while the plaza answers a chime, day or night. */
  wave: { value: new Vector4() },
};
// Three copies a material's numbers and vectors but shares a typed array, so filling this one reaches every material.
for (const { uniforms } of Object.values(ShaderLib)) uniforms.uSky = air.sky;

export function fillAir({ sky, lamps }: Climate) {
  air.sky.value.set(sky);
  air.lamps.value = lamps;
}

const SIZE = 256;

/** Four unrelated channels of tileable cloud noise, so one lookup replaces a page of shader hashing. */
export function makeNoise() {
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  let seed = 1337;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let channel = 0; channel < 4; channel += 1) {
    const sum = new Float32Array(SIZE * SIZE);
    for (let cells = channel === 3 ? 32 : 8, weight = 0.5; cells <= 128; cells *= 2, weight *= 0.5) {
      const lattice = Float32Array.from({ length: cells * cells }, random);
      const step = SIZE / cells;
      for (let y = 0; y < SIZE; y += 1) {
        const row = Math.floor(y / step);
        const v = y / step - row;
        const sv = v * v * (3 - 2 * v);
        const below = ((row + 1) % cells) * cells;
        for (let x = 0; x < SIZE; x += 1) {
          const column = Math.floor(x / step);
          const u = x / step - column;
          const su = u * u * (3 - 2 * u);
          const next = (column + 1) % cells;
          const a = lattice[row * cells + column] ?? 0, b = lattice[row * cells + next] ?? 0;
          const c = lattice[below + column] ?? 0, d = lattice[below + next] ?? 0;
          const top = a + (b - a) * su;
          sum[y * SIZE + x] = (sum[y * SIZE + x] ?? 0) + weight * (top + (c + (d - c) * su - top) * sv);
        }
      }
    }
    const low = sum.reduce((least, value) => Math.min(least, value), Infinity);
    const high = sum.reduce((most, value) => Math.max(most, value), 0);
    sum.forEach((value, i) => { pixels[i * 4 + channel] = 255 * (value - low) / (high - low); });
  }
  const texture = new DataTexture(pixels, SIZE, SIZE);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Colour of the air just above the ground. The sky starts from it and the haze fades to it, so they meet unseen. */
export const HORIZON = /* glsl */ `
  #ifndef DUSK_HORIZON
  #define DUSK_HORIZON
  uniform vec3 uSky[${SKY_SLOTS}];
  vec3 duskHorizon(vec3 direction) {
    float toward = max(dot(normalize(direction.xz + 1e-5), normalize(uSky[12].xz)), 0.);
    return mix(uSky[0], uSky[1], .5 + .5 * direction.x)
      + uSky[2] * pow(toward, 6.) + uSky[3] * toward;
  }
  #endif`;

/** Three bands of sky over a warm rim, two drifting cloud decks lit from beneath, a grey lid when it is overcast, the sun, stars and the city's glow. */
export const SKY = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime;
  ${HORIZON}
  float starHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.7))) * 43758.5); }
  vec3 duskSky(vec3 view) {
    float height = max(view.y, 0.);
    vec3 rim = duskHorizon(view);
    float toward = max(dot(view, uSky[12]), 0.);
    vec3 color = mix(rim, uSky[4], smoothstep(0., .22, height));
    color = mix(color, uSky[5], smoothstep(.14, .48, height));
    color = mix(color, uSky[6], smoothstep(.4, 1., height));
    color += uSky[7] * (pow(toward, 9.) * .34 + pow(toward, 60.) * .4) * (1. - smoothstep(0., .30, height));
    vec3 grid = view * 118., cell = floor(grid);
    float star = step(.9955, starHash(cell)) * smoothstep(.17, .03, length(fract(grid) - .5)) * smoothstep(.16, .5, height);
    float hush = 1.;
    float cover = uSky[13].x, lid = uSky[13].y;
    #ifdef CLOUDS
    if (view.y > .015) {
      vec2 deck = view.xz / (height + .16);
      vec4 high = texture2D(uNoise, deck * vec2(.075, .11) + uTime * .0007);
      vec4 fine = texture2D(uNoise, deck * vec2(.21, .34) - uTime * .0011);
      float low = texture2D(uNoise, deck * vec2(.045, .10) + vec2(uTime * .0013, .37)).b;
      float wisps = smoothstep(.46 - cover, .92 - cover, high.r * .66 + fine.g * .42) * smoothstep(.02, .16, height);
      float bank = smoothstep(.50 - cover, .80 - cover, low * .74 + fine.r * .30) * smoothstep(.015, .09, height) * (1. - smoothstep(.34, .8, height));
      float lit = pow(toward, 2.) * (1. - smoothstep(.05, .62, height));
      vec3 underside = mix(uSky[9], uSky[10], lit) * (.55 + .75 * fine.g);
      color = mix(color, mix(color * 1.25 + vec3(.012, .012, .026), underside, .35 + .5 * lit), wisps * .62);
      color = mix(color, mix(uSky[11], underside, .18 + .72 * lit * smoothstep(.72, .5, low)), bank * .74);
      hush = (1. - wisps) * (1. - bank);
      color = mix(color, uSky[19] * (.72 + .56 * mix(low, fine.r, .35)), lid * smoothstep(.0, .12, height));
    }
    #else
    color = mix(color, uSky[19], lid);
    #endif
    hush *= 1. - lid;
    // The sun itself, with a little glare around it.
    float sunward = max(dot(view, uSky[14]), 0.);
    color += uSky[15] * hush * (smoothstep(.99925, .9996, sunward) + pow(sunward, 420.) * .10 + pow(sunward, 40.) * .012);
    color += uSky[8] * exp(-height * 15.);
    return color + star * hush * uSky[13].z * (.35 + starHash(cell + 2.)) * vec3(.8, .88, 1.);
  }`;

/**
 * Exponential fog here thins with height and takes the horizon's colour, so towers
 * rise out of the haze instead of fading evenly. Linear fog is left as Three has it.
 */
const HAZE_HEIGHT = 8;
ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRay;
#endif`;
ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogRay = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif`;
ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  varying vec3 vFogRay;
  #ifdef FOG_EXP2
    ${HORIZON}
  #endif
#endif
${ShaderChunk.fog_pars_fragment}`;
ShaderChunk.fog_fragment = `
#if defined( USE_FOG ) && defined( FOG_EXP2 )
  float hazeReach = length( vFogRay );
  float hazeSlope = vFogRay.y / ${HAZE_HEIGHT.toFixed(1)};
  float hazePath = abs( hazeSlope ) < .001 ? 1. : ( 1. - exp( - hazeSlope ) ) / hazeSlope;
  float haze = fogDensity * hazeReach * exp( - max( cameraPosition.y, 0. ) / ${HAZE_HEIGHT.toFixed(1)} ) * hazePath;
  float fogFactor = 1. - exp( - haze * smoothstep( 6., 40., hazeReach ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, duskHorizon( vFogRay / hazeReach ) * fogColor, clamp( fogFactor, 0., 1. ) );
#else
  ${ShaderChunk.fog_fragment}
#endif`;
