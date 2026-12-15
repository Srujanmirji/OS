/* global document */
import { Scene, Color, PerspectiveCamera, WebGLRenderer, Mesh, BoxGeometry, MeshStandardMaterial, HemisphereLight, DirectionalLight } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const status = document.getElementById('status');

async function renderProps() {
  const scene = new Scene();
  scene.background = new Color('#1c1b1a');
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(1120, 720, false);
  renderer.shadowMap.enabled = true;

  const floor = new Mesh(new BoxGeometry(40, 0.05, 40), new MeshStandardMaterial({ color: '#36312c', roughness: 0.93 }));
  floor.position.y = -0.025;
  floor.receiveShadow = true;
  scene.add(floor, new HemisphereLight('#eee8e2', '#715d48', 2.3));
  const key = new DirectionalLight('#ffe5c4', 2.6);
  key.position.set(-1.8, 3.2, 2.0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -2;
  key.shadow.camera.right = 2;
  key.shadow.camera.top = 2;
  key.shadow.camera.bottom = -2;
  key.shadow.normalBias = 0.008;
  scene.add(key);
  const rim = new DirectionalLight('#ccdff1', 1.35);
  rim.position.set(1.7, 1.6, -2);
  scene.add(rim);

  const props = [
    ['desk', [0, 0, 0]],
    ['monitor', [-0.15, 0.76, -0.14]],
    ['pc', [0.61, 0.76, -0.08]],
    ['keyboard', [-0.17, 0.76, 0.19]],
    ['mouse', [0.17, 0.76, 0.15]],
  ];
  const loader = new GLTFLoader();
  const assets = await Promise.all(props.map(async ([name, position]) => {
    const { scene: model } = await loader.loadAsync('../exports/review/' + name + '.glb');
    model.position.set(...position);
    model.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = object.receiveShadow = true;
    });
    return model;
  }));
  scene.add(...assets);

  const camera = new PerspectiveCamera(38, 1120 / 720, 0.02, 20);
  camera.position.set(1.81, 1.46, 2.28);
  camera.lookAt(0.04, 0.64, 0);
  renderer.render(scene, camera);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Three.js review of the desk, monitor, PC, keyboard and mouse');
  renderer.domElement.dataset.drawCalls = String(renderer.info.render.calls);
  renderer.domElement.dataset.triangles = String(renderer.info.render.triangles);
  status.replaceWith(renderer.domElement);
}

try {
  await renderProps();
} catch {
  status.textContent = 'The local prop preview could not be rendered.';
}
