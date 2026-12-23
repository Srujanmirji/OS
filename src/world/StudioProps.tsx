import { useFrame, useLoader } from '@react-three/fiber';
import type { ThreeElements } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { MathUtils, Mesh, MeshStandardMaterial } from 'three';
import type { Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// Made by art/source/blender/rooms-v2/studio_pc.py. The case around it is part of the baked room.
import computer from '../../art/exports/studio/pc.glb?url&no-inline';
import { blocks } from './room';
import type { Point } from './room';
import { StudioAsset } from './StudioAsset';
import type { Interaction } from './StudioCanvas';

const pcCase = blocks.find(({ name }) => name === 'PC case')!;
const foot: Point = [pcCase.position[0], pcCase.position[1] - pcCase.size[1] / 2, pcCase.position[2]];

const ORANGE = '#ff7a2e';
const FAN_SPEED = 9;
/** The rings glow faintly while the computer sleeps, so the case never looks dead. */
const RINGS = { asleep: 0.55, on: 1.9 };

function glowing(scene: Object3D, name: string) {
  const mesh = scene.getObjectByName(name);
  if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial)) throw new Error(`The computer has no ${name}.`);
  const material = mesh.material.clone();
  material.emissive.set(ORANGE);
  mesh.material = material;
  return material;
}

function Computer({ interaction }: { interaction: Interaction }) {
  const { scene: source } = useLoader(GLTFLoader, computer);
  const parts = useMemo(() => {
    const scene = source.clone();
    return {
      scene, rings: glowing(scene, 'PC_Fan_Rings'), button: glowing(scene, 'Power_Button'),
      rotors: scene.children.filter(({ name }) => /^PC_Fan_\d$/.test(name)), speed: 0,
    };
  }, [source]);
  useEffect(() => () => { parts.rings.dispose(); parts.button.dispose(); }, [parts]);

  useFrame((_, dt) => {
    const { phase } = interaction.read();
    const on = phase === 'boot' || phase === 'handoff' || phase === 'universe' || phase === 'exit';
    const step = Math.min(dt, 0.1);
    parts.rings.emissiveIntensity = MathUtils.damp(parts.rings.emissiveIntensity, on ? RINGS.on : RINGS.asleep, 6, step);
    parts.button.emissiveIntensity = on ? 1.8 : interaction.isEligible() ? 1.4 : 0.15;
    parts.speed = MathUtils.damp(parts.speed, on && !interaction.reducedMotion() ? FAN_SPEED : 0, 1.6, step);
    for (const rotor of parts.rotors) rotor.rotation.z -= parts.speed * step;
  });

  return <primitive object={parts.scene} />;
}

/** The living parts of the computer, and the box around its case that the visitor points at. */
export function StudioProps({ interaction, events, onFailure }: {
  interaction: Interaction;
  events: Pick<ThreeElements['mesh'], 'onClick' | 'onPointerOver' | 'onPointerOut'>;
  onFailure: () => void;
}) {
  return (
    <>
      <mesh name="PC" position={pcCase.position} visible={false} {...events}><boxGeometry args={pcCase.size} /></mesh>
      <group position={foot}>
        <StudioAsset fallback={null} onFailure={onFailure}><Computer interaction={interaction} /></StudioAsset>
      </group>
    </>
  );
}
