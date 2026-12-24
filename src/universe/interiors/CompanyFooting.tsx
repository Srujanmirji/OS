import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { Group, Object3D } from 'three';
import { findBones } from '../../character/bones';
import { paint } from './prints';

/** Width, length and darkness of the patch under one shoe, and of the whole body's soft shadow. */
const SHOE = { width: 0.42, length: 0.64, dark: 0.9 };
const BODY = { width: 1.05, length: 1.05, dark: 0.62 };
/** Every metre from the key lamp draws the body's shadow out this much further, up to a limit. */
const [STRETCH, LONGEST] = [0.32, 1.1];
/** The ankle joint stands this high on a planted foot. Past the second height the shoe touches nothing. */
const [PLANTED, AIRBORNE] = [0.15, 0.3];
const ANKLE_TO_MIDDLE = 0.05;
/** Just over the carpet tiles and the mirror in the floor. */
const CLEAR = 0.014;

const softDisc = () => paint(64, 64, (context) => {
  const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 32);
  for (const [at, alpha] of [[0, 1], [0.4, 0.74], [0.7, 0.24], [1, 0]] as const) gradient.addColorStop(at, `rgba(6, 6, 9, ${alpha})`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
});

/**
 * The darkness where the visitor's shoes keep the light off the floor. The bake cannot hold it and the one shadow map is too
 * coarse for it. Low draws a wide soft shadow of its own, so there it only gets the shoes.
 */
export function CompanyFooting({ body, lamp }: { body: boolean; lamp: readonly [number, number] }) {
  const scene = useThree((state) => state.scene);
  const patches = useRef<Group>(null);
  const joints = useRef<Partial<Record<string, Object3D>>>({});
  const art = useMemo(() => {
    const map = softDisc();
    const material = () => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0 });
    return { map, plane: new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), materials: [material(), material(), material()] as const };
  }, []);
  const at = useMemo(() => ({ feet: [new Vector3(), new Vector3()] as const, hip: new Vector3(), across: new Vector3() }), []);
  useEffect(() => () => {
    art.map.dispose();
    art.plane.dispose();
    art.materials.forEach((material) => material.dispose());
  }, [art]);

  useFrame(() => {
    const group = patches.current;
    // The visitor may still be loading, or be replaced, so look until he is there.
    if (!joints.current.footL?.parent) joints.current = findBones(scene);
    const { footL, footR, thighL, thighR } = joints.current;
    if (!group || !footL || !footR || !thighL || !thighR) return;
    const across = thighR.getWorldPosition(at.across).sub(thighL.getWorldPosition(at.hip));
    const heading = Math.atan2(-across.z, across.x);
    [footL, footR].forEach((bone, index) => {
      const ankle = group.worldToLocal(bone.getWorldPosition(at.feet[index]!));
      art.materials[index]!.opacity = SHOE.dark * (1 - MathUtils.smoothstep(ankle.y, PLANTED, AIRBORNE));
      const patch = group.children[index]!;
      patch.position.set(ankle.x - Math.sin(heading) * ANKLE_TO_MIDDLE, CLEAR, ankle.z - Math.cos(heading) * ANKLE_TO_MIDDLE);
      patch.rotation.y = heading;
    });
    const middle = group.children[2];
    if (!middle) return;
    const [left, right] = at.feet;
    art.materials[2].opacity = BODY.dark;
    const [x, z] = [(left.x + right.x) / 2, (left.z + right.z) / 2];
    const [awayX, awayZ] = [x - lamp[0], z - lamp[1]];
    const distance = Math.max(Math.hypot(awayX, awayZ), 0.01);
    const longer = Math.min(distance * STRETCH, LONGEST);
    middle.position.set(x + (awayX / distance) * longer * 0.5, CLEAR, z + (awayZ / distance) * longer * 0.5);
    middle.rotation.y = Math.atan2(awayX, awayZ);
    middle.scale.z = BODY.length + longer;
  });

  return (
    <group ref={patches}>
      <mesh geometry={art.plane} material={art.materials[0]} scale={[SHOE.width, 1, SHOE.length]} renderOrder={2} />
      <mesh geometry={art.plane} material={art.materials[1]} scale={[SHOE.width, 1, SHOE.length]} renderOrder={2} />
      {body && <mesh geometry={art.plane} material={art.materials[2]} scale={[BODY.width, 1, BODY.length]} renderOrder={2} />}
    </group>
  );
}
