import { useFrame, useThree } from '@react-three/fiber';
import { use, useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, CubeCamera, DepthTexture, DoubleSide, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshLambertMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Texture, UnsignedIntType, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget,
} from 'three';
import type { Material, Object3D } from 'three';
import { isHeld } from '../../world/drawGate';
import { drawsInSoftware } from '../../world/gpu';
import { loadRoom } from './shellFiles';
import type { RoomFiles, RoomManifest } from './shellFiles';

// The kit reflects the room through one small blurred probe. Polished concrete and dark glass need more than that.

/** Finishes worth a second drawing in the floor. The rest are small, dull, or lie flat on it. */
const MIRRORED = new Set([
  'City', 'Office light', 'Black metal', 'Wall paint', 'Oak', 'Board-formed concrete', 'Office cloth', 'Smooth leather', 'Ceramic', 'Screen', 'Print',
]);
const FLOOR = 'Polished concrete';
const FILM = 'Panel 3';
const EYE = 1.5;
/** The linear lights hang here. Taking it for the ceiling puts their reflections in the right place. */
const LAMPS = 3;
const FLOOR_TILE = 3;
const LIFT = 0.004;

const finishOf = (mesh: Object3D) => (mesh.userData as { finish?: string }).finish;
const boardOf = (mesh: Object3D) => (mesh.userData as { print?: string }).print;

function meshesOf({ scene }: RoomFiles) {
  const meshes: Mesh[] = [];
  scene.traverse((object) => { if (object instanceof Mesh) meshes.push(object); });
  return meshes;
}

const NOISE = /* glsl */ `
  float cell( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5 ); }
  float cloud( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3. - 2. * f );
    return mix( mix( cell( i ), cell( i + vec2( 1, 0 ) ), f.x ), mix( cell( i + vec2( 0, 1 ) ), cell( i + vec2( 1, 1 ) ), f.x ), f.y );
  }`;

// ---- glass ----

const GLASS_VERTEX = /* glsl */ `
  varying vec3 vAt; varying vec3 vFacing;
  void main() {
    vec4 at = modelMatrix * vec4( position, 1. );
    vAt = at.xyz;
    vFacing = mat3( modelMatrix ) * normal;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;

/** What two faces of clear glass send back of the lit room, over the evening behind them. */
const GLASS_FRAGMENT = /* glsl */ `
  uniform samplerCube uRoom; uniform vec3 uMiddle, uHalf, uOrigin;
  varying vec3 vAt; varying vec3 vFacing;
  ${NOISE}
  void main() {
    vec3 seen = normalize( vAt - cameraPosition ), facing = normalize( vFacing );
    facing *= - sign( dot( facing, seen ) );
    // No sheet of glass is quite flat.
    vec2 across = vec2( vAt.x + vAt.z, vAt.y );
    facing = normalize( facing + ( vec3( cloud( across * .9 ), cloud( across * .9 + 9. ), cloud( across * .9 + 21. ) ) - .5 ) * .012 );
    vec3 way = reflect( seen, facing );
    vec3 at = clamp( vAt - uMiddle, - uHalf + .02, uHalf - .02 );
    vec3 reach = max( ( - uHalf - at ) / way, ( uHalf - at ) / way );
    vec3 hit = at + way * min( reach.x, min( reach.y, reach.z ) ) + uMiddle - uOrigin;
    vec3 light = min( textureLod( uRoom, hit, .6 ).rgb, 3. );
    float fresnel = .13 + .87 * pow( 1. - abs( dot( facing, seen ) ), 5. );
    float wiped = smoothstep( .55, .8, cloud( across * vec2( 1.7, 2.3 ) + cloud( across * 5. ) * .7 ) );
    gl_FragColor = vec4( light * fresnel * 1.25 + vec3( .010, .011, .012 ) * wiped, 1. );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Glass that shows the room it closes off. The picture is taken once a visit, from the middle of the finished room. */
function Panes({ room, files, high }: { room: RoomManifest; files: RoomFiles; high: boolean }) {
  const meshes = useMemo(() => meshesOf(files), [files]);
  const panes = meshes.find((mesh) => finishOf(mesh) === 'Glass');
  const view = useMemo(() => {
    const target = new WebGLCubeRenderTarget(high ? 512 : 256, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
    const [width, , depth] = room.size;
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexShader: GLASS_VERTEX, fragmentShader: GLASS_FRAGMENT,
      uniforms: {
        uRoom: { value: target.texture }, uMiddle: { value: new Vector3() }, uOrigin: { value: new Vector3() },
        uHalf: { value: new Vector3(width / 2, LAMPS / 2, depth / 2) },
      },
    });
    return { target, material, camera: new CubeCamera(0.1, 60, target), taken: false };
  }, [high, room]);
  useEffect(() => () => {
    view.target.dispose();
    view.material.dispose();
    view.taken = false;
  }, [view]);
  useFrame(({ gl }) => {
    const home = files.scene.parent;
    // Wait until RoomShell has hung the room and given it its light.
    if (view.taken || isHeld(gl) || !home || !meshes.some(({ material }) => material instanceof MeshStandardMaterial && material.lightMap === files.light)) return;
    view.taken = true;
    home.updateWorldMatrix(true, true);
    home.localToWorld(view.camera.position.set(0, EYE, 0));
    view.material.uniforms.uOrigin!.value.copy(view.camera.position);
    home.localToWorld((view.material.uniforms.uMiddle!.value as Vector3).set(0, LAMPS / 2, 0));
    view.camera.update(gl, home as unknown as Parameters<CubeCamera['update']>[1]);
  });
  if (!panes) return null;
  return <mesh geometry={panes.geometry} position={panes.position} quaternion={panes.quaternion} scale={panes.scale} material={view.material} renderOrder={3} />;
}

