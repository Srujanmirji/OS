import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  DepthTexture, HalfFloatType, Mesh, NoBlending, PlaneGeometry, Scene, ShaderMaterial, UnsignedIntType, Vector2, WebGLRenderTarget,
} from 'three';
import type { Camera, Material, WebGLRenderer } from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { handOver, isHeld, useDrawGate } from './drawGate';
import { drawsOffscreen } from './gpu';
import { developing } from './grade';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

type Look = { radius: number; occlusion: number; bloom: number; threshold: number; reach: number; thickness: number };

/**
 * `reach` is the depth in metres past which occlusion has faded into the air. `thickness` is how deep a thing in
 * front is taken to be: a metre would let the visitor's legs smudge the paving well behind them.
 */
export const PLAZA_LOOK: Look = { radius: 0.9, occlusion: 1, bloom: 0.11, threshold: 1, reach: 38, thickness: 0.3 };
export const STUDIO_LOOK: Look = { radius: 0.42, occlusion: 0.9, bloom: 0.11, threshold: 0.95, reach: 30, thickness: 1 };
/** Exhibit boards are lit past white, so only the fittings themselves may bloom. */
export const ROOM_LOOK: Look = { ...STUDIO_LOOK, bloom: 0.07, threshold: 2.8 };

/** Most pixels the chain will shade. A denser canvas gets this frame scaled up, which costs far less than it shows. */
const PIXEL_BUDGET = 3.7e6;

function makeChain(gl: WebGLRenderer, scene: Scene, camera: Camera) {
  const frame = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
  frame.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
  const lit = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  // Normals come from this depth. The pass's own buffer would draw the scene a second
  // time, without the vertex shaders that place the rain, leaves and birds.
  const occlusion = new GTAOPass(scene, camera, 1, 1, { depthTexture: frame.depthTexture });
  occlusion.output = GTAOPass.OUTPUT.Off;
  occlusion.updatePdMaterial({ samples: 8, rings: 2, radius: 6, depthPhi: 2, normalPhi: 3, lumaPhi: 10 });
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0, 0.45, 1);

  const uniforms = {
    frame: { value: frame.texture }, shade: { value: occlusion.gtaoMap }, depth: { value: frame.depthTexture },
    amount: { value: 1 }, near: { value: 0.1 }, far: { value: 300 }, reach: { value: 40 },
  };
  const merge = new ShaderMaterial({
    depthTest: false, depthWrite: false, blending: NoBlending, uniforms, vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform sampler2D frame, shade; uniform highp sampler2D depth;
      uniform float amount, near, far, reach;
      void main() {
        vec3 color = max(texture2D(frame, vUv).rgb, 0.);
        float z = near * far / (far - texture2D(depth, vUv).r * (far - near));
        // Light sources are not shaded by their own housings, and haze hides distant contact.
        float mask = amount * (1. - smoothstep(reach * .4, reach, z)) * (1. - smoothstep(.7, 1.6, max(color.r, max(color.g, color.b))));
        float open = mix(1., texture2D(shade, vUv).r, mask);
        gl_FragColor = vec4(min(color * mix(vec3(open * .96, open, min(1., open * 1.05)), vec3(1.), open), 40.), 1.);
      }`,
  });
  const develop = new ShaderMaterial({
    depthTest: false, depthWrite: false, blending: NoBlending,
    uniforms: { frame: { value: lit.texture } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D frame;
      float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main() {
        vec2 lens = vUv - .5;
        gl_FragColor = vec4(texture2D(frame, vUv).rgb * (1. - .42 * smoothstep(.18, .62, dot(lens, lens) * 1.35)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // Half a step of noise hides banding across the night sky.
        gl_FragColor.rgb += (grain(gl_FragCoord.xy) - .5) / 255.;
      }`,
  });
  const quad = new FullScreenQuad(merge);
  // The passes draw a shape without normals, and Three builds a different shader for one that has them.
  const sheet = new PlaneGeometry(2, 2).deleteAttribute('normal');
  const size = new Vector2();
  const aim = (look: Look) => occlusion.updateGtaoMaterial({ radius: look.radius, distanceExponent: 1.4, thickness: look.thickness, scale: 1.15, samples: 8, distanceFallOff: 1 });
  const build = (materials: Material[], offscreen: boolean) => {
    const sheets = new Scene();
    sheets.add(...materials.map((material) => new Mesh(sheet, material)));
    handOver(gl, sheets, camera, sheets, offscreen);
  };

  return {
    /** Has the driver build the shaders of every pass. */
    handOver(look: Look) {
      aim(look);
      build([
        occlusion.gtaoMaterial, occlusion.pdMaterial, merge,
        bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial,
      ], true);
      build([develop], false);
    },
    render(look: Look, near: number, far: number) {
      const next = gl.getDrawingBufferSize(size);
      next.multiplyScalar(Math.min(1, Math.sqrt(PIXEL_BUDGET / (next.x * next.y)))).floor();
      if (next.x !== frame.width || next.y !== frame.height) {
        frame.setSize(next.x, next.y);
        lit.setSize(next.x, next.y);
        // Both of these are soft, so they gain nothing from a dense screen.
        const density = Math.max(1, gl.getPixelRatio());
        occlusion.setSize(Math.ceil(next.x / 2 / density), Math.ceil(next.y / 2 / density));
        bloom.setSize(next.x / density, next.y / density);
      }
      gl.setRenderTarget(frame);
      gl.render(scene, camera);

      aim(look);
      occlusion.render(gl, lit, frame, 0, false);

      uniforms.amount.value = look.occlusion;
      uniforms.reach.value = look.reach;
      uniforms.near.value = near;
      uniforms.far.value = far;
      quad.material = merge;
      gl.setRenderTarget(lit);
      quad.render(gl);

      bloom.strength = look.bloom;
      bloom.threshold = look.threshold;
      bloom.render(gl, lit, lit, 0, false);

      quad.material = develop;
      gl.setRenderTarget(null);
      quad.render(gl);
    },
    dispose() {
      for (const part of [frame.depthTexture, frame, lit, occlusion, occlusion.blendMaterial, occlusion.gtaoMaterial, bloom, bloom.materialHighPassFilter, merge, develop, quad, sheet]) part?.dispose();
      gl.setRenderTarget(null);
    },
  };
}

/** The plain path: straight to the canvas. */
function Direct() {
  useDrawGate(false);
  useFrame(({ gl, scene, camera }) => { if (!isHeld(gl)) gl.render(scene, camera); }, 1);
  return null;
}

/** Occlusion, bloom and the final grade. While mounted, this draws the frame instead of the canvas. */
function Chain({ look }: { look: Look }) {
  const { gl, scene, camera } = useThree();
  const chain = useMemo(() => makeChain(gl, scene, camera), [gl, scene, camera]);
  useEffect(() => () => chain.dispose(), [chain]);
  useDrawGate(true, () => chain.handOver(look));
  // Bracket every draw of the frame, the plaza's mirror included, then leave other canvases alone.
  useFrame(() => { developing.value = gl.toneMappingExposure; }, -1);
  useFrame(() => {
    if (isHeld(gl)) return;
    const { near, far } = camera as unknown as { near: number; far: number };
    chain.render(look, near, far);
    developing.value = 0;
  }, 1);
  return null;
}

/** Draws the canvas, once its shaders are built. */
export function Effects({ enabled, look }: { enabled: boolean; look: Look }) {
  const gl = useThree((state) => state.gl);
  const affordable = useMemo(() => drawsOffscreen(gl), [gl]);
  return enabled && affordable ? <Chain look={look} /> : <Direct />;
}
