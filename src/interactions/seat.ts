import { anchors, CAPSULE_CENTER } from '../world/room';
import type { Point } from '../world/room';

export function seatWaypoints(position: Point): Point[] {
  const sign = position[0] < 0 ? -1 : 1;
  const [x, , z] = anchors.Seat_Approach;
  return [
    [x * sign, CAPSULE_CENTER + 0.02, Math.max(z, position[2])],
    [x * sign, CAPSULE_CENTER + 0.02, anchors.Seat_Root[2]],
  ];
}

/** Routes to try in order: straight to the aisle, or out to the front of the desk first. */
export function seatRoutes(position: Point): Point[][] {
  const direct = seatWaypoints(position);
  const front: Point = [position[0], CAPSULE_CENTER + 0.02, Math.max(anchors.Seat_Approach[2], position[2])];
  return [direct, [front, ...direct]];
}

export function routeLength(from: Point, route: Point[]): number {
  let [x, , z] = from;
  let length = 0;
  for (const [nextX, , nextZ] of route) {
    length += Math.hypot(nextX - x, nextZ - z);
    x = nextX;
    z = nextZ;
  }
  return length;
}
