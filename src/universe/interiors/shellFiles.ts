import { SRGBColorSpace } from 'three';
import type { Group, Texture } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PictureLoader } from '../../world/PictureLoader.ts';
import type { Point } from '../../world/room';
import type { Interior } from './types';

/** One surface from art/source/blender/rooms-v2/finishes.json or a room's own FINISHES. */
export type Finish = {
  color: string;
  roughness?: number;
  metalness?: number;
  map?: string;
  normalMap?: string;
  normalScale?: number;
  /** Red is occlusion, green is roughness. */
  armMap?: string;
  /** A light source or lit screen, this many times white. It takes no lightmap. */
  glow?: number;
  /** Drawn in its exact colour, untouched by the film grade. For signs. */
  exact?: boolean;
  /** Clear glass. It takes no lightmap either. */
  opacity?: number;
  doubleSided?: boolean;
};
type Board = { position: Point; yaw: number; width: number; height: number };
type GameLight = {
  kind: 'point' | 'spot'; position: Point; color: Point; candela: number;
  target?: Point; angle?: number; penumbra?: number; key?: boolean;
};

/** art/exports/rooms/<id>/manifest.json, written by scripts/export-rooms.sh. Never edit it by hand. */
export type RoomManifest = {
  id: string;
  size: Point;
  solids: Interior['solids'];
  /** Reading spots, by the names the Blender script gave them. */
  spots: Record<string, { position: Point; radius: number; yaw: number }>;
  /** Boards whose picture the game paints. */
  prints: Record<string, Board>;
  anchors: Record<string, { position: Point; yaw: number }>;
  /** Only for the visitor and anything else that moves. The room itself wears its lightmap. */
  lights: GameLight[];
  finishes: Record<string, Finish>;
};

/** JSON imports come typed as loose arrays. The export and scripts/check-rooms.mjs guarantee the shape. */
export const readManifest = (source: unknown) => source as RoomManifest;

// Vite replaces these lines. The unit tests import the rooms in plain Node, where there is nothing to load.
const manifests = import.meta.env
  ? import.meta.glob<RoomManifest>('../../../art/exports/rooms/*/manifest.json', { eager: true, import: 'default' }) : {};
// The site allows no data: images, so even the smallest map must stay a file.
const urls = import.meta.env
  ? import.meta.glob<string>('../../../art/exports/rooms/**/*.{glb,webp}', { eager: true, query: '?url&no-inline', import: 'default' }) : {};

function url(path: string) {
  const found = urls[`../../../art/exports/rooms/${path}`];
  if (!found) throw new Error(`The rooms have no file ${path}.`);
  return found;
}

export type RoomFiles = { scene: Group; light: Texture; maps: Record<string, Texture> };

/** Relief and roughness maps only pay off at High, so Low never downloads them. */
function mapNames({ finishes }: RoomManifest, high: boolean) {
  const names = Object.values(finishes).flatMap(({ map, normalMap, armMap }) => high ? [map, normalMap, armMap] : [map]);
  return [...new Set(names.filter((name) => name !== undefined))];
}

/** A room's own textures sit beside its GLB. The rest are shared. */
const mapPath = (id: string, name: string) =>
  `../../../art/exports/rooms/${id}/${name}.webp` in urls ? `${id}/${name}.webp` : `textures/${name}.webp`;

const textures = new Map<string, Promise<Texture>>();
/** Rooms share images, so each file is fetched and decoded once. */
function loadTexture(path: string) {
  const cached = textures.get(path);
  if (cached) return cached;
  const loading = new PictureLoader().loadAsync(url(path));
  textures.set(path, loading);
  loading.catch(() => textures.delete(path));
  return loading;
}

async function fetchRoom(room: RoomManifest, high: boolean): Promise<RoomFiles> {
  const tier = high ? 'high' : 'low';
  const names = mapNames(room, high);
  const [{ scene }, light, ...loaded] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url(`${room.id}/${tier}.glb`)),
    loadTexture(`${room.id}/light-${tier}.webp`),
    ...names.map((name) => loadTexture(mapPath(room.id, name))),
  ]);
  const colors = new Set(Object.values(room.finishes).map(({ map }) => map));
  const maps = Object.fromEntries(names.map((name, index) => {
    const texture = loaded[index]!;
    if (colors.has(name)) texture.colorSpace = SRGBColorSpace;
    return [name, texture];
  }));
  return { scene, light, maps };
}

const rooms = new Map<string, Promise<RoomFiles>>();
const roomKey = ({ id }: RoomManifest, high: boolean) => `${id} ${high}`;

/** The room's files, fetched once. A failure is kept until `forgetRoom`, or React would fetch again on every render. */
export function loadRoom(room: RoomManifest, high: boolean) {
  const key = roomKey(room, high);
  const known = rooms.get(key);
  if (known) return known;
  const loading = fetchRoom(room, high).catch((cause: unknown) => {
    throw new Error(`The files of the room ${room.id} did not load.`, { cause });
  });
  // `use` reads a promise marked like this at once. Unmarked, even a preloaded room shows its plain walls for 300 ms.
  loading.then((value) => Object.assign(loading, { status: 'fulfilled', value }), () => undefined);
  rooms.set(key, loading);
  return loading;
}

/** Lets the next visit try a failed download again. */
export function forgetRoom(room: RoomManifest, high: boolean) {
  rooms.delete(roomKey(room, high));
}

/** Fetches a room ahead of the visit. Rooms that have no shell yet are skipped, and a failure is left for the visit itself. */
export async function preloadRoom(id: string, high: boolean) {
  const room = manifests[`../../../art/exports/rooms/${id}/manifest.json`];
  if (room) await loadRoom(room, high).catch(() => forgetRoom(room, high));
}
