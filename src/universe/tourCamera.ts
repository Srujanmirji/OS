import { MathUtils, Vector3 } from 'three';
import type { PerspectiveCamera } from 'three';
import company from '../../art/exports/rooms/company/manifest.json' with { type: 'json' };
import contact from '../../art/exports/rooms/contact/manifest.json' with { type: 'json' };
import institute from '../../art/exports/rooms/institute/manifest.json' with { type: 'json' };
import workshop from '../../art/exports/rooms/workshop/manifest.json' with { type: 'json' };
import type { BuildingId } from './buildings';
import { arrivalPoint, interiors, ROOM_FLOOR } from './interiors';
import { readManifest } from './interiors/shellFiles';
import type { Solid } from './interiors/types';
import type { TourShot, TourStop } from './tour';

const prints = Object.fromEntries(Object.entries({ company, contact, institute, workshop })
  .map(([id, manifest]) => [id, readManifest(manifest).prints])) as Record<BuildingId, ReturnType<typeof readManifest>['prints']>;

type View = { from: Vector3; at: Vector3 };
type Shot = { start: View; end: View; fov: number };

const FOV = 46;
/** A wall stops the camera backing off, so tall screens widen the lens instead. */
const PORTRAIT_FOV = 68;
const MARGIN = 1.1;
/** The bar covers the top of the picture and the words its foot. The boards sit this far above the middle, and fill this much, as shares of half its height. */
const RAISE = 0.24;
const CLEAR_BAND = 0.62;
const PUSH_IN = 1.14;
/** The camera holds still for the last part of a shot, so there is time to read. */
const SETTLED_AT = 0.8;
/** He stands behind the camera, and must never be filmed from inside. */
const CLEAR_OF_HIM = 0.75;
const CLEAR_OF_WALL = 0.45;
const CLEAR_OF_THINGS = 0.4;
/** What a board hangs on is no obstacle to seeing it. */
const OWN_STAND = 0.6;

/** How far something can be seen straight ahead of (x, y, z) before furniture or another display stands in the way. */
function clearAhead(solids: Solid[], x: number, y: number, z: number, sin: number, cos: number) {
  let clear = Infinity;
  for (const { half, position, turn = 0 } of solids) {
    if (Math.abs(y - position[1]) > half[1] + CLEAR_OF_THINGS / 2) continue;
    // Into the box's own frame, where its sides line up with the axes.
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [dx, dz] = [x - position[0], z - position[2]];
    const from = [dx * c - dz * s, dx * s + dz * c];
    const way = [sin * c - cos * s, sin * s + cos * c];
    let [enter, leave] = [-Infinity, Infinity];
    [half[0] + CLEAR_OF_THINGS, half[2]].forEach((reach, axis) => {
      const [at, step] = [from[axis]!, way[axis]!];
      if (Math.abs(step) < 1e-6) {
        if (Math.abs(at) > reach) enter = Infinity;
        return;
      }
      const [a, b] = [(-reach - at) / step, (reach - at) / step];
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    });
    if (enter < leave && enter > OWN_STAND) clear = Math.min(clear, enter - CLEAR_OF_THINGS);
  }
  return clear;
}

function filmBoards(room: BuildingId, names: string[], aspect: number): Shot {
  const portrait = aspect < 0.8;
  const fov = portrait ? PORTRAIT_FOV : FOV;
  const tan = Math.tan(MathUtils.degToRad(fov / 2));
  const boards = names.flatMap((name) => prints[room][name] ?? []);
  const [width] = interiors[room].size;
  const [, , standing] = arrivalPoint(interiors[room]);

  /** Straight in front of a group of boards that hang in one plane, as far off as they need or the room allows. */
  const face = (group: typeof boards) => {
    const { yaw, position: [ox, , oz] } = group[0]!;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const across = group.flatMap((board) => {
      const u = (board.position[0] - ox) * cos - (board.position[2] - oz) * sin;
      return [u - board.width / 2, u + board.width / 2];
    });
    const up = group.flatMap((board) => [board.position[1] - board.height / 2, board.position[1] + board.height / 2]);
    const [left, right, low, high] = [Math.min(...across), Math.max(...across), Math.min(...up), Math.max(...up)];
    const [middle, y] = [(left + right) / 2, (low + high) / 2];
    const [x, z] = [ox + middle * cos, oz - middle * sin];
    const wanted = Math.max((right - left) / 2 / (tan * aspect), (high - low) / 2 / (tan * CLEAR_BAND)) * MARGIN;
    const space = Math.max(1, Math.min((standing - CLEAR_OF_HIM - z) / cos, clearAhead(interiors[room].solids, x, y, z, sin, cos)));
    const stand = (away: number): View => {
      const distance = Math.min(away, space);
      const height = ROOM_FLOOR + Math.max(0.9, y - RAISE * tan * distance);
      return {
        from: new Vector3(MathUtils.clamp(x + sin * distance, CLEAR_OF_WALL - width / 2, width / 2 - CLEAR_OF_WALL), height, z + cos * distance),
        at: new Vector3(x, height, z),
      };
    };
    return { x, wanted, fits: wanted <= space, stand };
  };

  const together = face(boards);
  if (together.fits || !portrait) return { start: together.stand(together.wanted * PUSH_IN), end: together.stand(together.wanted), fov };
  // Too wide for a phone: pass along the boards that do fit, one after another.
  const each = boards.map((board) => face([board])).sort((a, b) => a.x - b.x);
  const fitting = each.filter(({ fits }) => fits);
  const row = fitting.length ? fitting : each;
  const [first, last] = [row[0]!, row.at(-1)!];
  const push = first === last ? PUSH_IN : 1;
  return { start: first.stand(first.wanted * push), end: last.stand(last.wanted), fov };
}

/** Down over the wet stone to just behind him. He stands right of the words, or in the middle of a tall screen. */
function filmPlaza(aspect: number): Shot {
  const aside = aspect < 0.8 ? 0 : 2.4;
  return {
    start: { from: new Vector3(-aside * 2.2, 6.4, 14.5), at: new Vector3(-aside / 2, 4.6, -14) },
    end: { from: new Vector3(-aside, 2.6, 10.8), at: new Vector3(-aside / 2, 3, -14) },
    fov: 50,
  };
}

const film = (stop: TourStop, aspect: number) => stop.room ? filmBoards(stop.room, stop.boards, aspect) : filmPlaza(aspect);

export function makeTourCamera() {
  let planned: { stop: TourStop; aspect: number; shot: Shot } | null = null;
  const at = new Vector3();
  return {
    /** Without motion the finished picture stands still. */
    step(camera: PerspectiveCamera, { stop, at: seconds }: TourShot, reduced: boolean) {
      const { aspect } = camera;
      if (planned?.stop !== stop || planned.aspect !== aspect) planned = { stop, aspect, shot: film(stop, aspect) };
      const { start, end, fov } = planned.shot;
      const amount = reduced ? 1 : MathUtils.smootherstep(seconds, 0, stop.seconds * SETTLED_AT);
      camera.position.lerpVectors(start.from, end.from, amount);
      camera.lookAt(at.lerpVectors(start.at, end.at, amount));
      if (camera.fov === fov) return;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
  };
}
