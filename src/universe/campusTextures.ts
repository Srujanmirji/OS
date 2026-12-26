import {
  AdditiveBlending, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace,
} from 'three';
import type { Material, Mesh, Object3D, Texture, WebGLProgramParametersWithUniforms } from 'three';
import table from '../../art/source/blender/campus-v2/materials.json';
import { air } from './atmosphere';
import { makeHeightAt } from './ground';
import { paintInstitute } from './laterite';
import { STILL_CASTER, still } from './shadowLayers';
import { baked, pooledShader, wetShader, wetStone } from './campusMaterials';

/** One finish from the table that the Blender kit also reads. */
type Finish = {
  color: string;
  roughness: number;
  metalness: number;
  map?: string;
  normalMap?: string;
  /** Red is occlusion, green is roughness. */
  armMap?: string;
  emissive?: string;
  emissiveMap?: string;
  emissiveIntensity?: number;
  /** Replaces the values above on Low, which has no reflections, no shadows and a smaller download. */
  low?: Partial<Omit<Finish, 'low'>>;
  ground?: boolean;
  unlit?: boolean;
  additive?: boolean;
  intensity?: number;
  doubleSided?: boolean;
  alphaTest?: number;
  opacity?: number;
  fresnelOpacity?: number;
};
type Shader = WebGLProgramParametersWithUniforms;
export type CampusMaps = Readonly<Record<string, Texture>>;

const finishesFor = (high: boolean) => Object.entries(table.materials as Record<string, Finish>)
  .map(([name, finish]) => [name, high ? finish : { ...finish, ...finish.low }] as const);
// The site allows no data: images, so even the smallest map must stay a file.
const files = import.meta.glob<string>('../../art/exports/universe/textures/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

/** Relief and roughness maps only pay off beside reflections, so Low never downloads them. */
function mapNames(finish: Finish, high: boolean) {
  const { map, emissiveMap, normalMap, armMap } = finish;
  return (high ? [map, emissiveMap, normalMap, armMap] : [map, emissiveMap]).filter((name) => name !== undefined);
}

function namesFor(high: boolean) {
  return [...new Set(finishesFor(high).flatMap(([, finish]) => mapNames(finish, high)))];
}

export function campusMapUrls(high: boolean) {
  return namesFor(high).map((name) => {
    const url = files[`../../art/exports/universe/textures/${name}.webp`];
    if (!url) throw new Error(`The campus has no ${name} texture.`);
    return url;
  });
}

/** Seconds of wind. The caller stops the clock for reduced motion. */
export const breeze = { value: 0 };

/** Leaf cards carry their sway (0 to 3) and gust phase (0 to 7) as whole steps in the UVs, which the repeat hides. */
function leafShader(shader: Shader) {
  shader.uniforms.uBreeze = breeze;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uBreeze;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      float sway = floor(uv.x + .001), phase = floor(uv.y + .001);
      vec3 root = (modelMatrix * vec4(position, 1.)).xyz;
      float gust = sin(uBreeze * .9 + phase * .7 + dot(root.xz, vec2(.33, .21))) + .5 * sin(uBreeze * 2.6 + phase * 2.1 + root.y);
      // Quantised vertices live in a unit box, so metres are divided by the mesh's scale.
      transformed += vec3(1., .3, .55) * gust * sway * .022 / length(modelMatrix[0].xyz);`);
  // The normals fan out from each crown, so it lights as one volume. Flipping them on back faces would break it into patches.
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
    // Those normals often point away from the camera, where a glossy term would flash whole cards orange or blue.
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular = vec3(0.);\nreflectedLight.indirectSpecular = vec3(0.);');
}

/** Panes turn to mirrors at a glancing angle, as real glazing does. */
function glassShader({ opacity = 1, fresnelOpacity = 1 }: Finish) {
  return (shader: Shader) => {
    shader.uniforms.uPane = { value: [opacity, fresnelOpacity] };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uPane;')
      .replace('#include <opaque_fragment>', `
        diffuseColor.a = mix(uPane.x, uPane.y, pow(1. - abs(dot(normal, normalize(vViewPosition))), 4.));
        #include <opaque_fragment>`);
  };
}

function makeMaterial(name: string, finish: Finish, maps: CampusMaps, high: boolean): Material {
  const pick = (map?: string) => (map && maps[map]) || null;
  const shared = {
    name, color: finish.color, map: pick(finish.map), vertexColors: true, alphaTest: finish.alphaTest ?? 0,
    ...(finish.doubleSided && { side: DoubleSide }),
  };
  if (finish.unlit) {
    const material = new MeshBasicMaterial({
      ...shared, ...(finish.additive && { transparent: true, blending: AdditiveBlending, depthWrite: false }),
    });
    material.color.multiplyScalar(finish.intensity ?? 1);
    return material;
  }
  const arm = pick(finish.armMap);
  const material = new MeshStandardMaterial({
    ...shared,
    normalMap: pick(finish.normalMap), roughnessMap: arm, aoMap: arm,
    roughness: finish.roughness, metalness: finish.metalness,
    ...(finish.emissive && { emissive: finish.emissive, emissiveMap: pick(finish.emissiveMap), emissiveIntensity: finish.emissiveIntensity ?? 1 }),
    ...(finish.opacity && { transparent: true, opacity: finish.opacity, depthWrite: false }),
  });
  if (isWet(name)) material.onBeforeCompile = wetShader;
  else if (name === 'Foliage') {
    material.onBeforeCompile = (shader) => {
      leafShader(shader);
      if (!high) pooledShader(shader);
    };
    material.customProgramCacheKey = () => `foliage ${high}`;
  }
  else if (finish.fresnelOpacity) material.onBeforeCompile = glassShader(finish);
  else if (!high && !finish.emissive) material.onBeforeCompile = pooledShader;
  return material;
}

