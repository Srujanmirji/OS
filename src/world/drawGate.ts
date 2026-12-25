import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Texture, WebGLRenderTarget } from 'three';
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three';

/**
 * Drawing with a shader that the graphics driver is still building stops the whole page until it is done, and a new
 * place needs dozens. So whenever a place changes, all its shaders are handed over together, and the canvas keeps
 * its last picture until they are built. The page and its controls carry on meanwhile.
 */
type Gate = {
  open: boolean;
  /** The scene has changed since its shaders were last handed over. */
  stale: boolean;
  /** Work that changes the shaders again when it ends, such as a reflection probe. */
  pending: number;
  closedAt: number;
  waiting: Set<() => void>;
  /** Pictures still to be sent to the graphics card. */
  uploads: Set<Texture>;
};

/** Longest the picture may stand still, in milliseconds. After that drawing goes on, and waits for the driver as it must. */
const LONGEST_HOLD = 6000;
const POLL_MS = 10;
const gates = new WeakMap<WebGLRenderer, Gate>();
/** Shaders differ between drawing to the canvas and drawing to a texture. Which texture makes no difference. */
const elsewhere = new WebGLRenderTarget(1, 1);

function gateOf(gl: WebGLRenderer) {
  const known = gates.get(gl);
  if (known) return known;
  const gate: Gate = { open: false, stale: true, pending: 0, closedAt: performance.now(), waiting: new Set(), uploads: new Set() };
  gates.set(gl, gate);
  return gate;
}

/** Whether the canvas is keeping its last picture. Anything that draws by itself has to wait too. */
export const isHeld = (gl: WebGLRenderer) => !gateOf(gl).open;

/** Call after changing what a scene is made of or how it is lit. */
function holdDrawing(gl: WebGLRenderer) {
  const gate = gateOf(gl);
  if (gate.open) gate.closedAt = performance.now();
  gate.open = false;
  gate.stale = true;
}

/** The parts of Three's own program that its published types leave out. */
type Program = { isReady(): boolean; getUniforms(): unknown; getAttributes(): unknown };
const met = new WeakSet<Program>();
/** Most milliseconds a frame may spend on finished shaders and on pictures. One large picture can take longer by itself. */
const BUDGET = 8;

/**
 * Whether every shader is built and known, and every picture sent. Three asks a shader for its inputs when it is first drawn, and by then the
 * answer has to wait for all the drawing before it. Asked here, there is nothing in the way.
 */
function isBuilt(gl: WebGLRenderer) {
  const until = performance.now() + BUDGET;
  for (const program of (gl.info.programs ?? []) as unknown as Program[]) {
    if (met.has(program)) continue;
    if (!program.isReady() || performance.now() > until) return false;
    program.getUniforms();
    program.getAttributes();
    met.add(program);
  }
  const { uploads } = gateOf(gl);
  for (const texture of uploads) {
    if (performance.now() > until) return false;
    uploads.delete(texture);
    gl.initTexture(texture);
  }
  return true;
}

/** Hands the driver every shader that `subject` needs under the lights of `scene`. Hidden parts are left out: they may never be shown. */
export function handOver(gl: WebGLRenderer, subject: Object3D, camera: Camera, scene: Scene, offscreen: boolean) {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(offscreen ? elsewhere : null);
  // Three visits hidden objects as well, and counts the lights of a subject that is not the scene a second time.
  const visible = Object.assign(Object.create(subject) as Object3D, {
    traverse: (visit: (object: Object3D) => void) => subject.traverseVisible(visit),
    traverseVisible: () => undefined,
  });
  const { uploads } = gateOf(gl);
  for (const material of gl.compile(visible, camera, scene)) {
    for (const value of Object.values(material)) {
      // What the card drew itself is there already, and a picture without an image has nothing to send yet.
      if (value instanceof Texture && value.image && !value.isRenderTargetTexture) uploads.add(value);
    }
  }
  gl.setRenderTarget(before);
}

/** Runs `task` once the shaders of `subject`, drawn as a scene of its own, are built. Returns how to call it off. */
export function whenBuilt(gl: WebGLRenderer, subject: Object3D, camera: Camera, task: () => void) {
  const startedAt = performance.now();
  const look = () => {
    if (isBuilt(gl) || performance.now() - startedAt > LONGEST_HOLD) task();
    else timer = window.setTimeout(look, POLL_MS);
  };
  handOver(gl, subject, camera, subject as Scene, true);
  let timer = window.setTimeout(look, POLL_MS);
  return () => window.clearTimeout(timer);
}

/** The same for work that changes how the scene is lit, such as a reflection probe. The picture is held until it is done. */
export function bakeWhenBuilt(gl: WebGLRenderer, subject: Object3D, camera: Camera, bake: () => void) {
  const gate = gateOf(gl);
  let isOver = false;
  const finish = () => {
    if (isOver) return;
    isOver = true;
    gate.pending -= 1;
    holdDrawing(gl);
  };
  gate.pending += 1;
  holdDrawing(gl);
  const callOff = whenBuilt(gl, subject, camera, () => { try { bake(); } finally { finish(); } });
  return () => { callOff(); finish(); };
}

/** Holds the picture while the shaders for a new `look` are built. */
export function useHoldFor(look: unknown) {
  const gl = useThree((state) => state.gl);
  useLayoutEffect(() => { holdDrawing(gl); }, [gl, look]);
}

/** Put it beside the parts of a scene that load together. Reports the first picture that has them in it, and again for each new `place`. */
export function WhenShown({ place, onShown }: { place?: string; onShown: () => void }) {
  const gl = useThree((state) => state.gl);
  useLayoutEffect(() => {
    const { waiting } = gateOf(gl);
    waiting.add(onShown);
    holdDrawing(gl);
    return () => { waiting.delete(onShown); };
  }, [gl, onShown, place]);
  return null;
}

/** Opens the gate when everything is built. `handOverPasses` adds the shaders of whatever is drawn over the scene. */
export function useDrawGate(offscreen: boolean, handOverPasses?: () => void) {
  const passes = useRef(handOverPasses);
  useLayoutEffect(() => { passes.current = handOverPasses; });
  useHoldFor(offscreen);
  // After the bodies and the camera have moved, and before anything draws.
  useFrame(({ gl, scene, camera }) => {
    const gate = gateOf(gl);
    if (gate.open) return;
    const isOverdue = performance.now() - gate.closedAt > LONGEST_HOLD;
    if (gate.pending && !isOverdue) return;
    if (gate.stale) {
      gate.stale = false;
      handOver(gl, scene, camera, scene, offscreen);
      passes.current?.();
      if (!isOverdue) return;
    }
    if (!isBuilt(gl) && !isOverdue) return;
    gate.open = true;
    const shown = [...gate.waiting];
    gate.waiting.clear();
    shown.forEach((report) => report());
  }, -0.5);
}

