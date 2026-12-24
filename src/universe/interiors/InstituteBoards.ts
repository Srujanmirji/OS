import { portfolio } from '../../content/portfolio';
import { ENGRAVINGS } from './InstituteEngravings';
import { paint, write } from './prints';

/** Oldest first, so reading from left to right moves towards the present. The room has three frames. */
export const entries = portfolio.education.slice(0, 3).reverse();

// The proportions and average colour are SHEET and PAPER in art/source/blender/rooms-v2/institute.py.
const PAGE = { width: 1280, height: 802, left: 56, right: 1224 };
const YEARS = { top: 62, size: 118 };
const AXIS = 688;
const LABEL_NUDGE = 10;
/** Below this share of its size a line is hard to read from the reading zone, and wraps instead. */
const MIN_FIT = 0.8;
const PAPER = '#bdab86';
const INK = { title: '#0f1012', body: '#121313', year: '#17110a', rule: '#7d6c4c' };
/** Printer's inks: oxblood, bottle green and ink blue, one for each stage. */
const INKS = ['#5c231b', '#1d4030', '#1f3853'] as const;
/** The engravings are printed first and pale, so that the words can run over them. Each sits where its board has most room. */
const PLATES = [{ x: 902, y: 446, scale: 1.1 }, { x: 948, y: 462, scale: 1 }, { x: 902, y: 322, scale: 1 }] as const;
const PLATE_STRENGTH = 0.46;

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
  context.font = '800 61px Archivo, system-ui, sans-serif';
  const has = (year: number) => years.includes(year);
  for (const year of new Set(years)) {
    // Years two apart are pushed a little away from each other, so that neither has to be set small.
    const nudge = year === first || year === last ? 0 : (Number(has(year - 2)) - Number(has(year + 2))) * LABEL_NUDGE;
    context.textAlign = year === first ? 'left' : year === last ? 'right' : 'center';
    context.fillStyle = own && (year === own.from || year === own.to) ? INK.title : INK.year;
    context.fillText(String(year), at(year) + nudge, AXIS + 69);
  }
  context.textAlign = 'left';
}

/** One education entry as a printed museum sheet: its years, its name and its place in time, over a pale engraving. */
export function board(index: number) {
  const { title, period, detail } = entries[index]!;
  return paint(PAGE.width, PAGE.height, (context) => {
    const column = { x: PAGE.left, width: PAGE.right - PAGE.left };
    const body = (scale: number) => {
      context.fillStyle = INK.title;
      const y = write(context, title, { ...column, y: YEARS.top + YEARS.size, size: 141 * scale, weight: 680 }) + 34 * scale;
      context.fillStyle = INK.body;
      if (!detail) return y;
      // One line reads better than two, so a long degree is set a little smaller.
      const size = 88 * scale;
      context.font = `660 ${size}px Archivo, system-ui, sans-serif`;
      const fit = Math.max(MIN_FIT, Math.min(1, (column.width - 2) / context.measureText(detail).width));
      return write(context, detail, { ...column, y, size: size * fit, weight: 660, maxLines: 2 });
    };
    // Long entries repaint smaller until the text clears the timeline along the bottom.
    let scale = 1.04;
    do {
      scale -= 0.04;
      drawPaper(context, index);
      drawPlate(context, index);
    } while (body(scale) > AXIS - 44 && scale > 0.4);
    drawYears(context, index, period);
    drawTimeline(context, index);
  });
}
