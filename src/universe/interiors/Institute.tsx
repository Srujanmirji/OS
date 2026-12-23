import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry,
  Float32BufferAttribute, LatheGeometry, Matrix4, Object3D, Path, PlaneGeometry, RingGeometry, Shape, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector2, Vector3,
} from 'three';
import type { InstancedMesh, SpotLight } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { portfolio } from '../../content/portfolio';
import { makeSign } from '../sign';
import type { Exhibit, Interior, Solid } from './types';

const [WIDTH, HEIGHT, DEPTH]: Interior['size'] = [12, 5, 12.6];
const HALF_W = WIDTH / 2;
const HALF_D = DEPTH / 2;
const WALL = 0.36;
const NAVY = '#24446f';
const NIGHT = '#152944';
const WALNUT = '#6b432b';
const WALNUT_DARK = '#432a1e';
const STONE = '#76808f';
const BRASS = '#cd9355';
const INLAY = '#b9773c';
const GLOW = '#ffd79a';
const ORANGE = '#ff6a00';
const PORCELAIN = '#f5f5f7';
const FONT = 'Archivo, system-ui, sans-serif';

type Place = { x: number; z: number; turn: number };
type Shelf = Place & { width: number };

const WINDOWS = [-2.9, 0, 2.9];
const WINDOW = { width: 1.3, sill: 1, spring: 3.2 };
const LEFT = Math.PI / 2;
const sides = [{ x: -HALF_W, turn: LEFT }, { x: HALF_W, turn: -LEFT }];
const desks: Place[] = sides.flatMap((side) => WINDOWS.map((z) => ({ ...side, z })));
const SHELF = { height: 3.5, depth: 0.38, rows: 6 };
const shelves: Shelf[] = [
  ...sides.flatMap((side) => [{ ...side, z: -1.45, width: 1.35 }, { ...side, z: 1.45, width: 1.35 }, { ...side, z: 4.2, width: 1.1 }]),
  ...[-4.95, 4.95].map((x) => ({ x, z: -HALF_D, turn: 0, width: 1.7 })),
  ...[-3, 3].map((x) => ({ x, z: HALF_D, turn: Math.PI, width: 2.5 })),
];

/** Oldest first, so walking inward from the door moves towards the present. */
const entries = portfolio.education.slice(0, 4).reverse();
const PANEL = { width: 2, height: 1.28, y: 1.72, reach: 1.35 };
/**
 * Spaced so that the arriving camera sees the first three panels whole, side by side, down to a 16:10 screen.
 * ponytail: the fourth place is partly behind the first from the door; move the first if a fourth school is added.
 */
const PLACES: Place[] = [
  { x: -3.1, z: -0.5, turn: 0.5 }, { x: 3.8, z: -0.7, turn: -0.6 }, { x: 2.15, z: -3, turn: -0.25 }, { x: -2.3, z: -3, turn: 0.35 },
];
const stations = entries.map((entry, index) => {
  const { x, z, turn } = PLACES[index]!;
  return { entry, x, z, turn, spot: [x + Math.sin(turn) * PANEL.reach, 0, z + Math.cos(turn) * PANEL.reach] as Exhibit['position'] };
});
const ORRERY = { z: -4.1, y: 2.45, plinth: 1.05 };

const exhibits: Exhibit[] = stations.map(({ entry, spot }) => ({ title: entry.title.split(',')[0]!.trim(), position: spot, radius: 1.3 }));

/** An upright box against a wall, in the frame of whatever stands there. */
function wallSolid({ x, z, turn }: Place, width: number, depth: number, height: number): Solid {
  const [nx, nz] = [Math.round(Math.sin(turn)), Math.round(Math.cos(turn))];
  return {
    half: [nx ? depth / 2 : width / 2, height / 2, nx ? width / 2 : depth / 2],
    position: [x + (nx * depth) / 2, height / 2, z + (nz * depth) / 2],
  };
}
const solids: Solid[] = [
  ...shelves.map((shelf) => wallSolid(shelf, shelf.width, SHELF.depth + 0.04, SHELF.height)),
  ...desks.map((desk) => wallSolid(desk, 1.4, 0.95, 0.8)),
  // Three short boxes follow each angled panel more closely than one could.
  ...stations.flatMap(({ x, z, turn }) => [-0.68, 0, 0.68].map((along): Solid => ({
    half: [0.33, 1.2, 0.28], position: [x + Math.cos(turn) * along, 1.2, z - Math.sin(turn) * along],
  }))),
  { half: [ORRERY.plinth, 1.2, ORRERY.plinth], position: [0, 1.2, ORRERY.z] },
];

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  return text.split(/\s+/).reduce<string[]>((lines, word) => {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    return lines.length && context.measureText(joined).width <= width ? [...lines.slice(0, -1), joined] : [...lines, word];
  }, []);
}

