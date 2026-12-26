import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { PlaneGeometry, SkinnedMesh, Sphere, Vector3 } from 'three';
import type { Group, Material, Mesh, Object3D, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isHeld, useHoldFor } from '../world/drawGate';
import { PictureLoader } from '../world/PictureLoader';
import { wetStone } from './campusMaterials';
import { moveSeller, SELLER_BONES } from './sellerMotion';
import type { SellerBones } from './sellerMotion';
import { MOVING_CASTER, still, STILL_CASTER } from './shadowLayers';
import { autoAt, inAuto } from './ride';
import type { Auto } from './ride';
import { AUTO, STALL } from './street';
import { makeShade, makeStreetGlass, makeStreetMaterial } from './streetMaterial';

// The site allows no data: files, so even the smallest one must stay a file.
const files = import.meta.glob<string>('../../art/exports/universe/street/*.{glb,webp}', { eager: true, query: '?url&no-inline', import: 'default' });
const file = (name: string) => {
  const url = files[`../../art/exports/universe/street/${name}`];
  if (!url) throw new Error(`The street has no ${name}.`);
  return url;
};
const readMeshopt = (loader: GLTFLoader) => { loader.setMeshoptDecoder(MeshoptDecoder); };

/** In the order their pictures are listed below. */
const THINGS = ['auto', 'stall', 'seller'] as const;
const models = ['auto.glb', 'auto-glass.glb', 'stall.glb', 'stall-glass.glb', 'seller.glb'].map(file);
/** Relief and roughness only pay off beside reflections, so Low has one picture for each thing, with its shading in it. */
const kindsFor = (high: boolean) => (high ? ['d', 'arm', 'n'] : ['low']);
const picturesFor = (high: boolean) => THINGS.flatMap((name) => kindsFor(high).map((kind) => file(`${name}-${kind}.webp`)));

function useStreet(high: boolean) {
  useLoader.preload(GLTFLoader, models, readMeshopt);
  const pictures = useMemo(() => picturesFor(high), [high]);
  useLoader.preload(PictureLoader, pictures);
  return { gltfs: useLoader(GLTFLoader, models, readMeshopt), pictures: useLoader(PictureLoader, pictures) };
}

/** Goes in a `HoldScene` of its own, so that a missing street file never spoils the wait for the campus. */
export function StreetArrival({ high }: { high: boolean }) {
  const [first] = useState(high);
  useStreet(first);
  return null;
}

/** Kept out of the wet mirror, which would otherwise draw all of this twice. */
function dry(thing: Object3D | null) {
  if (thing) wetStone.dry.add(thing);
  return () => { if (thing) wetStone.dry.delete(thing); };
}

/** Metres from the camera at which the full model comes in. It goes again a little farther off, so it never flickers. */
const NEAR = { high: 13, low: 8.5 };
const SLACK = 1;
const centre = new Vector3();

/** Calls `show` whenever he comes near or goes away. After a change of `look` everything is shown until the picture opens, so its shaders are built while it is held. */
function useNear(place: () => { x: number; z: number }, high: boolean, look: Material, show: (near: boolean, far: boolean) => void) {
  const was = useRef<boolean | null>(null);
  const latest = useRef(show);
  useLayoutEffect(() => { latest.current = show; });
  useLayoutEffect(() => { was.current = null; latest.current(true, true); }, [look]);
  useFrame(({ gl, camera }) => {
    if (isHeld(gl)) return;
    const isNear = centre.set(place().x, 1, place().z).distanceTo(camera.position) < NEAR[high ? 'high' : 'low'] + (was.current ? SLACK : 0);
    if (isNear === was.current) return;
    was.current = isNear;
    latest.current(isNear, !isNear);
  });
}

/** One of the shapes in a GLB, at the size it was packed from. */
function Part({ gltf, name, material, caster = false }: { gltf: GLTF; name: string; material: Material; caster?: boolean }) {
  const node = gltf.scene.getObjectByName(name) as Mesh | undefined;
  if (!node) throw new Error(`The street model has no ${name}.`);
  return (
    <mesh
      geometry={node.geometry} material={material} position={node.position} scale={node.scale} receiveShadow={!caster && !material.transparent} castShadow={caster}
      // The camera never sees this layer, so the shadow stays the same however far off he is.
      ref={caster ? (mesh) => { mesh?.layers.set(STILL_CASTER); } : undefined} name={caster ? 'caster' : undefined}
    />
  );
}

