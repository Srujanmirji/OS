import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { RefObject } from 'react';
import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { DirectionalLight, WebGLRenderer, RenderTarget } from 'three';
import { MOVING_CASTER, still, STILL_CASTER } from './shadowLayers';

/** Lets an ordinary sampler read the depths. Three set the texture up to return comparisons, and would clear it if asked to change that. */
function readRawDepth(gl: WebGLRenderer, { depthTexture }: RenderTarget) {
  const context = gl.getContext();
  const { __webglTexture: handle } = gl.properties.get(depthTexture) as { __webglTexture: WebGLTexture };
  gl.state.bindTexture(context.TEXTURE_2D, handle);
  context.texParameteri(context.TEXTURE_2D, (context as WebGL2RenderingContext).TEXTURE_COMPARE_MODE, context.NONE);
  for (const filter of [context.TEXTURE_MIN_FILTER, context.TEXTURE_MAG_FILTER]) context.texParameteri(context.TEXTURE_2D, filter, context.NEAREST);
  gl.state.unbindTexture();
}

/** A caster that fills the whole shadow map with depths drawn earlier. */
function makeStamp() {
  const material = new ShaderMaterial({
    // The shadow pass draws a front side as a back side by changing the material, and this one is both, so it would flip every frame.
    side: DoubleSide,
    uniforms: { depths: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv; uniform highp sampler2D depths;
      void main() { gl_FragDepth = texture2D(depths, vUv).r; gl_FragColor = vec4(1.); }`,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.customDepthMaterial = material;
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  // The main camera draws layer 0 only, so nothing but the shadow pass ever sees this.
  mesh.layers.set(MOVING_CASTER);
  return { mesh, material };
}

/**
 * Nothing in the plaza that casts a shadow moves except the visitor. This draws the campus into the
 * shadow map once, keeps the result, and from then on each frame adds only the visitor to a copy.
 */
export function StillShadows({ light }: { light: RefObject<DirectionalLight | null> }) {
  const gl = useThree((state) => state.gl);
  const stamp = useMemo(makeStamp, []);
  const kept = useMemo(() => ({ map: null as RenderTarget | null, version: -1, drawing: false }), []);

  useEffect(() => () => {
    stamp.mesh.geometry.dispose();
    stamp.material.dispose();
    kept.map?.dispose();
    kept.map = null;
    kept.version = -1;
  }, [kept, stamp]);

  // Before the mirror and the frame itself, which read the same shadow map.
  useFrame(() => {
    const shadow = light.current?.shadow;
    if (!shadow) return;
    if (kept.version !== still.version) {
      kept.version = still.version;
      kept.drawing = true;
      kept.map?.dispose();
      kept.map = null;
      // Drawing may be held right now, and then the next step would keep the old map.
      shadow.map?.dispose();
      shadow.map = null;
      shadow.camera.layers.set(STILL_CASTER);
    } else if (kept.drawing && shadow.map) {
      kept.drawing = false;
      kept.map = shadow.map;
      readRawDepth(gl, shadow.map);
      stamp.material.uniforms.depths!.value = shadow.map.depthTexture;
      // Three makes a fresh map for the frames to come.
      shadow.map = null;
      shadow.camera.layers.set(MOVING_CASTER);
    }
  }, -1);

  return <primitive object={stamp.mesh} />;
}
