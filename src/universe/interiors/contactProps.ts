import { TorusGeometry } from 'three';
import type { Point } from '../../world/room';
import { BRASS, CARDBOARD, CREAM, DARK_WOOD, OBSIDIAN, ORANGE, PANEL_BLUE, Parts, PORCELAIN, STEEL, WOOD } from './contactParts';

const COVERS = ['#5d2a26', '#24463f', '#b7a27a', '#263753', '#744423', '#77705f', '#3b2b3f'];

/** A row of books, spines to +Z, starting at the left. */
function books(count: number, first: number) {
  const parts = new Parts();
  let x = 0;
  for (let index = 0; index < count; index += 1) {
    const order = index + first;
    const thick = 0.034 + ((order * 5) % 4) * 0.009;
    const height = 0.24 + ((order * 7) % 5) * 0.018;
    const leaning = index === count - 1;
    const at: Point = [x + thick / 2 + (leaning ? 0.045 : 0), height / 2, 0];
    const turn: Point = [0, 0, leaning ? 0.24 : 0];
    parts.slab([thick, height, 0.19], COVERS[order % COVERS.length]!, at, turn);
    if (!leaning) {
      parts.slab([thick * 0.72, 0.045, 0.004], order % 2 ? CREAM : BRASS, [at[0], height * 0.72, 0.096]);
      parts.slab([thick * 0.9, height - 0.02, 0.18], PORCELAIN, [at[0], height / 2 + 0.013, -0.003]);
    }
    x += thick + 0.003;
  }
  return parts;
}

/** An archive box with a lid, a finger hole and a written label. */
function archiveBox(color: string) {
  const parts = new Parts();
  parts.box([0.34, 0.22, 0.26], color, [0, 0.11, 0]);
  parts.box([0.36, 0.075, 0.28], color, [0, 0.225, 0]);
  parts.slab([0.17, 0.085, 0.004], PORCELAIN, [0, 0.12, 0.132]);
  parts.slab([0.17, 0.014, 0.006], ORANGE, [0, 0.155, 0.132]);
  for (const [y, width] of [[0.128, 0.12], [0.106, 0.09]] as const) parts.slab([width, 0.007, 0.006], OBSIDIAN, [(width - 0.13) / 2, y, 0.132]);
  parts.rod(0.018, 0.006, OBSIDIAN, [0, 0.045, 0.131], [Math.PI / 2, 0, 0]);
  return parts;
}

/** A wooden table radio: speaker cloth, tuning dial, two brass knobs and a handle. */
function radio() {
  const parts = new Parts();
  parts.box([0.52, 0.3, 0.2], WOOD, [0, 0.165, 0]);
  parts.box([0.47, 0.25, 0.02], OBSIDIAN, [0, 0.165, 0.096]);
  for (let slat = 0; slat < 9; slat += 1) parts.slab([0.012, 0.19, 0.012], BRASS, [-0.2 + slat * 0.026, 0.17, 0.11]);
  parts.rod(0.072, 0.012, PORCELAIN, [0.13, 0.2, 0.11], [Math.PI / 2, 0, 0], 0.072, 24);
  parts.add(new TorusGeometry(0.074, 0.008, 6, 24), BRASS, { at: [0.13, 0.2, 0.114] });
  parts.slab([0.006, 0.058, 0.006], ORANGE, [0.145, 0.222, 0.119], [0, 0, -0.5]);
  for (const x of [0.085, 0.175]) parts.rod(0.022, 0.03, BRASS, [x, 0.085, 0.118], [Math.PI / 2, 0, 0], 0.019, 16);
  parts.tube([[-0.17, 0.31, 0], [-0.15, 0.375, 0], [0, 0.39, 0], [0.15, 0.375, 0], [0.17, 0.31, 0]], 0.011, STEEL, 20);
  parts.rod(0.005, 0.5, STEEL, [0.3, 0.52, -0.05], [0, 0, -0.35]);
  for (const x of [-0.2, 0.2]) parts.box([0.05, 0.015, 0.16], OBSIDIAN, [x, 0.007, 0]);
  return parts;
}

/** A lidded tin with a paper label. */
function tin(color: string) {
  const parts = new Parts();
  parts.lathe([[0, 0], [0.085, 0], [0.085, 0.2], [0.09, 0.2], [0.09, 0.235], [0.03, 0.245], [0.03, 0.26], [0, 0.26]], STEEL, [0, 0, 0], 24);
  parts.rod(0.0865, 0.11, color, [0, 0.105, 0], undefined, 0.0865, 24);
  parts.rod(0.0875, 0.012, CREAM, [0, 0.13, 0], undefined, 0.0875, 24);
  return parts;
}

