import { useEffect, useMemo } from 'react';
import {
  BoxGeometry, CanvasTexture, CylinderGeometry, ExtrudeGeometry, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import type { BufferGeometry, Group } from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './atmosphere';
import { wetStone } from './campusMaterials';
import { mergePainted } from './PlazaLife';
import { AUTO, BULB, KETTLE, STALL } from './street';

type Painted = [BufferGeometry, string];

const box = (width: number, height: number, depth: number, x: number, y: number, z: number, tilt = 0) =>
  new BoxGeometry(width, height, depth).rotateX(tilt).translate(x, y, z);
/** A round upright, `top` and `foot` being its radii. Without ends where nobody can see them. */
const post = (top: number, foot: number, height: number, sides: number, x: number, y: number, z: number, open = false) =>
  new CylinderGeometry(top, foot, height, sides, 1, open).translate(x, y, z);

/** A slab cut to an outline. `bevel` takes its edges off. The outline is seen from the side, as pairs of z and y, unless it is `across`. */
function slab(outline: [number, number][], thickness: number, middle: number, across = false, bevel = 0) {
  const shape = new Shape();
  outline.forEach(([a, b], index) => (index ? shape.lineTo(a, b) : shape.moveTo(a, b)));
  const depth = thickness - bevel * 2;
  const cut = new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 }).translate(0, 0, -depth / 2);
  if (!across) cut.rotateY(-Math.PI / 2);
  // The other parts are indexed, and only alike parts can be merged.
  const indexed = mergeVertices(across ? cut.translate(0, 0, middle) : cut.translate(middle, 0, 0));
  cut.dispose();
  return indexed;
}

