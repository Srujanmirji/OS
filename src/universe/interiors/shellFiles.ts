import { SRGBColorSpace, TextureLoader } from 'three';
import type { Group, Texture } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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
  const loading = new TextureLoader().loadAsync(url(path));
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
/** The room's files, fetched once. A failed download is forgotten, so the next visit tries again. */
export function loadRoom(room: RoomManifest, high: boolean) {
  const key = `${room.id} ${high}`;
  const cached = rooms.get(key);
  if (cached) return cached;
  const loading = fetchRoom(room, high);
  rooms.set(key, loading);
  loading.catch(() => rooms.delete(key));
  return loading;
}

/** Fetches a room ahead of the visit. Rooms that have no shell yet, and failures, are left for the visit itself. */
export async function preloadRoom(id: string, high: boolean) {
  const room = manifests[`../../../art/exports/rooms/${id}/manifest.json`];
  if (room) await loadRoom(room, high).catch(() => undefined);
}
