import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { WebGLRenderTarget } from 'three';
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';
import { drawsOffscreen } from './gpu';

/** Shaders differ between drawing to the canvas and drawing to a texture. Which texture makes no difference. */
const elsewhere = new WebGLRenderTarget(1, 1);

/**
 * Hands every shader of `subject` to the graphics driver before the first of them is needed, so that it builds
 * them side by side. Drawing alone would ask for one, wait for it, and only then ask for the next.
 */
export function compileTogether(gl: WebGLRenderer, subject: Object3D, camera: Camera, scene: Scene, offscreen: boolean) {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(offscreen ? elsewhere : null);
  gl.compile(subject, camera, scene);
  gl.setRenderTarget(before);
}

/** Does so just before the first frame that shows `subject`, and again whenever `look` changes. */
export function usePrecompile(subject: Object3D, high: boolean, look: unknown) {
  const { gl, scene } = useThree();
  const isStale = useRef(false);
  useLayoutEffect(() => { isStale.current = true; }, [look, subject]);
  useFrame(({ camera }) => {
    if (!isStale.current) return;
    isStale.current = false;
    compileTogether(gl, subject, camera, scene, high && drawsOffscreen(gl));
  });
}
