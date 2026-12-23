import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Euler,
  Float32BufferAttribute, InstancedMesh, LatheGeometry, Matrix4, Object3D, Path, PlaneGeometry, Quaternion, Shape, ShapeGeometry,
  SRGBColorSpace, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { portfolio } from '../../content/portfolio';
import type { Point } from '../../world/room';
import type { Interior } from './types';

// ponytail: two signs fit beside the antenna; a third profile needs another wall. The contact page lists every link.
const MAX_LINKS = 2;
const links = portfolio.links.slice(0, MAX_LINKS);
const email = portfolio.email;

const WIDTH = 9;
const HEIGHT = 3.8;
const DEPTH = 9;
const SIDE = WIDTH / 2;
const END = DEPTH / 2;
const DOOR = { width: 2, height: 2.6 };

const NIGHT = '#27303d';
const PANEL_BLUE = '#2c3a4c';
const AMBER = '#b8884c';
const WARM = '#ffd79a';
const ORANGE = '#ff6a00';
const OBSIDIAN = '#080808';
const PORCELAIN = '#f5f5f7';
const WOOD = '#5c3b26';
const DARK_WOOD = '#2f2019';
const STEEL = '#7d8794';
const CREAM = '#e4d9c3';
/** The plaza's sign colours: night plate, cream lettering, quiet lettering. The rule under them is ORANGE. */
const PLATE = '#14151c';
const BOARD = '#f6e9d2';
const DIM = '#cdbfa9';

/** The antenna stands behind the console, against the back wall. */
const CORE_Z = -3.1;
const CORE_Y = 2.45;
const CONSOLE_RADIUS = 1.9;
const OCULUS_RADIUS = 0.85;
/** The console's sloping control face, from its lower to its upper edge. */
const SLOPE = { low: { r: 1.56, y: 1.0 }, high: { r: 1.2, y: 1.46 } };

/** Thinner boards than this stay plain, which keeps the triangle count down. */
const MIN_BEVELLED = 0.07;

const RING_COUNT = 5;
const RING_PERIOD = 9;
const RING_MIN = 0.32;
const RING_MAX = 1.9;
const MAX_STEP = 0.05;

/** The lit profile signs hang on the back wall, one on each side of the antenna. */
const SIGN = { width: 2.5, height: 1.15, x: 2.5, y: 2.62, z: -END + 0.24 };
const signX = (index: number) => (index % 2 ? SIGN.x : -SIGN.x);
/** Where each sign is read from. The right one stops short, so the terminal never comes between the avatar and the camera. */
const SIGN_SPOTS: Point[] = [[-SIGN.x, 0, -2.75], [1.8, 0, -2.05]];
/** The email terminal stands to the right, turned to the door, where the arriving camera sees all of it. */
const TERMINAL = { x: 3.1, z: -0.7, yaw: -0.6, reach: 1.25, scale: 0.86 };

const GAUGES = [-1.2, -0.9, -0.6, 0.6, 0.9, 1.2];

/* ---------- geometry ---------- */

type Place = { at?: Point; turn?: Point };

/** Collects painted parts so that everything static draws in one call. */
class Parts {
  private readonly list: BufferGeometry[] = [];

  add(source: BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0] }: Place = {}) {
    const part = source.index ? source.toNonIndexed() : source;
    if (part !== source) source.dispose();
    part.deleteAttribute('uv');
    part.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...turn)).setPosition(...at));
    const { r, g, b } = new Color(color);
    const count = part.getAttribute('position').count;
    part.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    this.list.push(part);
    return this;
  }

  /** A box with softened edges, unless it is too thin for them to show. */
  box(size: Point, color: string, at: Point, turn?: Point) {
    const thinnest = Math.min(...size);
    if (thinnest < MIN_BEVELLED) return this.slab(size, color, at, turn);
    return this.add(new RoundedBoxGeometry(...size, 1, Math.min(0.03, thinnest * 0.3)), color, { at, turn });
  }

  /** A plain box, for the many small things whose edges nobody sees. */
  slab(size: Point, color: string, at: Point, turn?: Point) {
    return this.add(new BoxGeometry(...size), color, { at, turn });
  }

  rod(radius: number, length: number, color: string, at: Point, turn?: Point, top = radius, sides = 10) {
    return this.add(new CylinderGeometry(top, radius, length, sides), color, { at, turn });
  }

  tube(points: Point[], radius: number, color: string) {
    const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
    return this.add(new TubeGeometry(curve, points.length * 5, radius, 5), color);
  }

  lathe(profile: [number, number][], color: string, at: Point, segments = 40) {
    return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments), color, { at });
  }

  merge() {
    const merged = mergeGeometries(this.list);
    this.list.forEach((part) => part.dispose());
    return merged;
  }
}

