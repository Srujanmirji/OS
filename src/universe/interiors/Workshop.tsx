import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CapsuleGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, IcosahedronGeometry,
  LatheGeometry, MathUtils, Matrix4, Object3D, PlaneGeometry, Quaternion, SphereGeometry, SRGBColorSpace, TextureLoader, TorusGeometry, Vector2, Vector3,
} from 'three';
import type { ComponentType } from 'react';
import type { InstancedMesh, Mesh, Texture } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { portfolio } from '../../content/portfolio';
import { smallImage } from '../../content/schema';
import type { ProjectImage } from '../../content/schema';
import type { Point } from '../../world/room';
import { buildings, lamps, planting } from '../buildings';
import type { Interior } from './types';

type Project = (typeof portfolio.projects)[number];
type SceneProps = { high: boolean; reducedMotion: () => boolean };
type Paint = (context: CanvasRenderingContext2D, width: number, height: number) => void;

const [WIDTH, HEIGHT, DEPTH]: Point = [12, 5.6, 17];
const { PI } = Math;
const C = {
  night: '#1c3a63', deep: '#142a49', blue: '#3d6ea3', amber: '#d9a066', glow: '#ffd79a', orange: '#ff6a00', ink: '#080808', plate: '#14151c', bezel: '#0a0b0f', cream: '#f6e9d2', lamp: '#ffb35c', paper: '#f5f5f7',
  timber: '#6b4a36', oak: '#98724f', dark: '#3a2a20', steel: '#77808c', iron: '#2a2e36', stone: '#c79a8c', leaf: '#3f7a72', clay: '#c98d53',
};
const FLOORING = ['#54443b', '#4b3c35', '#5e4c41', '#504038'];
const pick = (colors: string[], index: number) => colors[index % colors.length] ?? C.amber;

/** Collects coloured parts, placed relative to a movable frame, and merges them into one draw call. */
function kit() {
  const parts: BufferGeometry[] = [];
  let base = new Matrix4();
  const add = (source: BufferGeometry, at: Point, color: string, turn: Point = [0, 0, 0]) => {
    const part = source.index ? source.toNonIndexed() : source;
    if (part !== source) source.dispose();
    part.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...turn)).setPosition(...at)).applyMatrix4(base);
    const rgb = new Color(color).toArray();
    part.setAttribute('color', new Float32BufferAttribute(Array.from({ length: part.getAttribute('position').count }, () => rgb).flat(), 3));
    parts.push(part);
  };
  const box = (size: Point, at: Point, color: string, turn?: Point) => add(new BoxGeometry(...size), at, color, turn);
  return {
    add,
    box,
    /** Moves the frame that later parts are placed in. */
    frame: ([x, y, z]: Point, turn = 0, scale = 1) => {
      base = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), new Vector3(scale, scale, scale));
    },
    /** A box with softened edges once it is thick enough to show them. */
    block: (size: Point, at: Point, color: string, turn?: Point) => (Math.min(...size) < 0.1 ? box(size, at, color, turn) : add(new RoundedBoxGeometry(...size, 1, 0.025), at, color, turn)),
    rod: (radius: number, length: number, at: Point, color: string, turn?: Point, sides = 8, top = radius) => add(new CylinderGeometry(top, radius, length, sides), at, color, turn),
    ring: (radius: number, tube: number, at: Point, color: string, turn?: Point, arc = PI * 2) => add(new TorusGeometry(radius, tube, 6, 12 + Math.round(radius * 26), arc), at, color, turn),
    merged: () => {
      const whole = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      return whole;
    },
  };
}
type Kit = ReturnType<typeof kit>;

function useOwned<T extends { dispose: () => void }>(make: () => T) {
  // Room dressing never changes while it is mounted, so it is built once.
  const owned = useMemo(make, []);
  useEffect(() => () => owned.dispose(), [owned]);
  return owned;
}
const useGeometry = (build: (k: Kit) => void) => useOwned(() => {
  const k = kit();
  build(k);
  return k.merged();
});
const usePainting = (width: number, height: number, paint: Paint) => useOwned(() => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d');
  if (context) paint(context, width, height);
  return Object.assign(new CanvasTexture(canvas), { colorSpace: SRGBColorSpace, anisotropy: 8 });
});
const fill = (c: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height: number) => {
  c.fillStyle = color;
  c.fillRect(x, y, width, height);
};

/** Runs `pose` every frame from a composed starting time, which is also the reduced-motion still. */
function useMotion(start: number, reducedMotion: () => boolean, pose: (time: number) => void) {
  const time = useRef(start);
  useLayoutEffect(() => { pose(time.current); });
  useFrame((_, delta) => {
    if (reducedMotion()) return;
    time.current += Math.min(delta, 0.05);
    pose(time.current);
  });
}

