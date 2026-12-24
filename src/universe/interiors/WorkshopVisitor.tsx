import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Bone, Group, MathUtils, Mesh, PlaneGeometry, PointLight, ShaderMaterial, SpotLight, Vector2, Vector3 } from 'three';
import type { Object3D } from 'three';
import type { Point } from '../../world/room';

/**
 * The room is 17 m long and only four lights may fall on the visitor, so here they go where he goes. The room
 * wears its lightmap and takes nothing from them but a highlight and his shadow, so nobody sees them move.
 */

/** The row of factory domes over the aisle, from the door inwards. Keep in step with lights() in workshop.py. */
const DOMES = { first: 6.35, pitch: 2.85, last: 4, height: 3.58 };
const WALL_LAMPS = { x: 4.5, y: 2.3, from: -7.4, to: 6.4 };
const LAMP = '#fbf3ec', BENCH = '#ffc78e', SOFT = '#ffe3c6';
const CANDELA = { dome: 21, bench: 1.7, soft: 5.4 };
const SHADOW_PX = 1024;

/** Slides quickly from one dome to the next as he passes the middle between them, and stays put under each. */
export function domeAt(z: number) {
  const place = MathUtils.clamp((DOMES.first - z) / DOMES.pitch, 0, DOMES.last);
  const passed = Math.floor(place);
  return DOMES.first - DOMES.pitch * (passed + MathUtils.smoothstep(place - passed, 0.25, 0.75));
}

type Leg = { ankle: Object3D; toe: Object3D | null };
type Body = { hips: Object3D; legs: Leg[] };

/** The avatar belongs to the canvas, so his bones are looked up by the names both of his models use. */
function findBody(scene: Object3D): Body | null {
  const bones = new Map<string, Object3D>();
  scene.traverse((node) => { if (node instanceof Bone) bones.set(node.name.toLowerCase().replace(/[._]/g, ''), node); });
  const hips = bones.get('pelvis') ?? bones.get('hips');
  const legs = ['l', 'r'].flatMap((side) => {
    const ankle = bones.get(`foot${side}`);
    return ankle ? [{ ankle, toe: bones.get(`ball${side}`) ?? null }] : [];
  });
  return hips ? { hips, legs } : null;
}

function isIn(scene: Object3D, node: Object3D) {
  let top = node;
  while (top.parent) top = top.parent;
  return top === scene;
}

// ---- lights ----

function makeLights(high: boolean) {
  const group = new Group();
  const key = new SpotLight(LAMP, CANDELA.dome, 0, 0.72, 0.7);
  key.castShadow = high;
  key.shadow.mapSize.set(SHADOW_PX, SHADOW_PX);
  key.shadow.camera.near = 0.8;
  key.shadow.camera.far = 7;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  const left = new PointLight(BENCH, CANDELA.bench), right = new PointLight(BENCH, CANDELA.bench), soft = new PointLight(SOFT, CANDELA.soft);
  group.add(key, key.target, left, right, soft);
  return { group, key, left, right, soft };
}

// ---- contact shadow ----

