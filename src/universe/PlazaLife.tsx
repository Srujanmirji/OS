import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, MeshStandardMaterial,
  PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry,
} from 'three';
import type { Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air as outdoors } from './atmosphere';
import { lamps } from './buildings';
import { BULB, KETTLE } from './street';
import { soundscape } from '../sound/soundscape';
import type { Climate } from './climate';

type Clock = { value: number };

const MOTHS_PER_LAMP = 5;
const PUFFS = 7;
const LEAVES = 30;
const BIRDS = 9;

// The patrol circles between a lamp and the north-east trees, so it never
// passes over a path, a door, the signpost or the spawn point.
const PATROL_CENTRE = [9.1, -9.1] as const;
const PATROL_RADIUS = 3.4;
const PATROL_HEIGHT = 4;
const PATROL_TURN = 0.12;
const POOL_CLEARANCE = 0.08;

const OUTPUT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

/** Warmth from the nearest lamp globe. The four lamps mirror one another across both axes. */
const LAMP_LIGHT = /* glsl */ `
  float lampLight(vec3 p) {
    vec3 gap = vec3(abs(p.x) - ${Math.abs(lamps[0][0]).toFixed(2)}, p.y - 3.5, abs(p.z) - ${Math.abs(lamps[0][1]).toFixed(2)});
    return 1. / (1. + dot(gap, gap) * .55);
  }`;

/** Evenly scattered values from 0 to 1, the same on every visit. */
function seedsFor(count: number) {
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    seeds[i * 3] = ((i + 1) * 0.8191725) % 1;
    seeds[i * 3 + 1] = ((i + 1) * 0.6710436) % 1;
    seeds[i * 3 + 2] = ((i + 1) * 0.5497005) % 1;
  }
  return new InstancedBufferAttribute(seeds, 3);
}

export function instanced(shape: BufferGeometry, count: number) {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(shape.index);
  geometry.setAttribute('position', shape.getAttribute('position'));
  geometry.setAttribute('seed', seedsFor(count));
  geometry.instanceCount = count;
  return geometry;
}

function triangles(points: number[]) {
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
}

