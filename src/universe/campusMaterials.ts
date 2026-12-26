import { Matrix4 } from 'three';
import type { Mesh, Object3D, Texture, WebGLProgramParametersWithUniforms } from 'three';
import { air, HORIZON } from './atmosphere';
import { buildingById, buildings, doorstep, lamps } from './buildings';

/**
 * The GLB and its materials are cached and outlive each plaza visit, so the
 * compiled shaders keep these holders. Each visit only swaps their values.
 */
export const wetStone = {
  map: { value: null as Texture | null },
  /** The same view drawn out into tall soft streaks, for stone that is damp but holds no water. */
  streaks: { value: null as Texture | null },
  matrix: { value: new Matrix4() },
  /** 1 while the mirror pass runs; 0 works out a simpler reflection from the layout. */
  mirrored: { value: 0 },
  ground: [] as Mesh[],
  /** Things the mirror leaves out, because drawing them twice costs more than their reflection is worth. */
  dry: new Set<Object3D>(),
  /** The parts of the campus that only one quality draws. The mirror borrows the lighter set. */
  tiers: { high: null as Object3D | null, low: null as Object3D | null },
  /** Height of the drawn ground. The collider is one flat sheet, but the slabs stand over it and the asphalt lies below. */
  heightAt: (() => 0) as (x: number, z: number) => number,
};
/** 1 on Low, which has no lamp or door lights, so the shaders add their pools themselves. */
export const baked = { value: 0 };

type Shader = WebGLProgramParametersWithUniforms;

const LAMP = Math.abs(lamps[0][0]).toFixed(2);
const DOOR = Math.abs(doorstep(buildingById.institute, 1.5)[2]).toFixed(2);

/** Half width, height and distance of each facade, and whether its ground-floor glazing is lit. */
const FACADES = buildings.map(({ id, position: [x, , z], size: [width, height, depth] }) => {
  const site = [width / 2, height, Math.hypot(x, z) - depth / 2, Number(id === 'institute' || id === 'workshop')];
  return `if (dot(side, vec2(${Math.sign(x).toFixed(1)}, ${Math.sign(z).toFixed(1)})) > .5) return vec4(${site.map((value) => value.toFixed(2)).join()});`;
}).join('\n        ');

const COMMON = /* glsl */ `
  varying vec3 vWorld; varying vec3 vFace;
  uniform sampler2D uNoise; uniform float uTime, uBaked, uLamps;
  float cellHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
  /** Metres across and up a wall, or along the floor, whichever way the face looks. */
  vec2 faceUv(vec3 p, vec3 n) {
    n = abs(n);
    return n.y > .6 ? p.xz : n.x > n.z ? p.zy : p.xy;
  }
  float pool(vec3 gap, vec3 n) {
    float d = dot(gap, gap);
    return max(dot(n, gap), 0.) * inversesqrt(d) / (d + .3) * smoothstep(196., 60., d);
  }
  /** The lamps and doors on Low. They mirror one another across both axes. */
  vec3 practicals(vec3 p, vec3 n) {
    vec3 light = vec3(0.);
    if (uBaked > 0.) {
      vec3 q = vec3(abs(p.x), p.y, abs(p.z)), m = vec3(p.x < 0. ? -n.x : n.x, n.y, p.z < 0. ? -n.z : n.z);
      light += vec3(1., .40, .13) * 5. * pool(vec3(${LAMP}, 3.3, ${LAMP}) - q, m);
      if (q.x > q.z) { q = q.zyx; m = m.zyx; }
      light += vec3(1., .47, .18) * 1.6 * pool(vec3(0., 3.1, ${DOOR}) - q, m);
      // On a phone the top of a facade sits behind the header's labels.
      light *= mix(1., .5, smoothstep(3.6, 4.2, p.y)) * uLamps;
    }
    return light;
  }`;

const VARYINGS = 'varying vec3 vWorld; varying vec3 vFace;';

function place(shader: Shader) {
  shader.uniforms.uNoise = air.noise;
  shader.uniforms.uTime = air.time;
  shader.uniforms.uBaked = baked;
  shader.uniforms.uLamps = air.lamps;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VARYINGS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vWorld = (modelMatrix * vec4(position, 1.)).xyz; vFace = mat3(modelMatrix) * normal;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`);
}

/** Adds the lamp and door pools to a surface that keeps its own textures. */
export function pooledShader(shader: Shader) {
  place(shader);
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * practicals(vWorld, normalize(vFace));`);
}

