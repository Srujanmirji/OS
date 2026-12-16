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
      node.castShadow = id === 'desk' || id === 'monitor' || (id === 'pc' && node.name === 'PC_Enclosure');
      if (node.name === 'Side_Glass' && node.material instanceof MeshStandardMaterial) {
        node.material = node.material.clone();
        node.material.depthWrite = false;
      }
    });
    const materials = ['PC_Fan_Rings', 'Power_Button'].map((name) => {
      const object = scene.getObjectByName(name);
      if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return null;
      const material = object.material.clone();
      material.emissive.set('#ff7829');
      object.material = material;
      return material;
    });
    const glass = scene.getObjectByName('Side_Glass');
    const glassMaterial = glass instanceof Mesh && glass.material instanceof MeshStandardMaterial ? glass.material : null;
    return { id, scene, position, materials, glassMaterial };
  }), [loaded]);

  useLayoutEffect(() => {
    const restore = props.filter(({ id }) => id === 'desk' || id === 'monitor' || id === 'pc')
      .map(({ scene }) => dressSurfaces(scene));
    return () => restore.forEach((undo) => undo());
  }, [props]);

  useEffect(() => () => {
    canvas.style.removeProperty('cursor');
    for (const prop of props) {
      prop.glassMaterial?.dispose();
      for (const material of prop.materials) material?.dispose();
    }
  }, [props, canvas]);

  useFrame(() => {
    const phase = interaction.read().phase;
    const on = phase === 'boot' || phase === 'handoff' || phase === 'universe' || phase === 'exit';
    const eligible = interaction.isEligible();
    for (const { materials: [fans, button] } of props) {
      if (fans) fans.emissiveIntensity = on ? 1.05 : 0;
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
