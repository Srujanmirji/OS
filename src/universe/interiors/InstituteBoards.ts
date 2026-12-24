import { portfolio } from '../../content/portfolio';
import { ENGRAVINGS } from './InstituteEngravings';
import { paint, write } from './prints';

/** Oldest first, so reading from left to right moves towards the present. The room has three frames. */
export const entries = portfolio.education.slice(0, 3).reverse();

// The proportions and average colour are SHEET and PAPER in art/source/blender/rooms-v2/institute.py.
const PAGE = { width: 1280, height: 802, left: 56, right: 1224 };
const YEARS = { top: 62, size: 118 };
const AXIS = 688;
/** Two years a label's width apart stand back to back over the stretch between them. */
const LABEL = { size: 56, nudge: 22, clear: 3 };
/** Below this share of its size a line is hard to read from the reading zone, and wraps instead. */
const MIN_FIT = 0.8;
/** Space a short entry keeps above the timeline. */
const SLACK = 40;
const PAPER = '#bdab86';
const INK = { title: '#0f1012', body: '#121313', year: '#17110a', rule: '#7d6c4c' };
/** Printer's inks: oxblood, bottle green and ink blue, one for each stage. */
const INKS = ['#5c231b', '#1d4030', '#1f3853'] as const;
/** Where each board has room for its engraving, clear of the words. */
const PLATES = [{ x: 1046, y: 488, scale: 0.57 }, { x: 1066, y: 214, scale: 0.78 }, { x: 1050, y: 124, scale: 0.58 }] as const;
const PLATE_STRENGTH = 0.72;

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
}

function drawPlate(context: CanvasRenderingContext2D, index: number) {
  const { x, y, scale } = PLATES[index % PLATES.length]!;
  context.save();
  context.globalAlpha = PLATE_STRENGTH;
  context.fillStyle = context.strokeStyle = INKS[index % INKS.length]!;
  context.lineJoin = context.lineCap = 'round';
  context.translate(x, y);
  context.scale(scale, scale);
  ENGRAVINGS[index % ENGRAVINGS.length]!(context);
  context.restore();
}

function drawYears(context: CanvasRenderingContext2D, index: number, period: string | null) {
  context.fillStyle = INKS[index % INKS.length]!;
  if (period) write(context, period, { x: PAGE.left - 4, y: YEARS.top - 20, width: 900, size: YEARS.size, weight: 640, maxLines: 1, expanded: true });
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
    context.fillStyle = INKS[index % INKS.length]!;
    context.fillRect(at(own.from), AXIS - 8, at(own.to) - at(own.from), 16);
  }
  context.font = `700 ${LABEL.size}px Archivo, system-ui, sans-serif`;
  const named = own ? [own.from, own.to] : [];
  // The ends of the scale are named too, unless they would crowd this stage's own years.
  const ends = [first, last].filter((year) => named.every((other) => Math.abs(other - year) >= LABEL.clear));
  const isShort = own && own.to - own.from < LABEL.clear;
  for (const year of new Set([...ends, ...named])) {
    const side = year === first ? 'left' : year === last ? 'right' : isShort ? (year === own.from ? 'right' : 'left') : 'center';
    context.textAlign = side;
    context.fillStyle = named.includes(year) ? INK.title : INK.year;
    context.fillText(String(year), at(year) + (isShort && side !== 'center' && named.includes(year) ? (side === 'right' ? LABEL.nudge : -LABEL.nudge) : 0), AXIS + 67);
  }
  context.textAlign = 'left';
}

/** One education entry as a printed museum sheet: its years, its name and its place in time, beside an engraving. */
export function board(index: number) {
  const { title, period, detail } = entries[index]!;
  return paint(PAGE.width, PAGE.height, (context) => {
    const column = { x: PAGE.left, width: PAGE.right - PAGE.left };
    const body = (scale: number, drop = 0) => {
      context.fillStyle = INK.title;
      const y = write(context, title, { ...column, y: YEARS.top + YEARS.size + drop, size: 141 * scale, weight: 600 }) + 34 * scale;
      context.fillStyle = INK.body;
      if (!detail) return y;
      // One line reads better than two, so a long degree is set a little smaller.
      const size = 88 * scale;
      context.font = `660 ${size}px Archivo, system-ui, sans-serif`;
      const fit = Math.max(MIN_FIT, Math.min(1, (column.width - 2) / context.measureText(detail).width));
      return write(context, detail, { ...column, y, size: size * fit, weight: 660, maxLines: 2 });
    };
    // Long entries repaint smaller until the text clears the timeline along the bottom.
    const lowest = AXIS - 44;
    const sheet = () => {
      drawPaper(context, index);
      drawPlate(context, index);
    };
    let scale = 1;
    sheet();
    let end = body(scale);
    while (end > lowest && scale > 0.4) {
      scale -= 0.04;
      sheet();
      end = body(scale);
    }
    // A short entry stands on the timeline, which leaves the space above it to the engraving.
    if (lowest - end > SLACK) {
      sheet();
      body(scale, lowest - SLACK - end);
    }
    drawYears(context, index, period);
    drawTimeline(context, index);
  });
}
