import { useFrame } from '@react-three/fiber';
import { useEffect } from 'react';
import { Vector3 } from 'three';
import type { Place } from './mixer';
import { soundscape } from './soundscape';

const [at, forward, up] = [new Vector3(), new Vector3(), new Vector3()];

/** The visitor hears from where the camera is. A paused scene is silent. */
export function Ears({ place, paused }: { place: Place; paused: boolean }) {
  useEffect(() => paused ? undefined : soundscape.enter(place), [place, paused]);
  useFrame(({ camera }) => {
    if (!soundscape.isOn()) return;
    at.copy(camera.position);
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    soundscape.hear(at, forward, up);
  });
  return null;
}
