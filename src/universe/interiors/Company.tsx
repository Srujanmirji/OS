import manifest from '../../../art/exports/rooms/company/manifest.json' with { type: 'json' };
import { useDeferredValue } from 'react';
import { portfolio } from '../../content/portfolio';
import { StudioAsset } from '../../world/StudioAsset';
import { makeSign } from '../sign';
import { CompanyFooting } from './CompanyFooting';
import { CompanyReflections } from './CompanyReflections';
import { paint, usePrints, write } from './prints';
import { RoomShell } from './RoomShell';
import { readManifest } from './shellFiles';
import type { Interior } from './types';

// Modelled and baked by art/source/blender/rooms-v2/company.py. Move furniture there, not here.
const room = readManifest(manifest);

type Role = (typeof portfolio.experience)[number];
type Look = {
  width: number; height: number; clear: number; small: number; rule: string; strong: string; accent: string; soft: string;
  ground: (context: CanvasRenderingContext2D, width: number, height: number) => void;
};

const fill = (color: string): Look['ground'] => (context, width, height) => {
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);
};

const SCREEN: Look = { width: 1280, height: 720, clear: 64, small: 1, ground: fill('#14151c'), rule: '#ff6a00', strong: '#f6e9d2', accent: '#ffb07a', soft: '#d3cabb' };
/** Cream vinyl on smoked film. What the film lets through, `CompanyReflections` shows: it draws this board as glass. */
function smoked(context: CanvasRenderingContext2D, width: number, height: number) {
  // The film ends in cut stripes, which let more and more of the glass through.
  const stripes = 9;
  const pitch = 13;
  const solid = height - stripes * pitch;
  context.clearRect(0, 0, width, height);
  context.fillStyle = 'rgba(17, 19, 25, .96)';
  context.fillRect(0, 0, width, solid);
  for (let i = 0; i < stripes; i += 1) context.fillRect(0, solid + i * pitch + 3 + i * 0.4, width, pitch - 3 - i);
}
const FILM: Look = { ...SCREEN, height: 675, clear: 140, ground: smoked, strong: '#fff6e4', accent: '#ffb983', soft: '#e6dfd1' };

/** It stands low, so its last line stays clear of the reader's head. */
const WHEELED: Look = { ...SCREEN, clear: 140, small: 1.36 };

/** Where each record hangs, in the order of the portfolio: the wheeled screen, the glass room, the concrete core. */
const BOARDS = [{ name: 'Panel 2', look: WHEELED }, { name: 'Panel 3', look: FILM }, { name: 'Panel 1', look: SCREEN }] as const;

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
  const floor = look.height - look.clear;
  return paint(look.width, look.height, (context) => {
    const column = (scale: number) => {
      const line = { x: MARGIN, width: look.width - MARGIN * 2 };
      let y = 104;
      context.fillStyle = look.strong;
      y = write(context, role, { ...line, y, size: 122 * scale, weight: 750, expanded: true, maxLines: 2 }) + 34 * scale;
      if (place) {
        context.fillStyle = look.accent;
        y = write(context, place, { ...line, y, size: 80 * scale * look.small, weight: 650, maxLines: 2 }) + 46 * scale;
      }
      context.fillStyle = look.soft;
      if (period) y = write(context, period, { ...line, y, size: 58 * scale * look.small, weight: 600, maxLines: 1 }) + 22 * scale;
      return detail ? write(context, detail, { ...line, y, size: 58 * scale * look.small, weight: 500 }) : y;
    };
    // Short entries fill the board. Long ones repaint smaller until the last line clears the lower edge.
    let scale = 1.45;
    do {
      scale -= 0.05;
      look.ground(context, look.width, look.height);
      context.fillStyle = look.rule;
      context.fillRect(MARGIN, 70, 108, 12);
    } while (column(scale) > floor && scale > 0.4);
  });
}

const makePrints = () => ({
  ...Object.fromEntries(records.map(({ role, name, look }) => [name, slide(role, look)])),
  Exit: makeSign('Way out', 'Back to the plaza'),
});

const ignore = () => undefined;
const [keyX, , keyZ] = room.lights.find(({ key }) => key)!.position;
const KEY = [keyX, keyZ] as const;

function Scene({ high }: { high: boolean }) {
  return (
    <>
      <RoomShell room={room} high={high} prints={usePrints(makePrints)} />
      <CompanyFooting body={high} lamp={KEY} />
      <StudioAsset fallback={null} onFailure={ignore}>
        <CompanyReflections room={room} high={useDeferredValue(high)} />
      </StudioAsset>
    </>
  );
}

export const Company: Interior = {
  size: room.size,
  solids: room.solids,
  exhibits: records.map(({ role: { title }, name }) => ({ title: splitTitle(title).filter(Boolean).at(-1) ?? title, ...room.spots[name]! })),
  Scene,
};