/** Writes text at the largest size that fits, and returns the y below it. */
function write(context: CanvasRenderingContext2D, text: string, y: number, size: number, weight: number, maxLines: number) {
  const width = 904;
  let lines: string[];
  do {
    context.font = `${weight} ${size}px ${FONT}`;
    lines = wrap(context, text, width);
    size -= 2;
  } while (size > 18 && (lines.length > maxLines || lines.some((line) => context.measureText(line).width > width)));
  lines.forEach((line, index) => context.fillText(line, 60, y + size + index * size * 1.16));
  return y + size + (lines.length - 1) * size * 1.16;
}

function panelTexture(index: number) {
  const { title, period, detail } = entries[index]!;
  return paint(1024, 655, (context) => {
    context.fillStyle = '#eadcc4';
    context.fillRect(0, 0, 1024, 655);
    const column = (scale: number) => {
      let y = 44;
      context.fillStyle = '#7a4a1c';
      if (period) y = write(context, period, y, 76 * scale, 600, 1) + 38 * scale;
      context.fillStyle = '#10233d';
      y = write(context, title, y, 104 * scale, 700, 3) + 38 * scale;
      context.fillStyle = '#2f3a4a';
      return detail ? write(context, detail, y, 58 * scale, 500, 3) : y;
    };
    // Long entries repaint smaller until the text clears the path along the bottom.
    for (let scale = 1; column(scale) > 535 && scale > 0.4; scale -= 0.05) {
      context.fillStyle = '#eadcc4';
      context.fillRect(0, 0, 1024, 655);
    }
    // Where this stop falls on the path from the first school to now.
    const at = (stop: number) => 80 + (entries.length > 1 ? stop * 864 / (entries.length - 1) : 0);
    context.fillStyle = '#b79b78';
    context.fillRect(at(0), 596, at(entries.length - 1) - at(0), 6);
    entries.forEach((_, stop) => {
      context.beginPath();
      context.arc(at(stop), 599, stop === index ? 19 : 11, 0, Math.PI * 2);
      context.fillStyle = stop === index ? ORANGE : '#8b6d4a';
      context.fill();
    });
  });
}

/** Unlabelled sketches: a search tree, a half adder, a weighted graph and a unit circle with its sine. */
function chalkTexture() {
  return paint(2048, 860, (context) => {
    context.fillStyle = '#173352';
    context.fillRect(0, 0, 2048, 860);
    const random = seeded(41);
    context.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      context.strokeStyle = `rgba(200,220,245,${0.012 + random() * 0.022})`;
      context.lineWidth = 30 + random() * 60;
      const [x, y] = [random() * 2048, random() * 860];
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + 120, y - 60, x + 260, y + random() * 80 - 40);
      context.stroke();
    }
    const line = (points: number[][], color = 'rgba(240,244,250,.86)', width = 5) => {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      points.forEach(([x, y]) => context.lineTo(x!, y!));
      context.stroke();
    };
    const ring = (x: number, y: number, r: number, fill = '#173352', color = 'rgba(240,244,250,.9)') => {
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fillStyle = fill;
      context.fill();
      context.strokeStyle = color;
      context.lineWidth = 5;
      context.stroke();
    };
    const amber = '#eab67c';
    const node = (i: number) => {
      const level = Math.floor(Math.log2(i));
      return [350 + ((i - 2 ** level + 0.5) / 2 ** level - 0.5) * 540, 90 + level * 100];
    };
    for (let i = 2; i < 16; i++) line([node(i >> 1), node(i)], [2, 5, 11].includes(i) ? amber : undefined);
    for (let i = 1; i < 16; i++) ring(node(i)[0]!, node(i)[1]!, i > 7 ? 17 : 25, [1, 2, 5, 11].includes(i) ? '#9a6a38' : undefined);

    const gate = (x: number, y: number, exclusive: boolean) => {
      context.strokeStyle = amber;
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(x, y - 45);
      context.quadraticCurveTo(x + (exclusive ? 75 : 110), y - 45, x + 105, y);
      context.quadraticCurveTo(x + (exclusive ? 75 : 110), y + 45, x, y + 45);
      context.quadraticCurveTo(x + (exclusive ? 28 : 0), y, x, y - 45);
      context.stroke();
      if (!exclusive) return;
      context.beginPath();
      context.moveTo(x - 18, y - 45);
      context.quadraticCurveTo(x + 10, y, x - 18, y + 45);
      context.stroke();
    };
    line([[90, 545], [330, 545]]);
    line([[90, 595], [330, 595]]);
    line([[190, 545], [190, 715], [330, 715]]);
    line([[250, 595], [250, 765], [330, 765]]);
    line([[435, 570], [620, 570]]);
    line([[435, 740], [620, 740]]);
    gate(330, 570, true);
    gate(330, 740, false);
    [[190, 545], [250, 595]].forEach(([x, y]) => ring(x!, y!, 7, PORCELAIN));
    [[90, 545], [90, 595], [620, 570], [620, 740]].forEach(([x, y]) => ring(x!, y!, 13));

    const graph = [[1430, 210], [1560, 90], [1610, 330], [1770, 190], [1910, 90], [1930, 340], [1470, 370]];
    [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 5], [0, 6], [6, 2], [2, 5]].forEach(([a, b]) => line([graph[a!]!, graph[b!]!]));
    [[0, 1], [1, 3], [3, 5]].forEach(([a, b]) => line([graph[a!]!, graph[b!]!], amber, 10));
    graph.forEach(([x, y], i) => ring(x!, y!, 27, [0, 1, 3, 5].includes(i) ? '#9a6a38' : undefined));

    ring(1500, 640, 120, 'transparent');
    line([[1360, 640], [1970, 640]], undefined, 3);
    line([[1500, 500], [1500, 780]], undefined, 3);
    line([[1500, 640], [1585, 555], [1585, 640]], amber, 7);
    line(Array.from({ length: 71 }, (_, i) => [1640 + i * 4.6, 640 - Math.sin(i / 70 * Math.PI * 2) * 120]), amber, 7);
    line([[1585, 555], [1676, 555]], 'rgba(240,244,250,.4)', 3);
    [150, 235, 320].forEach((r) => ring(1024, 420, r, 'transparent', 'rgba(240,244,250,.22)'));
    for (let i = 0; i < 48; i++) {
      const [c, s, r] = [Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24), i % 4 ? 336 : 350];
      line([[1024 + c * 320, 420 + s * 320], [1024 + c * r, 420 + s * r]], 'rgba(240,244,250,.35)', 3);
    }
  });
}

