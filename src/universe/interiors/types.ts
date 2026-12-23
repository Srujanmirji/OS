import type { ComponentType } from 'react';
import type { Point } from '../../world/room';

/** A solid box: half extents and centre, in room coordinates, turned about Y when it stands at an angle. */
export type Solid = { half: Point; position: Point; turn?: number };

/** Somewhere to stop and read. The prompt appears within `radius` of `position` on the floor. */
export type Exhibit = { title: string; position: Point; radius: number };

/**
 * One building's inside. The origin is the middle of the floor, the way out is
 * centred on the +Z wall, and visitors arrive facing -Z.
 */
export type Interior = {
  /** Width, height and depth between the inner wall faces. */
  size: Point;
  /** Furniture only. The floor, walls and ceiling are solid already. */
  solids: Solid[];
  exhibits: Exhibit[];
  Scene: ComponentType<{ high: boolean; reducedMotion: () => boolean }>;
};
