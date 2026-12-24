import { portfolio } from '../../content/portfolio';
import { paint, write } from './prints';

/** Oldest first, so reading from left to right moves towards the present. The room has three frames. */
export const entries = portfolio.education.slice(0, 3).reverse();

// The proportions and average colour are SHEET and PAPER in art/source/blender/rooms-v2/institute.py.
const PAGE = { width: 1024, height: 652, left: 74, right: 950 };
const BAND = { top: 36, height: 150 };
const AXIS = 548;
const PAPER = '#cbbb97';
const INK = { title: '#17191c', body: '#2a2b2b', year: '#3c3324', rule: '#8b7a59', mark: '#a8480a', cream: '#efe2c4' };
/** Bookcloth: oxblood, bottle green and ink blue, one for each stage. */
const CLOTHS = ['#47271f', '#22372d', '#1f2e3e'] as const;

type Draw = (context: CanvasRenderingContext2D) => void;

const line = (context: CanvasRenderingContext2D, dots: readonly (readonly [number, number])[]) => {
  context.beginPath();
  dots.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.stroke();
};

/** Small engravings for the band, about 200 by 110 around the origin. They picture a subject and claim nothing. */
const openBook: Draw = (context) => {
  for (const side of [-1, 1]) {
    for (const [lift, weight] of [[0, 3], [7, 1.6], [13, 1.6]] as const) {
      context.lineWidth = weight;
      context.beginPath();
      context.moveTo(0, 34 + lift);
      context.bezierCurveTo(side * 28, 14 + lift, side * 62, 16 + lift, side * 96, 28 + lift);
      context.stroke();
    }
    context.lineWidth = 3;
    line(context, [[side * 96, 41], [side * 96, -36]]);
    context.beginPath();
    context.moveTo(0, -30);
    context.bezierCurveTo(side * 28, -50, side * 62, -48, side * 96, -36);
    context.stroke();
    context.lineWidth = 1.6;
    for (let row = 0; row < 6; row += 1) {
      context.beginPath();
      context.moveTo(side * 14, -23 + row * 9);
      context.quadraticCurveTo(side * 44, -36 + row * 9, side * (row === 5 ? 58 : 84), -27 + row * 9);
      context.stroke();
    }
  }
  context.lineWidth = 3;
  line(context, [[0, -30], [0, 47]]);
};

const orbits: Draw = (context) => {
  for (let turn = 0; turn < 3; turn += 1) {
    const angle = turn * Math.PI / 3 + 0.26;
    context.lineWidth = 2.6;
    context.beginPath();
    context.ellipse(0, 0, 88, 27, angle, 0, Math.PI * 2);
    context.stroke();
    const at = turn * 2.1 + 0.6;
    const [u, v] = [Math.cos(at) * 88, Math.sin(at) * 27];
    context.beginPath();
    context.arc(u * Math.cos(angle) - v * Math.sin(angle), u * Math.sin(angle) + v * Math.cos(angle), 6, 0, Math.PI * 2);
    context.fill();
  }
  context.beginPath();
  context.arc(0, 0, 10, 0, Math.PI * 2);
  context.fill();
};

const circuit: Draw = (context) => {
  const gate = (x: number, y: number) => {
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, y - 20);
    context.lineTo(x + 20, y - 20);
    context.arc(x + 20, y, 20, -Math.PI / 2, Math.PI / 2);
    context.lineTo(x, y + 20);
    context.closePath();
    context.stroke();
  };
  gate(-46, -30);
  gate(-46, 30);
  gate(32, 0);
  context.lineWidth = 2.2;
  for (const y of [-40, -20, 20, 40]) line(context, [[-96, y], [-46, y]]);
  line(context, [[-6, -30], [12, -30], [12, -9], [32, -9]]);
  line(context, [[-6, 30], [12, 30], [12, 9], [32, 9]]);
  line(context, [[72, 0], [98, 0]]);
  line(context, [[-72, -20], [-72, 20]]);
  for (const [x, y] of [[-72, -20], [-72, 20], [98, 0]] as const) {
    context.beginPath();
    context.arc(x, y, 5, 0, Math.PI * 2);
    context.fill();
  }
};

const ENGRAVINGS = [openBook, orbits, circuit] as const;

/** The first and last year a period names, so that the board can show it to scale. */
function yearsOf(period: string | null) {
  const years = (period?.match(/\d{4}/g) ?? []).map(Number);
  return years.length ? { from: years[0]!, to: years.at(-1)! } : null;
}

