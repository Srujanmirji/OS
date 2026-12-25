import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { DataTexture, FloatType, MathUtils, PlaneGeometry, RedFormat, ShaderMaterial } from 'three';
import { MOST_EVENTS, WINDOWS } from './activity';
import type { Activity } from './activity';
import { air, HORIZON } from './atmosphere';

/** The tower behind the Institute, as city.py builds it: ten storeys with one flat face towards the plaza. */
const FACE = { x: 17.93, z: -67.6, width: 11.42, low: 6.6, high: 31.6 } as const;
/** In front of the painted facade by enough for the depth buffer at this range. */
const PROUD = 0.14;
/** The order the windows light in: shuffled, but the same on every visit. */
function makeOrder() {
  const order = Float32Array.from({ length: MOST_EVENTS }, (_, i) => i);
  let seed = 2033;
  for (let i = MOST_EVENTS - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(seed / 2 ** 32 * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const texture = new DataTexture(order, WINDOWS.across, WINDOWS.up, RedFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
}

function makeFacade() {
  const geometry = new PlaneGeometry(FACE.width, FACE.high - FACE.low);
  const order = makeOrder();
  const material = new ShaderMaterial({
    uniforms: { uSky: air.sky, uLamps: air.lamps, uOrder: { value: order }, uLit: { value: 0 }, uToday: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vRay;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.);
        vRay = world.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vRay; uniform float uLit, uToday, uLamps; uniform highp sampler2D uOrder;
      ${HORIZON}
      void main() {
        const vec2 GRID = vec2(${WINDOWS.across}., ${WINDOWS.up}.);
        vec2 at = vUv * GRID, cell = floor(min(at, GRID - .5)), pane = abs(fract(at) - .5);
        // The newest work comes first in the count, so today's windows are the first ones.
        float rank = texture2D(uOrder, (cell + .5) / GRID).r;
        float lit = clamp(uLit - rank, 0., 1.), fresh = clamp(uToday - rank, 0., 1.);
        vec2 soft = fwidth(at);
        float glass = smoothstep(.40 + soft.x, .40 - soft.x, pane.x) * smoothstep(.36 + soft.y, .36 - soft.y, pane.y);
        vec3 wall = uSky[18] * .8, dark = mix(uSky[18] * .45, uSky[17], .35);
        vec3 lamp = mix(vec3(.62, .37, .17), vec3(1.5, .27, .02), fresh) * (.75 + .5 * fract(rank * .618)) * mix(1.7, 1., uLamps);
        vec3 color = mix(wall, mix(dark, lamp, lit), glass);
        float reach = length(vRay);
        color = mix(color, duskHorizon(vRay / reach), .16);
        gl_FragColor = vec4(color, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { geometry, material, order };
}

/** One lit window for each piece of public work on GitHub this week. The past day's are orange. */
export function ActivityTower({ activity: { week, today }, reducedMotion }: { activity: Activity; reducedMotion: () => boolean }) {
  const facade = useMemo(makeFacade, []);
  useEffect(() => () => {
    facade.order.dispose();
    facade.geometry.dispose();
    facade.material.dispose();
  }, [facade]);
  const { uLit, uToday } = facade.material.uniforms as Record<'uLit' | 'uToday', { value: number }>;
  useLayoutEffect(() => { uToday.value = Math.min(today, week); }, [today, week, uToday]);
  // They come on one after another, and new ones join while he watches.
  useFrame((_, delta) => {
    if (uLit.value !== week) uLit.value = reducedMotion() || Math.abs(week - uLit.value) < 0.05 ? week : MathUtils.damp(uLit.value, week, 1.4, Math.min(delta, 0.05));
  });
  return <mesh name="Activity_Tower" geometry={facade.geometry} material={facade.material} position={[FACE.x, (FACE.low + FACE.high) / 2, FACE.z + PROUD]} />;
}
