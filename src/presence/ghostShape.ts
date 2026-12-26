import { AnimationMixer, BufferAttribute, BufferGeometry, DataTexture, FloatType, NearestFilter, RGBAFormat, SkinnedMesh, Vector3 } from 'three';
import type { AnimationClip, Object3D } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { BENCH } from '../universe/chaha';
import { avatarSeatOffset } from '../world/avatar-fit';

/**
 * The visitor's own figure, melted into one smooth shell, with its walk and run recorded in a texture. A graphics card
 * can then draw a crowd of them at once, each at his own point in the step. Row 0 is standing; the walk, the run and sitting follow.
 */
export const WALK_FRAMES = 16;
export const RUN_FRAMES = 14;
const FRAMES = 1 + WALK_FRAMES + RUN_FRAMES + 1;
/** Points closer than this become one. Folds, straps and the shirt over the skin all melt together. */
const MELT = 0.021;
/** A texture this wide works everywhere. */
const MOST_POINTS = 4096;
const SMOOTHING = 2;
/** Clip frames worked out before the page gets a turn. */
const PER_TURN = 3;

type Point = { mesh: SkinnedMesh; index: number };

function melt(meshes: SkinnedMesh[], size: number) {
  const cells = new Map<string, { sum: Vector3; count: number; members: { point: Point; at: Vector3 }[] }>();
  const order = new Map<string, number>();
  const triangles: number[] = [];
  const seen = new Set<string>();
  const at = new Vector3();
  for (const mesh of meshes) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes as Record<string, BufferAttribute>;
    const cellOf = Array.from({ length: position!.count }, (_, index) => {
      at.fromBufferAttribute(position!, index).applyMatrix4(mesh.bindMatrix);
      const slot = [0, 1, 2, 3].reduce((best, next) => skinWeight!.getComponent(index, next) > skinWeight!.getComponent(index, best) ? next : best);
      const bone = mesh.skeleton.bones[skinIndex!.getComponent(index, slot)]!.name;
      // Legs that touch must not grow together.
      const side = /_([lr])$/.exec(bone)?.[1] ?? '';
      const key = `${side}${Math.round(at.x / size)},${Math.round(at.y / size)},${Math.round(at.z / size)}`;
      let cell = cells.get(key);
      if (!cell) {
        cells.set(key, cell = { sum: new Vector3(), count: 0, members: [] });
        order.set(key, order.size);
      }
      cell.sum.add(at);
      cell.count += 1;
      cell.members.push({ point: { mesh, index }, at: at.clone() });
      return order.get(key)!;
    });
    const { index } = mesh.geometry;
    for (let i = 0; index && i < index.count; i += 3) {
      const corners = [cellOf[index.getX(i)]!, cellOf[index.getX(i + 1)]!, cellOf[index.getX(i + 2)]!];
      if (new Set(corners).size < 3) continue;
      const key = [...corners].sort((a, b) => a - b).join();
      if (seen.has(key)) continue;
      seen.add(key);
      triangles.push(...corners);
    }
  }
  const points = [...cells.values()].map(({ sum, count, members }) => {
    const middle = sum.divideScalar(count);
    return members.reduce((best, next) => next.at.distanceToSquared(middle) < best.at.distanceToSquared(middle) ? next : best).point;
  });
  return { points, triangles };
}

/** Where every point is with the bones as they stand now. */
function pose(points: Point[], into: Float32Array) {
  const [at, sum, part] = [new Vector3(), new Vector3(), new Vector3()];
  for (const [i, { mesh, index }] of points.entries()) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes as Record<string, BufferAttribute>;
    const { boneMatrices } = mesh.skeleton;
    at.fromBufferAttribute(position!, index).applyMatrix4(mesh.bindMatrix);
    sum.set(0, 0, 0);
    let total = 0;
    for (let slot = 0; slot < 4; slot += 1) {
      const weight = skinWeight!.getComponent(index, slot);
      if (!weight) continue;
      const m = skinIndex!.getComponent(index, slot) * 16;
      const e = boneMatrices!;
      part.set(
        e[m]! * at.x + e[m + 4]! * at.y + e[m + 8]! * at.z + e[m + 12]!,
        e[m + 1]! * at.x + e[m + 5]! * at.y + e[m + 9]! * at.z + e[m + 13]!,
        e[m + 2]! * at.x + e[m + 6]! * at.y + e[m + 10]! * at.z + e[m + 14]!,
      );
      sum.addScaledVector(part, weight);
      total += weight;
    }
    sum.divideScalar(total || 1).applyMatrix4(mesh.bindMatrixInverse).applyMatrix4(mesh.matrixWorld).toArray(into, i * 3);
  }
}

