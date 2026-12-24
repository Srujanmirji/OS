import manifest from '../../../art/exports/rooms/institute/manifest.json' with { type: 'json' };
import { makeSign } from '../sign';
import { board, entries } from './InstituteBoards';
import { blackboard, elevation } from './InstituteDrawings';
import { InstituteFooting } from './InstituteFooting';
import { InstitutePanes } from './InstitutePanes';
import { usePrints } from './prints';
import { RoomShell } from './RoomShell';
import { readManifest } from './shellFiles';
import type { Interior } from './types';

// Modelled and baked by art/source/blender/rooms-v2/institute.py. Move furniture there, not here.
const room = readManifest(manifest);

const makePrints = () => ({
  ...Object.fromEntries(entries.map((_, index) => [`Panel ${index + 1}`, board(index)])),
  Blackboard: blackboard(),
  Drawing: elevation(),
  Exit: makeSign('Way out', 'Back to the plaza'),
});

function Scene({ high }: { high: boolean }) {
  return (
    <>
      <RoomShell room={room} high={high} prints={usePrints(makePrints)} />
      <InstitutePanes room={room} high={high} />
      {/* Low already draws a soft shadow of its own under the visitor. */}
      {high && <InstituteFooting />}
    </>
  );
}

export const Institute: Interior = {
  size: room.size,
  solids: room.solids,
  exhibits: entries.map(({ title }, index) => ({ title: title.split(',')[0]!.trim(), ...room.spots[`Panel ${index + 1}`]! })),
  Scene,
};
