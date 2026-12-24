import manifest from '../../../art/exports/rooms/institute/manifest.json' with { type: 'json' };
import { portfolio } from '../../content/portfolio';
import { makeSign } from '../sign';
import { blackboard, drawMount, elevation } from './InstituteDrawings';
import { paint, usePrints, write } from './prints';
import { RoomShell } from './RoomShell';
import { readManifest } from './shellFiles';
import type { Interior } from './types';

// Modelled and baked by art/source/blender/rooms-v2/institute.py. Move furniture there, not here.
const room = readManifest(manifest);

/** Oldest first, so reading from left to right moves towards the present. The room has three frames. */
const entries = portfolio.education.slice(0, 3).reverse();

const PAGE = { width: 1024, height: 676, left: 86, right: 938 };
const INK = { page: '#e6dbc3', title: '#1a222c', body: '#2d3339', date: '#4f2407', year: '#3f3729', rule: '#a89675', mark: '#b34e08' };
const AXIS = 560;

/** The first and last year a period names, so that the board can show it to scale. */
function yearsOf(period: string | null) {
  const years = (period?.match(/\d{4}/g) ?? []).map(Number);
  return years.length ? { from: years[0]!, to: years.at(-1)! } : null;
}

/** Every entry on one scale of years, with this one's stretch inked in. */
function drawTimeline(context: CanvasRenderingContext2D, index: number) {
  const spans = entries.map(({ period }) => yearsOf(period));
  const years = spans.flatMap((span) => (span ? [span.from, span.to] : []));
  const [first, last] = [Math.min(...years), Math.max(...years)];
  if (!(last > first)) return;
  const at = (year: number) => PAGE.left + (year - first) / (last - first) * (PAGE.right - PAGE.left);
  context.fillStyle = INK.rule;
  context.fillRect(PAGE.left, AXIS - 1.5, PAGE.right - PAGE.left, 3);
  for (let year = first; year <= last; year += 1) context.fillRect(at(year) - 1, AXIS - 7, 2, 14);
  const own = spans[index];
  if (own) {
    context.fillStyle = INK.mark;
    context.fillRect(at(own.from), AXIS - 7, at(own.to) - at(own.from), 14);
  }
  context.font = '620 34px Archivo, system-ui, sans-serif';
  for (const year of new Set(years)) {
    context.textAlign = year === first ? 'left' : year === last ? 'right' : 'center';
    context.fillStyle = own && (year === own.from || year === own.to) ? INK.date : INK.year;
    context.fillText(String(year), at(year), AXIS + 52);
  }
  context.textAlign = 'left';
}

function panel(index: number) {
  const { title, period, detail } = entries[index]!;
  return paint(PAGE.width, PAGE.height, (context) => {
    const line = { x: PAGE.left, width: PAGE.right - PAGE.left };
    const column = (scale: number) => {
      let y = 52;
      context.fillStyle = INK.date;
      if (period) y = write(context, period, { ...line, y, size: 62 * scale, weight: 640, maxLines: 1, expanded: true }) + 30 * scale;
      context.fillStyle = INK.title;
      y = write(context, title, { ...line, y, size: 96 * scale, weight: 720 }) + 30 * scale;
      context.fillStyle = INK.body;
      return detail ? write(context, detail, { ...line, y, size: 66 * scale, weight: 540 }) : y;
    };
    // Long entries repaint smaller until the text clears the timeline along the bottom.
    let scale = 1.05;
    do {
      scale -= 0.05;
      drawMount(context, PAGE.width, PAGE.height, INK.page);
    } while (column(scale) > AXIS - 34 && scale > 0.4);
    drawTimeline(context, index);
  });
}

const makePrints = () => ({
  ...Object.fromEntries(entries.map((_, index) => [`Panel ${index + 1}`, panel(index)])),
  Blackboard: blackboard(),
  Drawing: elevation(),
  Exit: makeSign('Way out', 'Back to the plaza'),
});

function Scene({ high }: { high: boolean }) {
  return <RoomShell room={room} high={high} prints={usePrints(makePrints)} />;
}

export const Institute: Interior = {
  size: room.size,
  solids: room.solids,
  exhibits: entries.map(({ title }, index) => ({ title: title.split(',')[0]!.trim(), ...room.spots[`Panel ${index + 1}`]! })),
  Scene,
};
