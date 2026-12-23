import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, PlaneGeometry, RepeatWrapping, SphereGeometry, SRGBColorSpace,
} from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { portfolio } from '../../content/portfolio';
import type { Point } from '../../world/room';
import type { Exhibit, Interior, Solid } from './types';

type Role = (typeof portfolio.experience)[number];
type Motion = { reducedMotion: () => boolean };

const SIZE: Point = [11, 4, 10];
const [HALF_X, HALF_Z] = [SIZE[0] / 2, SIZE[2] / 2];
const DOOR = { width: 2, height: 2.6 };
const [NIGHT, AMBER, GLOW, ORANGE, INK, PORCELAIN] = ['#1c3a63', '#d9a066', '#ffd79a', '#ff6a00', '#14161b', '#f5f5f7'];
const [WOOD, DARK_WOOD, SLAT, STEEL, SILVER] = ['#8a5f3c', '#4a3224', '#6b5140', '#39404b', '#b4bac4'];
const PAPERS = ['#f6c56f', '#e79a62', '#7fa6d6', '#8fbf9b', PORCELAIN] as const;

function useBuilt<T extends { dispose: () => void }>(make: () => T): T {
  // Content is fixed at build time, so each piece is made once per visit.
  const built = useMemo(make, []);
  useEffect(() => () => built.dispose(), [built]);
  return built;
}

/** Repeatable 0..1 noise, so the room looks the same on every visit. */
const chance = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
};

// --- Furniture: parts carry their own colour, so a whole zone merges into one draw call. ---

function dye(source: BufferGeometry, color: string) {
  const geometry = source.index ? source.toNonIndexed() : source;
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  return geometry.deleteAttribute('uv');
}

const BEVEL_FROM = 0.05;
function box(size: Point, at: Point, color: string, turn = 0, tilt = 0) {
  const thin = Math.min(...size);
  const shape = thin < BEVEL_FROM ? new BoxGeometry(...size) : new RoundedBoxGeometry(...size, 1, Math.min(0.03, thin * 0.3));
  return dye(shape.rotateX(tilt).rotateY(turn).translate(...at), color);
}
const tube = (top: number, bottom: number, height: number, at: Point, color: string) =>
  dye(new CylinderGeometry(top, bottom, height, 14).translate(...at), color);
const plane = (width: number, height: number, at: Point, color: string, turn = 0, tilt = 0) =>
  dye(new PlaneGeometry(width, height).rotateX(tilt).rotateY(turn).translate(...at), color);
const ball = (radius: number, at: Point, color: string) => dye(new SphereGeometry(radius, 8, 6).translate(...at), color);

function merge(parts: BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return merged;
}

function plant([x, y, z]: Point, scale: number, leaves = 15) {
  const pot = [
    tube(0.24 * scale, 0.17 * scale, 0.42 * scale, [x, y + 0.21 * scale, z], '#c9a27e'),
    tube(0.21 * scale, 0.21 * scale, 0.02, [x, y + 0.42 * scale, z], '#2a2119'),
  ];
  return [...pot, ...Array.from({ length: leaves }, (_, i) => {
    const reach = (0.4 + 0.45 * chance(i + x)) * scale;
    const leaf = new SphereGeometry(1, 6, 5).scale(0.085 * scale, reach, 0.018 * scale).translate(0, reach * 0.95, 0);
    return dye(leaf.rotateX(0.12 + 0.75 * chance(i * 3 + z)).rotateY(i * 2.4).translate(x, y + 0.4 * scale, z), i % 3 ? '#3f7350' : '#5d9468');
  })];
}

const chair = (x: number, z: number, turn: number) => [
  box([0.5, 0.09, 0.48], [0, 0.48, 0], NIGHT), box([0.46, 0.5, 0.07], [0, 0.84, 0.25], NIGHT, 0, 0.12),
  box([0.06, 0.3, 0.04], [0, 0.6, 0.27], STEEL), tube(0.03, 0.03, 0.34, [0, 0.27, 0], STEEL),
  box([0.56, 0.05, 0.07], [0, 0.03, 0], STEEL), box([0.07, 0.05, 0.56], [0, 0.03, 0], STEEL),
].map((part) => part.rotateY(turn).translate(x, 0, z));