const REACH = 0.75;
const VERTEX = /* glsl */ `
  varying vec2 vAt;
  void main() {
    vec4 at = modelMatrix * vec4( position.x, 0., - position.y, 1. );
    vAt = at.xz;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;
/** Two soles that press on the floor, darker the nearer they are to it, inside the soft shade of the whole body. */
const FRAGMENT = /* glsl */ `
  uniform vec3 uHeel[ 2 ], uToe[ 2 ]; uniform vec2 uBody; uniform float uShade;
  varying vec2 vAt;
  float sole( vec3 heel, vec3 toe ) {
    vec2 way = toe.xz - heel.xz, from = vAt - heel.xz;
    float along = clamp( dot( from, way ) / max( dot( way, way ), 1e-5 ), 0., 1. );
    float lift = max( 0., mix( heel.y, toe.y, along ) ), wide = .062 + lift * .9;
    float off = length( from - way * along ) / wide;
    return .86 * exp( - off * off ) * exp( - lift * 9. );
  }
  void main() {
    vec2 from = ( vAt - uBody ) / .34;
    float open = ( 1. - sole( uHeel[ 0 ], uToe[ 0 ] ) ) * ( 1. - sole( uHeel[ 1 ], uToe[ 1 ] ) ) * ( 1. - uShade * exp( - dot( from, from ) ) );
    gl_FragColor = vec4( .012, .010, .009, 1. - open );
  }`;

/** How high the two bones stand above the sole of a planted foot. */
const ANKLE = 0.09, BALL = 0.025;
const ankle = new Vector3(), ball = new Vector3();

function makeContact(shade: number) {
  const uniforms = {
    uHeel: { value: [new Vector3(), new Vector3()] }, uToe: { value: [new Vector3(), new Vector3()] },
    uBody: { value: new Vector2() }, uShade: { value: shade },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
  const mesh = new Mesh(new PlaneGeometry(REACH * 2, REACH * 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const follow = ({ legs }: Body, floor: number) => {
    legs.forEach(({ ankle: from, toe }, index) => {
      ankle.setFromMatrixPosition(from.matrixWorld);
      if (toe) ball.setFromMatrixPosition(toe.matrixWorld);
      else ball.copy(ankle).setY(ankle.y - ANKLE + BALL);
      const [heel, tip] = [uniforms.uHeel.value[index]!, uniforms.uToe.value[index]!];
      heel.set(ankle.x - (ball.x - ankle.x) * 0.3, ankle.y - floor - ANKLE, ankle.z - (ball.z - ankle.z) * 0.3);
      tip.set(ball.x + (ball.x - ankle.x) * 0.45, ball.y - floor - BALL, ball.z + (ball.z - ankle.z) * 0.45);
    });
  };
  return { mesh, material, uniforms, follow };
}

const hips = new Vector3(), eye = new Vector3(), origin = new Vector3();

/** Lights the visitor and stands him on the floor, wherever in the room he is. */
export function WorkshopVisitor({ high, size: [, , depth] }: { high: boolean; size: Point }) {
  const root = useRef<Group>(null);
  const body = useRef<Body | null>(null);
  const lights = useMemo(() => makeLights(high), [high]);
  // Low already draws one soft shade under him. High gets it here.
  const contact = useMemo(() => makeContact(high ? 0.42 : 0), [high]);
  useEffect(() => () => lights.key.dispose(), [lights]);
  useEffect(() => () => {
    contact.mesh.geometry.dispose();
    contact.material.dispose();
  }, [contact]);

  useFrame(({ scene, camera }) => {
    const room = root.current;
    if (!room) return;
    if (!body.current || !isIn(scene, body.current.hips)) body.current = findBody(scene);
    contact.mesh.visible = Boolean(body.current);
    if (!body.current) return;
    const current = body.current;
    room.getWorldPosition(origin);
    current.hips.getWorldPosition(hips).sub(origin);
    eye.copy(camera.position).sub(origin);
    // On the way in he may still stand on the plaza, 60 m overhead.
    if (Math.abs(hips.z) > depth / 2 || Math.abs(hips.y) > 3) return;
    const { x, z } = hips;
    lights.key.position.set(x * 0.6, DOMES.height, domeAt(z));
    lights.key.target.position.set(x, 0.7, z);
    const along = MathUtils.clamp(z, WALL_LAMPS.from, WALL_LAMPS.to);
    for (const [light, side] of [[lights.left, -1], [lights.right, 1]] as const) {
      light.position.set(side * WALL_LAMPS.x, WALL_LAMPS.y, along);
      // From the aisle they would only show as a stray gleam on the floor.
      light.intensity = CANDELA.bench * MathUtils.smoothstep(side * x, 0.8, 3);
    }
    // What a bright room sends back from behind the reader, kept to one side so that he stays round.
    const back = Math.max(0.5, Math.hypot(eye.x - x, eye.z - z));
    const [sin, cos] = [(eye.x - x) / back, (eye.z - z) / back];
    lights.soft.position.set(x + sin * 1.7 - cos * 1.1, 2.3, z + cos * 1.7 + sin * 1.1);
    contact.mesh.position.set(x, 0.006, z);
    contact.uniforms.uBody.value.set(x + origin.x, z + origin.z);
    // Three.js has posed the skeleton by the time it draws, so the shade never trails a foot.
    contact.mesh.onBeforeRender = () => contact.follow(current, origin.y);
  });

  return (
    <group ref={root}>
      <primitive object={lights.group} />
      <primitive object={contact.mesh} />
    </group>
  );
}