/** Drizzle and moths, which exist only where a lamp can light them, share one draw with the kettle's steam and the glow of the stall's bulb. */
function makeAir(time: Clock, dropsPerLamp: number, hasDrizzle: boolean) {
  const perLamp = dropsPerLamp + MOTHS_PER_LAMP;
  const geometry = instanced(new PlaneGeometry(1, 1), perLamp * lamps.length + PUFFS + 1);
  const home = new Float32Array(geometry.instanceCount * 3);
  lamps.forEach(([x, z], lamp) => {
    for (let i = 0; i < perLamp; i += 1) home.set([x, z, i < MOTHS_PER_LAMP ? 1 : 0], (lamp * perLamp + i) * 3);
  });
  for (let i = 0; i < PUFFS; i += 1) home.set([KETTLE[0], KETTLE[2], 2], (perLamp * lamps.length + i) * 3);
  home.set([BULB[0], BULB[2], 3], home.length - 3);
  geometry.setAttribute('home', new InstancedBufferAttribute(home, 3));
  const material = new ShaderMaterial({
    uniforms: { time, lamps: outdoors.lamps, drizzle: { value: Number(hasDrizzle) } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float lamps, drizzle; attribute vec3 seed, home; uniform float time;
      varying vec2 vCorner; varying float vLight, vHaze; varying vec3 vTint;
      ${LAMP_LIGHT}
      void main() {
        vCorner = position.xy * 2.;
        vTint = vec3(1., .69, .38);
        vHaze = home.z > 1.5 ? 3. : 1.;
        vec3 centre;
        vec4 view;
        if (home.z > 2.5) {
          view = viewMatrix * vec4(home.x, ${BULB[1].toFixed(2)}, home.y, 1.);
          view.xy += position.xy * .9;
          vLight = .5 * lamps;
        } else if (home.z > 1.5) {
          float rise = fract(seed.y + time * .22);
          centre = vec3(home.x + .3 * rise + .05 * sin(time * 1.1 + seed.x * 20. + rise * 5.), ${KETTLE[1].toFixed(2)} + rise * .62, home.y + .04 * sin(time * .9 + seed.z * 20.));
          view = viewMatrix * vec4(centre, 1.);
          view.xy += position.xy * (.1 + rise * .3);
          vTint = vec3(1., .93, .84);
          vLight = .12 * (.35 + .65 * lamps) * smoothstep(0., .15, rise) * (1. - rise);
        } else if (home.z > .5) {
          float turn = time * (.7 + seed.x) * (seed.y > .5 ? 1. : -1.) + seed.z * 40.;
          float reach = .42 + seed.y * .5 + .16 * sin(time * 1.7 + seed.x * 30.);
          centre = vec3(home.x + cos(turn) * reach, 3.5 + .38 * sin(time * 1.3 + seed.z * 20.), home.y + sin(turn * 1.13) * reach);
          view = viewMatrix * vec4(centre, 1.);
          float beat = .35 + .65 * abs(sin(time * 13. + seed.x * 9.));
          view.xy += position.xy * vec2(.06 * beat, .042);
          vLight = .75 * lamps;
        } else {
          float fall = fract(seed.y + time * (.28 + seed.x * .1));
          centre = vec3(home.x + (seed.x - .5) * 8., 5.8 * (1. - fall) + .1, home.y + (seed.z - .5) * 8.);
          centre.x += fall * .9 + .15 * sin(time * .6 + seed.z * 6.3);
          view = viewMatrix * vec4(centre, 1.);
          vec3 along = normalize((viewMatrix * vec4(.16, -1., 0., 0.)).xyz);
          vec3 across = normalize(cross(along, view.xyz));
          // Never thinner than about a pixel, or distant streaks would shimmer.
          float width = max(.011, -view.z * .0016);
          vLight = lampLight(centre) * .4 * (.011 / width * .6 + .4);
          vLight *= lamps * drizzle * smoothstep(0., .12, fall) * smoothstep(1., .92, fall) * smoothstep(2., 6., -view.z);
          view.xyz += along * position.y * .15 + across * position.x * width;
        }
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vCorner; varying float vLight, vHaze; varying vec3 vTint;
      void main() {
        float soft = pow(max(0., 1. - dot(vCorner, vCorner)), vHaze);
        gl_FragColor = vec4(vTint * vLight * soft, 1.);
        ${OUTPUT}
      }`,
  });
  return { geometry, material };
}

/** Real rain: streaks in a box that follows the camera, each one fixed to the ground it falls on. */
function makeRain(time: Clock, drops: number, amount: number, [r, g, b]: Climate['leaf']) {
  const geometry = instanced(new PlaneGeometry(1, 1), Math.round(drops * amount));
  const material = new ShaderMaterial({
    uniforms: { time, tint: { value: [r * 0.62, g * 0.68, b * 0.72] } }, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 seed; uniform float time;
      varying vec2 vCorner; varying float vFade;
      const vec3 BOX = vec3(26., 13., 26.);
      void main() {
        vCorner = position.xy * 2.;
        vec3 fall = vec3(-time * 1.5, -time * (9. + seed.x * 3.), 0.);
        // Wrapped around the camera, so a drop stays where it is in the world as the camera moves.
        vec3 centre = mod(seed * BOX * 7. + fall - cameraPosition, BOX) - BOX * .5 + cameraPosition;
        vec4 view = viewMatrix * vec4(centre, 1.);
        vec3 along = normalize((viewMatrix * vec4(.14, -1., 0., 0.)).xyz);
        vec3 across = normalize(cross(along, view.xyz));
        float width = max(.007, -view.z * .0013);
        vFade = smoothstep(.02, .2, centre.y) * smoothstep(1., 3., -view.z) * smoothstep(13., 9., -view.z);
        view.xyz += along * position.y * .55 + across * position.x * width;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vCorner; varying float vFade; uniform vec3 tint;
      void main() {
        gl_FragColor = vec4(tint, .30 * vFade * max(0., 1. - dot(vCorner, vCorner)));
        ${OUTPUT}
      }`,
  });
  return { geometry, material };
}

/** Fallen leaves that lie still, then skip along the stone when a gust reaches them. */
function makeLeaves(time: Clock, ambient: Climate['leaf']) {
  const geometry = instanced(triangles([
    0, 0, -0.085, -0.036, 0.014, -0.02, 0, 0, 0.075,
    -0.036, 0.014, -0.02, -0.03, 0.012, 0.035, 0, 0, 0.075,
    0, 0, -0.085, 0, 0, 0.075, 0.036, 0.014, -0.02,
    0.036, 0.014, -0.02, 0, 0, 0.075, 0.03, 0.012, 0.035,
  ]), LEAVES);
  const material = new ShaderMaterial({
    uniforms: { time, lamps: outdoors.lamps, ambient: { value: [...ambient] } }, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 seed; uniform float time, lamps; uniform vec3 ambient;
      varying vec3 vColor;
      ${LAMP_LIGHT}
      void main() {
        float phase = seed.z * 6.283;
        float gust = .5 + .5 * cos(time * .35 + phase);
        float travel = time * .25 + .7 * sin(time * .35 + phase);
        vec2 ground = mod(seed.xy * 20. + vec2(travel, travel * .35), 20.) - 10.;
        float edge = smoothstep(10., 9., max(abs(ground.x), abs(ground.y)));
        vec3 leaf = position * edge * (.75 + seed.x * .6);
        float tilt = sin(travel * 5. + phase) * 1.3 * gust, spin = phase + travel * 1.5;
        leaf.yz = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * leaf.yz;
        leaf.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * leaf.xz;
        float lift = .055 + .12 * abs(sin(tilt)) + .3 * gust * gust * abs(sin(time * 1.6 + phase));
        vec3 world = leaf + vec3(ground.x, lift, ground.y);
        vec3 albedo = mix(vec3(.24, .085, .035), vec3(.46, .22, .07), seed.x);
        vColor = albedo * (ambient + vec3(1., .7, .4) * lampLight(world) * 4. * lamps);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.); ${OUTPUT} }`,
  });
  return { geometry, material };
}

/** Its beak points along +X and its wings lie along Z. */
export const makeBird = () => triangles([
  0.42, 0, 0, -0.38, 0, -0.09, -0.38, 0, 0.09,
  0.2, 0, 0, -0.12, 0, 0, 0.02, 0, -0.46,
  0.02, 0, -0.46, -0.12, 0, 0, -0.2, 0, -0.95,
  0.2, 0, 0, 0.02, 0, 0.46, -0.12, 0, 0,
  0.02, 0, 0.46, -0.2, 0, 0.95, -0.12, 0, 0,
]);

/** A loose flock that crosses a different side of the sky each time, well above the skyline signs. */
function makeBirds(time: Clock) {
  const geometry = instanced(makeBird(), BIRDS);
  const material = new ShaderMaterial({
    uniforms: { time }, side: DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 seed; uniform float time;
      void main() {
        const float PERIOD = 44., LEAD = 2., CROSSING = 22.;
        float lap = floor(time / PERIOD);
        float progress = (time - lap * PERIOD - LEAD) / CROSSING;
        float shown = smoothstep(0., .06, progress) * smoothstep(1., .94, progress);
        float rank = float(gl_InstanceID), side = mod(rank, 2.) * 2. - 1., row = ceil(rank * .5);
        vec3 bird = position * shown;
        float glide = smoothstep(-.3, .5, sin(time * .8 + seed.x * 6.283));
        float beat = sin(time * 8. + seed.y * 6.283) * glide + .25;
        bird.y += beat * abs(position.z) * .55 * shown;
        bird.x += mix(-70., 70., progress) - row * 1.9 - seed.x * 1.1;
        bird.y += 18.5 + progress * 3. + seed.y * 1.4 + .3 * sin(time * .7 + seed.z * 6.283);
        bird.z += -54. + side * row * 1.5 + seed.z * 1.2 + 9. * sin(progress * 3.14);
        float turn = lap * 1.5708;
        bird.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * bird.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(bird, 1.);
      }`,
    fragmentShader: /* glsl */ `
      void main() { gl_FragColor = vec4(.012, .014, .03, 1.); ${OUTPUT} }`,
  });
  return { geometry, material };
}

/** Merges parts into one mesh, painting each with a flat colour. Frees the parts. */
export function mergePainted(parts: [BufferGeometry, string][]) {
  const color = new Color();
  for (const [part, paint] of parts) {
    color.set(paint);
    const { count } = part.getAttribute('position');
    part.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [color.r, color.g, color.b]).flat(), 3));
  }
  const merged = mergeGeometries(parts.map(([part]) => part));
  parts.forEach(([part]) => part.dispose());
  return merged;
}