const desk = (x: number, width: number, z: number) => [
  box([width, 0.06, 0.76], [x, 0.75, z], WOOD), box([width - 0.1, 0.1, 0.66], [x, 0.68, z], DARK_WOOD),
  ...[0.18, 0.48].map((y) => box([0.42, 0.29, 0.6], [x + width / 2 - 0.3, y, z], '#c7ccd4')),
  ...[-1, 1].flatMap((side) => [-0.28, 0.28].map((edge) => box([0.06, 0.72, 0.06], [x + side * (width / 2 - 0.07), 0.36, z + edge], STEEL))),
];

const laptop = (x: number, z: number, turn = 0) => [
  box([0.36, 0.02, 0.25], [0, 0, 0], SILVER), box([0.31, 0.006, 0.12], [0, 0.012, -0.03], INK),
  box([0.36, 0.24, 0.016], [0, 0.11, -0.16], SILVER, 0, -0.25), box([0.33, 0.2, 0.006], [0, 0.112, -0.149], '#28425f', 0, -0.25),
].map((part) => part.rotateY(turn).translate(x, 0.79, z));

const mug = (x: number, y: number, z: number, color: string = PORCELAIN) => [
  tube(0.045, 0.04, 0.1, [x, y + 0.05, z], color), box([0.045, 0.05, 0.014], [x + 0.055, y + 0.05, z], color),
];
const books = (x: number, y: number, z: number) =>
  [NIGHT, AMBER, '#5b6f63'].map((color, i) => box([0.3 - i * 0.03, 0.045, 0.22], [x, y + 0.022 + i * 0.045, z], color, i * 0.16));
const board = (x: number, frame: string, face: string) => [
  box([2.2, 1.35, 0.06], [x, 1.78, 0.06], frame), box([2.08, 1.23, 0.03], [x, 1.78, 0.09], face),
];

// --- Role zones in local space: the wall is z = 0, the room is towards +z, and `x` is the middle of the desk. ---

type Props = { parts: (x: number) => BufferGeometry[]; solids: (x: number) => Solid[]; monitor?: boolean };
const block = (x: number, z: number, half: Point): Solid => ({ half, position: [x, half[1], z] });
const seat = (x: number, z: number) => block(x, z, [0.27, 0.5, 0.27]);
const workDesk = (x: number) => [...desk(x, 1.9, 0.48), ...laptop(x + 0.1, 0.5, 0.2), ...mug(x - 0.55, 0.78, 0.62), ...chair(x, 1.15, 0.4)];
const workSolids = (x: number) => [block(x, 0.48, [0.95, 0.4, 0.4]), seat(x, 1.15)];

/** Internship: a planning board of blank sticky notes. */
const planning: Props = {
  solids: workSolids,
  parts: (x) => {
    const notes = Array.from({ length: 32 }, (_, i) => ({ i, column: i % 4, row: i >> 3, half: i & 4 ? 1 : -1 }))
      .filter(({ i, column, row }) => row < 4 - (column % 3) && chance(i + 5) > 0.15);
    return [
      ...workDesk(x), ...board(x, WOOD, '#dfe3e8'), box([0.24, 0.05, 0.24], [x - 0.3, 0.8, 0.28], GLOW, 0.2),
      ...[0, 1, 2, 3].map((column) => box([0.36, 0.05, 0.012], [x - 0.77 + column * 0.513, 2.28, 0.11], STEEL)),
      ...[0, 1, 2].map((column) => box([0.012, 1.1, 0.01], [x - 0.513 + column * 0.513, 1.78, 0.108], '#8f959f')),
      ...notes.map(({ i, column, row, half }) => box([0.18, 0.18, 0.012],
        [x - 0.77 + column * 0.513 + half * 0.11, 2.09 - row * 0.24 + chance(i + 2) * 0.03, 0.115], i === 9 ? ORANGE : PAPERS[Math.floor(chance(i) * 4)]!)),
    ];
  },
};

