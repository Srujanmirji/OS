import type { Point } from '../../world/room.ts';

/**
 * Which project hangs where. Blender built four large displays and named them after the first projects shown there,
 * so each is a place with an old name. Keys are those names, in the order a visitor meets them from the door.
 */
export const DISPLAYS = {
  vision3d: 'buy-n-build',
  'trust-analyzer': 'vajra',
  tanvo: 'vision3d',
  'srujan-os': 'srujan-os',
} as const;
export type DisplayName = keyof typeof DISPLAYS;

/** The projects on the four large displays, which are also the ones the tour films. */
export const FEATURED = Object.entries(DISPLAYS).map(([place, slug]) => ({ place: place as DisplayName, slug: slug as string }));

/** A smaller screen: on the back of a large display, or on one side of a stand. It faces `yaw`. */
export type Board = { slug: string; position: Point; yaw: number; width: number; hasHeader: boolean };
/** A frame that stands on the floor with a board on each side. */
export type Stand = { position: Point; yaw: number };

export const STAND = { width: 2.42, height: 2.56, depth: 0.14 };
const STAND_BOARD = { width: 2.22, y: 1.28 };
/** How far a screen on the back of a display stands off, clear of the electronics there. */
const BACK = { width: 2.1, y: 1.36, out: 0.34 };

/** On the open floor to the right, clear of the aisle and of what the tour films, on a phone too. */
export const stands: Stand[] = [
  { position: [4.1, 0, 3.1], yaw: -0.65 },
  { position: [3.6, 0, -5.5], yaw: -1.1 },
];
/** Front first, then back. */
const ON_STANDS = [['auditloop', 'livewall'], ['megha-drishti', 'smart-vision-assist']] as const;
const ON_BACKS: Record<Exclude<DisplayName, 'srujan-os'>, string> = { vision3d: 'aulens', 'trust-analyzer': 'trust-analyzer', tanvo: 'tanvo' };

const ahead = ([x, y, z]: Point, yaw: number, by: number): Point => [x + Math.sin(yaw) * by, y, z + Math.cos(yaw) * by];

export const standBoards: Board[] = stands.flatMap(({ position: [x, , z], yaw }, index) => ON_STANDS[index]!.map((slug, side) => {
  const facing = yaw + side * Math.PI;
  return { slug, position: ahead([x, STAND_BOARD.y, z], facing, STAND.depth / 2 + 0.006), yaw: facing, width: STAND_BOARD.width, hasHeader: true };
}));

/** `panels` are the three large displays that stand in the room, in the order of `DISPLAYS`. */
export const backBoards = (panels: { position: Point; turn?: number }[]): Board[] => Object.entries(ON_BACKS).map(([, slug], index) => {
  const { position: [x, , z], turn = 0 } = panels[index]!;
  const facing = turn + Math.PI;
  return { slug, position: ahead([x, BACK.y, z], facing, BACK.out), yaw: facing, width: BACK.width, hasHeader: false };
});

/** The name strip already on the back of a large display says what hangs there. */
export const backOf = (place: DisplayName): string | undefined => (ON_BACKS as Partial<Record<DisplayName, string>>)[place];
export const standingAt = ({ position, yaw }: Board, by: number): Point => ahead([position[0], 0, position[2]], yaw, by);