function addShell(parts: Parts) {
  const wall = (width: number, at: Point, yaw: number) => parts.add(new PlaneGeometry(width, HEIGHT), NIGHT, { at, turn: [0, yaw, 0] });
  wall(WIDTH, [0, HEIGHT / 2, -END], 0);
  wall(DEPTH, [-SIDE, HEIGHT / 2, 0], Math.PI / 2);
  wall(DEPTH, [SIDE, HEIGHT / 2, 0], -Math.PI / 2);

  const front = new Shape([new Vector2(-SIDE, 0), new Vector2(SIDE, 0), new Vector2(SIDE, HEIGHT), new Vector2(-SIDE, HEIGHT)]);
  const half = DOOR.width / 2;
  front.holes.push(new Path([new Vector2(-half, 0), new Vector2(half, 0), new Vector2(half, DOOR.height), new Vector2(-half, DOOR.height)]));
  parts.add(new ShapeGeometry(front), NIGHT, { at: [0, 0, END], turn: [0, Math.PI, 0] });

  const ceiling = new Shape([new Vector2(-SIDE, -END), new Vector2(SIDE, -END), new Vector2(SIDE, END), new Vector2(-SIDE, END)]);
  ceiling.holes.push(new Path().absarc(0, CORE_Z, OCULUS_RADIUS, 0, Math.PI * 2, true));
  parts.add(new ShapeGeometry(ceiling, 32), '#1d242f', { at: [0, HEIGHT, 0], turn: [Math.PI / 2, 0, 0] });
  // The shaft the antenna climbs through, seen from inside, so it is wound with its profile reversed.
  parts.lathe([[OCULUS_RADIUS, 1.9], [OCULUS_RADIUS, 0]], '#2b3a50', [0, HEIGHT, CORE_Z]);
  parts.add(new TorusGeometry(OCULUS_RADIUS, 0.07, 8, 40), AMBER, { at: [0, HEIGHT - 0.02, CORE_Z], turn: [Math.PI / 2, 0, 0] });

  addPanelling(parts);
}

function addPanelling(parts: Parts) {
  const height = 0.95;
  for (const side of [-1, 1]) {
    parts.slab([0.05, height, DEPTH], DARK_WOOD, [side * (SIDE - 0.025), height / 2, 0]);
    parts.box([0.11, 0.08, DEPTH], WOOD, [side * (SIDE - 0.05), height, 0]);
    parts.box([0.09, 0.16, DEPTH], WOOD, [side * (SIDE - 0.04), 0.08, 0]);
    parts.box([0.12, 0.14, DEPTH], DARK_WOOD, [side * (SIDE - 0.06), HEIGHT - 0.07, 0]);
    for (let z = -4; z <= 4; z += 1) parts.box([0.08, height - 0.16, 0.07], WOOD, [side * (SIDE - 0.04), 0.52, z]);
    const span = SIDE - DOOR.width / 2 - 0.12;
    const x = side * (SIDE - span / 2);
    parts.slab([span, height, 0.05], DARK_WOOD, [x, height / 2, END - 0.025]);
    parts.box([span, 0.08, 0.11], WOOD, [x, height, END - 0.05]);
    parts.box([0.18, DOOR.height + 0.1, 0.22], WOOD, [side * (DOOR.width / 2 + 0.09), DOOR.height / 2 + 0.05, END - 0.06]);
    parts.rod(0.022, 0.7, AMBER, [side * 0.14, 1.12, END - 0.02]);
  }
  parts.box([DOOR.width + 0.56, 0.2, 0.28], WOOD, [0, DOOR.height + 0.1, END - 0.08]);
  for (const z of [-0.9, 1.2, 3.2]) parts.box([WIDTH, 0.16, 0.2], DARK_WOOD, [0, HEIGHT - 0.08, z]);
}

function addConsole(parts: Parts) {
  const base: Point = [0, 0, CORE_Z];
  parts.lathe([[1.74, 0], [1.74, 0.14], [1.82, 0.16], [1.82, 0.8]], DARK_WOOD, base, 40);
  parts.lathe([[1.82, 0.78], [CONSOLE_RADIUS, 0.8], [1.93, 0.84], [CONSOLE_RADIUS, 0.89], [SLOPE.low.r + 0.03, 0.9], [SLOPE.low.r + 0.03, 0.98]], WOOD, base, 40);
  parts.lathe([[SLOPE.low.r + 0.03, 0.97], [SLOPE.low.r, SLOPE.low.y], [SLOPE.high.r, SLOPE.high.y]], PANEL_BLUE, base, 40);
  parts.lathe([[SLOPE.high.r + 0.02, SLOPE.high.y - 0.02], [SLOPE.high.r, 1.51], [SLOPE.high.r - 0.06, 1.53], [0, 1.53]], AMBER, base, 40);
  for (let angle = -1.5; angle <= 1.51; angle += 0.25) {
    const at: Point = [Math.sin(angle) * 1.83, 0.48, CORE_Z + Math.cos(angle) * 1.83];
    parts.box([0.07, 0.6, 0.05], WOOD, at, [0, angle, 0]);
  }
  addMicrophone(parts);
  parts.lathe([[0.05, 0], [0.055, 0.1], [0.045, 0.1], [0.04, 0.02]], PORCELAIN, [-1.1, 0.9, CORE_Z + 1.35], 14);
  parts.slab([0.3, 0.012, 0.22], PORCELAIN, [1.05, 0.905, CORE_Z + 1.4], [0, 0.5, 0]);
  parts.rod(0.008, 0.18, ORANGE, [1.1, 0.92, CORE_Z + 1.38], [Math.PI / 2, 0, 0.9]);
}

function addMicrophone(parts: Parts) {
  const z = CORE_Z + 1.72;
  parts.rod(0.1, 0.04, OBSIDIAN, [0.42, 0.91, z]);
  parts.tube([[0.42, 0.92, z], [0.42, 1.15, z + 0.02], [0.3, 1.3, z + 0.05]], 0.014, STEEL);
  parts.rod(0.055, 0.13, '#2a2f38', [0.27, 1.33, z + 0.06], [0.5, 0, 0.9]);
  parts.add(new SphereGeometry(0.06, 14, 10), STEEL, { at: [0.2, 1.38, z + 0.09] });
}

/** Positions something on the sloping face: `along` is 0 at the bottom edge and 1 at the top. */
function onSlope(angle: number, along: number, lift: number): Matrix4 {
  const { low, high } = SLOPE;
  const tilt = Math.atan2(low.r - high.r, high.y - low.y);
  const r = low.r + (high.r - low.r) * along + Math.cos(tilt) * lift;
  const y = low.y + (high.y - low.y) * along + Math.sin(tilt) * lift;
  return new Matrix4().makeRotationFromEuler(new Euler(-tilt, angle, 0, 'YXZ'))
    .setPosition(Math.sin(angle) * r, y, CORE_Z + Math.cos(angle) * r);
}