/** Ambassador: a cork noticeboard of blank flyers, a flyer table and a lectern. */
const campus: Props = {
  solids: (x) => [block(x, 0.45, [0.7, 0.4, 0.4]), block(x + 1.2, 1.13, [0.36, 0.6, 0.32])],
  parts: (x) => {
    const stand = x + 1.2;
    return [
      ...desk(x, 1.4, 0.45), ...books(x - 0.48, 0.78, 0.4), ...board(x, DARK_WOOD, '#b98a59'),
      ...[0, 1, 2].map((i) => box([0.22, 0.05 + i * 0.03, 0.3], [x - 0.1 + i * 0.27, 0.805 + i * 0.015, 0.46], PAPERS[4 - i]!, 0.06 * i)),
      box([0.72, 0.05, 0.6], [stand, 0.03, 1.15], DARK_WOOD), box([0.42, 0.98, 0.32], [stand, 0.53, 1.12], WOOD),
      box([0.48, 0.05, 0.38], [stand, 1.03, 1.12], DARK_WOOD), box([0.62, 0.05, 0.48], [stand, 1.13, 1.12], WOOD, 0, -0.32),
      box([0.4, 0.012, 0.29], [stand, 1.165, 1.11], PORCELAIN, 0, -0.32), box([0.26, 0.5, 0.02], [stand, 0.6, 1.285], NIGHT),
      tube(0.008, 0.008, 0.3, [stand + 0.22, 1.26, 1.2], INK), ball(0.035, [stand + 0.22, 1.42, 1.2], INK),
      ...Array.from({ length: 12 }, (_, i) => {
        const [px, tall] = [x - 0.82 + (i % 6) * 0.33, 0.32 + chance(i) * 0.16];
        const py = (i < 6 ? 2.08 : 1.49) + chance(i + 4) * 0.05;
        return [
          box([0.26, tall, 0.012], [px, py, 0.113], i === 8 ? NIGHT : PAPERS[(i * 3) % 5]!), box([0.17, 0.02, 0.006], [px, py + tall * 0.28, 0.122], '#7f8794'),
          box([0.17, tall * 0.3, 0.006], [px, py - 0.03, 0.122], '#a9b2bf'), ball(0.016, [px, py + tall / 2 - 0.01, 0.13], AMBER),
        ];
      }).flat(),
    ];
  },
};

/** Founder: one small desk before the city, with a website wireframe on the monitor. */
const founder: Props = {
  monitor: true,
  solids: (x) => [block(x, 0.6, [0.85, 0.4, 0.4]), seat(x + 0.75, 1.32)],
  parts: (x) => [
    ...desk(x, 1.7, 0.6), ...chair(x + 0.75, 1.32, 0.7), ...mug(x + 0.68, 0.78, 0.72, ORANGE), ...books(x - 0.62, 0.78, 0.45),
    box([0.98, 0.62, 0.05], [x, 1.3, 0.42], INK), box([0.07, 0.24, 0.05], [x, 0.93, 0.38], STEEL), box([0.32, 0.02, 0.2], [x, 0.79, 0.42], STEEL),
    box([0.46, 0.02, 0.15], [x - 0.05, 0.79, 0.76], '#cdd2da'), box([0.07, 0.025, 0.11], [x + 0.32, 0.79, 0.77], '#cdd2da'),
    box([0.21, 0.006, 0.29], [x - 0.55, 0.785, 0.8], PORCELAIN, 0.2), ...plant([x + 0.68, 0.78, 0.4], 0.28, 9),
  ],
};

/** Any role beyond the three above still gets an ordinary working desk. */
const everyday: Props = {
  solids: workSolids,
  parts: (x) => [...workDesk(x), box([1.7, 0.05, 0.26], [x, 1.6, 0.14], WOOD), ...books(x - 0.5, 1.625, 0.14), ...plant([x + 0.5, 1.62, 0.15], 0.3, 9)],
};

/** `side` is the end of the zone that holds the reading panel, turned by `lean` to face the door. */
type Slot = { at: [number, number]; turn: -1 | 0 | 1; side: -1 | 1; lean: number };
const SLOTS: Slot[] = [
  { at: [-HALF_X, -1.05], turn: 1, side: 1, lean: -0.62 },
  { at: [HALF_X, -1.05], turn: -1, side: -1, lean: 0.62 },
  { at: [0.45, -HALF_Z + 0.35], turn: 0, side: -1, lean: 0.12 },
  { at: [HALF_X, 3.05], turn: -1, side: -1, lean: 0.62 },
];
const PANEL = { width: 1.4, height: 1.8, x: 1.6, y: 1.42, z: 0.8 };
/** Panels on the side walls stand out from the wall, so the arriving camera frames them whole down to a 16:10 screen. */
const panelZ = ({ turn }: Slot) => (turn ? 1.4 : PANEL.z);
const deskAt = ({ side }: Slot) => -side * 0.35;

// ponytail: four desks fill the floor; a fifth role needs a bigger room.
const zones = portfolio.experience.slice(0, SLOTS.length)
  .map((role, index) => ({ role, slot: SLOTS[index]!, props: [planning, campus, founder][index] ?? everyday }));
