import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MathUtils } from 'three';
import { useAvatarScene } from '../world/AnimatedAvatar';
import type { Crowd } from './crowd';
import { makeGhosts, makeTrails, MOST_GHOSTS, TRAIL_POINTS } from './ghostModel';
import { makeGhostShape } from './ghostShape';
import type { GhostShape } from './ghostShape';
import { isSeated, whereAt } from './track';
import type { PlaceName } from './track';

type Ghost = {
  x: number; y: number; z: number; yaw: number;
  /** How far through his step he is, from 0 to 1, how he goes (-1 sits, 0 stands, 1 walks, 2 runs), and how clear he is. */
  step: number; gait: number; shown: number; aura: number;
  /** Where he walked, the newest last, and when. */
  trail: { x: number; y: number; z: number; at: number }[];
};

const [WALK, RUN] = [1.36, 2.28];
const TRAIL_LASTS = 2600;
const TRAIL_GAP = 0.2;
const TRAIL_WIDTH = 0.13;
/** Clear of the paving's own depth. */
const ABOVE = 0.035;
/** Further than this in one frame is a cut and not a step. */
const LEAP = 1.5;

type Props = { crowd: Crowd; place: PlaceName; groundAt: (x: number, z: number) => number; reducedMotion: () => boolean };

/** Nothing is made for a visitor who is alone. The first other one brings the shape, which then stays. */
export function Ghosts({ others, ...props }: Props & { others: number }) {
  const [isNeeded, setNeeded] = useState(false);
  if (others > 0 && !isNeeded) setNeeded(true);
  return isNeeded && <Shaped {...props} />;
}

function Shaped(props: Props) {
  const { scene, animations } = useAvatarScene();
  const [shape, setShape] = useState<GhostShape | null>(null);
  useEffect(() => {
    let isOver = false;
    // Without a shape the visitors are still counted, only not seen.
    makeGhostShape(scene, animations).then((made) => { if (isOver) made.motion.dispose(); else setShape(made); }, () => undefined);
    return () => { isOver = true; };
  }, [scene, animations]);
  return shape && <Figures {...props} shape={shape} />;
}

