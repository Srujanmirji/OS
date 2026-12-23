import { ShaderChunk } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';

/**
 * One look for every tier: a filmic curve, then blue-hour shadows against warm
 * practicals. Three calls this from `CustomToneMapping`, so phones apply it as
 * each material is shaded and the desktop chain applies it once at the end.
 */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
  vec3 film = ACESFilmicToneMapping( color );
  float luma = dot( film, vec3( .2126, .7152, .0722 ) );
  film = mix( vec3( luma ), film, 1.08 ) * mix( .86, 1.02, smoothstep( 0., .16, luma ) );
  float shade = 1. - smoothstep( 0., .22, luma ), light = smoothstep( .18, .9, luma );
  film *= mix( vec3( 1. ), vec3( .93, .99, 1.12 ), shade );
  film *= mix( vec3( 1. ), vec3( 1.035, 1., .945 ), light );
  return saturate( film + vec3( .0004, .0007, .0016 ) * shade );
}`,
);

export { CustomToneMapping as Grade } from 'three';

/** The exposure a finished frame will be developed at, or 0 while materials draw straight to the screen. */
export const developing = { value: 0 };

/**
 * For signs and screens, whose colours are fixed. `toneMapped={false}` cannot reach the
 * curve once the whole frame is developed at the end, so this runs that curve backwards first.
 */
export function printExact(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.uDeveloping = developing;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float uDeveloping;
      vec3 undevelop( vec3 color ) {
        const mat3 toFilm = inverse( mat3( 1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602 ) );
        const mat3 toScene = inverse( mat3( .59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777 ) );
        vec3 y = clamp( toFilm * color, 0., .96 );
        vec3 a = 1. - .983729 * y, b = .0245786 - .4329510 * y, c = -.000090537 - .238081 * y;
        return max( toScene * ( ( -b + sqrt( b * b - 4. * a * c ) ) / ( 2. * a ) ) * .6 / uDeveloping, 0. );
      }`)
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      if ( uDeveloping > 0. ) gl_FragColor.rgb = undevelop( gl_FragColor.rgb );`);
}
