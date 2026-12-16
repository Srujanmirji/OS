import { StudioRug } from './StudioFloor';
import { dressSurfaces } from './studioMaterials';
import { useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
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
      // GLTFLoader replaces spaces with underscores and groups multi-material parts.
      const caster = /^(Chair_|Bookcase_|Low_walnut|Credenza_plant|Task_lamp|Desk_accessories)/;
      node.castShadow = caster.test(node.name) || caster.test(node.parent?.name ?? '');
    });
    // The editable GLB contains checked reference anchors. Live anchors and
    // the video display remain owned by the interaction scene.
    for (const name of Object.keys(anchors)) result.getObjectByName(name)?.removeFromParent();
    return result;
  }, [scene]);

  useLayoutEffect(() => dressSurfaces(room), [room]);
  return <><primitive object={room} /><StudioRug /></>;
}
