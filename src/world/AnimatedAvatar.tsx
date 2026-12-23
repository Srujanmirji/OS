import { dressSurfaces } from './studioMaterials';
import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { AnimationMixer, LoadingManager, MathUtils, Mesh, Vector3 } from 'three';
import type { AnimationAction } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import avatarUrl from '../../art/exports/studio/avatar-v2.glb?url';
import motion from '../../art/exports/studio/avatar-motion.json';
import { timing } from '../interactions/sequence';

// The GLB names its maps by relative path, because the site's CSP allows no blob: or data: images.
// Point those names at the hashed files Vite ships.
const maps = import.meta.glob<string>('../../art/exports/studio/avatar-v2/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const mapUrls = new Map(Object.entries(maps).map(([path, url]) => [path.slice(path.lastIndexOf('/')), url]));
const avatarFiles = new LoadingManager();
avatarFiles.setURLModifier((url) => mapUrls.get(url.slice(url.lastIndexOf('/'))) ?? url);
const useAvatarFiles = (loader: GLTFLoader) => { loader.manager = avatarFiles; };

const clips = ['Idle', 'Walk', 'SitDown', 'SeatedIdle', 'PowerOn', 'StandUp', 'Run', 'TurnLeft', 'TurnRight', 'Typing', 'Mouse', 'SitDownLeft', 'StandUpLeft'] as const;
type Clip = typeof clips[number];
const headPosition = new Vector3();
const locomotion = new Set(['Idle', 'Walk', 'Run', 'TurnLeft', 'TurnRight']);

export type AvatarSample = {
  stage: string;
  time: number;
  gaitPhase: number;
  walking: boolean;
  running: boolean;
  turn: number;
  turnProgress: number;
  reduced: boolean;
  /** Sits down from, and stands up to, the left of the chair. */
  left?: boolean;
};

function sampleClip(pose: AvatarSample): { name: Clip; sample: number; loop: boolean } {
  const { stage, time, walking, running, gaitPhase, reduced, turn, turnProgress, left } = pose;
  if (stage === 'sit') return { name: left ? 'SitDownLeft' : 'SitDown', sample: reduced ? 1 : MathUtils.smoothstep(time, 0, timing.sit), loop: false };
  if (stage === 'boot') return { name: 'PowerOn', sample: reduced ? 0 : time / timing.boot, loop: false };
  if (stage === 'exit' && (reduced || time >= timing.exitCamera)) {
    return { name: left ? 'StandUpLeft' : 'StandUp', sample: reduced ? 1 : MathUtils.smoothstep(time, timing.exitCamera, timing.exitCamera + timing.stand), loop: false };
  }
  if (stage === 'handoff' && !reduced) {
    const inputProgress = time / timing.handoff;
    if (inputProgress < 0.58) return { name: 'Typing', sample: inputProgress / 0.58, loop: false };
    return { name: 'Mouse', sample: (inputProgress - 0.58) / 0.42, loop: false };
  }
  if (stage === 'handoff' || stage === 'exit' || stage === 'universe') {
    return { name: 'SeatedIdle', sample: reduced ? 0 : time / motion.SeatedIdle.duration, loop: true };
  }
  if (walking && !(reduced && stage === 'align')) return { name: running ? 'Run' : 'Walk', sample: gaitPhase, loop: true };
  if (stage === 'explore' && turn && !reduced) {
    return { name: turn > 0 ? 'TurnLeft' : 'TurnRight', sample: turnProgress, loop: true };
  }
  return { name: 'Idle', sample: reduced ? 0 : time / motion.Idle.duration, loop: true };
}

export function AnimatedAvatar({ pose }: { pose: AvatarSample }) {
  const { scene, animations } = useLoader(GLTFLoader, avatarUrl, useAvatarFiles);
  const avatar = useMemo(() => {
    const result = clone(scene);
    result.traverse((node) => { if (node instanceof Mesh) node.castShadow = node.receiveShadow = true; });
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

  useFrame(({ camera }, dt) => {
    if (!playback.current) return;
    const { mixer, actions } = playback.current;
    const { name, sample, loop } = sampleClip(pose);
    const action = actions.get(name);
    if (!action) return;

    if (action !== current.current) {
      previous.current?.stop();
      const prior = current.current;
      const walkingBlend = !pose.reduced && prior &&
        locomotion.has(name) && locomotion.has(prior.getClip().name);
      if (!walkingBlend) prior?.stop();
      previous.current = walkingBlend ? prior : null;
      fade.current = walkingBlend ? 0 : 1;
      current.current = action.reset().play();
      action.paused = true;
    }

    fade.current = Math.min(1, fade.current + dt / 0.18);
    const progress = loop ? sample % 1 : Math.min(1, Math.max(0, sample));
    action.time = progress * action.getClip().duration;
    const blend = MathUtils.smoothstep(fade.current, 0, 1);
    action.setEffectiveWeight(blend);
    if (previous.current) {
      if (fade.current < 1) previous.current.setEffectiveWeight(1 - blend);
      else {
        previous.current.stop();
        previous.current = null;
      }
    }
    mixer.update(0);
    // The camera flies through his head on its way to and from the monitor. Never show the hollow inside.
    avatar.visible = !(avatar.getObjectByName('head')!.getWorldPosition(headPosition).distanceTo(camera.position) < 0.45);
  });

  useLayoutEffect(() => dressSurfaces(avatar), [avatar]);
  return <primitive object={avatar} />;
}
