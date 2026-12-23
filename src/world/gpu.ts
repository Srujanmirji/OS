import type { WebGLRenderer } from 'three';

const known = new WeakMap<WebGLRenderer, boolean>();

/** True when the processor is drawing instead of a graphics chip, where every shaded pixel is dear. */
export function drawsInSoftware(gl: WebGLRenderer) {
  const seen = known.get(gl);
  if (seen !== undefined) return seen;
  const context = gl.getContext();
  const info = context.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  const software = /swiftshader|llvmpipe|softpipe|basic render/i.test(name);
  known.set(gl, software);
  return software;
}
