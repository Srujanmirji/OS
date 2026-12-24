import { AdditiveBlending, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from 'three';
import type { Object3D, PerspectiveCamera, PointLight } from 'three';
import { damp, mix, smoothstep, wrapAngle } from '../character/locomotion';
import { buildingById } from './buildings';
import type { BuildingId } from './buildings';
import { doors, handleAt, leafPose } from './entrance';
import type { Moment, Passage } from './entrance';

/** The parts of the plaza that an entrance moves: the leaves, a light behind them, and the camera. */

type Hung = { node: Object3D; x: number; z: number; yaw: number };
/** The leaves in the cached campus model, by name, with their closed positions. Both qualities move, for the puddle mirror. */
const hung = new Map<string, Hung[]>();
export const doorLights = new Map<BuildingId, PointLight>();
const DOOR_LIGHT = { height: 3.1, out: 1.5, intensity: 22 };
const GLOW_INTENSITY = 9;

/** World position of a point in a building's own frame. */
export function toWorld(id: BuildingId, x: number, y: number, z: number, into: Vector3) {
  const { position, facing } = buildingById[id];
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  return into.set(position[0] + x * cos + z * sin, y, position[2] + z * cos - x * sin);
}

export function toLocal(id: BuildingId, x: number, z: number) {
  const { position, facing } = buildingById[id];
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  const [dx, dz] = [x - position[0], z - position[2]];
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

/** Finds the leaves once the campus model is there, and returns a function that shuts and forgets them. */
export function hangDoors(scene: Object3D) {
  scene.traverse((node) => {
    const name = /^(\w+_Leaf[LR]?)_(High|Low)$/.exec(node.name)?.[1];
    if (name) hung.set(name, [...(hung.get(name) ?? []), { node, x: node.position.x, z: node.position.z, yaw: node.rotation.y }]);
  });
  return () => {
    for (const id of Object.keys(doors) as BuildingId[]) setDoor(id, 0);
    hung.clear();
  };
}

export const hasDoor = (id: BuildingId) => doors[id].leaves.every(({ name }) => hung.has(name));

export function setDoor(id: BuildingId, open: number) {
  const { facing } = buildingById[id];
  const [sin, cos] = [Math.sin(facing), Math.cos(facing)];
  doors[id].leaves.forEach(({ name }, index) => {
    const pose = leafPose(doors[id], index, open);
    for (const { node, x, z } of hung.get(name) ?? []) {
      node.position.x = x + pose.x * cos + pose.z * sin;
      node.position.z = z + pose.z * cos - pose.x * sin;
      node.rotation.set(0, facing + pose.yaw, 0);
    }
  });
}

/** The building across the plaza. Its door light is out of sight and out of range, so an open door can borrow it. */
const across: Record<BuildingId, BuildingId> = { institute: 'contact', contact: 'institute', company: 'workshop', workshop: 'company' };

export function placeDoorLight(id: BuildingId, light: PointLight) {
  toWorld(id, 0, DOOR_LIGHT.height, buildingById[id].size[2] / 2 + DOOR_LIGHT.out, light.position);
  light.intensity = DOOR_LIGHT.intensity;
}

/** Lamplight falling out of an open door onto the floor in front of it. */
export function makeSpill() {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uGlow: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform float uGlow;
      void main() {
        // Widens and softens as it leaves the threshold.
        float out_ = 1. - vUv.y, side = abs(vUv.x - .5) * 2.;
        float edge = mix(.52, .86, out_), soft = mix(.06, .3, out_);
        float light = smoothstep(edge + soft, edge - soft, side) * pow(1. - out_, 1.3);
        gl_FragColor = vec4(vec3(1., .62, .32) * light * uGlow * .34, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  mesh.name = 'Door_Spill';
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return {
    mesh,
    set(id: BuildingId, glow: number) {
      const door = doors[id];
      const near = door.leaves[0]!.hinge[1] + 0.06;
      const far = door.climb[1];
      mesh.visible = glow > 0;
      material.uniforms.uGlow!.value = glow;
      toWorld(id, door.kind === 'swing' ? door.passX : 0, door.floor + 0.016, (near + far) / 2, mesh.position);
      mesh.rotation.y = buildingById[id].facing;
      mesh.scale.set(2.3, 1, far - near);
    },
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}

export function setGlow(id: BuildingId, glow: number) {
  const light = doorLights.get(across[id]);
  if (!light) return;
  if (!glow) {
    placeDoorLight(across[id], light);
    return;
  }
  const door = doors[id];
  // Off to the side the leaf does not swing to, or it would burn a white spot into it.
  const aside = door.kind === 'swing' ? 0.55 * door.turn : 0;
  toWorld(id, aside, door.floor + 2.2, door.leaves[0]!.hinge[1] - 1.7, light.position);
  light.intensity = GLOW_INTENSITY * glow;
}

const UP = new Vector3(0, 1, 0);
const CHEST = 1.25;
/** The lens stays this far outside the front of the building, so it can never enter a wall. */
const OUTSIDE = 0.35;

/**
 * One move: from wherever the follow camera was, round behind his free shoulder, then slowly in after him.
 * It turns about him instead of crossing the space he stands in.
 */
export function makeEntranceCamera() {
  const [focus, eye, target] = [new Vector3(), new Vector3(), new Vector3()];
  const [from, goal] = [new Quaternion(), new Quaternion()];
  const aim = new Matrix4();
  const start = { angle: 0, distance: 0, height: 0 };
  let z = 0;
  return {
    begin(camera: PerspectiveCamera, id: BuildingId, { x, y, z: depth }: Moment) {
      const at = toLocal(id, camera.position.x, camera.position.z);
      const [dx, dz] = [at.x - x, at.z - depth];
      Object.assign(start, { angle: Math.atan2(dx, dz), distance: Math.hypot(dx, dz), height: camera.position.y - y - CHEST });
      from.copy(camera.quaternion);
      z = depth;
    },
    step(camera: PerspectiveCamera, passage: Passage, now: Moment, time: number, dt: number) {
      const { id, marks, front } = passage;
      const door = doors[id];
      const isTall = camera.aspect < 0.8;
      const settle = marks.open || marks.done * 0.75;
      const share = smoothstep(time, 0, settle);
      const after = smoothstep(time, settle * 0.8, marks.done + 0.3);
      // It falls behind a little as he goes through.
      z = damp(z, now.z, 9, dt);
      const side = door.kind === 'swing' ? -Math.sign(door.leaves[0]!.hinge[0]) : -1;
      const away = isTall ? 3.3 : door.kind === 'swing' ? 2.6 : 3.4;
      const angle = mix(side * (door.kind === 'swing' ? 0.52 : 0.2), side * 0.12, after);
      const turn = start.angle + wrapAngle(angle - start.angle) * share;
      const distance = mix(start.distance, mix(away, away * 0.9, after), share);
      const height = mix(start.height, mix(0.42, 0.3, after), share);
      const [x, depth] = [now.x + Math.sin(turn) * distance, Math.max(front + OUTSIDE, z + Math.cos(turn) * distance)];
      toWorld(id, x, now.y + CHEST + height, depth, eye);
      toWorld(id, now.x, now.y + CHEST, now.z, focus);
      const held = door.kind === 'swing' ? handleAt(door, 0).x : 0;
      toWorld(id, mix(now.x, mix(held, door.passX, after), isTall ? 0.25 : 0.6), door.floor + 1.32, door.leaves[0]!.hinge[1] - 0.4, target);
      camera.position.copy(eye);
      goal.setFromRotationMatrix(aim.lookAt(eye, target.lerp(focus, 0.35 * (1 - after)), UP));
      camera.quaternion.slerpQuaternions(from, goal, share);
    },
  };
}
