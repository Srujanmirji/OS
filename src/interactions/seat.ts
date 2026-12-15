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