function addControls(parts: Parts) {
  const place = (geometry: BufferGeometry, color: string, angle: number, along: number, lift: number) =>
    parts.add(geometry.applyMatrix4(onSlope(angle, along, lift)), color);
  const disc = (radius: number, height: number) => new CylinderGeometry(radius * 0.86, radius, height, 10).rotateX(Math.PI / 2);
  GAUGES.forEach((angle) => place(new TorusGeometry(0.135, 0.018, 5, 18), AMBER, angle, 0.64, 0.015));
  for (let index = -4; index <= 4; index += 1) {
    const angle = index * 0.3;
    place(disc(0.05, 0.05), CREAM, angle - 0.06, 0.17, 0.025);
    place(disc(0.05, 0.05), OBSIDIAN, angle + 0.06, 0.17, 0.025);
  }
  place(disc(0.17, 0.05), OBSIDIAN, 0, 0.6, 0.02);
  place(disc(0.13, 0.12), CREAM, 0, 0.6, 0.05);
  place(new BoxGeometry(0.02, 0.1, 0.02), ORANGE, 0, 0.72, 0.115);
  for (const side of [-1, 1]) {
    for (let step = 0; step < 4; step += 1) {
      const angle = side * (0.2 + step * 0.06);
      place(new BoxGeometry(0.018, 0.24, 0.008), OBSIDIAN, angle, 0.62, 0.004);
      place(new BoxGeometry(0.055, 0.045, 0.05), PORCELAIN, angle, 0.45 + ((step * 5) % 4) * 0.12, 0.025);
    }
  }
}

function addAntenna(parts: Parts) {
  const base: Point = [0, 1.52, CORE_Z];
  parts.lathe([[0.62, 0], [0.62, 0.1], [0.5, 0.14], [0.5, 0.22], [0.3, 0.28], [0, 0.28]], PANEL_BLUE, base);
  const insulator = (y: number, count: number, radius: number) => {
    for (let index = 0; index < count; index += 1) {
      parts.lathe([[0.09, 0], [radius, 0.02], [radius, 0.045], [0.1, 0.09]], CREAM, [0, y + index * 0.09, CORE_Z], 18);
    }
  };
  for (const tilt of [-0.5, 0.5]) parts.add(new TorusGeometry(0.255, 0.014, 5, 24), AMBER, { at: [0, CORE_Y, CORE_Z], turn: [Math.PI / 2 + tilt, 0, 0] });
  insulator(1.8, 4, 0.22);
  insulator(2.74, 4, 0.2);
  for (let index = 0; index < 4; index += 1) {
    const angle = Math.PI / 4 + (index * Math.PI) / 2;
    const x = Math.sin(angle);
    const z = Math.cos(angle);
    parts.tube([[x * 0.46, 1.7, CORE_Z + z * 0.46], [x * 0.4, 2.45, CORE_Z + z * 0.4], [x * 0.2, 3.2, CORE_Z + z * 0.2], [x * 0.13, 5.6, CORE_Z + z * 0.13]], 0.022, STEEL);
  }
  for (const [y, radius] of [[2.08, 0.43], [2.84, 0.31], [3.2, 0.2], [3.6, 0.19], [4, 0.18], [4.4, 0.17]] as const) {
    parts.add(new TorusGeometry(radius, 0.018, 5, 20), AMBER, { at: [0, y, CORE_Z], turn: [Math.PI / 2, 0, 0] });
  }
  parts.rod(0.05, 2.6, STEEL, [0, 4.3, CORE_Z]);
}

function addMailStation(parts: Parts) {
  const x = -SIDE;
  const half = 1.4;
  parts.box([0.8, 0.08, 2.95], WOOD, [x + 0.42, 0.86, 0]);
  for (const z of [-half + 0.32, half - 0.32]) {
    parts.box([0.66, 0.82, 0.62], DARK_WOOD, [x + 0.36, 0.41, z]);
    for (const y of [0.22, 0.6]) {
      parts.box([0.03, 0.3, 0.52], WOOD, [x + 0.7, y, z]);
      parts.rod(0.014, 0.16, AMBER, [x + 0.73, y, z], [Math.PI / 2, 0, 0]);
    }
  }
  for (let index = 0; index < 5; index += 1) addEnvelope(parts, [x + 0.62, 0.915 + index * 0.014, 0.5], index * 0.09 - 0.15);
  parts.box([0.34, 0.03, 0.46], AMBER, [x + 0.62, 0.91, -0.35]);
  for (let index = 0; index < 3; index += 1) addEnvelope(parts, [x + 0.62, 0.94 + index * 0.014, -0.35], 0.03 * index);
  addLamp(parts, x + 0.6, -1.12);
}

function addPigeonholes(parts: Parts) {
  const x = -SIDE;
  const half = 1.4;
  const [rows, columns, low, high] = [4, 8, 0.98, 2.06];
  parts.box([0.04, high - low, half * 2], DARK_WOOD, [x + 0.04, (low + high) / 2, 0]);
  for (let row = 0; row <= rows; row += 1) parts.box([0.4, 0.035, half * 2 + 0.06], WOOD, [x + 0.22, low + (row * (high - low)) / rows, 0]);
  for (let column = 0; column <= columns; column += 1) parts.box([0.4, high - low, 0.035], WOOD, [x + 0.22, (low + high) / 2, -half + (column * half * 2) / columns]);
  for (let cell = 0; cell < rows * columns; cell += 1) addPost(parts, x, cell, columns, low, half);
}

