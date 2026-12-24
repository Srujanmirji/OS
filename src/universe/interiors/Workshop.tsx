import manifest from '../../../art/exports/rooms/workshop/manifest.json' with { type: 'json' };
import { use } from 'react';
import { ImageLoader, SRGBColorSpace, Texture } from 'three';
import { portfolio } from '../../content/portfolio';
import { smallImage } from '../../content/schema';
import type { ProjectImage } from '../../content/schema';
import { StudioAsset } from '../../world/StudioAsset';
import { makeSign } from '../sign';
import { paint, usePrints } from './prints';
import { RoomShell } from './RoomShell';
import { loadRoom, readManifest } from './shellFiles';
import type { Exhibit, Interior } from './types';
import { WorkshopMachines } from './WorkshopMachines';
import { WorkshopReflection } from './WorkshopReflection';
import { WorkshopScreens } from './WorkshopScreens';
import { WorkshopVisitor } from './WorkshopVisitor';

// Modelled and baked by art/source/blender/rooms-v2/workshop.py. Move furniture there, not here.
const room = readManifest(manifest);
/** WorkshopVisitor brings the four lights, because they follow the visitor. */
const shell = { ...room, lights: [] };

type Project = (typeof portfolio.projects)[number];
const INK = { plate: '#14151c', cream: '#f6e9d2', lamp: '#ffb35c', orange: '#ff6a00' };
const FONT = 'Archivo, system-ui, sans-serif';

/** In the order a visitor meets them, walking from the door to the model of the plaza. */
const PROJECTS = ['vision3d', 'trust-analyzer', 'tanvo', 'srujan-os']
  .flatMap((slug) => portfolio.projects.filter((project) => project.slug === slug).slice(0, 1));

// ---- night plates ----

/** Plates are painted at one scale, so their margins match: pixels and margin are per metre and in metres. */
const SIGN = { margin: 0.075, leading: 1.18, pixels: 512, rule: 0.03, gap: 16 };
type Row = { text: string; size: number; weight: number; stretch: CanvasFontStretch; color: string };
type Cell = { x: number; width: number; rows: Row[] };

const nameRow = ({ title }: Project): Row => ({ text: title, size: 112, weight: 800, stretch: 'expanded', color: INK.cream });
const aboutRows = ({ summary, stack }: Project): Row[] => [
  { text: summary, size: 50, weight: 500, stretch: 'normal', color: INK.cream },
  { text: stack.join('  ·  '), size: 44, weight: 600, stretch: 'normal', color: INK.lamp },
];

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  return text.split(/\s+/).reduce<string[]>((lines, word) => {
    const joined = `${lines.at(-1)} ${word}`;
    return lines.length && context.measureText(joined).width <= width ? [...lines.slice(0, -1), joined] : [...lines, word];
  }, []);
}

/** Writes one cell of a plate, shrinking everything in it together until the copy fits both ways. */
function writeCell(context: CanvasRenderingContext2D, { x, width, rows }: Cell, height: number) {
  const margin = SIGN.margin * SIGN.pixels;
  const free = height - SIGN.rule * SIGN.pixels;
  const reach = width - margin * 2;
  const layout = (scale: number) => rows.map((row) => {
    const size = row.size * scale;
    const font = `${row.weight} ${size}px ${FONT}`;
    context.fontStretch = row.stretch;
    context.font = font;
    const lines = wrap(context, row.text, reach);
    return { ...row, font, lines, step: size * SIGN.leading, tall: lines.length * size * SIGN.leading + SIGN.gap * scale, fits: lines.every((line) => context.measureText(line).width <= reach) };
  });
  // The gap after the last row and the leading under its last line are not part of the block.
  const tall = (placed: ReturnType<typeof layout>, scale: number) => placed.reduce((sum, row) => sum + row.tall, 0) - (SIGN.gap + placed.at(-1)!.size * (SIGN.leading - 1)) * scale;
  let scale = 1.9;
  let placed = layout(scale);
  while (scale > 0.2 && (tall(placed, scale) > free - margin * 1.6 || placed.some(({ fits }) => !fits))) placed = layout(scale -= 0.04);
  context.textBaseline = 'top';
  placed.reduce((y, row) => {
    context.fontStretch = row.stretch;
    context.font = row.font;
    context.fillStyle = row.color;
    row.lines.forEach((line, index) => context.fillText(line, x + margin, y + index * row.step));
    return y + row.tall;
  }, (free - tall(placed, scale)) / 2);
}