/** A cart with a counter, a stove, two shelves and a sloped cloth roof. */
function makeStall() {
  const [wood, teal, steel, brass] = ['#4a3222', '#1f5c5a', '#8b8f92', '#b98a45'];
  const kettle = { x: KETTLE[0] - STALL.position[0], y: 1.16, z: KETTLE[2] - STALL.position[2] };
  const stripes = Array.from({ length: 8 }, (_, index): Painted[] => {
    const x = -1.05 + index * 0.3, paint = index % 2 ? '#e8dcc0' : '#a8342a';
    return [[box(0.3, 0.025, 1.84, x, 2.2, 0, 0.11), paint], [box(0.3, 0.17, 0.02, x, 2.02, 0.92), paint]];
  }).flat();
  const planks = Array.from({ length: 6 }, (_, index): Painted => [box(0.38, 0.8, 0.03, -0.95 + index * 0.38, 0.53, 0.8), index % 2 ? teal : '#256864']);
  const jars = [-0.85, -0.55, -0.25, 0.05, 0.35, 0.65, 0.95].flatMap((x, index): Painted[] => [
    [post(0.085, 0.085, 0.2, 7, x, 1.53, -0.68, true), ['#c98a3c', '#d9b98a', '#8a4a26', '#e0c9a0'][index % 4]!],
    [post(0.07, 0.07, 0.05, 7, x, 1.655, -0.68), index % 2 ? '#a8342a' : '#d2622a'],
  ]);
  // Seven glasses of chaha: the milk tea, and the clear rim over it.
  const glasses = [[0.1, 0.6], [0.23, 0.62], [0.36, 0.59], [0.17, 0.48], [0.3, 0.47], [0.56, 0.6], [0.62, 0.48]].flatMap(([x, z]): Painted[] => [
    [post(0.034, 0.028, 0.075, 6, x!, 1.0175, z!), '#a9652f'],
    [post(0.036, 0.035, 0.02, 6, x!, 1.065, z!, true), '#d9cbb4'],
  ]);
  return mergePainted([
    ...stripes, ...planks, ...jars, ...glasses,
    // Four legs, the board over the awning, the back wall and its shelves.
    [box(1.8, 0.41, 0.03, 0, 2.295, 0.93), wood],
    ...[[-1.12, 0.84, 2.1], [1.12, 0.84, 2.1], [-1.12, -0.84, 2.28], [1.12, -0.84, 2.28]].map(([x, z, height]): Painted => [box(0.07, height!, 0.07, x!, height! / 2, z!), wood]),
    [box(2.24, 1.9, 0.04, 0, 1.15, -0.84), '#2c4a48'],
    [box(2.16, 0.03, 0.26, 0, 1.415, -0.7), wood],
    [box(2.16, 0.03, 0.26, 0, 1.86, -0.7), wood],
    ...[-0.8, -0.42, 0.1, 0.44, 0.82].map((x, index): Painted => [box(0.26, 0.15 + index % 2 * 0.05, 0.16, x, 1.95 + index % 2 * 0.025, -0.7), ['#c23b2c', '#e0a030', '#3a6ea0', '#d8cbb0', '#4a8a52'][index]!]),
    // The counter, boarded on three sides.
    [box(2.3, 0.05, 0.62, 0, 0.955, 0.56), steel],
    [box(2.3, 0.08, 0.05, 0, 0.1, 0.8), wood],
    ...[-1.1, 1.1].map((x): Painted => [box(0.03, 0.8, 1.6, x, 0.5, 0), teal]),
    // The stove, and the kettle on it.
    [box(0.42, 0.1, 0.34, kettle.x, 1.03, kettle.z), '#26282b'],
    [new TorusGeometry(0.1, 0.014, 3, 10).rotateX(Math.PI / 2).translate(kettle.x, 1.09, kettle.z), '#3a6ea0'],
    [new SphereGeometry(0.16, 10, 6).scale(1, 0.82, 1).translate(kettle.x, kettle.y + 0.06, kettle.z), brass],
    [post(0.075, 0.1, 0.05, 10, kettle.x, kettle.y + 0.19, kettle.z), brass],
    [new SphereGeometry(0.022, 6, 4).translate(kettle.x, kettle.y + 0.235, kettle.z), '#26282b'],
    [new CylinderGeometry(0.018, 0.034, 0.2, 6).rotateZ(-0.85).translate(kettle.x + 0.2, kettle.y + 0.1, kettle.z), brass],
    [new TorusGeometry(0.13, 0.013, 4, 8, Math.PI).translate(kettle.x, kettle.y + 0.14, kettle.z), '#26282b'],
    // A pan of milk, a tin of sugar and a strainer jug.
    [post(0.15, 0.12, 0.13, 10, 0.88, 1.045, 0.5), steel],
    [post(0.135, 0.135, 0.01, 10, 0.88, 1.112, 0.5), '#efe6d2'],
    [post(0.06, 0.06, 0.15, 8, -0.2, 1.055, 0.45), '#c23b2c'],
    // The bulb on its wire. Its glow is drawn with the steam.
    [post(0.006, 0.006, 0.4, 4, BULB[0] - STALL.position[0], 1.98, BULB[2] - STALL.position[2]), '#15161a'],
    [post(0.022, 0.026, 0.06, 6, BULB[0] - STALL.position[0], BULB[1] + 0.06, BULB[2] - STALL.position[2]), '#15161a'],
    [new SphereGeometry(0.04, 8, 6).translate(BULB[0] - STALL.position[0], BULB[1], BULB[2] - STALL.position[2]), '#fff1d0'],
  ]);
}

