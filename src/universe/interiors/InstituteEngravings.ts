/**
 * Line engravings for the education boards, about 600 by 420 around the origin. They picture a subject, not a school,
 * and claim nothing. Shade is made the way a copper plate makes it: with hatching, never with a grey fill.
 */
type Context = CanvasRenderingContext2D;
type Dot = readonly [number, number];
export type Engraving = (context: Context) => void;

const TURN = Math.PI * 2;

function line(context: Context, dots: readonly Dot[], weight = 2) {
  context.lineWidth = weight;
  context.beginPath();
  dots.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.stroke();
}

function outline(draw: (path: Path2D) => void) {
  const path = new Path2D();
  draw(path);
  return path;
}

/** Parallel strokes inside a shape. */
function hatch(context: Context, shape: Path2D, angle: number, gap: number, weight = 1.3) {
  context.save();
  context.clip(shape);
  context.rotate(angle);
  for (let y = -420; y <= 420; y += gap) line(context, [[-420, y], [420, y]], weight);
  context.restore();
}

/** A ball lit from the upper left: arcs that crowd towards its dark side. */
function ball(context: Context, x: number, y: number, radius: number) {
  const shape = outline((path) => path.arc(x, y, radius, 0, TURN));
  context.save();
  context.clip(shape);
  for (let ring = 0; ring < 9; ring += 1) {
    context.lineWidth = 1.1 + ring * 0.12;
    context.beginPath();
    context.arc(x - radius * 0.45, y - radius * 0.45, radius * (1.72 - ring * ring * 0.004 - ring * 0.105), -0.3, 1.9);
    context.stroke();
  }
  context.restore();
  context.lineWidth = 2.2;
  context.stroke(shape);
}

/** The edge of a page at height `lift`, from the gutter to the fore-edge. */
const pageCurve = (path: Path2D, side: number, lift: number) => {
  path.moveTo(0, 96 + lift);
  path.bezierCurveTo(side * 70, 52 + lift, side * 170, 58 + lift, side * 270, 88 + lift);
};

const openBook: Engraving = (context) => {
  const shadow = outline((path) => path.ellipse(6, 142, 306, 40, 0, 0, TURN));
  hatch(context, shadow, 0, 6, 1.2);
  for (const side of [-1, 1]) {
    for (let leaf = 0; leaf < 8; leaf += 1) {
      context.lineWidth = leaf === 0 || leaf === 7 ? 2.6 : 1.1;
      context.stroke(outline((path) => pageCurve(path, side, leaf * 5)));
    }
    line(context, [[side * 270, 88], [side * 270, 123]], 2.4);
    const page = outline((path) => {
      path.moveTo(0, 96);
      path.bezierCurveTo(side * 70, 52, side * 170, 58, side * 270, 88);
      path.lineTo(side * 236, -128);
      path.bezierCurveTo(side * 150, -156, side * 62, -154, 0, -118);
      path.closePath();
    });
    context.save();
    context.clip(page);
    // Lines of print follow the curve of the leaf, and the gutter falls into shade.
    for (let row = 0; row < 13; row += 1) {
      const y = -98 + row * 14.4;
      const reach = side * (row % 5 === 4 ? 140 : 226 + row * 1.6);
      context.lineWidth = row === 0 ? 4 : 2;
      context.beginPath();
      context.moveTo(side * 34, y - 18);
      context.bezierCurveTo(side * 90, y - 42, side * 160, y - 36, reach, y - (row % 5 === 4 ? 36 : 14));
      context.stroke();
    }
    for (let stroke = 0; stroke < 15; stroke += 1) line(context, [[side * stroke * 2.1, -160], [side * stroke * 2.1, 130]], 1.4 - stroke * 0.08);
    context.restore();
    context.lineWidth = 2.8;
    context.stroke(page);
  }
  // A ribbon lies down the right-hand page.
  const ribbon = outline((path) => {
    path.moveTo(16, -124);
    path.bezierCurveTo(40, -20, 64, 40, 58, 168);
    path.lineTo(70, 158);
    path.lineTo(80, 170);
    path.bezierCurveTo(86, 40, 60, -30, 34, -134);
    path.closePath();
  });
  hatch(context, ribbon, 0.5, 4, 1.5);
  context.lineWidth = 2.2;
  context.stroke(ribbon);
};

