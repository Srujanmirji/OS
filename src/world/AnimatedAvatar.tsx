import { dressSurfaces } from './studioMaterials';
import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import avatarUrl from '../../art/exports/studio/avatar-production.glb?url';
import { createAnimator } from '../character/animator';
import type { Animator, AvatarPose } from '../character/animator';
import { clamp, FALLBACK_MOTION, smoothstep } from '../character/locomotion';
import type { MotionTable } from '../character/locomotion';
import { timing } from '../interactions/sequence';
import { AVATAR_FRAME } from './avatar-fit';

// The export writes this beside the GLB when its clips are motion captured. No file, no error.
const [exported] = Object.values(import.meta.glob<MotionTable>(
  '../../art/exports/studio/avatar-motion.json', { eager: true, import: 'default' },
));
const motions = exported ? { Idle: { duration: 4, metresPerCycle: 0 }, ...exported } : FALLBACK_MOTION;

export type AvatarSample = {
  stage: string;
  /** Seconds since the stage began. */
  time: number;
  /** 1 left, -1 right, while turning on the spot. */
  turn: number;
  /** World point worth a glance, or null to look ahead. */
  look: AvatarPose['look'];
  reduced: boolean;
};

export const createAvatarSample = (stage: string): AvatarSample => ({ stage, time: 0, turn: 0, look: null, reduced: false });

/**
 * How far through sitting or standing the body is. The clip and the canvas share it, because the
 * clips are baked around the seat offset. Motion-captured clips carry their own easing.
 */
export const seatProgress = (time: number, from: number, to: number) =>
  (exported ? clamp((time - from) / (to - from), 0, 1) : smoothstep(time, from, to));

/** The clip a scripted stage plays. Everything else belongs to the velocity blend tree. */
function stageClip({ stage, time, reduced }: AvatarSample): Pick<AvatarPose, 'clip' | 'progress'> {
  if (stage === 'sit') return { clip: 'SitDown', progress: reduced ? 1 : seatProgress(time, 0, timing.sit) };
  if (stage === 'boot') return { clip: 'PowerOn', progress: reduced ? 0 : time / timing.boot };
  if (stage === 'exit' && (reduced || time >= timing.exitCamera)) {
    return { clip: 'StandUp', progress: reduced ? 1 : seatProgress(time, timing.exitCamera, timing.exitCamera + timing.stand) };
  }
  if (stage === 'handoff' && !reduced) {
    const input = time / timing.handoff;
    return input < 0.58 ? { clip: 'Typing', progress: input / 0.58 } : { clip: 'Mouse', progress: (input - 0.58) / 0.42 };
  }
  if (stage === 'handoff' || stage === 'exit' || stage === 'universe') {
    return { clip: 'SeatedIdle', progress: reduced ? 0 : time / (exported?.SeatedIdle?.duration ?? 2) % 1 };
  }
  return { clip: null, progress: 0 };
}

export function AnimatedAvatar({ pose }: { pose: AvatarSample }) {
  const { scene, animations } = useLoader(GLTFLoader, avatarUrl);
  const avatar = useMemo(() => {
    const result = clone(scene);
    result.traverse((node) => { if (node instanceof Mesh) node.castShadow = true; });
    return result;
  }, [scene]);
  const animator = useRef<Animator | null>(null);

  // Bind and release together, including Strict Mode's setup replay.
  useLayoutEffect(() => {
    const next = createAnimator(avatar, animations, motions, !exported);
    animator.current = next;
    return () => {
      animator.current = null;
      next.dispose();
    };
  }, [animations, avatar]);

  // Runs once the canvas has placed the body for this frame, so planted feet can be held still.
  useFrame((_, dt) => {
    animator.current?.update({ ...stageClip(pose), turn: pose.turn, look: pose.look, reduced: pose.reduced }, Math.min(dt, 0.25));
  }, AVATAR_FRAME.pose);

  useLayoutEffect(() => dressSurfaces(avatar), [avatar]);
  return <primitive object={avatar} />;
}