const stallPlace = () => ({ x: STALL.position[0], z: STALL.position[2], yaw: STALL.yaw });

function Prop({ name, place, isMoving = () => false, high, solidGltf, glassGltf, pictures, glass }: {
  name: 'auto' | 'stall'; place: () => { x: number; z: number; yaw: number }; isMoving?: () => boolean; high: boolean; solidGltf: GLTF; glassGltf: GLTF; pictures: readonly Texture[]; glass: Material;
}) {
  const anisotropy = useThree(({ gl }) => gl.capabilities.getMaxAnisotropy());
  const material = useMemo(() => makeStreetMaterial(pictures, high, anisotropy), [pictures, high, anisotropy]);
  useEffect(() => () => material.dispose(), [material]);
  const near = useRef<Group>(null);
  const far = useRef<Group>(null);
  useNear(place, high, material, (isNear, isFar) => { near.current!.visible = isNear; far.current!.visible = isFar; });
  const whole = useRef<Group>(null);
  useLayoutEffect(() => dry(whole.current), []);
  useFrame(() => {
    const { x, z, yaw } = place();
    whole.current!.position.set(x, 0, z);
    whole.current!.rotation.y = yaw;
    // Its shadow leaves the ones that are drawn once, for as long as it drives.
    const shadow = whole.current!.getObjectByName('caster');
    const layer = isMoving() ? MOVING_CASTER : STILL_CASTER;
    if (!shadow || shadow.layers.isEnabled(layer)) return;
    shadow.layers.set(layer);
    still.version += 1;
  }, -1.5);
  return (
    <group name={name} ref={whole}>
      {/* Both start shown, so that everything they need is ready before the first picture. */}
      <group ref={near}>
        <Part gltf={solidGltf} name={high ? name : `${name}_mid`} material={material} />
        <Part gltf={glassGltf} name={`${name}_glass`} material={glass} />
      </group>
      <group ref={far}><Part gltf={solidGltf} name={high ? `${name}_mid` : `${name}_far`} material={material} /></group>
      {high && <Part gltf={solidGltf} name={`${name}_mid`} material={material} caster />}
    </group>
  );
}

/** His feet, behind the counter. */
const SELLER_AT = [STALL.position[0] + 0.12, 0, STALL.position[2] - 0.08] as const;

/** The man who pours the chaha. He goes on pouring whether or not somebody is looking, and stands still for people who asked for less motion. */
function Seller({ gltf, pictures, high, glass, reducedMotion }: { gltf: GLTF; pictures: readonly Texture[]; high: boolean; glass: Material; reducedMotion: () => boolean }) {
  const anisotropy = useThree(({ gl }) => gl.capabilities.getMaxAnisotropy());
  const material = useMemo(() => makeStreetMaterial(pictures, high, anisotropy, true), [pictures, high, anisotropy]);
  useEffect(() => () => material.dispose(), [material]);
  const parts = useMemo(() => {
    const find = (name: string) => {
      const node = gltf.scene.getObjectByName(name);
      if (!node) throw new Error(`The seller has no ${name}.`);
      return node;
    };
    return {
      full: find('seller') as Mesh, phone: find('seller_phone') as Mesh, frozen: find('seller_far') as Mesh, glass: find('seller_glass') as Mesh,
      bones: Object.fromEntries(SELLER_BONES.map((name) => [name, find(name)])) as SellerBones,
    };
  }, [gltf]);
  const [near, far, unused] = high ? [parts.full, parts.phone, parts.frozen] : [parts.phone, parts.frozen, parts.full];
  useLayoutEffect(() => {
    for (const body of [parts.full, parts.phone, parts.frozen]) {
      body.material = material;
      body.receiveShadow = true;
      body.castShadow = body === parts.full;
      if (body === parts.full) body.layers.enable(MOVING_CASTER);
      // His arms reach well outside the pose the model was made in.
      if (body instanceof SkinnedMesh) body.boundingSphere = new Sphere(new Vector3(0, 1.1, 0.2), 1);
    }
    parts.glass.material = glass;
    unused.visible = false;
  }, [parts, material, glass, unused]);
  useNear(stallPlace, high, material, (isNear, isFar) => { near.visible = parts.glass.visible = isNear; far.visible = isFar; });
  const seconds = useRef(0);
  useFrame(({ gl }, delta) => {
    if (isHeld(gl)) return;
    const isStill = reducedMotion() || (parts.frozen === far && far.visible);
    if (!isStill) seconds.current += Math.min(delta, 0.05);
    moveSeller(parts.bones, seconds.current, isStill);
  });
  return <group name="Seller" ref={dry} position={SELLER_AT}><primitive object={gltf.scene} /></group>;
}

