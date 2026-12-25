import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CircleGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, MathUtils, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soundscape } from '../sound/soundscape';
import { AURA_COLOR, auras } from './aura';
import type { Crowd } from './crowd';
import type { PlaceName } from './track';

type Ring = { x: number; y: number; z: number; aura: number; age: number; reach: number; lasts: number };

/** More at once would only blur into each other. The oldest gives way. */
const MOST = 14;
const REACH = 6.5;
const LASTS = 2.1;
/** The plaza's own answer: three wide rings from its middle, one after another. */
const ANSWER = { reach: 17, lasts: 4.2, apart: 0.7, aura: 1 };
/** Clear of the paving's own depth. */
const ABOVE = 0.05;
const EAR = 1.2;

/** A flat ring of light, and a low curtain that stands on its edge. Both are drawn at radius 1. */
function makeRings() {
  const shape = mergeGeometries([new CircleGeometry(1, 72).rotateX(-Math.PI / 2), new CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0)].map((part) => part.toNonIndexed()));
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', shape.getAttribute('position'));
  geometry.setAttribute('normal', shape.getAttribute('normal'));
  /** Centre and radius. */
  const at = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  /** Colour, how clear, and how high the curtain stands. */
  const look = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('at', at);
  geometry.setAttribute('look', look);
  geometry.instanceCount = 0;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 at; attribute vec3 look; varying vec3 vLook; varying float vIn, vUp, vFlat;
      void main() {
        vLook = look; vUp = position.y; vFlat = abs(normal.y);
        vIn = (1. - length(position.xz)) * at.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at.x + position.x * at.w, at.y + position.y * look.z, at.z + position.z * at.w, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLook; varying float vIn, vUp, vFlat;
      ${AURA_COLOR}
      void main() {
        // Soft on both sides of its line, with a faint wake.
        float ground = .75 * smoothstep(0., .1, vIn) * exp(-vIn * 5.5) + .07 * exp(-vIn * .9);
        float curtain = .3 * pow(max(0., 1. - vUp), 2.5);
        gl_FragColor = vec4(auraColor(vLook.x) * 1.15, vLook.y * mix(curtain, ground, step(.5, vFlat)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { geometry, material, at, look, dispose() { geometry.dispose(); material.dispose(); } };
}

/** Shows and sounds every chime in the place he is in. Always there, so the first one does not wait for its shader. */
export function Rings({ crowd, place, groundAt, paused, reducedMotion }: { crowd: Crowd; place: PlaceName; paused: boolean; groundAt: (x: number, z: number) => number; reducedMotion: () => boolean }) {
  const model = useMemo(makeRings, []);
  useEffect(() => () => model.dispose(), [model]);
  const rings = useRef<Ring[]>([]);

  useEffect(() => {
    // While the world stands still nobody sees or hears a chime, and none may wait to be shown later.
    if (paused) return;
    const add = (ring: Omit<Ring, 'y'>) => {
      rings.current.push({ ...ring, y: groundAt(ring.x, ring.z) + ABOVE });
      if (rings.current.length > MOST) rings.current.shift();
    };
    const forget = crowd.watch((moment) => {
      if (moment.kind === 'pulse') {
        if (place === 'plaza') for (let i = 0; i < (reducedMotion() ? 1 : 3); i += 1) add({ x: 0, z: 0, aura: ANSWER.aura, age: -i * ANSWER.apart, reach: ANSWER.reach, lasts: ANSWER.lasts });
        return;
      }
      if (moment.place !== place) return;
      const { x, z, aura } = moment;
      add({ x, z, aura, age: 0, reach: REACH, lasts: LASTS });
      soundscape.bell(auras[aura]!.note, { x, y: groundAt(x, z) + EAR, z });
    });
    return () => {
      forget();
      rings.current = [];
    };
  }, [crowd, place, groundAt, paused, reducedMotion]);

  useFrame((_, delta) => {
    const all = rings.current;
    if (!all.length && !model.geometry.instanceCount) return;
    const isStill = reducedMotion();
    for (const ring of all) ring.age += Math.min(delta, 0.1);
    rings.current = all.filter(({ age, lasts }) => age < lasts);
    let count = 0;
    for (const { x, y, z, aura, age, reach, lasts } of rings.current) {
      if (age < 0) continue;
      const share = age / lasts;
      // With reduced motion it does not travel. It comes and goes softly where it is.
      const radius = isStill ? reach * 0.3 : MathUtils.lerp(0.25, reach, 1 - (1 - share) ** 2.4);
      const clear = isStill ? Math.sin(Math.PI * share) * 0.7 : MathUtils.smoothstep(share, 0, 0.06) * (1 - share) ** 1.4;
      model.at.setXYZW(count, x, y, z, radius);
      model.look.setXYZ(count, aura, clear, 0.75 * (1 - share * 0.6));
      count += 1;
    }
    model.geometry.instanceCount = count;
    if (count) model.at.needsUpdate = model.look.needsUpdate = true;
  });

  return <mesh name="Chime_Rings" geometry={model.geometry} material={model.material} frustumCulled={false} renderOrder={3} />;
}
