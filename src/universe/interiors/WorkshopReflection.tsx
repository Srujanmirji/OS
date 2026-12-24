import { useEffect, useMemo } from 'react';
import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Texture, Vector2, Vector3 } from 'three';
import type { RoomFiles, RoomManifest } from './shellFiles';

/** The sampler of a shader cannot be picked by a loop's index, so each board gets its own lines. */
const fragment = (count: number, rigs: number) => /* glsl */ `
  uniform sampler2D uBoard[ ${count} ]; uniform vec3 uAt[ ${count} ], uNormal[ ${count} ]; uniform vec2 uHalf[ ${count} ];
  uniform sampler2D uArm; uniform vec3 uRig[ ${rigs} ], uRigNormal[ ${rigs} ]; uniform vec2 uRigHalf;
  varying vec3 vAt, vEye;
  float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float fog( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f *= f * ( 3. - 2. * f );
    return mix( mix( hash( i ), hash( i + vec2( 1., 0. ) ), f.x ), mix( hash( i + vec2( 0., 1. ) ), hash( i + 1. ), f.x ), f.y );
  }
  // Two arcs of rubber, where a pallet truck turns in from the goods door.
  float tyres( vec2 at ) {
    float off = abs( abs( length( at - vec2( .2, 8.9 ) ) - 4.1 ) - .27 );
    float worn = smoothstep( .35, .8, fog( at * vec2( 2.3, 3.1 ) ) * .6 + fog( at * 14. ) * .4 );
    return smoothstep( .055, .02, off ) * worn * smoothstep( 3.9, 6.6, at.y ) * step( at.x, 0. );
  }
  // How much of a board gets past the displays in front of it, down to their feet.
  float clear( vec3 way, float far, float soft ) {
    float open = 1.;
    for ( int i = 0; i < ${rigs}; i ++ ) {
      float t = dot( uRig[ i ] - vAt, uRigNormal[ i ] ) / dot( way, uRigNormal[ i ] );
      vec3 hit = vAt + way * t - uRig[ i ];
      float aside = abs( dot( hit, vec3( uRigNormal[ i ].z, 0., - uRigNormal[ i ].x ) ) ), blur = .08 + soft * t;
      if ( t > 0. && t < far - .15 ) open *= 1. - smoothstep( uRigHalf.x + blur, uRigHalf.x - blur, aside ) * smoothstep( uRigHalf.y + blur, uRigHalf.y - blur, hit.y );
    }
    return open;
  }
  // Oil under the vice.
  float oil( vec2 at ) {
    vec2 from = at - vec2( 4.35, 5.55 ); from.y *= .7;
    float edge = length( from ) + ( fog( at * 5. ) - .5 ) * .34, drops = smoothstep( .80, .86, fog( at * 9. + 3. ) ) * smoothstep( 1.3, .5, length( from ) );
    return max( smoothstep( .34, .20, edge ), drops * .8 );
  }
  void main() {
    vec3 seen = normalize( vAt - vEye ), way = vec3( seen.x, - seen.y, seen.z );
    float rough = texture2D( uArm, vAt.xz / 4. ).g;
    vec3 light = vec3( 0. );
    ${Array.from({ length: count }, (_, i) => /* glsl */ `{
      float facing = dot( way, uNormal[ ${i} ] ), t = dot( uAt[ ${i} ] - vAt, uNormal[ ${i} ] ) / facing;
      if ( t > 0. && facing < 0. ) {
        vec3 hit = vAt + way * t - uAt[ ${i} ];
        vec2 at = vec2( dot( hit, vec3( uNormal[ ${i} ].z, 0., - uNormal[ ${i} ].x ) ), hit.y ) / uHalf[ ${i} ];
        // Rough concrete smears what it mirrors, more so the further away it stands, and mostly towards the viewer.
        float blur = .05 + t * .09 * rough;
        vec2 edge = smoothstep( 1. + blur / uHalf[ ${i} ], 1. - blur / uHalf[ ${i} ], abs( at ) );
        float shown = edge.x * edge.y;
        if ( shown > .01 ) shown *= clear( way, t, .07 * rough );
        if ( shown > .01 ) {
          float level = log2( 1. + blur * float( textureSize( uBoard[ ${i} ], 0 ).x ) / uHalf[ ${i} ].x * .7 );
          vec2 uv = at * .5 + .5, off = vec2( .22, .9 ) * blur / uHalf[ ${i} ];
          vec3 own = .25 * (
            textureLod( uBoard[ ${i} ], uv + off, level ).rgb + textureLod( uBoard[ ${i} ], uv - off, level ).rgb
            + textureLod( uBoard[ ${i} ], uv + off * vec2( 1., -1. ), level ).rgb + textureLod( uBoard[ ${i} ], uv - off * vec2( 1., -1. ), level ).rgb );
          // A white armchair would otherwise land on the floor as a puddle of milk.
          light += min( own, vec3( .13 ) ) * shown;
        }
      }
    }`).join('\n')}
    float fresnel = .06 + .94 * pow( 1. - clamp( - seen.y, 0., 1. ), 5. );
    float dirt = max( tyres( vAt.xz ) * .42, oil( vAt.xz ) * .55 );
    float sheen = mix( 3., .6, rough ) * ( 1. + oil( vAt.xz ) );
    gl_FragColor = vec4( light * fresnel * sheen, dirt );
    #include <colorspace_fragment>
  }`;

const VERTEX = /* glsl */ `
  varying vec3 vAt, vEye;
  void main() {
    // A plane geometry stands upright: lay it down just above the floor.
    vAt = vec3( position.x, .005, - position.y );
    vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1. ) ).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( vAt, 1. );
  }`;

/** The lit displays mirrored softly in the sealed floor, and the marks of work on it. The shell's own reflections are too small to show either. */
export function WorkshopReflection({ room, files, prints }: { room: RoomManifest; files: RoomFiles; prints: Record<string, Texture> }) {
  const material = useMemo(() => {
    const boards = Object.entries(room.prints).filter(([name]) => /(header|cover|phone)$/.test(name));
    const rigs = room.solids.filter(({ turn }) => turn);
    return new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, toneMapped: false, vertexShader: VERTEX,
      fragmentShader: fragment(boards.length, rigs.length),
      uniforms: {
        uBoard: { value: boards.map(([name]) => prints[name]!) },
        uAt: { value: boards.map(([, { position }]) => new Vector3(...position)) },
        uNormal: { value: boards.map(([, { yaw }]) => new Vector3(Math.sin(yaw), 0, Math.cos(yaw))) },
        uHalf: { value: boards.map(([, { width, height }]) => new Vector2(width / 2, height / 2)) },
        uRig: { value: rigs.map(({ position: [x, , z] }) => new Vector3(x, 0, z)) },
        uRigNormal: { value: rigs.map(({ turn = 0 }) => new Vector3(Math.sin(turn), 0, Math.cos(turn))) },
        uRigHalf: { value: new Vector2(rigs[0]!.half[0], rigs[0]!.half[1] * 2) },
        uArm: { value: files.maps['slab-arm'] ?? new Texture() },
      },
    });
  }, [files, prints, room]);
  useEffect(() => () => material.dispose(), [material]);
  const [width, , depth] = room.size;
  return <mesh material={material} renderOrder={1} frustumCulled={false}><planeGeometry args={[width, depth]} /></mesh>;
}