const AUTO_SHADE = [2, 3.4] as const;
/** The soft shade under both things, as one shape. */
function Shade({ high, auto }: { high: boolean; auto: RefObject<Auto> }) {
  const { geometry, material } = useMemo(() => {
    const plane = (solid: typeof AUTO, width: number, depth: number) => new PlaneGeometry(width, depth).rotateX(-Math.PI / 2).rotateY(solid.yaw).translate(solid.position[0], 0.05, solid.position[2]);
    const parts = [plane(STALL, 3, 2.6), plane(AUTO, ...AUTO_SHADE)];
    const merged = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    return { geometry: merged, material: makeShade(high) };
  }, [high]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  // A shape of its own would cost phones another draw, so the auto's corners, the last four, are moved instead.
  const drawnAt = useRef(0);
  useLayoutEffect(() => { drawnAt.current = 0; }, [geometry]);
  useFrame(() => {
    if (auto.current.at === drawnAt.current) return;
    drawnAt.current = auto.current.at;
    const corners = geometry.getAttribute('position');
    const place = autoAt(drawnAt.current);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([side, end], index) => {
      const { x, z } = inAuto(place, [side! * AUTO_SHADE[0] / 2, 0, end! * AUTO_SHADE[1] / 2]);
      corners.setXYZ(corners.count - 4 + index, x, 0.05, z);
    });
    corners.needsUpdate = true;
  });
  return <mesh name="street_shade" ref={dry} geometry={geometry} material={material} frustumCulled={false} />;
}

/** The chaha stall and the auto beside the Institute path. The steam, the bulb's glow and the sound belong to `PlazaLife`. */
export function StreetLife({ high, auto, reducedMotion }: { high: boolean; auto: RefObject<Auto>; reducedMotion: () => boolean }) {
  // A new quality loads behind the current one, so nothing disappears while it does.
  const tier = useDeferredValue(high);
  const { gltfs, pictures } = useStreet(tier);
  const glass = useMemo(makeStreetGlass, []);
  useHoldFor(pictures);
  useLayoutEffect(() => { still.version += 1; }, [tier]);
  // The files stay in memory for the next visit; only their copies on the graphics card go. Each goes with its own thing: a new quality brings new pictures but keeps the glass.
  useEffect(() => () => glass.dispose(), [glass]);
  useEffect(() => () => pictures.forEach((picture) => picture.dispose()), [pictures]);
  useEffect(() => () => gltfs.forEach(({ scene }) => scene.traverse((node) => (node as Mesh).geometry?.dispose())), [gltfs]);
  const kinds = kindsFor(tier).length;
  const maps = useMemo(() => THINGS.map((_, index) => pictures.slice(index * kinds, (index + 1) * kinds)), [pictures, kinds]);
  // There is nothing to drive until it has loaded.
  useEffect(() => {
    const now = auto.current;
    now.isShown = true;
    return () => { now.isShown = false; };
  }, [auto]);
  const shared = { high: tier, glass };
  return (
    <>
      <Prop {...shared} name="auto" place={() => autoAt(auto.current.at)} isMoving={() => auto.current.at > 0} solidGltf={gltfs[0]!} glassGltf={gltfs[1]!} pictures={maps[0]!} />
      <Prop {...shared} name="stall" place={stallPlace} solidGltf={gltfs[2]!} glassGltf={gltfs[3]!} pictures={maps[1]!} />
      <Seller {...shared} gltf={gltfs[4]!} pictures={maps[2]!} reducedMotion={reducedMotion} />
      <Shade high={tier} auto={auto} />
    </>
  );
}
