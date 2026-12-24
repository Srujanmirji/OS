import { paint } from './prints';

/**
 * The blackboard: a sine curve, a right triangle, a binary tree and an XOR gate with its truth table.
 * They are textbook figures from the subjects on the walls, drawn as a hand would, and claim nothing.
 */
type Dot = readonly [number, number];
type Hand = { context: CanvasRenderingContext2D; random: () => number };

const BOARD = { width: 1024, height: 534 };
const CHALK = '#e9e6dc';
const OCHRE = '#dcb984';

/** Repeatable, so the board looks the same on every visit. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Chalk skips over the grain of the slate, so a line is a run of dabs and not a clean stroke. */
function stroke({ context, random }: Hand, dots: readonly Dot[], width = 3.4, color = CHALK) {
  context.fillStyle = color;
  const [dx, dy] = [(random() - 0.5) * 3, (random() - 0.5) * 3];
  dots.slice(1).forEach(([x, y], index) => {
    const [fromX, fromY] = dots[index]!;
    const steps = Math.max(1, Math.round(Math.hypot(x - fromX, y - fromY) / 1.1));
    // A hand presses hardest as it sets off, and eases as the stick turns.
    const press = 0.62 + 0.38 * Math.abs(Math.cos(index * 0.7 + dx)) * (0.7 + random() * 0.3);
    for (let step = 0; step <= steps; step += 1) {
      for (let dab = 0; dab < 3; dab += 1) {
        const pressure = random();
        if (pressure < 0.24) continue;
        context.globalAlpha = (0.25 + pressure * 0.6) * (press - step / steps * 0.16);
        const size = 0.7 + random() * 1.3;
        const spread = () => (random() - 0.5) * width;
        context.fillRect(fromX + (x - fromX) * step / steps + spread() + dx, fromY + (y - fromY) * step / steps + spread() + dy, size, size);
      }
    }
  });
  context.globalAlpha = 1;
}

const arc = (x: number, y: number, rx: number, ry: number, from = 0, to = Math.PI * 2): Dot[] => (
  Array.from({ length: 25 }, (_, i) => {
    const turn = from + (to - from) * i / 24;
    return [x + Math.cos(turn) * rx, y + Math.sin(turn) * ry] as const;
  })
);

/** Letters as strokes in a box one unit high, since no font looks like chalk. */
const GLYPHS: Record<string, readonly (readonly Dot[])[]> = {
  0: [arc(0.3, 0.5, 0.26, 0.48)],
  1: [[[0.12, 0.22], [0.32, 0.02], [0.32, 1]]],
  2: [[[0.06, 0.24], [0.18, 0.04], [0.42, 0.04], [0.5, 0.26], [0.32, 0.6], [0.04, 0.98], [0.56, 0.96]]],
  a: [arc(0.28, 0.72, 0.24, 0.26), [[0.52, 0.46], [0.52, 0.9], [0.62, 1]]],
  b: [[[0.08, 0], [0.08, 0.98]], arc(0.3, 0.73, 0.23, 0.26)],
  c: [arc(0.34, 0.72, 0.28, 0.27, -0.8, -5.5)],
  x: [[[0.04, 0.46], [0.52, 1]], [[0.52, 0.46], [0.04, 1]]],
  y: [[[0.04, 0.46], [0.28, 0.86]], [[0.54, 0.46], [0.12, 1.3]]],
  '+': [[[0.04, 0.66], [0.52, 0.66]], [[0.28, 0.42], [0.28, 0.92]]],
  '=': [[[0.04, 0.56], [0.52, 0.55]], [[0.04, 0.78], [0.52, 0.79]]],
};

function letters(hand: Hand, text: string, x: number, y: number, size: number, color = CHALK) {
  [...text].forEach((letter, index) => GLYPHS[letter]?.forEach((line) => {
    const lift = (hand.random() - 0.5) * size * 0.08;
    stroke(hand, line.map(([u, v]) => [x + (index * 0.78 + u) * size, y + v * size + lift] as const), 3, color);
  }));
}

/** Old lessons, wiped away but not washed off. */
function slate({ context, random }: Hand) {
  context.fillStyle = '#27302d';
  context.fillRect(0, 0, BOARD.width, BOARD.height);
  context.lineCap = 'round';
  for (let swipe = 0; swipe < 46; swipe += 1) {
    const [x, y] = [random() * BOARD.width, random() * BOARD.height];
    context.strokeStyle = `rgba(214, 216, 205, ${0.008 + random() * 0.022})`;
    context.lineWidth = 26 + random() * 44;
    context.beginPath();
    context.moveTo(x, y);
    context.quadraticCurveTo(x + 90 + random() * 120, y - 40 + random() * 80, x + 200 + random() * 160, y - 60 + random() * 120);
    context.stroke();
  }
}

