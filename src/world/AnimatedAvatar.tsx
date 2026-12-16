import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { AnimationMixer, MathUtils, Mesh } from 'three';
import type { AnimationAction } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import avatarUrl from '../../art/exports/studio/avatar.glb?url';
import { timing } from '../interactions/sequence';

const clips = ['Idle', 'Walk', 'SitDown', 'SeatedIdle', 'PowerOn', 'StandUp'] as const;
type Clip = typeof clips[number];

export type AvatarSample = {
  stage: string;
  time: number;
  worldDistance: number;
  walking: boolean;
  reduced: boolean;
};

function sampleClip(pose: AvatarSample): { name: Clip; sample: number; loop: boolean } {
  const { stage, time, walking, worldDistance, reduced } = pose;
  if (stage === 'sit') return { name: 'SitDown', sample: reduced ? 1 : MathUtils.smoothstep(time, 0, timing.sit), loop: false };
  if (stage === 'boot') return { name: 'PowerOn', sample: reduced ? 0 : time / timing.boot, loop: false };
  if (stage === 'exit' && (reduced || time >= timing.exitCamera)) {
    return { name: 'StandUp', sample: reduced ? 1 : MathUtils.smoothstep(time, timing.exitCamera, timing.exitCamera + timing.stand), loop: false };
  }
  if (stage === 'handoff' || stage === 'exit' || stage === 'desktop') {
    return { name: 'SeatedIdle', sample: reduced ? 0 : time / 2, loop: true };
  }
  if (walking && !(reduced && stage === 'align')) return { name: 'Walk', sample: worldDistance / 1.25, loop: true };
  return { name: 'Idle', sample: reduced ? 0 : time / 2, loop: true };
}

export function AnimatedAvatar({ pose }: { pose: AvatarSample }) {
  const { scene, animations } = useLoader(GLTFLoader, avatarUrl);
  const avatar = useMemo(() => {
    const result = clone(scene);
    result.traverse((node) => { if (node instanceof Mesh) node.castShadow = true; });
    return result;
  }, [scene]);
  const playback = useRef<{
    mixer: AnimationMixer;
    actions: Map<Clip, AnimationAction>;
  } | null>(null);
  const current = useRef<AnimationAction | null>(null);
  const previous = useRef<AnimationAction | null>(null);
  const fade = useRef(1);

  // Bind and release actions together, including Strict Mode's setup replay.
  useLayoutEffect(() => {
    const mixer = new AnimationMixer(avatar);
    const actions = new Map(clips.map((name) => {
      const clip = animations.find((candidate) => candidate.name === name);
      if (!clip) throw new Error(`Avatar clip missing: ${name}`);
      return [name, mixer.clipAction(clip)] as const;
    }));
    playback.current = { mixer, actions };
    return () => {
      playback.current = null;
      current.current = previous.current = null;
      mixer.stopAllAction();
      mixer.uncacheRoot(avatar);
    };
  }, [animations, avatar]);

  useFrame((_, dt) => {
    if (!playback.current) return;
    const { mixer, actions } = playback.current;
    const { name, sample, loop } = sampleClip(pose);
    const action = actions.get(name);
    if (!action) return;

    if (action !== current.current) {
      previous.current?.stop();
      const prior = current.current;
      const walkingBlend = !pose.reduced && prior && (
        (name === 'Walk' && prior.getClip().name === 'Idle') ||
        (name === 'Idle' && prior.getClip().name === 'Walk')
      );
      if (!walkingBlend) prior?.stop();
      previous.current = walkingBlend ? prior : null;
      fade.current = walkingBlend ? 0 : 1;
      current.current = action.reset().play();
      action.paused = true;
    }

    fade.current = Math.min(1, fade.current + dt / 0.18);
    const progress = loop ? sample % 1 : Math.min(1, Math.max(0, sample));
    action.time = progress * action.getClip().duration;
    action.setEffectiveWeight(fade.current);
    if (previous.current) {
      if (fade.current < 1) previous.current.setEffectiveWeight(1 - fade.current);
      else {
        previous.current.stop();
        previous.current = null;
      }
    }
    mixer.update(0);
  });

  return <primitive object={avatar} />;
}
