/* global document */
import { AnimationMixer, Scene, Color, PerspectiveCamera, WebGLRenderer, HemisphereLight, DirectionalLight } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const status = document.getElementById('status');

try {
  const { scene: original, animations } = await new GLTFLoader().loadAsync('../exports/studio/avatar.glb');
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(920, 760, false);
  renderer.setScissorTest(true);

  const angles = [
    { region: [0, 380], look: [0, 1.04, -3.2], pose: 'Idle' },
    { region: [460, 380], look: [3.2, 1.10, 0], pose: 'Idle' },
    { region: [0, 0], look: [0, 1.06, 3.2], pose: 'Idle' },
    { region: [460, 0], look: [2.05, 1.25, -2.45], pose: 'SeatedIdle' },
  ];

  for (const { region: [x, y], look, pose } of angles) {
    const scene = new Scene();
    scene.background = new Color('#292725');
    const mesh = clone(original);
    const mixer = new AnimationMixer(mesh);
    const clip = animations.find(({ name }) => name === pose);
    mixer.clipAction(clip).play();
    mixer.update(0);
    mesh.position.y = pose === 'SeatedIdle' ? -0.49 : 0;
    const key = new DirectionalLight('#ffebd6', 2.4);
    key.position.set(-2, 3.5, -3);
    const rim = new DirectionalLight('#c9dcff', 1.6);
    rim.position.set(1, 2, 3);
    scene.add(mesh, key, rim, new HemisphereLight('#f5f0e9', '#998269', 2.0));
    const camera = new PerspectiveCamera(36, 460 / 380, 0.01, 10);
    camera.position.set(...look);
    camera.lookAt(0, pose === 'SeatedIdle' ? 0.68 : 0.9, 0);
    renderer.setViewport(x, y, 460, 380);
    renderer.setScissor(x + 1, y + 1, 458, 378);
    renderer.render(scene, camera);
  }

  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Front, side, back, and seated views of the original studio avatar');
  status.replaceWith(renderer.domElement);
} catch {
  status.textContent = 'The local avatar could not be rendered.';
}
