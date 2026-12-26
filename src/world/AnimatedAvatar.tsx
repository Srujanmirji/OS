import { dressSurfaces } from './studioMaterials';
import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { LoadingManager, Mesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import avatarUrl from '../../art/exports/studio/avatar-v2-packed.glb?url';
import motions from '../../art/exports/studio/avatar-motion.json';
import { createAnimator } from '../character/animator';
import type { Animator, AvatarPose } from '../character/animator';
import { clamp } from '../character/locomotion';
import { timing } from '../interactions/sequence';
import { soundscape } from '../sound/soundscape';
import { MOVING_CASTER } from '../universe/shadowLayers';
import { AVATAR_FRAME } from './avatar-fit';

// The GLB names its maps by relative path, because the site's CSP allows no blob: or data: images.
// Point those names at the hashed files Vite ships.
const maps = import.meta.glob<string>('../../art/exports/studio/avatar-v2/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const mapUrls = new Map(Object.entries(maps).map(([path, url]) => [path.slice(path.lastIndexOf('/')), url]));
const avatarFiles = new LoadingManager();
avatarFiles.setURLModifier((url) => mapUrls.get(url.slice(url.lastIndexOf('/'))) ?? url);
const useAvatarFiles = (loader: GLTFLoader) => {
  loader.manager = avatarFiles;
  loader.setMeshoptDecoder(MeshoptDecoder);
};
const headPosition = new Vector3();
/** Seconds the typing takes. The camera reaches the monitor before it ends. */
const TYPING = 0.9;

export type AvatarSample = {
  stage: string;
  /** Seconds since the stage began. */
  time: number;
  /** 1 left, -1 right, while turning on the spot. */
  turn: number;
  /** World point worth a glance, or null to look ahead. */
  look: AvatarPose['look'];
  reduced: boolean;
  /** A handle in his right hand, and uneven ground, while he walks through a door. */
  grip?: AvatarPose['grip'];
  groundAt?: AvatarPose['groundAt'];
  /** A glass he drinks from. */
  glass?: AvatarPose['glass'];
  drive?: AvatarPose['drive'];
  /** A clip held at a point of its own, which wins over the stage's. */
  held?: Pick<AvatarPose, 'clip' | 'progress'> | null;
  /** Sits down from, and stands up to, the left of the chair. */
  left?: boolean;
};

export const createAvatarSample = (stage: string): AvatarSample => ({ stage, time: 0, turn: 0, look: null, reduced: false });

/** How far through sitting or standing the body is. The canvas shares it, because the clips are baked around the seat offset. */
export const seatProgress = (time: number, from: number, to: number) => clamp((time - from) / (to - from), 0, 1);

/** The clip a scripted stage plays. Everything else belongs to the velocity blend tree. */
function stageClip({ stage, time, reduced, left }: AvatarSample): Pick<AvatarPose, 'clip' | 'progress'> {
  if (stage === 'sit') return { clip: left ? 'SitDownLeft' : 'SitDown', progress: reduced ? 1 : seatProgress(time, 0, timing.sit) };
  if (stage === 'boot') return { clip: 'PowerOn', progress: reduced ? 0 : time / timing.boot };
  if (stage === 'exit' && (reduced || time >= timing.exitCamera)) {
    return { clip: left ? 'StandUpLeft' : 'StandUp', progress: reduced ? 1 : seatProgress(time, timing.exitCamera, timing.exitCamera + timing.stand) };
  }
  if (stage === 'handoff' && !reduced) {
    return { clip: 'Typing', progress: Math.min(1, time / TYPING) };
  }
  if (stage === 'handoff' || stage === 'exit' || stage === 'universe') {
    return { clip: 'SeatedIdle', progress: reduced ? 0 : time / motions.SeatedIdle.duration % 1 };
  }
  return { clip: null, progress: 0 };
}

export const useAvatarScene = () => useLoader(GLTFLoader, avatarUrl, useAvatarFiles);

/** Goes in a `HoldScene`, so nobody is met by the block figure while he downloads. */
export function AvatarArrival() {
  useAvatarScene();
  return null;
}

export function AnimatedAvatar({ pose }: { pose: AvatarSample }) {
  const { scene, animations } = useAvatarScene();
  const avatar = useMemo(() => {
    const result = clone(scene);
    result.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = node.receiveShadow = true;
      node.layers.enable(MOVING_CASTER);
      // Feathers the cut edge of each hair card wherever the frame is multisampled.
      if (node.material.alphaTest) node.material.alphaToCoverage = true;
    });
    return result;
  }, [scene]);
  const animator = useRef<Animator | null>(null);

  // Bind and release together, including Strict Mode's setup replay.
  useLayoutEffect(() => {
    const next = createAnimator(avatar, animations, motions);
    animator.current = next;
    return () => {
      animator.current = null;
      next.dispose();
    };
  }, [animations, avatar]);

  // Runs once the canvas has placed the body for this frame, so planted feet can be held still.
  useFrame(({ camera }, dt) => {
    animator.current?.update({ ...(pose.held ?? stageClip(pose)), turn: pose.turn, look: pose.look, reduced: pose.reduced, grip: pose.grip, glass: pose.glass, drive: pose.drive, groundAt: pose.groundAt }, Math.min(dt, 0.25));
    const footfall = animator.current?.footfall() ?? null;
    if (footfall !== null) soundscape.step(footfall);
    // The camera flies through his head on its way to and from the monitor. Never show the hollow inside.
    avatar.visible = !(avatar.getObjectByName('head')!.getWorldPosition(headPosition).distanceTo(camera.position) < 0.45);
  }, AVATAR_FRAME.pose);

  useLayoutEffect(() => dressSurfaces(avatar), [avatar]);
  return <primitive object={avatar} />;
}
