import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Vector3 } from 'three';
import type { Group, Mesh, MeshBasicMaterial, Object3D } from 'three';
import { findBones } from '../../character/bones';

/** Just above the carpet, which is the highest thing on the floor. */
const ABOVE_FLOOR = 0.014;
/** Foot bones sit at the ankle. This far up, a shoe no longer darkens the floor. */
const ANKLE = 0.145;
const LIFTED = 0.27;
const SOLE = { width: 0.42, length: 0.62, strength: 0.88 };
const BODY = { size: 1.3, strength: 0.5 };

function softSpot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, alpha] of [[0, 1], [0.3, 0.82], [0.55, 0.42], [0.8, 0.1], [1, 0]] as const) gradient.addColorStop(at, `rgba(10, 7, 5, ${alpha})`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

function findFeet(scene: Object3D) {
  const { footL, footR } = findBones(scene);
  return footL && footR ? [footL, footR] as const : null;
}

function isIn(scene: Object3D, object?: Object3D) {
  let top = object;
  while (top?.parent) top = top.parent;
  return top === scene;
}

/** The darkness where shoes meet the floor. One lamp's shadow map leaves it out, and without it a visitor seems to hover. */
export function InstituteFooting() {
  const scene = useThree((state) => state.scene);
  const spot = useMemo(softSpot, []);
  useEffect(() => () => spot.dispose(), [spot]);
  const group = useRef<Group>(null);
  const feet = useRef<ReturnType<typeof findFeet>>(null);
  const places = useMemo(() => [new Vector3(), new Vector3()] as const, []);
  useFrame(() => {
    const spots = group.current;
    if (!spots) return;
    // The avatar may arrive after the room, or be replaced by a quality change.
    if (!isIn(scene, feet.current?.[0])) feet.current = findFeet(scene);
    spots.visible = Boolean(feet.current);
    if (!feet.current) return;
    feet.current.forEach((bone, index) => {
      const sole = spots.children[index] as Mesh;
      const at = spots.worldToLocal(bone.getWorldPosition(places[index]!));
      // Bones run from the ankle to the toes.
      const { elements } = bone.matrixWorld;
      sole.position.set(at.x + elements[4]! * 0.05, ABOVE_FLOOR, at.z + elements[6]! * 0.05);
      sole.rotation.set(-Math.PI / 2, 0, Math.atan2(-elements[4]!, -elements[6]!));
      const height = Math.min(1, Math.max(0, (at.y - ANKLE) / (LIFTED - ANKLE)));
      (sole.material as MeshBasicMaterial).opacity = SOLE.strength * (1 - height);
    });
    spots.children[2]!.position.set((places[0].x + places[1].x) / 2, ABOVE_FLOOR - 0.001, (places[0].z + places[1].z) / 2);
  });
  return (
    <group ref={group} visible={false}>
      {[0, 1].map((foot) => (
        <mesh key={foot}>
          <planeGeometry args={[SOLE.width, SOLE.length]} />
          <meshBasicMaterial map={spot} transparent depthWrite={false} opacity={SOLE.strength} />
        </mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[BODY.size, BODY.size]} />
        <meshBasicMaterial map={spot} transparent depthWrite={false} opacity={BODY.strength} />
      </mesh>
    </group>
  );
}