function duskTexture() {
  return paint(2048, 760, (context) => {
    const sky = context.createLinearGradient(0, 0, 0, 760);
    [['#0f2348', 0], ['#2c4c7e', 0.4], ['#96728a', 0.65], ['#efa063', 0.84]].forEach(([color, stop]) => sky.addColorStop(stop as number, color as string));
    context.fillStyle = sky;
    context.fillRect(0, 0, 2048, 760);
    const random = seeded(7);
    context.fillStyle = 'rgba(245,245,247,.75)';
    for (let i = 0; i < 70; i++) context.fillRect(random() * 2048, random() * 300, 3, 3);
    [{ color: '#4a4a6b', top: 230 }, { color: '#1b2844', top: 150 }].forEach(({ color, top }) => {
      for (let x = 0; x < 2048;) {
        const [w, h] = [46 + random() * 70, 60 + random() * top];
        context.fillStyle = color;
        context.fillRect(x, 760 - h, w, h);
        context.fillStyle = GLOW;
        for (let wx = x + 12; top < 200 && wx < x + w - 12; wx += 18) {
          for (let wy = 776 - h; wy < 750; wy += 24) if (random() > 0.62) context.fillRect(wx, wy, 7, 10);
        }
        x += w;
      }
    });
  });
}

function floorTexture() {
  return paint(1200, 1000, (context) => {
    const random = seeded(19);
    context.fillStyle = '#241811';
    context.fillRect(0, 0, 1200, 1000);
    const [long, short] = [56, 14];
    context.save();
    context.rotate(Math.PI / 4);
    for (let row = -80; row < 130; row++) {
      for (let column = -12; column < 18; column++) {
        const [x, y] = [column * long * 2 + (row % 8) * short, row * short];
        [[x, y, long, short], [x + long, y + short - long, short, long]].forEach(([px, py, w, h]) => {
          context.fillStyle = `hsl(${22 + random() * 6} ${24 + random() * 6}% ${19 + random() * 6}%)`;
          context.fillRect(px! + 1, py! + 1, w! - 2, h! - 2);
        });
      }
    }
    context.restore();
  });
}

const poolTexture = () => paint(128, 128, (context) => {
  const glow = context.createRadialGradient(64, 64, 4, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255,196,120,.75)');
  glow.addColorStop(1, 'rgba(255,170,90,0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 128, 128);
});

const tint = new Color();
/** Bakes a flat colour in, so every matte piece of the room can share one draw call. */
function part(source: BufferGeometry, color: string) {
  const geometry = source.index ? source.toNonIndexed() : source;
  if (geometry !== source) source.dispose();
  tint.set(color);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [tint.r, tint.g, tint.b]).flat(), 3));
  return geometry;
}
type Size = [number, number, number];
const box = (color: string, size: Size, at: Size) => part(new BoxGeometry(...size).translate(...at), color);
const tube = (color: string, top: number, bottom: number, height: number, at: Size, sidesCount = 12) =>
  part(new CylinderGeometry(top, bottom, height, sidesCount).translate(...at), color);
