import { use, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Group } from 'three';
import manifest from '../../art/exports/rooms/studio/manifest.json' with { type: 'json' };
import { RoomShell } from '../universe/interiors/RoomShell';
import { loadRoom, readManifest } from '../universe/interiors/shellFiles';
import { ROOM_MIDDLE } from './room';
import { StudioAsset } from './StudioAsset';
import { StudioGlass } from './StudioGlass';

// Modelled and baked by art/source/blender/rooms-v2/studio.py. Move furniture there, then in room.ts.
const room = readManifest(manifest);

/**
 * What the lit walls and the floor throw back at the visitor: sky, ground and strength. In the room this light is
 * baked, and without it he would pass a bright wall as a silhouette. The room's own materials ignore it.
 */
const BOUNCE = ['#ffdcb8', '#a07a58', 1.5] as const;

/** Longest the first frame may wait for the room. After that the bare walls stand in until it arrives. */
const PATIENCE_MS = 7000;
const arrivals = new Map<boolean, Promise<void>>();

function arrival(high: boolean) {
  const waiting = arrivals.get(high) ?? Promise.race([
    loadRoom(room, high).then(() => undefined, () => undefined),
    new Promise<void>((resolve) => { setTimeout(resolve, PATIENCE_MS); }),
  ]);
  arrivals.set(high, waiting);
  return waiting;
}

/** Holds back the canvas until the studio is there to be seen. A failed or slow download only ends the wait. */
export function StudioArrival({ high }: { high: boolean }) {
  // A later change of quality loads behind the room on screen instead.
  const [first] = useState(high);
  use(arrival(first));
  return null;
}

function Arrived({ high }: { high: boolean }) {
  const [first] = useState(high);
  use(loadRoom(room, first));
  return null;
}

const ignore = () => undefined;

/** The baked room. `greybox` stands in for its furniture until the files come, or for good if they never do. */
export function StudioRoom({ high, greybox, onFailure }: { high: boolean; greybox: ReactNode; onFailure: () => void }) {
  const [failed, setFailed] = useState(false);
  const shell = useRef<Group>(null);
  return (
    <>
      <hemisphereLight args={[...BOUNCE]} />
      <group position={[0, 0, ROOM_MIDDLE]}>
        <group ref={shell}>
          <RoomShell room={room} high={high} onFailure={() => { setFailed(true); onFailure(); }} />
        </group>
        {high && !failed && <StudioAsset fallback={null} onFailure={ignore}><StudioGlass room={room} shell={shell} /></StudioAsset>}
      </group>
      {failed ? greybox : <StudioAsset fallback={greybox} onFailure={ignore}><Arrived high={high} /></StudioAsset>}
    </>
  );
}