type ZoneProps = (typeof zones)[number];
const hasSideboard = zones.length < SLOTS.length;

const toRoom = ({ at: [left, back], turn }: Slot, [x, y, z]: Point): Point =>
  turn === 0 ? [left + x, y, back + z] : [left + turn * z, y, back - turn * x];

const zoneSolids = ({ slot, props }: ZoneProps): Solid[] =>
  [block(slot.side * PANEL.x, panelZ(slot), [slot.turn ? 0.66 : 0.76, 1.1, slot.turn ? 0.5 : 0.26]), ...props.solids(deskAt(slot))]
    .map(({ half: [x, y, z], position }) => ({ half: slot.turn ? [z, y, x] : [x, y, z], position: toRoom(slot, position) }));

/** "Founder, Tanvo" is a role at a place; anything without a comma is kept whole. */
function splitTitle(title: string): [string, string] {
  const comma = title.lastIndexOf(', ');
  return comma > 0 ? [title.slice(0, comma), title.slice(comma + 2)] : [title, ''];
}

const exhibits: Exhibit[] = zones.map(({ role, slot }) =>
  ({ title: splitTitle(role.title).filter(Boolean).at(-1) ?? role.title, position: toRoom(slot, [slot.side * 0.55, 0, slot.turn ? 2.7 : 2.35]), radius: 1.4 }));

// --- Painted surfaces ---

function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  if (context) draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(...repeat);
  }
  return texture;
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  return text.split(/\s+/).reduce<string[]>((lines, word) => {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    return lines.length && context.measureText(joined).width <= width ? [...lines.slice(0, -1), joined] : [...lines, word];
  }, []);
}

const SHEET = { width: 896, height: 1152, margin: 68, top: 134, leading: 1.18 };
function paintRole({ title, period, detail }: Role) {
  const [role, place] = splitTitle(title);
  const room = SHEET.width - SHEET.margin * 2;
  const blocks = [
    { text: role, size: 92, weight: 700, color: INK, gap: 30 }, { text: place, size: 66, weight: 600, color: '#a33f00', gap: 44 },
    { text: period ?? '', size: 56, weight: 600, color: NIGHT, gap: 40 }, { text: detail ?? '', size: 60, weight: 500, color: '#2c313a', gap: 0 },
  ].filter(({ text }) => text);
  return paint(SHEET.width, SHEET.height, (context) => {
    const layOut = (scale: number) => blocks.map((item) => {
      context.font = `${item.weight} ${item.size * scale}px Archivo, system-ui, sans-serif`;
      const lines = wrap(context, item.text, room);
      const widest = Math.max(...lines.map((line) => context.measureText(line).width));
      return { ...item, font: context.font, lines, widest, step: item.size * scale * SHEET.leading };
    });
    const fits = (rows: ReturnType<typeof layOut>) => rows.every(({ widest }) => widest <= room)
      && rows.reduce((sum, { step, gap, lines }) => sum + lines.length * step + gap, SHEET.top + SHEET.margin) <= SHEET.height;
    // Short entries grow to fill the board, long ones shrink until nothing is clipped.
    let scale = 1.6;
    let rows = layOut(scale);
    while (!fits(rows) && scale > 0.2) rows = layOut(scale -= 0.05);
    context.fillStyle = PORCELAIN;
    context.fillRect(0, 0, SHEET.width, SHEET.height);
    context.fillStyle = ORANGE;
    context.fillRect(SHEET.margin, 72, 120, 14);
    context.textBaseline = 'top';
    rows.reduce((top, { font, color, lines, step, gap }) => {
      Object.assign(context, { font, fillStyle: color });
      lines.forEach((line, i) => context.fillText(line, SHEET.margin, top + i * step));
      return top + lines.length * step + gap;
    }, SHEET.top);
  });
}

/** Blank blocks only: a page layout, not a claim about any real site. */
const paintWireframe = () => paint(512, 320, (context) => {
  const cards = [28, 184, 340].flatMap((x) => [[PORCELAIN, x, 222, 142, 80], ['#b4c3d6', x + 10, 232, 122, 36], ['#a7b4c4', x + 10, 280, 90, 8]] as const);
  for (const [color, x, y, width, height] of [
    ['#dfe6ee', 0, 0, 512, 320], [NIGHT, 0, 0, 512, 34], [PORCELAIN, 16, 12, 60, 10], ['#8fa6c2', 360, 13, 34, 8], ['#8fa6c2', 408, 13, 34, 8],
    ['#3b4d66', 28, 66, 200, 20], ['#3b4d66', 28, 94, 150, 20], ['#a7b4c4', 28, 130, 190, 8], ['#a7b4c4', 28, 146, 160, 8],
    [ORANGE, 28, 170, 84, 24], ['#b4c3d6', 270, 60, 214, 138], ...cards,
  ] as const) {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  }
});

