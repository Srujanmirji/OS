import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BackSide, BoxGeometry, CircleGeometry, Color, HalfFloatType, IcosahedronGeometry,
  InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NoBlending, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget,
} from 'three';
import type { DirectionalLight, PointLight, Texture, WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { air, fillAir, makeNoise, SKY } from './atmosphere';
import { bakeWhenBuilt, isHeld } from '../world/drawGate';
import { drawsInSoftware } from '../world/gpu';
import { buildings, lamps } from './buildings';
import { wetStone } from './campusMaterials';
import { setCampusLights } from './campusTextures';
import type { Climate } from './climate';
import { doorLights, placeDoorLight } from './entranceStage';
import { still } from './shadowLayers';
import { StillShadows } from './StillShadows';

const SKY_RADIUS = 130;
const LANTERN = 3.5;

function makeSky(plain: boolean) {
  // Each pixel works out its own colour, so twenty flat faces do for a dome. The middle of each is still as far off as the city needs.
  const sky = new Mesh(new IcosahedronGeometry(SKY_RADIUS * 1.27), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, defines: plain ? {} : { CLOUDS: '' },
    uniforms: { uNoise: air.noise, uTime: air.time, uSky: air.sky },
    vertexShader: `varying vec3 vDirection;
      void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vDirection; ${SKY}
      void main() {
        gl_FragColor = vec4(duskSky(normalize(vDirection)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.name = 'Dusk_Sky';
  sky.frustumCulled = false;
  return sky;
}

/** Wet ground, lit facades and lamps for the reflection probe. Metal and glass need something to catch. */
function addProbeCampus(scene: Scene, { probeGround, probeWall, lamps: level }: Climate) {
  const add = (mesh: Mesh<BoxGeometry | CircleGeometry | SphereGeometry, MeshBasicMaterial>, x: number, y: number, z: number, facing = 0) => {
    mesh.position.set(x, y, z);
    mesh.rotation.y = facing;
    scene.add(mesh);
  };
  add(new Mesh(new CircleGeometry(SKY_RADIUS, 24).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: probeGround })), 0, 0, 0);
  for (const { position: [x, , z], size: [width, height, depth], facing } of buildings) {
    add(new Mesh(new BoxGeometry(width, height, depth), new MeshBasicMaterial({ color: probeWall })), x, height / 2, z, facing);
    add(new Mesh(new BoxGeometry(width * 0.7, 1.6, depth + 0.2), new MeshBasicMaterial({ color: new Color(1.5, 0.74, 0.28).multiplyScalar(0.15 + 0.85 * level) })), x, 2.6, z, facing);
  }
  for (const [x, z] of lamps) add(new Mesh(new SphereGeometry(0.45, 10, 8), new MeshBasicMaterial({ color: new Color(9, 5, 2.2).multiplyScalar(0.02 + 0.98 * level) })), x, LANTERN, z);
}

/** The dusk dome. `probe` also bakes reflections from it, which costs every lit pixel a lookup. */
function Sky({ probe: bakes, climate, reducedMotion }: { probe: boolean; climate: Climate; reducedMotion: () => boolean }) {
  const { camera, gl, scene } = useThree();
  const sky = useMemo(() => makeSky(drawsInSoftware(gl)), [gl]);
  useLayoutEffect(() => {
    const noise = makeNoise();
    air.noise.value = noise;
    return () => {
      air.noise.value = null;
      noise.dispose();
    };
  }, []);
  useEffect(() => () => {
    sky.geometry.dispose();
    sky.material.dispose();
  }, [sky]);
  // First, so the reflections below are baked under the new sky.
  useLayoutEffect(() => {
    fillAir(climate);
    setCampusLights();
    still.version += 1;
  }, [climate]);
  useLayoutEffect(() => {
    if (!bakes) return;
    const probeScene = new Scene();
    const dome = new Mesh(sky.geometry, sky.material);
    addProbeCampus(probeScene, climate);
    const props = [...probeScene.children] as Mesh<BoxGeometry, MeshBasicMaterial>[];
    probeScene.add(dome);
    let probe: WebGLRenderTarget | null = null;
    const callOff = bakeWhenBuilt(gl, probeScene, camera, () => {
      const generator = new PMREMGenerator(gl);
      probe = generator.fromScene(probeScene, 0, 0.1, SKY_RADIUS * 2, { position: new Vector3(0, 1.8, 0) });
      generator.dispose();
      scene.environment = probe.texture;
      scene.environmentIntensity = 0.6;
    });
    return () => {
      callOff();
      for (const { geometry, material } of props) {
        geometry.dispose();
        material.dispose();
      }
      if (!probe) return;
      scene.environment = null;
      probe.dispose();
    };
  }, [bakes, camera, climate, gl, scene, sky]);
  useFrame((_, delta) => {
    if (!reducedMotion()) air.time.value += Math.min(delta, 0.05);
  });
  return <primitive object={sky} />;
}

/** A halo and a dusty cone of light on one upright card per lamp. Neither has an edge to give it away. */
function makeLampGlow() {
  const card = new PlaneGeometry(7, 5.4).translate(0, -0.9, 0);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(card.index);
  geometry.setAttribute('position', card.getAttribute('position'));
  geometry.setAttribute('home', new InstancedBufferAttribute(new Float32Array(lamps.flat()), 2));
  geometry.instanceCount = lamps.length;
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uNoise: air.noise, uTime: air.time, uLamps: air.lamps, uWave: air.wave },
    vertexShader: /* glsl */ `
      attribute vec2 home; varying vec2 vAt; varying float vFade; varying vec2 vHome; varying float vWave; uniform vec4 uWave;
      void main() {
        vAt = position.xy; vHome = home; vWave = uWave[gl_InstanceID];
        vec3 centre = vec3(home.x, ${LANTERN.toFixed(1)}, home.y);
        vec2 away = cameraPosition.xz - centre.xz;
        vec3 side = normalize(vec3(away.y, 0., -away.x));
        vFade = smoothstep(1.2, 5., length(away));
        gl_Position = projectionMatrix * viewMatrix * vec4(centre + side * position.x + vec3(0., position.y, 0.), 1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vAt, vHome; varying float vFade, vWave; uniform sampler2D uNoise; uniform float uTime, uLamps;
      void main() {
        float far = length(vAt);
        float halo = .32 / (1. + far * far * 16.) * smoothstep(1.7, .2, far);
        float drop = max(-vAt.y, 0.);
        float spread = vAt.x / (.16 + drop * .56);
        float dust = texture2D(uNoise, vAt * .13 + vHome + vec2(uTime * .006, uTime * .011)).r;
        float cone = exp(-spread * spread * 1.6) * smoothstep(.05, .5, drop) * smoothstep(3.55, 1.6, drop) / (1. + drop * .8);
        gl_FragColor = vec4(vec3(1., .60, .28) * (halo + cone * .125 * (.45 + dust)) * vFade * (uLamps + vWave * 2.4), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { geometry, material };
}

/** Light from the lamps. The campus model holds the posts and lanterns. */
function Lamps({ lit, plain, level }: { lit: boolean; plain: boolean; level: number }) {
  const glow = useMemo(makeLampGlow, []);
  useEffect(() => () => {
    glow.geometry.dispose();
    glow.material.dispose();
  }, [glow]);
  const lights = useRef<(PointLight | null)[]>([]);
  useFrame(() => {
    lights.current.forEach((light, index) => { if (light) light.intensity = 64 * (level + air.wave.value.getComponent(index)); });
  });
  return (
    <>
      {!plain && <mesh {...glow} frustumCulled={false} renderOrder={2} />}
      {lit && lamps.map(([x, z], index) => (
        <pointLight ref={(light) => { lights.current[index] = light; }} key={`${x},${z}`} position={[x, 3.3, z]} color="#ffc695" intensity={64 * level} distance={18} />
      ))}
    </>
  );
}

/** The sky and every light outdoors, as the climate has them. The number of lights never changes, or each shader would be built again. */
export function Dusk({ high, climate, reducedMotion }: { high: boolean; climate: Climate; reducedMotion: () => boolean }) {
  const plain = useThree(({ gl }) => drawsInSoftware(gl));
  const moon = useRef<DirectionalLight>(null);
  const { key, fill, haze, plainFog } = climate;
  const { above, below, level } = climate.hemisphere[high ? 'high' : 'low'];
  return (
    <>
      {plain ? <fog attach="fog" args={[plainFog, 24, 170]} /> : <fogExp2 attach="fog" args={['#cfd3ea', haze]} />}
      <Sky probe={high} climate={climate} reducedMotion={reducedMotion} />
      <hemisphereLight color={above} groundColor={below} intensity={level} />
      <directionalLight
        ref={moon} position={key.position} color={key.color} intensity={high ? key.high : key.low}
        castShadow={high} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.05} shadow-radius={4}
        shadow-camera-left={-28} shadow-camera-right={28} shadow-camera-top={28} shadow-camera-bottom={-28} shadow-camera-far={80}
      />
      {high && <StillShadows light={moon} />}
      {!plain && <directionalLight position={fill.position} color={fill.color} intensity={fill.level} />}
      <Lamps lit={high} plain={plain} level={climate.lamps} />
      {high && buildings.map(({ id }) => (
        <pointLight key={id} color="#ffd0a3" distance={11} ref={(light: PointLight) => {
          placeDoorLight(id, light);
          doorLights.set(id, light);
          return () => { doorLights.delete(id); };
        }} />
      ))}
    </>
  );
}

/** Pulls a reflection out towards the viewer, as rough wet paving does. Each tap reads the mip that spans the gap to the next. */
function makeStreaks(mirror: Texture) {
  const target = new WebGLRenderTarget(512, 256, { type: HalfFloatType, depthBuffer: false });
  const material = new ShaderMaterial({
    depthTest: false, depthWrite: false, blending: NoBlending, uniforms: { mirror: { value: mirror } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D mirror;
      void main() {
        vec3 sum = vec3(0.); float total = 0.;
        for (int i = -10; i <= 10; i++) {
          // A bright core with long tails.
          float weight = 1. / (1. + float(i * i) * .16);
          sum += weight * min(textureLod(mirror, vUv + vec2(0., float(i) * .0125), 2.7).rgb, 24.);
          total += weight;
        }
        gl_FragColor = vec4(sum / total, 1.);
      }`,
  });
  const quad = new FullScreenQuad(material);
  return {
    texture: target.texture,
    draw(gl: WebGLRenderer) {
      gl.setRenderTarget(target);
      quad.render(gl);
    },
    dispose() {
      target.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}

/**
 * Draws the plaza from below the ground for the wet stone to sample.
 * Mount it after the player so it runs once the follow camera has moved.
 */
export function WetStoneMirror() {
  const target = useMemo(() => new WebGLRenderTarget(1024, 512, {
    type: HalfFloatType, samples: 2, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
  }), []);
  const streaks = useMemo(() => makeStreaks(target.texture), [target]);
  const mirror = useMemo(() => ({ camera: new PerspectiveCamera(), direction: new Vector3() }), []);

  useEffect(() => {
    wetStone.map.value = target.texture;
    wetStone.streaks.value = streaks.texture;
    wetStone.mirrored.value = 1;
    return () => {
      wetStone.map.value = wetStone.streaks.value = null;
      wetStone.mirrored.value = 0;
      streaks.dispose();
      target.dispose();
    };
  }, [streaks, target]);

  useFrame(({ gl, scene, camera }) => {
    const { ground, dry, tiers: { high: fine, low: coarse } } = wetStone;
    if (!ground.length || isHeld(gl)) return;
    const { camera: below, direction } = mirror;
    camera.updateMatrixWorld();
    camera.getWorldDirection(direction);
    below.projectionMatrix.copy(camera.projectionMatrix);
    below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z);
    below.lookAt(below.position.x + direction.x, below.position.y - direction.y, below.position.z + direction.z);
    below.updateMatrixWorld();
    wetStone.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);

    const previous = gl.getRenderTarget();
    const updateShadows = gl.shadowMap.autoUpdate;
    // Streaks and ripples hide the finer leaves and mouldings, which are most of the campus.
    if (fine && coarse) [fine.visible, coarse.visible] = [false, true];
    for (const thing of [...ground, ...dry]) thing.visible = false;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, below);
    streaks.draw(gl);
    gl.setRenderTarget(previous);
    gl.shadowMap.autoUpdate = updateShadows;
    for (const thing of [...ground, ...dry]) thing.visible = true;
    if (fine && coarse) [fine.visible, coarse.visible] = [true, false];
  });
  return null;
}
