import {
  Color, DoubleSide, LinearFilter, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, RepeatWrapping, ShaderChunk, Vector2,
} from 'three';
import type { Material, Texture, WebGLProgramParametersWithUniforms } from 'three';
import type { Finish, RoomFiles } from './shellFiles';

/** How a finish is drawn: with reflections and relief, with reflections only, or as cheaply as possible. */
export type Tier = 'high' | 'low' | 'plain';

const swap = (source: string, from: string, to: string) => {
  if (!source.includes(from)) throw new Error(`Three.js changed the shader line "${from}".`);
  return source.replace(from, to);
};

/**
 * Real-time lights are for the visitor. The room already wears their light, so here they only add their
 * highlight, and the visitor's shadow takes back what the key light had given.
 */
const DIRECT = `
  float roomOpen; vec3 roomBlocked = vec3( 0. );
  ${swap(
    ShaderChunk.lights_fragment_begin,
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ]',
    'roomOpen = ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ]',
  ).replace(/(roomOpen = [^;]*;)/, `$1
		roomBlocked += directLight.color * saturate( dot( nonPerturbedNormal, directLight.direction ) ) * ( 1. - roomOpen );
		directLight.color *= roomOpen;`)}
  reflectedLight.directDiffuse = vec3( 0. );`;

/**
 * The lightmap holds t = sqrt(B / (B + 1)), where B is what a white wall would send back (see rooms-v2/STYLE.md).
 * Three wants irradiance, which is pi * B. The reflection probe would light the room a second time, so only its
 * mirror image is kept, dimmed where the lightmap is darker than the middle of the room.
 */
const INDIRECT = swap(swap(
  ShaderChunk.lights_fragment_maps,
  'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;',
  `vec3 roomCode = lightMapTexel.rgb * lightMapTexel.rgb;
		vec3 lightMapIrradiance = PI * roomCode / max( 1. - roomCode, .02 );
		lightMapIrradiance -= min( roomBlocked, lightMapIrradiance * .82 );
		#ifdef USE_NORMALMAP
			// Most lamps hang overhead, so relief is shaded as if from the middle of the ceiling.
			vec3 roomLamp = normalize( ( viewMatrix * vec4( uLamp, 1. ) ).xyz + vViewPosition );
			lightMapIrradiance *= clamp( 1. + dot( normal - nonPerturbedNormal, roomLamp ) * 1.3, .35, 1.7 );
		#endif`,
), 'iblIrradiance += getIBLIrradiance( geometryNormal );', '') + /* glsl */ `
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && defined( USE_LIGHTMAP )
    float roomShare = dot( lightMapIrradiance, vec3( 1. ) ) / max( dot( getIBLIrradiance( nonPerturbedNormal ), vec3( 1. ) ), .01 );
    radiance *= mix( 1., clamp( roomShare, .05, 2. ), smoothstep( .05, .45, material.roughness ) );
  #endif`;

/** The middle of the ceiling in world space, shared by every material of a room. */
export type Lamp = { value: { x: number; y: number; z: number } };

function wearLight(material: Material, lamp: Lamp) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uLamp = lamp;
    shader.fragmentShader = swap(swap(swap(
      shader.fragmentShader, '#include <common>', '#include <common>\nuniform vec3 uLamp;',
    ), '#include <lights_fragment_begin>', DIRECT), '#include <lights_fragment_maps>', INDIRECT);
  };
  material.customProgramCacheKey = () => 'room shell';
}

function repeat(texture: Texture | null, anisotropy: number) {
  if (!texture || texture.wrapS === RepeatWrapping) return texture;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

/** Texels near a chart's edge must not blend with the next chart, so the lightmap has no mipmaps. */
export function prepareLight(light: Texture) {
  light.channel = 1;
  light.generateMipmaps = false;
  light.minFilter = LinearFilter;
  light.needsUpdate = true;
}

/** One finish as a Three.js material. `picture` replaces its map on a board the game paints. */
export function makeMaterial(name: string, finish: Finish, files: RoomFiles, tier: Tier, anisotropy: number, lamp: Lamp, picture?: Texture) {
  const pick = (map?: string) => repeat((map && files.maps[map]) || null, anisotropy);
  const base = {
    name, color: finish.color, map: picture ?? pick(finish.map), vertexColors: !picture, ...(finish.doubleSided && { side: DoubleSide }),
  };
  if (finish.glow !== undefined) {
    const material = new MeshBasicMaterial({ ...base, toneMapped: !finish.exact });
    material.color = new Color(finish.color).multiplyScalar(finish.glow);
    return material;
  }
  if (finish.opacity !== undefined) {
    return new MeshStandardMaterial({ ...base, roughness: 0.05, transparent: true, opacity: finish.opacity, depthWrite: false });
  }
  const lit = { ...base, lightMap: files.light };
  if (tier === 'plain') {
    const material = new MeshLambertMaterial(lit);
    wearLight(material, lamp);
    return material;
  }
  const arm = tier === 'high' ? pick(finish.armMap) : null;
  const material = new MeshStandardMaterial({
    ...lit, roughness: finish.roughness ?? 1, metalness: finish.metalness ?? 0, roughnessMap: arm, aoMap: arm,
    normalMap: tier === 'high' ? pick(finish.normalMap) : null,
    normalScale: new Vector2(1, 1).multiplyScalar(finish.normalScale ?? 1),
  });
  wearLight(material, lamp);
  return material;
}