const paintWayOut = () => paint(512, 128, (context) => {
  context.fillStyle = INK;
  context.fillRect(0, 0, 512, 128);
  Object.assign(context, { fillStyle: GLOW, font: '600 72px Archivo, system-ui, sans-serif', textAlign: 'center', textBaseline: 'middle' });
  context.fillText('Way out', 256, 68);
});

// --- The city: three depths of real towers either side of an avenue that runs to the horizon. ---

const STREET = -26;
const AVENUE = 7;
const PANES = 16;
/** Nearer towers are dark with crisp windows; distant ones fade into the haze. */
const LAYERS = [
  { near: 34, far: 66, spread: 66, count: 26, low: 9, tall: 25, cell: 1.2, wall: '#0f1a2b', lit: 0.36 },
  { near: 80, far: 126, spread: 130, count: 44, low: 17, tall: 24, cell: 1.9, wall: '#213653', lit: 0.4 },
  { near: 145, far: 205, spread: 215, count: 70, low: 25, tall: 30, cell: 3, wall: '#5b6478', lit: 0.28 },
];
type Layer = (typeof LAYERS)[number];

const paintSky = () => paint(4, 512, (context) => {
  const dusk = context.createLinearGradient(0, 0, 0, 512);
  ([[0, '#0d2142'], [0.4, NIGHT], [0.6, '#5a6a84'], [0.72, '#d0966a'], [0.8, '#ffbd80'], [1, '#8a5a3c']] as const).forEach(([stop, color]) => dusk.addColorStop(stop, color));
  context.fillStyle = dusk;
  context.fillRect(0, 0, 4, 512);
});

const paintFacade = ({ wall, lit, count }: Layer) => paint(512, 512, (context) => {
  context.fillStyle = wall;
  context.fillRect(0, 0, 512, 512);
  for (let i = 0; i < PANES * PANES; i++) {
    context.globalAlpha = chance(i + count) < lit ? 0.45 + 0.55 * chance(i * 3) : 0.07;
    context.fillStyle = chance(i * 7) > 0.84 ? '#bcd3f2' : chance(i * 5) > 0.5 ? GLOW : '#ffb765';
    context.fillRect((i % PANES) * 32 + 8, Math.floor(i / PANES) * 32 + 9, 17, 15);
  }
}, [1, 1]);

const paintBlocks = () => paint(128, 128, (context) => {
  context.fillStyle = '#141824';
  context.fillRect(0, 0, 128, 128);
  context.fillStyle = '#4a3529';
  context.fillRect(0, 0, 128, 14);
  context.fillRect(0, 0, 14, 128);
  context.fillStyle = '#ffc078';
  for (let i = 0; i < 4; i++) { context.fillRect(i * 32 + 14, 5, 5, 4); context.fillRect(5, i * 32 + 14, 4, 5); }
}, [24, 9]);

function tower(width: number, height: number, cell: number, at: Point, seed: number) {
  const geometry = new BoxGeometry(width, height, width);
  const uv = geometry.getAttribute('uv');
  const shift = Math.floor(chance(seed) * PANES) / PANES;
  const [across, up] = [Math.round(width / cell) / PANES, Math.round(height / (cell * 1.4)) / PANES];
  for (let i = 0; i < uv.count; i++) {
    // Vertices 8 to 15 are the roof and base: they sample plain wall between windows.
    if (i >= 8 && i < 16) uv.setXY(i, 0.002, 0.002);
    else uv.setXY(i, uv.getX(i) * across + shift, uv.getY(i) * up + shift);
  }
  return geometry.translate(at[0], at[1] + height / 2, at[2]);
}

const buildTowers = ({ near, far, spread, count, low, tall, cell }: Layer) => merge(Array.from({ length: count }, (_, i) => {
  const seed = i * 9 + count;
  const width = near * 0.12 + chance(seed) * near * 0.1;
  const height = low + chance(seed + 1) ** 2 * tall;
  const x = (i % 2 ? 1 : -1) * (AVENUE + width / 2 + (Math.floor(i / 2) / (count / 2)) * spread);
  const z = -near - chance(seed + 2) * (far - near);
  const parts = [tower(width, height, cell, [x, STREET, z], seed + 3)];
  if (chance(seed + 4) > 0.45) parts.push(tower(width * 0.62, height * 0.16, cell, [x, STREET + height, z], seed + 5));
  if (chance(seed + 6) > 0.65) parts.push(tower(near * 0.006, height * 0.32, 99, [x, STREET + height, z], 0));
  return parts;
}).flat());