/** A line somebody wiped with a sleeve: still there, smeared sideways, with the dust gathered below. */
function halfErased(hand: Hand) {
  const { context, random } = hand;
  stroke(hand, Array.from({ length: 30 }, (_, i) => [846 + i * 4.4, 118 + Math.cos(i / 4) * 34] as const), 3);
  letters(hand, 'y=x', 852, 176, 34);
  for (let wipe = 0; wipe < 9; wipe += 1) {
    const y = 74 + wipe * 17 + random() * 8;
    context.strokeStyle = 'rgba(39, 48, 45, 0.52)';
    context.lineWidth = 26;
    context.beginPath();
    context.moveTo(836 + random() * 16, y);
    context.quadraticCurveTo(910, y - 12, 984 + random() * 14, y + 4);
    context.stroke();
    context.strokeStyle = 'rgba(222, 222, 210, 0.045)';
    context.lineWidth = 16 + random() * 14;
    context.stroke();
  }
}

/** Chalk falls: a pale bloom along the ledge. */
function dust({ context }: Hand) {
  const fall = context.createLinearGradient(0, BOARD.height - 90, 0, BOARD.height);
  fall.addColorStop(0, 'rgba(214, 214, 202, 0)');
  fall.addColorStop(1, 'rgba(214, 214, 202, 0.13)');
  context.fillStyle = fall;
  context.fillRect(0, BOARD.height - 90, BOARD.width, 90);
}

function sine(hand: Hand) {
  stroke(hand, [[60, 60], [60, 252]]);
  stroke(hand, [[44, 158], [398, 156]]);
  stroke(hand, [[386, 149], [399, 156], [386, 164]]);
  stroke(hand, [[53, 73], [60, 59], [67, 73]]);
  stroke(hand, Array.from({ length: 60 }, (_, i) => [60 + i * 5.4, 157 - Math.sin(i / 59 * Math.PI * 3) * 70] as const), 4.4, OCHRE);
  [167, 273].forEach((x) => stroke(hand, [[x, 150], [x, 164]]));
  letters(hand, 'y', 26, 40, 24);
  letters(hand, 'x', 404, 140, 26);
}

function triangle(hand: Hand) {
  stroke(hand, [[84, 470], [84, 316], [300, 470], [84, 470]], 4);
  stroke(hand, [[84, 450], [104, 450], [104, 470]]);
  letters(hand, 'a', 52, 374, 28);
  letters(hand, 'b', 176, 480, 28);
  letters(hand, 'c', 204, 352, 28);
  // Above the triangle's slope, clear of the gate's inputs.
  letters(hand, 'a', 216, 268, 38, OCHRE);
  letters(hand, '2', 244, 256, 20, OCHRE);
  letters(hand, '+b', 266, 268, 38, OCHRE);
  letters(hand, '2', 324, 256, 20, OCHRE);
  letters(hand, '=c', 346, 268, 38, OCHRE);
  letters(hand, '2', 406, 256, 20, OCHRE);
}

function tree(hand: Hand) {
  const nodes: Dot[] = [[640, 64], [556, 146], [724, 146], [512, 232], [600, 232], [682, 232], [768, 232]];
  nodes.slice(1).forEach(([x, y], index) => {
    const [px, py] = nodes[Math.floor(index / 2)]!;
    const long = Math.hypot(x - px, y - py);
    const [ux, uy] = [(x - px) / long * 21, (y - py) / long * 21];
    stroke(hand, [[px + ux, py + uy], [x - ux, y - uy]]);
  });
  nodes.forEach(([x, y], index) => stroke(hand, arc(x, y, 20, 19, index, index + 6.6), 3.4, [0, 2, 5].includes(index) ? OCHRE : CHALK));
}

