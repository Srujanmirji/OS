import manifest from '../../../art/exports/rooms/institute/manifest.json' with { type: 'json' };
import { portfolio } from '../../content/portfolio';
import { makeSign } from '../sign';
import { paint, usePrints, write } from './prints';
import { RoomShell } from './RoomShell';
import { readManifest } from './shellFiles';
import type { Interior } from './types';

// Modelled and baked by art/source/blender/rooms-v2/institute.py. Move furniture there, not here.
const room = readManifest(manifest);

/** Oldest first, so reading from left to right moves towards the present. The room has three frames. */
const entries = portfolio.education.slice(0, 3).reverse();

const PAGE = { width: 1024, height: 656, margin: 64 };
const TIMELINE = 592;

function panel(index: number) {
  const { title, period, detail } = entries[index]!;
  return paint(PAGE.width, PAGE.height, (context) => {
    const clear = () => {
      context.fillStyle = '#eadfc9';
      context.fillRect(0, 0, PAGE.width, PAGE.height);
    };
    const column = (scale: number) => {
      const line = { x: PAGE.margin, width: PAGE.width - PAGE.margin * 2 };
      let y = 46;
      context.fillStyle = '#643a12';
      if (period) y = write(context, period, { ...line, y, size: 74 * scale, weight: 600, maxLines: 1 }) + 34 * scale;
      context.fillStyle = '#14202e';
      y = write(context, title, { ...line, y, size: 98 * scale, weight: 750 }) + 36 * scale;
      context.fillStyle = '#222a34';
      return detail ? write(context, detail, { ...line, y, size: 66 * scale, weight: 550 }) : y;
    };
    // Long entries repaint smaller until the text clears the timeline along the bottom.
    let scale = 1.05;
    do {
      scale -= 0.05;
      clear();
    } while (column(scale) > 530 && scale > 0.4);
    const at = (stop: number) => PAGE.margin + 16 + (entries.length > 1 ? stop * (PAGE.width - PAGE.margin * 2 - 32) / (entries.length - 1) : 0);
    context.fillStyle = '#b79b78';
    context.fillRect(at(0), TIMELINE - 3, at(entries.length - 1) - at(0), 6);
    entries.forEach((_, stop) => {
      context.beginPath();
      context.arc(at(stop), TIMELINE, stop === index ? 18 : 10, 0, Math.PI * 2);
      context.fillStyle = stop === index ? '#c2540a' : '#8b6d4a';
      context.fill();
    });
  });
}

const makePrints = () => ({
  ...Object.fromEntries(entries.map((_, index) => [`Panel ${index + 1}`, panel(index)])),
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