function Towers({ layer }: { layer: Layer }) {
  const geometry = useBuilt(() => buildTowers(layer));
  const map = useBuilt(() => paintFacade(layer));
  return <mesh geometry={geometry}><meshBasicMaterial map={map} fog={false} /></mesh>;
}

/** One direction of traffic: pairs of lamps that scroll along the avenue. */
function Lane({ x, color, speed, reducedMotion }: { x: number; color: string; speed: number } & Motion) {
  const map = useBuilt(() => paint(64, 1024, (context) => {
    context.fillStyle = '#2b2226';
    context.fillRect(0, 0, 64, 1024);
    context.fillStyle = color;
    for (let i = 0; i < 44; i++) for (const lamp of [0, 13]) context.fillRect(7 + (i % 2) * 31 + lamp, chance(i + x) * 1000, 6, 9);
  }, [1, 2]));
  useFrame((_, delta) => {
    if (!reducedMotion()) map.offset.y = (map.offset.y + Math.min(delta, 0.05) * speed) % 1;
  });
  return <mesh position={[x, STREET + 0.1, -120]} rotation-x={-Math.PI / 2}><planeGeometry args={[4.6, 220]} /><meshBasicMaterial map={map} fog={false} /></mesh>;
}

function City({ reducedMotion }: Motion) {
  const sky = useBuilt(paintSky);
  const blocks = useBuilt(paintBlocks);
  return (
    <group>
      <mesh position={[0, 27, -232]}><planeGeometry args={[640, 130]} /><meshBasicMaterial map={sky} fog={false} /></mesh>
      <mesh position={[0, STREET, -120]} rotation-x={-Math.PI / 2}><planeGeometry args={[640, 226]} /><meshBasicMaterial map={blocks} fog={false} /></mesh>
      {LAYERS.map((layer) => <Towers key={layer.near} layer={layer} />)}
      <Lane x={-2.6} color="#ffe2ae" speed={-0.022} reducedMotion={reducedMotion} />
      <Lane x={2.6} color="#ff5a2a" speed={0.018} reducedMotion={reducedMotion} />
    </group>
  );
}

// --- The room itself ---

function buildShell() {
  const [width, height, depth] = SIZE;
  const cheek = (width - DOOR.width) / 2;
  const wall = '#66738a';
  const tiles = Array.from({ length: 100 }, (_, i) => plane(1.1, 1, [(i % 10) * 1.1 - 4.95, 0, Math.floor(i / 10) - 4.5],
    ['#46536a', '#4d5a70', '#404c62'][Math.floor(chance(i) * 3)]!, 0, -Math.PI / 2));
  return merge([
    ...tiles, plane(width, depth, [0, height, 0], '#4a566b', 0, Math.PI / 2),
    ...[-1, 1].flatMap((side) => [
      plane(depth, height, [side * HALF_X, height / 2, 0], wall, -side * Math.PI / 2),
      plane(cheek, height, [side * (DOOR.width + cheek) / 2, height / 2, HALF_Z], wall, Math.PI),
    ]),
    plane(DOOR.width, height - DOOR.height, [0, (height + DOOR.height) / 2, HALF_Z], wall, Math.PI),
  ]);
}