/** Plates are painted at one scale, so their margins match: `pixels` and `margin` are per metre and in metres. */
const SIGN = { margin: 0.075, leading: 1.18, pixels: 512, rule: 0.03 };
function wrap(c: CanvasRenderingContext2D, text: string, width: number) {
  return text.split(/\s+/).reduce<string[]>((lines, word) => {
    const joined = `${lines.at(-1)} ${word}`;
    return lines.length && c.measureText(joined).width <= width ? [...lines.slice(0, -1), joined] : [...lines, word];
  }, []);
}
const paintPlate = ({ title, summary, stack }: Project, shows: Plate['shows']): Paint => (c, width, height) => {
  const margin = SIGN.margin * SIGN.pixels, rule = SIGN.rule * SIGN.pixels;
  const room = width - margin * 2;
  const name = [{ text: title, size: 112, weight: 800, stretch: 'expanded', color: C.cream }] as const;
  const about = [
    { text: summary, size: 50, weight: 500, stretch: 'normal', color: C.cream },
    { text: stack.join('  ·  '), size: 44, weight: 600, stretch: 'normal', color: C.lamp },
  ] as const;
  const rows = { name, about, both: [...name, ...about] }[shows];
  const layout = (scale: number) => rows.map((row) => {
    const size = row.size * scale;
    c.fontStretch = row.stretch;
    const font = c.font = `${row.weight} ${size}px Archivo, system-ui, sans-serif`;
    const lines = wrap(c, row.text, room);
    return { color: row.color, stretch: row.stretch, font, lines, step: size * SIGN.leading, tall: lines.length * size * SIGN.leading + 16 * scale, fits: lines.every((line) => c.measureText(line).width <= room) };
  });
  const tall = (placed: ReturnType<typeof layout>) => placed.reduce((sum, row) => sum + row.tall, 0);
  // Shrinks everything together until the copy fits both ways.
  let scale = 1.9;
  let placed = layout(scale);
  while (scale > 0.2 && (tall(placed) > height - rule - margin * 1.2 || placed.some(({ fits }) => !fits))) placed = layout(scale -= 0.04);
  fill(c, C.plate, 0, 0, width, height);
  fill(c, C.orange, 0, height - rule, width, rule);
  c.textBaseline = 'top';
  placed.reduce((y, row) => {
    c.fontStretch = row.stretch;
    c.font = row.font;
    c.fillStyle = row.color;
    row.lines.forEach((line, index) => c.fillText(line, margin, y + index * row.step));
    return y + row.tall;
  }, (height - rule - tall(placed)) / 2);
};
/** A night plate. On a free-standing panel the name is repeated on the back, for the walk out. */
function Sign({ project, plate: { at: [x, y], width, height, shows }, back }: { project: Project; plate: Plate; back: boolean }) {
  const map = usePainting(Math.round(width * SIGN.pixels), Math.round(height * SIGN.pixels), paintPlate(project, shows));
  return [0.085, -0.225].slice(0, back && shows === 'name' ? 2 : 1).map((z) => (
    <mesh key={z} position={[x, y, z]} rotation={[0, z < 0 ? PI : 0, 0]}><planeGeometry args={[width, height]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>
  ));
}

/** One screenshot on the graphics card, only while its screen is mounted. Until it arrives, or if it never does, the dark glass under its named sign shows instead. */
function useShot(src: string) {
  const gl = useThree((state) => state.gl);
  const [map, setMap] = useState<Texture | null>(null);
  useEffect(() => {
    let mounted = true;
    let owned: Texture | undefined;
    new TextureLoader().loadAsync(src).then(async (texture) => {
      // Decoding first keeps the upload from stalling a frame.
      await texture.image.decode();
      if (!mounted) return;
      owned = Object.assign(texture, { colorSpace: SRGBColorSpace, anisotropy: 8 });
      gl.initTexture(owned);
      setMap(owned);
    }).catch((error: unknown) => console.warn(`The Workshop screen ${src} could not load.`, error));
    return () => {
      mounted = false;
      owned?.dispose();
    };
  }, [src, gl]);
  return map;
}
/** The picture itself, unlit and outside tone mapping so its colours match the real site. */
function Shot({ src, at, width, height }: { src: string; at: Point; width: number; height: number }) {
  const map = useShot(src);
  return map && <mesh position={at}><planeGeometry args={[width, height]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>;
}

// ---- SRUJAN OS: the plaza outside, at 1:20 on a round table ----
const MINI = 1 / 20;
/** Low enough that the model's tower stays under the screen behind it. */
const TABLE = { radius: 1.5, top: 0.72, reach: 1.85, tilt: 0.11 };
const LEG_SECONDS = 5;

function miniWindows(k: Kit, id: string, width: number, height: number, front: number) {
  const lit = (columns: number[], y: number, w: number, h: number) => columns.forEach((x) => k.box([w, h, 0.2], [x, y, front], C.glow));
  if (id === 'institute') lit([-4.6, -2.6, 2.6, 4.6], 2.5, 1.2, 2.6);
  if (id === 'company') [2, 4.2, 6.4, 8.6, 10.8, 12.6].forEach((y, row) => lit([-2.7, -0.9, 0.9, 2.7].filter((_, column) => (row * 3 + column) % 4 !== 1), y, 1.1, 1.4));
  if (id === 'workshop') lit([-3.8, 3.8], 2.4, 2.4, 2.4);
  if (id !== 'contact') return;
  lit([-2.2, 2.2], 2.4, 1.4, 1.6);
  k.add(new SphereGeometry(0.5, 10, 8), [width / 4, height + 3.6, 0], C.glow);
}
function miniBuilding(k: Kit, id: string, [w, h, d]: Point) {
  const wall: Record<string, string> = { institute: C.stone, company: '#33507c', workshop: '#84594a', contact: '#b98378' };
  k.box([w, h, d], [0, h / 2, 0], wall[id] ?? C.stone);
  k.box([w + 0.8, 0.5, d + 0.8], [0, 0.25, 0], C.iron);
  k.box([2, 2.8, 0.4], [0, 1.4, d / 2 + 0.05], '#24506a');
  if (id === 'institute') {
    k.box([w + 0.9, 0.7, d + 0.9], [0, h, 0], '#8b6257');
    k.box([w - 1, 1.5, d - 1], [0, h + 0.9, 0], C.deep);
    [-6, -3.6, -1.5, 1.5, 3.6, 6].forEach((x) => k.rod(0.36, h - 0.6, [x, h / 2, d / 2 + 0.35], '#e0b8aa'));
  }
  if (id === 'company') {
    k.box([w * 0.65, 1.8, d * 0.65], [0, h + 0.9, 0], C.deep);
    k.box([w + 0.5, 0.5, d + 0.5], [0, h, 0], C.iron);
    [-3.8, -1.8, 0, 1.8, 3.8].forEach((x) => k.box([0.28, h, 0.4], [x, h / 2, d / 2 + 0.15], C.amber));
    [3.1, 5.3, 7.5, 9.7, 11.7].forEach((y) => k.box([w + 0.3, 0.3, d + 0.3], [0, y, 0], '#5d7ba8'));
  }
  if (id === 'workshop') {
    k.box([w, 1.5, d * 0.45], [0, h + 0.2, 0], '#84594a');
    for (const side of [-1, 1]) [-4.3, 0, 4.3].forEach((x) => k.box([4.1, 0.4, d / 2 + 1], [x, h + 0.75, side * d * 0.25], '#a9674a', [side * 0.3, 0, 0]));
  }
  if (id === 'contact') {
    [-2, 0, 2].forEach((z) => k.box([w + 0.3, 0.3, 0.9], [0, h + 0.1, z], C.night));
    k.rod(0.16, 3.6, [w / 4, h + 1.8, 0], C.paper);
  }
}
function eachMini(k: Kit, build: (id: string, size: Point) => void) {
  buildings.forEach(({ id, position: [x, , z], size, facing }) => { k.frame([x * MINI, 0, z * MINI], facing, MINI * 1.3); build(id, size); });
  k.frame([0, 0, 0], 0, MINI);
}
function buildPlaza(k: Kit) {
  k.rod(TABLE.radius, 0.1, [0, -0.05, 0], C.dark, undefined, 40);
  k.ring(TABLE.radius, 0.05, [0, -0.02, 0], C.amber, [PI / 2, 0, 0]);
  eachMini(k, (id, size) => miniBuilding(k, id, size));
  k.rod(29, 0.3, [0, 0, 0], '#1b2b44', undefined, 40);
  k.box([4.4, 0.3, 40], [0, 0.12, 0], '#6d5a55');
  k.box([40, 0.3, 4.4], [0, 0.11, 0], '#6d5a55');
  k.rod(7, 0.4, [0, 0.16, 0], '#7b665e', undefined, 30);
  for (let i = 0; i < 28; i += 1) k.box([0.25, 0.1, 0.9], [Math.cos(i * PI / 14) * 6.4, 0.42, Math.sin(i * PI / 14) * 6.4], C.amber, [0, -i * PI / 14, 0]);
  planting.forEach(([x, z], i) => {
    k.rod(0.25, 1.8, [x, 0.9, z], C.oak, undefined, 5);
    k.add(new IcosahedronGeometry(1.5, 1).scale(1, 1.4, 1), [x, 3.2, z], i % 3 ? C.leaf : '#4f8d7c', [0, i, 0]);
  });
  lamps.forEach(([x, z]) => k.rod(0.12, 3.4, [x, 1.7, z], C.iron, undefined, 6));
}
function buildPlazaGlow(k: Kit) {
  eachMini(k, (id, [w, h, d]) => miniWindows(k, id, w, h, d / 2 + 0.05));
  lamps.forEach(([x, z]) => k.add(new SphereGeometry(0.42, 10, 8), [x, 3.6, z], C.glow));
  for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) for (const step of [9, 12, 15]) for (const side of [-2, 2]) k.box([0.3, 0.12, 0.3], [dx * step + dz * side, 0.36, dz * step + dx * side], C.glow);
}
function buildVisitor(k: Kit) {
  k.add(new CapsuleGeometry(0.026, 0.08, 4, 10), [0, 0.07, 0], C.orange);
  k.add(new SphereGeometry(0.028, 12, 10), [0, 0.165, 0], C.paper);
}
function Plaza({ reducedMotion }: SceneProps) {
  const model = useGeometry(buildPlaza), glow = useGeometry(buildPlazaGlow), figure = useGeometry(buildVisitor);
  const visitor = useRef<Mesh>(null);
  // The visitor walks out to each building in turn and back, as a player would.
  useMotion(LEG_SECONDS * 2 + 1, reducedMotion, (time) => {
    const heading = Math.floor(time / LEG_SECONDS) * (PI / 2);
    const distance = MathUtils.pingpong((time / LEG_SECONDS) * 2, 1) * 15 * MINI;
    visitor.current?.position.set(Math.sin(heading) * distance, 0.018 + Math.abs(Math.sin(time * 9)) * 0.006, Math.cos(heading) * distance);
  });
  return (
    <group position={[0, TABLE.top, TABLE.reach]} rotation={[TABLE.tilt, 0, 0]}>
      <mesh geometry={model} castShadow receiveShadow><meshStandardMaterial vertexColors flatShading roughness={0.8} /></mesh>
      <mesh geometry={glow}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh ref={visitor} geometry={figure} castShadow><meshStandardMaterial vertexColors roughness={0.6} /></mesh>
    </group>
  );
}
function plazaTable(k: Kit) {
  k.rod(1.05, 0.12, [0, 0.06, TABLE.reach], C.iron, undefined, 32);
  const tall = TABLE.top - 0.23, middle = 0.1 + tall / 2;
  k.rod(1.03, tall, [0, middle, TABLE.reach], C.dark, undefined, 20, 1.1);
  for (let i = 0; i < 20; i += 1) k.box([0.27, tall - 0.06, 0.07], [Math.sin(i * PI / 10) * 1.06, middle, TABLE.reach + Math.cos(i * PI / 10) * 1.06], i % 2 ? C.timber : C.oak, [0, i * PI / 10, 0]);
  k.ring(1.11, 0.03, [0, middle + tall * 0.28, TABLE.reach], C.amber, [PI / 2, 0, 0]);
}

// ---- Vision3D: a photo whose subject steps out of the print as a solid ----
const MUG = [[0.02, 0], [0.2, 0], [0.24, 0.06], [0.24, 0.42], [0.2, 0.46], [0.18, 0.42], [0.18, 0.08], [0.01, 0.06]].map(([x = 0, y = 0]) => new Vector2(x, y - 0.23));
const PRINT: Point = [-0.68, 1.46, 0.42];
const STAGE: Point = [0.62, 1.29, 0.6];
const CYCLE = 16;

const paintPhoto: Paint = (c, width, height) => {
  fill(c, C.paper, 0, 0, width, height);
  fill(c, '#2c4f80', 24, 24, width - 48, height - 100);
  fill(c, '#5c3f2d', 24, height * 0.66, width - 48, height * 0.34 - 76);
  const [left, top, wide, tall] = [width * 0.24, height * 0.27, width * 0.4, height * 0.44];
  c.strokeStyle = '#a86d3b';
  c.lineWidth = 26;
  c.beginPath();
  c.ellipse(left + wide, top + tall / 2, wide * 0.36, tall * 0.28, 0, -PI / 2, PI / 2);
  c.stroke();
  ['#a86d3b', C.amber, '#f0c795', C.clay].forEach((shade, i) => fill(c, shade, left + (wide / 4) * i, top, wide / 4 + 1, tall));
  fill(c, '#5a3820', left + 8, top, wide - 16, 14);
};
function buildMug(k: Kit) {
  k.add(new LatheGeometry(MUG, 9), [0, 0, 0], C.amber);
  k.add(new TorusGeometry(0.13, 0.035, 5, 8, PI), [0.22, 0, 0], C.clay, [0, 0, -PI / 2]);
}
function visionBench(k: Kit) {
  const [x, y, z] = PRINT;
  bench(k);
  k.box([0.86, 0.98, 0.05], [x, y, z - 0.05], C.dark);
  k.box([0.9, 0.06, 0.2], [x, 0.95, z], C.timber);
  for (const side of [-1, 1]) k.box([0.05, 1.1, 0.05], [x + side * 0.3, 1.42, z - 0.2], C.timber, [0.25, 0, 0]);
  k.rod(0.36, 0.08, [STAGE[0], 0.96, STAGE[2]], C.iron, undefined, 24);
  k.rod(0.32, 0.05, [STAGE[0], 1.025, STAGE[2]], C.paper, undefined, 24);
  // Rails carry the eye, and the subject, from the print to the turntable.
  for (const rail of [0.5, 0.62]) k.rod(0.012, 0.72, [0.02, 0.98, rail], C.steel, [0, 0, PI / 2]);
  for (let i = 0; i < 4; i += 1) k.box([0.03, 0.04, 0.2], [-0.24 + i * 0.16, 0.95, 0.56], C.dark);
}
function Vision({ reducedMotion }: SceneProps) {
  const mug = useGeometry(buildMug), photo = usePainting(384, 448, paintPhoto);
  const subject = useRef<Mesh>(null);
  useMotion(9, reducedMotion, (time) => {
    const phase = time % CYCLE;
    const solid = MathUtils.smootherstep(phase, 1.5, 5) - MathUtils.smootherstep(phase, 13.5, CYCLE);
    const along = (axis: 0 | 1 | 2) => MathUtils.lerp(PRINT[axis], STAGE[axis], solid);
    subject.current?.position.set(along(0), along(1) + Math.sin(solid * PI) * 0.12, along(2));
    subject.current?.scale.set(1, 1, 0.02 + solid * 0.98);
    subject.current?.rotation.set(0, MathUtils.smootherstep(phase, 4, 13.5) * PI * 4, 0);
  });
  return (
    <>
      <mesh position={[PRINT[0], PRINT[1], PRINT[2] - 0.02]}><planeGeometry args={[0.76, 0.88]} /><meshStandardMaterial map={photo} roughness={0.7} /></mesh>
      <mesh ref={subject} geometry={mug} castShadow><meshStandardMaterial vertexColors flatShading roughness={0.7} side={2} /></mesh>
    </>
  );
}

// ---- Trust Analyzer: a rig reads a page and pairs each observation with a card ----
const PAGE = { width: 1.4, height: 1.02, x: -0.42, y: 1.5, z: 0.42 };
const CARDS = [{ y: 0.34, from: [0.58, 0.22] }, { y: 0, from: [-0.46, -0.05] }, { y: -0.34, from: [-0.46, -0.32] }] as const;
/** Transport, public policies and identity: a padlock, a document and a person. */
const glyphs: Paint[] = [
  (c, x, y) => { c.lineWidth = 9; c.beginPath(); c.arc(x, y - 10, 17, PI, 0); c.stroke(); c.fillRect(x - 27, y - 10, 54, 40); },
  (c, x, y) => { c.fillRect(x - 25, y - 34, 50, 68); [-18, -4, 10].forEach((dy) => fill(c, C.paper, x - 16, y + dy, 32, 6)); },
  (c, x, y) => { c.beginPath(); c.arc(x, y - 16, 16, 0, 7); c.fill(); c.beginPath(); c.arc(x, y + 32, 30, PI, 0); c.fill(); },
];
const paintPage: Paint = (c, width, height) => {
  fill(c, C.paper, 0, 0, width, height);
  fill(c, '#c9d2df', 0, 0, 700, 62);
  for (const x of [18, 44, 70]) fill(c, '#8b97a8', x, 24, 14, 14);
  fill(c, C.paper, 110, 14, 560, 34);
  fill(c, '#2c4f80', 30, 84, 640, 120);
  fill(c, C.amber, 60, 156, 120, 28);
  for (const [x, y, w] of [[60, 108, 330], [60, 130, 240], [150, 250, 480], [150, 276, 400], [150, 302, 450], [150, 400, 300], [150, 426, 380]] as const) fill(c, y < 200 ? C.paper : '#a9b4c4', x, y, w, 13);
  ([[620, 144], [88, 280], [88, 416], [862, 86], [862, 256], [862, 426]] as const).forEach(([x, y], i) => {
    c.fillStyle = c.strokeStyle = i ? C.night : C.paper;
    glyphs[i % 3]?.(c, x, y);
  });
};
function buildPage(k: Kit) {
  const crop = (width: number, height: number, at: Point, [u, v, du, dv]: [number, number, number, number]) => {
    const plane = new PlaneGeometry(width, height);
    const uv = plane.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, u + uv.getX(i) * du, v + uv.getY(i) * dv);
    k.add(plane, at, C.paper);
  };
  crop(PAGE.width, PAGE.height, [PAGE.x, PAGE.y, PAGE.z], [0, 0, 700 / 1024, 1]);
  CARDS.forEach(({ y }, i) => crop(0.4, 0.28, [0.86, PAGE.y + y, 0.5], [724 / 1024, (2 - i) / 3 + 0.02, 276 / 1024, 0.29]));
}
function trustBench(k: Kit) {
  bench(k);
  k.box([PAGE.width + 0.08, PAGE.height + 0.08, 0.05], [PAGE.x, PAGE.y, PAGE.z - 0.04], C.night);
  for (const x of [PAGE.x - 0.82, PAGE.x + 0.82]) { k.box([0.08, 1.16, 0.12], [x, 1.52, 0.5], C.steel); k.rod(0.018, 1.1, [x, 1.52, 0.6], C.paper); }
  k.block([1.76, 0.1, 0.16], [PAGE.x, 2.08, 0.5], C.iron);
  k.box([1.9, 0.08, 0.5], [PAGE.x, 0.96, 0.5], C.iron);
  k.rod(0.025, 1.2, [0.86, 1.5, 0.44], C.steel);
  CARDS.forEach(({ y, from: [x, low] }) => {
    k.box([0.44, 0.32, 0.03], [0.86, PAGE.y + y, 0.48], C.amber);
    const run = 0.64 - PAGE.x - x;
    k.rod(0.008, Math.hypot(run, y - low), [(x + PAGE.x + 0.64) / 2, PAGE.y + (low + y) / 2, 0.47], C.amber, [0, 0, Math.atan2(y - low, run) - PI / 2], 5);
  });
}
function buildScanner(k: Kit) {
  k.box([1.72, 0.07, 0.07], [0, 0, 0], C.iron);
  k.box([1.4, 0.025, 0.02], [0, -0.045, 0.02], C.orange);
  for (const side of [-1, 1]) k.block([0.16, 0.2, 0.14], [side * 0.82, 0, 0], C.amber);
}
function Trust({ reducedMotion }: SceneProps) {
  const pages = useGeometry(buildPage), scanner = useGeometry(buildScanner), map = usePainting(1024, 512, paintPage);
  const carriage = useRef<Mesh>(null);
  useMotion(0.15, reducedMotion, (time) => { carriage.current?.position.set(PAGE.x, PAGE.y + Math.sin(time * 0.7) * 0.42, 0.62); });
  return (
    <>
      <mesh geometry={pages}><meshStandardMaterial map={map} roughness={0.6} /></mesh>
      <mesh ref={carriage} geometry={scanner} castShadow><meshStandardMaterial vertexColors roughness={0.5} /></mesh>
    </>
  );
}

