import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, use, useCallback, useContext, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BackSide, Color, Group, Mesh, PMREMGenerator, PointLight, SpotLight, Vector3 } from 'three';
import type { Material, Scene, ShaderMaterial, Texture, WebGLRenderTarget } from 'three';
import { bakeWhenBuilt, useHoldFor } from '../../world/drawGate';
import { drawsInSoftware } from '../../world/gpu';
import { StudioAsset } from '../../world/StudioAsset';
import { DaylightContext, resetPanes, setDaylight } from './daylight';
import { forgetRoom, loadRoom } from './shellFiles';
import type { RoomFiles, RoomManifest } from './shellFiles';
import { makeMaterial, makePlace, prepareLight } from './shellMaterials';
import type { Tier } from './shellMaterials';

/** Pictures for the boards the Blender script made with `room.print`, by name. The caller owns and disposes them. */
export type Prints = Readonly<Record<string, Texture>>;

const EYE = 1.5;
const SHADOW_PX = 1024;

function makeLights({ lights }: RoomManifest, high: boolean) {
  const group = new Group();
  for (const { kind, position, color, candela, target, angle, penumbra, key } of lights) {
    if (kind === 'point') {
      const light = new PointLight(new Color(...color), candela);
      light.position.set(...position);
      group.add(light);
      continue;
    }
    const light = new SpotLight(new Color(...color), candela, 0, angle, penumbra);
    light.position.set(...position);
    if (target) light.target.position.set(...target);
    light.castShadow = high && Boolean(key);
    light.shadow.mapSize.set(SHADOW_PX, SHADOW_PX);
    light.shadow.camera.near = 0.5;
    light.shadow.camera.far = 12;
    light.shadow.normalBias = 0.02;
    light.shadow.radius = 6;
    group.add(light, light.target);
  }
  return group;
}

/** Puts this visit's materials on the cached meshes. They cast no shadow: the lightmap already holds theirs. */
function dress(room: RoomManifest, files: RoomFiles, tier: Tier, anisotropy: number, prints: Prints) {
  const place = makePlace(room.id);
  const materials = new Map<string, Material>();
  const meshes: Mesh[] = [];
  prepareLight(files.light);
  files.scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { finish: finishName, print: board } = object.userData as { finish: string; print?: string };
    const finish = room.finishes[finishName];
    if (!finish) throw new Error(`${room.id} has no finish called ${finishName}.`);
    const key = board ? `Print ${board}` : finishName;
    const material = materials.get(key)
      ?? makeMaterial(key, finish, files, tier, anisotropy, place, board ? prints[board] : undefined);
    materials.set(key, material);
    object.material = material;
    object.receiveShadow = true;
    meshes.push(object);
  });
  return { place, materials: [...materials.values()], meshes };
}

/** What the finished room looks like from its middle: reflections for the room, soft light for the visitor. */
function useReflections(group: { current: Group | null }, enabled: boolean, look: unknown) {
  const { camera, gl, scene } = useThree();
  useLayoutEffect(() => {
    const room = group.current;
    if (!enabled || !room) return;
    let probe: WebGLRenderTarget | null = null;
    const { environment, environmentIntensity } = scene;
    const callOff = bakeWhenBuilt(gl, room, camera, () => {
      const generator = new PMREMGenerator(gl);
      room.updateWorldMatrix(true, true);
      probe = generator.fromScene(room as unknown as Scene, 0, 0.1, 40, { size: 128, position: room.localToWorld(new Vector3(0, EYE, 0)) });
      generator.dispose();
      scene.environment = probe.texture;
      scene.environmentIntensity = 1;
    });
    return () => {
      callOff();
      if (!probe) return;
      if (scene.environment === probe.texture) Object.assign(scene, { environment, environmentIntensity });
      probe.dispose();
    };
  }, [camera, enabled, gl, group, look, scene]);
}