function plate(name: string, cells: (width: number) => Cell[]) {
  const board = room.prints[name]!;
  const [width, height, rule] = [board.width, board.height, SIGN.rule].map((metres) => Math.round(metres * SIGN.pixels)) as [number, number, number];
  return paint(width, height, (context) => {
    context.fillStyle = INK.plate;
    context.fillRect(0, 0, width, height);
    context.fillStyle = INK.orange;
    context.fillRect(0, height - rule, width, rule);
    cells(width).forEach((cell) => writeCell(context, cell, height));
  });
}

/** The project's name stands at the end nearest the aisle, where a tall phone view still shows it. */
const NAME_SHARE = 0.286;
function header(project: Project, name: string) {
  const { anchors, prints } = room;
  if (prints[name]!.height > 1) return plate(name, (width) => [{ x: 0, width, rows: [nameRow(project), ...aboutRows(project)] }]);
  const nameFirst = anchors[`${project.slug} display`]!.position[0] < prints[name]!.position[0];
  return plate(name, (width) => {
    const share = width * NAME_SHARE;
    return [
      { x: nameFirst ? 0 : width - share, width: share, rows: [nameRow(project)] },
      { x: nameFirst ? share : 0, width: width - share, rows: aboutRows(project) },
    ];
  });
}

// ---- screens ----

/** A real screenshot. Until it arrives, or if it never does, the screen is dark glass under its named header. */
function screen(source: string) {
  const texture = new Texture();
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  new ImageLoader().loadAsync(source).then(async (image) => {
    // Decoding first keeps the upload from stalling a frame.
    await image.decode();
    texture.image = image;
    texture.needsUpdate = true;
  }).catch((error: unknown) => console.warn(`The Workshop screen ${source} could not load.`, error));
  return texture;
}

/** A project's cover, its phone picture and the next wide one, for whichever of them it has. */
function shots({ slug, image, gallery }: Project, high: boolean) {
  const isPhone = ({ width, height }: ProjectImage) => height > width;
  const places: [name: string, picture: ProjectImage | null | undefined, sharp: boolean][] = [
    [`${slug} cover`, image, high], [`${slug} phone`, gallery.find(isPhone), high], [`${slug} bench`, gallery.find((item) => !isPhone(item)), false],
  ];
  return places.flatMap(([name, picture, sharp]) => (picture && room.prints[name] ? [[name, screen((sharp ? null : smallImage(picture)) ?? picture.src)] as const] : []));
}

const makePrints = (high: boolean) => () => {
  const boards: Record<string, Texture> = { Exit: makeSign('Way out', 'Back to the plaza') };
  for (const project of PROJECTS) {
    boards[`${project.slug} header`] = header(project, `${project.slug} header`);
    const back = `${project.slug} back`;
    if (room.prints[back]) boards[back] = plate(back, (width) => [{ x: 0, width, rows: [nameRow(project)] }]);
    Object.assign(boards, Object.fromEntries(shots(project, high)));
  }
  // A board without a project stays an empty plate, never a white one.
  for (const name of Object.keys(room.prints)) boards[name] ??= plate(name, () => []);
  return boards;
};
const makeSharp = makePrints(true), makeSmall = makePrints(false);

/** What stands in the finished room and nowhere else: it waits for the room, and stays away if the room fails. */
function Extras({ high, prints, reducedMotion }: { high: boolean; prints: Record<string, Texture>; reducedMotion: () => boolean }) {
  const files = use(loadRoom(room, high));
  return (
    <>
      <WorkshopMachines anchors={room.anchors} high={high} reducedMotion={reducedMotion} />
      <WorkshopScreens room={room} />
      {high && <WorkshopReflection room={room} files={files} prints={prints} />}
    </>
  );
}

function Scene({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  const prints = usePrints(high ? makeSharp : makeSmall);
  return (
    <>
      <RoomShell room={shell} high={high} prints={prints} />
      <WorkshopVisitor high={high} size={room.size} />
      <StudioAsset fallback={null} onFailure={() => undefined}>
        <Extras high={high} prints={prints} reducedMotion={reducedMotion} />
      </StudioAsset>
    </>
  );
}

/** From the display's own face out to the aisle, so walking right up to a screen never loses it. */
function stops({ slug, title }: Project): Exhibit[] {
  return ['aisle', 'near', 'far'].flatMap((stop) => {
    const spot = room.spots[`${slug} ${stop}`];
    // In the aisle, where two displays compete, the one in view wins.
    return spot ? [{ title, position: spot.position, radius: spot.radius, ...(stop === 'aisle' && { display: room.anchors[`${slug} display`]!.position }) }] : [];
  });
}

export const Workshop: Interior = { size: room.size, solids: room.solids, exhibits: PROJECTS.flatMap(stops), Scene };
