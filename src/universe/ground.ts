import { Vector3 } from 'three';
import type { Mesh } from 'three';

const CELL = 1;
/** Nobody walks further out than this. */
const EDGE = 42;
/** Slabs and kerbs lie within this much of zero. Anything higher is a planter or a roof. */
const REACH = 0.5;
const EDGE_SLACK = 1e-5;

const cellOf = (metres: number) => Math.floor((metres + EDGE) / CELL);
const keyOf = (column: number, row: number) => column * 1000 + row;

/**
 * Height of the drawn ground at a point. Sorting the triangles into square cells once
 * leaves a handful to test per frame, where a raycast went through all of them.
 */
export function makeHeightAt(meshes: readonly Mesh[]) {
  const cells = new Map<number, number[][]>();
  const corner = new Vector3();
  for (const mesh of meshes) {
    const { index, attributes: { position } } = mesh.geometry;
    if (!index || !position) continue;
    mesh.updateWorldMatrix(true, false);
    for (let at = 0; at < index.count; at += 3) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2].flatMap((next) =>
        corner.fromBufferAttribute(position, index.getX(at + next)).applyMatrix4(mesh.matrixWorld).toArray()) as [number, number, number, number, number, number, number, number, number];
      // Twice the area seen from above. Walls have none and undersides are negative.
      const area = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      if (area < 1e-9 || Math.min(ay, by, cy) > REACH || Math.max(ay, by, cy) < -REACH) continue;
      const triangle = [ax, ay, az, bx, by, bz, cx, cy, cz, area];
      const [left, right] = [Math.max(-EDGE, Math.min(ax, bx, cx)), Math.min(EDGE, Math.max(ax, bx, cx))];
      const [near, far] = [Math.max(-EDGE, Math.min(az, bz, cz)), Math.min(EDGE, Math.max(az, bz, cz))];
      for (let column = cellOf(left); column <= cellOf(right); column += 1) {
        for (let row = cellOf(near); row <= cellOf(far); row += 1) {
          const key = keyOf(column, row);
          const cell = cells.get(key);
          if (cell) cell.push(triangle); else cells.set(key, [triangle]);
        }
      }
    }
  }
  return (x: number, z: number) => {
    let height = -Infinity;
    for (const [ax, ay, az, bx, by, bz, cx, cy, cz, area] of (cells.get(keyOf(cellOf(x), cellOf(z))) ?? []) as [number, number, number, number, number, number, number, number, number, number][]) {
      const a = ((cx - bx) * (bz - z) - (cz - bz) * (bx - x)) / area;
      const b = ((ax - cx) * (cz - z) - (az - cz) * (cx - x)) / area;
      const c = 1 - a - b;
      if (Math.min(a, b, c) < -EDGE_SLACK) continue;
      const y = a * ay + b * by + c * cy;
      if (y <= REACH) height = Math.max(height, y);
    }
    return height < -REACH ? 0 : height;
  };
}
