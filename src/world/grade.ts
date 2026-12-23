import { ShaderChunk } from 'three';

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
