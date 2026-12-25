import { useMemo } from 'react';
import type { Texture } from 'three';
import { STAND, stands } from './workshopPlan';
import type { Board } from './workshopPlan';

export const HEADER = { height: 0.5, gap: 0.06 };
const FRAME = 0.045;
const RATIO = 1.6;

/** The smaller screens and the two stands. They came after the room was baked, so each brings its own shade on the floor. */
export function WorkshopBoards({ boards, prints }: { boards: Board[]; prints: Record<string, Texture> }) {
  const shade = useMemo(() => [[1.12, 1.9, 0.16], [1.05, 1.0, 0.24], [1.01, 0.45, 0.3]] as const, []);
  return (
    <>
      {stands.map(({ position, yaw }) => (
        <group key={position.join()} position={position} rotation-y={yaw}>
          <mesh position={[0, STAND.height / 2 + 0.12, 0]}>
            <boxGeometry args={[STAND.width, STAND.height, STAND.depth]} />
            <meshStandardMaterial color="#14151a" roughness={0.6} metalness={0.3} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * (STAND.width / 2 - 0.16), 0.06, 0]}>
              <boxGeometry args={[0.1, 0.12, 0.86]} />
              <meshStandardMaterial color="#3d434f" roughness={0.5} metalness={0.5} />
            </mesh>
          ))}
          {shade.map(([wide, deep, opacity], index) => (
            <mesh key={deep} position={[0, 0.006 + index * 0.001, 0]} rotation-x={-Math.PI / 2} renderOrder={1}>
              <planeGeometry args={[STAND.width * wide, deep]} />
              <meshBasicMaterial color="#050505" transparent opacity={opacity} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      {boards.map(({ slug, position, yaw, width, hasHeader }) => {
        const height = width / RATIO;
        return (
          <group key={slug} position={position} rotation-y={yaw}>
            {!hasHeader && (
              <mesh position={[0, 0, -0.03]}>
                <boxGeometry args={[width + FRAME * 2, height + FRAME * 2, 0.05]} />
                <meshStandardMaterial color="#14151a" roughness={0.6} metalness={0.3} />
              </mesh>
            )}
            <mesh>
              <planeGeometry args={[width, height]} />
              <meshBasicMaterial map={prints[`${slug} screen`] ?? null} />
            </mesh>
            {hasHeader && (
              <mesh position={[0, height / 2 + HEADER.gap + HEADER.height / 2, 0]}>
                <planeGeometry args={[width, HEADER.height]} />
                <meshBasicMaterial map={prints[`${slug} title`] ?? null} />
              </mesh>
            )}
          </group>
        );
      })}
    </>
  );
}