/** Two ducted fans either side of a squat porcelain hull. Its nose points along +Z. */
function makeDrone() {
  const fans = [-0.43, 0.43].flatMap((x): [BufferGeometry, string][] => [
    [new TorusGeometry(0.2, 0.035, 5, 14).rotateX(Math.PI / 2).translate(x, 0.03, 0), '#e4e4e8'],
    [new CylinderGeometry(0.17, 0.17, 0.008, 12).translate(x, 0.03, 0), '#2a3040'],
    [new CylinderGeometry(0.045, 0.03, 0.1, 6).translate(x, 0.02, 0), '#15161a'],
  ]);
  const geometry = mergePainted([
    ...fans,
    [new SphereGeometry(0.25, 16, 10).scale(1, 0.62, 1.2), '#f5f5f7'],
    [new CylinderGeometry(0.256, 0.256, 0.05, 16, 1, true).scale(1, 1, 1.2).translate(0, -0.015, 0), '#1c3a63'],
    [new SphereGeometry(0.15, 10, 6).scale(1.15, 0.5, 0.6).translate(0, 0.03, 0.235), '#080808'],
    [new CylinderGeometry(0.1, 0.13, 0.07, 10).translate(0, -0.15, 0), '#15161a'],
    [new CylinderGeometry(0.008, 0.012, 0.2, 5).translate(0, 0.23, -0.14), '#15161a'],
    [new SphereGeometry(0.022, 6, 4).translate(0, 0.34, -0.14), '#ff6a00'],
  ]);
  return { geometry, material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }) };
}

