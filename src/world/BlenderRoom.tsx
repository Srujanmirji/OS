import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import { Mesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import roomUrl from '../../art/exports/studio/room.glb?url';
import { anchors } from './room';

export function BlenderRoom() {
  const { scene } = useLoader(GLTFLoader, roomUrl);
  const room = useMemo(() => {
    const result = scene.clone();
    result.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.receiveShadow = true;
      node.castShadow = /^(Chair |Bookcase |Low walnut)/.test(node.name);
    });
    // The editable GLB contains checked reference anchors. Live anchors and
    // the video display remain owned by the interaction scene.
    for (const name of Object.keys(anchors)) result.getObjectByName(name)?.removeFromParent();
    return result;
  }, [scene]);

  return <primitive object={room} />;
}
