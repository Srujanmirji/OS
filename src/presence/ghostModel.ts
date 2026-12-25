import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, ShaderMaterial } from 'three';
import { MOST_PEOPLE } from '../../relay/room';
import { RUN_FRAMES, WALK_FRAMES } from './ghostShape';
import type { GhostShape } from './ghostShape';

export const MOST_GHOSTS = MOST_PEOPLE - 1;

const COLOR = /* glsl */ `
  // Lamplight, dusk blue and leaf green, all pale enough to read as light.
  vec3 ghostColor(float hue) {
    return hue < .34 ? vec3(.42, .78, 1.) : hue < .67 ? vec3(1., .66, .34) : vec3(.55, 1., .72);
  }`;
const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

export function makeGhosts({ motion, triangles, points }: GhostShape) {
  const geometry = new InstancedBufferGeometry();
  // Three.js wants positions to count. The real ones come from the texture.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points * 3), 3));
  geometry.setIndex(triangles);
  /** x, y, z and heading. */
  const at = new InstancedBufferAttribute(new Float32Array(MOST_GHOSTS * 4), 4).setUsage(DynamicDrawUsage);
  /** Where in his step he is, how he goes (0 stands, 1 walks, 2 runs), how clear he is, and his colour. */
  const look = new InstancedBufferAttribute(new Float32Array(MOST_GHOSTS * 4), 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('at', at);
  geometry.setAttribute('look', look);
  geometry.instanceCount = 0;
  const vertexShader = /* glsl */ `
    uniform highp sampler2D uMotion;
    attribute vec4 at, look;
    varying vec3 vNormal, vToEye; varying vec2 vLook; varying float vHeight;
    vec3 read(int row) { return texelFetch(uMotion, ivec2(gl_VertexID, row), 0).xyz; }
    void gait(int first, int frames, inout vec3 p, inout vec3 n, float weight) {
      if (weight <= 0.) return;
      float place = fract(look.x) * float(frames);
      int now = int(place) % frames, next = (now + 1) % frames;
      p += weight * mix(read((first + now) * 2), read((first + next) * 2), fract(place));
      n += weight * mix(read((first + now) * 2 + 1), read((first + next) * 2 + 1), fract(place));
    }
    void main() {
      float walks = min(look.y, 1.) - max(look.y - 1., 0.), stands = max(0., 1. - look.y);
      vec3 p = read(0) * stands, n = read(1) * stands;
      gait(1, ${WALK_FRAMES}, p, n, walks);
      gait(${1 + WALK_FRAMES}, ${RUN_FRAMES}, p, n, look.y - 1.);
      vHeight = p.y;
      float c = cos(at.w), s = sin(at.w);
      p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
      n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
      vec4 world = modelMatrix * vec4(p + at.xyz, 1.);
      vNormal = n; vToEye = cameraPosition - world.xyz; vLook = look.zw;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`;
  const uniforms = { uMotion: { value: motion } };
  // Depth first, so only the side towards the eye is lit and no arm shows through a chest.
  const depth = new ShaderMaterial({
    uniforms, vertexShader, colorWrite: false,
    fragmentShader: 'varying vec2 vLook; void main() { if (vLook.x < .05) discard; gl_FragColor = vec4(0.); }',
  });
  const material = new ShaderMaterial({
    uniforms, vertexShader, transparent: true, depthWrite: false,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal, vToEye; varying vec2 vLook; varying float vHeight;
      ${COLOR}
      void main() {
        float facing = clamp(dot(normalize(vNormal), normalize(vToEye)), 0., 1.);
        float rim = pow(1. - facing, 2.2);
        // He is brightest at the edge, and his feet melt into the light he leaves behind.
        float ground = smoothstep(-.02, .3, vHeight);
        gl_FragColor = vec4(ghostColor(vLook.y) * (.7 + 1.7 * rim), vLook.x * mix(.2, 1., ground) * min(1., .3 + .8 * rim));
        ${OUTPUT}
      }`,
  });
  return { geometry, material, depth, at, look, dispose() { motion.dispose(); geometry.dispose(); material.dispose(); depth.dispose(); } };
}

export const TRAIL_POINTS = 28;

/** A ribbon of light on the ground behind each of them. */
export function makeTrails() {
  const geometry = new BufferGeometry();
  const vertices = MOST_GHOSTS * TRAIL_POINTS * 2;
  const position = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
  /** How bright, his colour, and which edge of the ribbon. */
  const glow = new BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('glow', glow);
  geometry.setIndex(Array.from({ length: MOST_GHOSTS }, (_, ghost) => Array.from({ length: TRAIL_POINTS - 1 }, (__, i) => {
    const a = (ghost * TRAIL_POINTS + i) * 2;
    return [a, a + 1, a + 2, a + 2, a + 1, a + 3];
  })).flat(2));
  geometry.setDrawRange(0, 0);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2,
    vertexShader: 'attribute vec3 glow; varying vec3 vGlow; void main() { vGlow = glow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec3 vGlow;
      ${COLOR}
      void main() {
        float across = 1. - abs(vGlow.z);
        gl_FragColor = vec4(ghostColor(vGlow.y) * 1.5, vGlow.x * across * across);
        ${OUTPUT}
      }`,
  });
  return { geometry, material, position, glow, dispose() { geometry.dispose(); material.dispose(); } };
}
