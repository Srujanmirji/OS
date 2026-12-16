import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { surfaceMap } from './studioMaterials';

function loom() {
  // Two fine bindings, alternating rows of yarn, and baked occlusion below
  // the desk and chair. Keep the floor plane continuous for Rapier.
  return surfaceMap(512, 512, (x, y, noise) => {
    const edge = Math.min(x, y, 511 - x, 511 - y);
    const binding = edge < 4 || (edge >= 13 && edge < 16) || (edge >= 22 && edge < 24);
    const yarn = 10 * Math.cos(y * Math.PI) + 8 * Math.sin((x + y) * Math.PI / 4);
    const chair = Math.exp(-(((x - 256) / 94) ** 2 + ((y - 235) / 75) ** 2));
    const desk = Math.exp(-(((x - 256) / 195) ** 2 + ((y - 435) / 93) ** 2));
    return ((binding ? 228 : 104) + noise * 54 + yarn) * (1 - 0.78 * chair - 0.72 * desk);
  });
}

export function StudioRug() {
  const rug = useMemo(loom, []);
  useEffect(() => () => rug.dispose(), [rug]);
  return (
    <mesh position={[0, 0.001, -0.76]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[2.48, 2.48]} />
      <meshStandardMaterial map={rug} color="#556265" roughness={1} />
    </mesh>
  );
}

export function FootShadow() {
  const shadow = useRef<Mesh>(null);
  const map = useMemo(() => surfaceMap(64, 64, (x, y) => {
    const radius = ((x - 31.5) ** 2 + (y - 31.5) ** 2) / 992;
    return 255 * Math.max(0, 1 - radius) ** 3;
  }), []);
  useEffect(() => () => map.dispose(), [map]);
  useFrame(() => {
    const mesh = shadow.current;
    const avatar = mesh?.parent;
    if (!mesh || !avatar?.parent) return;
    mesh.position.y = 0.003 - avatar.position.y - avatar.parent.position.y;
  });
  return (
    <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[0.93, 1.02]} />
      <meshBasicMaterial color="#130f0d" alphaMap={map} transparent opacity={0.65} depthWrite={false} />
    </mesh>
  );
}