/** Deterministic but uneven, so the pigeonholes look used rather than tiled. */
function addPost(parts: Parts, x: number, cell: number, columns: number, low: number, half: number) {
  const count = (cell * 7 + Math.floor(cell / columns) * 3) % 5;
  const y = low + (Math.floor(cell / columns) + 0.5) * 0.27;
  const z = -half + ((cell % columns) + 0.5) * ((half * 2) / columns);
  for (let index = 0; index < count; index += 1) {
    const color = [PORCELAIN, CREAM, '#b9c7dc', AMBER][(cell + index * 3) % 4] ?? PORCELAIN;
    parts.slab([0.3, 0.17 + ((cell + index) % 3) * 0.015, 0.013], color, [x + 0.24 + ((cell + index) % 3) * 0.02, y - 0.025, z - 0.1 + index * 0.045], [0.12, 0, 0]);
  }
}

function addEnvelope(parts: Parts, [x, y, z]: Point, yaw: number) {
  const turn: Point = [0, yaw, 0];
  parts.slab([0.24, 0.012, 0.36], PORCELAIN, [x, y, z], turn);
  parts.add(new CylinderGeometry(0.13, 0.13, 0.004, 3).scale(1, 1, 1.25), CREAM, { at: [x - 0.03, y + 0.007, z], turn });
}

function addLamp(parts: Parts, x: number, z: number) {
  parts.rod(0.11, 0.035, AMBER, [x, 0.92, z], undefined, 0.09, 20);
  parts.tube([[x, 0.93, z], [x - 0.08, 1.15, z], [x - 0.02, 1.36, z + 0.02], [x + 0.06, 1.4, z + 0.06]], 0.013, AMBER);
  parts.lathe([[0.15, 0], [0.13, 0.07], [0.05, 0.14], [0.03, 0.18]], '#2f6a5a', [x + 0.06, 1.25, z + 0.06], 20);
  parts.add(new SphereGeometry(0.05, 12, 8), WARM, { at: [x + 0.06, 1.28, z + 0.06] });
}

function addCables(parts: Parts) {
  const y = HEIGHT - 0.3;
  links.forEach((_, index) => {
    const x = signX(index);
    const side = Math.sign(x);
    parts.tube([[side * 0.8, y + 0.12, CORE_Z], [side * 1.7, y - 0.04, CORE_Z - 0.3], [x - side * 0.4, y + 0.04, SIGN.z], [x, SIGN.y + SIGN.height / 2, SIGN.z]], 0.028, OBSIDIAN);
  });
}

function addParcel(parts: Parts, size: Point, at: Point, yaw: number) {
  parts.box(size, '#a97c50', at, [0, yaw, 0]);
  parts.box([size[0] + 0.012, size[1] + 0.012, 0.06], CREAM, at, [0, yaw, 0]);
}

/** Spare coils and insulators on either side of the way out. */
function addDoorWall(parts: Parts) {
  const z = END - 0.09;
  parts.box([2.3, 0.14, 0.08], WOOD, [2.85, 2.35, END - 0.04]);
  for (let index = 0; index < 4; index += 1) {
    const x = 1.98 + index * 0.58;
    parts.rod(0.02, 0.16, AMBER, [x, 2.35, z - 0.05], [Math.PI / 2, 0, 0]);
    for (let loop = 0; loop < 2; loop += 1) {
      parts.add(new TorusGeometry(0.2 + loop * 0.012, 0.026, 5, 16), [AMBER, CREAM, '#4f78ad', '#2f6a5a'][index] ?? AMBER, { at: [x, 2.15 - loop * 0.012, z - 0.03 - loop * 0.03] });
    }
  }
  for (const y of [1.55, 2.2]) {
    parts.box([2.3, 0.07, 0.34], WOOD, [-2.85, y, END - 0.17]);
    for (const x of [-3.8, -1.9]) parts.box([0.07, 0.22, 0.24], DARK_WOOD, [x, y - 0.14, END - 0.12]);
  }
  for (let index = 0; index < 5; index += 1) {
    const at: Point = [-3.75 + index * 0.45, 1.585, END - 0.17];
    if (index % 2) parts.box([0.34, 0.3, 0.24], index === 1 ? PANEL_BLUE : '#a97c50', [at[0], at[1] + 0.15, at[2]]);
    else parts.lathe([[0.05, 0], [0.13, 0.02], [0.13, 0.06], [0.06, 0.1], [0.12, 0.13], [0.12, 0.17], [0.04, 0.24]], CREAM, at, 18);
    parts.slab([0.26, 0.2 + (index % 3) * 0.05, 0.22], [PANEL_BLUE, AMBER, '#2f6a5a', CREAM, '#a97c50'][index] ?? CREAM, [at[0], 2.335 + (index % 3) * 0.025, at[2]]);
  }
}