/** Lens, faint beam and a pool on the stone. `glow` is brightness; `rim` fades silhouettes. */
function makeDroneLight() {
  const parts: [BufferGeometry, (y: number, radius: number) => number, number][] = [
    [new SphereGeometry(0.07, 10, 6).translate(0, -0.2, 0), () => 2.4, 0],
    [new ConeGeometry(1.15, PATROL_HEIGHT, 20, 5, true).translate(0, -PATROL_HEIGHT / 2 - 0.12, 0), (y) => 0.045 * Math.max(0, 1 + y / PATROL_HEIGHT) ** 1.5, 1],
    [new CircleGeometry(1.7, 24).rotateX(-Math.PI / 2).translate(0, POOL_CLEARANCE - PATROL_HEIGHT, 0), (_y, radius) => (radius < 0.1 ? 0.15 : 0), 0],
  ];
  for (const [part, glow, rim] of parts) {
    const position = part.getAttribute('position');
    const light = Array.from({ length: position.count }, (_, i) => [glow(position.getY(i), Math.hypot(position.getX(i), position.getZ(i))), rim]).flat();
    part.setAttribute('light', new Float32BufferAttribute(light, 2));
  }
  const geometry = mergeGeometries(parts.map(([part]) => part));
  parts.forEach(([part]) => part.dispose());
  const material = new ShaderMaterial({
    uniforms: { lamps: outdoors.lamps }, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec2 light; varying float vGlow; varying float vRim; varying vec3 vNormal, vView;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.);
        vGlow = light.x; vRim = light.y; vNormal = normalMatrix * normal; vView = view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying float vGlow; varying float vRim; varying vec3 vNormal, vView; uniform float lamps;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        gl_FragColor = vec4(vec3(1., .80, .52) * vGlow * mix(1., facing * facing, vRim) * lamps, 1.);
        ${OUTPUT}
      }`,
  });
  return { geometry, material };
}

/** Quiet movement for the plaza. Draws everything itself, adds no lights and casts no shadows. */
export function PlazaLife({ high, climate, reducedMotion }: { high: boolean; climate: Climate; reducedMotion: () => boolean }) {
  const drone = useRef<Group>(null);
  const rotor = useRef<ReturnType<typeof soundscape.hum> | null>(null);
  useEffect(() => {
    const hum = rotor.current = soundscape.hum('rotor', { x: PATROL_CENTRE[0], y: PATROL_HEIGHT, z: PATROL_CENTRE[1] });
    return () => {
      rotor.current = null;
      hum.stop();
    };
  }, []);
  useEffect(() => {
    const [x, y, z] = KETTLE;
    return soundscape.hum('kettle', { x, y, z }).stop;
  }, []);
  const time = useMemo<Clock>(() => ({ value: 0 }), []);
  const parts = useMemo(() => ({
    air: makeAir(time, high ? 150 : 60, climate.hasDrizzle),
    birds: makeBirds(time),
    drone: makeDrone(),
    droneLight: makeDroneLight(),
    // Phones have four draws to spend, so the smallest thing on screen goes.
    ...(high && { leaves: makeLeaves(time, climate.leaf) }),
    ...(climate.rain && { rain: makeRain(time, high ? 1400 : 500, climate.rain, climate.leaf) }),
  }), [high, time, climate]);
  useEffect(() => () => {
    for (const { geometry, material } of Object.values(parts)) {
      geometry.dispose();
      material.dispose();
    }
  }, [parts]);

  useFrame((_, delta) => {
    if (!reducedMotion()) time.value += Math.min(delta, 0.05);
    const group = drone.current;
    if (!group) return;
    const angle = 2.4 + time.value * PATROL_TURN;
    group.position.set(
      PATROL_CENTRE[0] + Math.cos(angle) * PATROL_RADIUS,
      PATROL_HEIGHT + 0.04 * Math.sin(time.value * 1.1),
      PATROL_CENTRE[1] + Math.sin(angle) * PATROL_RADIUS,
    );
    group.rotation.y = -angle;
    rotor.current?.move(group.position);
  });

  // Vertex shaders move the instances, so bounds taken at rest would cull them wrongly.
  return (
    <group name="Plaza_Life">
      <mesh {...parts.air} frustumCulled={false} />
      <mesh {...parts.birds} frustumCulled={false} />
      {parts.rain && <mesh {...parts.rain} frustumCulled={false} renderOrder={3} />}
      {parts.leaves && <mesh {...parts.leaves} frustumCulled={false} />}
      <group ref={drone}>
        <mesh {...parts.drone} />
        <mesh {...parts.droneLight} />
      </group>
    </group>
  );
}
