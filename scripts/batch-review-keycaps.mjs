import { readFile, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { InstancedMesh } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const [source, output] = process.argv.slice(2);
if (!source || !output) throw new Error('Provide input and output GLB paths.');

// The Three exporter reads binary Blob data through FileReader in browser builds.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = result;
      this.onloadend?.();
    });
  }
};

const file = await readFile(source);
const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '');
scene.updateMatrixWorld(true);
const keys = [];
scene.traverse((node) => {
  if (node.isMesh && /^Keycap_\d+$/.test(node.name)) keys.push(node);
});

const prototype = keys[0];
if (keys.length !== 60 || keys.some(({ geometry, material }) =>
  geometry !== prototype.geometry || material !== prototype.material,
)) {
  throw new Error('Expected 60 keycaps sharing one mesh and material.');
}

const keybed = new InstancedMesh(prototype.geometry, prototype.material, keys.length);
keybed.name = 'Keyboard_Keycaps';
keys.forEach((mesh, index) => {
  keybed.setMatrixAt(index, mesh.matrixWorld);
  mesh.removeFromParent();
});
scene.add(keybed);

const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
await writeFile(output, new Uint8Array(glb));