/** Three wheels, a black cloth hood on a black tub, and a thin yellow band low down, as at Hubballi station. */
function makeAuto() {
  const [black, cloth, yellow, chrome, seat] = ['#212226', '#303136', '#f0b400', '#a9adb0', '#6e2a22'];
  const wheel = (x: number, z: number): Painted[] => [
    [new CylinderGeometry(0.21, 0.21, 0.1, 12).rotateZ(Math.PI / 2).translate(x, 0.21, z), '#0c0c0e'],
    [new CylinderGeometry(0.1, 0.1, 0.11, 8).rotateZ(Math.PI / 2).translate(x, 0.21, z), chrome],
  ];
  // The hood seen from the front: an arch, open below.
  const arch = (half: number, top: number, sill: number): [number, number][] => [
    [-half, sill], [-half, top - 0.2], [-half + 0.08, top - 0.07], [-half + 0.24, top], [half - 0.24, top], [half - 0.08, top - 0.07], [half, top - 0.2], [half, sill],
  ];
  const hood = (sill: number) => [...arch(0.65, 1.77, sill), ...arch(0.615, 1.73, sill).reverse()];
  return mergePainted([
    ...wheel(-0.54, -0.78), ...wheel(0.54, -0.78), ...wheel(0, 0.98),
    // The tub behind the doorway, the floor, and the sill that joins them to the nose.
    [slab([[-1.27, 0.4], [-1.3, 0.76], [-0.42, 0.8], [-0.36, 0.3], [-1.14, 0.26]], 1.28, 0, false, 0.02), black],
    [box(1.18, 0.04, 1.2, 0, 0.27, 0.12), '#2a2b2e'],
    ...[-0.6, 0.6].map((x): Painted => [box(0.05, 0.12, 1.1, x, 0.33, 0.12), black]),
    // The band runs along the tub, the sills and round the nose.
    [slab([[-1.31, 0.5], [-1.315, 0.57], [-0.39, 0.57], [-0.38, 0.5]], 1.3, 0), yellow],
    ...[-0.63, 0.63].map((x): Painted => [box(0.012, 0.05, 1.08, x, 0.35, 0.12), yellow]),
    [new CylinderGeometry(0.488, 0.503, 0.055, 18, 1, true).scale(1, 1, 0.62).translate(0, 0.52, 0.8), yellow],
    // The nose: a rounded apron with a cap, one lamp and a mudguard.
    [new CylinderGeometry(0.4, 0.53, 0.72, 18, 1, true).scale(1, 1, 0.62).translate(0, 0.66, 0.8), black],
    [new SphereGeometry(0.4, 18, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.2, 0.62).translate(0, 1.02, 0.8), black],
    [new CylinderGeometry(0.105, 0.09, 0.07, 14).rotateX(Math.PI / 2).translate(0, 0.86, 1.075), chrome],
    [new SphereGeometry(0.088, 10, 5).scale(1, 1, 0.45).translate(0, 0.86, 1.11), '#fff3d6'],
    ...[-0.31, 0.31].map((x): Painted => [new SphereGeometry(0.035, 6, 4).translate(x, 0.86, 0.985), '#e0791c']),
    [slab([[0.72, 0.36], [0.8, 0.44], [1.1, 0.45], [1.24, 0.34], [1.25, 0.28], [1.16, 0.36], [0.86, 0.38]], 0.2, 0), black],
    // Windscreen: two pillars, the rail under them and a wiper. The glass is in the clear layer.
    ...[-0.55, 0.55].map((x): Painted => [box(0.045, 0.82, 0.045, x, 1.34, 0.66, -0.2), black]),
    [box(1.14, 0.05, 0.05, 0, 1.0, 0.74), black],
    [box(0.012, 0.3, 0.012, 0.18, 1.2, 0.715, -0.2), '#0c0c0e'],
    // The hood, its closed quarter panels and the back with a small window.
    [slab(hood(1.42), 1.72, -0.28, true), cloth],
    ...[-0.61, 0.61].map((x): Painted => [slab([[-1.12, 0.78], [-1.12, 1.5], [-0.6, 1.5], [-0.44, 0.78]], 0.035, x), cloth]),
    [slab([[-0.64, 0.76], [-0.64, 1.56], [-0.56, 1.69], [-0.4, 1.76], [0.4, 1.76], [0.56, 1.69], [0.64, 1.56], [0.64, 0.76]], 0.04, -1.13, true), cloth],
    [box(0.56, 0.22, 0.02, 0, 1.42, -1.155), '#4a5862'],
    ...[-0.6, 0.6].map((x): Painted => [box(0.035, 1.0, 0.035, x, 0.95, -0.36), black]),
    // Seats, and the bar he steers with.
    [box(1.1, 0.14, 0.44, 0, 0.78, -0.74), seat], [box(1.1, 0.44, 0.1, 0, 0.98, -1.02, -0.12), seat],
    [box(0.62, 0.1, 0.32, 0, 0.7, -0.02), seat], [box(0.5, 0.36, 0.26, 0, 0.47, -0.02), black],
    [new CylinderGeometry(0.02, 0.02, 0.62, 6).rotateX(-0.35).translate(0, 0.92, 0.52), chrome],
    [new CylinderGeometry(0.016, 0.016, 0.7, 6).rotateZ(Math.PI / 2).translate(0, 1.17, 0.45), chrome],
    ...[-0.31, 0.31].map((x): Painted => [new CylinderGeometry(0.024, 0.024, 0.12, 6).rotateZ(Math.PI / 2).translate(x, 1.17, 0.45), '#0c0c0e']),
    [box(0.13, 0.17, 0.1, -0.4, 1.11, 0.665), '#d8cbb0'],
    // Mirrors, tail lamps and the back bumper.
    ...[-0.62, 0.62].map((x): Painted => [box(0.1, 0.14, 0.03, x, 1.28, 0.685), '#5d6468']),
    ...[-0.52, 0.52].map((x): Painted => [box(0.12, 0.08, 0.03, x, 0.68, -1.29), '#b3201a']),
    [new CylinderGeometry(0.022, 0.022, 1.2, 6).rotateZ(Math.PI / 2).translate(0, 0.33, -1.225), chrome],
  ]);
}

