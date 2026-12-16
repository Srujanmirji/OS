import { dressSurfaces } from './studioMaterials';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import manifest from '../../art/asset-manifest.json';
import desk from '../../art/exports/review/desk.glb?url';
import keyboard from '../../art/exports/review/keyboard.glb?url';
import monitor from '../../art/exports/review/monitor.glb?url';
import mouse from '../../art/exports/review/mouse.glb?url';
import pc from '../../art/exports/review/pc.glb?url';
import type { Interaction } from './StudioCanvas';
import { StudioAsset } from './StudioAsset';

const urls: Record<string, string> = { desk, monitor, pc, keyboard, mouse };
const assets = manifest.assets.map((asset) => {
  const url = urls[asset.id];
  if (!url) throw new Error(`Missing bundle URL for ${asset.id}.`);
  return { ...asset, url, position: new Vector3().fromArray(asset.placement) };
});

function LoadedProps({ interaction }: { interaction: Interaction }) {
  const loaded = useLoader(GLTFLoader, assets.map(({ url }) => url));
  const canvas = useThree(({ gl }) => gl.domElement);
  const props = useMemo(() => assets.map(({ id, position }, index) => {
    const scene = loaded[index]?.scene.clone();
    if (!scene) throw new Error(`Could not read the ${id} prop.`);
    scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.receiveShadow = true;
      node.castShadow = id === 'desk' || id === 'monitor' || id === 'pc';
    });
    const materials = ['PC_Enclosure', 'Power_Button'].map((name) => {
      const object = scene.getObjectByName(name);
      if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return null;
      const material = object.material.clone();
      material.emissive.set('#ff7829');
      object.material = material;
      return material;
    });
    return { id, scene, position, materials };
  }), [loaded]);

  useLayoutEffect(() => {
    const desk = props.find((prop) => prop.id === 'desk');
    if (desk) return dressSurfaces(desk.scene);
  }, [props]);

  useEffect(() => () => {
    canvas.style.removeProperty('cursor');
    for (const prop of props) for (const material of prop.materials) material?.dispose();
  }, [props, canvas]);

  useFrame(() => {
    const phase = interaction.read().phase;
    const on = phase === 'boot' || phase === 'handoff' || phase === 'desktop' || phase === 'exit';
    const eligible = interaction.isEligible();
    for (const { materials: [enclosure, button] } of props) {
      if (enclosure) enclosure.emissiveIntensity = eligible ? 0.16 : 0;
      if (button) button.emissiveIntensity = on ? 1.4 : eligible ? 1.1 : 0;
    }
  });

  function clickComputer(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    if (event.delta < 6) interaction.request?.();
  }

  const computerEvents = {
    onClick: clickComputer,
    onPointerOver() {
      if (interaction.read().phase === 'explore') canvas.style.cursor = 'pointer';
    },
    onPointerOut() { canvas.style.removeProperty('cursor'); },
  };

  return props.map(({ id, scene, position }) => (
    <group key={id} position={position} {...(id === 'pc' ? computerEvents : {})}>
      <primitive object={scene} />
    </group>
  ));
}

export function StudioProps({ interaction, fallback, onFailure }: {
  interaction: Interaction;
  fallback: ReactNode;
  onFailure: () => void;
}) {
  return (
    <StudioAsset fallback={fallback} onFailure={onFailure}>
      <LoadedProps interaction={interaction} />
    </StudioAsset>
  );
}
