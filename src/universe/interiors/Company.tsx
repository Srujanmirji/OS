import manifest from '../../../art/exports/rooms/company/manifest.json' with { type: 'json' };
import { portfolio } from '../../content/portfolio';
import { makeSign } from '../sign';
import { paint, usePrints, write } from './prints';
import { RoomShell } from './RoomShell';
import { readManifest } from './shellFiles';
import type { Interior } from './types';

// Modelled and baked by art/source/blender/rooms-v2/company.py. Move furniture there, not here.
const room = readManifest(manifest);

type Role = (typeof portfolio.experience)[number];
type Look = { width: number; height: number; ground: string; rule: string; strong: string; accent: string; soft: string };

const SCREEN: Look = { width: 1280, height: 720, ground: '#14151c', rule: '#ff6a00', strong: '#f6e9d2', accent: '#ffb07a', soft: '#d3cabb' };
/** Dark vinyl on a frosted film. The film takes the room's light, so it is painted darker than it looks. */
const FILM: Look = { width: 1280, height: 675, ground: '#c3c8c6', rule: '#c2540a', strong: '#14151c', accent: '#6b2d05', soft: '#23272d' };

/** Where each record hangs, in the order of the portfolio: the wheeled screen, the glass room, the concrete core. */
const BOARDS = [{ name: 'Panel 2', look: SCREEN }, { name: 'Panel 3', look: FILM }, { name: 'Panel 1', look: SCREEN }] as const;

// ponytail: three boards; a fourth role needs one more in company.py.
const records = portfolio.experience.slice(0, BOARDS.length).map((role, index) => ({ role, ...BOARDS[index]! }));

/** "Founder, Tanvo" is a role at a place; anything without a comma is kept whole. */
function splitTitle(title: string): [string, string] {
  const comma = title.lastIndexOf(', ');
  return comma > 0 ? [title.slice(0, comma), title.slice(comma + 2)] : [title, ''];
}

const MARGIN = 84;

function slide({ title, period, detail }: Role, look: Look) {
  const [role, place] = splitTitle(title);
  const floor = look.height - 64;
  return paint(look.width, look.height, (context) => {
    const column = (scale: number) => {
      const line = { x: MARGIN, width: look.width - MARGIN * 2 };
      let y = 104;
      context.fillStyle = look.strong;
      y = write(context, role, { ...line, y, size: 122 * scale, weight: 750, expanded: true, maxLines: 2 }) + 34 * scale;
      if (place) {
        context.fillStyle = look.accent;
        y = write(context, place, { ...line, y, size: 80 * scale, weight: 650, maxLines: 2 }) + 46 * scale;
      }
      context.fillStyle = look.soft;
      if (period) y = write(context, period, { ...line, y, size: 58 * scale, weight: 600, maxLines: 1 }) + 22 * scale;
      return detail ? write(context, detail, { ...line, y, size: 58 * scale, weight: 500 }) : y;
    };
    // Short entries fill the board. Long ones repaint smaller until the last line clears the lower edge.
    let scale = 1.45;
    do {
      scale -= 0.05;
      context.fillStyle = look.ground;
      context.fillRect(0, 0, look.width, look.height);
      context.fillStyle = look.rule;
      context.fillRect(MARGIN, 70, 108, 12);
    } while (column(scale) > floor && scale > 0.4);
  });
}

const makePrints = () => ({
  ...Object.fromEntries(records.map(({ role, name, look }) => [name, slide(role, look)])),
  Exit: makeSign('Way out', 'Back to the plaza'),
});

function Scene({ high }: { high: boolean }) {
  return <RoomShell room={room} high={high} prints={usePrints(makePrints)} />;
}

export const Company: Interior = {
  size: room.size,
  solids: room.solids,
  exhibits: records.map(({ role: { title }, name }) => ({ title: splitTitle(title).filter(Boolean).at(-1) ?? title, ...room.spots[name]! })),
  Scene,
};