/** The other visitors in the place he is in, as figures of light. Three draws, however many there are. */
function Figures({ crowd, place, groundAt, reducedMotion, shape }: Props & { shape: GhostShape }) {
  const figures = useMemo(() => makeGhosts(shape), [shape]);
  const trails = useMemo(makeTrails, []);
  useEffect(() => () => {
    figures.dispose();
    trails.dispose();
  }, [figures, trails]);
  const ghosts = useRef(new Map<number, Ghost>());
  // Everyone he saw is somewhere else once he has moved to another place.
  useEffect(() => { ghosts.current.clear(); }, [place]);

  useFrame(({ camera }, delta) => {
    const now = performance.now();
    const dt = Math.min(delta, 0.1);
    const reduced = reducedMotion();
    const all = ghosts.current;
    for (const id of crowd.people.keys()) {
      if (!all.has(id)) all.set(id, { x: Infinity, y: 0, z: 0, yaw: 0, step: 0, gait: 0, shown: 0, aura: 0, trail: [] });
    }
    let count = 0;
    let ribbons = 0;
    for (const [id, ghost] of all) {
      const track = crowd.people.get(id);
      const seen = track && whereAt(track, now);
      const isHere = seen?.place === place;
      if (isHere) {
        const moved = Math.hypot(seen.x - ghost.x, seen.z - ghost.z);
        if (moved > LEAP) {
          ghost.trail = [];
          ghost.shown = 0;
          // One who already sat when he is first seen must not sink into the bench.
          ghost.gait = isSeated(seen, 0) ? -1 : 0;
        } else {
          const speed = moved / Math.max(dt, 1e-3);
          const running = MathUtils.clamp(ghost.gait - 1, 0, 1);
          ghost.step = (ghost.step + moved / MathUtils.lerp(WALK, RUN, running)) % 1;
          const sits = isSeated(seen, speed);
          const gait = sits ? -1 : MathUtils.clamp(speed / 1.2, 0, 1) + MathUtils.smoothstep(speed, 2.2, 4.2);
          ghost.gait = reduced ? -Number(sits) : MathUtils.damp(ghost.gait, gait, 9, dt);
        }
        ghost.aura = crowd.auraOf(id);
        ghost.x = seen.x;
        ghost.z = seen.z;
        ghost.yaw = seen.yaw;
        ghost.y = groundAt(seen.x, seen.z);
        const last = ghost.trail.at(-1);
        if (!reduced && (!last || Math.hypot(ghost.x - last.x, ghost.z - last.z) > TRAIL_GAP)) ghost.trail.push({ x: ghost.x, y: ghost.y + ABOVE, z: ghost.z, at: now });
      }
      while (ghost.trail.length && (ghost.trail.length > TRAIL_POINTS - 1 || now - ghost.trail[0]!.at > TRAIL_LASTS)) ghost.trail.shift();
      ghost.shown = reduced ? Number(isHere) : MathUtils.damp(ghost.shown, isHere ? 1 : 0, isHere ? 3 : 6, dt);
      if (!isHere && ghost.shown < 0.02) {
        // Forgotten altogether once he has left, and met anew if he comes back.
        all.delete(id);
        continue;
      }
      if (count >= MOST_GHOSTS) continue;
      // One who walks through the camera would fill the whole view.
      const away = Math.hypot(ghost.x - camera.position.x, ghost.y + 1.2 - camera.position.y, ghost.z - camera.position.z);
      const clear = ghost.shown * MathUtils.smoothstep(away, 0.6, 1.8);
      figures.at.setXYZW(count, ghost.x, ghost.y, ghost.z, ghost.yaw);
      figures.look.setXYZW(count, ghost.step, ghost.gait, clear, ghost.aura);
      count += 1;

      if (ghost.trail.length < 2) continue;
      const points = [...ghost.trail, { x: ghost.x, y: ghost.y + ABOVE, z: ghost.z, at: now }];
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        // Points he has not used yet all lie at the newest one, and draw nothing.
        const here = points[Math.min(i, points.length - 1)]!;
        const [before, after] = [points[Math.max(0, Math.min(i, points.length - 1) - 1)]!, points[Math.min(i + 1, points.length - 1)]!];
        const [dx, dz] = [after.x - before.x, after.z - before.z];
        const across = TRAIL_WIDTH / Math.max(Math.hypot(dx, dz), 1e-4);
        const glow = i < points.length ? clear * 0.8 * Math.max(0, 1 - (now - here.at) / TRAIL_LASTS) : 0;
        for (const side of [-1, 1]) {
          const vertex = (ribbons * TRAIL_POINTS + i) * 2 + (side > 0 ? 1 : 0);
          trails.position.setXYZ(vertex, here.x - dz * across * side, here.y, here.z + dx * across * side);
          trails.glow.setXYZ(vertex, glow, ghost.aura, side);
        }
      }
      ribbons += 1;
    }
    figures.geometry.instanceCount = count;
    trails.geometry.setDrawRange(0, ribbons * (TRAIL_POINTS - 1) * 6);
    if (count) figures.at.needsUpdate = figures.look.needsUpdate = true;
    if (ribbons) trails.position.needsUpdate = trails.glow.needsUpdate = true;
  });

  return (
    <>
      <mesh name="Ghost_Depth" geometry={figures.geometry} material={figures.depth} frustumCulled={false} renderOrder={1} />
      <mesh name="Ghosts" geometry={figures.geometry} material={figures.material} frustumCulled={false} renderOrder={3} />
      <mesh name="Ghost_Trails" geometry={trails.geometry} material={trails.material} frustumCulled={false} renderOrder={2} />
    </>
  );
}