type Lit = { material: Material; level: number; /** Light left by day. Rooms and shops are still open. */ byDay: number; /** Paint for walls whose picture already holds the dusk. */ wall?: string };
const lit = new Set<Lit>();

/** The skyline was painted for dusk, so by day its walls need this much more. */
const CITY_BY_DAY = 2.6;

function lightOf(name: string, { color, unlit, intensity = 1, emissiveIntensity = 1, emissive }: Finish): Omit<Lit, 'material'> | null {
  if (unlit) return { level: intensity, byDay: name === 'Rooms' ? 0.6 : 0 };
  // Leaves and grass glow a little to stand in for light passing through them, which daylight only adds to.
  if (!emissive || name === 'Foliage' || name === 'Lawn') return null;
  return { level: emissiveIntensity, byDay: name === 'Distant city' ? 0.12 : 0.06, ...(name === 'Distant city' && { wall: color }) };
}

/** Turns the campus and city lights to the brightness in `air.lamps`. */
export function setCampusLights() {
  for (const { material, level, byDay, wall } of lit) {
    const now = level * (byDay + (1 - byDay) * air.lamps.value);
    if (material instanceof MeshBasicMaterial) material.color.set('#ffffff').multiplyScalar(now);
    else if (material instanceof MeshStandardMaterial) {
      material.emissiveIntensity = now;
      if (wall) material.color.set(wall).multiplyScalar(CITY_BY_DAY + (1 - CITY_BY_DAY) * air.lamps.value);
    }
  }
}

const isWet = (name: string) => /^(Asphalt|Paving|Light paving)$/.test(name);
/** Light sources, panes and things too far off for the shadow map. */
const castsNoShadow = (name: string, finish: Finish) => finish.ground || finish.unlit || /glass|light|Distant/i.test(name);

/**
 * Dresses the cached campus for one visit at one quality, and returns a function that frees its GPU memory.
 * The scene and images stay cached, so the next visit uploads them again without a download.
 */
export function applyFinishes(scene: Object3D, loaded: readonly Texture[], high: boolean, anisotropy: number) {
  baked.value = high ? 0 : 1;
  const finishes = finishesFor(high);
  const colors = new Set(finishes.flatMap(([, { map, emissiveMap }]) => [map, emissiveMap]));
  const maps: CampusMaps = Object.fromEntries(namesFor(high).map((name, index) => [name, loaded[index]!]));
  for (const [name, texture] of Object.entries(maps)) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = Math.min(high ? 8 : 4, anisotropy);
    if (colors.has(name)) texture.colorSpace = SRGBColorSpace;
    texture.needsUpdate = true;
  }
  const materials = new Map(finishes.map(([name, finish]) => [name, { finish, material: makeMaterial(name, finish, maps, high) }]));
  const lights = [...materials].flatMap(([name, { finish, material }]) => {
    const light = lightOf(name, finish);
    return light ? [{ material, ...light }] : [];
  });
  lights.forEach((light) => lit.add(light));
  setCampusLights();
  const meshes: Mesh[] = [];
  const ground: Mesh[] = [];
  scene.traverse((object) => {
    if (object.name === 'HighOnly') object.visible = high;
    if (object.name === 'LowOnly') object.visible = !high;
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const { name } = mesh.material as Material;
    const entry = materials.get(name);
    if (!entry) throw new Error(`The campus table has no finish called ${name}.`);
    paintInstitute(mesh);
    mesh.material = entry.material;
    mesh.receiveShadow = !entry.finish.unlit;
    mesh.castShadow = !castsNoShadow(name, entry.finish);
    mesh.layers.enable(STILL_CASTER);
    meshes.push(mesh);
    if (entry.finish.ground) ground.push(mesh);
  });
  // The mirror pass hides these: they would block its view, and wet ones would sample it while it draws.
  wetStone.ground = ground;
  wetStone.tiers = { high: scene.getObjectByName('HighOnly') ?? null, low: scene.getObjectByName('LowOnly') ?? null };
  wetStone.heightAt = makeHeightAt(ground.filter(({ parent }) => parent?.visible !== false));
  still.version += 1;
  return () => {
    lights.forEach((light) => lit.delete(light));
    for (const { material } of materials.values()) material.dispose();
    for (const { geometry } of meshes) geometry.dispose();
    for (const texture of Object.values(maps)) texture.dispose();
  };
}