/** Spare insulators, coils and tins along the right wall, behind the email terminal. */
function addShelves(parts: Parts) {
  const x = SIDE - 0.2;
  const [near, far] = [3.1, 0.3];
  for (const [row, y] of [1.42, 2.02, 2.62].entries()) {
    parts.box([0.36, 0.06, near - far], WOOD, [x, y, (near + far) / 2]);
    for (const z of [far + 0.3, near - 0.3]) parts.box([0.28, 0.16, 0.06], DARK_WOOD, [x + 0.03, y - 0.1, z]);
    for (let index = 0; index < 7; index += 1) {
      const z = far + 0.25 + index * 0.38;
      const kind = (index * 2 + row * 3) % 5;
      if (kind === 0) parts.lathe([[0.05, 0], [0.13, 0.02], [0.13, 0.06], [0.06, 0.1], [0.12, 0.13], [0.12, 0.17], [0.04, 0.24]], CREAM, [x, y + 0.03, z], 16);
      else if (kind === 1) parts.box([0.24, 0.26, 0.28], PANEL_BLUE, [x, y + 0.16, z]);
      else if (kind === 2) parts.rod(0.11, 0.3, AMBER, [x, y + 0.18, z], undefined, 0.11, 16);
      else if (kind === 3) parts.box([0.26, 0.2, 0.3], '#8a6644', [x, y + 0.13, z]);
      else for (let loop = 0; loop < 3; loop += 1) parts.add(new TorusGeometry(0.12, 0.026, 5, 14), OBSIDIAN, { at: [x, y + 0.056 + loop * 0.05, z], turn: [Math.PI / 2, 0, 0] });
    }
  }
}

function addStores(parts: Parts) {
  addParcel(parts, [0.62, 0.45, 0.55], [-3.95, 0.23, 3.55], 0.1);
  addParcel(parts, [0.44, 0.3, 0.4], [-3.98, 0.6, 3.5], -0.25);
  addParcel(parts, [0.4, 0.34, 0.5], [-3.95, 0.17, 2.85], 0.3);
  const [x, z] = [3.85, -3.95];
  for (const height of [0.04, 0.5]) parts.rod(0.42, 0.06, WOOD, [x, height, z], undefined, 0.42, 24);
  parts.rod(0.3, 0.42, OBSIDIAN, [x, 0.27, z], undefined, 0.3, 20);
  for (let index = 0; index < 5; index += 1) parts.add(new TorusGeometry(0.3, 0.035, 5, 18), index % 2 ? AMBER : PANEL_BLUE, { at: [x, 0.12 + index * 0.075, z], turn: [Math.PI / 2, 0, 0] });
  parts.box([0.8, 1.1, 0.6], PANEL_BLUE, [-3.95, 0.55, -4.1]);
  parts.box([0.88, 0.08, 0.68], WOOD, [-3.95, 1.1, -4.1]);
  for (let index = 0; index < 5; index += 1) parts.slab([0.56, 0.035, 0.02], OBSIDIAN, [-3.95, 0.2 + index * 0.08, -3.795]);
  for (const x of [-4.13, -3.95, -3.77]) parts.rod(0.055, 0.05, CREAM, [x, 0.85, -3.78], [Math.PI / 2, 0, 0]);
  for (let index = 0; index < 4; index += 1) parts.lathe([[0.05, 0], [0.15, 0.03], [0.15, 0.07], [0.05, 0.11]], CREAM, [-3.95, 1.14 + index * 0.1, -4.1], 20);
}

/** Everything too flat or small for its shadow to be missed, so it skips the shadow pass. */
function buildQuiet() {
  const parts = new Parts();
  [addShell, addControls, addCables, addDoorWall].forEach((add) => add(parts));
  if (email) addPigeonholes(parts);
  return parts.merge();
}

function buildFurniture() {
  const parts = new Parts();
  [addConsole, addAntenna, addStores].forEach((add) => add(parts));
  if (email) addMailStation(parts);
  links.forEach((_, index) => {
    parts.box([SIGN.width + 0.14, SIGN.height + 0.14, 0.16], OBSIDIAN, [signX(index), SIGN.y, SIGN.z - 0.1]);
    for (const side of [-0.8, 0.8]) parts.box([0.08, 0.08, 0.3], STEEL, [signX(index) + side, SIGN.y, SIGN.z - 0.2]);
  });
  addShelves(parts);
  parts.box([7.3, 2.45, 0.08], WOOD, [0, 2.2, -END + 0.03]);
  return parts.merge();
}

/** A desk telephone, its handset across the cradle. */
function addPhone(parts: Parts, x: number, y: number, z: number) {
  parts.box([0.24, 0.09, 0.26], ORANGE, [x, y + 0.03, z], [0.16, 0, 0]);
  for (let key = 0; key < 12; key += 1) parts.slab([0.034, 0.02, 0.028], CREAM, [x - 0.05 + (key % 3) * 0.05, y + 0.085 - Math.floor(key / 3) * 0.006, z - 0.015 + Math.floor(key / 3) * 0.038], [0.16, 0, 0]);
  parts.box([0.34, 0.045, 0.07], OBSIDIAN, [x, y + 0.14, z - 0.085]);
  for (const side of [-1, 1]) parts.rod(0.045, 0.05, OBSIDIAN, [x + side * 0.14, y + 0.105, z - 0.085], undefined, 0.036, 12);
}

/** The email terminal, facing +Z with its base at the origin. */
function buildTerminal() {
  const parts = new Parts();
  parts.box([1.3, 0.12, 0.62], OBSIDIAN, [0, 0.06, 0]);
  parts.box([1.2, 0.82, 0.54], DARK_WOOD, [0, 0.5, -0.02]);
  parts.box([1.42, 0.1, 0.72], WOOD, [0, 0.93, 0.03]);
  parts.box([1.34, 0.4, 0.4], PANEL_BLUE, [0, 1.16, -0.12]);
  parts.box([1.62, 1.12, 0.44], NIGHT, [0, 1.9, -0.12]);
  parts.box([1.72, 0.1, 0.62], AMBER, [0, 2.48, -0.05]);
  for (const x of [-0.79, 0.79]) parts.box([0.09, 1.1, 0.54], AMBER, [x, 1.9, -0.08]);
  for (let index = 0; index < 5; index += 1) parts.box([0.95, 0.035, 0.03], DARK_WOOD, [0, 0.26 + index * 0.12, 0.26]);
  addPhone(parts, 0.5, 1.0, 0.2);
  parts.box([0.82, 0.05, 0.26], OBSIDIAN, [-0.12, 1.0, 0.22], [0.14, 0, 0]);
  for (let key = 0; key < 30; key += 1) parts.slab([0.055, 0.03, 0.05], key === 29 ? ORANGE : CREAM, [-0.46 + (key % 10) * 0.075, 1.045 - Math.floor(key / 10) * 0.01, 0.14 + Math.floor(key / 10) * 0.075], [0.14, 0, 0]);
  for (let index = 0; index < 5; index += 1) parts.rod(0.055, 0.05, index % 2 ? AMBER : CREAM, [-0.5 + index * 0.25, 1.21, 0.1], [Math.PI / 2, 0, 0], 0.045);
  return parts.merge();
}