/** One picture for the board, the number plate, the windscreen and a soft shade on the ground. */
const SHEET = 1024;
const PATCHES = { board: [0, 0, 1024, 232], plate: [0, 256, 384, 96], glass: [0, 512, 480, 288], shade: [512, 512, 512, 512] } as const;

function patch(name: keyof typeof PATCHES, width: number, height: number) {
  const plane = new PlaneGeometry(width, height);
  const uv = plane.getAttribute('uv');
  const [x, y, w, h] = PATCHES[name];
  for (let index = 0; index < uv.count; index += 1) uv.setXY(index, (x + uv.getX(index) * w) / SHEET, 1 - (y + (1 - uv.getY(index)) * h) / SHEET);
  return plane;
}

function paintSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SHEET;
  const context = canvas.getContext('2d');
  if (context) {
    const [, , width, height] = PATCHES.board;
    context.fillStyle = '#e9b23c';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = '#7c2018';
    context.lineWidth = 10;
    context.strokeRect(14, 14, width - 28, height - 28);
    context.fillStyle = '#7c2018';
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.font = '800 150px "Noto Sans Kannada", system-ui, sans-serif';
    context.fillText('ಚಹಾ', width * 0.34, 162);
    context.font = '800 84px Archivo, system-ui, sans-serif';
    context.fillText('Chaha', width * 0.72, 146);
    // The series 0000 is never given out, so this is nobody's auto.
    const [px, py, pw, ph] = PATCHES.plate;
    context.fillStyle = '#e8b400';
    context.fillRect(px, py, pw, ph);
    context.fillStyle = '#17181b';
    context.font = '800 60px Archivo, system-ui, sans-serif';
    context.fillText('KA 63 0000', px + pw / 2, py + 70);
    const [gx, gy, gw, gh] = PATCHES.glass;
    const sheen = context.createLinearGradient(gx, gy, gx + gw, gy + gh);
    for (const [at, alpha] of [[0, 0.1], [0.3, 0.12], [0.34, 0.3], [0.5, 0.26], [0.54, 0.12], [1, 0.08]] as const) sheen.addColorStop(at, `rgb(150 170 190 / ${alpha})`);
    context.fillStyle = sheen;
    context.fillRect(gx, gy, gw, gh);
    context.fillStyle = '#000';
    // Only the shadow of this rectangle lands on the sheet.
    const [sx, sy, sw, sh] = PATCHES.shade;
    context.shadowColor = 'rgb(4 5 10 / 0.85)';
    context.shadowBlur = 90;
    context.shadowOffsetX = SHEET * 2;
    context.fillRect(sx + 90 - SHEET * 2, sy + 90, sw - 180, sh - 180);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A new light would rebuild every shader, so the bulb's warmth is worked out here, with a little from the street so the black auto keeps its shape at night. */
function makePaint() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = air.lamps;
    shader.uniforms.uBulb = { value: new Vector3(...BULB) };
    shader.vertexShader = `varying vec3 vPlace;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = (modelMatrix * vec4(position, 1.)).xyz;');
    shader.fragmentShader = `varying vec3 vPlace; uniform vec3 uBulb; uniform float uLamps;\n${shader.fragmentShader}`
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        vec3 toBulb = uBulb - vPlace;
        float facing = max(0., dot(normal, normalize((viewMatrix * vec4(toBulb, 0.)).xyz)) * .8 + .2);
        float gap = dot(toBulb, toBulb);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .3) * uLamps * (gap < .0025 ? 4. : 2.2 * facing / (1. + gap * 2.) + .3 * (.6 + .4 * normal.y));`);
  };
  return material;
}