/** Mirrored left and right: door leaves and frame, skirting, rail and timber slats. */
const buildSide = (side: number) => [
  box([0.14, DOOR.height + 0.1, 0.24], [side * 1.07, 1.33, HALF_Z - 0.04], WOOD), box([0.97, 2.56, 0.06], [side * 0.495, 1.29, HALF_Z + 0.04], '#7b5133'),
  box([0.62, 1.1, 0.03], [side * 0.5, 1.75, HALF_Z], '#93663f'), box([0.62, 0.7, 0.03], [side * 0.5, 0.62, HALF_Z], '#93663f'),
  box([0.05, 0.6, 0.06], [side * 0.1, 1.15, HALF_Z - 0.05], AMBER), box([4.36, 0.16, 0.05], [side * 3.32, 0.08, HALF_Z - 0.03], DARK_WOOD),
  box([0.05, 0.16, SIZE[2]], [side * (HALF_X - 0.03), 0.08, 0], DARK_WOOD), box([0.07, 0.07, SIZE[2]], [side * (HALF_X - 0.03), 2.76, 0], WOOD),
  box([4.36, 0.07, 0.07], [side * 3.32, 2.76, HALF_Z - 0.03], WOOD), box([0.95, 0.52, 0.22], [-4.9, 0.36, 3.4 + side * 1.1], NIGHT),
  ...Array.from({ length: 27 }, (_, i) => box([0.03, 2.6, 0.08], [side * (HALF_X - 0.015), 1.45, i * 0.17 - 3.3], SLAT)),
  ...Array.from({ length: 25 }, (_, i) => box([0.08, 2.6, 0.03], [side * (1.28 + i * 0.17), 1.45, HALF_Z - 0.015], SLAT)),
  ...plant([side * 4.95, 0, -4.35], 1.25), box([0.7, 0.16, 0.96], [-4.78, 0.48, 3.4 + side * 0.49], '#2f5587'),
];

const buildWindowWall = () => [
  box([SIZE[0], 0.3, 0.34], [0, 0.15, -HALF_Z + 0.05], DARK_WOOD), box([SIZE[0], 0.05, 0.42], [0, 0.32, -HALF_Z + 0.08], WOOD),
  box([SIZE[0], 0.3, 0.3], [0, 3.86, -HALF_Z], STEEL), box([SIZE[0], 0.05, 0.1], [0, 3.05, -HALF_Z], STEEL),
  ...[-5.44, -3.3, -1.5, 1.5, 3.3, 5.44].map((x) => box([0.1, 4, 0.2], [x, 2, -HALF_Z], STEEL)),
  ...[-3.4, -1.1, 1.2, 3.5].map((z) => box([SIZE[0], 0.2, 0.16], [0, 3.92, z], '#37404d')),
];

const buildLounge = () => [
  box([3, 0.02, 2.5], [-3.85, 0.01, 3.35], AMBER), box([2.84, 0.022, 2.34], [-3.85, 0.013, 3.35], '#2d4a70'),
  box([0.95, 0.3, 2.2], [-4.9, 0.26, 3.4], NIGHT), box([0.26, 0.62, 2.2], [-5.3, 0.62, 3.4], NIGHT),
  box([0.16, 0.38, 0.4], [-5.04, 0.74, 2.75], AMBER, 0.15), box([0.16, 0.38, 0.4], [-5.04, 0.74, 4.02], '#cdd6e2', -0.12),
  tube(0.46, 0.46, 0.05, [-3.4, 0.4, 3.4], WOOD), tube(0.05, 0.05, 0.36, [-3.4, 0.2, 3.4], STEEL), tube(0.28, 0.28, 0.03, [-3.4, 0.03, 3.4], STEEL),
  ...books(-3.5, 0.425, 3.3), ...mug(-3.18, 0.425, 3.6), ...plant([-5, 0, 1.75], 0.95),
];

const buildSideboard = () => [
  box([0.5, 0.86, 2], [5.22, 0.45, 3.4], WOOD), box([0.56, 0.05, 2.06], [5.21, 0.9, 3.4], '#d8d3ca'),
  ...[-0.5, 0, 0.5].map((z) => box([0.02, 0.7, 0.02], [4.965, 0.46, 3.4 + z], DARK_WOOD)), box([0.36, 0.42, 0.34], [5.24, 1.14, 2.85], STEEL),
  box([0.1, 0.05, 0.2], [5.03, 1.2, 2.85], SILVER), box([0.14, 0.03, 0.26], [5.02, 0.95, 2.85], INK),
  ...[0, 1, 2].flatMap((i) => mug(5.15, 0.925, 3.3 + i * 0.16, i === 1 ? AMBER : PORCELAIN)), ...plant([5.2, 0.92, 4.1], 0.42, 11),
];

const buildFixtures = () => merge([
  ...buildSide(-1), ...buildSide(1), box([2.28, 0.14, 0.24], [0, 2.68, HALF_Z - 0.04], WOOD),
  ...buildWindowWall(), ...buildLounge(), ...(hasSideboard ? buildSideboard() : []),
]);

