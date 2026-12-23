import {
  BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, FrontSide,
  LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, Scene, SRGBColorSpace, TubeGeometry,
  Vector2, Vector3,
} from 'three';
import type { Side, Texture, WebGLRenderer } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../../world/room';

export const WOOD = '#7d4f31';
export const DARK_WOOD = '#4a3022';
export const BRASS = '#c79a58';
export const STEEL = '#8d96a1';
export const NIGHT = '#2c3542';
export const PANEL_BLUE = '#2c3a4c';
export const ORANGE = '#ff6a00';
export const OBSIDIAN = '#0d0e11';
export const PORCELAIN = '#f1eee6';
export const CREAM = '#e4d9c3';
export const CARDBOARD = '#a27a50';

/** Wood has grain, metal is brushed and reflects the room, and everything else is matte. */
const KINDS = ['wood', 'metal', 'matte'] as const;
type Kind = (typeof KINDS)[number];
const kinds: Record<string, Kind> = { [WOOD]: 'wood', [DARK_WOOD]: 'wood', [BRASS]: 'metal', [STEEL]: 'metal' };

/** Thinner boards than this stay plain, which keeps the triangle count down. */
const MIN_BEVELLED = 0.07;
/** Metres covered by one repeat of a surface texture. */
const TILE = 1.2;

export type Place = { at?: Point; turn?: Point };

/** Lays the texture on flat, in metres, with the grain along the part's longest side. `seed` shifts it, so no two boards match. */
function mapSurface(part: BufferGeometry, seed: number) {
  const position = part.getAttribute('position');
  part.computeBoundingBox();
  const size = part.boundingBox!.getSize(new Vector3()).toArray();
  const byLength = [0, 1, 2].sort((a, b) => size[b]! - size[a]!);
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const [edge, normal] = [new Vector3(), new Vector3()];
  const uv = new Float32Array(position.count * 2);
  for (let first = 0; first < position.count; first += 3) {
    corners.forEach((corner, index) => corner.fromBufferAttribute(position, first + index));
    normal.subVectors(corners[1], corners[0]).cross(edge.subVectors(corners[2], corners[0]));
    const facing = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    const away = facing.indexOf(Math.max(...facing));
    const [along, across] = byLength.filter((axis) => axis !== away);
    corners.forEach((corner, index) => {
      uv[(first + index) * 2] = corner.getComponent(along!) / TILE + seed * 0.37;
      uv[(first + index) * 2 + 1] = corner.getComponent(across!) / TILE + seed * 0.618;
    });
  }
  part.setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

export type Built = Partial<Record<Kind, BufferGeometry>>;

/** Collects painted parts so that everything static draws in one call for each kind of surface. */
export class Parts {
  private readonly list: { kind: Kind; part: BufferGeometry }[] = [];

  add(source: BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0] }: Place = {}) {
    const part = source.index ? source.toNonIndexed() : source;
    if (part !== source) source.dispose();
    const kind = kinds[color] ?? 'matte';
    const seed = this.list.length;
    mapSurface(part, seed);
    part.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...turn)).setPosition(...at));
    const paint = new Color(color);
    // Boards from one tree still differ a little.
    if (kind === 'wood') paint.multiplyScalar(0.86 + ((seed * 0.618) % 1) * 0.28);
    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) paint.toArray(colors, index * 3);
    part.setAttribute('color', new Float32BufferAttribute(colors, 3));
    this.list.push({ kind, part });
    return this;
  }

  /** Adds something built around its own origin, facing +Z, and turns it by `yaw`. */
  put(prop: Parts, at: Point, yaw = 0, scale = 1) {
    const place = new Matrix4().makeRotationY(yaw).scale(new Vector3(scale, scale, scale)).setPosition(...at);
    prop.list.forEach(({ part }) => part.applyMatrix4(place));
    this.list.push(...prop.list);
    return this;
  }

  /** A box with softened edges, unless it is too thin for them to show. */
  box(size: Point, color: string, at: Point, turn?: Point) {
    const thinnest = Math.min(...size);
    if (thinnest < MIN_BEVELLED) return this.slab(size, color, at, turn);
    return this.add(new RoundedBoxGeometry(...size, 1, Math.min(0.012, thinnest * 0.2)), color, { at, turn });
  }

  /** A plain box, for the many small things whose edges nobody sees. */
  slab(size: Point, color: string, at: Point, turn?: Point) {
    return this.add(new BoxGeometry(...size), color, { at, turn });
  }

  rod(radius: number, length: number, color: string, at: Point, turn?: Point, top = radius, sides = 12) {
    return this.add(new CylinderGeometry(top, radius, length, sides), color, { at, turn });
  }

  tube(points: Point[], radius: number, color: string, segments = points.length * 5) {
    const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
    return this.add(new TubeGeometry(curve, segments, radius, 6), color);
  }

  lathe(profile: [number, number][], color: string, at: Point, segments = 40) {
    return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments), color, { at });
  }

  build(): Built {
    const built = Object.fromEntries(KINDS.flatMap((kind) => {
      const parts = this.list.filter((item) => item.kind === kind).map(({ part }) => part);
      return parts.length ? [[kind, mergeGeometries(parts)]] : [];
    })) as Built;
    this.list.forEach(({ part }) => part.dispose());
    return built;
  }
}

/* ---------- surfaces ---------- */

/** Scattered numbers that are the same on every visit. */
const scatter = (index: number, salt = 1) => Math.abs(Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453) % 1;