/** Kept out of the wet mirror, which would otherwise draw all of this twice. */
function dry(group: Group | null) {
  if (group) wetStone.dry.add(group);
  return () => { if (group) wetStone.dry.delete(group); };
}

/** The chaha stall and the auto beside the Institute path. The steam, the bulb's glow and the kettle's sound belong to `PlazaLife`. */
export function StreetLife() {
  const parts = useMemo(() => {
    const flat = (planes: BufferGeometry[]) => {
      const merged = mergeGeometries(planes);
      planes.forEach((plane) => plane.dispose());
      return merged;
    };
    return {
      paint: makePaint(),
      print: new MeshBasicMaterial({ map: paintSheet(), transparent: true, depthWrite: false, toneMapped: false, fog: false }),
      stall: makeStall(),
      stallPrint: flat([patch('shade', 3.4, 2.9).rotateX(-Math.PI / 2).translate(0, 0.05, 0), patch('board', 1.76, 0.4).translate(0, 2.3, 0.95)]),
      auto: makeAuto(),
      autoPrint: flat([
        patch('shade', 2.1, 3.5).rotateX(-Math.PI / 2).translate(0, 0.05, 0),
        patch('glass', 1.06, 0.7).rotateX(-0.2).translate(0, 1.36, 0.665),
        patch('plate', 0.4, 0.1).rotateX(-0.1).translate(0, 0.62, 1.115),
        patch('plate', 0.4, 0.1).rotateY(Math.PI).translate(0, 0.44, -1.285),
      ]),
    };
  }, []);
  useEffect(() => () => {
    parts.print.map?.dispose();
    Object.values(parts).forEach((part) => part.dispose());
  }, [parts]);
  return (
    <>
      <group name="Chaha_Stall" ref={dry} position={[STALL.position[0], 0, STALL.position[2]]}>
        <mesh geometry={parts.stall} material={parts.paint} />
        <mesh geometry={parts.stallPrint} material={parts.print} />
      </group>
      <group name="Auto" ref={dry} position={[AUTO.position[0], 0, AUTO.position[2]]} rotation={[0, AUTO.yaw, 0]}>
        <mesh geometry={parts.auto} material={parts.paint} />
        <mesh geometry={parts.autoPrint} material={parts.print} />
      </group>
    </>
  );
}
