import {
  Color, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, RepeatWrapping, type Object3D, type WebGLProgramParametersWithUniforms,
} from 'three';

type Finish = 'walnut' | 'cloth' | 'plaster' | 'leather' | 'metal' | 'rubber';
const finishes = new Map<string, Finish>([
  ['Warm walnut', 'walnut'], ['Oiled walnut', 'walnut'], ['Walnut veneer', 'walnut'],
  ['Soft charcoal', 'plaster'], ['Camera wall charcoal', 'plaster'], ['Slate upholstery', 'cloth'],
  ['Avatar black hoodie', 'cloth'], ['Avatar black cargo', 'cloth'],
  ['Avatar hoodie rib', 'cloth'],
  ['Hoodie | brushed charcoal cotton', 'cloth'], ['Trousers | graphite twill', 'cloth'],
  ['Cuff and hem | ribbed knit', 'cloth'], ['Chair black leather', 'leather'],
  ['Sneakers | chalk leather', 'leather'], ['Sneakers | gum rubber', 'rubber'],
  ['Graphite aluminum', 'metal'], ['Anodized charcoal', 'metal'],
  ['Powder-coated graphite', 'metal'], ['Hardware | anodized graphite', 'metal'],
]);

/** The authored walls reflect 5% of light, less than the floor, so no lamp could lift them on its own. */
const wallPaint = new Color(0.118, 0.106, 0.098);

/** Ceiling spots 15 cm out from the walls. StudioLights draws the fittings and the walls paint their pools. */
export const wallSpots: { x: number; z: number; power: number }[] = [
  { x: -2.2, z: -2.28, power: 1 }, { x: 2.2, z: -2.28, power: 1.15 },
  { x: -2.78, z: -0.28, power: 0.8 }, { x: -2.78, z: 1.22, power: 1.05 }, { x: -2.78, z: 3.55, power: 0.7 },
  { x: 2.78, z: 2.72, power: 0.85 }, { x: -1.9, z: 4.48, power: 1.1 }, { x: 0.75, z: 4.48, power: 0.6 }, { x: 1.95, z: 4.48, power: 0.9 },
];
const SPOTS = wallSpots.map(({ x, z, power }) => `vec3(${[x, z, power].map((value) => value.toFixed(2)).join()})`).join();

function washWalls(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorld; varying vec3 vFace;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vWorld = (modelMatrix * vec4(position, 1.)).xyz; vFace = mat3(modelMatrix) * normal;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vWorld; varying vec3 vFace;
      const vec3 SPOTS[${wallSpots.length}] = vec3[](${SPOTS});`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 face = normalize(vFace);
      float drop = max(3. - vWorld.y, 0.), pool = 0.;
      for (int i = 0; i < SPOTS.length(); i++) {
        vec2 gap = vWorld.xz - SPOTS[i].xy;
        float off = dot(gap, vec2(face.z, -face.x)) / (.08 + (.22 + .09 * SPOTS[i].z) * drop);
        pool += step(abs(dot(gap, face.xz)), .4) * SPOTS[i].z * exp(-off * off);
      }
      pool *= exp(-drop * .62) * smoothstep(0., .22, drop) * step(abs(face.y), .5);
      // Light returned by the floor and ceiling. The desk and window walls face away from the lamps, so they lean on it.
      vec3 bounce = vec3(1., .62, .36) * .05;
      if (face.z > .7) bounce = vec3(1., .66, .42) * .16;
      if (face.x < -.7) bounce = mix(vec3(.62, .70, 1.), vec3(1., .68, .44), smoothstep(1., 3.4, vWorld.z)) * .40;
      totalEmissiveRadiance += diffuseColor.rgb * (vec3(1., .56, .27) * 2.6 * pool + bounce);
      // Corners gather shade where two surfaces meet.
      vec3 inset = vec3(3. - abs(vWorld.x), min(vWorld.y, 3. - vWorld.y), min(vWorld.z + 2.5, 4.7 - vWorld.z)) + abs(face) * 9.;
      diffuseColor.rgb *= mix(.78, 1., smoothstep(0., .55, min(inset.x, min(inset.y, inset.z))));`);
}

/** Evening haze over the painted city outside, warmest where it meets the sill. */
const cityScape = /^(Blue hour|Near towers|Distant blue-hour roofs)$/;

function hazeCity(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(position, 1.)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
    .replace('#include <opaque_fragment>', `
      float up = vWorld.y - .87, glow = exp(-up * 1.9), west = smoothstep(1.6, -1., vWorld.z);
      outgoingLight = mix(outgoingLight * .8, mix(vec3(.10, .07, .13), vec3(.50, .20, .10), west), glow * .55);
      #include <opaque_fragment>`);
}

export function surfaceMap(width: number, height: number, ink: (x: number, y: number, noise: number) => number) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  let seed = 91;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = ink(i / 4 % width, Math.floor(i / 4 / width), seed / 2 ** 32 - 0.5);
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
    pixels[i + 3] = 255;
  }
  const texture = new DataTexture(new Uint8Array(pixels.buffer), width, height);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const relief: Record<Finish, number> = {
  walnut: 0.00024, cloth: 0.00010, plaster: 0.00032,
  leather: 0.00022, metal: 0.000065, rubber: 0.00012,
};