function tile(paint: (context: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#d2d2d2';
    context.fillRect(0, 0, 512, 512);
    paint(context, 512);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** Long wavering fibres that meet themselves at the edges, so the grain repeats without a seam. */
export function paintGrain(context: CanvasRenderingContext2D, width: number, height: number, fibres: number) {
  for (let fibre = 0; fibre < fibres; fibre += 1) {
    const y = scatter(fibre) * height;
    const sway = 1 + scatter(fibre, 0.377) * 5;
    context.strokeStyle = fibre % 4 ? '#000000' : '#ffffff';
    context.globalAlpha = 0.03 + scatter(fibre, 0.733) ** 4 * (fibre % 4 ? 0.26 : 0.08);
    context.lineWidth = 0.6 + scatter(fibre, 0.291) * 1.8;
    context.beginPath();
    for (let step = 0; step <= 32; step += 1) {
      const x = (step / 32) * width;
      const turn = (step / 32) * Math.PI * 2;
      context.lineTo(x, y + Math.sin(turn + fibre * 0.05) * sway + Math.sin(turn * 2 + fibre * 0.02) * sway * 0.6);
    }
    context.stroke();
  }
  context.globalAlpha = 1;
}

/** Fine straight scratches from the brush. */
function paintBrushed(context: CanvasRenderingContext2D, size: number) {
  for (let line = 0; line < 900; line += 1) {
    context.fillStyle = line % 2 ? '#ffffff' : '#000000';
    context.globalAlpha = 0.03 + scatter(line, 0.377) * 0.07;
    context.fillRect(scatter(line, 0.733) * size, scatter(line) * size, size * (0.2 + scatter(line, 0.291) * 0.5), 1);
  }
}

/** Plaster, card and enamel: soft mottling with a fine tooth. */
function paintMottle(context: CanvasRenderingContext2D, size: number) {
  context.globalAlpha = 0.012;
  for (let cloud = 0; cloud < 170; cloud += 1) {
    const radius = 20 + scatter(cloud, 0.291) * 60;
    const [x, y] = [scatter(cloud) * size, scatter(cloud, 0.755) * size];
    context.fillStyle = cloud % 3 ? '#000000' : '#ffffff';
    // Drawn again across each edge, so the tile has no seam.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      if (x + dx < -radius || x + dx > size + radius || y + dy < -radius || y + dy > size + radius) continue;
      context.beginPath();
      context.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.globalAlpha = 0.07;
  for (let grit = 0; grit < 5000; grit += 1) {
    const side = 1 + scatter(grit, 0.291) * 2;
    context.fillStyle = grit % 3 ? '#000000' : '#ffffff';
    context.fillRect(scatter(grit) * (size - side), scatter(grit, 0.755) * (size - side), side, side);
  }
}

/** The room's lamps as polished things see them. Baked once, on high quality only. */
export function bakeReflections(gl: WebGLRenderer) {
  const scene = new Scene();
  const box = new BoxGeometry();
  const glow = (color: Color, size: Point, at: Point, side: Side = FrontSide) => {
    const panel = new Mesh(box, new MeshBasicMaterial({ color, side }));
    panel.scale.set(...size);
    panel.position.set(...at);
    scene.add(panel);
    return panel;
  };
  const panels = [
    glow(new Color(0.09, 0.075, 0.07), [9, 3.8, 9], [0, 0.4, 0], BackSide),
    glow(new Color(9, 6.4, 3.8), [2.2, 0.05, 1.4], [0.6, 2.1, 2.4]),
    glow(new Color(1.6, 1, 0.5), [5, 1.1, 0.05], [0, 1.4, -4.2]),
    glow(new Color(4, 2.7, 1.4), [0.05, 0.8, 1.2], [-4.2, 0.6, -0.6]),
    glow(new Color(0.5, 0.75, 1.3), [0.05, 1.6, 2.6], [4.2, 0.9, 1.4]),
  ];
  const generator = new PMREMGenerator(gl);
  const probe = generator.fromScene(scene, 0.03, 0.05, 12);
  generator.dispose();
  box.dispose();
  panels.forEach(({ material }) => material.dispose());
  return probe;
}

/** One material for each kind of surface. Phones skip the relief and the reflections. */
export function makeSurfaces(reflections: Texture | null) {
  const grain = tile((context, size) => paintGrain(context, size, size, 420));
  const brushed = tile(paintBrushed);
  const mottle = tile(paintMottle);
  const shared = { vertexColors: true, side: DoubleSide, envMap: reflections };
  const relief = (map: Texture, bumpScale: number) => reflections ? { map, roughnessMap: map, bumpMap: map, bumpScale } : { map };
  const materials: Record<Kind, MeshStandardMaterial> = {
    wood: new MeshStandardMaterial({ ...shared, ...relief(grain, 0.5), roughness: 0.68, envMapIntensity: 0.7 }),
    metal: new MeshStandardMaterial({ ...shared, ...relief(brushed, 0.25), roughness: reflections ? 0.42 : 0.4, metalness: reflections ? 0.95 : 0.35 }),
    matte: new MeshStandardMaterial({ ...shared, ...relief(mottle, 0.3), roughness: 0.92, envMapIntensity: 0.45 }),
  };
  return {
    materials,
    dispose: () => [grain, brushed, mottle, ...Object.values(materials)].forEach((item) => item.dispose()),
  };
}