const orbits: Engraving = (context) => {
  // A graduated ring, as round an instrument's dial.
  for (const [radius, weight] of [[204, 2.4], [188, 1.2]] as const) {
    context.lineWidth = weight;
    context.stroke(outline((path) => path.arc(0, 0, radius, 0, TURN)));
  }
  for (let tick = 0; tick < 120; tick += 1) {
    const [c, s] = [Math.cos(tick / 120 * TURN), Math.sin(tick / 120 * TURN)];
    line(context, [[c * 188, s * 188], [c * (tick % 10 ? 196 : 204), s * (tick % 10 ? 196 : 204)]], tick % 10 ? 1.1 : 2);
  }
  for (let turn = 0; turn < 3; turn += 1) {
    const angle = turn * Math.PI / 3 + 0.26;
    context.save();
    context.rotate(angle);
    const band = outline((path) => {
      path.ellipse(0, 0, 178, 56, 0, 0, TURN);
      path.ellipse(0, 0, 168, 47, 0, TURN, 0, true);
    });
    // Only the far side of each ring is in shade.
    context.save();
    context.beginPath();
    context.rect(-200, -80, 400, 80);
    context.clip();
    hatch(context, band, 1.1, 5, 1.1);
    context.restore();
    context.lineWidth = 2;
    context.stroke(band);
    context.restore();
    const at = turn * 2.1 + 0.6;
    const [u, v] = [Math.cos(at) * 173, Math.sin(at) * 51];
    ball(context, u * Math.cos(angle) - v * Math.sin(angle), u * Math.sin(angle) + v * Math.cos(angle), 15);
  }
  for (const [x, y] of [[-15, -13], [16, -15], [2, 18], [-19, 12], [20, 11], [0, -1]] as const) ball(context, x, y, 17);
};

/** An AND gate, or with `curved` an OR gate; `exclusive` adds the second line of an XOR. */
function gate(context: Context, x: number, y: number, curved = false, exclusive = false) {
  const body = outline((path) => {
    path.moveTo(x, y - 36);
    path.lineTo(x + (curved ? 26 : 40), y - 36);
    if (curved) {
      path.quadraticCurveTo(x + 66, y - 32, x + 92, y);
      path.quadraticCurveTo(x + 66, y + 32, x + 26, y + 36);
      path.lineTo(x, y + 36);
      path.quadraticCurveTo(x + 22, y, x, y - 36);
    } else {
      path.arc(x + 40, y, 36, -Math.PI / 2, Math.PI / 2);
      path.lineTo(x, y + 36);
    }
    path.closePath();
  });
  hatch(context, body, -0.8, 6, 1.1);
  context.lineWidth = 3.2;
  context.stroke(body);
  if (exclusive) context.stroke(outline((path) => { path.moveTo(x - 13, y - 36); path.quadraticCurveTo(x + 9, y, x - 13, y + 36); }));
}

/** A full adder: the textbook circuit that adds two bits and a carry. */
const circuit: Engraving = (context) => {
  const wires: readonly (readonly Dot[])[] = [
    [[-290, -118], [-150, -118]], [[-290, -82], [-150, -82]], [[-58, -100], [60, -100]], [[-290, 30], [20, 30], [20, -64], [60, -64]],
    [[152, -82], [290, -82]], [[0, -100], [0, 14], [60, 14]], [[20, 30], [20, 50], [60, 50]],
    [[-236, -118], [-236, 142], [60, 142]], [[-262, -82], [-262, 106], [60, 106]],
    [[136, 32], [164, 32], [164, 62], [196, 62]], [[136, 124], [164, 124], [164, 94], [196, 94]], [[282, 78], [290, 78]],
  ];
  wires.forEach((dots) => line(context, dots, 2.4));
  gate(context, -150, -100, true, true);
  gate(context, 60, -82, true, true);
  gate(context, 60, 32);
  gate(context, 60, 124);
  gate(context, 190, 78, true);
  for (const [x, y] of [[-236, -118], [-262, -82], [0, -100], [20, 30]] as const) context.fill(outline((path) => path.arc(x, y, 6.5, 0, TURN)));
  for (const [x, y] of [[-296, -118], [-296, -82], [-296, 30], [296, -82], [296, 78]] as const) {
    context.lineWidth = 2.4;
    context.stroke(outline((path) => path.arc(x, y, 6.5, 0, TURN)));
  }
};

export const ENGRAVINGS = [openBook, orbits, circuit] as const;
