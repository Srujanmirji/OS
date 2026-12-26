import { BufferAttribute, Color, Vector3 } from 'three';
import type { Material, Mesh } from 'three';
import { buildingById } from './buildings';

const LATERITE = new Color('#c4552e');
const { position: [X, , Z], size: [WIDTH] } = buildingById.institute;

/**
 * Turns the Institute's walls to laterite, the red stone of Dharwad. The Company is built of the same limestone and keeps it.
 * The campus stays cached between visits, so each geometry is painted once.
 */
export function paintInstitute(mesh: Mesh) {
  const { geometry } = mesh;
  if ((mesh.material as Material).name !== 'Limestone' || geometry.userData.isPainted) return;
  geometry.userData.isPainted = true;
  mesh.updateWorldMatrix(true, false);
  const at = new Vector3(), paint = new Color();
  const places = geometry.getAttribute('position'), old = geometry.getAttribute('color');
  // The file stores colours in bytes, too coarse for a red this dark. Alpha stays, or Three would build one more shader.
  const colors = new Float32Array(old.count * old.itemSize).fill(1);
  for (let index = 0; index < old.count; index += 1) {
    paint.fromBufferAttribute(old, index);
    mesh.localToWorld(at.fromBufferAttribute(places, index));
    if (Math.hypot(at.x - X, at.z - Z) < WIDTH) paint.multiply(LATERITE);
    paint.toArray(colors, index * old.itemSize);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, old.itemSize));
}
