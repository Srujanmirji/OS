import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Euler, Group, Matrix4, Mesh, MeshPhysicalMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoomManifest } from './shellFiles';
import { makePlace, wearLight } from './shellMaterials';

/** WINDOWS in art/source/blender/rooms-v2/institute.py: the opening less its outer frame. */
const WINDOW = { width: 1.39, height: 2.49, forward: 0 };
/** The glass over a board stands this far in front of its paper, inside the frame. */
const BOARD_GAP = 0.03;
/** Where RoomShell takes the room's mirror image. */
const PROBE_HEIGHT = 1.5;
/** Refractive indices. Window glass has two faces and dusk behind it; the coated glass over a print hardly shows. */
const WINDOW_INDEX = 2;
const BOARD_INDEX = 1.42;

type Pane = { position: readonly [number, number, number]; yaw: number; width: number; height: number; forward: number };

function cut(panes: Pane[]) {
  const sheets = panes.map(({ position: [x, y, z], yaw, width, height, forward }) => new PlaneGeometry(width, height).applyMatrix4(
    new Matrix4().compose(
      new Vector3(x + Math.sin(yaw) * forward, y, z + Math.cos(yaw) * forward),
      new Quaternion().setFromEuler(new Euler(0, yaw, 0)), new Vector3(1, 1, 1),
    ),
  ));
  const merged = mergeGeometries(sheets);
  sheets.forEach((sheet) => sheet.dispose());
  return merged;
}

/** Glass that adds its mirror image to whatever stands behind it, and has no colour of its own. */
function pour(ior: number, place: ReturnType<typeof makePlace>) {
  const material = new MeshPhysicalMaterial({ color: '#000000', roughness: 0.04, ior, transparent: true, blending: AdditiveBlending, depthWrite: false });
  wearLight(material, place);
  const follow = material.onBeforeCompile;
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer: WebGLRenderer) => {
    follow.call(material, shader, renderer);
    // The mirror image shows the lamps already. The visitor's lights would add a hard spark for each.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', 'outgoingLight -= reflectedLight.directSpecular;\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'institute glass';
  return material;
}

/**
 * Faint lamps and shelves in the windows, and a sheen over the boards that moves with the visitor.
 * Low takes a coarser mirror image, whose lamps would blot the lettering, so its boards go without glass.
 */
export function InstitutePanes({ room, high }: { room: RoomManifest; high: boolean }) {
  const root = useRef<Group>(null);
  const { panes, place } = useMemo(() => {
    const uniforms = makePlace(room.id);
    const boards = Object.entries(room.prints).flatMap(([name, board]) => (name.startsWith('Panel') ? [{ ...board, forward: BOARD_GAP }] : []));
    const windows = Object.entries(room.anchors).flatMap(([name, anchor]) => (name.startsWith('Pane') ? [{ ...anchor, ...WINDOW }] : []));
    const sheets = [{ glass: windows, index: WINDOW_INDEX }, ...(high ? [{ glass: boards, index: BOARD_INDEX }] : [])];
    return { place: uniforms, panes: sheets.map(({ glass, index }) => new Mesh(cut(glass), pour(index, uniforms))) };
  }, [high, room]);
  useLayoutEffect(() => {
    const [width, height, depth] = room.size;
    const origin = root.current?.getWorldPosition(new Vector3()) ?? new Vector3();
    place.uProbe.value.set(0, PROBE_HEIGHT, 0).add(origin);
    place.uRoomMin.value.set(-width / 2, 0, -depth / 2).add(origin);
    place.uRoomMax.value.set(width / 2, height, depth / 2).add(origin);
  }, [place, room]);
  useEffect(() => () => panes.forEach(({ geometry, material }) => {
    geometry.dispose();
    material.dispose();
  }), [panes]);
  return <group ref={root}>{panes.map((pane) => <primitive key={pane.uuid} object={pane} />)}</group>;
}
