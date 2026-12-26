import { DoubleSide, FrontSide, MeshBasicMaterial, MeshStandardMaterial, SRGBColorSpace } from 'three';
import type { Texture } from 'three';
import { HORIZON } from './atmosphere';
import { pooledShader } from './campusMaterials';
import { BULB, KETTLE } from './street';

const vec = (point: readonly number[]) => `vec3(${point.map((value) => value.toFixed(3)).join()})`;

/** What a shiny thing sees on Low, which has no reflection probe: sky, facades, ground and the nearest lamp. */
const SKY_SEEN = /* glsl */ `
  ${HORIZON}
  vec3 streetSky(vec3 p, vec3 ray, float rough) {
    vec3 color = mix(duskHorizon(ray), mix(uSky[4], uSky[6], smoothstep(.2, .9, ray.y)), smoothstep(0., .3, ray.y));
    color = mix(color, uSky[19] * .9, uSky[13].y * smoothstep(0., .12, ray.y));
    float soft = .04 + rough * .5;
    color = mix(color, uSky[18], smoothstep(.45 + soft, .30 - soft, ray.y));
    color = mix(color, uSky[18] * .55, smoothstep(soft, -soft, ray.y));
    vec3 q = vec3(abs(p.x), p.y, abs(p.z)), r = vec3(p.x < 0. ? -ray.x : ray.x, ray.y, p.z < 0. ? -ray.z : ray.z);
    vec3 gap = vec3(5.6, 3.4, 5.6) - q; float reach = length(gap), k = 2. / pow(max(rough, .12), 4.);
    color += uLamps * vec3(1., .6, .28) * 60. * exp((dot(r, gap / reach) - 1.) * min(k, 900.)) * mix(1., .04, smoothstep(.12, .6, rough)) / (1. + reach * .4);
    return color;
  }`;

/**
 * One baked surface for a whole prop. A new light would rebuild every shader, so the bulb and the stove are worked out here.
 * `maps` is [colour, openness-roughness-metal, normal] on High and [colour] on Low.
 */
export function makeStreetMaterial([map, arm, normalMap]: readonly Texture[], high: boolean, anisotropy: number, isPerson = false) {
  map!.colorSpace = SRGBColorSpace;
  for (const texture of [map, arm, normalMap]) if (texture) { texture.anisotropy = Math.min(high ? 8 : 4, anisotropy); texture.needsUpdate = true; }
  const material = new MeshStandardMaterial({ map: map!, ...(arm ? { normalMap: normalMap!, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: 1 } : { roughness: isPerson ? 0.75 : 0.45 }), side: isPerson ? DoubleSide : FrontSide });
  material.onBeforeCompile = (shader) => {
    pooledShader(shader);
    // The bones move him, so his place and facing are known only after them.
    shader.vertexShader = shader.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
      #ifdef USE_SKINNING
        vWorld = (modelMatrix * vec4(transformed, 1.)).xyz; vFace = mat3(modelMatrix) * objectNormal;
      #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${SKY_SEEN}\nvoid main() {`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        vec3 toBulb = ${vec(BULB)} - vWorld;
        float bulbFacing = max(0., dot(normal, normalize((viewMatrix * vec4(toBulb, 0.)).xyz)) * .8 + .2), bulbGap = dot(toBulb, toBulb), open = 1.;
        #ifdef USE_AOMAP
          open = texture2D(aoMap, vAoMapUv).r;
        #endif
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .3) * uLamps * (bulbGap < .0025 ? 4. : open * (2.2 * bulbFacing / (1. + bulbGap * 2.) + ${high ? '.3 * (.6 + .4 * normal.y)' : '0.'}));
        // The gas flame is the only blue thing under the pan.
        if (distance(vWorld, ${vec([KETTLE[0], 1.13, KETTLE[2]])}) < .1) totalEmissiveRadiance += diffuseColor.rgb * 3. * smoothstep(.1, .3, diffuseColor.b - diffuseColor.r);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #ifndef USE_ENVMAP
          vec3 streetRay = normalize((vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz), streetF0 = material.specularColorBlended;
          float streetEdge = pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 5.);
          reflectedLight.indirectSpecular += streetSky(vWorld, streetRay, roughnessFactor) * (streetF0 + (max(vec3(1. - roughnessFactor), streetF0) - streetF0) * streetEdge);
        #endif`);
  };
  material.customProgramCacheKey = () => `street ${high}`;
  return material;
}

/** Jars, tumblers and windows: almost clear face on, bright at a glancing angle. */
export function makeStreetGlass() {
  const material = new MeshStandardMaterial({ color: '#83918a', roughness: 0.06, transparent: true, depthWrite: false });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      diffuseColor.a = mix(.16, .75, pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.));
      #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'street glass';
  return material;
}

/** A soft dark patch under each thing: the whole shadow on Low, only the contact on High. */
export function makeShade(high: boolean) {
  const material = new MeshBasicMaterial({ color: '#04050a', transparent: true, depthWrite: false, fog: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vShade;\nvoid main() { vShade = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec2 vShade;\nvoid main() {')
      .replace('#include <opaque_fragment>', `vec2 rim = smoothstep(vec2(0.), vec2(.3), .5 - abs(vShade - .5));
        diffuseColor.a = rim.x * rim.y * ${high ? '.45' : '.8'};
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `street shade ${high}`;
  return material;
}