/** Fills a shelf `width` wide, from left to right, without two shelves alike. */
export function shelfRow(row: number) {
  const parts = new Parts();
  const layouts: [Parts, number][][] = [
    [[books(9, 0), -1.42], [radio(), -0.55], [archiveBox(PANEL_BLUE), 0.12], [tin(ORANGE), 0.48], [books(8, 4), 0.72], [archiveBox(CARDBOARD), 1.34]],
    [[archiveBox(CARDBOARD), -1.24], [archiveBox(CARDBOARD), -0.84], [books(12, 9), -0.56], [tin('#24463f'), 0.22], [tin(CREAM), 0.44], [archiveBox(PANEL_BLUE), 0.86], [books(5, 2), 1.16]],
    [[tin('#263753'), -1.36], [books(10, 6), -1.16], [archiveBox(PANEL_BLUE), -0.38], [archiveBox(CARDBOARD), 0.02], [books(13, 12), 0.34], [tin(ORANGE), 1.18]],
  ];
  layouts[row % layouts.length]!.forEach(([prop, x]) => parts.put(prop, [x, 0, 0]));
  return parts;
}

/** A desk telephone: keypad, cradle, handset and a coiled cord. */
export function telephone() {
  const parts = new Parts();
  parts.box([0.24, 0.05, 0.25], ORANGE, [0, 0.025, 0]);
  parts.box([0.23, 0.05, 0.22], ORANGE, [0, 0.062, -0.012], [0.2, 0, 0]);
  parts.slab([0.13, 0.006, 0.12], OBSIDIAN, [0, 0.085, 0.045], [0.2, 0, 0]);
  for (let key = 0; key < 12; key += 1) {
    const line = Math.floor(key / 3);
    parts.slab([0.028, 0.014, 0.02], PORCELAIN, [-0.037 + (key % 3) * 0.037, 0.096 - line * 0.0058, 0.005 + line * 0.028], [0.2, 0, 0]);
  }
  for (const side of [-1, 1]) {
    parts.box([0.075, 0.05, 0.07], ORANGE, [side * 0.075, 0.115, -0.075]);
    // The ear and the mouth of the handset hang over the ends of the cradle.
    parts.rod(0.036, 0.045, OBSIDIAN, [side * 0.135, 0.145, -0.075], undefined, 0.03, 18);
  }
  parts.tube([[-0.14, 0.165, -0.075], [-0.1, 0.188, -0.075], [0, 0.198, -0.075], [0.1, 0.188, -0.075], [0.14, 0.165, -0.075]], 0.021, OBSIDIAN, 18);
  const coils = 13;
  const cord = Array.from({ length: coils * 6 + 1 }, (_, index): Point => {
    const along = index / (coils * 6);
    const turn = (index / 6) * Math.PI * 2;
    return [-0.16 - Math.sin(along * Math.PI) * 0.07 + Math.cos(turn) * 0.013, 0.13 - along * 0.112 + Math.sin(turn) * 0.006, -0.075 + along * 0.17 + Math.sin(turn) * 0.013];
  });
  parts.tube(cord, 0.0045, OBSIDIAN, coils * 9);
  return parts;
}

/** The email screen: a slim dark case on two steel arms, with its base at the origin. */
export function screenCase(width: number, height: number, lift: number) {
  const parts = new Parts();
  const middle = lift + height / 2;
  parts.box([width + 0.1, height + 0.1, 0.09], '#1b1d23', [0, middle, 0]);
  parts.box([width * 0.7, height * 0.66, 0.12], '#15161b', [0, middle, -0.1]);
  for (const side of [-1, 1]) {
    parts.slab([0.012, height + 0.1, 0.012], BRASS, [side * (width / 2 + 0.052), middle, 0.04]);
    parts.rod(0.028, lift + 0.3, STEEL, [side * width * 0.28, (lift + 0.3) / 2, -0.09]);
    parts.rod(0.075, 0.025, BRASS, [side * width * 0.28, 0.012, -0.09], undefined, 0.075, 20);
  }
  return parts;
}

/** A shelf bracket with its brass screw, against a wall behind it. */
export function bracket() {
  return new Parts().box([0.05, 0.2, 0.05], DARK_WOOD, [0, -0.1, -0.14]).box([0.05, 0.05, 0.27], DARK_WOOD, [0, -0.03, -0.02]);
}
