import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { Group, Mesh, Object3D } from 'three';
import { findBones } from '../../character/bones';
import { paint } from './prints';

const FEET = ['footL', 'footR'] as const;
/** Width and length of the darkness under one shoe, and under the whole body. */
const SHOE = [0.4, 0.62] as const;
const BODY = [1.15, 1] as const;
const SHOE_DARK = 0.9;
const BODY_DARK = 0.55;
/** The ankle joint stands this high on a planted foot. Past the second height the shoe touches nothing. */
const [PLANTED, AIRBORNE] = [0.15, 0.3];
const ANKLE_TO_MIDDLE = 0.05;
/** Just over the rug and the doormat. */
const CLEAR = 0.014;

function isIn(scene: Object3D, bone?: Object3D | null) {
  let top = bone;
  while (top?.parent) top = top.parent;
  return top === scene;
}

const softDisc = () => paint(64, 64, (context) => {
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 1)');
  gradient.addColorStop(0.45, 'rgba(0, 0, 0, .7)');
  gradient.addColorStop(0.78, 'rgba(0, 0, 0, .16)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
});

/**
 * The dark patch where the visitor's shoes keep the room's light off the floor. The baked floor cannot have it, and the one
 * lamp that casts his shadow throws it well away from his feet. Low has a wide soft shadow already, so it skips `body`.
 */
export function ContactShadow({ body }: { body: boolean }) {
  const scene = useThree((state) => state.scene);
  const floor = useRef<Group>(null);
  const meshes = useRef<(Mesh | null)[]>([]);
  const joints = useRef<Partial<Record<string, Object3D>>>({});
  const art = useMemo(() => {
    const map = softDisc();
    const material = () => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0 });
    return { map, plane: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), materials: [material(), material(), material()] };
  }, []);
  const at = useMemo(() => ({ left: new Vector3(), right: new Vector3(), hip: new Vector3(), across: new Vector3() }), []);
  useEffect(() => () => {
    art.map.dispose();
    art.plane.dispose();
    art.materials.forEach((material) => material.dispose());
  }, [art]);

  useFrame(() => {
    // The visitor may still be loading, or a quality change may have replaced him: look again.
    if (!isIn(scene, joints.current.footL)) joints.current = findBones(scene);
    const { footL, footR, thighL, thighR } = joints.current;
    if (!floor.current || !footL || !footR || !thighL || !thighR) return;
    const across = thighR.getWorldPosition(at.across).sub(thighL.getWorldPosition(at.hip));
    const heading = Math.atan2(-across.z, across.x);
    const level = floor.current.getWorldPosition(at.hip);
    [footL.getWorldPosition(at.left), footR.getWorldPosition(at.right)].forEach((ankle, index) => {
      ankle.sub(level);
      const mesh = meshes.current[index];
      if (!mesh) return;
      const lift = MathUtils.smoothstep(ankle.y, PLANTED, AIRBORNE);
      art.materials[index]!.opacity = SHOE_DARK * (1 - lift);
      mesh.position.set(ankle.x - Math.sin(heading) * ANKLE_TO_MIDDLE, CLEAR, ankle.z - Math.cos(heading) * ANKLE_TO_MIDDLE);
      mesh.rotation.y = heading;
    });
    const middle = meshes.current[2];
    if (!middle) return;
    art.materials[2]!.opacity = BODY_DARK;
    middle.position.set((at.left.x + at.right.x) / 2, CLEAR, (at.left.z + at.right.z) / 2);
    middle.rotation.y = heading;
  });

  const keep = (index: number) => (mesh: Mesh | null) => { meshes.current[index] = mesh; };
  return (
    <group ref={floor}>
      {FEET.map((name, index) => (
        <mesh key={name} ref={keep(index)} geometry={art.plane} material={art.materials[index]} scale={[SHOE[0], 1, SHOE[1]]} renderOrder={1} />
      ))}
      {body && <mesh ref={keep(2)} geometry={art.plane} material={art.materials[2]} scale={[BODY[0], 1, BODY[1]]} />}
    </group>
  );
}
