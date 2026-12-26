import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { Color, Float32BufferAttribute, LatheGeometry, MeshStandardMaterial, Vector2 } from 'three';
import type { Mesh } from 'three';
import { isHeld } from '../world/drawGate';
import { AVATAR_FRAME } from '../world/avatar-fit';
import { wetStone } from './campusMaterials';
import type { Glass } from './chaha';

/** Radius and height of each ring, from under the foot, up the outside, over the rim and in to the middle of the chaha. His fingers are fitted to this size. */
const RINGS: [radius: number, height: number, color: string][] = [
  [0, -0.04, '#8d7a68'], [0.024, -0.04, '#8d7a68'], [0.0244, -0.035, '#8d7a68'],
  [0.0245, -0.034, '#8f4f22'], [0.0291, 0.027, '#8f4f22'],
  [0.0292, 0.028, '#c79a68'], [0.0294, 0.031, '#c79a68'],
  [0.0295, 0.032, '#7f8987'], [0.03, 0.04, '#aab3b1'], [0.0288, 0.04, '#aab3b1'],
  [0.0283, 0.031, '#7f8987'], [0.028, 0.0305, '#c79a68'], [0.022, 0.03, '#a86a38'], [0, 0.03, '#9c5e30'],
];
const SIDES = 20;

/** One solid shape painted as a full glass of chaha, so that it costs one draw. */
function makeGlass() {
  const geometry = new LatheGeometry(RINGS.map(([radius, height]) => new Vector2(radius, height)), SIDES);
  const colors = RINGS.map(([, , color]) => new Color(color).toArray());
  geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: SIDES + 1 }, () => colors).flat(2), 3));
  return { geometry, material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }) };
}

/** His glass of chaha, wherever `glass` says it is. Nothing is drawn while he is not at the bench. */
export function ChahaGlass({ glass }: { glass: RefObject<Glass | null> }) {
  const { geometry, material } = useMemo(makeGlass, []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const mesh = useRef<Mesh>(null);
  useEffect(() => {
    const thing = mesh.current!;
    wetStone.dry.add(thing);
    return () => { wetStone.dry.delete(thing); };
  }, []);
  useFrame(({ gl }) => {
    // It starts shown, so that its shader is ready before the first picture.
    if (isHeld(gl) || !mesh.current) return;
    const at = glass.current;
    mesh.current.visible = at !== null;
    if (!at) return;
    mesh.current.position.set(at.x, at.y, at.z);
    // Whoever holds it faces +Z, so it leans back to his mouth.
    mesh.current.rotation.x = -at.tilt;
  }, AVATAR_FRAME.pose);
  return <mesh name="chaha_glass" ref={mesh} geometry={geometry} material={material} position={[0, -1, 0]} receiveShadow />;
}