function grain(kind: Finish, x: number, y: number, noise: number) {
  if (kind === 'cloth') return 23 * Math.cos((x + y) * Math.PI / 4) + 17 * Math.cos(y * Math.PI) + noise * 42;
  if (kind === 'metal') return 15 * Math.cos(y * Math.PI / 4) + noise * 20;
  if (kind === 'leather') return 10 * Math.cos(x * Math.PI / 2) * Math.cos(y * Math.PI / 2) + noise * 45;
  if (kind === 'plaster' || kind === 'rubber') return noise * 61;
  // Long straight figure with a slow drift. Tight waves read as drawn lines, not timber.
  const u = Math.PI * x / 256;
  const v = Math.PI * y / 128;
  const drift = 0.10 * Math.sin(u + v) + 0.05 * Math.sin(2 * u - v * 3);
  const ring = v * 9 + drift * 3;
  const fibre = Math.sin(v * 41 + drift * 9) * Math.sin(v * 23 - drift * 5);
  const pore = ((x * 7 + y * 131) % 97) / 97 < 0.5 ? 1 : 0.4;
  return 15 * Math.sin(ring) + 11 * fibre + 7 * Math.sin(v * 64 + drift * 3)
    - 26 * Math.max(0, Math.sin(ring * 2 + 1)) ** 9 * pore + noise * 24;
}

function finishMaps(kind: Finish) {
  const width = kind === 'walnut' ? 512 : 128;
  const height = kind === 'walnut' ? 256 : 128;
  return {
    albedo: surfaceMap(width, height, (x, y, n) => 222 + grain(kind, x, y, n) * 0.66),
    roughness: surfaceMap(width, height, (x, y, n) => 236 - grain(kind, x, y, n) * 0.48),
    height: surfaceMap(width, height, (x, y, n) => 128 + grain(kind, x, y, n) * 1.25),
  };
}

function skinMaps() {
  // Keep the authored atlas and pigment. Tile only the microstructure so
  // pores stay attached to the eyelids, fingers and other moving skin.
  const pores = surfaceMap(128, 128, (_, __, noise) =>
    144 - 78 * Math.max(0, noise * 2) ** 4);
  const roughness = surfaceMap(128, 128, (_, __, noise) => 238 + noise * 25);
  for (const texture of [pores, roughness]) texture.repeat.set(11, 11);
  return { pores, roughness };
}

// Project in bind space so the weave follows the skin. Loader-owned resources
// stay pristine across quality changes, Suspense retries and studio re-entry.
export function dressSurfaces(root: Object3D) {
  const maps = new Map<Finish, ReturnType<typeof finishMaps>>();
  const restore: Array<() => void> = [];
  let skin: ReturnType<typeof skinMaps> | undefined;
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const { material, geometry } = node;
    const name = material.name.replace(/\.\d{3}$/, '');
    if (name === 'Warm skin | neutral study' && geometry.hasAttribute('uv') &&
        !material.bumpMap && !material.roughnessMap) {
      skin ??= skinMaps();
      const finish = material.clone();
      finish.bumpMap = skin.pores;
      finish.bumpScale = 0.000085;
      finish.roughnessMap = skin.roughness;
      finish.roughness = 0.59;
      node.material = finish;
      restore.push(() => {
        node.material = material;
        finish.dispose();
      });
      return;
    }
    if (cityScape.test(name)) {
      const hazy = material.clone();
      hazy.onBeforeCompile = hazeCity;
      node.material = hazy;
      restore.push(() => {
        node.material = material;
        hazy.dispose();
      });
      return;
    }
    const kind = finishes.get(name);
    if (!kind || material.map) return;
    const textures = maps.get(kind) ?? finishMaps(kind);
    maps.set(kind, textures);
    const surface = geometry.clone();
    const points = surface.getAttribute('position');
    const uv = new Float32BufferAttribute(new Float32Array(points.count * 2), 2);
    const vertical = material.name === 'Walnut veneer';
    // Offset each course at the authored plank seams. Use a face centre
    // because vertices on either side of a seam share the same position.
    const index = surface.index;
    const courses = material.name === 'Oiled walnut' && index ? new Float32Array(points.count) : null;
    if (courses && index) {
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
        const depth = (points.getZ(a) + points.getZ(b) + points.getZ(c)) / 3;
        courses[a] = courses[b] = courses[c] = Math.floor((depth + 2.5) / 0.2) * 0.382;
      }
    }
    const repeat = kind === 'cloth' || kind === 'leather' ? 3 : 1;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      if (kind === 'walnut') {
        uv.setXY(i, (vertical ? y : x) / 1.85 + (courses?.[i] ?? 0), (z + (vertical ? x : y)) / 0.72 + (courses?.[i] ?? 0) * 1.618);
      } else {
        uv.setXY(i, (x + z * 0.8) * repeat, (y + z * 0.6) * repeat);
      }
    }
    surface.setAttribute('uv', uv);
    const finish = material.clone();
    finish.map = textures.albedo;
    finish.roughnessMap = textures.roughness;
    finish.bumpMap = textures.height;
    finish.bumpScale = relief[kind];
    finish.color.multiplyScalar(kind === 'cloth' ? 1.22 : 1.14);
    finish.roughness = courses ? 0.56 : material.roughness;
    if (kind === 'plaster') {
      finish.color.copy(wallPaint);
      finish.onBeforeCompile = washWalls;
    }
    node.geometry = surface;
    node.material = finish;
    restore.push(() => {
      node.geometry = geometry;
      node.material = material;
      surface.dispose();
      finish.dispose();
    });
  });
  return () => {
    restore.forEach((undo) => undo());
    maps.forEach((textures) => Object.values(textures).forEach((texture) => texture.dispose()));
    skin?.pores.dispose();
    skin?.roughness.dispose();
  };
}
