import {
  DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, RepeatWrapping, type Object3D,
} from 'three';

type Finish = 'walnut' | 'cloth' | 'plaster';
const finishes = new Map<string, Finish>([
  ['Warm walnut', 'walnut'], ['Oiled walnut', 'walnut'], ['Walnut veneer', 'walnut'],
  ['Soft charcoal', 'plaster'], ['Slate upholstery', 'cloth'],
  ['Avatar black hoodie', 'cloth'], ['Avatar black cargo', 'cloth'],
  ['Avatar hoodie rib', 'cloth'],
]);

export function surfaceMap(width: number, height: number, ink: (x: number, y: number, noise: number) => number) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  let seed = 91;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = ink(i / 4 % width, Math.floor(i / 4 / width), seed / 2 ** 32 - 0.5);
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
    pixels[i + 3] = 255;
  }
  const texture = new DataTexture(new Uint8Array(pixels.buffer), width, height);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function finishMap(kind: Finish) {
  if (kind === 'cloth') return surfaceMap(128, 128, (x, y, n) =>
    207 + 23 * Math.cos((x + y) * Math.PI / 4) + 17 * Math.cos(y * Math.PI) + n * 62);
  if (kind === 'plaster') return surfaceMap(128, 128, (_, __, n) => 207 + 73 * n);
  return surfaceMap(512, 256, (x, y, n) => {
    const u = Math.PI * x / 256;
    const v = Math.PI * y / 128;
    const ring = v * 12 + 2.3 * Math.sin(u + v * 3) + 0.9 * Math.sin(3 * u - v * 2);
    return 205 + 21 * Math.sin(ring) + 15 * Math.cos(ring * 3 + v)
      - 39 * Math.pow(Math.cos(ring * 2 + u), 12) + n * 42;
  });
}

// Project in bind space so the weave follows the skin. Loader-owned resources
// stay pristine across quality changes, Suspense retries and studio re-entry.
export function dressSurfaces(root: Object3D) {
  const maps = new Map<Finish, DataTexture>();
  const restore: Array<() => void> = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const { material, geometry } = node;
    const kind = finishes.get(material.name);
    if (!kind || material.map) return;
    const map = maps.get(kind) ?? finishMap(kind);
    maps.set(kind, map);
    const surface = geometry.clone();
    const points = surface.getAttribute('position');
    const uv = new Float32BufferAttribute(new Float32Array(points.count * 2), 2);
    const vertical = material.name === 'Walnut veneer';
    // Offset each course at the authored plank seams. Use a face centre
    // because vertices on either side of a seam share the same position.
    const index = surface.index;
    const courses = material.name === 'Oiled walnut' && index ? new Float32Array(points.count) : null;
    if (courses && index) {
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
        const depth = (points.getZ(a) + points.getZ(b) + points.getZ(c)) / 3;
        courses[a] = courses[b] = courses[c] = Math.floor((depth + 2.5) / 0.2) * 0.382;
      }
    }
    const repeat = kind === 'cloth' ? 3 : 1;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      if (kind === 'walnut') {
        uv.setXY(i, (vertical ? y : x) / 1.85 + (courses?.[i] ?? 0), (z + (vertical ? x : y)) / 0.72);
      } else {
        uv.setXY(i, (x + z * 0.8) * repeat, (y + z * 0.6) * repeat);
      }
    }
    surface.setAttribute('uv', uv);
    const finish = material.clone();
    finish.map = map;
    if (!courses) finish.roughnessMap = map;
    finish.color.multiplyScalar(1.23);
    finish.roughness = courses ? 0.74 : Math.min(1, material.roughness * 1.16);
    node.geometry = surface;
    node.material = finish;
    restore.push(() => {
      node.geometry = geometry;
      node.material = material;
      surface.dispose();
      finish.dispose();
    });
  });
  return () => {
    restore.forEach((undo) => undo());
    maps.forEach((map) => map.dispose());
  };
}