const stand = (pieces: BufferGeometry[], { x, z, turn }: Place) => pieces.map((piece) => piece.rotateY(turn).translate(x, 0, z));
function join(pieces: BufferGeometry[]) {
  const joined = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  return joined;
}

const archPath = <T extends Path>(path: T, u: number, grow: number) => {
  const half = WINDOW.width / 2 + grow;
  path.moveTo(u - half, WINDOW.sill - grow).lineTo(u + half, WINDOW.sill - grow).lineTo(u + half, WINDOW.spring);
  path.absarc(u, WINDOW.spring, half, 0, Math.PI, false);
  path.closePath();
  return path;
};
const oblong = (width: number, height: number) => new Shape([new Vector2(-width / 2, 0), new Vector2(width / 2, 0), new Vector2(width / 2, height), new Vector2(-width / 2, height)]);
const extrude = (shape: Shape, depth: number, color: string) => part(new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }), color);

function sideWall() {
  const wall = oblong(DEPTH + WALL * 2, HEIGHT);
  wall.holes = WINDOWS.map((u) => archPath(new Path(), u, 0));
  const trims = WINDOWS.flatMap((u) => {
    const trim = archPath(new Shape(), u, 0.12);
    trim.holes = [archPath(new Path(), u, 0)];
    return [
      extrude(trim, 0.07, WALNUT), box(WALNUT, [1.7, 0.07, 0.24], [u, 0.93, 0.08]),
      box(WALNUT_DARK, [0.05, 2.9, 0.05], [u, 2.4, -0.24]), box(WALNUT_DARK, [1.3, 0.05, 0.05], [u, 1.9, -0.24]), box(WALNUT_DARK, [1.3, 0.05, 0.05], [u, 3.2, -0.24]),
    ];
  });
  return [extrude(wall, WALL, NAVY).translate(0, 0, -WALL), ...trims, ...mouldings(DEPTH)];
}
const mouldings = (length: number) => [
  box(WALNUT_DARK, [length, 0.18, 0.05], [0, 0.09, 0.025]), box(WALNUT, [length, 0.16, 0.14], [0, 4.78, 0.07]), box(BRASS, [length, 0.03, 0.17], [0, 4.68, 0.07]),
];

function shelfParts({ width }: Shelf) {
  const { depth, height, rows } = SHELF;
  const middle = depth / 2;
  const uprights = width > 2 ? [-1, 0, 1] : [-1, 1];
  return [
    box(WALNUT_DARK, [width, height, 0.03], [0, height / 2, 0.015]),
    ...uprights.map((at) => box(WALNUT, [0.06, height, depth], [at * (width / 2 - 0.03), height / 2, middle])),
    ...Array.from({ length: rows + 1 }, (_, row) => box(WALNUT, [width, 0.04, depth - 0.02], [0, 0.16 + row * 0.54, middle])),
    box(WALNUT_DARK, [width, 0.14, depth - 0.05], [0, 0.07, middle]), box(WALNUT, [width + 0.1, 0.1, depth + 0.06], [0, height, middle]),
  ];
}
const BOOKS = ['#2f5c8f', '#1f3f68', '#6a3a30', '#8f6a42', '#d8c7a5', '#4b6470', '#5a2f35', '#8d99a8'];
type Book = { matrix: Matrix4; color: string };
function shelveBooks(): Book[] {
  const random = seeded(23);
  const local = new Object3D();
  const parent = new Object3D();
  parent.add(local);
  return shelves.flatMap((shelf) => {
    parent.position.set(shelf.x, 0, shelf.z);
    parent.rotation.y = shelf.turn;
    const books: Book[] = [];
    for (let row = 0; row < SHELF.rows; row++) {
      let color = BOOKS[0]!;
      for (let u = -shelf.width / 2 + 0.09; u < shelf.width / 2 - 0.12;) {
        const wide = 0.055 + random() * 0.06;
        const tall = 0.3 + random() * 0.16;
        const isGap = random() < 0.06;
        // Runs of one colour read as sets, which a fully random row does not.
        if (random() < 0.4) color = BOOKS[Math.floor(random() * BOOKS.length)]!;
        if (!isGap && (shelf.width < 2 || Math.abs(u + wide / 2) > 0.08)) {
          local.position.set(u + wide / 2, 0.18 + row * 0.54 + tall / 2, 0.19 + random() * 0.03);
          local.rotation.z = random() < 0.05 ? 0.1 : 0;
          local.scale.set(wide - 0.005, tall, 0.25);
          parent.updateMatrixWorld(true);
          books.push({ matrix: local.matrixWorld.clone(), color });
        }
        u += isGap ? 0.14 : wide;
      }
    }
    return books;
  });
}

