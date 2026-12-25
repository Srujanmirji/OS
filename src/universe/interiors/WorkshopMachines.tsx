import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry, CylinderGeometry, MathUtils, Vector3 } from 'three';
import type { BufferGeometry, Group } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soundscape } from '../../sound/soundscape';
import type { Point } from '../../world/room';
import type { RoomManifest } from './shellFiles';

/** Joins parts into one draw and releases them. */
function join(parts: BufferGeometry[]) {
  const whole = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return whole;
}

/** The lounge chair on the scanner: the sample object of Vision3D, 14 cm tall. */
function makeChair() {
  const pad = ([width, height, depth]: Point, [x, y, z]: Point, lean = 0) =>
    new RoundedBoxGeometry(width, height, depth, 1, Math.min(width, height, depth) * 0.42).rotateX(lean).translate(x, y, z);
  const legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x = 0, z = 0]) => new CylinderGeometry(0.0035, 0.0025, 0.026, 6).toNonIndexed().translate(x * 0.046, 0.013, z * 0.042));
  return join([
    pad([0.098, 0.034, 0.1], [0, 0.044, 0.004]), pad([0.022, 0.066, 0.108], [-0.06, 0.06, 0]), pad([0.022, 0.066, 0.108], [0.06, 0.06, 0]),
    pad([0.142, 0.106, 0.026], [0, 0.088, -0.05], -0.16), pad([0.096, 0.066, 0.024], [0, 0.094, -0.031], -0.2), ...legs,
  ]);
}

/** The printer's hot end: carriage, fan and nozzle. */
function makeHead() {
  return join([
    new BoxGeometry(0.052, 0.074, 0.03).translate(0, 0.004, 0.02), new CylinderGeometry(0.016, 0.016, 0.008, 14).rotateX(Math.PI / 2).translate(0, 0.012, 0.038),
    new CylinderGeometry(0.007, 0.0015, 0.018, 8).translate(0, -0.042, 0.014),
  ]);
}

function useOwned(make: () => BufferGeometry) {
  const owned = useMemo(make, [make]);
  useEffect(() => () => owned.dispose(), [owned]);
  return owned;
}

const TURN_SPEED = 0.35;
const TRAVEL = 0.052;
/** Metres per second of the head at its quickest. */
const TOP_SPEED = 2 * TRAVEL * 1.3;
const headAt = new Vector3();

/** What still runs on the scanning bench: the turntable and the printer. Both hold still for reduced motion. */
export function WorkshopMachines({ anchors, high, reducedMotion }: { anchors: RoomManifest['anchors']; high: boolean; reducedMotion: () => boolean }) {
  const chair = useOwned(makeChair), head = useOwned(makeHead);
  const table = useRef<Group>(null), carriage = useRef<Group>(null);
  const time = useRef(0);
  const motor = useRef<ReturnType<typeof soundscape.hum> | null>(null);
  useEffect(() => {
    const hum = motor.current = soundscape.hum('stepper', carriage.current!.getWorldPosition(headAt));
    return () => {
      motor.current = null;
      hum.stop();
    };
  }, []);
  useFrame((_, delta) => {
    if (reducedMotion()) {
      // The head stands still, so only the fan is heard.
      if (carriage.current) motor.current?.move(carriage.current.getWorldPosition(headAt), 0);
      return;
    }
    const step = Math.min(delta, 0.05);
    const before = carriage.current?.position.x ?? 0;
    time.current += step;
    if (table.current) table.current.rotation.y = 0.6 + time.current * TURN_SPEED;
    // The head lays its lines to and fro, a little uneven, as it follows the shape.
    if (carriage.current) carriage.current.position.x = MathUtils.lerp(-TRAVEL, TRAVEL, MathUtils.pingpong(time.current * 1.3, 1)) * (0.75 + 0.25 * Math.sin(time.current * 0.37));
    if (carriage.current && step > 0) {
      const effort = Math.min(1, Math.abs(carriage.current.position.x - before) / step / TOP_SPEED);
      motor.current?.move(carriage.current.getWorldPosition(headAt), effort);
    }
  });
  const { turntable, printer } = anchors;
  return (
    <>
      <group position={turntable!.position} rotation-y={turntable!.yaw}>
        <group ref={table} rotation-y={0.6}>
          <mesh geometry={chair} castShadow={high}><meshStandardMaterial color="#d9ccb2" roughness={0.92} /></mesh>
        </group>
      </group>
      <group position={printer!.position} rotation-y={printer!.yaw}>
        <group ref={carriage}><mesh geometry={head}><meshStandardMaterial color="#2a2c30" roughness={0.6} /></mesh></group>
      </group>
    </>
  );
}
