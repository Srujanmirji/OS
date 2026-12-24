import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, Vector3 } from 'three';
import type { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { findBones } from '../character/bones';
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

/** Above the rugs, which are 5 mm high (flat_rug in rooms-v2/studio_parts.py), and still under the edge of a sole. */
const SHADOW_HEIGHT = 0.007;
/** Ankle height of a planted foot, and how far it lifts before its contact shadow is gone. */
const ANKLE = 0.1;
const LIFT = 0.16;
/** The middle of a shoe lies this far ahead of the ankle. He faces -Z. */
const INSTEP = 0.07;
const FEET = ['footL', 'footR'] as const;

const blob = (sharpness: number) => surfaceMap(64, 64, (x, y) =>
  255 * Math.max(0, 1 - ((x - 31.5) ** 2 + (y - 31.5) ** 2) / 992) ** sharpness);

/** What the lightmap cannot hold: the soft shade under the visitor, and a dark patch where each shoe meets the floor. */
export function FootShadow() {
  const group = useRef<Group>(null);
  const bones = useRef<ReturnType<typeof findBones>>({});
  const maps = useMemo(() => ({ body: blob(2.4), sole: blob(0.9) }), []);
  const ankle = useMemo(() => new Vector3(), []);
  useEffect(() => () => Object.values(maps).forEach((map) => map.dispose()), [maps]);
  useFrame(() => {
    const shade = group.current;
    const avatar = shade?.parent;
    if (!shade || !avatar?.parent) return;
    shade.position.y = SHADOW_HEIGHT - avatar.position.y - avatar.parent.position.y;
    if (!bones.current.footL) bones.current = findBones(avatar);
    FEET.forEach((name, side) => {
      const sole = shade.children[side + 1] as Mesh<PlaneGeometry, MeshBasicMaterial>;
      const foot = bones.current[name];
      sole.visible = Boolean(foot);
      if (!foot) return;
      foot.getWorldPosition(ankle);
      sole.material.opacity = 0.9 * MathUtils.clamp(1 - (ankle.y - ANKLE) / LIFT, 0, 1);
      avatar.worldToLocal(ankle);
      sole.position.set(ankle.x, 0, ankle.z - INSTEP);
    });
  });
  return (
    <group ref={group}>
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.95, 1]} />
        <meshBasicMaterial color="#130f0d" alphaMap={maps.body} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      {FEET.map((name) => (
        <mesh key={name} rotation-x={-Math.PI / 2} visible={false}>
          <planeGeometry args={[0.27, 0.48]} />
          <meshBasicMaterial color="#0d0a09" alphaMap={maps.sole} transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