function deskParts(index: number) {
  const lamp = index % 2 ? 0.45 : -0.45;
  return [
    box(WALNUT, [1.4, 0.06, 0.66], [0, 0.76, 0.35]), box(WALNUT_DARK, [1.28, 0.12, 0.54], [0, 0.67, 0.35]),
    ...[-0.62, 0.62].map((u) => box(WALNUT, [0.08, 0.73, 0.56], [u, 0.365, 0.35])),
    tube(WALNUT, 0.2, 0.18, 0.06, [-lamp * 0.4, 0.5, 0.72]), tube(WALNUT_DARK, 0.04, 0.14, 0.47, [-lamp * 0.4, 0.235, 0.72], 8),
    ...[-1, 1].map((page) => part(new BoxGeometry(0.2, 0.02, 0.28).rotateZ(page * 0.12).translate(-lamp * 0.4 + page * 0.1, 0.815, 0.42), '#efe3cc')),
    ...[0, 1, 2].map((i) => box(BOOKS[(index + i * 3) % 8]!, [0.3 - i * 0.02, 0.055, 0.22], [-lamp * 1.15, 0.82 + i * 0.056, 0.22])),
    tube(BRASS, 0.09, 0.11, 0.03, [lamp, 0.805, 0.25]), tube(BRASS, 0.014, 0.014, 0.4, [lamp, 1, 0.25], 6),
  ];
}

function panelParts() {
  const { width, height, y } = PANEL;
  return [
    box(STONE, [1.7, 0.1, 0.5], [0, 0.05, -0.05]), box('#5b6472', [1.5, 0.08, 0.36], [0, 0.14, -0.05]),
    ...[-0.6, 0.6].map((u) => box(BRASS, [0.07, 2.4, 0.07], [u, 1.35, -0.1])),
    box(WALNUT_DARK, [width + 0.18, height + 0.18, 0.09], [0, y, -0.045]),
    ...[-1, 1].flatMap((s) => [
      box(BRASS, [width + 0.1, 0.035, 0.05], [0, y + s * (height / 2 + 0.02), 0.01]), box(BRASS, [0.035, height + 0.07, 0.05], [s * (width / 2 + 0.02), y, 0.01]),
      box(BRASS, [0.03, 0.03, 0.34], [s * 0.6, 2.54, 0.07]),
    ]),
    box(BRASS, [1.5, 0.05, 0.1], [0, 2.56, 0.24]),
  ];
}

function doorParts() {
  return [
    ...[-1, 1].flatMap((s) => [
      box(WALNUT, [0.18, 2.78, 0.5], [s * 1.09, 1.39, 0]), box(BRASS, [0.04, 2.6, 0.05], [s * 0.98, 1.3, 0.24]),
      ...[0.06, 0.94].map((u) => box(WALNUT_DARK, [0.11, 2.6, 0.07], [s * u, 1.3, -0.1])),
      ...[0.2, 0.95, 1.7, 2.52].map((y, i) => box(WALNUT_DARK, [0.88, i ? 0.1 : 0.4, 0.07], [s * 0.5, y, -0.1])),
      box(BRASS, [0.04, 0.4, 0.06], [s * 0.12, 1.2, -0.04]),
    ]),
    box(WALNUT, [2.5, 0.2, 0.56], [0, 2.7, 0.02]), box(BRASS, [2.6, 0.04, 0.6], [0, 2.82, 0.02]),
  ];
}

/** The brass path in the floor: from the door, through each reading spot, to the orrery. */
function pathParts() {
  const points = [[0, HALF_D - 0.05], [0, HALF_D - 1.4], ...stations.map(({ spot }) => [spot[0], spot[2]]), [0, ORRERY.z + 1.2]];
  const curve = new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');
  const ribbon = (width: number, y: number, color: string) => {
    const samples = curve.getSpacedPoints(110);
    const edge = samples.map((point, i) => {
      const t = curve.getTangentAt(i / 110);
      return [-1, 1].map((s) => [point.x - s * t.z * width, y, point.z + s * t.x * width]);
    });
    const corners = edge.slice(1).flatMap(([l, r], i) => [edge[i]![0]!, edge[i]![1]!, r!, edge[i]![0]!, r!, l!]).flat();
    const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(new Array<number>(corners.length / 3 * 2).fill(0), 2));
    geometry.computeVertexNormals();
    return part(geometry, color);
  };
  const disc = (inner: number, outer: number, y: number, color: string, [x, , z]: Exhibit['position']) =>
    part(new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2).translate(x, y, z), color);
  return [
    ribbon(0.12, 0.006, NIGHT), ribbon(0.055, 0.012, INLAY),
    ...stations.flatMap(({ spot }) => [disc(0, 0.42, 0.016, NIGHT, spot), disc(0.33, 0.39, 0.021, INLAY, spot), disc(0, 0.13, 0.021, INLAY, spot)]),
  ];
}

