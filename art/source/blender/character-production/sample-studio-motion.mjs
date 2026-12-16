import process from 'node:process';
import { readFile, writeFile } from 'node:fs/promises';
import { AnimationMixer, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const [source, output] = process.argv.slice(2);
if (!source || !output) throw new Error('Pass the studio avatar GLB and an output JSON path.');
const avatar = await new GLTFLoader().parseAsync(Uint8Array.from(await readFile(source)).buffer, '');
const names = ['Hips', 'Spine', 'Head', ...['L', 'R'].flatMap((side) =>
  ['Arm', 'Forearm', 'Hand', 'Thigh', 'Shin', 'Foot'].map((part) => part + side))];
const joints = names.map((name) => {
  const joint = avatar.scene.getObjectByName(name);
  if (!joint?.isBone) throw new Error('Missing source joint ' + name);
  return joint;
});
const mixer = new AnimationMixer(avatar.scene);
const clips = Object.fromEntries(avatar.animations.map((clip) => {
  const action = mixer.clipAction(clip).reset().play();
  action.paused = true;
  const poses = Array.from({ length: 65 }, (_, i) => {
    action.time = clip.duration * i / 64;
    mixer.update(0);
    avatar.scene.updateMatrixWorld(true);
    return Object.fromEntries(joints.map((joint) => {
      const p = joint.getWorldPosition(new Vector3());
      const q = joint.getWorldQuaternion(new Quaternion());
      return [joint.name, { p: [-p.x, p.z, p.y], q: [q.w, -q.x, q.z, q.y] }];
    }));
  });
  action.stop();
  return [clip.name, { poses, duration: clip.duration }];
}));
await writeFile(output, JSON.stringify(clips));