/** Rag paper: warm, uneven and a little browner towards its edges. */
function drawPaper(context: CanvasRenderingContext2D, index: number) {
  const { width, height } = PAGE;
  context.fillStyle = PAPER;
  context.fillRect(0, 0, width, height);
  let state = 77 + index;
  const random = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  for (let fleck = 0; fleck < 2600; fleck += 1) {
    context.fillStyle = random() < 0.5 ? 'rgba(84, 62, 30, 0.07)' : 'rgba(255, 246, 220, 0.09)';
    context.fillRect(random() * width, random() * height, 1 + random() * 5, 1 + random() * 1.6);
  }
  const edge = context.createRadialGradient(width / 2, height / 2, height * 0.45, width / 2, height / 2, width * 0.62);
  edge.addColorStop(0, 'rgba(96, 66, 28, 0)');
  edge.addColorStop(1, 'rgba(96, 66, 28, 0.20)');
  context.fillStyle = edge;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = INK.rule;
  context.lineWidth = 3;
  context.strokeRect(24, 24, width - 48, height - 48);
  context.lineWidth = 1.4;
  context.strokeRect(31, 31, width - 62, height - 62);
}

function drawBand(context: CanvasRenderingContext2D, index: number, period: string | null) {
  context.fillStyle = CLOTHS[index % CLOTHS.length]!;
  context.fillRect(36, BAND.top, PAGE.width - 72, BAND.height);
  context.fillStyle = context.strokeStyle = INK.cream;
  context.save();
  context.globalAlpha = 0.8;
  context.lineJoin = context.lineCap = 'round';
  context.translate(PAGE.right - 112, BAND.top + BAND.height / 2);
  ENGRAVINGS[index % ENGRAVINGS.length]!(context);
  context.restore();
  if (period) write(context, period, { x: PAGE.left, y: BAND.top + 34, width: 620, size: 82, weight: 640, maxLines: 1, expanded: true });
}

/** Every entry on one scale of years, with this one's stretch inked in. */
function drawTimeline(context: CanvasRenderingContext2D, index: number) {
  const spans = entries.map(({ period }) => yearsOf(period));
  const years = spans.flatMap((span) => (span ? [span.from, span.to] : []));
  const [first, last] = [Math.min(...years), Math.max(...years)];
  if (!(last > first)) return;
  const at = (year: number) => PAGE.left + (year - first) / (last - first) * (PAGE.right - PAGE.left);
  const own = spans[index];
  context.fillStyle = INK.rule;
  context.fillRect(PAGE.left, AXIS - 1.5, PAGE.right - PAGE.left, 3);
  for (let year = first; year <= last; year += 1) context.fillRect(at(year) - 1, AXIS - (years.includes(year) ? 16 : 8), 2, years.includes(year) ? 32 : 16);
  if (own) {
    context.fillStyle = INK.mark;
    context.fillRect(at(own.from), AXIS - 10, at(own.to) - at(own.from), 20);
  }
  context.font = '680 40px Archivo, system-ui, sans-serif';
  for (const year of new Set(years)) {
    context.textAlign = year === first ? 'left' : year === last ? 'right' : 'center';
    context.fillStyle = own && (year === own.from || year === own.to) ? INK.title : INK.year;
    context.fillText(String(year), at(year), AXIS + 56);
  }
  context.textAlign = 'left';
}

/** One education entry as a printed museum panel: its years on a band of bookcloth, its name, and its place in time. */
export function board(index: number) {
  const { title, period, detail } = entries[index]!;
  return paint(PAGE.width, PAGE.height, (context) => {
    const column = { x: PAGE.left, width: PAGE.right - PAGE.left };
    const body = (scale: number) => {
      context.fillStyle = INK.title;
      const y = write(context, title, { ...column, y: BAND.top + BAND.height + 26, size: 96 * scale, weight: 720 }) + 26 * scale;
      context.fillStyle = INK.body;
      return detail ? write(context, detail, { ...column, y, size: 60 * scale, weight: 560, maxLines: 2 }) : y;
    };
    // Long entries repaint smaller until the text clears the timeline along the bottom.
    let scale = 1.04;
    do {
      scale -= 0.04;
      drawPaper(context, index);
    } while (body(scale) > AXIS - 40 && scale > 0.4);
    drawBand(context, index, period);
    drawTimeline(context, index);
  });
}