function roomParts() {
  const boardWall = { x: 0, z: -HALF_D, turn: 0 };
  const doorWall = oblong(WIDTH + WALL * 2, HEIGHT);
  doorWall.holes = [new Path([new Vector2(-1, 0), new Vector2(1, 0), new Vector2(1, 2.6), new Vector2(-1, 2.6)])];
  return [
    ...sides.flatMap((side) => stand(sideWall(), { ...side, z: 0 })),
    ...stand([box(NAVY, [WIDTH, HEIGHT, 0.1], [0, HEIGHT / 2, -0.05]), ...mouldings(WIDTH), ...boardParts()], boardWall),
    ...stand([extrude(doorWall, WALL, NAVY).translate(0, 0, -WALL), box(WALNUT, [WIDTH, 0.16, 0.14], [0, 4.78, 0.07])], { x: 0, z: HALF_D, turn: Math.PI }),
    ...stand(doorParts(), { x: 0, z: HALF_D, turn: Math.PI }),
    box(NIGHT, [WIDTH, 0.1, DEPTH], [0, HEIGHT + 0.05, 0]),
    ...[-5, -2.5, 0, 2.5, 5].map((z) => box(WALNUT_DARK, [WIDTH, 0.26, 0.24], [0, HEIGHT - 0.13, z])),
    ...[-3, 0, 3].map((x) => box(WALNUT_DARK, [0.2, 0.18, DEPTH], [x, HEIGHT - 0.09, 0])),
    ...shelves.flatMap((shelf) => stand(shelfParts(shelf), shelf)),
    ...pathParts(),
    tube(STONE, 1.05, 1.12, 0.16, [0, 0.08, ORRERY.z], 40), tube('#5b6472', 0.82, 0.88, 0.14, [0, 0.23, ORRERY.z], 40),
    part(new TorusGeometry(1, 0.02, 6, 48).rotateX(Math.PI / 2).translate(0, 0.17, ORRERY.z), BRASS),
  ];
}
const furnitureParts = () => [
  ...desks.flatMap((desk, index) => stand(deskParts(index), desk)),
  ...stations.flatMap((station) => stand(panelParts(), station)),
  part(new TorusGeometry(0.7, 0.03, 8, 40).rotateX(Math.PI / 2).translate(0, 3.9, 1.6), BRASS),
  ...[0, 1, 2].map((i) => tube(BRASS, 0.012, 0.012, 1.1, [Math.cos(i * 2.094) * 0.7, 4.45, 1.6 + Math.sin(i * 2.094) * 0.7], 5)),
];
const BOARD = { width: 7.3, height: 3.06, y: 2.55 };
const boardParts = () => [
  box(WALNUT_DARK, [BOARD.width + 0.3, BOARD.height + 0.3, 0.08], [0, BOARD.y, 0.04]),
  ...[-1, 1].flatMap((s) => [
    box(WALNUT, [BOARD.width + 0.36, 0.14, 0.16], [0, BOARD.y + s * (BOARD.height / 2 + 0.09), 0.08]),
    box(WALNUT, [0.14, BOARD.height + 0.2, 0.16], [s * (BOARD.width / 2 + 0.09), BOARD.y, 0.08]),
  ]),
  box(WALNUT, [BOARD.width, 0.05, 0.26], [0, 0.93, 0.16]),
  ...[-2.9, -2.6, 2.4, 2.75].map((x, i) => box(i % 2 ? PORCELAIN : '#eab67c', [0.14, 0.03, 0.03], [x, 0.97, 0.2])),
];

/** The one kind of thing that glows: lamps. */
function lampParts() {
  return [
    ...desks.flatMap((desk, index) => stand([part(new ConeGeometry(0.17, 0.2, 14, 1, false).translate(index % 2 ? 0.45 : -0.45, 1.24, 0.25), GLOW)], desk)),
    ...stations.flatMap((station) => stand([box(GLOW, [1.44, 0.03, 0.07], [0, 2.525, 0.24])], station)),
    ...[-1, 1].flatMap((s) => stand([tube(GLOW, 0.09, 0.07, 0.34, [s * 1.38, 2.2, 0.16])], { x: 0, z: HALF_D, turn: Math.PI })),
    ...Array.from({ length: 6 }, (_, i) => part(new SphereGeometry(0.1, 12, 8).translate(Math.cos(i * Math.PI / 3) * 0.7, 3.98, 1.6 + Math.sin(i * Math.PI / 3) * 0.7), GLOW)),
  ];
}