// ---- floor ----

const FLOOR_VERTEX = /* glsl */ `
  uniform mat4 uMirrorView; varying vec4 vMirror; varying vec3 vAt; varying vec2 vTile;
  void main() {
    vec4 at = modelMatrix * vec4( position, 1. );
    vAt = at.xyz;
    vTile = vec2( position.x, position.y ) / ${FLOOR_TILE.toFixed(1)};
    vMirror = uMirrorView * at;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;

/** Sealed concrete: sharp where something touches it, and smeared towards the eye the further away a thing is. */
const FLOOR_FRAGMENT = /* glsl */ `
  uniform sampler2D uMirror, uArm; uniform highp sampler2D uDepth; uniform vec2 uLens; uniform vec2 uPixels;
  varying vec4 vMirror; varying vec3 vAt; varying vec2 vTile;
  ${NOISE}
  float far( vec2 uv ) { return uLens.x * uLens.y / ( uLens.y - texture2D( uDepth, uv ).r * ( uLens.y - uLens.x ) ); }
  void main() {
    vec2 uv = vMirror.xy / vMirror.w;
    float worn = texture2D( uArm, vTile ).g, here = vMirror.w;
    float rough = mix( .022, .07, smoothstep( .28, .78, worn ) );
    // How far beyond the floor the mirrored thing stands, evened out over what the smear will cover.
    float gap = 0.;
    for ( int i = 0; i < 5; i ++ ) gap += 1. - here / max( far( uv + vec2( 0., ( float( i ) - 2. ) * rough * .22 ) ), here );
    float spread = rough * ( .03 + gap / 5. );
    vec3 light = vec3( 0. ); float weight = 0.;
    float level = max( 0., log2( spread * uPixels.y * .45 ) );
    for ( int i = 0; i < 9; i ++ ) {
      float t = ( float( i ) + .5 ) / 9. * 2. - 1., share = exp( - t * t * 2.2 );
      vec2 off = vec2( sin( t * 9. ) * .30, t ) * spread;
      light += min( textureLod( uMirror, uv + off, level ).rgb, 4. ) * share;
      weight += share;
    }
    float up = clamp( normalize( cameraPosition - vAt ).y, 0., 1. );
    float fresnel = .10 + .90 * pow( 1. - up, 5. );
    // Rough patches scatter part of the image away.
    gl_FragColor = vec4( light / weight * fresnel * mix( 2.1, 1.5, smoothstep( .3, .8, worn ) ), 1. );
    #include <colorspace_fragment>
  }`;

const TO_PICTURE = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

function makeMirror(arm: Texture | undefined) {
  const target = new WebGLRenderTarget(960, 540, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  target.depthTexture = new DepthTexture(960, 540, UnsignedIntType);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending, vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT,
    uniforms: {
      uMirror: { value: target.texture }, uDepth: { value: target.depthTexture }, uArm: { value: arm ?? new Texture() }, uMirrorView: { value: new Matrix4() },
      uLens: { value: [0.1, 300] }, uPixels: { value: [960, 540] },
    },
  });
  return { target, material, below: new PerspectiveCamera(), ahead: new Vector3(), eye: new Vector3() };
}

/** High only: draws the room from under the floor each frame, visitor included, for the polished concrete to show. */
function PolishedFloor({ room, files }: { room: RoomManifest; files: RoomFiles }) {
  const armName = room.finishes[FLOOR]?.armMap;
  const mirror = useMemo(() => makeMirror(armName ? files.maps[armName] : undefined), [armName, files]);
  const geometry = useMemo(() => new PlaneGeometry(room.size[0], room.size[2]), [room]);
  const surface = useRef<Mesh>(null);
  const skipped = useMemo(() => meshesOf(files).filter((mesh) => !MIRRORED.has(finishOf(mesh) ?? '')), [files]);
  useEffect(() => () => {
    mirror.target.depthTexture?.dispose();
    mirror.target.dispose();
    mirror.material.dispose();
    geometry.dispose();
  }, [geometry, mirror]);

  // The visitor's own frame callback runs before this one, so the camera has already moved.
  useFrame(({ gl, scene, camera }) => {
    const home = files.scene.parent;
    if (!home || isHeld(gl)) return;
    const { below, ahead, eye, target, material } = mirror;
    const lens = camera as PerspectiveCamera;
    camera.updateMatrixWorld();
    camera.getWorldDirection(ahead);
    const ground = home.getWorldPosition(eye).y;
    below.projectionMatrix.copy(lens.projectionMatrix);
    below.projectionMatrixInverse.copy(lens.projectionMatrixInverse);
    below.position.set(camera.position.x, ground * 2 - camera.position.y, camera.position.z);
    below.lookAt(below.position.x + ahead.x, below.position.y - ahead.y, below.position.z + ahead.z);
    below.updateMatrixWorld();
    const { uMirrorView, uLens } = material.uniforms;
    (uMirrorView!.value as Matrix4).copy(TO_PICTURE).multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);
    uLens!.value = [lens.near, lens.far];

    const previous = gl.getRenderTarget();
    const { autoUpdate } = gl.shadowMap;
    // The surface reads this very target, so it may not be drawn into it.
    const hidden = [...skipped, surface.current].filter((mesh) => mesh?.visible) as Mesh[];
    hidden.forEach((mesh) => { mesh.visible = false; });
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, below);
    gl.setRenderTarget(previous);
    gl.shadowMap.autoUpdate = autoUpdate;
    hidden.forEach((mesh) => { mesh.visible = true; });
  });
  return <mesh ref={surface} geometry={geometry} material={mirror.material} rotation-x={-Math.PI / 2} position-y={LIFT} renderOrder={1} />;
}

// ---- finishing touches to the shell's own materials ----

/** The record on the glass is a film with clear edges, and the mirror takes over from the floor's own faint reflections. */
function adjust(files: RoomFiles, mirrored: boolean) {
  const done = new Set<Material>();
  const meshes = meshesOf(files).filter((mesh) => boardOf(mesh) === FILM || finishOf(mesh) === FLOOR);
  return () => meshes.forEach((mesh) => {
    const { material } = mesh;
    if (!(material instanceof MeshStandardMaterial || material instanceof MeshLambertMaterial) || done.has(material) || material.lightMap !== files.light) return;
    if (boardOf(mesh) === FILM) {
      material.transparent = true;
      mesh.renderOrder = 4;
    } else if (mirrored && finishOf(mesh) === FLOOR) (material as MeshStandardMaterial).roughness = 1.6;
    done.add(material);
  });
}

function Touches({ files, mirrored }: { files: RoomFiles; mirrored: boolean }) {
  const apply = useMemo(() => adjust(files, mirrored), [files, mirrored]);
  useFrame(apply);
  return null;
}

/** Waits for the finished room. Mount it beside `RoomShell`, inside a boundary, so that a failed room stays plain. */
export function CompanyReflections({ room, high }: { room: RoomManifest; high: boolean }) {
  const files = use(loadRoom(room, high));
  const software = useThree(({ gl }) => drawsInSoftware(gl));
  return (
    <>
      <Touches files={files} mirrored={high && !software} />
      {!software && <Panes room={room} files={files} high={high} />}
      {!software && high && <PolishedFloor room={room} files={files} />}
    </>
  );
}