function gate(hand: Hand) {
  const [x, y] = [600, 392];
  stroke(hand, arc(x - 34, y, 26, 52, -1.45, 1.45), 4);
  stroke(hand, arc(x - 48, y, 26, 52, -1.45, 1.45), 4);
  stroke(hand, [[x - 28, y - 52], [x + 18, y - 48], [x + 58, y - 24], [x + 78, y], [x + 58, y + 24], [x + 18, y + 48], [x - 28, y + 52]], 4);
  [-24, 24].forEach((off) => stroke(hand, [[x - 104, y + off], [x - 26, y + off]]));
  stroke(hand, [[x + 78, y], [x + 136, y]]);
  letters(hand, 'a', x - 134, y - 44, 28);
  letters(hand, 'b', x - 134, y + 4, 28);
  stroke(hand, [[808, 340], [972, 338]]);
  stroke(hand, [[918, 304], [917, 492]]);
  letters(hand, 'ab', 822, 306, 26);
  ['000', '011', '101', '110'].forEach((row, index) => {
    const top = 354 + index * 34;
    letters(hand, row[0]!, 824, top, 22);
    letters(hand, row[1]!, 868, top, 22);
    letters(hand, row[2]!, 936, top, 22, OCHRE);
  });
}

export const blackboard = () => paint(BOARD.width, BOARD.height, (context) => {
  const hand = { context, random: seeded(7) };
  slate(hand);
  [dust, halfErased, sine, triangle, tree, gate].forEach((draw) => draw(hand));
});

/** A sheet behind a cut card mount: the pale line is the bevel of the cut, the dark one its shadow on the paper. */
function drawMount(context: CanvasRenderingContext2D, width: number, height: number, paper: string, card = '#cfc1a4') {
  const inset = Math.round(width * 0.03);
  context.fillStyle = card;
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#efe6d2';
  context.fillRect(inset - 4, inset - 4, width - inset * 2 + 8, height - inset * 2 + 8);
  context.fillStyle = paper;
  context.fillRect(inset, inset, width - inset * 2, height - inset * 2);
  context.fillStyle = 'rgba(70, 48, 22, 0.22)';
  context.fillRect(inset, inset, width - inset * 2, 3);
  context.fillRect(inset, inset, 3, height - inset * 2);
}

const SHEET = { width: 768, height: 512 };

/** An ink elevation of this very building, as an architect would pin it up: two storeys, four columns and a clock. */
export const elevation = () => paint(SHEET.width, SHEET.height, (context) => {
  drawMount(context, SHEET.width, SHEET.height, '#cabd9f', '#a99d83');
  context.strokeStyle = '#2e261c';
  const frame = (x: number, y: number, width: number, height: number, weight = 1.6) => {
    context.lineWidth = weight * 1.7;
    context.strokeRect(x, y, width, height);
  };
  const rule = (fromX: number, fromY: number, x: number, y: number, weight = 1.2) => {
    context.lineWidth = weight * 1.7;
    context.beginPath();
    context.moveTo(fromX, fromY);
    context.lineTo(x, y);
    context.stroke();
  };
  rule(48, 420, 720, 420, 3);
  [0, 1, 2].forEach((step) => frame(270 - step * 12, 396 + step * 8, 228 + step * 24, 8));
  frame(150, 168, 468, 228, 2.2);
  frame(132, 146, 504, 22, 2.2);
  frame(140, 136, 488, 10);
  frame(214, 84, 340, 52, 2);
  frame(202, 74, 364, 10);
  for (let course = 0; course < 9; course += 1) {
    rule(150, 184 + course * 23, 204, 184 + course * 23, 0.8);
    rule(564, 184 + course * 23, 618, 184 + course * 23, 0.8);
  }
  for (const x of [250, 306, 440, 496]) {
    frame(x, 182, 20, 214);
    frame(x - 4, 172, 28, 10);
    [5, 10, 15].forEach((flute) => rule(x + flute, 186, x + flute, 392, 0.6));
  }
  for (const y of [186, 292]) {
    for (const x of [212, 274, 464, 520]) {
      frame(x, y, 28, 92);
      rule(x + 14, y, x + 14, y + 92, 0.8);
      [31, 62].forEach((bar) => rule(x, y + bar, x + 28, y + bar, 0.8));
    }
  }
  frame(334, 186, 98, 74);
  frame(346, 292, 74, 104, 2);
  rule(383, 292, 383, 396);
  [234, 460].forEach((x) => frame(x, 98, 74, 26));
  context.lineWidth = 2;
  context.beginPath();
  context.arc(384, 110, 18, 0, Math.PI * 2);
  context.stroke();
  rule(384, 110, 384, 98, 1.6);
  rule(384, 110, 393, 114, 1.6);
  // Dimension lines, without figures.
  rule(150, 452, 618, 452, 0.9);
  [150, 384, 618].forEach((x) => rule(x - 5, 457, x + 5, 447, 1.4));
  rule(672, 74, 672, 420, 0.9);
  [74, 168, 420].forEach((y) => rule(667, y + 5, 677, y - 5, 1.4));
});