/** Soft additive light where lamps too small to be real lights would fall. */
function poolParts() {
  const flat = (w: number, d: number, at: Size) => part(new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(...at), PORCELAIN);
  const upright = (w: number, h: number, at: Size) => part(new PlaneGeometry(w, h).translate(...at), PORCELAIN);
  return [
    ...desks.flatMap((desk, index) => stand([flat(1.1, 0.66, [index % 2 ? 0.15 : -0.15, 0.795, 0.35])], desk)),
    ...stations.flatMap((station) => stand([flat(3.4, 2.6, [0, 0.026, 0.8])], station)),
    ...stand([upright(1.1, 2, [-1.38, 2.3, 0.012]), upright(1.1, 2, [1.38, 2.3, 0.012])], { x: 0, z: HALF_D, turn: Math.PI }),
    flat(3.6, 3, [0, 0.03, HALF_D - 1.1]),
  ];
}

function windowGlass() {
  return join(desks.map(({ x, z, turn }, index) => {
    const pane = new PlaneGeometry(1.4, 3);
    const uv = pane.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (index + uv.getX(i)) / desks.length);
    return pane.translate(0, 2.42, -0.3).rotateY(turn).translate(x, 0, z);
  }));
}

function buildRoom() {
  return {
    shell: join(roomParts()), furniture: join(furnitureParts()), lamps: join(lampParts()), pools: join(poolParts()), glass: windowGlass(), book: new BoxGeometry(),
    column: new LatheGeometry([[0.5, 0.3], [0.5, 0.36], [0.24, 0.46], [0.13, 0.8], [0.09, 1.3], [0.15, 1.36], [0.15, 1.44], [0.07, 1.5], [0.055, 2.25], [0.13, 2.31], [0.13, 2.39], [0, 2.41]].map(([r, y]) => new Vector2(r, y)), 20),
    beam: new BoxGeometry(1, 0.06, 0.075), post: new CylinderGeometry(0.022, 0.022, 1, 8), ball: new SphereGeometry(1, 20, 12),
    chalk: chalkTexture(), dusk: duskTexture(), floor: floorTexture(), pool: poolTexture(), exit: makeSign('Way out', 'Back to the plaza'),
    panels: stations.map((_, index) => panelTexture(index)),
  };
}
type Built = ReturnType<typeof buildRoom>;

const ARMS = 7;
const LEAVES = 8;
const REACH = [1.1, 0.55, 0.28];
const RISE = [0.62, 0.52, 0.42];
const SPEED = [0.12, -0.26, 0.5];
const LEAF_COLORS = [PORCELAIN, '#4f86c6', BRASS, '#4f86c6', PORCELAIN, ORANGE, '#4f86c6', BRASS];
const pose = new Object3D();

/** A brass binary tree that turns like an orrery: every arm carries two more, down to eight worlds. */
function Orrery({ built, high, reducedMotion }: { built: Built; high: boolean; reducedMotion: () => boolean }) {
  const [arms, posts, balls] = [useRef<InstancedMesh>(null), useRef<InstancedMesh>(null), useRef<InstancedMesh>(null)];
  const time = useRef(4);
  const joints = useMemo(() => new Float32Array((ARMS + LEAVES) * 2), []);
  const place = () => {
    let y = ORRERY.y;
    for (let i = 0; i < ARMS; i++) {
      const level = i < 1 ? 0 : i < 3 ? 1 : 2;
      if (i === 1 || i === 3) y += RISE[level - 1]!;
      const [x, z, reach, rise] = [joints[i * 2]!, joints[i * 2 + 1]!, REACH[level]!, RISE[level]!];
      const angle = time.current * SPEED[level]! + i * 0.9;
      pose.rotation.y = angle;
      pose.position.set(x, y, z);
      pose.scale.set(reach * 2 + 0.08, 1 - level * 0.2, 1 - level * 0.2);
      pose.updateMatrix();
      arms.current!.setMatrixAt(i, pose.matrix);
      for (let end = 0; end < 2; end++) {
        const child = i * 2 + 1 + end;
        const sign = end ? 1 : -1;
        joints[child * 2] = x + Math.cos(angle) * reach * sign;
        joints[child * 2 + 1] = z - Math.sin(angle) * reach * sign;
        pose.position.set(joints[child * 2]!, y + rise / 2, joints[child * 2 + 1]!);
        pose.scale.set(1, rise, 1);
        pose.updateMatrix();
        posts.current!.setMatrixAt(child - 1, pose.matrix);
        const leaf = child - ARMS;
        pose.position.y = y + (leaf < 0 ? 0 : rise);
        pose.scale.setScalar(leaf < 0 ? 0.07 : 0.13 + (leaf * 5 % 4) * 0.025);
        pose.updateMatrix();
        balls.current!.setMatrixAt(child - 1, pose.matrix);
      }
    }
    [arms, posts, balls].forEach((ref) => { ref.current!.instanceMatrix.needsUpdate = true; });
  };
  useLayoutEffect(() => {
    for (let i = 0; i < ARMS - 1 + LEAVES; i++) balls.current!.setColorAt(i, tint.set(i < ARMS - 1 ? BRASS : LEAF_COLORS[i - ARMS + 1]!));
    place();
  });
  useFrame((_, delta) => {
    if (reducedMotion()) return;
    time.current += Math.min(delta, 0.05);
    place();
  });
  const brass = <meshStandardMaterial color={BRASS} metalness={0.4} roughness={0.32} />;
  return (
    <group position={[0, 0, ORRERY.z]}>
      <mesh geometry={built.column} castShadow={high}>{brass}</mesh>
      <instancedMesh ref={arms} args={[built.beam, undefined, ARMS]} castShadow={high} frustumCulled={false}>{brass}</instancedMesh>
      <instancedMesh ref={posts} args={[built.post, undefined, ARMS - 1 + LEAVES]} frustumCulled={false}>{brass}</instancedMesh>
      <instancedMesh ref={balls} args={[built.ball, undefined, ARMS - 1 + LEAVES]} castShadow={high} frustumCulled={false}><meshStandardMaterial roughness={0.3} /></instancedMesh>
    </group>
  );
}