function smooth(positions: Float32Array, neighbours: number[][]) {
  for (let round = 0; round < SMOOTHING; round += 1) {
    const before = positions.slice();
    for (const [i, near] of neighbours.entries()) {
      if (!near.length) continue;
      for (let axis = 0; axis < 3; axis += 1) {
        const mean = near.reduce((sum, j) => sum + before[j * 3 + axis]!, 0) / near.length;
        positions[i * 3 + axis] = (before[i * 3 + axis]! + mean) / 2;
      }
    }
  }
}

export type GhostShape = Awaited<ReturnType<typeof makeGhostShape>>;

/** Takes turns with the page, so nobody's walk stutters when the first visitor appears. */
export async function makeGhostShape(scene: Object3D, animations: AnimationClip[]) {
  const figure = clone(scene);
  figure.updateMatrixWorld(true);
  const meshes: SkinnedMesh[] = [];
  figure.traverse((node) => { if (node instanceof SkinnedMesh) meshes.push(node); });
  let size = MELT;
  let shell = melt(meshes, size);
  while (shell.points.length > MOST_POINTS) shell = melt(meshes, size *= 1.15);
  const { points, triangles } = shell;
  const neighbours = points.map(() => new Set<number>());
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!];
    neighbours[a]!.add(b).add(c);
    neighbours[b]!.add(a).add(c);
    neighbours[c]!.add(a).add(b);
  }
  const near = neighbours.map((set) => [...set]);

  const mixer = new AnimationMixer(figure);
  const feet = ['foot_l', 'foot_r'].map((name) => figure.getObjectByName(name));
  const [left, right] = [new Vector3(), new Vector3()];
  const show = (clip: AnimationClip, share: number) => {
    mixer.stopAllAction();
    const action = mixer.clipAction(clip).play();
    action.time = share % 1 * clip.duration;
    mixer.update(0);
    figure.updateMatrixWorld(true);
  };
  const work = new BufferGeometry();
  const positions = new Float32Array(points.length * 3);
  work.setAttribute('position', new BufferAttribute(positions, 3));
  work.setIndex(triangles);
  // Two rows for each frame: where the points are, and which way they face.
  const texels = new Float32Array(points.length * FRAMES * 2 * 4);
  let row = 0;
  for (const [name, frames] of [['Idle', 1], ['Walk', WALK_FRAMES], ['Run', RUN_FRAMES], ['SitDownLeft', 1]] as const) {
    const clip = animations.find((one) => one.name === name);
    if (!clip) throw new Error(`The avatar has no ${name} clip.`);
    const isSitting = name === 'SitDownLeft';
    const lift = isSitting ? avatarSeatOffset(1, BENCH.top) : 0;
    // The end of the clip. A whole 1 would wrap round to its beginning.
    let start = isSitting ? 0.999 : 0;
    let furthest = -Infinity;
    // Both gaits begin with the left foot furthest ahead, so one can pass into the other in mid-step.
    for (let i = 0; frames > 1 && i < 24; i += 1) {
      show(clip, i / 24);
      const lead = feet[1]!.getWorldPosition(right).z - feet[0]!.getWorldPosition(left).z;
      if (lead > furthest) [furthest, start] = [lead, i / 24];
    }
    for (let frame = 0; frame < frames; frame += 1) {
      show(clip, start + frame / frames);
      for (const { skeleton } of meshes) skeleton.update();
      pose(points, positions);
      smooth(positions, near);
      work.computeVertexNormals();
      const normals = work.getAttribute('normal');
      for (let i = 0; i < points.length; i += 1) {
        const [here, facing] = [(row * points.length + i) * 4, ((row + 1) * points.length + i) * 4];
        for (let axis = 0; axis < 3; axis += 1) {
          texels[here + axis] = positions[i * 3 + axis]! + (axis === 1 ? lift : 0);
          texels[facing + axis] = normals.getComponent(i, axis);
        }
      }
      row += 2;
      if (row / 2 % PER_TURN === 0) await new Promise((resolve) => { window.setTimeout(resolve); });
    }
  }
  mixer.uncacheRoot(figure);
  work.dispose();
  const motion = new DataTexture(texels, points.length, FRAMES * 2, RGBAFormat, FloatType);
  motion.minFilter = motion.magFilter = NearestFilter;
  motion.needsUpdate = true;
  return { motion, triangles, points: points.length };
}
