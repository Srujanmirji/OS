import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, MathUtils, ShaderMaterial } from 'three';
import type { Mesh } from 'three';
import type { Crowd } from '../presence/crowd';
import { soundscape } from '../sound/soundscape';
import { isHeld } from '../world/drawGate';
import { air } from './atmosphere';
import { instanced, makeBird } from './PlazaLife';

/** Seconds from the chime until all is as it was. */
const LASTS = 8;
/** The lamps as `lamps` lists them, by their turn on the way round. */
const TURN = [0, 1, 3, 2];
/** Each lamp swells three times, slowly, so nothing flashes. */
const ROUND = 1.9;
const ROUNDS = 3;

/** Birds that sat in the trees around the plaza and go up in a widening turn. */
function makeFlight(count: number) {
  const geometry = instanced(makeBird(), count);
  const since = { value: -1 };
  const material = new ShaderMaterial({
    uniforms: { since }, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 seed; uniform float since; varying float vLit;
      vec3 way(float t, float turn) {
        float out_ = 9.5 + seed.y * 3. + t * (1.5 + seed.z * 1.6) + t * t * .28;
        return vec3(cos(turn) * out_, 3.2 + seed.z * 1.6 + t * 1.5 + t * t * .3, sin(turn) * out_);
      }
      void main() {
        float t = since - seed.x * 1.1;
        float shown = smoothstep(0., .25, t) * smoothstep(${LASTS.toFixed(1)}, ${(LASTS - 2).toFixed(1)}, since);
        t = max(t, 0.);
        float start = float(gl_InstanceID) * 2.399, turn = start + t * .34;
        vec3 here = way(t, turn), ahead = normalize(way(t + .1, turn + .034) - here);
        vec3 side = normalize(cross(vec3(0., 1., 0.), ahead)), up = cross(ahead, side);
        vec3 bird = position * .62 * shown;
        bird.y += (sin(t * 21. + seed.y * 6.283) * .8 + .2) * abs(bird.z);
        vLit = smoothstep(4.5, 0., t);
        gl_Position = projectionMatrix * viewMatrix * vec4(here + ahead * bird.x + up * bird.y + side * bird.z, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float vLit;
      void main() {
        // Lit from below by the lamps at first, then dark against the sky.
        gl_FragColor = vec4(mix(vec3(.03, .034, .06), vec3(.95, .62, .34), vLit * .8), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { geometry, material, since };
}

/** What the plaza does when visitors chime together: the lamps swell one after another, and birds take flight. */
export function PlazaAnswer({ crowd, high, paused, reducedMotion }: { crowd: Crowd; high: boolean; paused: boolean; reducedMotion: () => boolean }) {
  const flight = useMemo(() => makeFlight(high ? 30 : 16), [high]);
  useEffect(() => () => {
    flight.geometry.dispose();
    flight.material.dispose();
  }, [flight]);
  const age = useRef(Infinity);
  const birds = useRef<Mesh>(null);
  useEffect(() => {
    if (paused) return;
    const forget = crowd.watch(({ kind }) => {
      if (kind !== 'pulse') return;
      age.current = 0;
      soundscape.answer(!reducedMotion());
    });
    return () => {
      forget();
      age.current = Infinity;
      air.wave.value.set(0, 0, 0, 0);
    };
  }, [crowd, paused, reducedMotion]);

  useFrame(({ gl }, delta) => {
    // Hidden until a chime, but shown while the picture is held, so that its shader is built with the rest.
    if (birds.current) birds.current.visible = isHeld(gl) || age.current !== Infinity;
    if (age.current === Infinity) {
      // A panel may have cut the answer short, and no bird may be left hanging in the air.
      flight.since.value = -1;
      return;
    }
    age.current += Math.min(delta, 0.1);
    const isOver = age.current >= LASTS;
    if (isOver) age.current = Infinity;
    const isStill = reducedMotion();
    TURN.forEach((turn, lamp) => {
      const at = age.current - turn * ROUND / 4;
      const swell = Math.sin(Math.PI * MathUtils.clamp(at / ROUND % 1, 0, 1)) ** 2 * (at > 0 && at < ROUND * ROUNDS ? 1 - at / ROUND / (ROUNDS + 1) : 0);
      air.wave.value.setComponent(lamp, isOver ? 0 : isStill ? 0.6 * Math.sin(Math.PI * age.current / LASTS) ** 2 : swell);
    });
    flight.since.value = isOver || isStill ? -1 : age.current;
  });

  return <mesh ref={birds} name="Plaza_Flight" geometry={flight.geometry} material={flight.material} frustumCulled={false} />;
}