function Books({ geometry }: { geometry: BufferGeometry }) {
  const mesh = useRef<InstancedMesh>(null);
  const books = useMemo(shelveBooks, []);
  useLayoutEffect(() => {
    books.forEach(({ matrix, color }, index) => {
      mesh.current!.setMatrixAt(index, matrix);
      mesh.current!.setColorAt(index, tint.set(color));
    });
  }, [books]);
  return <instancedMesh ref={mesh} args={[geometry, undefined, books.length]} frustumCulled={false}><meshStandardMaterial roughness={0.8} /></instancedMesh>;
}

function Lights({ high }: { high: boolean }) {
  const spot = useRef<SpotLight>(null);
  useLayoutEffect(() => {
    spot.current?.target.position.set(0, 1.6, ORRERY.z);
    spot.current?.target.updateMatrixWorld();
  }, [high]);
  return (
    <>
      <hemisphereLight args={['#ffe2bd', '#6b5a52', high ? 1.7 : 2.6]} />
      <pointLight position={[0, 3.7, 1.6]} color="#ffc98a" intensity={high ? 26 : 34} decay={1.6} />
      {high && <pointLight position={[0, 3.4, -1.6]} color="#ffd9ae" intensity={14} decay={1.6} />}
      {high && <spotLight ref={spot} position={[1.6, 4.6, 1.4]} angle={0.75} penumbra={0.8} intensity={70} decay={1.6} color="#ffe0b8" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03} />}
    </>
  );
}

function Scene({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  const built = useMemo(buildRoom, []);
  useEffect(() => () => Object.values(built).flat().forEach((resource) => resource.dispose()), [built]);
  return (
    <>
      <Lights high={high} />
      <mesh geometry={built.shell} receiveShadow={high}><meshStandardMaterial vertexColors roughness={0.72} /></mesh>
      <mesh geometry={built.furniture} castShadow={high} receiveShadow={high}><meshStandardMaterial vertexColors roughness={0.72} /></mesh>
      <mesh geometry={built.lamps}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh geometry={built.glass}><meshBasicMaterial map={built.dusk} /></mesh>
      <mesh geometry={built.pools}><meshBasicMaterial map={built.pool} transparent depthWrite={false} blending={AdditiveBlending} opacity={0.5} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow={high}><planeGeometry args={[WIDTH, DEPTH]} /><meshStandardMaterial map={built.floor} roughness={0.6} /></mesh>
      <mesh position={[0, BOARD.y, 0.085 - HALF_D]} receiveShadow={high}><planeGeometry args={[BOARD.width, BOARD.height]} /><meshStandardMaterial map={built.chalk} roughness={0.9} /></mesh>
      <mesh position={[0, 1.3, HALF_D + 0.3]} rotation-y={Math.PI}><planeGeometry args={[2, 2.6]} /><meshBasicMaterial color="#e8954a" /></mesh>
      <mesh position={[0, 3.14, HALF_D - 0.06]} rotation-y={Math.PI}><planeGeometry args={[1.6, 0.5]} /><meshBasicMaterial map={built.exit} /></mesh>
      {stations.map(({ entry, x, z, turn }, index) => (
        <mesh key={entry.title} position={[x + Math.sin(turn) * 0.012, PANEL.y, z + Math.cos(turn) * 0.012]} rotation-y={turn}>
          <planeGeometry args={[PANEL.width, PANEL.height]} />
          <meshStandardMaterial map={built.panels[index]} emissiveMap={built.panels[index]} emissive="#ffffff" emissiveIntensity={0.3} roughness={0.8} />
        </mesh>
      ))}
      <Books geometry={built.book} />
      <Orrery built={built} high={high} reducedMotion={reducedMotion} />
    </>
  );
}

export const Institute: Interior = { size: [WIDTH, HEIGHT, DEPTH], solids, exhibits, Scene };