/** Puddles, drizzle and reflections over the scanned paving, whose own maps draw the slabs and joints. */
export function wetShader(shader: Shader) {
  place(shader);
  shader.uniforms.uMirror = wetStone.map;
  shader.uniforms.uStreaks = wetStone.streaks;
  shader.uniforms.uMirrorMatrix = wetStone.matrix;
  shader.uniforms.uMirrored = wetStone.mirrored;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vMirrorUv; uniform mat4 uMirrorMatrix;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMirrorUv = uMirrorMatrix * modelMatrix * vec4(position, 1.);');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `
      varying vec4 vMirrorUv; uniform sampler2D uMirror, uStreaks; uniform float uMirrored;
      ${HORIZON}
      /** Rings from drizzle landing in a puddle: x and y tilt, for one drop per cell. */
      vec2 ringTilt(vec2 p, float seed) {
        vec2 cell = floor(p), at = fract(p) - .5;
        float age = fract(uTime * .55 + cellHash(cell + seed));
        at -= (vec2(cellHash(cell + seed + 3.), cellHash(cell + seed + 5.)) - .5) * .5;
        float gap = length(at), ring = gap - age * .42;
        return at / max(gap, .02) * sin(ring * 60.) * exp(-ring * ring * 420.) * (1. - age) * (1. - age);
      }
      vec4 facade(vec2 side) {
        ${FACADES}
        return vec4(0.);
      }
      /** Without a mirror: the horizon, and the lit windows and doors where the ray meets a facade. */
      vec3 facadeReflection(vec3 p, vec3 ray) {
        vec3 color = mix(duskHorizon(ray), uSky[17], smoothstep(0., .3, ray.y));
        vec2 way = vec2(ray.x < 0. ? -1. : 1., ray.z < 0. ? -1. : 1.);
        vec4 sideFacade = facade(vec2(way.x, 0.)), frontFacade = facade(vec2(0., way.y));
        vec2 reach = (way * vec2(sideFacade.z, frontFacade.z) - p.xz) / (abs(ray.xz) + 1e-4) * way;
        bool sideways = reach.x < reach.y;
        vec4 site = sideways ? sideFacade : frontFacade;
        float travel = max(sideways ? reach.x : reach.y, 0.), up = p.y + ray.y * travel;
        float at = sideways ? p.z + ray.z * travel : p.x + ray.x * travel, along = abs(at);
        float wall = smoothstep(site.x + 1., site.x - .8, along) * smoothstep(site.y + .4, site.y - 1., up);
        color = mix(color, uSky[18], wall);
        float panes = smoothstep(.02, .30, abs(fract((along - 1.4) / 1.9) - .5)) * smoothstep(1.2, 1.9, along) * smoothstep(5.8, 4.8, along);
        color += uLamps * vec3(.95, .46, .18) * mix(.45, 1., smoothstep(4., 1.4, up)) * panes * site.w * smoothstep(.6, 2.2, up) * smoothstep(5.2, 2.6, up);
        // The Company's offices start above its solid base, with a few bays lit on each floor.
        vec2 bay = vec2(at / 1.35, up / 2.45), pane = abs(fract(bay) - .5);
        color += uLamps * vec3(.62, .34, .15) * (1. - site.w) * step(.74, cellHash(floor(bay) + 5.)) * wall * smoothstep(4.4, 5., up) * smoothstep(.46, .34, pane.x) * smoothstep(.44, .28, pane.y);
        return color + uLamps * vec3(1., .5, .2) * smoothstep(1.5, .9, along) * smoothstep(3.6, 1., up) * .7;
      }
      void main() {`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 face = normalize(vFace);
      vec2 at = faceUv(vWorld, face);
      vec4 grit = texture2D(uNoise, at * .62), worn = texture2D(uNoise, at * .07), low = texture2D(uNoise, at * .031);
      // Water gathers where the ground dips.
      float dip = low.r * .62 + texture2D(uNoise, at * .11 + .4).g * .38;
      float wet = smoothstep(.40, .56, dip - worn.a * .04);
      float upward = step(.5, face.y);
      // Dry stone keeps a sheen but no puddles.
      wet *= upward * smoothstep(.2, 1., uSky[16].y);
      diffuseColor.rgb *= (.72 + .5 * worn.r) * mix(.74, .34, wet);
      roughnessFactor = mix(roughnessFactor * (.72 + .3 * worn.g), .34, wet);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // Standing water hides the relief of the stone beneath it.
      normal = normalize(mix(normal, nonPerturbedNormal, wet));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * practicals(vWorld, face);
      // Light spilling from the glazing onto the first few metres of paving.
      float outward = max(abs(vWorld.x), abs(vWorld.z)), beside = min(abs(vWorld.x), abs(vWorld.z));
      totalEmissiveRadiance += diffuseColor.rgb * uLamps * vec3(1., .5, .2) * 1.1 * smoothstep(12., 17.4, outward) * smoothstep(18., 17., outward) * smoothstep(8., 4., beside);`)
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      // The reflection below already holds the lamps, so a highlight as well would show each one twice.
      reflectedLight.directSpecular *= mix(.35, .08, wet);`)
    .replace('#include <opaque_fragment>', `
      vec3 eye = vWorld - cameraPosition;
      float span = length(eye), facing = max(-eye.y / span, 0.);
      float fresnel = .10 + .90 * pow(1. - facing, 3.);
      vec2 tilt = (texture2D(uNoise, at * .9 + uTime * .013).rg + texture2D(uNoise, at * 1.7 - uTime * .017).ba - 1.) * .5;
      float near = smoothstep(15., 3., span);
      // A ring narrower than a couple of pixels would only sparkle.
      near *= smoothstep(.030, .012, length(fwidth(at)));
      if (near * wet > .01) tilt += (ringTilt(at * 1.6, 0.) + ringTilt(at * 2.3 + .5, 11.)) * near * .9 * uSky[16].z;
      float film = mix(.42 + .34 * worn.b, 1., wet) * uSky[16].y;
      vec3 reflected;
      if (uMirrored == 0.) {
        vec3 ray = reflect(eye / span, normalize(vec3(tilt.x * .035, 1., tilt.y * .05)));
        reflected = facadeReflection(vWorld, ray);
      } else {
        vec2 mirrorUv = vMirrorUv.xy / vMirrorUv.w + (tilt + (grit.ab - .5) * (1. - wet)) * mix(.020, .010, wet);
        // Every tap overlaps the next. Spread wider they would need noise to hide the gaps, and noise boils as the view moves.
        vec3 pooled = vec3(0.);
        for (int i = -1; i <= 1; i++) pooled += textureLod(uMirror, mirrorUv + vec2(0., float(i) * .003), .6).rgb;
        // Rain keeps even a puddle moving, so its lights draw out too.
        reflected = mix(texture2D(uStreaks, mirrorUv).rgb, min(pooled / 3., 6.), wet * .68);
      }
      outgoingLight = mix(outgoingLight, reflected, fresnel * film * upward * .92);
      #include <opaque_fragment>`);
}
