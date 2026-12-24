export type Point = [number, number, number];

export const MONITOR_SIZE = { width: 0.866, height: 0.368 };

/** The baked room is centred this far behind the origin: its lounge lies beyond the walkable floor. */
export const ROOM_MIDDLE = 1.5;

export const anchors = {
  Spawn_Player: [0, 0, 2],
  PC_Interact: [0.62, 1.05, -1.55],
  Seat_Approach: [0.64, 0, 0.12],
  Seat_Root: [0, 0.46, -0.66],
  Seat_Exit: [0.64, 0, -0.66],
  Monitor_Surface: [0, 1.11, -1.53],
  Camera_Desktop: [0, 1.11, -0.8],
  Power_Button: [0.68, 0.95, -1.25],
} satisfies Record<string, Point>;

type Block = { name: string; position: Point; size: Point; material?: 'wall' | 'floor' | 'wood' | 'equipment'; collision?: boolean; reviewProp?: boolean };

export const blocks: Block[] = [
  { name: 'Floor', position: [0, -0.1, 0], size: [6, 0.2, 5], material: 'floor', collision: true },
  { name: 'Rear wall', position: [0, 1.5, -2.57], size: [6, 3, 0.14], material: 'wall', collision: true },
  { name: 'Left wall', position: [-3.07, 1.5, 0], size: [0.14, 3, 5], material: 'wall', collision: true },
  { name: 'Right wall', position: [3.07, 1.5, 0], size: [0.14, 3, 5], material: 'wall', collision: true },
  { name: 'Front boundary', position: [0, 1.5, 2.57], size: [6, 3, 0.14], collision: true },
  { name: 'Desktop', position: [0, 0.72, -1.6], size: [1.6, 0.08, 0.75], material: 'wood', reviewProp: true },
  { name: 'Desk collision', position: [0, 0.375, -1.6], size: [1.6, 0.75, 0.75], collision: true },
  { name: 'Left desk leg', position: [-0.68, 0.34, -1.6], size: [0.08, 0.68, 0.62], material: 'equipment', reviewProp: true },
  { name: 'Right desk leg', position: [0.68, 0.34, -1.6], size: [0.08, 0.68, 0.62], material: 'equipment', reviewProp: true },
  { name: 'Chair seat', position: [0, 0.43, -0.66], size: [0.48, 0.09, 0.46], material: 'equipment' },
  { name: 'Chair back', position: [0, 0.69, -0.43], size: [0.46, 0.45, 0.08], material: 'equipment' },
  { name: 'Chair base', position: [0, 0.19, -0.66], size: [0.3, 0.38, 0.32], material: 'equipment' },
  { name: 'Chair collision', position: [0, 0.45, -0.66], size: [0.48, 0.9, 0.55], collision: true },
  { name: 'Monitor bezel', position: [0, 1.11, -1.56], size: [0.90, 0.392, 0.05], material: 'equipment', reviewProp: true },
  { name: 'Monitor stand', position: [0, 0.84, -1.57], size: [0.08, 0.17, 0.08], material: 'equipment', reviewProp: true },
  { name: 'PC case', position: [0.61, 0.99, -1.48], size: [0.29, 0.46, 0.46], material: 'equipment', reviewProp: true },
  { name: 'Keyboard', position: [-0.08, 0.775, -1.37], size: [0.36, 0.028, 0.11], material: 'equipment', reviewProp: true },
  { name: 'Low cabinet', position: [-2.22, 0.35, -2.28], size: [1.4, 0.7, 0.44], material: 'wood', collision: true },
  { name: 'Bookcase block', position: [2.22, 1.16, -2.34], size: [1.4, 2.32, 0.32], material: 'wood', collision: true },
  { name: 'Low chest', position: [-2.81, 0.23, -0.12], size: [0.38, 0.46, 1.5], material: 'wood', collision: true },
  { name: 'Guitar', position: [-2.66, 0.5, -1.48], size: [0.5, 1, 0.5], material: 'wood', collision: true },
  { name: 'Plant', position: [2.66, 0.81, -1.78], size: [0.36, 1.62, 0.36], material: 'equipment', collision: true },
];

export const colliders = blocks.filter(({ collision }) => collision);
export const STEP = 1 / 60;
export const CAPSULE_RADIUS = 0.25;
export const CAPSULE_HALF_SEGMENT = 0.60;
export const CAPSULE_CENTER = CAPSULE_RADIUS + CAPSULE_HALF_SEGMENT;
