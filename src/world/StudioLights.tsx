import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CylinderGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawsInSoftware } from './gpu';
import { wallSpots } from './studioMaterials';

/** Cool window light against warm practicals. Phones get the same lights without shadows. */
export function StudioLights({ high }: { high: boolean }) {
  const plain = useThree(({ gl }) => drawsInSoftware(gl));
  const spots = useMemo(() => mergeGeometries(wallSpots.map(({ x, z }) =>
    new CylinderGeometry(0.045, 0.045, 0.012, 14).translate(x, 2.996, z))), []);
  useEffect(() => () => spots.dispose(), [spots]);
  return (
    <>
      <color attach="background" args={['#1b1d26']} />
      <hemisphereLight args={['#aebfe6', '#a07a5e', high ? 0.62 : 1.35]} />
      <pointLight position={[-0.76, 1.27, -1.62]} color="#ffb871" intensity={2.6} distance={3.4} />
      {[-0.84, 0.84].map((x) => (
        <pointLight key={x} position={[x, 2.59, -1.97]} color="#ffb478" intensity={1.5} distance={3.8} />
      ))}
      <pointLight position={[0, 1.04, -1.85]} color="#ffc68c" intensity={0.6} distance={1.72} />
      {!plain && (
        <>
          <pointLight position={[-2.1, 2.45, 1.5]} color="#ffbb82" intensity={5.5} distance={6} />
          <pointLight position={[1.5, 2.5, 3.6]} color="#ffbb82" intensity={4} distance={5.5} />
        </>
      )}
      <directionalLight
        position={[3, 2.43, 0.36]} color="#b4c9ff" intensity={1.7}
        castShadow={high} shadow-mapSize={[1024, 1024]} shadow-normalBias={0.015} shadow-radius={5}
        shadow-camera-near={0.3} shadow-camera-far={10}
        shadow-camera-left={-4} shadow-camera-right={4} shadow-camera-top={4} shadow-camera-bottom={-4}
      />
      <mesh name="Ceiling_Spots" geometry={spots}>
        <meshBasicMaterial color={high ? [5, 3, 1.5] : [1.9, 1.35, 0.85]} />
      </mesh>
    </>
  );
}
