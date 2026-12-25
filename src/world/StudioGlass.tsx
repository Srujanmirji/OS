import { useFrame, useThree } from '@react-three/fiber';
import { use, useContext, useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import {
  AdditiveBlending, CubeCamera, HalfFloatType, LinearMipmapLinearFilter, Mesh, ShaderMaterial, Vector3, WebGLCubeRenderTarget,
} from 'three';
import type { Group, Scene } from 'three';
import { DaylightContext } from '../universe/interiors/daylight';
import { loadRoom } from '../universe/interiors/shellFiles';
import type { RoomManifest } from '../universe/interiors/shellFiles';
import { isHeld, whenBuilt } from './drawGate';

const EYE = 1.5;
const MIRROR_PX = 512;
/** The room is drawn once its materials and lights have settled. */
const SETTLED = 3;

const vertexShader = /* glsl */ `
  varying vec3 vPlace; varying vec3 vNormal;
  void main() {
    vec4 place = modelMatrix * vec4( position, 1. );
    vPlace = place.xyz;
    vNormal = normalize( mat3( modelMatrix ) * normal );
    gl_Position = projectionMatrix * viewMatrix * place;
  }`;

/** Each ray is followed to the wall it meets, so that lamps and pictures stand where a mirror would show them. */
const fragmentShader = /* glsl */ `
  uniform samplerCube uRoom; uniform vec3 uProbe; uniform vec3 uMin; uniform vec3 uMax; uniform float uReady;
  varying vec3 vPlace; varying vec3 vNormal;
  void main() {
    vec3 look = normalize( vPlace - cameraPosition );
    vec3 normal = normalize( vNormal );
    vec3 way = reflect( look, normal );
    vec3 from = clamp( vPlace, uMin + .02, uMax - .02 );
    vec3 reach = max( ( uMin - from ) / way, ( uMax - from ) / way );
    vec3 hit = from + way * min( reach.x, min( reach.y, reach.z ) );
    float grazing = pow( 1. - abs( dot( look, normal ) ), 5. );
    // Two panes, so twice the four per cent of a single surface on either side.
    float share = mix( .13, 1., grazing ) * uReady * step( dot( look, normal ), 0. );
    gl_FragColor = vec4( textureCube( uRoom, hit - uProbe ).rgb * share, 1. );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The lit room in its own windows at night. It is drawn once for each light, without the visitor, and only at High. */
export function StudioGlass({ room, shell }: { room: RoomManifest; shell: RefObject<Group | null> }) {
  const { scene } = use(loadRoom(room, true));
  const gl = useThree((state) => state.gl);
  const pane = scene.getObjectByName('Glass');
  const frames = useRef(0);
  const mirror = useMemo(() => {
    const target = new WebGLCubeRenderTarget(MIRROR_PX, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: {
        uRoom: { value: target.texture }, uReady: { value: 0 },
        uProbe: { value: new Vector3() }, uMin: { value: new Vector3() }, uMax: { value: new Vector3() },
      },
    });
    return { target, material, camera: new CubeCamera(0.1, 60, target) };
  }, []);
  const callOff = useRef<() => void>(undefined);
  useEffect(() => () => { callOff.current?.(); mirror.target.dispose(); mirror.material.dispose(); }, [mirror]);

  // The hour changes what there is to reflect. The last picture stays until the new one is drawn.
  const daylight = useContext(DaylightContext);
  useEffect(() => { frames.current = 0; }, [daylight]);

  useFrame(({ camera }) => {
    if (!shell.current || frames.current > SETTLED || isHeld(gl)) return;
    frames.current += 1;
    if (frames.current <= SETTLED) return;
    const [width, height, depth] = room.size;
    const { uProbe, uMin, uMax, uReady } = mirror.material.uniforms as Record<'uProbe' | 'uMin' | 'uMax', { value: Vector3 }> & { uReady: { value: number } };
    shell.current.updateWorldMatrix(true, true);
    shell.current.localToWorld(uProbe.value.set(0, EYE, 0));
    shell.current.localToWorld(uMin.value.set(-width / 2, 0, -depth / 2));
    shell.current.localToWorld(uMax.value.set(width / 2, height, depth / 2));
    mirror.camera.position.copy(uProbe.value);
    const view = shell.current as unknown as Scene;
    callOff.current?.();
    callOff.current = whenBuilt(gl, view, camera, () => {
      mirror.camera.update(gl, view);
      uReady.value = 1;
    });
  });

  if (!(pane instanceof Mesh)) return null;
  return (
    <mesh geometry={pane.geometry} position={pane.position} scale={pane.scale} material={mirror.material} renderOrder={2} dispose={null} />
  );
}