/* ---------- painted surfaces ---------- */

type Paint = (context: CanvasRenderingContext2D, width: number, height: number) => void;

function painted(width: number, height: number, paint: Paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) paint(context, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

type Lettering = { size: number; width: number; weight: number; wide?: boolean };

/** Writes one line, shrinking it until all of it fits. */
function write(context: CanvasRenderingContext2D, text: string, x: number, y: number, { size, width, weight, wide = false }: Lettering) {
  let fitted = size;
  context.fontStretch = wide ? 'expanded' : 'normal';
  do context.font = `${weight} ${fitted}px Archivo, system-ui, sans-serif`;
  while (context.measureText(text).width > width && (fitted -= 2) > 8);
  context.fillText(text, x, y);
}

/** A building sign's plate: dark ground, with the orange rule along its foot. */
function paintPlate(context: CanvasRenderingContext2D, width: number, height: number) {
  context.fillStyle = PLATE;
  context.fillRect(0, 0, width, height);
  context.fillStyle = ORANGE;
  context.fillRect(0, height - 26, width, 26);
}

const paintProfile = (label: string, href: string): Paint => (context, width, height) => {
  paintPlate(context, width, height);
  context.fillStyle = BOARD;
  write(context, label, 60, height * 0.5, { size: 168, width: width - 260, weight: 800, wide: true });
  context.fillStyle = DIM;
  write(context, href.replace(/^https:\/\/(www\.)?|\/$/g, ''), 64, height * 0.76, { size: 72, width: width - 128, weight: 600 });
  // The arrow that marks a link leaving the site, as on the contact page.
  context.strokeStyle = ORANGE;
  context.lineWidth = 18;
  context.beginPath();
  context.moveTo(width - 160, 160);
  context.lineTo(width - 74, 74);
  context.moveTo(width - 148, 74);
  context.lineTo(width - 74, 74);
  context.lineTo(width - 74, 148);
  context.stroke();
};

const paintEmail = (address: string): Paint => (context, width, height) => {
  const at = address.lastIndexOf('@');
  paintPlate(context, width, height);
  context.fillStyle = DIM;
  write(context, 'Email', 56, height * 0.2, { size: 72, width: width - 112, weight: 600 });
  context.fillStyle = BOARD;
  const lettering = { size: 148, width: width - 112, weight: 800, wide: true };
  write(context, address.slice(0, at), 52, height * 0.5, lettering);
  write(context, address.slice(at), 52, height * 0.74, lettering);
};

/** Light spilling onto the wall around a sign. */
const paintHalo: Paint = (context, width, height) => {
  const glow = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
  glow.addColorStop(0, '#8a5a2c');
  glow.addColorStop(0.45, '#3f2814');
  glow.addColorStop(1, '#000000');
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
};

/** Floorboards inlaid with the same rings the antenna sends out. */
const paintFloor: Paint = (context, width, height) => {
  const board = width / 24;
  for (let index = 0; index < 24; index += 1) {
    context.fillStyle = ['#3f2c20', '#483224', '#3a281d', '#4e3727'][(index * 5) % 4] ?? WOOD;
    context.fillRect(index * board, 0, board - 2, height);
    context.fillStyle = '#1f1510';
    for (let joint = (index * 0.37) % 0.5; joint < 1; joint += 0.5) context.fillRect(index * board, joint * height, board, 3);
  }
  for (let ring = 1; ring <= 6; ring += 1) {
    context.strokeStyle = AMBER;
    context.globalAlpha = 0.95 - ring * 0.12;
    context.lineWidth = 13 - ring;
    context.beginPath();
    context.arc(width / 2, ((END + CORE_Z) / DEPTH) * height, ((CONSOLE_RADIUS + ring * 0.85) / WIDTH) * width, 0, Math.PI * 2);
    context.stroke();
  }
};

/** Pins and lines only: it stands for being connected, not for any real place. */
const paintMap: Paint = (context, width, height) => {
  context.fillStyle = '#18212e';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#2f4058';
  for (let x = 20; x < width; x += 40) for (let y = 20; y < height; y += 40) context.fillRect(x, y, 4, 4);
  const hub = [width / 2, height * 0.61] as const;
  // Golden-ratio steps scatter the pins evenly without ever lining them up.
  const pins = Array.from({ length: 24 }, (_, index) => {
    const side = index % 2 ? 1 : -1;
    return [width / 2 + side * width * (0.16 + 0.31 * ((index * 0.618) % 1)), height * (0.12 + 0.74 * ((index + 0.5) / 24))] as const;
  });
  const link = (from: readonly [number, number], to: readonly [number, number], color: string, line: number) => {
    context.strokeStyle = color;
    context.lineWidth = line;
    context.beginPath();
    context.moveTo(...from);
    context.quadraticCurveTo((from[0] + to[0]) / 2, Math.min(from[1], to[1]) - 30, ...to);
    context.stroke();
  };
  pins.forEach((pin, index) => {
    const next = pins[index + 2];
    if (next) link(pin, next, '#5f7797', 3);
    if (index % 3 === 0) link(pin, hub, AMBER, 4);
  });
  pins.forEach(([x, y], index) => {
    context.fillStyle = index % 3 ? CREAM : AMBER;
    context.beginPath();
    context.arc(x, y, index % 3 ? 9 : 13, 0, Math.PI * 2);
    context.fill();
  });
};

const paintDoor: Paint = (context, width, height) => {
  context.fillStyle = '#4a3020';
  context.fillRect(0, 0, width, height);
  for (const x of [0.06, 0.54]) {
    const glow = context.createLinearGradient(0, 0, 0, height * 0.8);
    glow.addColorStop(0, WARM);
    glow.addColorStop(1, '#c47a3c');
    context.fillStyle = glow;
    for (const y of [0.05, 0.3, 0.55]) context.fillRect(x * width, y * height, width * 0.4, height * 0.23);
    context.fillStyle = '#5f4029';
    context.fillRect(x * width, height * 0.83, width * 0.4, height * 0.12);
  }
  context.fillStyle = '#1d130c';
  context.fillRect(width / 2 - 3, 0, 6, height);
};

const paintGauge: Paint = (context, size) => {
  context.fillStyle = '#f3e3bd';
  context.fillRect(0, 0, size, size);
  context.strokeStyle = OBSIDIAN;
  context.lineWidth = 4;
  for (let tick = -4; tick <= 4; tick += 1) {
    const angle = tick * 0.25;
    context.beginPath();
    context.moveTo(size / 2 + Math.sin(angle) * size * 0.32, size * 0.62 - Math.cos(angle) * size * 0.32);
    context.lineTo(size / 2 + Math.sin(angle) * size * 0.43, size * 0.62 - Math.cos(angle) * size * 0.43);
    context.stroke();
  }
};

/* ---------- scene ---------- */

function build() {
  return {
    quiet: buildQuiet(),
    furniture: buildFurniture(),
    terminal: buildTerminal(),
    floor: painted(1536, 1536, paintFloor),
    map: painted(1420, 460, paintMap),
    door: painted(512, 666, paintDoor),
    wayOut: painted(512, 128, (context, width, height) => {
      context.fillStyle = WARM;
      context.fillRect(0, 0, width, height);
      context.fillStyle = OBSIDIAN;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      write(context, 'Way out', width / 2, height / 2, { size: 84, width: width * 0.9, weight: 600 });
    }),
    gauge: painted(128, 128, paintGauge),
    halo: painted(128, 128, paintHalo),
    email: email ? painted(1024, 672, paintEmail(email)) : null,
    signs: links.map(({ label, href }) => painted(1024, 472, paintProfile(label, href))),
  };
}

function Signals({ gauge, reducedMotion }: { gauge: CanvasTexture; reducedMotion: () => boolean }) {
  const rings = useRef<InstancedMesh>(null);
  const needles = useRef<InstancedMesh>(null);
  const faces = useRef<InstancedMesh>(null);
  const clock = useRef(0);
  const scratch = useMemo(() => ({
    matrix: new Matrix4(), turn: new Matrix4(), color: new Color(), tint: new Color('#ffae5c'),
    position: new Vector3(0, CORE_Y, CORE_Z), rotation: new Quaternion(), scale: new Vector3(),
    // The needle pivots low on its dial, where the painted ticks are centred.
    gauges: GAUGES.map((angle) => onSlope(angle, 0.64, 0.016).multiply(new Matrix4().makeTranslation(0, -0.016, 0))),
  }), []);

  useEffect(() => {
    GAUGES.forEach((angle, index) => faces.current?.setMatrixAt(index, onSlope(angle, 0.64, 0.01)));
    if (faces.current) faces.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((_, delta) => {
    if (!rings.current || !needles.current) return;
    if (!reducedMotion()) clock.current += Math.min(delta, MAX_STEP);
    const time = clock.current;
    for (let index = 0; index < RING_COUNT; index += 1) {
      const age = (time / RING_PERIOD + (index + 0.4) / RING_COUNT) % 1;
      const radius = RING_MIN + (RING_MAX - RING_MIN) * age;
      scratch.matrix.compose(scratch.position, scratch.rotation, scratch.scale.set(radius, radius, 1));
      rings.current.setMatrixAt(index, scratch.matrix);
      rings.current.setColorAt(index, scratch.color.copy(scratch.tint).multiplyScalar(Math.min(1, age * 8) * (1 - age) ** 1.2));
    }
    for (let index = 0; index < GAUGES.length; index += 1) {
      const gaugeMatrix = scratch.gauges[index];
      if (!gaugeMatrix) continue;
      scratch.turn.makeRotationZ(Math.sin(time * 0.7 + index * 1.9) * 0.55);
      needles.current.setMatrixAt(index, scratch.matrix.multiplyMatrices(gaugeMatrix, scratch.turn));
    }
    rings.current.instanceMatrix.needsUpdate = true;
    if (rings.current.instanceColor) rings.current.instanceColor.needsUpdate = true;
    needles.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={rings} args={[undefined, undefined, RING_COUNT]} frustumCulled={false}>
        <torusGeometry args={[1, 0.014, 4, 64]} />
        <meshBasicMaterial blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <mesh position={[0, CORE_Y, CORE_Z]}><sphereGeometry args={[0.2, 20, 12]} /><meshStandardMaterial color={ORANGE} emissive={ORANGE} emissiveIntensity={0.55} roughness={0.5} toneMapped={false} /></mesh>
      <instancedMesh ref={faces} args={[undefined, undefined, GAUGES.length]} frustumCulled={false}>
        <circleGeometry args={[0.13, 24]} /><meshStandardMaterial map={gauge} roughness={0.6} />
      </instancedMesh>
      <instancedMesh ref={needles} args={[undefined, undefined, GAUGES.length]} frustumCulled={false}>
        <coneGeometry args={[0.009, 0.18, 4]} /><meshBasicMaterial color="#a8321a" />
      </instancedMesh>
    </>
  );
}

function Lights({ high }: { high: boolean }) {
  // In the scene, so that it stays inside the room wherever the room is placed.
  const target = useMemo(() => new Object3D(), []);
  if (!high) {
    return <><hemisphereLight args={['#dfe6f5', '#8a6547', 2.6]} /><pointLight position={[0, 3.3, 0.6]} color={WARM} intensity={26} decay={1.6} /></>;
  }
  return (
    <>
      <hemisphereLight args={['#a9bbda', '#6b4a33', 1.25]} />
      <primitive object={target} position={[0, 0.6, -2.2]} />
      <spotLight target={target} position={[0.8, 3.6, 3.6]} angle={1.05} penumbra={0.9} color="#ffe2b8" intensity={62} decay={1.5}
        castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.03} />
      <pointLight position={[0, CORE_Y, CORE_Z + 1.1]} color="#ff9a4d" intensity={7} decay={1.8} />
      <pointLight position={[-3.1, 1.9, -0.9]} color={WARM} intensity={11} decay={1.8} />
      <pointLight position={[2.9, 2.5, 1.9]} color={WARM} intensity={8} decay={1.8} />
    </>
  );
}

function Scene({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  const art = useMemo(build, []);
  useEffect(() => () => {
    const { signs, ...rest } = art;
    [...Object.values(rest), ...signs].forEach((item) => item?.dispose());
  }, [art]);
  return (
    <>
      <Lights high={high} />
      <mesh geometry={art.quiet} receiveShadow={high}><meshStandardMaterial vertexColors roughness={0.8} side={DoubleSide} /></mesh>
      <mesh geometry={art.furniture} castShadow={high} receiveShadow={high}><meshStandardMaterial vertexColors roughness={0.7} side={DoubleSide} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={high}><planeGeometry args={[WIDTH, DEPTH]} /><meshStandardMaterial map={art.floor} roughness={0.75} /></mesh>
      <mesh position={[0, 2.2, -END + 0.08]} receiveShadow={high}><planeGeometry args={[7.1, 2.25]} /><meshStandardMaterial map={art.map} roughness={0.9} /></mesh>
      <mesh position={[0, DOOR.height / 2, END + 0.02]} rotation={[0, Math.PI, 0]}><planeGeometry args={[DOOR.width, DOOR.height]} /><meshBasicMaterial map={art.door} /></mesh>
      <mesh position={[0, 3.05, END - 0.03]} rotation={[0, Math.PI, 0]}><planeGeometry args={[1.4, 0.35]} /><meshBasicMaterial map={art.wayOut} /></mesh>
      {art.signs.map((sign, index) => (
        <group key={links[index]?.href} position={[signX(index), SIGN.y, SIGN.z]}>
          <mesh position={[0, -0.05, -0.12]}><planeGeometry args={[4.4, 2.6]} /><meshBasicMaterial map={art.halo} blending={AdditiveBlending} transparent depthWrite={false} toneMapped={false} /></mesh>
          <mesh><planeGeometry args={[SIGN.width, SIGN.height]} /><meshBasicMaterial map={sign} toneMapped={false} /></mesh>
        </group>
      ))}
      {art.email && (
        <group position={[TERMINAL.x, 0, TERMINAL.z]} rotation={[0, TERMINAL.yaw, 0]} scale={TERMINAL.scale}>
          <mesh geometry={art.terminal} castShadow={high} receiveShadow={high}><meshStandardMaterial vertexColors roughness={0.55} /></mesh>
          <mesh position={[0, 1.9, 0.105]}><planeGeometry args={[1.48, 0.97]} /><meshBasicMaterial map={art.email} toneMapped={false} /></mesh>
        </group>
      )}
      <Signals gauge={art.gauge} reducedMotion={reducedMotion} />
    </>
  );
}

export const Contact: Interior = {
  size: [WIDTH, HEIGHT, DEPTH],
  solids: [
    { half: [1.9, 1, 0.95], position: [0, 1, -3.5] },
    { half: [1.35, 1, 0.3], position: [0, 1, -2.25] },
    { half: [0.8, 1, 0.35], position: [0, 1, -1.6] },
    { half: [0.45, 0.8, 0.4], position: [-3.95, 0.8, -4.1] },
    { half: [0.45, 0.4, 0.45], position: [3.85, 0.4, -3.95] },
    { half: [0.4, 0.5, 0.7], position: [-4.05, 0.5, 3.25] },
    { half: [0.2, 1.4, 1.45], position: [4.3, 1.4, 1.7] },
    ...(email ? [{ half: [0.45, 1.2, 1.5] as Point, position: [-4.07, 1.2, 0] as Point }] : []),
    ...(email ? [{ half: [0.68, 1.1, 0.55] as Point, position: [TERMINAL.x, 1.1, TERMINAL.z] as Point }] : []),
  ],
  exhibits: [
    ...(email ? [{
      title: 'Email', radius: 1.25,
      position: [TERMINAL.x + Math.sin(TERMINAL.yaw) * TERMINAL.reach, 0, TERMINAL.z + Math.cos(TERMINAL.yaw) * TERMINAL.reach] as Point,
    }] : []),
    ...links.map((link, index) => ({ title: link.label, position: SIGN_SPOTS[index]!, radius: 1.35 })),
  ],
  Scene,
};
