import { useEffect, useMemo } from 'react';
import { AdditiveBlending, ShaderMaterial, Texture, Vector2, Vector3 } from 'three';
import type { RoomFiles, RoomManifest } from './shellFiles';

/** The sampler of a shader cannot be picked by a loop's index, so each board gets its own lines. */
const fragment = (count: number) => /* glsl */ `
  uniform sampler2D uBoard[ ${count} ]; uniform vec3 uAt[ ${count} ], uNormal[ ${count} ]; uniform vec2 uHalf[ ${count} ];
  uniform sampler2D uArm;
  varying vec3 vAt, vEye;
  void main() {
    vec3 seen = normalize( vAt - vEye ), way = vec3( seen.x, - seen.y, seen.z );
    float rough = texture2D( uArm, vAt.xz / 4. ).g;
    float nearest = 1e3, cover = 0.; vec3 light = vec3( 0. );
    ${Array.from({ length: count }, (_, i) => /* glsl */ `{
      float facing = dot( way, uNormal[ ${i} ] ), t = dot( uAt[ ${i} ] - vAt, uNormal[ ${i} ] ) / facing;
      if ( t > 0. ) {
        vec3 hit = vAt + way * t - uAt[ ${i} ];
        vec2 at = vec2( dot( hit, vec3( uNormal[ ${i} ].z, 0., - uNormal[ ${i} ].x ) ), hit.y ) / uHalf[ ${i} ];
        // Rough concrete smears what it mirrors, more so the further away it stands.
        float blur = .03 + t * .05 * rough;
        vec2 edge = smoothstep( 1. + blur / uHalf[ ${i} ], 1. - blur / uHalf[ ${i} ], abs( at ) );
        float shown = edge.x * edge.y;
        if ( shown > .01 ) {
          float level = log2( 1. + blur * float( textureSize( uBoard[ ${i} ], 0 ).x ) / uHalf[ ${i} ].x * .7 );
          vec2 uv = at * .5 + .5, off = vec2( .22, .35 ) * blur / uHalf[ ${i} ];
          // The back of a display hides whatever stands behind it.
          vec3 own = facing > 0. ? vec3( 0. ) : .25 * (
            textureLod( uBoard[ ${i} ], uv + off, level ).rgb + textureLod( uBoard[ ${i} ], uv - off, level ).rgb
            + textureLod( uBoard[ ${i} ], uv + off * vec2( 1., -1. ), level ).rgb + textureLod( uBoard[ ${i} ], uv - off * vec2( 1., -1. ), level ).rgb );
          if ( t < nearest ) { light = mix( light, own, shown ); cover = shown; nearest = t; }
          else light += own * shown * ( 1. - cover );
        }
      }
    }`).join('\n')}
    float fresnel = .06 + .94 * pow( 1. - clamp( - seen.y, 0., 1. ), 5. );
    gl_FragColor = vec4( light * fresnel * mix( 4.2, .8, rough ), 1. );
    #include <colorspace_fragment>
  }`;

const VERTEX = /* glsl */ `
  varying vec3 vAt, vEye;
  void main() {
    vAt = position;
    vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1. ) ).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. );
  }`;

/** The lit displays mirrored softly in the sealed floor. The shell's own reflections are too small to show them. */
export function WorkshopReflection({ room, files, prints }: { room: RoomManifest; files: RoomFiles; prints: Record<string, Texture> }) {
  const material = useMemo(() => {
    const boards = Object.entries(room.prints).filter(([name]) => /(header|cover|phone)$/.test(name));
    return new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false, vertexShader: VERTEX,
      fragmentShader: fragment(boards.length),
      uniforms: {
        uBoard: { value: boards.map(([name]) => prints[name]!) },
        uAt: { value: boards.map(([, { position }]) => new Vector3(...position)) },
        uNormal: { value: boards.map(([, { yaw }]) => new Vector3(Math.sin(yaw), 0, Math.cos(yaw))) },
        uHalf: { value: boards.map(([, { width, height }]) => new Vector2(width / 2, height / 2)) },
        uArm: { value: files.maps['slab-arm'] ?? new Texture() },
      },
    });
  }, [files, prints, room]);
  useEffect(() => () => material.dispose(), [material]);
  const [width, , depth] = room.size;
  const floor = useMemo(() => new Float32Array([[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]].flatMap(([x = 0, z = 0]) => [x * width / 2, 0.005, z * depth / 2])), [depth, width]);
  return (
    <mesh material={material} renderOrder={1}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[floor, 3]} /></bufferGeometry>
    </mesh>
  );
}