const buildGlow = () => merge([
  ...[-2.1, 2.1].map((x) => box([0.09, 0.05, 8.6], [x, 3.79, 0], GLOW)),
  // The same light outlines the way out.
  box([2, 0.05, 0.05], [0, 2.58, HALF_Z - 0.14], GLOW), ...[-1, 1].map((side) => box([0.04, 2.5, 0.05], [side * 0.98, 1.31, HALF_Z - 0.14], GLOW)),
]);

const buildZone = ({ slot, props }: ZoneProps) => merge([
  ...props.parts(deskAt(slot)),
  ...[
    box([PANEL.width + 0.1, PANEL.height + 0.1, 0.07], [0, PANEL.y, 0], WOOD), box([PANEL.width + 0.2, 0.06, 0.5], [0, 0.03, 0], DARK_WOOD),
    ...[-0.5, 0.5].map((x) => box([0.07, 0.6, 0.06], [x, 0.3, 0], STEEL)),
  ].map((part) => part.rotateY(slot.lean).translate(slot.side * PANEL.x, 0, panelZ(slot))),
]);

function Monitor({ x }: { x: number }) {
  const page = useBuilt(paintWireframe);
  return <mesh position={[x, 1.3, 0.448]}><planeGeometry args={[0.92, 0.56]} /><meshBasicMaterial map={page} color="#c4c8d0" /></mesh>;
}

function Zone(zone: ZoneProps) {
  const { role, slot, props } = zone;
  const parts = useBuilt(() => buildZone(zone));
  const text = useBuilt(() => paintRole(role));
  return (
    <group position={[slot.at[0], 0, slot.at[1]]} rotation-y={slot.turn * Math.PI / 2}>
      <mesh geometry={parts} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.78} /></mesh>
      <group position={[slot.side * PANEL.x, PANEL.y, panelZ(slot)]} rotation-y={slot.lean}>
        <mesh position-z={0.04}>
          <planeGeometry args={[PANEL.width, PANEL.height]} />
          <meshStandardMaterial map={text} emissiveMap={text} emissive="#ffffff" emissiveIntensity={0.3} roughness={0.9} />
        </mesh>
      </group>
      {props.monitor && <Monitor x={deskAt(slot)} />}
    </group>
  );
}

const Lights = ({ high }: { high: boolean }) => high ? (
  <>
    <hemisphereLight args={['#b4c6e2', '#94765a', 1.7]} />
    <spotLight position={[0, 3.7, 2.2]} angle={1.35} penumbra={0.7} color="#ffe0b0" intensity={34} decay={1.5}
      castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03} />
    {[-2.6, 2.6].map((x) => <pointLight key={x} position={[x, 3.3, -1.2]} color={GLOW} intensity={16} decay={1.7} />)}
  </>
) : (
  <><hemisphereLight args={['#c3d2ea', '#9a7f66', 2.7]} /><pointLight position={[0, 3.3, 0]} color={GLOW} intensity={28} decay={1.6} /></>
);

function Scene({ high, reducedMotion }: { high: boolean } & Motion) {
  const shell = useBuilt(buildShell);
  const fixtures = useBuilt(buildFixtures);
  const glow = useBuilt(buildGlow);
  const wayOut = useBuilt(paintWayOut);
  return (
    <group>
      <Lights high={high} />
      <City reducedMotion={reducedMotion} />
      <mesh geometry={shell} receiveShadow><meshStandardMaterial vertexColors roughness={0.85} /></mesh>
      <mesh geometry={fixtures} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.75} /></mesh>
      <mesh geometry={glow}><meshBasicMaterial vertexColors /></mesh>
      <mesh position={[0, 3.02, HALF_Z - 0.02]} rotation-y={Math.PI}><planeGeometry args={[1.2, 0.3]} /><meshBasicMaterial map={wayOut} /></mesh>
      {zones.map((zone, index) => <Zone key={index} {...zone} />)}
    </group>
  );
}

const solids: Solid[] = [
  ...zones.flatMap(zoneSolids), block(0, -HALF_Z + 0.15, [HALF_X, 0.2, 0.15]),
  block(-4.95, 3.4, [0.55, 0.5, 1.25]), block(-3.4, 3.4, [0.42, 0.22, 0.42]),
  block(-4.95, -4.35, [0.32, 0.7, 0.32]), block(4.95, -4.35, [0.32, 0.7, 0.32]), block(-5, 1.75, [0.26, 0.7, 0.26]),
  ...(hasSideboard ? [block(5.21, 3.4, [0.29, 0.47, 1.03])] : []),
];

export const Company: Interior = { size: SIZE, solids, exhibits, Scene };