function Shell({ room, high, prints, onReady }: { room: RoomManifest; high: boolean; prints: Prints; onReady: () => void }) {
  const files = use(loadRoom(room, high));
  const gl = useThree((state) => state.gl);
  const software = drawsInSoftware(gl);
  const group = useRef<Group>(null);
  const look = useMemo(() => dress(
    room, files, software ? 'plain' : high ? 'high' : 'low', Math.min(high ? 8 : 4, gl.capabilities.getMaxAnisotropy()), prints,
  ), [files, gl, high, prints, room, software]);
  const lights = useMemo(() => makeLights(room, high), [high, room]);
  useLayoutEffect(() => {
    const [width, height, depth] = room.size;
    const { uLamp, uProbe, uRoomMin, uRoomMax } = look.place;
    uLamp.value.set(0, height - 0.4, 0);
    uProbe.value.set(0, EYE, 0);
    uRoomMin.value.set(-width / 2, 0, -depth / 2);
    uRoomMax.value.set(width / 2, height, depth / 2);
    group.current?.updateWorldMatrix(true, false);
    const { uPaneFrom, uPaneTo } = look.place;
    resetPanes(room.id, look.place);
    for (const value of [uLamp.value, uProbe.value, uRoomMin.value, uRoomMax.value, ...uPaneFrom.value, ...uPaneTo.value]) group.current?.localToWorld(value);
  }, [look, room]);
  const daylight = useContext(DaylightContext);
  useLayoutEffect(() => setDaylight(look.place, daylight), [look, daylight]);
  // The hour changes what there is to reflect.
  useReflections(group, !software, useMemo(() => ({ look, daylight }), [look, daylight]));
  useHoldFor(look);
  useLayoutEffect(onReady, [onReady]);
  // The files stay cached, so the next visit uploads them again without a download.
  useEffect(() => () => {
    look.materials.forEach((material) => material.dispose());
    look.meshes.forEach(({ geometry }) => geometry.dispose());
    files.light.dispose();
    Object.values(files.maps).forEach((texture) => texture.dispose());
  }, [files, look]);
  useEffect(() => () => lights.children.forEach((light) => { if (light instanceof SpotLight) light.dispose(); }), [lights]);
  return (
    <>
      <group ref={group}><primitive object={files.scene} /></group>
      <primitive object={lights} />
    </>
  );
}

/** Bare walls and the boards, for the moment before the files arrive and in case they never do. */
export function PlainRoom({ room: { size: [width, height, depth], prints: boards }, prints }: { room: RoomManifest; prints: Prints }) {
  return (
    <>
      <hemisphereLight args={['#ffe8cf', '#7a6a5c', 1.6]} />
      <pointLight position={[0, height - 0.6, 0]} color="#ffd3a1" intensity={30} />
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#8d8377" roughness={0.95} side={BackSide} />
      </mesh>
      {Object.entries(boards).map(([name, { position: [x, y, z], yaw, width: w, height: h }]) => (
        <mesh key={name} position={[x + Math.sin(yaw) * 0.02, y, z + Math.cos(yaw) * 0.02]} rotation-y={yaw}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={prints[name] ?? null} color={prints[name] ? '#ffffff' : '#3a3632'} />
        </mesh>
      ))}
    </>
  );
}

/** Seconds a visitor may wait in the dark before the bare room has to do, and seconds the dark takes to lift. */
const LONGEST_WAIT = 6;
const LIFT = 0.45;
const NIGHT = { uniforms: { uStrength: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false };
const nightVertex = 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }';
const nightFragment = /* glsl */ `
  uniform float uStrength;
  void main() {
    gl_FragColor = vec4( .007, .0075, .0116, uStrength );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** On a slow line the fade from the plaza would lift before the room is there. This holds the night until it is. */
function Night({ ready }: { ready: { readonly current: boolean } }) {
  const mesh = useRef<Mesh>(null);
  const wait = useRef({ seconds: 0, strength: 1, isOver: false });
  useFrame((_, delta) => {
    if (!mesh.current) return;
    const state = wait.current;
    const step = Math.min(delta, 0.1);
    if (ready.current && !state.isOver) {
      // Files that came ahead of the visitor need no cover. Late ones replace the bare room behind it.
      Object.assign(state, { isOver: true, strength: state.seconds > 0 ? 1 : 0 });
    } else if (state.isOver || state.seconds > LONGEST_WAIT) {
      state.strength = Math.max(0, state.strength - step / LIFT);
    }
    if (!state.isOver) state.seconds += delta;
    mesh.current.visible = state.strength > 0;
    (mesh.current.material as ShaderMaterial).uniforms.uStrength!.value = state.strength;
  });
  return (
    <mesh ref={mesh} visible={false} frustumCulled={false} renderOrder={1000}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial args={[NIGHT]} vertexShader={nightVertex} fragmentShader={nightFragment} />
    </mesh>
  );
}

const NO_PRINTS: Prints = {};
const ignore = () => undefined;

/**
 * A room modelled and baked in Blender. It brings its own lights and reflections, so put nothing else that
 * shines in the scene. Keep `prints` stable between renders: a new object dresses the room again.
 */
export function RoomShell({ room, high, prints = NO_PRINTS, onFailure = ignore }: {
  room: RoomManifest; high: boolean; prints?: Prints; onFailure?: () => void;
}) {
  // A new quality loads behind the current one, so the visitor never sees the bare room again.
  const tier = useDeferredValue(high);
  const ready = useRef(false);
  const settle = useCallback(() => { ready.current = true; }, []);
  const plain = <PlainRoom room={room} prints={prints} />;
  return (
    <>
      <StudioAsset fallback={plain} onFailure={() => { settle(); forgetRoom(room, tier); onFailure(); }}>
        <Suspense fallback={plain}><Shell room={room} high={tier} prints={prints} onReady={settle} /></Suspense>
      </StudioAsset>
      <Night ready={ready} />
    </>
  );
}