// ---- Tanvo: a small page that docks together block by block ----
const BLOCKS: [x: number, y: number, width: number, height: number, color: string][] = [
  [0, 0.42, 1.5, 0.14, C.night], [-0.6, 0.42, 0.18, 0.07, C.amber], [0.36, 0.42, 0.16, 0.04, C.paper], [0.6, 0.42, 0.16, 0.04, C.paper],
  [-0.36, 0.1, 0.72, 0.09, C.night], [-0.44, -0.02, 0.56, 0.05, '#8b97a8'], [-0.57, -0.13, 0.3, 0.1, C.amber], [0.4, 0.06, 0.62, 0.48, C.blue],
  [-0.51, -0.4, 0.44, 0.24, C.leaf], [0, -0.4, 0.44, 0.24, C.clay], [0.51, -0.4, 0.44, 0.24, C.night],
];
const DOCK: Point = [0, 1.5, 0.4];
const holder = new Object3D();

function tanvoBench(k: Kit) {
  bench(k);
  k.box([1.66, 1.12, 0.05], [DOCK[0], DOCK[1], DOCK[2] - 0.05], C.paper);
  k.box([1.78, 0.08, 0.3], [0, 0.96, 0.4], C.iron);
  for (const side of [-1, 1]) k.box([0.07, 1.12, 0.1], [side * 0.88, 1.48, 0.34], C.timber);
  BLOCKS.forEach(([x, y, w, h]) => k.box([w, h, 0.012], [x, DOCK[1] + y, DOCK[2] - 0.022], '#c3cad5'));
  k.box([0.5, 0.06, 0.3], [0.75, 0.95, 0.88], C.timber);
  [C.amber, C.leaf, C.blue].forEach((color, i) => k.box([0.12, 0.08, 0.2], [0.6 + i * 0.15, 1.01, 0.88], color));
}
function Tanvo({ reducedMotion }: SceneProps) {
  const blocks = useRef<InstancedMesh>(null);
  useLayoutEffect(() => BLOCKS.forEach(([, , , , color], i) => blocks.current?.setColorAt(i, new Color(color))), []);
  useMotion(4.6, reducedMotion, (time) => {
    BLOCKS.forEach(([x, y, w, h], i) => {
      const loose = MathUtils.smoothstep(Math.sin(time * 0.45 - i * 0.42), -0.15, 0.75);
      const swing = i % 2 ? 1 : -1;
      holder.position.set(x * (1 + loose * 0.3), DOCK[1] + y + loose * (0.04 + Math.sin(time + i) * 0.02), DOCK[2] + 0.02 + loose * (0.3 + (i % 3) * 0.12));
      holder.rotation.set(0, loose * swing * 0.45, loose * swing * 0.1);
      holder.scale.set(w, h, 0.05 + (i % 2) * 0.03);
      holder.updateMatrix();
      blocks.current?.setMatrixAt(i, holder.matrix);
    });
    if (blocks.current) blocks.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={blocks} args={[undefined, undefined, BLOCKS.length]} frustumCulled={false} castShadow><boxGeometry /><meshStandardMaterial roughness={0.6} /></instancedMesh>;
}

// ---- The room ----
type Spot = { at: Point; turn: number };
type Hung = { at: [x: number, y: number]; width: number };
type Plate = Hung & { height: number; shows: 'name' | 'about' | 'both' };
/** A circle on the floor, `aside` along the wall and `out` from it. In the `aisle`, where two displays compete, the one in view wins. */
type Stop = { aside: number; out: number; radius: number; aisle?: true };
/** One project's place in the exhibition. `at` and `turn` set a frame whose +Z faces the visitor. */
type Bay = Spot & { slug: string; plates: Plate[]; cover: Hung; phone: Hung; wash: Hung; stops: Stop[]; standing: boolean };
const FIN = { half: [2.1, 1.52, 0.09] as Point, lean: 0.4, aside: 2.98, first: 0.7, step: 2.35 };
/**
 * Three panels face the door from alternate sides, so the walk to the plaza table passes each in turn.
 * Each keeps its name and phone screen beside the aisle, where a tall phone view still shows them.
 */
const fin = (slug: string, index: number): Bay => {
  const side = index % 2 ? 1 : -1;
  return {
    slug, standing: true, at: [side * FIN.aside, 0, FIN.first - index * FIN.step], turn: -side * FIN.lean,
    plates: [{ at: [-side * 1.475, 2.68], width: 1.17, height: 0.56, shows: 'name' }, { at: [side * 0.605, 2.68], width: 2.91, height: 0.56, shows: 'about' }],
    cover: { at: [side * 0.605, 1.43], width: 2.75 }, phone: { at: [-side * 1.475, 1.43], width: 0.82 }, wash: { at: [0, 3.22], width: 3.6 },
    // From the panel's own face out to the aisle, so walking right up to a screen never loses it.
    stops: [{ aside: -side * 1.3, out: 3.7, radius: 2.6, aisle: true }, { aside: -side * 1.3, out: 1.1, radius: 1.35 }, { aside: side, out: 1.1, radius: 1.5 }],
  };
};
const PLANS: Bay[] = [
  ...['vision3d', 'trust-analyzer', 'tanvo'].map(fin),
  {
    slug: 'srujan-os', standing: false, at: [0, 0, -DEPTH / 2], turn: 0, plates: [{ at: [2.14, 2.51], width: 1.6, height: 1.9, shows: 'both' }],
    cover: { at: [-0.55, 2.66], width: 3.5 }, phone: { at: [-2.95, 2.66], width: 1 }, wash: { at: [-0.55, 4.05], width: 4 }, stops: [{ aside: 0, out: 3.8, radius: 2, aisle: true }],
  },
];
const BAYS = PLANS.flatMap((plan) => portfolio.projects.filter(({ slug }) => slug === plan.slug).slice(0, 1).map((project) => ({ ...plan, project })));
const FINS = BAYS.filter(({ standing }) => standing);
/** The hanging place of each picture a project really has. */
const hung = ({ project: { image, gallery }, cover, phone }: (typeof BAYS)[number]) => {
  const isPhone = ({ width, height }: ProjectImage) => height > width;
  const pairs: [ProjectImage | null | undefined, Hung | undefined][] = [[image, cover], [gallery.find(isPhone), phone]];
  return pairs.flatMap(([item, place]) => (item && place ? [{ image: item, ...place, height: (place.width * item.height) / item.width }] : []));
};
const TABLE_SPOT: Spot = { at: [0, 0, -DEPTH / 2], turn: 0 };
/** Working models on benches along the side walls, each beside its project's panel. */
type Model = Spot & { slug: string; half: Point; out: number; build: (k: Kit) => void; Live: ComponentType<SceneProps> };
const BENCH = { half: [1.25, 0.5, 0.55] as Point, out: 0.55 };
const MODELS: Model[] = ([
  { ...TABLE_SPOT, slug: 'srujan-os', half: [1.4, TABLE.top / 2, 1.4], out: TABLE.reach, build: plazaTable, Live: Plaza },
  { ...BENCH, slug: 'vision3d', at: [-WIDTH / 2, 0, 4.72], turn: PI / 2, build: visionBench, Live: Vision },
  { ...BENCH, slug: 'trust-analyzer', at: [WIDTH / 2, 0, 1.9], turn: -PI / 2, build: trustBench, Live: Trust },
  { ...BENCH, slug: 'tanvo', at: [-WIDTH / 2, 0, -0.75], turn: PI / 2, build: tanvoBench, Live: Tanvo },
] satisfies Model[]).filter(({ slug }) => BAYS.some((bay) => bay.slug === slug));
const DOORWAY: Spot = { at: [0, 0, DEPTH / 2], turn: PI };
const TOOLS: Spot = { at: [WIDTH / 2, 0, 5], turn: -PI / 2 };
/** The room position `out` metres in front of a wall spot and `aside` along it. */
const before = ({ at: [x, , z], turn }: Spot, out: number, y = 0, aside = 0): Point => [x + Math.sin(turn) * out + Math.cos(turn) * aside, y, z + Math.cos(turn) * out - Math.sin(turn) * aside];
const LAMP_SPOTS: Spot[] = [DOORWAY, TOOLS, ...MODELS.filter(({ slug }) => slug !== 'srujan-os')];

function bench(k: Kit) {
  k.box([2.5, 0.09, 1], [0, 0.88, 0.56], C.oak);
  k.box([2.3, 0.06, 0.8], [0, 0.25, 0.52], C.timber);
  k.box([2.34, 0.14, 0.05], [0, 0.76, 0.98], C.timber);
  for (const x of [-1.13, 1.13]) for (const z of [0.14, 0.94]) k.box([0.12, 0.84, 0.12], [x, 0.42, z], C.timber);
  k.block([0.5, 0.34, 0.5], [-0.75, 0.45, 0.5], C.night);
  k.block([0.42, 0.34, 0.5], [-0.2, 0.45, 0.5], C.amber);
  k.block([0.7, 0.34, 0.5], [0.5, 0.45, 0.5], C.iron);
}

const DOOR = { half: 1, height: 2.6 };
const WINDOW = { from: 2.5, to: 4.5, low: 1.25, high: 3.05 };
const BOARD = 0.5;
const WALLS: { length: number; spot: Spot }[] = [
  { length: WIDTH, spot: { at: [0, 0, -DEPTH / 2], turn: 0 } }, { length: WIDTH, spot: DOORWAY },
  { length: DEPTH, spot: { at: [-WIDTH / 2, 0, 0], turn: PI / 2 } }, { length: DEPTH, spot: { at: [WIDTH / 2, 0, 0], turn: -PI / 2 } },
];
/** Vertical runs of one board, leaving the door and windows open. */
function boardSpans(x: number): [low: number, high: number][] {
  if (x < DOOR.half) return [[DOOR.height, HEIGHT]];
  return x > WINDOW.from && x < WINDOW.to ? [[0, WINDOW.low], [WINDOW.high, HEIGHT]] : [[0, HEIGHT]];
}
function buildRoom(k: Kit) {
  WALLS.forEach(({ length, spot }, side) => {
    const isFront = spot === DOORWAY;
    k.frame(spot.at, spot.turn);
    for (let i = 0; i < length / BOARD; i += 1) {
      const x = (i + 0.5) * BOARD - length / 2;
      const spans: [number, number][] = isFront ? boardSpans(Math.abs(x)) : [[0, HEIGHT]];
      spans.forEach(([low, high]) => k.box([isFront ? BOARD : BOARD - 0.02, high - low, 0.06], [x, (low + high) / 2, -0.03 - (i % 3) * 0.008], pick(['#22344f', '#1e2e47', '#273a57'], i * 5 + side)));
      if (isFront && Math.abs(x) < DOOR.half) continue;
      k.box([BOARD - 0.03, 0.85, 0.03], [x, 0.43, 0.012], pick(['#141f31', '#111a2a'], i + side));
      k.box([BOARD, 0.09, 0.08], [x, 0.9, 0.03], C.timber);
    }
    if (!isFront) k.box([length, HEIGHT, 0.02], [0, HEIGHT / 2, -0.09], C.ink);
  });
  k.frame([0, 0, 0]);
  for (let i = 0; i < WIDTH / BOARD; i += 1) for (let j = 0; j < 5; j += 1) k.box([BOARD - 0.015, 0.06, DEPTH / 5 - 0.013], [(i + 0.5) * BOARD - WIDTH / 2, -0.03, ((j - 2) * DEPTH) / 5], pick(FLOORING, i * 3 + j * 7));
  k.box([WIDTH, 0.04, DEPTH], [0, -0.09, 0], C.ink);
  k.box([WIDTH, 0.06, DEPTH], [0, HEIGHT + 0.03, 0], '#4a3427');
  for (const z of [-7.6, -4.6, -2.1, 0.55, 3.3, 7]) {
    k.block([WIDTH, 0.3, 0.24], [0, HEIGHT - 0.4, z], C.timber);
    for (const side of [-1, 1]) {
      k.block([0.22, HEIGHT, 0.24], [side * (WIDTH / 2 - 0.1), HEIGHT / 2, z], C.timber);
      k.block([0.14, 1.25, 0.16], [side * (WIDTH / 2 - 0.55), HEIGHT - 0.92, z], C.oak, [0, 0, -side * PI / 4]);
    }
  }
  for (const x of [-4.2, -1.4, 1.4, 4.2]) k.block([0.16, 0.18, DEPTH], [x, HEIGHT - 0.17, 0], C.oak);
}

function entrance(k: Kit) {
  k.frame(DOORWAY.at, DOORWAY.turn);
  k.block([2.6, 0.24, 0.26], [0, DOOR.height + 0.12, 0], C.amber);
  k.box([1.7, 0.03, 0.9], [0, 0.015, 0.75], C.iron);
  for (const side of [-1, 1]) {
    k.block([0.2, DOOR.height, 0.2], [side * (DOOR.half + 0.1), DOOR.height / 2, 0], C.amber);
    k.box([0.42, 0.012, 0.1], [side * 0.14, 0.036, 0.7], C.amber, [0, -side * PI / 4, 0]);
    const x = side * 3.5;
    for (const y of [WINDOW.low, WINDOW.high]) k.block([2.24, 0.14, 0.2], [x, y, 0], C.timber);
    for (const dx of [-1.04, -0.35, 0.35, 1.04]) k.block([Math.abs(dx) > 1 ? 0.12 : 0.05, 1.8, 0.12], [x + dx, 2.15, 0], C.timber);
    k.box([2, 0.05, 0.08], [x, 2.35, 0], C.timber);
  }
}
function wallLamp(k: Kit, { at, turn }: Spot) {
  k.frame(at, turn);
  k.rod(0.09, 0.04, [0, 3.78, 0.04], C.iron, [PI / 2, 0, 0]);
  k.rod(0.018, 0.4, [0, 3.78, 0.22], C.iron, [PI / 2, 0, 0], 6);
  k.rod(0.24, 0.17, [0, 3.66, 0.42], C.amber, undefined, 16, 0.07);
}
function bayFittings(k: Kit, bay: (typeof BAYS)[number]) {
  k.frame(bay.at, bay.turn);
  const { plates, wash: { at: [middle, over], width: reach }, standing } = bay;
  plates.forEach(({ at: [x, y], width, height }) => k.box([width, height + 0.06, 0.08], [x, y, 0.04], C.iron));
  // A bar of light over the pictures. Its bulb is drawn with the others.
  k.box([reach, 0.07, 0.12], [middle, over, 0.5], C.iron);
  for (const side of [-1, 1]) k.box([0.04, 0.04, 0.5], [middle + side * reach * 0.36, over, 0.26], C.iron);
  hung(bay).forEach(({ at: [x, y], width, height }) => {
    k.block([width + 0.16, height + 0.16, 0.12], [x, y, 0.06], C.bezel);
    k.box([width + 0.2, 0.035, 0.14], [x, y - height / 2 - 0.1, 0.07], C.orange);
  });
  if (!standing) return;
  // The panel stands on its own: a boarded wall in a timber frame, on two splayed feet.
  const [half, tall] = FIN.half;
  for (let i = 0; i < 10; i += 1) k.box([(half * 2) / 10 - 0.012, tall * 2, 0.1], [(i + 0.5) * (half / 5) - half, tall, -0.06], pick(['#1b2333', '#181f2d', '#1e2738'], i));
  for (const side of [-1, 1]) {
    k.block([0.14, tall * 2 + 0.06, 0.2], [side * (half + 0.05), tall, -0.06], C.timber);
    k.block([0.12, 0.1, 1.1], [side * (half - 0.35), 0.05, -0.1], C.iron);
    k.rod(0.02, 1.5, [side * (half - 0.35), 0.68, -0.38], C.steel, [0.4, 0, 0], 6);
  }
  k.block([half * 2 + 0.24, 0.12, 0.24], [0, tall * 2 + 0.04, -0.06], C.timber);
  // The back is seen on the walk out: studs, rails and a brace either side of the middle.
  for (let i = -2; i <= 2; i += 1) k.box([0.08, tall * 2 - 0.1, 0.07], [i * half * 0.48, tall, -0.145], C.oak);
  for (const y of [0.2, tall, tall * 2 - 0.16]) k.box([half * 2, 0.09, 0.06], [0, y, -0.15], C.timber);
  for (const side of [-1, 1]) k.box([0.08, 2.35, 0.04], [side * half * 0.49, tall * 0.56, -0.19], C.oak, [0, 0, side * 1.02]);
  plates.filter(({ shows }) => shows === 'name').forEach(({ at: [x, y], width, height }) => k.box([width + 0.06, height + 0.06, 0.05], [x, y, -0.195], C.iron));
}
function modelFittings(k: Kit, model: Model) {
  k.frame(model.at, model.turn);
  model.build(k);
  // Marking tape on the floor around the bench.
  const [half] = model.half, near = model.out + model.half[2] + 0.3;
  k.box([half * 2 + 0.36, 0.012, 0.06], [0, 0.004, near], C.amber);
  for (const side of [-1, 1]) k.box([0.06, 0.012, near - 0.2], [side * (half + 0.15), 0.004, near / 2 - 0.1], C.amber);
}
function toolWall(k: Kit) {
  k.frame(TOOLS.at, TOOLS.turn);
  bench(k);
  k.box([2.6, 1.6, 0.05], [0, 2.02, 0.05], C.oak);
  for (let i = 0; i < 150; i += 1) k.add(new PlaneGeometry(0.018, 0.018), [((i % 15) - 7) * 0.165, 1.35 + Math.floor(i / 15) * 0.15, 0.077], C.dark);
  // Hammer, mallet, saw and tape along the top row.
  k.rod(0.022, 0.62, [-0.95, 2.32, 0.12], C.timber); k.block([0.3, 0.11, 0.1], [-0.95, 2.63, 0.13], C.steel);
  k.rod(0.018, 0.5, [-0.6, 2.38, 0.12], C.amber); k.block([0.2, 0.15, 0.1], [-0.57, 2.62, 0.13], C.iron);
  k.rod(0.13, 0.75, [0.15, 2.5, 0.11], C.steel, [0, 0, PI / 2], 4, 0.06); k.block([0.2, 0.24, 0.06], [-0.31, 2.5, 0.12], C.timber);
  k.ring(0.16, 0.045, [0.85, 2.48, 0.13], C.amber); k.ring(0.09, 0.04, [0.85, 2.48, 0.13], C.iron);
  // Screwdrivers, spanners and a square below.
  [-1.05, -0.88, -0.71, -0.54, -0.37].forEach((x, i) => { k.rod(0.032, 0.17, [x, 1.86, 0.13], pick([C.paper, C.night, C.leaf], i)); k.rod(0.011, 0.24 + i * 0.02, [x, 1.66, 0.13], C.steel, undefined, 6); });
  [0, 0.17, 0.32].forEach((x, i) => { k.box([0.055, 0.44 - i * 0.07, 0.025], [x, 1.8, 0.12], C.steel); k.ring(0.055, 0.02, [x, 2.06 - i * 0.035, 0.12], C.steel, [0, 0, -0.7], 4.6); });
  k.box([0.5, 0.05, 0.03], [0.78, 1.62, 0.12], C.steel); k.box([0.05, 0.42, 0.03], [0.56, 1.82, 0.12], C.steel);
  // A vise and a toolbox on the bench.
  k.block([0.3, 0.16, 0.24], [-0.85, 1, 0.7], C.night); k.block([0.12, 0.2, 0.4], [-0.85, 1.12, 0.7], C.steel); k.rod(0.015, 0.36, [-0.85, 1.12, 0.93], C.steel);
  k.block([0.56, 0.24, 0.28], [0.7, 1.05, 0.5], C.amber); k.ring(0.1, 0.015, [0.7, 1.17, 0.5], C.iron, undefined, PI);
}
/** One shelf item: paint tins, folders, a labelled bin or rolled drawings. */
function stock(k: Kit, kind: number, x: number, y: number, shade: number) {
  const tones = [C.amber, C.night, C.leaf, C.paper, C.clay, C.steel];
  if (kind === 0) for (const dx of [-0.09, 0.09]) { k.rod(0.08, 0.2, [x + dx, y + 0.13, 0.26], pick(tones, shade), undefined, 10); k.rod(0.085, 0.03, [x + dx, y + 0.24, 0.26], C.steel, undefined, 10); }
  if (kind === 1) for (let n = 0; n < 5; n += 1) k.box([0.055, 0.28 + (n % 3) * 0.04, 0.24], [x - 0.13 + n * 0.062, y + 0.17 + (n % 3) * 0.02, 0.22], pick(tones, n + shade), [0, 0, n === 4 ? -0.16 : 0]);
  if (kind === 2) { k.block([0.34, 0.24, 0.34], [x, y + 0.15, 0.25], pick(tones, shade)); k.box([0.14, 0.07, 0.01], [x, y + 0.17, 0.425], C.dark); }
  if (kind === 3) for (const [dx, dy] of [[-0.08, 0.1], [0.08, 0.1], [0, 0.23]] as const) k.rod(0.07, 0.38, [x + dx, y + dy, 0.24], dy > 0.1 ? C.paper : '#b9c3d0', [PI / 2, 0, 0]);
}
const SHELVES: Spot[] = [[-1, -6.4], [1, -6.4], [1, -3.2]].map(([side = 1, z = 0]) => ({ at: [(side * WIDTH) / 2, 0, z], turn: (-side * PI) / 2 }));
function shelves(k: Kit) {
  SHELVES.forEach(({ at, turn }, side) => {
    k.frame(at, turn);
    [0.12, 0.9, 1.6, 2.3].forEach((y, row) => {
      k.box([1.7, 0.06, 0.4], [0, y, 0.24], C.oak);
      for (let i = 0; i < 4; i += 1) stock(k, (i * 3 + row * 2 + side) % 4, -0.63 + i * 0.42, y, i * 2 + row + side * 2);
    });
    for (const x of [-0.88, 0.88]) k.box([0.06, 2.4, 0.42], [x, 1.2, 0.24], C.timber);
  });
}
function clutter(k: Kit) {
  k.frame([0, 0, 0]);
  // Timber stock and a cable drum fill one corner by the door, crates the other.
  for (let i = 0; i < 6; i += 1) k.box([0.12, 2.3 + (i % 3) * 0.25, 0.05], [-5.7 + i * 0.13, 1.2, DEPTH / 2 - 0.28], i % 2 ? C.oak : C.timber, [0.13, 0, 0.03]);
  for (const x of [-5.6, -5.1]) k.rod(0.42, 0.05, [x, 0.42, DEPTH / 2 - 1.3], C.oak, [0, 0, PI / 2], 20);
  for (let i = 0; i < 6; i += 1) k.rod(0.27, 0.07, [-5.55 + i * 0.08, 0.42, DEPTH / 2 - 1.3], i % 2 ? C.night : C.blue, [0, 0, PI / 2], 14);
  for (const [x, y, z, width] of [[5.4, 0.35, 7.7, 0.84], [5.44, 0.95, 7.75, 0.66]] as const) {
    k.box([width - 0.06, 0.52, width - 0.06], [x, y - 0.05, z], C.dark);
    for (const dy of [-0.24, -0.06, 0.12]) k.box([width, 0.14, width], [x, y + dy, z], C.oak);
    for (const dx of [-1, 1]) k.box([0.09, 0.56, width + 0.04], [x + dx * (width / 2 - 0.08), y - 0.05, z], C.timber);
  }
  // Cable trays under the beams.
  for (const x of [-5.3, 5.3]) for (let i = 0; i < 3; i += 1) k.rod(0.03, DEPTH, [x + i * 0.08, HEIGHT - 0.62, 0], pick([C.iron, C.amber, C.steel], i), [PI / 2, 0, 0], 6);
  for (let i = 0; i < 2; i += 1) k.rod(0.03, WIDTH, [0, HEIGHT - 0.62 + i * 0.08, -DEPTH / 2 + 0.1], pick([C.steel, C.iron], i), [0, 0, PI / 2], 6);
}
function buildFurniture(k: Kit) {
  [entrance, toolWall, shelves, clutter].forEach((build) => build(k));
  LAMP_SPOTS.forEach((spot) => wallLamp(k, spot));
  BAYS.forEach((bay) => bayFittings(k, bay));
  MODELS.forEach((model) => modelFittings(k, model));
}
function buildBulbs(k: Kit) {
  LAMP_SPOTS.forEach(({ at, turn }) => { k.frame(at, turn); k.rod(0.09, 0.1, [0, 3.6, 0.42], C.glow, undefined, 12, 0.07); });
  BAYS.forEach(({ at, turn, wash: { at: [x, y], width } }) => { k.frame(at, turn); k.box([width - 0.1, 0.02, 0.07], [x, y - 0.04, 0.5], C.glow); });
  k.frame(DOORWAY.at, DOORWAY.turn);
  for (const side of [-1, 1]) k.box([0.03, DOOR.height, 0.05], [side * (DOOR.half - 0.01), DOOR.height / 2, 0.02], C.glow);
  k.box([DOOR.half * 2, 0.03, 0.05], [0, DOOR.height - 0.01, 0.02], C.glow);
}
function buildPools(k: Kit) {
  [...LAMP_SPOTS, TABLE_SPOT].forEach(({ at, turn }) => { k.frame(at, turn); k.add(new PlaneGeometry(5, 3.6), [0, 2.7, 0.03], C.paper); });
  FINS.forEach((bay) => { k.frame(bay.at, bay.turn); k.add(new PlaneGeometry(4.2, 1.3), [0, 2.8, 0.005], C.paper); });
}
/** The screens' cool light on the boards in front of them. */
function buildSpill(k: Kit) {
  FINS.forEach((bay) => { k.frame(bay.at, bay.turn); k.add(new PlaneGeometry(4.6, 3.4), [0, 0.014, 1.35], C.paper, [-PI / 2, 0, 0]); });
}
function buildShade(k: Kit) {
  [...MODELS, { ...TOOLS, ...BENCH }].forEach(({ at, turn, half, out }) => { k.frame(at, turn); k.add(new PlaneGeometry(half[0] * 2.9, half[2] * 3.4), [0, 0.012, out], C.paper, [-PI / 2, 0, 0]); });
  FINS.forEach(({ at, turn }) => { k.frame(at, turn); k.add(new PlaneGeometry(FIN.half[0] * 2.5, 1.5), [0, 0.011, -0.1], C.paper, [-PI / 2, 0, 0]); });
}
const paintFade: Paint = (c, width, height) => {
  const fade = c.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
  for (const [stop, alpha] of [[0, 1], [0.45, 0.55], [0.75, 0.15], [1, 0]] as const) fade.addColorStop(stop, `rgba(255,255,255,${alpha})`);
  c.fillStyle = fade;
  c.fillRect(0, 0, width, height);
};
const paintDusk: Paint = (c, width, height) => {
  const horizon = height * 0.685;
  const sky = c.createLinearGradient(0, 0, 0, height);
  for (const [stop, color] of [[0, C.night], [0.35, '#6b5674'], [0.62, '#e08a55'], [0.68, '#ffc98a'], [0.69, '#5a4148'], [1, '#2a2430']] as const) sky.addColorStop(stop, color);
  c.fillStyle = sky;
  c.fillRect(0, 0, width, height);
  for (let i = 0; i < 22; i += 1) {
    const x = i * 48 + (i % 3) * 9, tall = 60 + ((i * 37) % 90);
    fill(c, '#1b2440', x, horizon - tall, 34, tall);
    for (let j = 0; j < 4; j += 1) if ((i + j) % 3) fill(c, C.glow, x + 6 + (j % 2) * 14, horizon - tall + 12 + j * 14, 6, 7);
  }
};
const paintWayOut: Paint = (c, width, height) => {
  fill(c, C.plate, 0, 0, width, height);
  Object.assign(c, { fillStyle: C.glow, font: `600 ${height * 0.6}px Archivo, system-ui, sans-serif`, textAlign: 'center', textBaseline: 'middle' });
  c.fillText('Way out', width / 2, height * 0.53, width * 0.9);
};

function Lighting({ high }: { high: boolean }) {
  const target = useMemo(() => new Object3D(), []);
  return (
    <>
      <hemisphereLight args={['#cfdcff', '#a9764c', high ? 0.95 : 2.1]} />
      <primitive object={target} position={[0, 0.4, -1.6]} />
      <spotLight target={target} position={[0.9, 5, 4.6]} angle={0.95} penumbra={0.7} intensity={high ? 130 : 100} color="#ffe2b8" castShadow={high} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.05} />
      {high && <pointLight position={[-3.4, 3.6, 5]} intensity={30} color="#ffcf9a" />}
      {high && <pointLight position={[3.4, 3.6, 1.2]} intensity={30} color="#ffcf9a" />}
      {high && <pointLight position={[0, 4.2, -5.4]} intensity={64} color="#ffcf9a" />}
    </>
  );
}
function Scene({ high, reducedMotion }: SceneProps) {
  const room = useGeometry(buildRoom), furniture = useGeometry(buildFurniture), bulbs = useGeometry(buildBulbs), pools = useGeometry(buildPools), shade = useGeometry(buildShade), spill = useGeometry(buildSpill);
  const fade = usePainting(128, 128, paintFade), dusk = usePainting(1024, 512, paintDusk), wayOut = usePainting(512, 96, paintWayOut);
  return (
    <>
      <Lighting high={high} />
      <mesh geometry={room} receiveShadow><meshStandardMaterial vertexColors roughness={0.9} /></mesh>
      <mesh geometry={furniture} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.8} /></mesh>
      <mesh geometry={bulbs}><meshBasicMaterial vertexColors toneMapped={false} /></mesh>
      <mesh geometry={pools}><meshBasicMaterial map={fade} color="#b5662c" transparent opacity={0.55} blending={AdditiveBlending} depthWrite={false} /></mesh>
      <mesh geometry={spill}><meshBasicMaterial map={fade} color="#6f8fc4" transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} /></mesh>
      <mesh geometry={shade}><meshBasicMaterial map={fade} color={C.ink} transparent opacity={0.6} depthWrite={false} /></mesh>
      <mesh position={[0, 1.9, DEPTH / 2 + 0.6]} rotation={[0, PI, 0]}><planeGeometry args={[WIDTH + 2, 5]} /><meshBasicMaterial map={dusk} toneMapped={false} /></mesh>
      <mesh position={[0, 3.04, DEPTH / 2 - 0.04]} rotation={[0, PI, 0]}><planeGeometry args={[1.6, 0.3]} /><meshBasicMaterial map={wayOut} toneMapped={false} /></mesh>
      {MODELS.map(({ slug, at, turn, Live }) => <group key={slug} position={at} rotation={[0, turn, 0]}><Live high={high} reducedMotion={reducedMotion} /></group>)}
      {BAYS.map((bay) => (
        <group key={bay.slug} position={bay.at} rotation={[0, bay.turn, 0]}>
          {bay.plates.map((plate) => <Sign key={plate.shows} project={bay.project} plate={plate} back={bay.standing} />)}
          {hung(bay).map(({ image, at: [x, y], width, height }) => {
            const src = (high ? null : smallImage(image)) ?? image.src;
            return <Shot key={src} src={src} at={[x, y, 0.125]} width={width} height={height} />;
          })}
        </group>
      ))}
    </>
  );
}

/** A collider for something standing against a side or end wall. */
const against = (spot: Spot, [x, y, z]: Point, out: number) => ({ half: (Math.abs(Math.sin(spot.turn)) > 0.5 ? [z, y, x] : [x, y, z]) as Point, position: before(spot, out, y) });
export const Workshop: Interior = {
  size: [WIDTH, HEIGHT, DEPTH],
  solids: [
    ...FINS.map((bay) => ({ half: FIN.half, position: before(bay, -0.06, FIN.half[1]), turn: bay.turn })),
    ...MODELS.map((model) => against(model, model.half, model.out)),
    against(TOOLS, BENCH.half, BENCH.out),
    ...SHELVES.map((spot) => against(spot, [0.92, 1.25, 0.24], 0.24)),
    { half: [0.35, 0.45, 0.45], position: [-5.35, 0.45, DEPTH / 2 - 1.3] },
    { half: [0.45, 0.6, 0.45], position: [5.42, 0.6, 7.7] },
  ],
  exhibits: BAYS.flatMap((bay) => bay.stops.map(({ aside, out, radius, aisle }) => ({ title: bay.project.title, position: before(bay, out, 0, aside), radius, display: aisle && before(bay, 0, 0, aside) }))),
  Scene,
};
