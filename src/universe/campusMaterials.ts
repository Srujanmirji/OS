import { Color, Matrix4 } from 'three';
import type { Mesh, MeshStandardMaterial, Object3D, Texture, WebGLProgramParametersWithUniforms } from 'three';

const NOISE = /* glsl */ `
float cellHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
float softNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(cellHash(i), cellHash(i + vec2(1, 0)), f.x),
             mix(cellHash(i + vec2(0, 1)), cellHash(i + vec2(1, 1)), f.x), f.y);
}`;

/**
 * The GLB and its materials are cached and outlive each plaza visit, so the
 * compiled shaders keep these holders. Each visit only swaps their values.
 */
export const wetStone = {
  map: { value: null as Texture | null },
  matrix: { value: new Matrix4() },
  /** 1 while the mirror pass runs; 0 gives the puddles a plain dusk sheen. */
  mirrored: { value: 0 },
  ground: [] as Mesh[],
};

type Shader = WebGLProgramParametersWithUniforms;

export function wetShader(shader: Shader) {
  shader.uniforms.uMirror = wetStone.map;
  shader.uniforms.uMirrorMatrix = wetStone.matrix;
  shader.uniforms.uMirrored = wetStone.mirrored;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      varying vec3 vGround; varying vec4 vMirrorUv; uniform mat4 uMirrorMatrix;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 groundPosition = modelMatrix * vec4(position, 1.);
      vGround = groundPosition.xyz; vMirrorUv = uMirrorMatrix * groundPosition;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vGround; varying vec4 vMirrorUv; uniform sampler2D uMirror; uniform float uMirrored;
      ${NOISE}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float wet = smoothstep(.44, .60, softNoise(vGround.xz * .33) * .6 + softNoise(vGround.xz * 1.1 + 7.) * .4);
      diffuseColor.rgb *= mix(.62, .34, wet);
      roughnessFactor = mix(.9, .62, wet);`)
    .replace('#include <opaque_fragment>', `
      float facing = max(normalize(cameraPosition - vGround).y, 0.);
      float fresnel = .09 + .91 * pow(1. - facing, 3.2);
      if (uMirrored == 0.) {
        outgoingLight += mix(vec3(.34, .17, .10), vec3(.07, .08, .14), smoothstep(0., .3, facing)) * fresnel * wet;
      } else {
        vec2 mirrorUv = vMirrorUv.xy / vMirrorUv.w;
        mirrorUv += (vec2(softNoise(vGround.xz * 9.), softNoise(vGround.xz * 9. + 31.)) - .5) * mix(.012, .0022, wet);
        float spread = mix(.022, .003, wet);
        // Shifting the taps per pixel turns the seven copies into one soft streak.
        float dither = cellHash(gl_FragCoord.xy) - .5;
        vec3 reflected = vec3(0.);
        for (int i = -3; i <= 3; i++) reflected += min(texture2D(uMirror, mirrorUv + vec2(0., (float(i) + dither) * spread)).rgb, 2.4);
        float upward = step(.5, normalize(cross(dFdx(vGround), dFdy(vGround))).y);
        outgoingLight += reflected / 7. * fresnel * mix(.17, 1., wet) * upward;
      }
      #include <opaque_fragment>`);
}

function skylineShader(shader: Shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vTower;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTower = (modelMatrix * vec4(position, 1.)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vTower;\n${NOISE}`)
    .replace('#include <emissivemap_fragment>', `
      float wall = step(abs(normalize(cross(dFdx(vTower), dFdy(vTower))).y), .5);
      vec2 grid = vec2((vTower.x + vTower.z) * .9, vTower.y * .8);
      vec2 cell = floor(grid), pane = fract(grid);
      float lit = step(.74, cellHash(cell)) * step(.22, pane.x) * step(pane.x, .72) * step(.3, pane.y) * step(pane.y, .72);
      vec3 lamp = mix(vec3(1., .55, .22), vec3(.45, .62, 1.), step(.8, cellHash(cell + 9.)));
      totalEmissiveRadiance += wall * lit * lamp * (.25 + .6 * cellHash(cell + 3.));`);
}

/** Relights the cached campus for dusk. Safe to repeat on every visit. */
export function dressCampus(scene: Object3D) {
  const ground: Mesh[] = [];
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as MeshStandardMaterial;
    const { name } = material;
    mesh.receiveShadow = true;
    mesh.castShadow = !/Asphalt|aving|Distant|soil/i.test(name);
    const wet = /^(Asphalt|Paving|Light paving)$/.test(name);
    // Meshes on the mirror plane would block the mirrored view, and wet ones
    // would sample the target while it is being drawn.
    if (wet || (/^(Plaza|Landscape)/.test(mesh.name) && /Asphalt|aving|Basalt|Graphite|Bronze|Amber|soil/i.test(name))) ground.push(mesh);
    if (name === 'Warm glass') {
      material.emissive = new Color('#ff9a45');
      material.emissiveIntensity = 1.5;
    }
    if (name === 'Amber light') material.emissiveIntensity = 3;
    if (name === 'Blue glass') {
      material.roughness = 0.12;
      material.metalness = 0.6;
    }
    if (name === 'Asphalt') material.color.set('#1d222b');
    if (wet) material.onBeforeCompile = wetShader;
    if (name === 'Distant facade') material.onBeforeCompile = skylineShader;
  });
  wetStone.ground = ground;
}
